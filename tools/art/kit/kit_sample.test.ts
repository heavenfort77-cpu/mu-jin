// Batches 97+: renders every kit cell (the last box shapes in felt) on a room floor at play
// size (1.5x) beside the dustball, then the same row at 4x. KIT_ROOM picks the room (default
// R6). Outside the repo checks: npm i --no-save @napi-rs/canvas, then from the repo root
// npx vitest run -c tools/art/kit/vitest.config.ts --silent=false.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { it } from 'vitest';
(globalThis as any).OffscreenCanvas = function (w: number, h: number) { return createCanvas(w, h); };
it('kit sample', async () => {
  const { CONFIG } = await import('../../../src/config');
  const rooms = (await import('../../../src/game/rooms')) as any;
  const { BakeCache } = await import('../../../src/core/bake');
  const { FeltArt, Kit } = await import('../../../src/game/felt');
  const V = CONFIG.view, S = CONFIG.felt.artScale;
  const art = new FeltArt(new BakeCache());
  art.bakeSprites();
  const room = rooms[process.env.KIT_ROOM ?? 'R6'];
  art.startRoom(room);
  while (!art.bakeStep(room));
  const L = room.floorY;
  const ids = Object.entries(Kit) as [string, number][];
  const bg = createCanvas(V.width, V.height);
  art.drawRoom(bg.getContext('2d') as any, room, 0);
  const band = 90;
  for (const [k, tag] of [[S, 'play'], [4, '4x']] as const) {
    const w = tag === 'play' ? V.width : 140 + ids.length * 70;
    const out = createCanvas(Math.ceil(w * k), Math.ceil(band * k));
    const ctx = out.getContext('2d') as any;
    ctx.scale(k, k);
    ctx.drawImage(bg, 0, L - band + 20, V.width, band, 0, 0, V.width, band);
    const fy = band - 20;
    art.drawDust(ctx, 40, fy - 9, 20, 1, 1);
    let x = 100;
    for (const [name, id] of ids) {
      const box = (art as any).kitCell as Float32Array;
      const bh = box[id * 4 + 3]!, bw = box[id * 4 + 2]!;
      // The ring sits round the dustball's core.
      if (name === 'Ring') {
        art.drawDust(ctx, x + bw / 2, fy - 9, 20, 1, 1);
        art.drawKit(ctx, id, x + bw / 2, fy - 9, 1);
      } else if (name === 'Web') {
        // As in R4: a 120 x 8 web box plus the overhang, across a gap above the floor.
        const o = CONFIG.felt.kit.webOverhangPx;
        art.drawKitBox(ctx, id, x, fy - 30 - o, 120, 8 + o * 2);
      } else art.drawKit(ctx, id, x + bw / 2, fy - bh / 2, 1);
      x += Math.max(bw, 50) + 20;
      if (tag === 'play') console.log(`KIT ${name} ${bw}x${bh}`);
    }
    writeFileSync(`kit_${tag}.png`, out.toBuffer('image/png'));
  }
  // Batch 101: the duct grille where it is, at the hub's ceiling, at play size.
  const { drawHubBack, drawHubLive } = await import('../../../src/game/hubArt');
  const { drawFeatures } = await import('../../../src/game/roomFeatures');
  const hub = rooms.HUB;
  const v = hub.vent as Float32Array;
  const camX = Math.max(0, Math.min(hub.w - V.width, v[0]! - V.width / 2));
  const hs = createCanvas(V.width * S, 160 * S);
  const hc = hs.getContext('2d') as any;
  hc.scale(S, S);
  hc.translate(-camX, 0);
  hc.fillStyle = CONFIG.coldOpen.colBack;
  hc.fillRect(camX, 0, V.width, 160);
  drawHubBack(hc, hub.floorY, hub.w, hub.h, false);
  drawFeatures(hc, hub, 0, false, false, -1, false, true, art);
  writeFileSync('kit_grille_hub.png', hs.toBuffer('image/png'));
  console.log(`KIT grille at hub x ${v[0]}, ${v[2]}x${v[3]! * 0.5}`);
  // Batch 104: the room features where they are, at play size (KIT_TAG names the files).
  // Hub upper floor: the plug, the door to R4 with the Up arrow, the gap to the Den's climb.
  const tag = process.env.KIT_TAG ?? 'now';
  const feat = (name: string, rm: any, camX: number, y0: number, h: number, cut: boolean, near: number) => {
    const o = createCanvas(V.width * S, h * S);
    const g = o.getContext('2d') as any;
    g.scale(S, S);
    g.translate(-camX, -y0);
    g.fillStyle = rm.hubArt ? CONFIG.coldOpen.colBack : CONFIG.world.colCarpetBack;
    g.fillRect(camX, y0, V.width, h);
    art.startRoom(rm);
    while (!art.bakeStep(rm));
    if (art.roomReady(rm)) {
      art.drawRoom(g, rm, camX);
      if (rm.hubArt) drawHubLive(g, art, rm.floorY, rm.w, cut, cut ? 5 : 0);
    } else drawHubBack(g, rm.floorY, rm.w, rm.h, false);
    const n = drawFeatures(g, rm, 0, cut, cut, near, cut, true, art);
    writeFileSync(`kit_feat_${name}_${tag}.png`, o.toBuffer('image/png'));
    console.log(`KIT features ${name} (${tag}): ${n} draw calls`);
  };
  const r4door = (() => { const d = hub.doors as Float32Array; for (let i = 0; i < d.length; i += 8) if (d[i + 4] === rooms.RoomId.R4) return i; return -1; })();
  feat('hub', hub, 930, 0, 300, false, r4door);
  feat('hub_cut', hub, 930, 0, 300, true, -1);
  const R3 = rooms.R3;
  feat('r3', R3, Math.max(0, R3.cableAX - V.width / 2), 0, V.height, false, 0);
  feat('r3_cut', R3, Math.max(0, R3.cableAX - V.width / 2), 0, V.height, true, -1);
  const R4 = rooms.R4;
  feat('r4_cord', R4, R4.w - V.width, 0, V.height, false, -1);
  feat('r4_cord_cut', R4, R4.w - V.width, 0, V.height, true, -1);
  // Batch 105: the HUD weapon icons at 1x (logical px, as on a phone) and 4x, old above new,
  // on a dark, a mid and a light backdrop.
  const LN = CONFIG.lens;
  const old = (g: any, i: number, x: number, y: number) => {
    const r = CONFIG.knight.itemR;
    g.lineWidth = LN.iconLineW;
    if (i === 0 || i === 1) {
      g.strokeStyle = i === 1 ? LN.colIcon : LN.colNeedle;
      g.beginPath();
      if (i === 1) g.arc(x, y, LN.iconR, 0, Math.PI * 2);
      else { g.moveTo(x - LN.iconR, y + LN.iconR); g.lineTo(x + LN.iconR, y - LN.iconR); }
      g.stroke();
    } else if (i === 2) {
      g.fillStyle = CONFIG.knight.colShell;
      g.beginPath(); g.arc(x, y + 4, LN.iconR, Math.PI, 0); g.closePath(); g.fill();
    } else if (i === 3) {
      g.strokeStyle = CONFIG.rogue.colPin; g.lineWidth = 2; g.beginPath();
      g.moveTo(x - r * 1.4, y + r * 0.6); g.lineTo(x + r * 1.2, y - r * 0.6);
      g.moveTo(x - r * 1.4 + r * 0.45, y + r * 0.6); g.arc(x - r * 1.4, y + r * 0.6, r * 0.45, 0, Math.PI * 2); g.stroke();
    }
  };
  const icons = [Kit.IconNeedle, Kit.IconLens, Kit.IconShield, Kit.IconPin, Kit.IconWire];
  const bgs = ['#231c24', '#6b5a48', '#d8c8a8'];
  for (const z of [1, 4]) {
    const iw = 44 * icons.length, ih = 44 * 2;
    const ic = createCanvas(iw * bgs.length * z, ih * z);
    const g = ic.getContext('2d') as any;
    g.scale(z, z);
    bgs.forEach((bg, b) => {
      g.fillStyle = bg;
      g.fillRect(b * iw, 0, iw, ih);
      icons.forEach((id, i) => {
        const x = b * iw + 22 + i * 44;
        if (i < 4) old(g, i, x, 22);
        art.drawKit(g, id, x, 66, 1);
      });
    });
    writeFileSync(`kit_icons_${z}x.png`, ic.toBuffer('image/png'));
  }
  console.log('KIT icons: old (top; the Wire had none of its own) and felt (bottom), 1x and 4x');
});
