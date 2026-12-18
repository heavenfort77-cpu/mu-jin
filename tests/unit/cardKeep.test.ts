import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { VS } from '../../src/core/viewSize';
import { Species } from '../../src/game/doc';
import { Gain } from '../../src/game/gains';
import { R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 146 (owner 2026-12-18, phone shots): the species card, its hung scale bar and label
// never cover Mu (turret, body) or its dock, on desktop (960) or a wide phone view (1122,
// a 748x360 screen), for the card's whole life while Mu drives about.
const C = CONFIG.coldOpen;
const A = CONFIG.felt.altar;

function hit(a: Float32Array, x: number, y: number, w: number, h: number): boolean {
  return a[0]! < x + w && a[0]! + a[2]! > x && a[1]! < y + h && a[1]! + a[3]! > y;
}

function run(viewW: number): { shown: number; hits: string[]; sides: number } {
  VS.w = viewW;
  const w = new World();
  w.setViewW(viewW);
  w.gains.fill(0);
  w.gear.setMask(0);
  for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
  w.applyGains();
  w.applyLoadout();
  w.enterAtNest(R7.id);
  w.doc.on = true;
  const inp = new Input();
  const box = new Float32Array(4);
  const hits: string[] = [];
  let shown = 0;
  let sides = 0;
  let lastLeft = false;
  for (let i = 0; i < 1800; i++) {
    // Walk right into the arena, then stand: Mu drives about while the card shows.
    inp.moveX = i < 400 ? 1 : 0;
    w.step(inp);
    while (w.doc.chapT >= 0) w.doc.step();
    if (w.doc.cardT < 0 || w.doc.cardKind !== Species.Mu) continue;
    shown++;
    const camX = w.cam.viewX(1);
    const camY = w.cam.viewY(1);
    w.doc.cardBox(camX, camY, box);
    if (shown > 1 && w.doc.cardLeft !== lastLeft) sides++;
    lastLeft = w.doc.cardLeft;
    const fy = R7.floorY - camY;
    const mx = w.mu.x - camX;
    const tx = mx + w.mu.dir * C.turretOffPx - C.turretHalfW;
    if (hit(box, tx, fy - C.muH - C.turretH, C.turretHalfW * 2, C.turretH)) hits.push('turret step ' + i);
    if (hit(box, mx - C.muW / 2, fy - C.muH, C.muW, C.muH)) hits.push('body step ' + i);
    const bx = R7.dockX + C.muW / 2 - 10 - camX;
    if (hit(box, bx, fy - A.dockH, A.dockW, A.dockH)) hits.push('dock step ' + i);
    if (box[0]! < 0 || box[0]! + box[2]! > viewW) hits.push('off screen step ' + i);
  }
  VS.w = CONFIG.view.width;
  return { shown, hits: hits.slice(0, 5), sides };
}

describe('species card keeps clear of Mu (batch 146)', () => {
  for (const vw of [960, 1122]) {
    it('view ' + vw + ': the Mu card shows its full time and covers no part of Mu or its dock', () => {
      const r = run(vw);
      expect(r.shown).toBe(Math.round(CONFIG.doc.cardS * CONFIG.loop.stepHz));
      expect(r.hits).toEqual([]);
      // It changes side at most twice in its 5 s.
      expect(r.sides).toBeLessThanOrEqual(2);
    });
  }
});
