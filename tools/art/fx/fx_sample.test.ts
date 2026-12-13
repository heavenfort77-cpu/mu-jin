// Batch 110: the attack and effect shapes old (box) and felt through the game's own draw code,
// at play size (1.5x) and 3x: traps (vent, snap, spark) in tell and attack, the Prism's sweep and
// split, Mu's body tells (red lens, slit, pulling intake, raised brush, glint) and its clog.
// Outside the repo checks: npm i --no-save @napi-rs/canvas, then
// npx vitest run -c tools/art/fx/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('fx sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const { Traps, TrapKind, TrapState } = (await import('../../../src/game/traps')) as any;
  const { Prism, PMove } = (await import('../../../src/game/prism')) as any;
  const muArt = (await import('../../../src/game/muArt')) as any;
  const S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const R6 = rooms.R6;
  art.startRoom(R6);
  while (!art.bakeStep(R6));
  const W = 960, H = 230, fy = 200;
  const room = { traps: Float32Array.of(120, TrapKind.Vent, 300, TrapKind.Snap, 470, TrapKind.Spark), floorY: fy } as any;
  const scene = (c: any, felt: boolean, st: number) => {
    c.fillStyle = '#2a211b';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#3e3026';
    c.fillRect(0, fy, W, H - fy);
    const tr = new Traps();
    tr.spawn(room);
    for (let i = 0; i < 3; i++) { tr.state[i] = st; tr.t[i] = 9; }
    tr.draw(c, room, felt ? art : null);
    muArt.setMuFx(felt ? art : null);
    const k = new muArt.MuLook();
    k.face = -1; k.lensRed = st === TrapState.Active; k.slit = true; k.slitOff = 6; k.intake = 1; k.intakeGlow = st === TrapState.Active; k.plug = st === TrapState.Tell; k.brush = 1; k.glint = st === TrapState.Active;
    muArt.drawMuBody(c, 700, fy, k);
  };
  for (const [z, tag] of [[S, 'play'], [3, '3x']] as const) {
    const out = createCanvas(Math.ceil(W * z), Math.ceil(H * 4 * z));
    const c = out.getContext('2d') as any;
    c.scale(z, z);
    let row = 0;
    for (const st of [TrapState.Tell, TrapState.Active]) for (const felt of [false, true]) {
      c.save(); c.translate(0, row++ * H); c.beginPath(); c.rect(0, 0, W, H); c.clip();
      scene(c, felt, st);
      c.restore();
    }
    writeFileSync(`fx_traps_mu_${tag}.png`, out.toBuffer('image/png'));
  }
  // The Prism's sweep and split, old and felt, over R6's desk at play size.
  const pr = new Prism();
  pr.spawn(R6);
  const cam = Math.max(0, R6.prismX - 200);
  const out = createCanvas(Math.ceil(W * S), Math.ceil(540 * 4 * S));
  const c = out.getContext('2d') as any;
  c.scale(S, S);
  let row = 0;
  for (const mv of [PMove.Sweep, PMove.Split]) for (const felt of [false, true]) {
    c.save(); c.translate(0, row++ * 540); c.beginPath(); c.rect(0, 0, W, 540); c.clip(); c.translate(-cam, 0);
    art.drawRoom(c, R6, cam);
    pr.state = mv; pr.t = 5; pr.spotX = R6.prismX + 380; pr.beamN = 3;
    for (let i = 0; i < 3; i++) pr.beams[i] = R6.prismX + 250 + i * 170;
    pr.draw(c, R6, felt ? art : null);
    c.restore();
  }
  writeFileSync('fx_prism_play.png', out.toBuffer('image/png'));
  muArt.setMuFx(art);
  console.log('FX traps+Mu (rows: tell old, tell felt, attack old, attack felt); prism (sweep old/felt, split old/felt)');
});
