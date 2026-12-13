// Batch 62: renders the R6 desk sample (CONFIG.felt.desk) at play size, 1.5x, with the dustball
// for scale, and prints the contrast gate behind him. Outside the repo checks. Run from the repo
// root with @napi-rs/canvas installed beside it and a vitest config whose include is this file.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('R6 desk sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const { R6 } = await import('../../../src/game/rooms');
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, bakeDeskChunk } = await import('../../../src/game/felt');
  const V = CONFIG.view, S = CONFIG.felt.artScale;
  const cache = new BakeCache();
  const art = new FeltArt(cache);
  art.bakeSprites();
  const chunk = 1;
  const bg = cache.add('desk', V.width, V.height, (g, w, h) => bakeDeskChunk(g as any, R6, chunk, w, h));
  const out = createCanvas(V.width * S, V.height * S);
  const ctx = out.getContext('2d') as any;
  ctx.scale(S, S);
  ctx.drawImage(bg, 0, 0, V.width, V.height);
  const L = R6.floorY;
  // The dustball beside the heat patch, and one on the ruler, for scale (play size).
  const x0 = chunk * V.width;
  const spots = [[1460 - x0, L - 9], [1250 - x0, L - 60 - 9]];
  for (const [x, y] of spots) art.drawDust(ctx, x!, y!, 20, 1, 1);
  art.drawFinish(ctx);
  writeFileSync('desk_sample.png', out.toBuffer('image/png'));
  // Contrast behind the dustball: share of background pixels (fluff circle) at 3:1 or more
  // against the core or the light fluff.
  const raw = bg.getContext('2d') as any;
  const lum = (r: number, g: number, b: number) => { const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const core = lum(...(hex(CONFIG.felt.dust.core) as [number, number, number]));
  const light = lum(...(hex(CONFIG.felt.dust.light) as [number, number, number]));
  const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  for (const [x, y] of spots) {
    const R = Math.round(CONFIG.felt.fluffR * CONFIG.felt.dustK);
    const d = raw.getImageData(Math.round(x! - R), Math.round(y! - R), 2 * R, 2 * R).data;
    let ok = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { const l = lum(d[i], d[i + 1], d[i + 2]); n++; if (ratio(l, core) >= 3 || ratio(l, light) >= 3) ok++; }
    console.log(`CONTRAST at ${x},${y}: ${((100 * ok) / n).toFixed(1)}% of ${n} px reach 3:1`);
  }
});
