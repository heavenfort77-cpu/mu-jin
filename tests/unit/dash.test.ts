import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { DASH_GAP, DASH_TEST, R3 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step } from './bots';

// Batch 38: Draft Dash (T2, GDD 7). Press Jump again in the air to dash; once per airtime.
const HZ = CONFIG.loop.stepHz;
const P = CONFIG.player;

function make(owned = true, x = 260) {
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.Cling] = 1;
  if (owned) w.gains[Gain.Dash] = 1;
  w.applyGains();
  w.enter(DASH_TEST, x);
  w.mites.pool.releaseAll();
  return { w, inp: new Input() };
}
// Run to the chasm's lip and jump at it; at the top of the jump press Jump again (a dash) if
// asked; hold Jump all the way (drift). Returns where he lands (x, y).
function leap(dash: boolean) {
  const { w, inp } = make(dash);
  w.player.place(DASH_GAP[0]! - 30, DASH_TEST.floorY);
  for (let i = 0; i < 6; i++) step(w, inp, [], 1);
  step(w, inp, [A.Jump], 1);
  let pressed = false;
  for (let i = 0; i < HZ * 4 && !(i > 5 && w.player.onGround); i++) {
    if (dash && !pressed && w.player.vy >= 0) {
      step(w, inp, [], 1);
      step(w, inp, [A.Jump], 1);
      pressed = true;
      continue;
    }
    step(w, inp, [A.Jump], 1);
  }
  return { x: w.player.x, y: w.player.y, w };
}

describe('Draft Dash (batch 38)', () => {
  it('a jump and a drift fall into the chasm; a dash at the top carries him across', () => {
    const plain = leap(false);
    expect(plain.y).toBeGreaterThan(DASH_TEST.floorY);
    const dashed = leap(true);
    expect(dashed.y).toBe(DASH_TEST.floorY);
    expect(dashed.x).toBeGreaterThan(DASH_GAP[1]!);
    expect(dashed.w.player.airDashes).toBe(1);
  });

  it('one dash per airtime; landing gives it back', () => {
    const { w, inp } = make();
    step(w, inp, [A.Jump]);
    for (let i = 0; i < 10; i++) step(w, inp, [A.Jump]);
    for (let n = 0; n < 3; n++) {
      step(w, inp);
      step(w, inp, [A.Jump]);
    }
    expect(w.player.airDashes).toBe(1);
    for (let i = 0; i < HZ * 2 && !w.player.onGround; i++) step(w, inp);
    step(w, inp, [A.Jump]);
    for (let i = 0; i < 10; i++) step(w, inp, [A.Jump]);
    step(w, inp);
    step(w, inp, [A.Jump]);
    expect(w.player.airDashes).toBe(2);
  });

  it('the dash is straight and fast, and untouchable at its start', () => {
    const { w, inp } = make();
    step(w, inp, [A.Jump]);
    for (let i = 0; i < 12; i++) step(w, inp, [A.Jump]);
    step(w, inp);
    const x0 = w.player.x;
    const y0 = w.player.y;
    step(w, inp, [A.Jump], 1);
    expect(w.player.iframes).toBeGreaterThan(0);
    for (let i = 1; i < Math.round(CONFIG.dash.dashS * HZ); i++) step(w, inp, [], 0);
    expect(w.player.x - x0).toBeGreaterThan(CONFIG.dash.speed * (Math.round(CONFIG.dash.dashS * HZ) - 2));
    expect(Math.abs(w.player.y - y0)).toBeLessThan(2);
  });

  it('a wall-jump never dashes, and a cling gives the dash back', () => {
    const w = new World();
    w.gains.fill(0);
    for (const g of [Gain.Cling, Gain.Dash, Gain.MatriarchDone, Gain.Shield]) w.gains[g] = 1;
    w.applyGains();
    w.enter(R3, R3.w - 200);
    w.mites.pool.releaseAll();
    const inp = new Input();
    // Jump straight up, then dash into the climb wall (the dash spent), and cling there.
    step(w, inp, [A.Jump], 0);
    for (let i = 0; i < 10; i++) step(w, inp, [A.Jump], 0);
    step(w, inp, [], 0);
    step(w, inp, [A.Jump], 1);
    expect(w.player.airDashes).toBe(1);
    for (let i = 0; i < 60 && !w.player.clinging; i++) step(w, inp, [], 1);
    expect(w.player.clinging).toBe(true);
    const wj = w.player.wallJumps;
    step(w, inp, [A.Jump], 1);
    expect(w.player.wallJumps).toBe(wj + 1);
    expect(w.player.airDashes).toBe(1);
    // After the cling the dash is back.
    for (let i = 0; i < 8; i++) step(w, inp, [A.Jump], 0);
    step(w, inp, [], 0);
    step(w, inp, [A.Jump], -1);
    expect(w.player.airDashes).toBe(2);
  });

  it('a jump in coyote time off a ledge is a jump, not a dash', () => {
    const { w, inp } = make();
    w.player.place(DASH_GAP[0]! - 14, DASH_TEST.floorY);
    let left = false;
    for (let i = 0; i < 20 && !left; i++) {
      step(w, inp, [], 1);
      left = !w.player.onGround;
    }
    expect(left).toBe(true);
    step(w, inp, [A.Jump], 1);
    expect(w.player.vy).toBeLessThan(0);
    expect(w.player.airDashes).toBe(0);
  });

  it('a melee hit in the air gives the dash back', () => {
    const { w, inp } = make();
    step(w, inp, [A.Jump]);
    for (let i = 0; i < 6; i++) step(w, inp, [A.Jump]);
    step(w, inp);
    step(w, inp, [A.Jump]);
    expect(w.player.airDashSpent).toBe(true);
    w.player.onSlashHit();
    expect(w.player.airDashSpent).toBe(false);
  });

  it('not owned, or switched off: no dash', () => {
    const { w, inp } = make(false);
    step(w, inp, [A.Jump]);
    for (let i = 0; i < 10; i++) step(w, inp, [A.Jump]);
    step(w, inp);
    step(w, inp, [A.Jump]);
    expect(w.player.airDashes).toBe(0);
    const d = CONFIG.dash as unknown as { on: boolean };
    d.on = false;
    try {
      const m = make(true);
      step(m.w, m.inp, [A.Jump]);
      for (let i = 0; i < 10; i++) step(m.w, m.inp, [A.Jump]);
      step(m.w, m.inp);
      step(m.w, m.inp, [A.Jump]);
      expect(m.w.player.airDashes).toBe(0);
    } finally {
      d.on = true;
    }
    expect(P.jumpVel).toBeLessThan(0);
  });
});
