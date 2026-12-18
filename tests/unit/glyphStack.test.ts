import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { PState } from '../../src/game/player';
import { HUB, R5 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 135 (store screenshots from the release build showed "Hold J" printed over "Jump
// against a wall"): the glyphs that follow the dustball stack, never overlap.
type Rect = [number, number, number, number];
function plates(w: World): Rect[] {
  const rects: Rect[] = [];
  const ctx = {
    font: '',
    textAlign: '',
    fillStyle: '',
    fillRect: (x: number, y: number, ww: number, h: number) => rects.push([x, y, ww, h]),
    fillText: () => undefined,
  };
  (w as unknown as { drawGlyphs: (c: unknown, t: boolean) => number }).drawGlyphs(ctx, false);
  return rects;
}
function overlap(a: Rect, b: Rect): boolean {
  return a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
}

describe('follow glyphs stack (batch 135)', () => {
  it('heavy, wall-jump, drift (batch 137) and heal glyphs at once: four plates, none overlapping', () => {
    const w = new World();
    w.enter(HUB, HUB.nestX + 300);
    const p = w.player;
    p.state = PState.Play;
    p.used[5] = 0;
    p.finishers = 1;
    p.cling = true;
    p.wallJumps = 0;
    p.onGround = false;
    p.used[2] = 0;
    p.hurts = 1;
    p.dust = CONFIG.player.healCost;
    const r = plates(w);
    expect(r.length).toBe(4);
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) expect(overlap(r[i]!, r[j]!)).toBe(false);
  });
  // Batch 144 (owner laptop check 2026-12-18: "Hold Space in the air" printed over "Lint nest"
  // in the bookshelf): the follow stack starts above the nest plate wherever the two could touch.
  it('beside a lint nest, in the air before the first drift: the drift and nest plates never overlap', () => {
    for (const dx of [-200, -60, 0, 25, 60, 120, 200]) {
      for (const lift of [0, 10, 30, 60, 100]) {
        const w = new World();
        w.enter(R5, R5.nestX + dx);
        const p = w.player;
        p.state = PState.Play;
        p.used.fill(1);
        p.used[1] = 0;
        p.onGround = false;
        p.y = w.room.floorY - lift;
        p.x = R5.nestX + dx;
        const r = plates(w);
        expect(r.length, `dx ${dx} lift ${lift}`).toBe(2);
        expect(overlap(r[0]!, r[1]!), `dx ${dx} lift ${lift}`).toBe(false);
      }
    }
  });
});
