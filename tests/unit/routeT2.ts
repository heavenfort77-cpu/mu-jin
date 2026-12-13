import { expect } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { HUB, R5, R5_LEDGE_X, R5_SHELF_END, R5_TOP_Y, R6, R7, R9, R9_GAPS, R9_HIGH_Y, R10, R10_CHIM_L, R10_CHIM_R, R10_SILL_Y, RoomId } from '../../src/game/rooms';
import { prismFight, type Skill } from './bots';
import { climb, crackOf, door, idle, pellet, R, rollTo, step, untilRoom, walkTo } from './route';

// Batch 46: the T2 rooms' walking segments, shared by the room tests and the T2 route. The
// walker cannot be hurt (fights' fairness is tested on its own); rooms keep their traps and
// enemies unless a room test clears them.
const HZ = CONFIG.loop.stepHz;

// Up the cable steps (solid from below, so each hop starts beside the next one): running hops
// from the floor at 250, from the first cable at 400, from the second at 580.
export function upCables() {
  const w = R.w;
  walkTo(250);
  for (const [from, land] of [[250, R9.floorY - 70], [400, R9.floorY - 140], [580, R9_HIGH_Y]] as const) {
    for (let i = 0; i < HZ * 2 && Math.abs(w.player.x - from) > 4; i++) step([], w.player.x < from ? 1 : -1);
    for (let i = 0; i < 60 && !(i > 5 && w.player.onGround); i++) step(i < 20 ? [A.Jump] : [], 1);
    expect(w.player.y).toBe(land);
  }
}
// From the lip of a high cable at `lip`, a running jump; at its top a dash if asked; drift
// all the way down. Returns when he lands.
export function leap(lip: number, dash: boolean) {
  const w = R.w;
  for (let i = 0; i < HZ * 4 && Math.abs(w.player.x - (lip - 30)) > 4; i++) step([], w.player.x < lip - 30 ? 1 : -1);
  for (let i = 0; i < 6; i++) step([], 1);
  step([A.Jump], 1);
  let done = false;
  for (let i = 0; i < HZ * 8 && !(i > 5 && w.player.onGround); i++) {
    if (dash && !done && w.player.vy >= 0) {
      step([], 1);
      step([A.Jump], 1);
      done = true;
      continue;
    }
    step([A.Jump], 1);
  }
}

