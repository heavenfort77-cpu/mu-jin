// Batch 115 (boss scale, owner 2026-12-14): each boss's hit box must match its baked art.
// The art is baked through the game's own FeltArt into a real canvas (@napi-rs/canvas, dev
// only), drawn at its CONFIG size, and its solid pixels' bounding box is compared with the
// hit box the fight code uses: width and height within TOL. A mutation case (the old,
// pre-batch-115 hit box against the new art) must fail the same comparison.
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';

(globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = function (w: number, h: number) {
  return createCanvas(w, h);
};

// Share of mismatch allowed per axis (design note GDD-Boss-Scale 4).
const TOL = 0.1;
// A pixel counts as body above this alpha (loose hairs and glow stay out).
const SOLID = 128;
const W = 900;
const H = 700;
const FOOT = 650;
const CX = 450;

type Box = { w: number; h: number };
type Art = { drawCrit: (...a: unknown[]) => number; drawHair: (...a: unknown[]) => number };

async function art(): Promise<Art> {
  const { BakeCache } = await import('../../src/core/bake');
  const { FeltArt } = await import('../../src/game/felt');
  const a = new FeltArt(new BakeCache());
  a.bakeSprites();
  return a as unknown as Art;
}

// Bounding box of the body drawn by fn, in room px: rows and columns holding at least LINE
// solid pixels (antennae, legs and single loose hairs are thinner and stay out).
const LINE = 6;
function bounds(fn: (ctx: unknown) => void): Box {
  const c = createCanvas(W, H);
  const ctx = c.getContext('2d');
  fn(ctx);
  const d = ctx.getImageData(0, 0, W, H).data;
  const rows = new Uint16Array(H);
  const cols = new Uint16Array(W);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3]! <= SOLID) continue;
      rows[y]!++;
      cols[x]!++;
    }
  }
  const span = (a: Uint16Array) => {
    let lo = -1, hi = -1;
    for (let i = 0; i < a.length; i++) if (a[i]! >= LINE) { if (lo < 0) lo = i; hi = i; }
    return hi - lo + 1;
  };
  return { w: span(cols), h: span(rows) };
}

function matches(hit: Box, drawn: Box): boolean {
  return Math.abs(drawn.w - hit.w) <= TOL * hit.w && Math.abs(drawn.h - hit.h) <= TOL * hit.h;
}

describe('boss hit boxes match their baked art (batch 115)', async () => {
  const a = await art();
  const { Crit } = await import('../../src/game/felt');
  const RO = CONFIG.roach;
  const WD = CONFIG.warden;
  const PR = CONFIG.prism;
  // [name, hit box the fight code uses, how the game draws it, the old hit box]
  const cases: [string, Box, (ctx: unknown) => void, Box][] = [
    ['Warden', { w: WD.wardenW, h: WD.wardenH }, (ctx) => a.drawCrit(ctx, Crit.Warden, CX, FOOT, WD.wardenW, WD.wardenH, 1), { w: 56, h: 74 }],
    ['Prism', { w: PR.w, h: PR.h }, (ctx) => a.drawCrit(ctx, Crit.Prism, CX, FOOT, PR.w, PR.h, 1), { w: 56, h: 90 }],
    ['Roach', { w: RO.halfW * 2, h: RO.h }, (ctx) => a.drawCrit(ctx, Crit.Roach, CX, FOOT, RO.halfW * 2, RO.h, 1), { w: 44, h: 18 }],
    ['Matriarch', { w: CONFIG.matriarch.r * 2, h: CONFIG.matriarch.r * 2 }, (ctx) => a.drawHair(ctx, 2, 0, CX, FOOT - CONFIG.matriarch.r, CONFIG.matriarch.r, CONFIG.matriarch.r, 0), { w: 80, h: 80 }],
    ['Elite', { w: CONFIG.elite.r * 2, h: CONFIG.elite.r * 2 }, (ctx) => a.drawHair(ctx, 1, 0, CX, FOOT - CONFIG.elite.r, CONFIG.elite.r, CONFIG.elite.r, 0), { w: 68, h: 68 }],
  ];
  for (const [name, hit, draw, old] of cases) {
    it(`${name}: hit box ${hit.w} x ${hit.h} within ${TOL * 100}% of the art; the old box fails`, () => {
      const drawn = bounds(draw);
      console.log(`BOSSART ${name} hit ${hit.w}x${hit.h} art ${drawn.w}x${drawn.h} old ${old.w}x${old.h}`);
      expect(matches(hit, drawn), `${name} art ${drawn.w}x${drawn.h}`).toBe(true);
      // Mutation check: the pre-batch-115 box must not pass against the art at size.
      expect(matches(old, drawn), `${name} mutation`).toBe(false);
    });
  }
});
