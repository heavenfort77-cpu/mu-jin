import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { R4 } from '../../src/game/rooms';
import { Mode, Role, WState, type Member, type Target } from '../../src/game/warden';
import { World } from '../../src/game/world';
import { PState } from '../../src/game/player';
import { cueGain, S } from '../../src/core/sfx';
import { recordSfx } from './sfxRec';

// Batch 20: R4's boss set after Pac-Man's ghosts (decision 143).
const C = CONFIG.warden;
const P = CONFIG.player;
const HZ = CONFIG.loop.stepHz;
const TILE = C.tilePx;
// Expected fairness values, fixed here so a mutated CONFIG cannot move the bar.
const GAP = Math.round(0.6 * HZ);
const MIN_TELL = Math.round(0.4 * HZ);
const NEED = [Math.round(C.slamWindupS * HZ), Math.round(C.lungeWindupS * HZ)];

function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}

function inR4() {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enterAtNest(R4.id);
  const inp = new Input();
  return { w, inp };
}

// Batch 26: R4 has two screens before the arena; the fight tests start at its door with the
// crawl's mites, hairball and tape cleared (the route test walks the whole room).
const OFF = R4.wardenX - 960;
function walkIn(w: World, inp: Input) {
  if (w.player.x < R4.wardenX - 200) w.player.place(R4.wardenX - 150, R4.floorY);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  w.traps.count = 0;
  for (let i = 0; i < 600 && !w.warden.fightOn; i++) step(w, inp, [], 1);
}

// Always-true rules, checked every step (GDD 6 fairness; decision 143).
class Monitor {
  fails: string[] = [];
  private winStart = [-1, -1, -1, -1];
  private prevState = [0, 0, 0, 0];
  private prevX = [0, 0, 0, 0];
  private lastLiveEnd = -1e9;
  private n = 0;
  check(w: World) {
    const wd = w.warden;
    this.n++;
    let live = 0;
    let wind = 0;
    for (let i = 0; i < 4; i++) {
      const m = wd.members[i]!;
      const was = this.prevState[i]!;
      if (m.state === WState.Windup && was !== WState.Windup) {
        this.winStart[i] = this.n;
        if (wd.mode === Mode.Scatter && !(m.role === Role.Warden && wd.elroy())) this.fail('wind-up started in scatter');
      }
      if (m.state === WState.Live && was === WState.Windup) {
        const len = this.n - this.winStart[i]!;
        if (len < NEED[m.role === Role.Warden ? 0 : 1]! || len < MIN_TELL) this.fail(`tell ${len} steps`);
        if (this.n - this.lastLiveEnd < GAP) this.fail(`gap ${this.n - this.lastLiveEnd} steps`);
      }
      if (was === WState.Live && m.state !== WState.Live) this.lastLiveEnd = this.n;
      if (m.state === WState.Live) live++;
      if (m.state === WState.Windup) wind++;
      if (this.n > 1 && m.role === Role.Warden && m.state === WState.Move && was === WState.Move) {
        if (Math.abs(m.x - this.prevX[i]!) > C.wardenSpeed * 1.4 + 1e-6) this.fail('Warden over 1.4x speed');
      }
      this.prevState[i] = m.state;
      this.prevX[i] = m.x;
    }
    if (live > 1) this.fail('two strikes live');
    if (wind > 2) this.fail('three wind-ups');
  }
  private fail(s: string) {
    if (this.fails.length < 5) this.fails.push(s);
  }
}

interface Skill {
  // Steps before the bot reacts to a wind-up pose.
  react: number;
  heal: boolean;
}
const EXPERT: Skill = { react: Math.round(0.15 * HZ), heal: false };
const AVERAGE: Skill = { react: Math.round(0.28 * HZ), heal: true };
const NOVICE: Skill = { react: Math.round(0.36 * HZ), heal: true };

