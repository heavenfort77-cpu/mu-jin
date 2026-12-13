// Batch 85: renders the felt small pieces at play size (1.5x) on R8's backdrop: the 16 items
// lying in a row, a Dust cache, the Remnant, Lens bolts, a flea orb, a hit puff, a tape strip
// over its backlight, and Mu on its wheels; the dustball for scale. Outside the repo checks:
// npm i --no-save @napi-rs/canvas, then npx vitest run -c tools/art/bits/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('bits sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, Bit } = await import('../../../src/game/felt');
  const { Gain } = await import('../../../src/game/gains');
  const { drawMuBody, MuLook } = await import('../../../src/game/muArt');
  const V = CONFIG.view, S = CONFIG.felt.artScale, K = CONFIG.knight;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const room = rooms.R8;
  art.startRoom(room);
  while (!art.bakeStep(room));
  const L = room.floorY;
  const bg = createCanvas(V.width, V.height);
  art.drawRoom(bg.getContext('2d') as any, room, 0);
  const out = createCanvas(V.width * S, V.height * S);
  const ctx = out.getContext('2d') as any;
  ctx.scale(S, S);
  ctx.drawImage(bg, 0, 0);
  const items = [Gain.Shell, Gain.Button, Gain.Penny, Gain.Paperclip, Gain.Cloak, Gain.Shaving, Gain.WatchGear, Gain.Dryer, Gain.Robe, Gain.Battery, Gain.Balloon, Gain.Rubber, Gain.Goggles, Gain.Spoon, Gain.Glowstar, Gain.Foil];
  items.forEach((g, i) => art.drawItem(ctx, g, 60 + i * 34, L - K.itemR - 2));
  art.drawBit(ctx, Bit.Cache, 640, L - CONFIG.progress.cacheR, 1);
  art.drawBit(ctx, Bit.Remnant, 700, L - CONFIG.remnant.floatPx, 1);
  art.drawBit(ctx, Bit.Bolt, 750, L - 40, 1);
  art.drawBit(ctx, Bit.BigBolt, 780, L - 40, 1);
  art.drawBit(ctx, Bit.Orb, 820, L - 30, 1);
  art.drawBit(ctx, Bit.Puff, 860, L - 40, 1);
  ctx.fillStyle = CONFIG.world.colSpikeLight;
  ctx.fillRect(60 - 6, L - 18 - 14 - 60, 200 + 12, 18 + 14);
  art.drawTape(ctx, 60, L - 18 + 2 - 60, 200, 16);
  art.drawDust(ctx, 300, L - 9 - 60, 20, 1, 1);
  const look = new MuLook();
  look.wheelA = 0.6;
  drawMuBody(ctx, 520, L - 60, look);
  art.drawFinish(ctx);
  const top = (L - 170) * S;
  const crop = createCanvas(V.width * S, V.height * S - top);
  (crop.getContext('2d') as any).drawImage(out, 0, -top);
  writeFileSync('bits_sample.png', crop.toBuffer('image/png'));
  console.log('BITS sample: 16 items, cache, remnant, bolts, orb, puff, tape, Mu wheels');
});
