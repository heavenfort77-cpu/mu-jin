import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { MuMove } from '../../src/game/muFight';
import { PState } from '../../src/game/player';
import { PMove } from '../../src/game/prism';
import { R1, R3, R6, R6_ARENA_X, R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { inMuFight, inR4, step, walkIn } from './bots';

// Batch 151 (owner 2026-12-23: when he loses life fast in a boss fight the narrator shouts
// just before the attack arrives, "to prompte player to dodge"). A bot that stands still and
// only does what the shout says, a slow 0.35 s later, must be spared what a bot that ignores
// it takes; and the shout stays quiet until health goes fast.
const HZ = CONFIG.loop.stepHz;
type Setup = () => { w: World; inp: Input; lo: number; hi: number };
const fresh = () => { const w = new World(); w.gains.fill(0); w.applyGains(); return w; };
const sets: Record<string, Setup> = {
  elite: () => { const w = fresh(); w.enter(R1, R1.arenaX + 100); const inp = new Input(); for (let i = 0; i < 400 && !w.arena.fightOn; i++) step(w, inp, [], 1); return { w, inp, lo: R1.arenaX + 60, hi: R1.w - 80 }; },
  matriarch: () => { const w = fresh(); w.enter(R3, R3.denX + 20); const inp = new Input(); for (let i = 0; i < 400 && !w.den.fightOn; i++) step(w, inp, [], 1); return { w, inp, lo: R3.denX + 60, hi: R3.w - 80 }; },
  warden: () => { const { w, inp } = inR4(); walkIn(w, inp); return { w, inp, lo: 1950, hi: 2820 }; },
  prism: () => { const w = fresh(); const inp = new Input(); w.enter(R6, 1950); for (let i = 0; i < 600 && !w.prism.fightOn; i++) step(w, inp, [], 1); return { w, inp, lo: 2080, hi: 2820 }; },
  mu: () => { const { w, inp } = inMuFight(); return { w, inp, lo: 200, hi: R7.w - 200 }; },
};

function play(name: string, obey: boolean): { heard: number; hit: number } {
  const { w, inp, lo, hi } = sets[name]!();
  let act = 0;
  let wait = -1;
  let key = '';
  let dir = 0;
  let openT = -1;
  let base = 0;
  let heard = 0;
  let hit = 0;
  // The Elite's sideways Jump! is shouted up to 1.3 s ahead: its window is longer.
  const openS = name === 'elite' ? 1.6 : 1.1;
  w.onShout = (k) => {
    if (openT > 0 && w.player.hurts > base) hit++;
    key = k;
    wait = Math.round(0.35 * HZ);
    openT = Math.round(openS * HZ);
    base = w.player.hurts;
    heard++;
  };
  for (let i = 0; i < HZ * 90 && w.player.deaths === 0; i++) {
    const p = w.player;
    if (p.state === PState.Play) p.wisps = 20;
    // Help held on: every strike is measured (the trigger has its own test below).
    (w as unknown as { shoutHelp: number }).shoutHelp = 100;
    if (w.warden.fightOn) for (let m = 1; m < 4; m++) w.warden.members[m]!.x = 1000;
    let mx = 0;
    let held: number[] = [];
    if (obey && wait >= 0 && wait-- === 0) {
      act = Math.round((key === 'n.shout.jump' ? 0.9 : 0.55) * HZ);
      dir = w.shoutDir;
    }
    if (act > 0) {
      act--;
      const out = w.warden.fightOn ? w.warden.slamOut(p.x, 14) : w.prism.fightOn ? w.prism.splitOut(p.x, 14) : 0;
      // A jump follows the arrow on screen (straight up for all but the Elite).
      if (key === 'n.shout.jump') {
        held = [A.Jump];
        mx = w.shoutDir;
      } else mx = out === 0 ? 0 : dir;
    } else if (wait < 0 && (p.x < lo + 150 || p.x > hi - 150)) mx = p.x < (lo + hi) / 2 ? 1 : -1;
    step(w, inp, held, mx);
    if (openT > 0 && --openT === 0 && p.hurts > base) hit++;
  }
  return { heard, hit };
}

describe('the boss-fight shout (batch 151)', () => {
  for (const name of ['elite', 'matriarch', 'warden', 'prism', 'mu']) {
    it(name + ': doing what it says clears the attack; ignoring it does not', () => {
      const deaf = play(name, false);
      const good = play(name, true);
      expect(deaf.heard).toBeGreaterThan(5);
      expect(good.heard).toBeGreaterThan(5);
      expect(deaf.hit / deaf.heard).toBeGreaterThan(0.4);
      expect(good.hit / good.heard).toBeLessThanOrEqual(0.1);
    });
  }

  it('quiet until two standard hits close together; quiet again after the help runs out', () => {
    const { w, inp } = sets['matriarch']!();
    const p = w.player;
    let heard = 0;
    w.onShout = () => { heard++; };
    // Held in mid den, so her rolls really come at him (playtest 2026-12-26: by the gate she
    // parks on him, and a ball already on him is no longer shouted).
    const mid = R3.denX + 420;
    const run = (s: number) => { for (let i = 0; i < HZ * s; i++) { p.iframes = 1e9; p.x = mid; step(w, inp); } };
    run(20);
    expect(heard).toBe(0);
    p.wisps -= 4;
    run(CONFIG.world.shoutLossGapS + 1);
    p.wisps -= 4;
    run(12);
    expect(heard).toBe(0);
    p.wisps -= 4;
    run(1);
    p.wisps -= 4;
    run(15);
    expect(heard).toBeGreaterThan(0);
    run(CONFIG.world.shoutHelpS);
    heard = 0;
    run(20);
    expect(heard).toBe(0);
  });
});

// Playtest 2026-12-26 (fault "elite"): "Jump!" was shouted at the Elite's roll where a jump on
// the spot cannot clear it: under the arena's two blocks (his head stops at -100 px, the ball
// is 110 px tall) and by the walls (the ball stops under him and he comes down on it). The
// arrow now leans the way that clears it. A bot walks to places all over the arena between
// shouts and does only what the word and the arrow say.
// The Matriarch's den has the same two traps (her shelf, the walls), so she shares the way out.
// Her Shake's mites are cleared: the shout is for her roll, and this bot never fights. The
// Warden's hounds are kept away, as in play().
function roam(name: string, hp: number, obey: boolean, lagS: number): { heard: number; hit: number; leaned: number } {
  const { w, inp, lo, hi } = sets[name]!();
  const ball = name === 'elite' ? w.arena.elite : w.den.boss;
  if (name === 'warden') w.warden.members[0]!.hp = hp;
  else if (name === 'prism') w.prism.hp = hp;
  else {
    ball!.hp = hp + 1;
    w.hairballs.hit(ball!);
  }
  const seen: number[] = [];
  const lag = Math.round(lagS * HZ);
  let act = 0;
  let move = false;
  let dir = 0;
  let wait = -1;
  let openT = 0;
  let base = 0;
  let heard = 0;
  let hit = 0;
  let leaned = 0;
  let place = 0;
  let walked = 0;
  w.onShout = (k) => {
    move = k === 'n.shout.move';
    if (openT > 0 && w.player.hurts > base) hit++;
    wait = Math.round(0.35 * HZ);
    openT = Math.round(1.6 * HZ);
    base = w.player.hurts;
    heard++;
    if (w.shoutDir !== 0) leaned++;
    place++;
    walked = 0;
  };
  for (let i = 0; i < HZ * 240 && w.player.deaths === 0; i++) {
    const p = w.player;
    if (p.state === PState.Play) p.wisps = 20;
    (w as unknown as { shoutHelp: number }).shoutHelp = 100;
    seen.push(w.shoutDir);
    w.mites.pool.releaseAll();
    if (w.warden.fightOn) for (let m = 1; m < 4; m++) w.warden.members[m]!.x = 1000;
    let mx = 0;
    let held: number[] = [];
    if (obey && wait >= 0 && wait-- === 0) {
      act = Math.round((move ? 0.55 : 0.9) * HZ);
      dir = w.shoutDir;
    }
    if (act > 0 && move) {
      act--;
      if ((w.prism.fightOn ? w.prism.splitOut(p.x, 14) : w.warden.slamOut(p.x, 14)) !== 0) mx = dir;
    } else if (act > 0) {
      act--;
      held = [A.Jump];
      mx = seen[Math.max(0, seen.length - 1 - lag)]!;
    } else if (openT === 0) {
      // 37 places across the arena in a mixed order; the next one after 4 s with no shout.
      const x = lo - 20 + (((place * 13) % 37) * (hi - lo + 60)) / 36;
      if (Math.abs(p.x - x) > 5) mx = p.x < x ? 1 : -1;
      if (++walked > 4 * HZ) {
        place++;
        walked = 0;
      }
    }
    step(w, inp, held, mx);
    if (openT > 0 && --openT === 0 && p.hurts > base) hit++;
  }
  return { heard, hit, leaned };
}

describe('the shout all over the arena (playtest 2026-12-26)', () => {
  // The balls at full size, smaller, half, and nearly unravelled; the Warden whole and in its
  // fast last stand.
  const cases: [string, number[]][] = [
    ['elite', [CONFIG.elite.hp - 1, 19, 11, 2]],
    ['matriarch', [CONFIG.matriarch.hp - 1, 38, 25, 12, 2]],
    ['warden', [CONFIG.warden.wardenHp, 2]],
    ['prism', [CONFIG.prism.hp, 2]],
  ];
  for (const [name, hps] of cases) {
    for (const hp of hps) {
      it(name + ' at ' + hp + ' HP: doing what the word and arrow say clears the attack', () => {
        const deaf = roam(name, hp, false, 0);
        expect(deaf.heard).toBeGreaterThan(20);
        expect(deaf.hit / deaf.heard).toBeGreaterThan(0.4);
        // The arrow's turns followed at once, and a slow 0.15 s later.
        for (const lagS of [0, 0.15]) {
          const good = roam(name, hp, true, lagS);
          expect(good.heard).toBeGreaterThan(20);
          expect(good.leaned).toBeGreaterThan(0);
          expect(good.hit / good.heard).toBeLessThanOrEqual(0.1);
        }
      });
    }
  }

  it('mu: no Jump! while he stands under its bumper lip (a jump only bumps his head)', () => {
    const { w, inp } = sets['mu']!();
    const CO = CONFIG.coldOpen;
    let under = 0;
    let far = 0;
    let shouts = 0;
    w.onShout = () => { shouts++; };
    for (const gap of [20, 200]) {
      shouts = 0;
      let dashes = 0;
      let was = false;
      for (let i = 0; i < HZ * 90 && dashes < 3; i++) {
        const p = w.player;
        p.wisps = 20;
        p.iframes = 1e9;
        (w as unknown as { shoutHelp: number }).shoutHelp = 100;
        const tell = w.mu.state === MuMove.DashTell;
        // Held on the floor in front of it through each dash tell.
        if (tell) p.place(w.mu.x + w.mu.dir * (CO.muW / 2 + gap), R7.floorY);
        if (tell && !was) dashes++;
        was = tell;
        step(w, inp);
      }
      expect(dashes).toBe(3);
      if (gap === 20) under = shouts;
      else far = shouts;
    }
    expect(under).toBe(0);
    expect(far).toBeGreaterThan(0);
  });
});

// Playtest 2026-12-26 (fault "prism"): at the arena's right end the Split's "Move!" pointed into
// the wall, and where the ends push two beams together it pointed out of one into the other.
// He stands at every 4th px of the arena (or walks a step or two aside once it has aimed) as
// the Split comes, and does what the arrow says a slow 0.35 s after the shout.
describe('the Split shout at every place in the arena (playtest 2026-12-26, prism)', () => {
  const lo = R6_ARENA_X + CONFIG.eliteArena.gateW + CONFIG.player.bodyHalfW;
  const hi = R6.prismExitX! - CONFIG.player.bodyHalfW;
  for (const hp of [CONFIG.prism.hp, 2]) {
    it('at ' + hp + ' HP the arrow leads him out of the light', () => {
      const { w, inp } = sets['prism']!();
      const p = w.player;
      const pr = w.prism as unknown as { hp: number; moves: number; state: number; t: number };
      const bad: string[] = [];
      let heard = 0;
      let deafHit = 0;
      w.onShout = () => { heard++; };
      const one = (x: number, drift: number, obey: boolean): boolean => {
        pr.hp = hp;
        pr.moves = 2;
        pr.state = PMove.Idle;
        pr.t = 0;
        p.place(x, R6.floorY);
        p.iframes = 0;
        const base = p.hurts;
        const n0 = heard;
        let wait = -1;
        let aimed = false;
        for (let i = 0; i < HZ * 4 && (!aimed || w.prism.state !== PMove.Idle); i++) {
          p.wisps = 20;
          (w as unknown as { shoutHelp: number }).shoutHelp = 100;
          if (!aimed && w.prism.state === PMove.SplitTell) {
            aimed = true;
            p.place(Math.min(hi, Math.max(lo, x + drift)), R6.floorY);
          }
          if (heard > n0 && wait < 0) wait = Math.round(0.35 * HZ);
          if (wait > 0) wait--;
          step(w, inp, [], obey && wait === 0 && w.prism.splitOut(p.x, 14) !== 0 ? w.shoutDir : 0);
        }
        expect(aimed).toBe(true);
        // No shout: he was clear of every beam already.
        if (heard === n0) expect(p.hurts).toBe(base);
        return p.hurts > base;
      };
      for (let x = lo; x <= hi; x += 4) {
        for (const drift of [-6, 0, 6]) {
          if (one(x, drift, false)) deafHit++;
          if (one(x, drift, true)) bad.push(x + (drift < 0 ? '' : '+') + drift);
        }
      }
      expect(deafHit).toBeGreaterThan(100);
      expect(bad).toEqual([]);
    });
  }
});
