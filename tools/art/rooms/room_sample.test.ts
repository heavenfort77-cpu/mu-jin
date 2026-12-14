// Batch 71: renders a felt room backdrop at play size (1.5x), one PNG per screen, with the
// dustball (and Mu in R7) for scale, and prints the contrast gate behind the dustball (share of
// the background around him at 3:1 or more against his core or light fluff; gate 90%).
// ROOM=R7 (default). Outside the repo checks: npm i --no-save @napi-rs/canvas, then from the repo
// root ROOM=R7 npx vitest run -c tools/art/rooms/vitest.config.ts --silent=false. Needs @napi-rs/canvas
// installed and a vitest config whose include is this file.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('room sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, solidTones, bakesSolids, liveSolid, slabFor } = await import('../../../src/game/felt');
  const { drawNest } = await import('../../../src/game/hubArt');
  const { drawMuBody, MuLook } = await import('../../../src/game/muArt');
  const name = process.env.ROOM ?? 'R7';
  const room = rooms[name];
  const V = CONFIG.view, S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  art.startRoom(room);
  while (!art.bakeStep(room));
  const L = room.floorY;
  const lum = (r: number, g: number, b: number) => { const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  const core = lum(...hex(CONFIG.felt.dust.core));
  const light = lum(...hex(CONFIG.felt.dust.light));
  const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const screens = Math.ceil(room.w / V.width);
  for (let sc = 0; sc < screens; sc++) {
    const cx = sc * V.width;
    const bg = createCanvas(V.width, V.height);
    const bctx = bg.getContext('2d') as any;
    bctx.translate(-cx, 0);
    art.drawRoom(bctx, room, cx);
    // The room's own platforms, as the world draws them over a felt backdrop.
    const tones = solidTones(room);
    const so = room.solids;
    for (let k = 0; k < so.length; k += 4) {
      if (so[k + 1] >= L || so[k + 1] === 0) continue;
      if (bakesSolids(room) && !liveSolid(room, k / 4)) continue;
      // Batch 107: felt slabs as the world draws them (plug, Mu's top and open gates skipped).
      if (CONFIG.felt.kit.slabOn) {
        if (k === room.plugSolid * 4 || (room.muTopSolid >= 0 && k >= room.muTopSolid * 4 && k <= room.muTopSolid * 4 + 8) || so[k] < -9999) continue;
        art.drawSlab(bctx, slabFor(room), so[k], so[k + 1], so[k + 2], so[k + 3]);
        continue;
      }
      bctx.fillStyle = tones[0];
      bctx.fillRect(so[k], so[k + 1], so[k + 2], so[k + 3]);
      bctx.fillStyle = tones[1];
      bctx.fillRect(so[k], so[k + 1], so[k + 2], 4);
    }
    if (room.nestX >= 0) drawNest(bctx, room.nestX, L, process.env.NEST_LIT === '1', art);
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    const out = createCanvas(V.width * S, V.height * S);
    const ctx = out.getContext('2d') as any;
    ctx.scale(S, S);
    ctx.drawImage(bg, 0, 0);
    // Batch 79: the dustball stands where he can stand: the first x from 300 whose box is
    // clear of every solid above the floor (he is never inside one).
    const R0 = Math.round(CONFIG.felt.fluffR * CONFIG.felt.dustK);
    let dx = 300;
    const hit = (x: number) => {
      for (let k = 0; k < so.length; k += 4) {
        if (so[k + 1] >= L) continue;
        const a = so[k] - cx, b = a + so[k + 2], t = so[k + 1], u = t + so[k + 3];
        if (x + R0 > a && x - R0 < b && L - 9 + R0 > t && L - 9 - R0 < u) return true;
      }
      return false;
    };
    while (hit(dx) && dx < V.width - R0) dx += 10;
    art.drawDust(ctx, dx, L - 9, 20, 1, 1);
    if (room.dockX >= 0 && room.dockX >= cx && room.dockX < cx + V.width) drawMuBody(ctx, room.dockX - cx, L, new MuLook());
    else if (room.muGateX >= 0) drawMuBody(ctx, 640, L, Object.assign(new MuLook(), { slit: true }));
    art.drawFinish(ctx);
    writeFileSync(`room_${name}_${sc}.png`, out.toBuffer('image/png'));
    // Contrast behind the dustball at x = dx.
    const R = Math.round(CONFIG.felt.fluffR * CONFIG.felt.dustK);
    const d = bctx.getImageData(dx - R, L - 9 - R, 2 * R, 2 * R).data;
    let ok = 0;
    let n = 0;
    for (let k = 0; k < d.length; k += 4) {
      const l = lum(d[k]!, d[k + 1]!, d[k + 2]!);
      n++;
      if (ratio(l, core) >= 3 || ratio(l, light) >= 3) ok++;
    }
    console.log(`ROOMSAMPLE ${name} screen ${sc} (dustball x ${dx}): contrast behind dustball ${((100 * ok) / n).toFixed(1)}% (gate 90%)`);
  }
});
