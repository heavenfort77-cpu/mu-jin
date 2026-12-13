import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R1, R1_LID_X, R1_LID_Y, R11, R11_TOWER_X, R11_TOWER_Y, RoomId, ROOMS } from '../../src/game/rooms';
import { climb, door, newWalk, pellet, R, rollTo, step, untilRoom, walkTo } from './route';

// Batch 49: R11 Toy Box (T3), reached from R1's toy box lid by Draft Dash, then Compress.
// The walker cannot be hurt.
const HZ = CONFIG.loop.stepHz;
const LEDGE_END = 2180;
const LEDGE_Y = R1.floorY - 150;

function fresh(dash = true, compress = true) {
  const w = newWalk();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.WardenDone]) w.gains[g] = 1;
  if (dash) w.gains[Gain.Dash] = 1;
  if (compress) w.gains[Gain.Compress] = 1;
  w.applyGains();
  return w;
}
// From the cache ledge's end: a running jump, Draft Dash at the top if asked, drift down.
function leapToLid(dash: boolean) {
  const w = R.w;
  w.enter(R1, LEDGE_END - 60, LEDGE_Y);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  for (let i = 0; i < 8; i++) step([], 1);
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

describe('R11 Toy Box (batch 49)', () => {
  it('from the cache ledge a dash reaches the toy box lid; a jump and a drift do not', () => {
    fresh();
    leapToLid(false);
    expect(R.w.player.y).toBeGreaterThan(LEDGE_Y);
    fresh();
    leapToLid(true);
    expect(R.w.player.y).toBe(R1_LID_Y);
    expect(R.w.player.x).toBeGreaterThan(R1_LID_X);
  });

  it('the keyhole takes a pellet only', () => {
    for (const fold of [false, true]) {
      const w = fresh();
      w.enter(R1, R1_LID_X + 20, R1_LID_Y);
      if (fold) pellet();
      rollTo(R1_LID_X + 60);
      if (fold) untilRoom(RoomId.R11);
      else for (let i = 0; i < 60; i++) step([A.Up]);
      expect(w.room.id).toBe(fold ? RoomId.R11 : RoomId.R1);
    }
  });

  it('through R11: past the fleas and brick beds, up the chimney to the cache, out by the crack onto the lid', () => {
    const w = fresh();
    w.enter(R1, R1_LID_X + 20, R1_LID_Y);
    pellet();
    rollTo(R1_LID_X + 60);
    untilRoom(RoomId.R11);
    for (let i = 0; i < 30 && w.player.compressed; i++) step(i % 2 === 0 ? [A.Jump] : []);
    expect(w.player.compressed).toBe(false);
    expect(w.fleas.pool.count).toBe(4);
    walkTo(R11_TOWER_X - 60, HZ * 90);
    expect(w.player.y).toBe(R11.floorY);
    climb(1, R11_TOWER_Y);
    expect(w.player.y).toBe(R11_TOWER_Y);
    walkTo(R11_TOWER_X + 60);
    expect(w.gains[Gain.CacheR11]).toBe(1);
    walkTo(90, HZ * 90);
    pellet();
    rollTo(50);
    untilRoom(RoomId.R1);
    expect(w.room.id).toBe(RoomId.R1);
    expect(w.player.y).toBe(R1_LID_Y);
  });

  it('R11 is a real room: in ROOMS by id, a nest, a cue, a chapter', () => {
    expect(ROOMS[R11.id]).toBe(R11);
    expect(R11.nestX).toBeGreaterThan(0);
    expect(CONFIG.music.roomCues[R11.id]).toBeTruthy();
    const w = fresh();
    w.doc.on = true;
    w.enter(R11, 300);
    expect(w.doc.chapters).toBe(1);
    void door;
  });
});
