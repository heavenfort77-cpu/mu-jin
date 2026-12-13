import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { Cause } from '../../src/game/player';
import { R6, R9, R9_GAPS, R9_HIGH_Y, RoomId, ROOMS } from '../../src/game/rooms';
import { TrapState } from '../../src/game/traps';
import { door, newWalk, R, step, walkTo } from './route';

// Batch 43: R9 Cable Nest (T2). The walker cannot be hurt.
const HZ = CONFIG.loop.stepHz;
const TR = CONFIG.traps;

function fresh(dash = true) {
  const w = newWalk();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.WardenDone]) w.gains[g] = 1;
  if (dash) w.gains[Gain.Dash] = 1;
  w.applyGains();
  return w;
}
// Up the cable steps (solid from below, so each hop starts beside the next one): running hops
// from the floor at 250, from the first cable at 400, from the second at 580.
function upCables() {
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
function leap(lip: number, dash: boolean) {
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

describe('R9 Cable Nest (batch 43)', () => {
  it('R6 → R9; up the cables; two dashes take the Robe, the Battery and the Balloon; the Rubber Band; back to R6', () => {
    const w = fresh();
    w.enter(R6, 900);
    w.fish.pool.releaseAll();
    walkTo(1015);
    door();
    expect(w.room.id).toBe(RoomId.R9);
    w.traps.count = 0;
    w.mites.pool.releaseAll();
    w.fish.pool.releaseAll();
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
  });

  it('without Draft Dash a jump and a drift from the high cable fall short of the first gap', () => {
    const w = fresh(false);
    w.enter(R9, 700);
    w.traps.count = 0;
    w.mites.pool.releaseAll();
    w.fish.pool.releaseAll();
    w.player.place(760, R9_HIGH_Y);
    leap(R9_GAPS[0]!, false);
    expect(w.player.y).toBe(R9.floorY);
    expect(w.gains[Gain.Robe]).toBe(0);
  });

  it('a static spark tells for at least 0.4 s on its body, then catches him only while it sparks', () => {
    const w = fresh();
    w.enter(R9, 760);
    w.mites.pool.releaseAll();
    w.fish.pool.releaseAll();
    const x = R9.traps[0]!;
    let caught = false;
    for (let i = 0; i < HZ * 6 && !caught; i++) {
      w.player.x = x;
      w.player.y = R9.floorY;
      w.player.iframes = 0;
      const s = (w.traps as unknown as { state: Uint8Array }).state[0];
      const hz = w.player.hazardHits;
      step();
      if (w.player.hazardHits !== hz) {
        caught = true;
        expect(s === TrapState.Active || (w.traps as unknown as { state: Uint8Array }).state[0] === TrapState.Active).toBe(true);
        expect(w.player.cause).toBe(Cause.Spark);
      }
    }
    expect(caught).toBe(true);
    expect(w.traps.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
    expect(TR.sparkTellS).toBeGreaterThanOrEqual(0.4);
  });

  it('R9 is a real room: in ROOMS by id, a nest, a cue, a chapter', () => {
    expect(ROOMS[R9.id]).toBe(R9);
    expect(CONFIG.music.roomCues[R9.id]).toBeTruthy();
    const w = fresh();
    w.doc.on = true;
    w.enter(R9, 300);
    expect(w.doc.chapters).toBe(1);
  });
});
