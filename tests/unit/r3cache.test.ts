import { describe, expect, it } from 'vitest';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R3 } from '../../src/game/rooms';
import { newWalk, step } from './route';

// Batch 33: R3's detour cache (decision 94) on the high shelf near the climb wall can be
// taken by springing off the climb wall, and not by a plain jump from the floor.
function atClimbWall(cling: boolean) {
  const w = newWalk();
  w.gains.fill(0);
  for (const g of [Gain.MatriarchDone, Gain.Shield]) w.gains[g] = 1;
  if (cling) w.gains[Gain.Cling] = 1;
  w.applyGains();
  w.enter(R3, R3.w - 110);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  return w;
}

describe('R3 cache shelf (batch 33)', () => {
  it('a wall-jump off the climb wall takes the shelf cache', () => {
    const w = atClimbWall(true);
    // Climb the wall a little (the same jump rhythm as the route's climb), then spring left.
    let held = false;
    for (let i = 0; i < 45; i++) {
      const p = w.player;
      const k: number[] = [];
      if ((p.onGround || p.clinging) && !held) k.push(A.Jump);
      else if (p.vy < 0 && held) k.push(A.Jump);
      held = k.includes(A.Jump);
      step(k, 1);
    }
    for (let i = 0; i < 120; i++) step(i < 12 ? [A.Jump] : [], -1);
    expect(w.gains[Gain.CacheR3]).toBe(1);
  });
  it('a plain jump from the floor under the shelf cannot reach it', () => {
    const w = atClimbWall(false);
    const shelfMid = 1670;
    for (let i = 0; i < 200 && Math.abs(w.player.x - shelfMid) > 4; i++) step([], w.player.x < shelfMid ? 1 : -1);
    for (let n = 0; n < 5; n++) for (let i = 0; i < 60; i++) step(i < 20 ? [A.Jump] : [], 0);
    expect(w.gains[Gain.CacheR3]).toBe(0);
  });
});
