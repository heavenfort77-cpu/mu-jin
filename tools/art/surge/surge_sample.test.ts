// Batch 121: the heavy-dash cue through the game's own draw code, at play size
// (CONFIG.felt.artScale) and 3x, felt body facing left with the dustball (his felt sprite) for scale: a dash tell
// with no surge (cords cut), then the surge's two frames (cords uncut).
// Outside the repo checks: npx vitest run -c tools/art/surge/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('surge sample', async () => {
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
  // Mu's front half and the floor in front of it, a dustball at the lip.
  const W = C.muW / 2 + 260, H = C.muH + C.turretH + 90, fy = H - 30;
  const mx = 200 + C.muW / 2;
  for (const [z, tag] of [[S, 'play'], [3, '3x']] as const) {
    const out = createCanvas(Math.ceil(W * z), Math.ceil(H * 3 * z));
    const c = out.getContext('2d') as any;
    c.scale(z, z);
    for (const row of [0, 1, 2]) {
      c.save();
      c.translate(0, row * H);
      c.beginPath(); c.rect(0, 0, W, H); c.clip();
      c.fillStyle = '#2a211b'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#3e3026'; c.fillRect(0, fy, W, H - fy);
      const k = new muArt.MuLook();
      k.face = -1; k.slit = true; k.lensRed = true; k.surge = row;
      muArt.drawMuBody(c, mx, fy, k);
      // The dustball as the game draws him (felt, full health, at rest), feet on the floor.
      if (art.drawDust(c, mx - C.muW / 2 - C.lipW - 50, fy - CONFIG.player.bodyH / 2, 20, 1, 1) === 0) throw new Error('dust sprite not baked');
      c.restore();
    }
    writeFileSync(`mu_surge_${tag}.png`, out.toBuffer('image/png'));
  }
});
