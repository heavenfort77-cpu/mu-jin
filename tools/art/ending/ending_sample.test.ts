// Batch 93: renders the felt ending at play size (1.5x) in R7 at four beats (the spill, the
// prompt in the light, the footsteps, the broom), plus a close-up of the family beside the
// hero at 3x, and prints a hash of the hero's atlas (it must not change). Outside the repo
// checks: npm i --no-save @napi-rs/canvas, then from the repo root
// npx vitest run -c tools/art/ending/vitest.config.ts --silent=false.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('ending sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, EndCell, KIN_CELL } = await import('../../../src/game/felt');
  const { Ending, EndState } = await import('../../../src/game/ending');
  const V = CONFIG.view, S = CONFIG.felt.artScale, HZ = CONFIG.loop.stepHz;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const d = (art.dust as any).getContext('2d').getImageData(0, 0, (art.dust as any).width, (art.dust as any).height).data;
  console.log('HERO HASH', createHash('sha1').update(d).digest('hex').slice(0, 12));
  const room = rooms.R7;
  art.startRoom(room);
  while (!art.bakeStep(room));
  const end = new Ending();
  const sink = { play() {} } as any;
  const input = { pressed: new Uint8Array(16) } as any;
  const p = { x: 0, onGround: true } as any;
  end.begin(room, room.muGateX + 120);
  const camX = Math.max(0, Math.min(room.w - V.width, end.sunX - V.width / 2));
  const beats: [string, () => void][] = [
    ['spill', () => { for (let i = 0; i < HZ * CONFIG.ending.spillS * 0.6; i++) end.step(room, p, input, sink); }],
    ['light', () => { while (end.state === EndState.Spill) end.step(room, p, input, sink); p.x = end.sunX - 62; input.pressed[2] = 1; for (let i = 0; i < 40; i++) { end.step(room, p, input, sink); input.pressed.fill(0); } }],
    ['steps', () => { while (end.state === EndState.Light) end.step(room, p, input, sink); }],
    ['broom', () => { while (end.state !== EndState.Broom) end.step(room, p, input, sink); for (let i = 0; i < HZ * CONFIG.ending.broomS * 0.45; i++) end.step(room, p, input, sink); }],
  ];
  for (const [name, go] of beats) {
    go();
    const out = createCanvas(V.width * S, V.height * S);
    const ctx = out.getContext('2d') as any;
    ctx.scale(S, S);
    ctx.save();
    ctx.translate(-camX, 0);
    art.drawRoom(ctx, room, camX);
    if (name !== 'spill') art.drawDust(ctx, p.x, room.floorY - 9, 20, 1, 1);
    const calls = end.draw(ctx, room, art);
    ctx.restore();
    art.drawFinish(ctx);
    writeFileSync(`ending_${name}.png`, out.toBuffer('image/png'));
    console.log(`ENDING ${name}: state ${end.state}, ${calls} draw calls`);
  }
  // Close-up: hero, then Ma, Kid, Pa at 3x play size on the R7 floor.
  const K = 3 * S, W = 260, H = 70;
  const cu = createCanvas(W * K, H * K);
  const c = cu.getContext('2d') as any;
  c.scale(K, K);
  c.fillStyle = '#2a211b';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#4a3a2e';
  c.fillRect(0, H - 14, W, 14);
  const fy = H - 14;
  art.drawDust(c, 40, fy - 9, 20, 1, 1);
  const who = [EndCell.Ma, EndCell.Kid, EndCell.Pa], sy = [CONFIG.felt.ending.ma.sy, CONFIG.felt.ending.kid.sy, CONFIG.felt.ending.pa.sy];
  for (let i = 0; i < 3; i++) {
    const cy = fy - CONFIG.felt.coreR * sy[i]!;
    art.drawEnd(c, who[i]!, 100 + i * 55 - KIN_CELL / 2, cy - KIN_CELL / 2, KIN_CELL, KIN_CELL);
  }
  writeFileSync('ending_family_3x.png', cu.toBuffer('image/png'));
  console.log('ENDING family close-up: hero, Ma, Kid, Pa');
});
