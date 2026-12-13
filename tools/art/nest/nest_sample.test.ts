// Batch 107: the lint nest old (box) and felt, rest and lit, beside the dustball, at play size
// (1.5x) and 4x, on R1's carpet. Outside the repo checks: npm i --no-save @napi-rs/canvas, then
// npx vitest run -c tools/art/nest/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('nest sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const { drawNest } = await import('../../../src/game/hubArt');
  const S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const room = rooms.R1;
  art.startRoom(room);
  while (!art.bakeStep(room));
  const L = room.floorY, W = 480, H = 90;
  const bg = createCanvas(CONFIG.view.width, CONFIG.view.height);
  art.drawRoom(bg.getContext('2d') as any, room, 0);
  for (const [k, tag] of [[S, 'play'], [4, '4x']] as const) {
    const out = createCanvas(Math.ceil(W * k), Math.ceil(H * k));
    const c = out.getContext('2d') as any;
    c.scale(k, k);
    c.drawImage(bg, 0, L - H + 20, W, H, 0, 0, W, H);
    const fy = H - 20;
    drawNest(c, 60, fy, false, null);
    drawNest(c, 180, fy, false, art);
    drawNest(c, 300, fy, true, art);
    art.drawDust(c, 300, fy - 13, 20, 1, 1);
    art.drawDust(c, 420, fy - 13, 20, 1, 1);
    writeFileSync(`nest_${tag}.png`, out.toBuffer('image/png'));
  }
  console.log('NEST old box, felt, felt lit with the dustball resting, dustball alone');
});
