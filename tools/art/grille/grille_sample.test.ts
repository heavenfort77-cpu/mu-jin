// Batch 117b-c: Mu's Way effects through the game's own draw code, at play size
// (CONFIG.felt.artScale) and 3x, felt body facing left: at rest; the rear vent grille choked
// (the Rogue); the turret cooking (the Archer); stalled by an arc, slit dark, vent choked (the
// Mage). The family in the bin window are dustball size.
// Outside the repo checks: npx vitest run -c tools/art/grille/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('grille sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const muArt = (await import('../../../src/game/muArt')) as any;
  const C = CONFIG.coldOpen;
  const S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  art.bakeKit();
  art.bakeBits();
  art.bakeMu();
  muArt.setMuFx(art.kit !== null ? art : null);
  // The rear half of Mu and the floor beyond it.
  const W = C.muW + 160, H = C.muH + C.turretH + 90, fy = H - 30;
  const mx = W / 2;
  for (const [z, tag] of [[S, 'play'], [3, '3x']] as const) {
    const out = createCanvas(Math.ceil(W * z), Math.ceil(H * 4 * z));
    const c = out.getContext('2d') as any;
    c.scale(z, z);
    for (const [row, choked, cooking, stalled] of [[0, false, false, false], [1, true, false, false], [2, false, true, false], [3, true, false, true]] as const) {
      c.save();
      c.translate(0, row * H);
      c.beginPath(); c.rect(0, 0, W, H); c.clip();
      c.fillStyle = '#2a211b'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#3e3026'; c.fillRect(0, fy, W, H - fy);
      const k = new muArt.MuLook();
      k.face = -1; k.slit = !stalled; k.choked = choked; k.cooking = cooking;
      muArt.drawMuBody(c, mx, fy, k);
      c.restore();
    }
    writeFileSync(`mu_ways_${tag}.png`, out.toBuffer('image/png'));
  }
});