// The hub (either floor) → R1 by its right edge → up the canopy by wall-jump → R5. From the
// upper floor (walled at 1900) he drops off its left end first.
export function hubToR5() {
  const w = R.w;
  if (w.player.y < HUB.floorY) walkTo(900, HZ * 60);
  expect(w.player.y).toBe(HUB.floorY);
  walkTo(HUB.w + 10, HZ * 60);
  idle(60);
  expect(w.room.id).toBe(RoomId.R1);
  canopyToR5();
}
// In R1: the canopy's fibre wall hangs 80 px clear of the floor: jump straight up beside it,
// then press into its face and climb; its door to R5 (moved from r5r6run.test.ts).
export function canopyToR5() {
  const w = R.w;
  // From the right of it (from the hub he comes in on its left and passes under it).
  if (w.player.x < 900) walkTo(900, HZ * 60);
  // The mites under the canopy bump him off the wall's foot: the walker (not a fighter)
  // clears those within 300 px, as a player would kill them first.
  const ms = w.mites.pool.active;
  for (let i = w.mites.pool.count - 1; i >= 0; i--) if (Math.abs(ms[i]!.x - 790) < 300) w.mites.pool.release(ms[i]!);
  walkTo(797, HZ * 60);
  step([A.Jump], 0);
  for (let i = 0; i < 12; i++) step([A.Jump], 0);
  climb(-1, 170);
  expect(w.player.y).toBe(170);
  walkTo(605);
  door();
  expect(w.room.id).toBe(RoomId.R5);
}
// In R5 (anywhere): to the shaft on the floor, up it by wall-jump, along the top shelf, R6.
export function r5ShaftToR6() {
  const w = R.w;
  walkTo(1035, HZ * 60);
  expect(w.player.y).toBe(R5.floorY);
  climb(1, R5_TOP_Y);
  expect(w.player.y).toBe(R5_TOP_Y);
  walkTo(R5_SHELF_END - 55);
  door();
  expect(w.room.id).toBe(RoomId.R6);
}
// In R6: across the canyons into the Prism's arena; the fight (skill `sk`); Draft Dash; the
// Goggles where it stood.
export function r6Prism(sk: Skill) {
  const w = R.w;
  walkTo(R6.prismX! + CONFIG.prism.startInPx + 40, HZ * 120);
  expect(w.prism.fightOn).toBe(true);
  const f = prismFight(w, R.inp, sk);
  R.t += Math.round(f.s * HZ);
  expect(f.won).toBe(true);
  expect([w.gains[Gain.PrismDone], w.gains[Gain.Dash], w.player.airDash]).toEqual([1, 1, true]);
  walkTo(R6.w - 260, HZ * 30);
  expect(w.gains[Gain.Goggles]).toBe(1);
}
// In R6: back to the door behind the desk, R9: up the cables, two dashes (Robe; Battery and
// Balloon), the Rubber Band on the far floor, back to R6.
export function r9Loop() {
  const w = R.w;
  walkTo(1015, HZ * 90);
  door();
  expect(w.room.id).toBe(RoomId.R9);
  upCables();
  leap(R9_GAPS[0]!, true);
  expect(w.player.y).toBe(R9_HIGH_Y);
  walkTo(1530);
  expect(w.gains[Gain.Robe]).toBe(1);
  leap(R9_GAPS[2]!, true);
  expect(w.player.y).toBe(R9_HIGH_Y);
  walkTo(2400);
  expect([w.gains[Gain.Battery], w.gains[Gain.Balloon]]).toEqual([1, 1]);
  walkTo(R9.w - 150, HZ * 30);
  expect(w.gains[Gain.Rubber]).toBe(1);
  walkTo(75, HZ * 60);
  door();
  expect(w.room.id).toBe(RoomId.R6);
}
// On R5's top shelf: from its end a running jump, Draft Dash at the top, onto the window
// ledge; returns standing on it.
export function ledgeDash() {
  const w = R.w;
  walkTo(R5_SHELF_END - 60);
  for (let i = 0; i < 8; i++) step([], 1);
  step([A.Jump], 1);
  let done = false;
  for (let i = 0; i < HZ * 8 && !(i > 5 && w.player.onGround); i++) {
    if (!done && w.player.vy >= 0) {
      step([], 1);
      step([A.Jump], 1);
      done = true;
      continue;
    }
    step([A.Jump], 1);
  }
  expect(w.player.y).toBe(R5_TOP_Y - 60);
  expect(w.player.x).toBeGreaterThan(R5_LEDGE_X);
}
// On R5's window ledge: the window, R10: the Spoon in the sun, under the curtain and up the
// chimney to the Foil on the sill, the Glow-star in the corner, back out onto the ledge.
export function r10Loop() {
  const w = R.w;
  walkTo(R5_LEDGE_X + 60);
  door();
  expect(w.room.id).toBe(RoomId.R10);
  walkTo(400);
  expect(w.gains[Gain.Spoon]).toBe(1);
  walkTo(R10_CHIM_L + 55, HZ * 30);
  expect(w.player.y).toBe(R10.floorY);
  climb(1, R10_SILL_Y);
  expect(w.player.y).toBe(R10_SILL_Y);
  walkTo(R10_CHIM_R + 220);
  expect(w.gains[Gain.Foil]).toBe(1);
  walkTo(R10.w - 120, HZ * 30);
  expect(w.gains[Gain.Glowstar]).toBe(1);
  walkTo(65, HZ * 60);
  door();
  expect(w.room.id).toBe(RoomId.R5);
  expect(w.player.y).toBe(R5_TOP_Y - 60);
}
// In R6 by its back door: across both canyons, through the shattered far wall, the shortcut
// drop home (the hub's floor).
export function r6Home() {
  const w = R.w;
  walkTo(R6.w - 70, HZ * 120);
  expect(w.player.y).toBe(R6.floorY);
  door();
  expect(w.room.id).toBe(RoomId.Hub);
}
// On the hub's floor: a pellet through the baseboard crack into R7, unfold, to Mu's gate.
export function hubCrackToMu() {
  const w = R.w;
  const c = crackOf(HUB, RoomId.R7);
  walkTo(HUB.doors[c]! - 100, HZ * 60);
  pellet();
  rollTo(HUB.doors[c]! + 60);
  untilRoom(RoomId.R7);
  expect(w.room.id).toBe(RoomId.R7);
  for (let i = 0; i < 30 && w.player.compressed; i++) step(i % 2 === 0 ? [A.Jump] : []);
  expect(w.player.compressed).toBe(false);
  walkTo(R7.muGateX + 120, HZ * 60);
  expect(w.mu.on).toBe(true);
}
