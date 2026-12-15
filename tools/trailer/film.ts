// Trailer filming (not shipped): runs the game's own skilled test bots in Node and draws the
// real World into a canvas every 2nd logic step (30 fps, real speed), saving JPEG frames and a
// per-frame event log (hurts, hits) so the edit can pick clean, skilful windows.
import { createCanvas } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
(globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = function (w: number, h: number) {
  return createCanvas(w, h);
};
import type { World } from '../../src/game/world';

export async function giveArt(w: World): Promise<void> {
  const { BakeCache } = await import('../../src/core/bake');
  const { FeltArt } = await import('../../src/game/felt');
  w.doc.on = true;
  w.doc.seen |= 0x7f;
  w.doc.seen2 |= 0xf;
  w.art = new FeltArt(new BakeCache());
  w.art.bakeSprites();
  w.art.startRoom(w.room);
  for (let i = 0; i < 8 && !w.art.bakeStep(w.room); i++);
}

export function film(w: World, dir: string, every = 2, maxFrames = 6000): { frames: number; on: boolean; log: string[]; stop: () => void } {
  mkdirSync(dir, { recursive: true });
  const cv = createCanvas(1920, 1080);
  const ctx = cv.getContext('2d') as unknown as CanvasRenderingContext2D;
  const orig = w.step.bind(w);
  const st = { frames: 0, on: true, log: [] as string[], stop: () => { w.step = orig; writeFileSync(dir + '/log.txt', st.log.join('\n')); } };
  let n = 0;
  let room = w.room.id;
  w.step = ((inp: unknown) => {
    orig(inp as never);
    n++;
    if (w.room.id !== room && w.art !== null) {
      room = w.room.id;
      w.art.startRoom(w.room);
      for (let i = 0; i < 8 && !w.art.bakeStep(w.room); i++);
    }
    if (!st.on || n % every !== 0 || st.frames >= maxFrames) return;
    w.player.used.fill(1);
    w.player.wallJumps = Math.max(1, w.player.wallJumps);
    // Item pickup banners are hidden in the footage (they cover the top of the frame).
    const card = w.arena.cardT;
    w.arena.cardT = 0;
    // The route walker is unhurtable (iframes); hide the blink that iframes draw.
    const ifr = w.player.iframes;
    if (ifr > 1e6) w.player.iframes = 0;
    w.draw(ctx, 1, 2, false);
    w.player.iframes = ifr;
    w.arena.cardT = card;
    writeFileSync(`${dir}/${String(st.frames).padStart(5, '0')}.jpg`, cv.encodeSync('jpeg', 90));
    const p = w.player;
    st.log.push(`${st.frames} step=${n} hurts=${p.hurts} deaths=${p.deaths} room=${w.room.id} x=${p.x.toFixed(0)} wisps=${p.wisps} sx=${((p.x - w.cam.viewX(1)) * 2).toFixed(0)}`);
    st.frames++;
  }) as typeof w.step;
  return st;
}
