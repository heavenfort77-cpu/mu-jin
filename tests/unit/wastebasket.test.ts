import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R9, R9_SLOT_X, R12, R12_COL_X, R12_FOLD_X, R12_LEDGE_Y, RoomId, ROOMS } from '../../src/game/rooms';
import { climb, door, newWalk, pellet, R, rollTo, step, untilRoom, walkTo } from './route';

// Batch 50: R12 Wastebasket (T3), dropped into from R9's floor slot by Compress. The walker
// cannot be hurt.
const HZ = CONFIG.loop.stepHz;

function fresh() {
  const w = newWalk();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.WardenDone, Gain.Dash, Gain.Compress]) w.gains[g] = 1;
  w.applyGains();
  return w;
}
function unfold() {
  for (let i = 0; i < 30 && R.w.player.compressed; i++) step(i % 2 === 0 ? [A.Jump] : []);
}

describe('R12 Wastebasket (batch 50)', () => {
  it("the slot in R9's floor takes a pellet only; he drops in and lands on the paper", () => {
    for (const fold of [false, true]) {
      const w = fresh();
      w.enter(R9, R9_SLOT_X - 80);
      w.traps.count = 0;
      w.fish.pool.releaseAll();
      w.mites.pool.releaseAll();
      if (fold) pellet();
      rollTo(R9_SLOT_X + 10);
      if (fold) untilRoom(RoomId.R12);
      else for (let i = 0; i < 60; i++) step([A.Up]);
      expect(w.room.id).toBe(fold ? RoomId.R12 : RoomId.R9);
      if (fold) {
        unfold();
        for (let i = 0; i < HZ * 3 && !w.player.onGround; i++) step();
        expect(w.player.y).toBe(R12.floorY);
      }
    }
  });

  it('through R12: past the roaches, a pellet under the fold to the cache, up the chimney, over the rim to R9', () => {
    const w = fresh();
    w.enter(R12, 900, 60);
    unfold();
    expect(w.roaches.pool.count).toBe(2);
    walkTo(R12_FOLD_X - 60, HZ * 90);
    pellet();
    rollTo(R12_FOLD_X + 120);
    expect(w.gains[Gain.CacheR12]).toBe(1);
    rollTo(R12_FOLD_X - 60);
    unfold();
    expect(w.player.compressed).toBe(false);
    walkTo(R12_COL_X - 70, HZ * 120);
    expect(w.player.y).toBe(R12.floorY);
    climb(1, R12_LEDGE_Y);
    expect(w.player.y).toBe(R12_LEDGE_Y);
    walkTo(R12_COL_X + 185);
    door();
    expect(w.room.id).toBe(RoomId.R9);
    expect(w.player.x).toBeLessThan(R9_SLOT_X);
  });

  it('standing, he cannot get under the fold to the cache', () => {
    const w = fresh();
    w.enter(R12, R12_FOLD_X - 80);
    w.roaches.pool.releaseAll();
    w.mites.pool.releaseAll();
    for (let i = 0; i < HZ * 3; i++) step([], 1);
    expect(w.player.x).toBeLessThan(R12_FOLD_X);
    expect(w.gains[Gain.CacheR12]).toBe(0);
  });

  it('R12 is a real room: in ROOMS by id, a nest, a cue, a chapter', () => {
    expect(ROOMS[R12.id]).toBe(R12);
    expect(CONFIG.music.roomCues[R12.id]).toBeTruthy();
    const w = fresh();
    w.doc.on = true;
    w.enter(R12, 700);
    expect(w.doc.chapters).toBe(1);
  });
});
