import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R1, R5, R5_SHELF_END, R5_TOP_Y, R6, ROOMS } from '../../src/game/rooms';
import { newWalk, step, walkTo } from './route';
import { EXPERT } from './bots';
import { canopyToR5, r5ShaftToR6, r6Home, r6Prism } from './routeT2';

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
  it('R1 canopy → R5 → shaft → R6 → canyons → the Prism, the Goggles → shortcut drop home', () => {
    const w = fresh();
    w.enter(R1, 900);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    // Batch 46: the shared segments (the Prism fight, then the Goggles where it stood).
    canopyToR5();
    r5ShaftToR6();
    r6Prism(EXPERT);
    r6Home();
  });

  it("a fall from the top shelf's end lands on the floor, which walks back under the shaft (batch 46)", () => {
    const w = fresh();
    w.enter(R5, R5_SHELF_END - 20, R5_TOP_Y);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    walkTo(R5_SHELF_END + 200, HZ * 10);
    expect(w.player.y).toBe(R5.floorY);
    r5ShaftToR6();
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
