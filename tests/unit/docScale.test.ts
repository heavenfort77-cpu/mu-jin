import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS } from '../../src/config';
import { Doc, Species } from '../../src/game/doc';

// Batch 138 (owner playtest 2026-12-14: the "1 mm" label touched the subtitle line): the scale
// bar's label stays above the bottom letterbox bar, where the subtitle sits.
const VH = CONFIG.view.height;
function label(barPx: number, feetY: number): { x: number; y: number } {
  const d = new Doc();
  d.on = true;
  d.barPx = barPx;
  d.sight(Species.Mite, 300, feetY);
  let at = { x: -1, y: -1 };
  const ctx = {
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: '',
    fillRect: () => undefined, strokeRect: () => undefined, beginPath: () => undefined,
    moveTo: () => undefined, lineTo: () => undefined, stroke: () => undefined,
    fillText: (t: string, x: number, y: number) => {
      if (t === STRINGS['doc.scale']) at = { x, y };
    },
  };
  d.draw(ctx as unknown as CanvasRenderingContext2D, 0, 0);
  return at;
}

describe('doc scale bar clear of the subtitle bar (batch 138)', () => {
  it('a creature on the floor: the label sits above the bottom bar, at every bar height', () => {
    const floor = VH - CONFIG.coldOpen.floorPx;
    for (const bar of [CONFIG.doc.bar, 59]) {
      const a = label(bar, floor);
      expect(a.y).toBeGreaterThan(0);
      expect(a.y, 'bar ' + bar).toBeLessThan(VH - bar - 4);
    }
  });

  it('with room under the creature, the label stays under it', () => {
    const a = label(CONFIG.doc.bar, 300);
    expect(a.x).toBe(300);
    expect(a.y).toBeGreaterThan(300);
  });
});
