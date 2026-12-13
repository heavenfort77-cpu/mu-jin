// Batch 103: renders Mu at play size (1.5x) and its bin window at 4x, prints the Mu atlas hash
// and, when MUBIN_BEFORE names an earlier mubin_atlas.raw, the box of pixels that changed
// (only the window may). Outside the repo checks: npm i --no-save @napi-rs/canvas, then
// MUBIN_TAG=after [MUBIN_BEFORE=mubin_atlas_before.raw] npx vitest run -c tools/art/mubin/vitest.config.ts --silent=false
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('mu bin sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const { drawMuBody, MuLook } = (await import('../../../src/game/muArt')) as any;
  const tag = process.env.MUBIN_TAG ?? 'now';
  const S = CONFIG.felt.artScale, C = CONFIG.coldOpen;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const a = (art as any).mu;
  const d = a.getContext('2d').getImageData(0, 0, a.width, a.height).data as Uint8ClampedArray;
  console.log(`MU HASH ${tag}`, createHash('sha1').update(d).digest('hex').slice(0, 12), `${a.width}x${a.height}`);
  writeFileSync(`mubin_atlas_${tag}.raw`, d);
  const before = process.env.MUBIN_BEFORE;
  if (before && existsSync(before)) {
    const b = readFileSync(before);
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] !== b[i] || d[i + 1] !== b[i + 1] || d[i + 2] !== b[i + 2] || d[i + 3] !== b[i + 3]) {
        const p = i / 4, x = p % a.width, y = (p / a.width) | 0;
        n++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
      }
    }
    console.log(`MU DIFF ${n} px, box x ${x0}-${x1} y ${y0}-${y1} (atlas px; rows ${a.height / 2} each)`);
  }
  // Play size: Mu on a floor strip at 1.5x, facing left (rest look).
  const W = 200, H = 90, fy = 80;
  const out = createCanvas(W * S, H * S);
  const ctx = out.getContext('2d') as any;
  ctx.scale(S, S);
  ctx.fillStyle = '#2a211b'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#3e3026'; ctx.fillRect(0, fy, W, H - fy);
  const k = new MuLook(); k.face = -1;
  drawMuBody(ctx, W / 2, fy, k);
  writeFileSync(`mubin_play_${tag}.png`, out.toBuffer('image/png'));
  // The window close-up at 4x play size.
  const Z = 4 * S, wx = W / 2 - C.muW / 2, wy = fy - C.muH;
  const cu = createCanvas(C.muW * Z * 0.6, C.muH * Z);
  const c = cu.getContext('2d') as any;
  c.imageSmoothingEnabled = false;
  c.drawImage(out, wx * S, wy * S, C.muW * S * 0.6, C.muH * S, 0, 0, C.muW * Z * 0.6, C.muH * Z);
  writeFileSync(`mubin_window_4x_${tag}.png`, cu.toBuffer('image/png'));
  console.log(`MU rendered ${tag}`);
});
