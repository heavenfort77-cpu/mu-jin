import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { BState } from '../../src/game/hairballs';
import { PState } from '../../src/game/player';
import { ROOMS, RoomId, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step } from './bots';

// Playtest 2026-12-26: a player still reading the screen was hit 0.9 s after a door (R1 from
// R3) and 1.9 s after a respawn (R3's nest). The arrival grace (CONFIG.arrive).
const HZ = CONFIG.loop.stepHz;
const AR = CONFIG.arrive;
const MIN = Math.round(AR.minS * HZ);
const IDLE = Math.round(AR.idleS * HZ);
// The project rule: a tell of at least 0.4 s before any hit.
const TELL = Math.round(0.4 * HZ);
const T0 = [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone, Gain.Shortcut];
const T3 = [...T0, Gain.WardenDone, Gain.Compress, Gain.Pin, Gain.CordR4, Gain.PrismDone, Gain.Dash, Gain.Wire, Gain.CordR6, Gain.CordR9, Gain.CordR12, Gain.Robe, Gain.Goggles];
const STAGES: [string, number[]][] = [['start', []], ['T0', T0], ['T3', T3]];

function make(gains: number[] = []) {
  const w = new World();
  for (const g of gains) w.gains[g] = 1;
  const t = gains.length > 0;
  w.arena.setProgress(t, t, t);
  w.applyGains();
  w.applyLoadout();
  return { w, inp: new Input(), p: w.player };
}
function name(id: number): string {
  return Object.keys(RoomId)[Object.values(RoomId).indexOf(id as never)]!;
}
// Into a room the way the game does it: through the fade.
function goIn(w: World, inp: Input, r: number, x: number, y: number): void {
  (w as unknown as { startFade(room: RoomDef, x: number, respawn: boolean, y: number): void }).startFade(ROOMS[r]!, x, false, y);
  while (w.fadeT >= 0) step(w, inp);
}
// Every way in: room id, x, y and how.
function waysIn(): [number, number, number, string][] {
  const out: [number, number, number, string][] = [];
  for (const r of ROOMS) {
    for (let i = 0; i < r.doors.length; i += 8) out.push([r.doors[i + 4]!, r.doors[i + 5]!, r.doors[i + 6]!, `door from ${name(r.id)}`]);
    if (r.exitL >= 0) out.push([r.exitL, ROOMS[r.exitL]!.w - 40, ROOMS[r.exitL]!.floorY, `edge from ${name(r.id)}`]);
    if (r.exitR >= 0) out.push([r.exitR, 40, ROOMS[r.exitR]!.floorY, `edge from ${name(r.id)}`]);
    if (r.nestX >= 0) out.push([r.id, r.nestX, r.floorY, 'nest']);
  }
  return out;
}
const nests = ROOMS.filter((r) => r.nestX >= 0);
const fighting = (w: World) => w.arena.fightOn || w.den.fightOn || w.warden.fightOn || w.prism.fightOn || w.mu.on;

