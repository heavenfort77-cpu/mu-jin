import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { HUB, HUB_UPPER_Y, RoomId } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { planSkip, playSkip, rng } from './skipRunner';
// Run 112: the walked skip test took 5.1 s on a CI runner (1.7 s locally) against vitest's
// default 5 s; it gets the walked-route tests' hang guard (batch 53b). No assertion changed.
import { ROUTE_TEST_LIMIT_MS } from './route';

// Batch 55 (owner, 2026-12-13: "not to let them reach mu in 4 room easily"; decision 151):
// Mu's dock door needs both cables and all four power cords (the full game). The one way past
// it is the warm-air skip: a chain of thin columns over the radiator up to a duct grille into
// R7. A runner plays the planner's best timing with human timing error (sd in steps at 60
// per s; 1 step = 16.7 ms), plus one correction tap a reaction (0.15 s) after a miss.
const HZ = CONFIG.loop.stepHz;
const SK = CONFIG.skip;
const N = 300;
// Successes of N attempts per timing sd (batch 55): a change either way fails here.
const SKIP_OK: [number, number][] = [
  [1, 105],
  [1.5, 48],
  [2, 18],
  [3, 2],
];

function stepW(w: World, inp: Input, held: number[] = [], mx = 0): void {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = mx;
  w.step(inp);
}

function tryDoor(cords: boolean): number {
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.CableA] = 1;
  w.gains[Gain.Cling] = 1;
  if (cords) for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
  w.applyGains();
  w.arena.cableCut = true;
  w.enter(HUB, HUB.w - 145, HUB_UPPER_Y);
  const inp = new Input();
  for (let i = 0; i < 20; i++) stepW(w, inp);
  stepW(w, inp, [A.Up]);
  for (let i = 0; i < 60; i++) stepW(w, inp);
  return w.room.id;
}

describe("the way to Mu (batch 55)", () => {
  it("Mu's door stays shut with both cables cut until all four power cords are cut", () => {
    expect(SK.cordDoor).toBe(true);
    expect(tryDoor(false)).toBe(RoomId.Hub);
    expect(tryDoor(true)).toBe(RoomId.R7);
  });

  it('the warm-air skip: played exactly, every hop lands and the grille leads to R7', () => {
    const { plan, margin } = planSkip();
    expect(plan.length).toBe(SK.cols - 1);
    for (const m of margin) expect(m).toBeGreaterThan(0);
    const r = playSkip(plan, 0, 0, null);
    expect(r).toEqual({ ok: true, hops: SK.cols - 1 });
  }, ROUTE_TEST_LIMIT_MS);

  it('barely doable: success per attempt falls fast with timing error', () => {
    const { plan } = planSkip();
    const got: [number, number][] = [];
    for (const [sigma] of SKIP_OK) {
      const r = rng(55);
      let ok = 0;
      for (let a = 0; a < N; a++) if (playSkip(plan, sigma, Math.round(0.15 * HZ), r).ok) ok++;
      got.push([sigma, ok]);
    }
    console.log('SKIP ' + got.map(([s, k]) => `sd ${s} steps: ${k}/${N}`).join(', '));
    expect(got).toEqual(SKIP_OK);
    // A top runner (sd about 1-1.5 steps, assumption) lands it in about 1 of 3-6 attempts; a
    // typical player (sd about 3) in under 1 of 100.
    expect(got[3]![1] / N).toBeLessThan(0.01);
  }, 180000);
});
