import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { R4 } from '../../src/game/rooms';
import { Mode, WState, type Member, type Target } from '../../src/game/warden';
import { World } from '../../src/game/world';
import { PState } from '../../src/game/player';
import { cueGain, S } from '../../src/core/sfx';
import { recordSfx } from './sfxRec';
import { AVERAGE, EXPERT, inR4, Monitor, NOVICE, step, walkIn, wardenFight as fight, type Skill } from './bots';

// Batch 20: R4's boss set after Pac-Man's ghosts (decision 143).
const C = CONFIG.warden;
const HZ = CONFIG.loop.stepHz;
const TILE = C.tilePx;
// The fight bots and the fairness monitor live in ./bots (batch 32).
// Batch 26: the arena starts two screens into R4.
const OFF = R4.wardenX - 960;

function target(x: number, facing: number): Target {
  return { x, y: R4.floorY, facing, onGround: true };
}

describe("R4's boss set: four rules, one team (decision 143)", () => {
  it('each member follows its own rule, and all go home in scatter', () => {
    const { w, inp } = inR4();
    walkIn(w, inp);
    const wd = w.warden;
    wd.mode = Mode.Chase;
    const [boss, amb, fl, shy] = wd.members as Member[];
    boss!.x = (1700 + OFF);
    shy!.x = (1200 + OFF);
    const t = target((1400 + OFF), 1);
    expect(wd.target(boss!, t)).toBe((1400 + OFF));
    expect(wd.target(amb!, t)).toBe((1400 + OFF) + 4 * TILE);
    expect(wd.target(fl!, t)).toBe(2 * ((1400 + OFF) + 2 * TILE) - (1700 + OFF));
    // The shy one: 200 px away (8+ tiles) it chases; closer it heads for its corner.
    expect(wd.target(shy!, t)).toBe((1400 + OFF));
    shy!.x = (1350 + OFF);
    expect(wd.target(shy!, t)).toBe(wd.left);
    expect(wd.target(amb!, target((1400 + OFF), -1))).toBe((1400 + OFF) - 4 * TILE);
    wd.mode = Mode.Scatter;
    expect(wd.target(boss!, t)).toBe(wd.right);
    expect(wd.target(amb!, t)).toBe(wd.left);
    expect(wd.target(fl!, t)).toBe(wd.right);
    // Few dots left: the Warden never rests.
    boss!.hp = Math.floor(C.wardenHp * C.elroyAtK);
    expect(wd.target(boss!, t)).toBe((1400 + OFF));
    // Targets never leave the arena.
    wd.mode = Mode.Chase;
    expect(wd.target(fl!, target(wd.right - 10, 1))).toBe(wd.right);
  });

  it('scatter comes on a clock, the team turns round together, and no wind-up starts in it', () => {
    const { w, inp } = inR4();
    walkIn(w, inp);
    const wd = w.warden;
    const mon = new Monitor();
    const switches: number[] = [];
    let mode = wd.mode;
    for (let i = 0; i < HZ * 25; i++) {
      const before = wd.members.map((m) => m.dir);
      const wasMoving = wd.members.map((m) => m.state === WState.Move);
      step(w, inp);
      mon.check(w);
      if (wd.mode !== mode) {
        mode = wd.mode;
        switches.push(Math.round((wd.stepN / HZ) * 10) / 10);
        // Members moving on both sides of the switch (one leaving its recover pose in that
        // very step was not moving to turn; batch 26's longer room made that coincide).
        const turned = wd.members.filter((m, k) => wasMoving[k] && m.state === WState.Move && m.dir === -before[k]!).length;
        const moving = wd.members.filter((m, k) => wasMoving[k] && m.state === WState.Move).length;
        expect(moving).toBeGreaterThan(0);
        expect(turned).toBe(moving);
      }
    }
    expect(switches.slice(0, 4)).toEqual([2, 9, 12, 19]);
    expect(mon.fails).toEqual([]);
  });

  it('bodies never hurt: walking through every member costs nothing', () => {
    const { w, inp } = inR4();
    walkIn(w, inp);
    const wd = w.warden;
    wd.mode = Mode.Scatter;
    for (const m of wd.members) {
      m.cd = 99999;
      m.state = WState.Move;
    }
    for (let i = 0; i < HZ * 4; i++) step(w, inp, [], i < HZ * 2 ? 1 : -1);
    expect(w.player.hurts).toBe(0);
  });

  const bots: [string, Skill][] = [
    ['expert', EXPERT],
    ['average', AVERAGE],
    ['novice', NOVICE],
  ];
  const results: string[] = [];
  for (const [name, sk] of bots) {
    it(`${name} bot: fight runs with every rule holding`, () => {
      const { w, inp } = inR4();
      walkIn(w, inp);
      const mon = new Monitor();
      const r = fight(w, inp, sk, mon);
      results.push(`${name}: ${r.won ? 'won' : r.died ? 'died' : 'timeout'} ${r.s.toFixed(1)} s, hits ${r.hits}, strikes ${w.warden.strikes}, scatters ${w.warden.scatters}`);
      console.log(results[results.length - 1]);
      expect(mon.fails).toEqual([]);
      expect(w.warden.strikes).toBeGreaterThan(10);
      if (sk === EXPERT) {
        // No trap: a player who reacts to every pose in 0.15 s is never hit.
        expect(r.hits).toBe(0);
        expect(r.won).toBe(true);
      }
    });
  }

  it('expert is never hit from several starting spots', () => {
    for (const dx of [0, 140, 300, 520]) {
      const { w, inp } = inR4();
      walkIn(w, inp);
      w.player.x += dx;
      const mon = new Monitor();
      const r = fight(w, inp, EXPERT, mon, 90);
      expect(mon.fails, `start +${dx}`).toEqual([]);
      expect(r.hits, `start +${dx}`).toBe(0);
    }
  });

  it('a larva never lunges at him under a slat stub (a jump there would bump its head)', () => {
    const { w, inp } = inR4();
    walkIn(w, inp);
    const wd = w.warden;
    const stub = R4.solids[2 * 4]!;
    wd.mode = Mode.Chase;
    wd.modeT = -99999;
    for (const m of wd.members) m.cd = 99999;
    const amb = wd.members[1]!;
    amb.cd = 0;
    w.player.x = stub + 60;
    amb.x = stub + 60 + 80;
    for (let i = 0; i < 20; i++) step(w, inp);
    expect(amb.state).toBe(WState.Move);
    w.player.x = stub + 160;
    amb.x = stub + 160 + 80;
    let wound = false;
    for (let i = 0; i < 20; i++) {
      step(w, inp);
      if (amb.state === WState.Windup) wound = true;
    }
    expect(wound).toBe(true);
  });

  it('a curled larva drops motes and crawls back from its corner', () => {
    const heard = recordSfx();
    const { w, inp } = inR4();
    walkIn(w, inp);
    const wd = w.warden;
    const amb = wd.members[1]!;
    amb.x = w.player.x + 30;
    amb.cd = 99999;
    const hits = w as unknown as { wardenHits: (b: Float32Array, id: number, n: number, bolt: boolean) => boolean };
    const motes = w.motes.count;
    for (let k = 0; k < C.larvaHp; k++) hits.wardenHits(Float32Array.of(amb.x - 5, R4.floorY - 20, 10, 20), 1000 + k, 1, false);
    expect(w.motes.count - motes).toBe(C.larvaMotes);
    expect(amb.state).toBe(WState.Down);
    expect(wd.curls).toBe(1);
    // Hit stop holds the world still for a few steps after each hit (batch 11).
    for (let i = 0; i < Math.round(C.larvaDownS * HZ) + 2 + w.hitStops; i++) step(w, inp);
    expect(amb.state).not.toBe(WState.Down);
    expect(Math.abs(amb.x - wd.left)).toBeLessThan(C.ambushSpeed * 3);
    // Batch 25: the curl pops; the squeak on return is heard only within a screen of him.
    expect(heard[S.popKill]).toBe(1);
    expect(heard[S.larvaSqueak]).toBe(cueGain(wd.left) > 0 ? 1 : 0);
  });

  it('the Warden crumbles: gate opens, larvae curl for good; a death inside resets the fight', () => {
    const { w, inp } = inR4();
    walkIn(w, inp);
    const wd = w.warden;
    expect(R4.solids[R4.gateSolid * 4]).toBe(R4.wardenX);
    w.player.wisps = 0;
    w.player.hurt(4, 0);
    for (let i = 0; i < HZ * 6 && w.player.state !== PState.Play; i++) step(w, inp);
    expect(wd.fightOn).toBe(false);
    expect(w.remnantX).toBe(R4.wardenX - C.remnantOutPx);
    walkIn(w, inp);
    const boss = wd.members[0]!;
    boss.hp = 1;
    const heard = recordSfx();
    wd.hitBox(Float32Array.of(boss.x - 5, R4.floorY - 30, 10, 30), 7777, 1, R4.floorY);
    step(w, inp);
    expect(wd.done).toBe(true);
    expect(w.wardenWins).toBe(1);
    expect(R4.solids[R4.gateSolid * 4]).toBeLessThan(0);
    expect(wd.members.filter((m) => m.state === WState.Down).length).toBe(4);
    expect(heard[S.bossDown]).toBe(1);
  });

  it('batch 25: the Warden winds up with the big tell and its slam lands with an impact', () => {
    const { w, inp } = inR4();
    walkIn(w, inp);
    const heard = recordSfx();
    const boss = w.warden.members[0]!;
    for (let i = 0; i < HZ * 30 && heard[S.slamImpact] === 0; i++) {
      w.player.iframes = 1e9;
      w.player.x = boss.x - 60;
      step(w, inp);
    }
    expect(heard[S.tellBig]).toBeGreaterThan(0);
    expect(heard[S.slamImpact]).toBeGreaterThan(0);
  });
});

// Mutation checks: the monitor and the expert bot must catch a broken team.
describe('the fairness monitor catches broken rules (mutation)', () => {
  function run(mutate: (w: World) => void) {
    const { w, inp } = inR4();
    mutate(w);
    walkIn(w, inp);
    const mon = new Monitor();
    const r = fight(w, inp, EXPERT, mon, 60);
    return { fails: mon.fails, hits: r.hits };
  }
  it('strikes not scheduled around each other', () => {
    const r = run((w) => {
      w.warden.mayStart = () => true;
    });
    expect(r.fails.length).toBeGreaterThan(0);
  });
  it('a slam tell under 0.4 s', () => {
    const c = C as unknown as { slamWindupS: number };
    const old = c.slamWindupS;
    c.slamWindupS = 0.2;
    try {
      const r = run(() => undefined);
      expect(r.fails.length + r.hits).toBeGreaterThan(0);
    } finally {
      c.slamWindupS = old;
    }
  });
});
