// Batch 117b: Mu's rear vent grille (the Rogue's target) through the game's own draw code, at
// play size (CONFIG.felt.artScale) and 3x: felt body, grille at rest and choked, Mu facing left
// (grille on its right end) with a dustball beside the grille for scale.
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
  const W = 900, H = C.muH + C.turretH + 90, fy = H - 30;
  const mx = 200;
  for (const [z, tag] of [[S, 'play'], [3, '3x']] as const) {
    const out = createCanvas(Math.ceil(W * z), Math.ceil(H * 2 * z));
    const c = out.getContext('2d') as any;
    c.scale(z, z);
    for (const [row, choked] of [[0, false], [1, true]] as const) {
      c.save();
      c.translate(0, row * H);
      c.beginPath(); c.rect(0, 0, W, H); c.clip();
      c.fillStyle = '#2a211b'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#3e3026'; c.fillRect(0, fy, W, H - fy);
      const k = new muArt.MuLook();
      k.face = -1; k.slit = true; k.choked = choked;
      muArt.drawMuBody(c, mx, fy, k);
      // A dustball-sized disc beside the grille, for scale.
      c.fillStyle = '#b9aa98';
      c.beginPath(); c.arc(mx + C.muW / 2 + 40, fy - CONFIG.player.coreR, CONFIG.player.coreR, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    writeFileSync(`mu_grille_${tag}.png`, out.toBuffer('image/png'));
  }
});
