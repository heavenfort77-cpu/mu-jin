import { expect } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R1, R1_LID_X, R1_LID_Y, R9_SLOT_X, R11, R11_TOWER_X, R11_TOWER_Y, R12, R12_COL_X, R12_FOLD_X, R12_LEDGE_Y, RoomId } from '../../src/game/rooms';
import { climb, door, pellet, R, rollTo, step, untilRoom, walkTo } from './route';

// Batch 52: the T3 rooms' walking segments for the T3 route (from the room tests of batches 49
// and 50). The walker cannot be hurt.
const HZ = CONFIG.loop.stepHz;
const BLOCK_X = 1840;
const BLOCK_Y = R1.floorY - 80;
const LEDGE_END = 2180;
const LEDGE_Y = R1.floorY - 150;

function unfold() {
  for (let i = 0; i < 30 && R.w.player.compressed; i++) step(i % 2 === 0 ? [A.Jump] : []);
  expect(R.w.player.compressed).toBe(false);
}
// A running jump right that lands at height y (a drift held), or the step budget runs out.
function hopRightTo(y: number, dash: boolean) {
  const w = R.w;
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
  expect(w.player.y).toBe(y);
}

// In R9 after its loop (by the Rubber Band): the floor slot, a pellet drops into R12; under
// the fold for the cache; up the chimney; over the rim back to R9 beside the slot.
export function r12Loop() {
  const w = R.w;
  walkTo(R9_SLOT_X - 80, HZ * 60);
  pellet();
  rollTo(R9_SLOT_X + 10);
  untilRoom(RoomId.R12);
  expect(w.room.id).toBe(RoomId.R12);
  unfold();
  for (let i = 0; i < HZ * 3 && !w.player.onGround; i++) step();
  walkTo(R12_FOLD_X - 60, HZ * 90);
  pellet();
  rollTo(R12_FOLD_X + 120);
  expect(w.gains[Gain.CacheR12]).toBe(1);
  rollTo(R12_FOLD_X - 60);
  unfold();
  walkTo(R12_COL_X - 70, HZ * 120);
  climb(1, R12_LEDGE_Y);
  expect(w.player.y).toBe(R12_LEDGE_Y);
  walkTo(R12_COL_X + 185);
  door();
  expect(w.room.id).toBe(RoomId.R9);
}

// From the hub's floor: R1 by its right edge; onto the block, up to the cache ledge, Draft Dash
// to the toy box lid; the keyhole; R11 to its cache up the chimney; out by the crack onto the
// lid; down to R1's floor and back to the hub.
export function r11Loop() {
  const w = R.w;
  walkTo(R.w.room.w + 10, HZ * 60);
  for (let i = 0; i < 60; i++) step();
  expect(w.room.id).toBe(RoomId.R1);
  // The mites by the ledge bump the walker (not a fighter) off it: it clears those within
  // 400 px, as a player would kill them first.
  const ms = w.mites.pool.active;
  for (let i = w.mites.pool.count - 1; i >= 0; i--) if (Math.abs(ms[i]!.x - LEDGE_END) < 400) w.mites.pool.release(ms[i]!);
  walkTo(BLOCK_X, HZ * 90);
  expect(w.player.y).toBe(BLOCK_Y);
  hopRightTo(LEDGE_Y, false);
  walkTo(LEDGE_END - 60);
  for (let i = 0; i < 8; i++) step([], 1);
  hopRightTo(R1_LID_Y, true);
  walkTo(R1_LID_X + 20);
  pellet();
  rollTo(R1_LID_X + 60);
  untilRoom(RoomId.R11);
  expect(w.room.id).toBe(RoomId.R11);
  unfold();
  walkTo(R11_TOWER_X - 60, HZ * 90);
  climb(1, R11_TOWER_Y);
  walkTo(R11_TOWER_X + 60);
  expect(w.gains[Gain.CacheR11]).toBe(1);
  walkTo(90, HZ * 90);
  pellet();
  rollTo(50);
  untilRoom(RoomId.R1);
  expect(w.room.id).toBe(RoomId.R1);
  unfold();
  walkTo(-20, HZ * 120);
  for (let i = 0; i < 60; i++) step();
  expect(w.room.id).toBe(RoomId.Hub);
}
void R11;
void R12;
