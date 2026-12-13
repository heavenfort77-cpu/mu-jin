// Batch 102: renders the cold open at play size (1.5x) at five beats (rest, scan, tell,
// swallow, after) with the felt switch on, plus the rest beat with it off, and prints the
// hero atlas hash (it must stay aad500d6c49f). Outside the repo checks:
// npm i --no-save @napi-rs/canvas, then from the repo root
// npx vitest run -c tools/art/coldopen/vitest.config.ts --silent=false.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('cold open sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt } = await import('../../../src/game/felt');
  const { ColdOpen, Phase } = await import('../../../src/game/coldOpen');
  const { Input } = await import('../../../src/core/input');
  const { SpeechQueue } = await import('../../../src/core/speech');
  const V = CONFIG.view, S = CONFIG.felt.artScale, DT = 1 / 60;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  // Batch 106: the hub bakes as the game does at boot.
  const rooms = (await import('../../../src/game/rooms')) as any;
  art.startRoom(rooms.HUB);
  while (!art.bakeStep(rooms.HUB));
  const d = (art.dust as any).getContext('2d').getImageData(0, 0, (art.dust as any).width, (art.dust as any).height).data;
  console.log('HERO HASH', createHash('sha1').update(d).digest('hex').slice(0, 12));
  const voice = { available: false, speak: () => -1, cancel() {} } as any;
  const sp = new SpeechQueue(voice, { show() {}, hide() {} } as any);
  const c = new ColdOpen(sp, { play() {} } as any);
  const inp = new Input();
  let now = 0;
  const until = (ok: () => boolean, extraS = 0) => {
    while (!ok() && now < 200) { now += DT; inp.latch(DT); c.step(inp, DT, now); sp.update(now); }
    for (let t = 0; t < extraS; t += DT) { now += DT; inp.latch(DT); c.step(inp, DT, now); sp.update(now); }
  };
  const shot = (name: string, felt: boolean) => {
    const out = createCanvas(V.width * S, V.height * S);
    const ctx = out.getContext('2d') as any;
    const calls = c.draw(ctx, 1, S, false, felt ? art : null);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    art.drawFinish(ctx);
    writeFileSync(`coldopen_${name}.png`, out.toBuffer('image/png'));
    console.log(`COLDOPEN ${name}: phase ${c.phase}, swallowed ${c.swallowed}, ${calls} draw calls`);
  };
  until(() => c.total > CONFIG.coldOpen.fadeInS + 0.2);
  shot('rest', true);
  shot('rest_off', false);
  until(() => c.phase === Phase.Scan, 0.5);
  shot('scan', true);
  until(() => c.phase === Phase.Tell, 0.3);
  shot('tell', true);
  until(() => c.phase === Phase.Swallow, 0.4);
  shot('swallow', true);
  until(() => c.phase >= Phase.After, 0.5);
  shot('after', true);
});
