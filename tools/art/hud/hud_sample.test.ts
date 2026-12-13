// Batch 108: the HUD old (box) and felt over R1 at play size (1.5x) and 3x: 2.5 of 5 tufts, Dust
// at 60% with the Remnant's crack at 70%, Static half charged, Mu's Heat at 40% of a 3-phase
// fight. Outside the repo checks: npm i --no-save @napi-rs/canvas, then
// npx vitest run -c tools/art/hud/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('hud sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const { World } = await import('../../../src/game/world');
  const S = CONFIG.felt.artScale, V = CONFIG.view, P = CONFIG.player;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  art.startRoom(rooms.R1);
  while (!art.bakeStep(rooms.R1));
  const w = new World() as any;
  w.player.wisps = P.maxWisps / 2;
  w.player.dust = P.dustMax * 0.6;
  w.player.dustCap = P.dustMax * 0.7;
  w.player.cling = true;
  w.player.static = CONFIG.stat.max / 2;
  w.mu.on = true;
  // Batch 111: the Lens with 2 of 3 pips, so the pips show.
  w.player.weapon = 1;
  w.arena.lensOwned = true;
  w.player.pips = 2;
  w.mu.heat = w.mu.heatMax() * 0.4;
  const H = 100;
  for (const [k, tag] of [[S, 'play'], [3, '3x']] as const) {
    const out = createCanvas(Math.ceil(V.width * k), Math.ceil(H * 2 * k));
    const c = out.getContext('2d') as any;
    c.scale(k, k);
    for (const [row, felt] of [[0, false], [1, true]] as const) {
      c.save();
      c.translate(0, row * H);
      c.beginPath(); c.rect(0, 0, V.width, H); c.clip();
      art.drawRoom(c, rooms.R1, 0);
      w.art = felt ? art : null;
      w.drawHud(c);
      w.drawStatic(c);
      w.drawGear(c);
      w.mu.drawHud(c, felt ? art : null);
      c.restore();
    }
    writeFileSync(`hud_${tag}.png`, out.toBuffer('image/png'));
  }
  console.log('HUD old (top) and felt (bottom)');
});