describe('playtest fault (arrive): the arrival grace', () => {
  it('the minimum and the idle limit are at least the shortest honest tell', () => {
    expect(MIN).toBeGreaterThanOrEqual(TELL);
    expect(IDLE).toBeGreaterThan(MIN);
  });

  for (const [st, gains] of STAGES) {
    it(`${st}: standing still after every way in, no hit in the first ${AR.idleS} s plus a tell`, () => {
      const bad: string[] = [];
      let boss = 0;
      for (const [r, x, y, how] of waysIn()) {
        const { w, inp, p } = make(gains);
        goIn(w, inp, r, x, y);
        for (let i = 0; i < IDLE + TELL && p.hurts === 0; i++) {
          step(w, inp);
          // The shelf drop into the den lands in the boss's pit: her fight, not a creature's.
          if (fighting(w)) { boss++; break; }
        }
        if (p.hurts > 0) bad.push(`${name(r)} ${how}: hit at ${(w.playSteps / HZ).toFixed(1)} s, cause ${p.cause}`);
      }
      expect(bad).toEqual([]);
      expect(boss).toBeLessThanOrEqual(1);
    });

    it(`${st}: Continue at every nest, standing still, is safe for 60 s`, () => {
      const bad: string[] = [];
      for (const r of nests) {
        const { w, inp, p } = make(gains);
        w.enterAtNest(r.id);
        for (let i = 0; i < 60 * HZ && p.hurts === 0; i++) step(w, inp);
        if (p.hurts + p.hazardHits > 0) bad.push(`${name(r.id)}: hit at ${(w.playSteps / HZ).toFixed(1)} s, cause ${p.cause}`);
      }
      expect(bad).toEqual([]);
    });
  }

  it('a respawn at every nest is safe for 60 s, and keeps the Remnant', () => {
    const bad: string[] = [];
    for (const r of nests) {
      const { w, inp, p } = make(T3);
      w.enterAtNest(r.id);
      p.dust = 40;
      p.wisps = 1;
      p.hurt(9, 0);
      for (let i = 0; i < 10 * HZ && (p.state !== PState.Play || w.fadeT >= 0); i++) step(w, inp);
      expect(p.state).toBe(PState.Play);
      const dust = w.remnantDust;
      const h0 = p.hurts;
      for (let i = 0; i < 60 * HZ; i++) step(w, inp);
      if (p.hurts > h0 || p.deaths !== 1 || w.remnantDust !== dust) bad.push(`${name(r.id)}: hits ${p.hurts - h0}, deaths ${p.deaths}, remnant ${w.remnantDust}`);
    }
    expect(bad).toEqual([]);
  });

  it('no creature stands on him, or even close, when a long wait at a nest ends', () => {
    let least = 1e9;
    for (const r of nests) {
      const { w, inp, p } = make(T3);
      w.enterAtNest(r.id);
      for (let i = 0; i < 60 * HZ; i++) {
        step(w, inp);
        for (const pool of [w.mites.pool, w.fish.pool, w.roaches.pool, w.fleas.pool, w.hairballs.pool]) {
          for (let k = 0; k < pool.count; k++) least = Math.min(least, Math.abs(pool.active[k]!.x - p.x));
        }
      }
    }
    expect(least).toBeGreaterThanOrEqual(AR.keepPx);
  });

  it('his first act ends it, and a hit then still has its full tell', () => {
    for (const [held, move] of [[[A.Jump], 0], [[A.Heal], 0], [[], 1], [[A.Slash], 0], [[A.Ability], 0]] as [number[], number][]) {
      const { w, inp, p } = make();
      w.enterAtNest(RoomId.R3);
      for (let i = 0; i < 20 * HZ; i++) step(w, inp);
      expect(w.arriveT).toBeGreaterThan(0);
      step(w, inp, held, move);
      expect(w.arriveT).toBe(-1);
      let n = 0;
      for (; n < 60 * HZ && p.hurts === 0; n++) step(w, inp);
      expect(p.hurts).toBe(1);
      expect(n).toBeGreaterThanOrEqual(TELL);
    }
  });

  it('a direction held through the door counts as acting: noticed after the minimum, and hit', () => {
    // R3's left door leads to R1, 130 px from a hairball; he holds left all through.
    const { w, inp, p } = make();
    const r3 = ROOMS[RoomId.R3]!;
    let d = -1;
    for (let i = 0; i < r3.doors.length; i += 8) if (r3.doors[i + 4] === RoomId.R1) d = i;
    w.enter(r3, r3.doors[d]! + r3.doors[d + 2]! / 2, r3.doors[d + 1]! + r3.doors[d + 3]!);
    step(w, inp);
    step(w, inp, [A.Up]);
    for (let i = 0; i < HZ && w.room.id !== RoomId.R1; i++) step(w, inp, [], -1);
    while (w.fadeT >= 0) step(w, inp, [], -1);
    expect(w.room.id).toBe(RoomId.R1);
    let n = 0;
    let noticed = -1;
    for (; n < 10 * HZ && p.hurts === 0; n++) {
      step(w, inp, [], n < MIN ? -1 : 0);
      if (noticed < 0 && w.hairballs.anyTell()) noticed = n + 1;
    }
    expect(noticed).toBe(MIN + 1);
    expect(p.hurts).toBe(1);
    expect(n).toBeGreaterThanOrEqual(MIN + 1);
  });

  it('no free damage: his attack ends it at once, on the step it starts', () => {
    const { w, inp } = make();
    w.enter(ROOMS[RoomId.R1]!, w.room.w);
    const b = w.hairballs.pool.active[0]!;
    goIn(w, inp, RoomId.R1, b.x + 130, ROOMS[RoomId.R1]!.floorY);
    step(w, inp);
    expect(w.arriveT).toBeGreaterThanOrEqual(0);
    step(w, inp, [A.Slash]);
    expect(w.arriveT).toBe(-1);
    expect(w.hairballs.pool.active.some((o, i) => i < w.hairballs.pool.count && o.state === BState.RollTell)).toBe(true);
  });

  it('a boss fight ends it', () => {
    const { w, inp } = make([Gain.CableA]);
    const r3 = ROOMS[RoomId.R3]!;
    goIn(w, inp, RoomId.R3, r3.w - 200, r3.floorY);
    for (let i = 0; i < 4 && !w.den.fightOn; i++) step(w, inp);
    expect(w.den.fightOn).toBe(true);
    step(w, inp);
    expect(w.arriveT).toBe(-1);
  });
});

