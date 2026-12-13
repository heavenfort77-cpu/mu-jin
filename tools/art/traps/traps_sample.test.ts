// Batch 100: renders the three moving traps (spark wire end, vent, tape snap) in felt at play
// size (1.5x) on R9's floor, each at rest, in its tell and while it acts, beside the dustball;
// then a 3x crop. Outside the repo checks: npm i --no-save @napi-rs/canvas, then from the repo
// root npx vitest run -c tools/art/traps/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('traps sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const { Traps, TrapKind, TrapState } = await import('../../../src/game/traps');
  const V = CONFIG.view, S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const base = rooms.R9;
  art.startRoom(base);
  while (!art.bakeStep(base));
  const xs: number[] = [];
  const kinds = [TrapKind.Spark, TrapKind.Vent, TrapKind.Snap];
  const states = [TrapState.Rest, TrapState.Tell, TrapState.Active];
  for (let k = 0; k < 3; k++) for (let s = 0; s < 3; s++) xs.push(110 + (k * 3 + s) * 95, kinds[k]!);
  // A room holds at most CONFIG.traps.maxPerRoom: draw the nine as two sets.
  const room = { ...base, traps: Float32Array.from(xs.slice(0, 12)) };
  const room2 = { ...base, traps: Float32Array.from(xs.slice(12)) };
  const tr = new Traps();
  const tr2 = new Traps();
  tr.spawn(room);
  tr2.spawn(room2);
  for (let i = 0; i < 9; i++) {
    const o = i < 6 ? tr : tr2;
    const j = i < 6 ? i : i - 6;
    o.state[j] = states[i % 3]!;
    o.t[j] = 6;
  }
  const out = createCanvas(V.width * S, V.height * S);
  const ctx = out.getContext('2d') as any;
  ctx.scale(S, S);
  art.drawRoom(ctx, room, 0);
  art.drawDust(ctx, 50, room.floorY - 9, 20, 1, 1);
  const calls = tr.draw(ctx, room, art) + tr2.draw(ctx, room2, art);
  art.drawFinish(ctx);
  const top = (room.floorY - 120) * S;
  const crop = createCanvas(V.width * S, 150 * S);
  (crop.getContext('2d') as any).drawImage(out, 0, -top);
  writeFileSync('traps_play.png', crop.toBuffer('image/png'));
  const z = createCanvas(Math.round(V.width * 0.55 * 3), 90 * 3);
  const zc = z.getContext('2d') as any;
  zc.imageSmoothingEnabled = true;
  zc.drawImage(out, 0, (room.floorY - 75) * S, V.width * 0.55 * S, 90 * S, 0, 0, z.width, z.height);
  writeFileSync('traps_3x.png', z.toBuffer('image/png'));
  console.log(`TRAPS spark, vent, snap x rest, tell, active: ${calls} draw calls`);
});
