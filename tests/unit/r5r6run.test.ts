import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R1, R5, R5_SHELF_END, R5_TOP_Y, R6, RoomId, ROOMS } from '../../src/game/rooms';
import { climb, door, newWalk, R, step, walkTo } from './route';
import { EXPERT, prismFight } from './bots';

// Batch 40: R5 Bookshelf Peak and R6 Desktop Canyon (T2), walked: R1's canopy by wall-jump →
// R5 → the shaft by wall-jump → the top shelf → R6 → across both canyons → the shortcut drop
// into the hub. The walker cannot be hurt.
const HZ = CONFIG.loop.stepHz;

function fresh(cling = true) {
  const w = newWalk();
  w.gains.fill(0);
  if (cling) w.gains[Gain.Cling] = 1;
  w.applyGains();
  return w;
}

describe('R5 and R6 (batch 40)', () => {
  it('R1 canopy → R5 → shaft → R6 → canyons → shortcut drop home', () => {
    const w = fresh();
    w.enter(R1, 900);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    // The canopy's fibre wall hangs 80 px clear of the floor: jump straight up beside it, then
    // press into its face and climb.
    walkTo(797);
    step([A.Jump], 0);
    for (let i = 0; i < 12; i++) step([A.Jump], 0);
    climb(-1, 170);
    expect(w.player.y).toBe(170);
    walkTo(605);
    door();
    expect(w.room.id).toBe(RoomId.R5);
    walkTo(1035, HZ * 60);
    expect(w.player.y).toBe(R5.floorY);
    climb(1, R5_TOP_Y);
    expect(w.player.y).toBe(R5_TOP_Y);
    walkTo(R5_SHELF_END - 55);
    door();
    expect(w.room.id).toBe(RoomId.R6);
    // Into the Prism's arena: the gate shuts; it shatters; Draft Dash; the far wall opens.
    walkTo(R6.prismX! + CONFIG.prism.startInPx + 40, HZ * 120);
    expect(w.prism.fightOn).toBe(true);
    w.player.iframes = 1e9;
    const f = prismFight(w, R.inp, EXPERT);
    R.t += Math.round(f.s * HZ);
    expect(f.won).toBe(true);
    expect([w.gains[Gain.PrismDone], w.gains[Gain.Dash], w.player.airDash]).toEqual([1, 1, true]);
    walkTo(R6.w - 70, HZ * 60);
    expect(w.player.y).toBe(R6.floorY);
    door();
    expect(w.room.id).toBe(RoomId.Hub);
  });

  it('without wall-jump the canopy and the shaft stay out of reach', () => {
    const w = fresh(false);
    w.enter(R1, 800);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    for (let i = 0; i < HZ * 4; i++) step(i % 40 < 20 ? [A.Jump] : [], -1);
    expect(w.player.y).toBeGreaterThan(170);
    w.enter(R5, 1050);
    for (let i = 0; i < HZ * 4; i++) step(i % 40 < 20 ? [A.Jump] : [], 1);
    expect(w.player.y).toBeGreaterThan(R5_TOP_Y + 100);
  });

  it('each canyon is crossed by a running jump and a drift, no dash', () => {
    for (const [lip, far] of [[700, 940], [1520, 1780]] as const) {
      const w = fresh();
      w.enter(R6, lip - 60);
      w.fish.pool.releaseAll();
      for (let i = 0; i < 10; i++) step([], 1);
      step([A.Jump], 1);
      for (let i = 0; i < HZ * 3 && !(i > 5 && w.player.onGround); i++) step([A.Jump], 1);
      expect(w.player.y, `canyon at ${lip}`).toBe(R6.floorY);
      expect(w.player.x, `canyon at ${lip}`).toBeGreaterThan(far);
      expect(w.player.airDashes).toBe(0);
    }
  });

  it('R5 and R6 are real rooms: in ROOMS by id, a nest, a music cue, a chapter', () => {
    for (const r of [R5, R6]) {
      expect(ROOMS[r.id]).toBe(r);
      expect(r.nestX).toBeGreaterThan(0);
      expect(CONFIG.music.roomCues[r.id]).toBeTruthy();
    }
    const w = fresh();
    w.doc.on = true;
    w.enter(R5, 300);
    w.enter(R6, 300);
    expect(w.doc.chapters).toBe(2);
  });
});