// Second fault: creatures gathered while he rested and hit him as he stood up.
describe('playtest fault (arrive 2): standing up from a rest', () => {
  // Rests at a nest long after the grace of coming in is over.
  function rested(r: number, gains: number[]) {
    const o = make(gains);
    o.w.enter(ROOMS[r]!, ROOMS[r]!.nestX);
    step(o.w, o.inp);
    step(o.w, o.inp, [A.Up]);
    expect(o.p.state).toBe(PState.Rest);
    for (let i = 0; i < 60 * HZ; i++) step(o.w, o.inp);
    return o;
  }

  it('rests 60 s, stands with a tap, waits: safe for 60 s at every nest', () => {
    const bad: string[] = [];
    for (const [st, gains] of STAGES) for (const r of nests) for (const key of ['jump', 'move']) {
      const { w, inp, p } = rested(r.id, gains);
      const at = w.playSteps;
      for (let i = 0; i < 6; i++) step(w, inp, key === 'jump' ? [A.Jump] : [], key === 'move' ? 1 : 0);
      expect(p.state).toBe(PState.Play);
      for (let i = 0; i < 60 * HZ && p.hurts === 0; i++) step(w, inp);
      if (p.hurts > 0) bad.push(`${st} ${name(r.id)} ${key}: hit ${((w.playSteps - at) / HZ).toFixed(1)} s after standing`);
    }
    expect(bad).toEqual([]);
  });

  it('walking on ends it after the minimum; a slash ends it at once', () => {
    const { w, inp } = rested(RoomId.R3, []);
    for (let i = 0; i < MIN; i++) step(w, inp, [], 1);
    expect(w.arriveT).toBe(MIN);
    step(w, inp, [], 1);
    expect(w.arriveT).toBe(-1);
    const b = rested(RoomId.R3, []);
    step(b.w, b.inp, [A.Slash]);
    expect(b.w.arriveT).toBe(-1);
  });

  it('no shield in a boss fight: with the gate shut no nest can be rested at', () => {
    const boss: [string, number[], number, number][] = [
      ['Elite', [], RoomId.R1, ROOMS[RoomId.R1]!.arenaX], ['Matriarch', [Gain.CableA], RoomId.R3, ROOMS[RoomId.R3]!.denX],
      ['Warden', T0, RoomId.R4, ROOMS[RoomId.R4]!.wardenX], ['Prism', T0, RoomId.R6, ROOMS[RoomId.R6]!.prismX!], ['Mu', T3, RoomId.R7, ROOMS[RoomId.R7]!.muGateX],
    ];
    for (const [who, gains, r, x] of boss) {
      const { w, inp, p } = make(gains);
      if (who === 'Elite') w.arena.setProgress(false, false, false);
      w.enter(ROOMS[r]!, x + 150);
      for (let i = 0; i < HZ && !fighting(w); i++) step(w, inp, [], 1);
      expect(fighting(w), who).toBe(true);
      // Pushes at the gate, jumping and pressing Up all the way, for 30 s.
      for (let i = 0; i < 30 * HZ && fighting(w); i++) {
        p.iframes = 9;
        step(w, inp, i % 50 < 35 ? [A.Jump] : i % 4 < 2 ? [A.Up] : [], -1);
      }
      expect(w.rests, who).toBe(0);
      // (Ways over or through a shut gate are the roof and floor fixes' own tests.)
      // Even put at the nest by force, a rest is the end of the fight, not a pause in it.
      expect(fighting(w), who).toBe(true);
      p.place(w.room.nestX, w.room.floorY);
      for (let i = 0; i < 10 && p.state !== PState.Rest; i++) step(w, inp, i % 4 < 2 ? [] : [A.Up]);
      expect(p.state, who).toBe(PState.Rest);
      expect(fighting(w), who).toBe(false);
    }
  });
});
