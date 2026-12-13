// The hub's box-prototype backdrop, shared by the cold open and the world so the hand-off
// after the imu line shows no jump: warm light, radiator, floor, Mu's door high on the
// right with its two cable plugs and cords (decisions 89, 98).

import { CONFIG } from '../config';
import { Kit, type FeltArt } from './felt';

const C = CONFIG.coldOpen;

// @hot
// cableBCut: the right plug (cord toward R1, cable B) hangs loose once cable B is cut.
// cordsCut (batch 53): a bit per power cord (R4, R6, R9, R12); four plugs along the door's top
// edge, cords running up, each one dropping when its cord is cut.
export function drawHubBack(ctx: CanvasRenderingContext2D, floorY: number, roomW: number, roomH: number, cableBCut: boolean, cordsCut = 0): number {
  ctx.fillStyle = C.colWarm;
  ctx.fillRect(40, floorY - 330, 380, 330);
  ctx.fillStyle = C.colRadiator;
  for (let i = 0; i < 9; i++) ctx.fillRect(70 + i * 32, floorY - 320, 22, 230);
  ctx.fillRect(70, floorY - 90, 8, 90);
  ctx.fillRect(326, floorY - 90, 8, 90);
  ctx.fillStyle = C.colFloor;
  ctx.fillRect(0, floorY, roomW, roomH - floorY);
  const dx = roomW - 220;
  const dy = floorY - 360;
  ctx.fillStyle = C.colDoor;
  ctx.fillRect(dx, dy, 150, 110);
  ctx.fillStyle = C.colCord;
  ctx.fillRect(dx - 160, dy + 30, 160, 3);
  ctx.fillRect(dx + 150, dy + 70, 60, 3);
  ctx.fillStyle = C.colPlug;
  ctx.fillRect(dx - 8, dy + 24, 16, 16);
  ctx.fillRect(dx + 142, dy + 64 + (cableBCut ? C.plugDropPx : 0), 16, 16);
  for (let i = 0; i < 4; i++) {
    const px = dx + 22 + i * 32;
    const cut = ((cordsCut >> i) & 1) === 1;
    ctx.fillStyle = C.colCord;
    ctx.fillRect(px + 4, 0, 3, cut ? dy - 40 : dy - 10);
    ctx.fillStyle = C.colPlug;
    ctx.fillRect(px, dy - 14 + (cut ? C.plugDropPx : 0), 12, 12);
  }
  return 27;
}
// Batch 106: the felt hub's moving parts over its bake: the two cable plugs at Mu's dock bay
// (the right one drops once cable B is cut) and the four power cords from the ceiling with their
// plugs (each cord shortens with a frayed end and its plug drops when cut). Same rects as the
// box backdrop above.
export function drawHubLive(ctx: CanvasRenderingContext2D, art: FeltArt, floorY: number, roomW: number, cableBCut: boolean, cordsCut = 0): number {
  const dx = roomW - 220;
  const dy = floorY - 360;
  let calls = art.drawKitBox(ctx, Kit.PlugHead, dx - 8, dy + 24, 16, 16);
  calls += art.drawKitBox(ctx, Kit.PlugHead, dx + 142, dy + 64 + (cableBCut ? C.plugDropPx : 0), 16, 16);
  for (let i = 0; i < 4; i++) {
    const px = dx + 22 + i * 32;
    const cut = ((cordsCut >> i) & 1) === 1;
    const len = cut ? dy - 40 : dy - 10;
    calls += art.drawKitTop(ctx, Kit.Cable, px + 2.5, 0, len, 6);
    if (cut) calls += art.drawKitBox(ctx, Kit.FrayDown, px + 1.5, len - 6, 8, 10);
    calls += art.drawKitBox(ctx, Kit.PlugHead, px, dy - 14 + (cut ? C.plugDropPx : 0), 12, 12);
  }
  return calls;
}

// The lint nest (decision 133): a low bowl of fluff with a hollow. The family sleeps in the
// hub's nest in the cold open; the dustball rests, saves and respawns at nests after it.
export function drawNest(ctx: CanvasRenderingContext2D, nx: number, fy: number, lit: boolean, art: FeltArt | null = null): number {
  const W = CONFIG.world;
  // Batch 107: the felt nest (foot 4 px above the cell's bottom).
  if (CONFIG.felt.kit.nestOn && art !== null && art.kit !== null) return art.drawKitBox(ctx, lit ? Kit.NestLit : Kit.Nest, nx - 48, fy - 32, 96, 36);
  ctx.fillStyle = lit ? W.colNestLit : W.colNest;
  ctx.beginPath();
  ctx.ellipse(nx, fy - W.nestBowlY, W.nestRx, W.nestRy, 0, 0, Math.PI * 2);
  const lx = nx - W.nestRx + W.nestTuftIn;
  const rx = nx + W.nestRx - W.nestTuftIn;
  const ty = fy - W.nestTuftY;
  ctx.moveTo(lx + W.nestTuftR, ty);
  ctx.arc(lx, ty, W.nestTuftR, 0, Math.PI * 2);
  ctx.moveTo(rx + W.nestTuftR, ty);
  ctx.arc(rx, ty, W.nestTuftR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = W.colNestHollow;
  ctx.beginPath();
  ctx.ellipse(nx, fy - W.nestHollowY, W.nestRx * W.nestHollowKx, W.nestRy * W.nestHollowKy, 0, 0, Math.PI * 2);
  ctx.fill();
  return 2;
}
// @hot-end