// Needle bot: reacts to a pose after `react` steps. A lunge coming its way: jump. A slat
// column over it: walk out (through the Warden if nearer). Otherwise it goes for the
// Warden, slashes larvae in reach, and heals in scatter when low (average and novice).
function fight(w: World, inp: Input, sk: Skill, mon: Monitor, maxS = 400) {
  const wd = w.warden;
  let lastSlash = -99;
  let t = 0;
  const r = P.coreR + 6;
  for (t = 0; t < HZ * maxS && !wd.done && w.player.deaths === 0; t++) {
    const p = w.player;
    const held: number[] = [];
    let mx = 0;
    let dodging = false;
    for (let i = 0; i < 4; i++) {
      const m: Member = wd.members[i]!;
      const seen = (m.state === WState.Windup && m.t >= sk.react) || m.state === WState.Live;
      if (!seen) continue;
      if (m.role === Role.Warden) {
        const a = m.x + m.dir * C.slamNearPx;
        const b = m.x + m.dir * C.slamFarPx;
        const lo = Math.min(a, b) - r - 4;
        const hi = Math.max(a, b) + r + 4;
        if (p.x > lo && p.x < hi) {
          const toLo = p.x - lo;
          const toHi = hi - p.x;
          const goLo = (toLo <= toHi && lo > wd.left) || hi >= wd.right;
          mx = goLo ? -1 : 1;
          dodging = true;
        }
      } else {
        const ahead = (p.x - m.x) * m.dir;
        const left = m.state === WState.Live ? 0 : NEED[1]! - m.t;
        const under = p.y > R4.floorY - 2 && R4.solids.some((v, k) => k % 4 === 1 && v < R4.floorY && v > R4.floorY - C.lungeHeadroomPx && Math.abs(p.x - (R4.solids[k - 1]! + R4.solids[k + 1]! / 2)) < R4.solids[k + 1]! / 2 + 14);
        if (under && ahead > -C.larvaW && ahead < C.lungePx + C.larvaW + 20) {
          // Under a slat stub a jump would bump its head: walk out from under it first.
          mx = (p.x - m.x) * m.dir > 0 ? m.dir : -m.dir;
          dodging = true;
        } else if (ahead > -C.larvaW && ahead < C.lungePx + C.larvaW + 20 && left <= 8 && p.onGround) {
          // A held Jump must be let go for a step before it can press again.
          if (inp.held[A.Jump] === 0) held.push(A.Jump);
          dodging = true;
        }
      }
    }
    if (!p.onGround && p.vy < 0) held.push(A.Jump);
    if (!dodging) {
      const boss = wd.members[0]!;
      const dx = boss.x - p.x;
      let near = -1;
      for (let i = 1; i < 4; i++) {
        const m = wd.members[i]!;
        if (m.state !== WState.Down && Math.abs(m.x - p.x) < 44) near = i;
      }
      const busy = boss.state === WState.Windup || boss.state === WState.Live;
      const low = p.wisps <= 8 && p.dust >= P.healCost;
      if (sk.heal && low && wd.mode === Mode.Scatter && !wd.elroy() && near < 0 && Math.abs(dx) > 150 && p.onGround) {
        held.push(A.Heal);
      } else if (near >= 0) {
        p.facing = wd.members[near]!.x > p.x ? 1 : -1;
        if (t - lastSlash > 18) {
          held.push(A.Slash);
          lastSlash = t;
        }
      } else if (!busy) {
        mx = Math.abs(dx) > 34 ? Math.sign(dx) : 0;
        if (Math.abs(dx) < 50 && t - lastSlash > 18) {
          p.facing = dx > 0 ? 1 : -1;
          held.push(A.Slash);
          lastSlash = t;
        }
      } else if (boss.state === WState.Recover || boss.state === WState.Live) {
        if (Math.abs(dx) < 50 && t - lastSlash > 18 && (p.x - boss.x) * boss.dir < 0) {
          p.facing = dx > 0 ? 1 : -1;
          held.push(A.Slash);
          lastSlash = t;
        }
      }
    }
    const hb = w.player.hurts;
    if (process.env.WTRACE && t >= Number(process.env.WTRACE) * HZ - 30 && t <= Number(process.env.WTRACE) * HZ + 2) {
      const f = wd.members[2]!;
      console.log(`tr ${t} p=${p.x.toFixed(0)},${p.y.toFixed(1)} vy=${p.vy.toFixed(2)} g=${p.onGround} st=${p.state} held=${held.join(',')} mx=${mx} fl=${f.state}@${f.x.toFixed(0)} t${f.t} bossSt=${wd.members[0]!.state} t${wd.members[0]!.t}`);
    }
    step(w, inp, held, mx);
    mon.check(w);
    if (w.player.hurts !== hb && process.env.WDEBUG) {
      const ms = wd.members.map((m) => `${m.role}:${m.state}@${m.x.toFixed(0)}d${m.dir}t${m.t}`).join(' ');
      console.log(`hit t=${(t / HZ).toFixed(2)} p=${p.x.toFixed(0)},${p.y.toFixed(0)} g=${p.onGround} ${ms}`);
    }
  }
  return { s: t / HZ, hits: w.player.hurts, died: w.player.deaths > 0, won: wd.done };
}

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
