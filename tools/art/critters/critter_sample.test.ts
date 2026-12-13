// Batch 80: renders the felt creatures at play size (1.5x) on their own rooms' backdrops, each
// look in a row (rest, tell pose, flash, facing left), the dustball for scale. One PNG per
// creature. Outside the repo checks: npm i --no-save @napi-rs/canvas, then from the repo root
// npx vitest run -c tools/art/critters/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('critter sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, Crit } = await import('../../../src/game/felt');
  const V = CONFIG.view, S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const SF = CONFIG.silverfish, FL = CONFIG.flea, RO = CONFIG.roach, WD = CONFIG.warden, PR = CONFIG.prism, T = CONFIG.tells;
  type Shot = { x: number; f: (ctx: any, x: number, L: number) => void };
  const sheets: [string, string, Shot[]][] = [
    ['silverfish', 'R6', [
      { x: 380, f: (c, x, L) => art.drawCrit(c, Crit.Fish, x, L, SF.halfW * 2, SF.h, 1) },
      { x: 470, f: (c, x, L) => art.drawCrit(c, Crit.Fish, x, L, SF.halfW * 2 * SF.tellSx, SF.h * SF.tellSy, 1) },
      { x: 560, f: (c, x, L) => art.drawCrit(c, Crit.FishFlash, x, L, SF.halfW * 2 * SF.tellSx, SF.h * SF.tellSy, 1) },
      { x: 650, f: (c, x, L) => art.drawCrit(c, Crit.Fish, x, L, SF.halfW * 2, SF.h, -1) },
    ]],
    ['flea', 'R11', [
      { x: 380, f: (c, x, L) => art.drawCrit(c, Crit.Flea, x, L, FL.halfW * 2, FL.h, 1) },
      { x: 450, f: (c, x, L) => art.drawCrit(c, Crit.FleaTell, x, L, FL.halfW * 2, FL.h * FL.tellSy, 1) },
      { x: 520, f: (c, x, L) => art.drawCrit(c, Crit.FleaFlash, x, L, FL.halfW * 2, FL.h * FL.tellSy, 1) },
      { x: 590, f: (c, x, L) => art.drawCrit(c, Crit.Flea, x, L, FL.halfW * 2, FL.h, -1) },
    ]],
    ['roach', 'R12', [
      { x: 400, f: (c, x, L) => art.drawCrit(c, Crit.Roach, x, L, RO.halfW * 2, RO.h, 1) },
      { x: 520, f: (c, x, L) => { const h = RO.h * RO.tellSy; art.drawCrit(c, Crit.RoachWings, x, L - h * 0.5, RO.halfW * 2 + RO.wingPx * 2, h * 0.5, 1); art.drawCrit(c, Crit.Roach, x, L, RO.halfW * 2, h, 1); } },
      { x: 640, f: (c, x, L) => { const h = RO.h * RO.tellSy; art.drawCrit(c, Crit.RoachWings, x, L - h * 0.5, RO.halfW * 2 + RO.wingPx * 2, h * 0.5, 1); art.drawCrit(c, Crit.RoachFlash, x, L, RO.halfW * 2, h, 1); } },
      { x: 760, f: (c, x, L) => art.drawCrit(c, Crit.Roach, x, L, RO.halfW * 2, RO.h, -1) },
    ]],
    ['warden', 'R4', [
      { x: 400, f: (c, x, L) => art.drawCrit(c, Crit.Warden, x, L, WD.wardenW, WD.wardenH, 1) },
      { x: 490, f: (c, x, L) => art.drawCrit(c, Crit.WardenFlash, x, L, WD.wardenW * 1.1, WD.wardenH * 0.85, 1) },
      { x: 580, f: (c, x, L) => art.drawCrit(c, Crit.LarvaAmbush, x, L, WD.larvaW, WD.larvaH, 1) },
      { x: 630, f: (c, x, L) => art.drawCrit(c, Crit.LarvaFlank, x, L, WD.larvaW, WD.larvaH, -1) },
      { x: 680, f: (c, x, L) => art.drawCrit(c, Crit.LarvaShy, x, L, WD.larvaW, WD.larvaH, 1) },
      { x: 730, f: (c, x, L) => art.drawCrit(c, Crit.LarvaFlash, x, L, WD.larvaW * T.miteSx, WD.larvaH * T.miteSy, 1) },
      { x: 770, f: (c, x, L) => art.drawCrit(c, Crit.LarvaCurled, x, L, WD.larvaW * 0.5, WD.larvaH * 0.9, 1) },
    ]],
    ['prism', 'R6', [
      { x: 400, f: (c, x, L) => art.drawPrism(c, Crit.Prism, x, L, 0) },
      { x: 500, f: (c, x, L) => art.drawPrism(c, Crit.Prism, x, L, PR.tellLeanPx) },
      { x: 600, f: (c, x, L) => art.drawPrism(c, Crit.PrismGlint, x, L - PR.tellRisePx, 0) },
      { x: 700, f: (c, x, L) => art.drawCrit(c, Crit.PrismShards, x, L, PR.w, 8, 1) },
    ]],
  ];
  for (const [name, roomName, shots] of sheets) {
    const room = rooms[roomName];
    art.startRoom(room);
    while (!art.bakeStep(room));
    const L = room.floorY;
    const bg = createCanvas(V.width, V.height);
    const b = bg.getContext('2d') as any;
    art.drawRoom(b, room, 0);
    const out = createCanvas(V.width * S, V.height * S);
    const ctx = out.getContext('2d') as any;
    ctx.scale(S, S);
    ctx.drawImage(bg, 0, 0);
    art.drawDust(ctx, 300, L - 9, 20, 1, 1);
    for (const s of shots) s.f(ctx, s.x, L);
    art.drawFinish(ctx);
    // Crop to the bottom band where they stand, still at play size.
    const top = Math.max(0, (L - 170) * S);
    const crop = createCanvas(V.width * S, V.height * S - top);
    (crop.getContext('2d') as any).drawImage(out, 0, -top);
    writeFileSync(`critter_${name}.png`, crop.toBuffer('image/png'));
    console.log(`CRITTER ${name} on ${roomName}: ${shots.length} looks`);
  }
});
