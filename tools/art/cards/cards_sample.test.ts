// Batch 94: renders the species cards for kinds 7-10 at play size (1.5x) over each creature's
// room with the creature in felt, and prints whether every text line fits inside the card.
// Outside the repo checks: npm i --no-save @napi-rs/canvas, then from the repo root
// npx vitest run -c tools/art/cards/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('cards sample', async () => {
  const { CONFIG, STRINGS } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, Crit } = await import('../../../src/game/felt');
  const { Doc, Species } = await import('../../../src/game/doc');
  const V = CONFIG.view, S = CONFIG.felt.artScale, D = CONFIG.doc;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const SF = CONFIG.silverfish, FL = CONFIG.flea, RO = CONFIG.roach, PR = CONFIG.prism;
  const shots: [string, number, string, (c: any, x: number, L: number) => void][] = [
    ['silverfish', Species.Fish, 'R6', (c, x, L) => art.drawCrit(c, Crit.Fish, x, L, SF.halfW * 2, SF.h, 1)],
    ['flea', Species.Flea, 'R11', (c, x, L) => art.drawCrit(c, Crit.Flea, x, L, FL.halfW * 2, FL.h, 1)],
    ['roach', Species.Roach, 'R12', (c, x, L) => art.drawCrit(c, Crit.Roach, x, L, RO.halfW * 2, RO.h, 1)],
    ['prism', Species.Prism, 'R6', (c, x, L) => art.drawPrism(c, Crit.Prism, x, L, 0)],
  ];
  let worst = 0;
  for (const [name, kind, roomName, draw] of shots) {
    const room = rooms[roomName];
    art.startRoom(room);
    while (!art.bakeStep(room));
    const L = room.floorY;
    const out = createCanvas(V.width * S, V.height * S);
    const ctx = out.getContext('2d') as any;
    ctx.scale(S, S);
    art.drawRoom(ctx, room, 0);
    art.drawDust(ctx, 300, L - 9, 20, 1, 1);
    const cx = 520;
    draw(ctx, cx, L);
    art.drawFinish(ctx);
    const d = new Doc();
    d.on = true;
    d.sight(kind, cx, L - 10);
    for (let i = 0; i < 20; i++) d.step();
    d.draw(ctx, 0, 0);
    for (const [key, font] of [['title', D.cardTitle], ['latin', D.cardLatin], ['a', D.cardNote], ['b', D.cardNote]] as const) {
      ctx.font = font;
      const w = ctx.measureText((STRINGS as any)[`doc.card.${key}.${kind}`]).width;
      worst = Math.max(worst, w);
      if (w > D.card.w - 28) console.log(`CARD ${name} ${key} TOO WIDE ${w.toFixed(0)} > ${D.card.w - 28}`);
    }
    writeFileSync(`card_${name}.png`, out.toBuffer('image/png'));
    console.log(`CARD ${name} on ${roomName}`);
  }
  console.log(`CARD widest line ${worst.toFixed(0)} px of ${D.card.w - 28}`);
});
