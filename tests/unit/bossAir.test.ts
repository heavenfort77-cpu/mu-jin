import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { BState } from '../../src/game/hairballs';
import { PState } from '../../src/game/player';
import { PMove } from '../../src/game/prism';
import { RState } from '../../src/game/roach';
import { R1, R4, R6, R6_ARENA_X, R8, type RoomDef } from '../../src/game/rooms';
import { WState } from '../../src/game/warden';
import { World } from '../../src/game/world';
import { NL } from '../../src/game/narration';
import { inR4, step, walkIn } from './bots';

// Batch 132 air rule (owner 2026-12-14 11:25: "a giant roll pushes air ahead of it, so jump
// and hold rides over it and platform ... apply to all boss larger then protagonist"): the
// Warden's slat crash, the Prism's hot spot and a Roach's gust lift a drifting dustball; the
// new arena platforms sit above a plain jump and below what a ride reaches.

type Sw = { airOn: boolean };
const WD = CONFIG.warden as unknown as Sw;
const PR = CONFIG.prism as unknown as Sw;
const RO = CONFIG.roach as unknown as Sw;
const keep = [WD.airOn, PR.airOn, RO.airOn] as const;
afterEach(() => {
  WD.airOn = keep[0];
  PR.airOn = keep[1];
  RO.airOn = keep[2];
});

// The platforms batch 132 added: the last solids of each arena room, height above the floor.
function newTops(room: RoomDef, n: number): number[] {
  const s = room.solids;
  const out: number[] = [];
  for (let k = s.length - 4 * n; k < s.length; k += 4) out.push(room.floorY - s[k + 1]!);
  return out;
}

// Jump (pressed on the floor), then hold Jump: moving `follow` while he rises (with the
// move's air), then toward the platform's middle once his feet clear its top. setup runs
// before each step (to keep a boss move going). Returns the highest his feet got above the
// floor and whether he came to rest on the platform.
function rideOnto(w: World, inp: Input, plat: number, follow: number, setup: (t: number) => void): { top: number; on: boolean; w: World } {
  const p = w.player;
  const s = w.room.solids;
  const k = plat * 4;
  const px = s[k]! + s[k + 2]! / 2;
  const py = s[k + 1]!;
  let top = 0;
  let over = false;
  for (let t = 0; t < 240; t++) {
    setup(t);
    if (p.y < py - 8) over = true;
    const mx = over ? (Math.abs(p.x - px) < 8 ? 0 : p.x < px ? 1 : -1) : follow;
    step(w, inp, [A.Jump], mx);
    top = Math.max(top, w.room.floorY - p.y);
    if (p.state === PState.Dead) break;
    if (t > 4 && p.onGround) return { top, on: Math.abs(p.y - py) < 2 && Math.abs(p.x - px) < s[k + 2]! / 2, w };
  }
  return { top, on: false, w };
}

function warden(on: boolean, plat = R4.solids.length / 4 - 1) {
  WD.airOn = on;
  const { w, inp } = inR4();
  walkIn(w, inp);
  expect(w.warden.fightOn).toBe(true);
  const m = w.warden.members[0]!;
  for (let i = 1; i < 4; i++) w.warden.members[i]!.x = R4.w - 120;
  // The slat lands with its far edge 40 px short of him, just past the platform's right end.
  const s = R4.solids;
  const x = s[plat * 4]! + s[plat * 4 + 2]! + 40;
  m.dir = 1;
  m.x = x - 40 - CONFIG.warden.slamFarPx;
  m.state = WState.Live;
  m.t = 0;
  m.landed = true;
  w.player.place(x, R4.floorY);
  w.player.iframes = 999;
  return rideOnto(w, inp, plat, 0, () => undefined);
}

function prism(on: boolean, plat: number) {
  PR.airOn = on;
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.Cling] = 1;
  w.gains[Gain.WardenDone] = 1;
  w.applyGains();
  w.enter(R6, R6_ARENA_X - 100);
  w.fish.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 300 && !w.prism.fightOn; i++) step(w, inp, [], 1);
  expect(w.prism.fightOn).toBe(true);
  const pr = w.prism;
  // A sweep starting at his feet just outside the platform's end, running away from it.
  const s = R6.solids;
  const k = plat * 4;
  const away = s[k]! - R6_ARENA_X < 300 ? 1 : -1;
  const x0 = away > 0 ? s[k]! + s[k + 2]! + 40 : s[k]! - 40;
  w.player.place(x0, R6.floorY);
  w.player.iframes = 999;
  pr.state = PMove.Sweep;
  pr.t = 0;
  pr.spotX = x0;
  pr.spotDir = away;
  pr.spotPasses = 1;
  return rideOnto(w, inp, plat, away, () => { if (pr.state !== PMove.Sweep) pr.state = PMove.Idle; });
}

