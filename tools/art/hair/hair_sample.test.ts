// Batch 70: renders the felt hairball family at play size, 1.5x, on the R1 carpet, with the
// dustball for scale: each kind at rest, then the tell flash, hurt flash and dizzy looks.
// Outside the repo checks. Run from the repo root with @napi-rs/canvas installed and a vitest
// config whose include is this file.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('hairball family sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const { R1 } = await import('../../../src/game/rooms');
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const V = CONFIG.view, S = CONFIG.felt.artScale;
  const cache = new BakeCache();
  const art = new FeltArt(cache);
  art.bakeSprites();
  art.startRoom(R1);
  while (!art.bakeStep(R1));
  const out = createCanvas(V.width * S, V.height * S);
  const ctx = out.getContext('2d') as any;
  ctx.scale(S, S);
  art.drawRoom(ctx, R1, 0);
  const L = R1.floorY;
  art.drawDust(ctx, 90, L - 9, 20, 1, 1);
  const xs = [200, 330, 480];
  for (let k = 0; k < 3; k++) {
    const R = art.hairR[k]!;
    art.drawHair(ctx, k, 0, xs[k]!, L - R, R, R, 0);
  }
  // The other looks, smaller row: tell flash, hurt flash, dizzy for each kind.
  for (let k = 0; k < 3; k++) {
    for (let v = 1; v < 4; v++) {
      const R = art.hairR[k]! * 0.7;
      art.drawHair(ctx, k, v, 600 + (v - 1) * 110, 120 + k * 120, R, R, 0);
    }
  }
  art.drawFinish(ctx);
  writeFileSync('hair_sample.png', out.toBuffer('image/png'));
});
