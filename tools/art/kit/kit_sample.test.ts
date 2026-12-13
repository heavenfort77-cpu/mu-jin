// Batches 97+: renders every kit cell (the last box shapes in felt) on a room floor at play
// size (1.5x) beside the dustball, then the same row at 4x. KIT_ROOM picks the room (default
// R6). Outside the repo checks: npm i --no-save @napi-rs/canvas, then from the repo root
// npx vitest run -c tools/art/kit/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('kit sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, Kit } = await import('../../../src/game/felt');
  const V = CONFIG.view, S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const room = rooms[process.env.KIT_ROOM ?? 'R6'];
  art.startRoom(room);
  while (!art.bakeStep(room));
  const L = room.floorY;
  const ids = Object.entries(Kit) as [string, number][];
  const bg = createCanvas(V.width, V.height);
  art.drawRoom(bg.getContext('2d') as any, room, 0);
  const band = 90;
  for (const [k, tag] of [[S, 'play'], [4, '4x']] as const) {
    const w = tag === 'play' ? V.width : 140 + ids.length * 70;
    const out = createCanvas(Math.ceil(w * k), Math.ceil(band * k));
    const ctx = out.getContext('2d') as any;
    ctx.scale(k, k);
    ctx.drawImage(bg, 0, L - band + 20, V.width, band, 0, 0, V.width, band);
    const fy = band - 20;
    art.drawDust(ctx, 40, fy - 9, 20, 1, 1);
    let x = 100;
    for (const [name, id] of ids) {
      const box = (art as any).kitCell as Float32Array;
      const bh = box[id * 4 + 3]!, bw = box[id * 4 + 2]!;
      // The ring sits round the dustball's core.
      if (name === 'Ring') {
        art.drawDust(ctx, x + bw / 2, fy - 9, 20, 1, 1);
        art.drawKit(ctx, id, x + bw / 2, fy - 9, 1);
      } else if (name === 'Web') {
        // As in R4: a 120 x 8 web box plus the overhang, across a gap above the floor.
        const o = CONFIG.felt.kit.webOverhangPx;
        art.drawKitBox(ctx, id, x, fy - 30 - o, 120, 8 + o * 2);
      } else art.drawKit(ctx, id, x + bw / 2, fy - bh / 2, 1);
      x += Math.max(bw, 50) + 20;
      if (tag === 'play') console.log(`KIT ${name} ${bw}x${bh}`);
    }
    writeFileSync(`kit_${tag}.png`, out.toBuffer('image/png'));
  }
});