function elite(plat: number) {
  const w = new World();
  w.gains.fill(0);
  w.enter(R1, R1.nestX);
  w.mites.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 900 && !w.arena.fightOn; i++) step(w, inp, [], 1);
  expect(w.arena.fightOn).toBe(true);
  const b = w.arena.elite!;
  // A roll coming at him from 300 px, just past the platform's right end.
  const s = R1.solids;
  const x = s[plat * 4]! + s[plat * 4 + 2]! + 40;
  w.player.place(x, R1.floorY);
  w.player.iframes = 999;
  b.x = x + 300;
  b.dir = -1;
  return rideOnto(w, inp, plat, 0, () => {
    if (b.state !== BState.Roll && b.x > x - 400) {
      b.state = BState.Roll;
      b.t = 0;
    }
  });
}

function roach(on: boolean) {
  RO.airOn = on;
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enter(R8, 300);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  w.roaches.pool.releaseAll();
  const inp = new Input();
  const r = w.roaches.spawnAt(300 - CONFIG.roach.halfW - 140, R8.floorY, 1)!;
  w.player.place(300, R8.floorY);
  w.player.iframes = 999;
  let top = 0;
  for (let t = 0; t < 60; t++) {
    if (t < CONFIG.roach.slamS * CONFIG.loop.stepHz) {
      r.state = RState.Slam;
      r.t = CONFIG.roach.strikeSteps + 1;
    }
    step(w, inp, [A.Jump], 0);
    top = Math.max(top, R8.floorY - w.player.y);
  }
  lastRoach = w;
  return top;
}
let lastRoach: World | null = null;

describe('air rule for the Warden, Prism and Roach (batch 132)', () => {
  const jump = 100;
  it('the new platforms are above a plain jump; each is reached by riding its boss move', () => {
    const n4 = R4.solids.length / 4;
    const n6 = R6.solids.length / 4;
    for (const h of [...newTops(R1, 2), ...newTops(R4, 1), ...newTops(R6, 2)]) expect(h).toBeGreaterThan(jump);
    expect(warden(true, n4 - 1).on).toBe(true);
    expect(prism(true, n6 - 2).on).toBe(true);
    expect(prism(true, n6 - 1).on).toBe(true);
    // The Elite's roll: its bow wave (batch 115).
    const n1 = R1.solids.length / 4;
    expect(elite(n1 - 2).on).toBe(true);
    expect(elite(n1 - 1).on).toBe(true);
  });

  it('switched off, the same tries are a plain jump and miss the platform', () => {
    const n4 = R4.solids.length / 4;
    const n6 = R6.solids.length / 4;
    const w = warden(false, n4 - 1);
    expect(w.on).toBe(false);
    expect(w.top).toBeLessThan(jump);
    const p = prism(false, n6 - 2);
    expect(p.on).toBe(false);
    expect(p.top).toBeLessThan(jump);
  });

  it('a Roach gust lifts a held jump to its gust height; off it shoves along the floor as before', () => {
    expect(roach(true)).toBeGreaterThan(CONFIG.roach.gustH);
    expect(roach(false)).toBeLessThan(jump);
  });

  // Batch 133: the narrator's ride hint is marked after the first ride on each boss's air,
  // and only for that boss; with the air off there is no ride and no hint.
  it('a ride on each boss air counts for that boss and marks its narrator hint', () => {
    const pend = (w: World, i: number) => w.narration.pendingAt[i]! >= 0 || w.narration.said[i] === 1;
    const wd = warden(true).w;
    expect(wd.bossRides[1]).toBeGreaterThan(0);
    expect([wd.bossRides[2], wd.bossRides[3]]).toEqual([0, 0]);
    expect(pend(wd, NL.RideWarden)).toBe(true);
    expect(pend(wd, NL.RidePrism) || pend(wd, NL.RideRoach)).toBe(false);
    const pw = prism(true, R6.solids.length / 4 - 1).w;
    expect(pw.bossRides[2]).toBeGreaterThan(0);
    expect(pend(pw, NL.RidePrism)).toBe(true);
    expect(pend(pw, NL.RideWarden)).toBe(false);
    roach(true);
    expect(lastRoach!.bossRides[3]).toBeGreaterThan(0);
    expect(pend(lastRoach!, NL.RideRoach)).toBe(true);
    const off = warden(false).w;
    expect(off.bossRides[1]).toBe(0);
    expect(pend(off, NL.RideWarden)).toBe(false);
  });
});
