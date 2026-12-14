import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { laneMax, laneMin, MuMove } from '../../src/game/muFight';
import { R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 117b (owner 2026-12-14: each Way heats Mu its own way; the Rogue backstabs the
// filter): a back hit counts only on Mu's rear vent grille, and it chokes the vent.
const R = CONFIG.rogue;
const U = CONFIG.mu;
const C = CONFIG.coldOpen;
const HZ = CONFIG.loop.stepHz;

function inFight() {
  const w = new World();
  w.gains.fill(0);
  w.gear.setMask(0);
  for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
  w.applyGains();
  w.applyLoadout();
  w.enterAtNest(R7.id);
  const inp = new Input();
  inp.moveX = 1;
  for (let i = 0; i < 400 && !w.mu.on; i++) w.step(inp);
  const mu = w.mu;
  mu.x = (laneMin(R7) + laneMax(R7)) / 2;
  mu.px = mu.x;
  mu.dir = -1;
  mu.state = MuMove.Idle;
  mu.t = -9999;
  mu.heat = 10;
  return { w, mu };
}
// A 20 px wide hit box at x on Mu's side, from a dustball standing at fromX.
const box = new Float32Array(4);
function hitAt(mu: ReturnType<typeof inFight>['mu'], x: number, fromX: number, id: number) {
  box[0] = x - 10;
  box[1] = R7.floorY - 60;
  box[2] = 20;
  box[3] = 30;
  const h = mu.heat;
  mu.hitBox(box, id, 1, R7.floorY, 2, fromX);
  return mu.heat - h;
}

describe("the Rogue against Mu's grille (batch 117b)", () => {
  it('a back hit on the rear grille crits and chokes the vent; behind the middle but off the grille it does not', () => {
    const { mu } = inFight();
    // Mu faces left: its rear (the grille) is its right end.
    const rear = mu.x + C.muW / 2;
    const d = hitAt(mu, rear - R.muGrillePx / 2, rear + 20, 1);
    expect(mu.grilleHits).toBe(1);
    expect(mu.crits).toBe(1);
    expect(d).toBeCloseTo((1 + 2 + R.muGrilleHits) * U.heatPerHit, 5);
    expect(mu.ventStopT).toBe(Math.round(R.muVentStopS * HZ));
    const d2 = hitAt(mu, mu.x + 200, rear + 20, 2);
    expect(mu.crits).toBe(1);
    expect(d2).toBeCloseTo(U.heatPerHit, 5);
    // Switch off: any back hit behind its middle crits, as before.
    const r = R as unknown as { muGrilleOn: boolean };
    r.muGrilleOn = false;
    try {
      expect(hitAt(mu, mu.x + 200, rear + 20, 3)).toBeCloseTo(3 * U.heatPerHit, 5);
      expect(mu.grilleHits).toBe(1);
    } finally {
      r.muGrilleOn = true;
    }
  });
  it('a choked vent holds Heat for muVentStopS, then vents again', () => {
    const { w, mu } = inFight();
    const rear = mu.x + C.muW / 2;
    hitAt(mu, rear - R.muGrillePx / 2, rear + 20, 1);
    w.player.place(laneMin(R7) - C.muW / 2 - 300, R7.floorY);
    const h = mu.heat;
    const inp = new Input();
    for (let i = 0; i < Math.round(R.muVentStopS * HZ) - 2; i++) w.step(inp);
    expect(mu.heat).toBe(h);
    for (let i = 0; i < 60; i++) w.step(inp);
    expect(mu.heat).toBeLessThan(h);
  });
});
