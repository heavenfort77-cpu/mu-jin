// Mu's body (batch 72: the approved white Mu as a baked sprite; box prototype when off), shared by the cold open and the fight, so both show the same
// machine). Every tell is drawn on the body (decisions 137-139): the turret's red scan slit,
// the front lens glowing red, the nose lifted on the rear wheel, the wheels' spokes, the
// lens glint, and the side brush raised before a flick or an edge clean.

import { CONFIG } from '../config';
import { Kit, type FeltArt } from './felt';

const C = CONFIG.coldOpen;
const T = CONFIG.tells;
const M = CONFIG.mu;

// Batch 72: the baked body sprite (FeltArt.bakeMu): canvas, cell size in sprite px, art scale.
// Null = the box prototype.
let muSprite: CanvasImageSource | null = null;
let muCellW = 0;
let muCellH = 0;
let muScale = 1;
// Batch 110: the kit for Mu's lens, slit, intake, brush and glint (null = the box shapes).
let fx: FeltArt | null = null;
export function setMuFx(art: FeltArt | null): void {
  fx = CONFIG.felt.kit.fxOn && art !== null ? art : null;
}
// Batch 89: Mu's felt wheel in the bits atlas (cell x, y, size px; box size room px).
let wheelSprite: CanvasImageSource | null = null;
let wheelSx = 0;
let wheelSy = 0;
let wheelPx = 0;
let wheelBox = 0;
export function setMuWheel(img: CanvasImageSource, sx: number, sy: number, px: number, box: number): void {
  wheelSprite = img;
  wheelSx = sx;
  wheelSy = sy;
  wheelPx = px;
  wheelBox = box;
}
export function setMuSprite(c: CanvasImageSource, w: number, h: number, scale: number): void {
  muSprite = c;
  muCellW = w;
  muCellH = h;
  muScale = scale;
}
// Playtest fix (window): the bin window baked empty, under the sprite's two rows (at rest, then
// overheated, CONFIG.felt.mu.binGapPx apart): its place in the cell and its size, sprite px.
let binX = 0;
let binY = 0;
let binW = 0;
let binH = 0;
export function setMuBin(x: number, y: number, w: number, h: number): void {
  binX = x;
  binY = y;
  binW = w;
  binH = h;
}

// What the body shows this frame.
export class MuLook {
  // Facing: 1 right, -1 left.
  face = -1;
  // Drawn offset from x (a rock back), px, and the nose lift, radians.
  dx = 0;
  lift = 0;
  wheelA = 0;
  // Scan slit: shown, and its offset across the turret face, px.
  slit = false;
  slitOff = 0;
  lensRed = false;
  glint = false;
  // Side brush raised, 0..1.
  brush = 0;
  // Overheated: the body dims and the lens goes dark.
  hot = 0;
  // Max Suction (batch 30): the intake mouth open 0..1, glowing while it pulls, plugged.
  intake = 0;
  intakeGlow = false;
  plug = false;
  // Batch 117b: the rear vent grille choked by a grille hit (glows).
  choked = false;
  // Batch 117c: the turret cooked by a Focus beam (a hot band at its foot).
  cooking = false;
  // Batch 121: a cord-fed heavy dash's sparks on the front face (0 none, 1 or 2 the frame).
  surge = 0;
  // Playtest fix (window): the family is out of the bin; its window is empty.
  freed = false;
}

// Batch 117b: the approved art's vent grille slat v while choked (CONFIG.rogue.muVentU, in
// bakeMuBody's units): left x, top y, width, height into out.
const VU = 700;
export function ventSlat(bx: number, top: number, face: number, v: number, out: Float32Array): void {
  const u = CONFIG.rogue.muVentU;
  const k = C.muW / VU;
  // From the front end (unit x 10) to the slat's near and far x, px.
  const a = (u[0]! - 10) * k;
  const w = u[2]! * k;
  out[0] = face < 0 ? bx - C.muW / 2 + a : bx + C.muW / 2 - a - w;
  out[1] = top + (u[1]! - 98 + v * u[4]!) * k;
  out[2] = w;
  out[3] = u[3]! * k;
}
const slat = new Float32Array(4);
// Batch 117c: the hot band at the turret's foot while a Focus beam cooks it, into out.
function cookBand(bx: number, top: number, face: number, out: Float32Array): void {
  const h = CONFIG.archer.muCookBandPx;
  out[0] = bx + face * C.turretOffPx - C.turretHalfW;
  out[1] = top - h;
  out[2] = C.turretHalfW * 2;
  out[3] = h;
}

// @hot
// Mu with its body centred on x, wheels on floorY. Draws only inside the body's box (plus
// the raised brush beside its front at most C.brushPx out).
export function drawMuBody(ctx: CanvasRenderingContext2D, x: number, floorY: number, k: MuLook): number {
  const top = floorY - C.muH;
  const bx = x + k.dx;
  const face = k.face;
  const pivot = bx - (face * C.muW) / 2;
  ctx.save();
  ctx.translate(pivot, floorY);
  ctx.rotate(-face * k.lift);
  ctx.translate(-pivot, -floorY);
  if (muSprite !== null) {
    // The approved body (front to the left in the sprite; mirrored when facing right).
    const pad = CONFIG.felt.mu.padPx;
    const dw = muCellW / muScale;
    const dh = muCellH / muScale;
    ctx.save();
    ctx.translate(bx, 0);
    if (face > 0) ctx.scale(-1, 1);
    ctx.drawImage(muSprite, 0, k.hot > 0 ? muCellH : 0, muCellW, muCellH, -C.muW / 2 - pad, top - C.turretH - pad, dw, dh);
    if (k.freed) {
      const sx = k.hot > 0 ? binW + CONFIG.felt.mu.binGapPx : 0;
      ctx.drawImage(muSprite, sx, muCellH * 2, binW, binH, -C.muW / 2 - pad + binX / muScale, top - C.turretH - pad + binY / muScale, binW / muScale, binH / muScale);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = k.hot > 0 ? C.colMuHot : C.colMu;
    ctx.fillRect(bx - C.muW / 2, top, C.muW, C.muH);
    ctx.fillStyle = C.colMuTurret;
    ctx.fillRect(bx + face * C.turretOffPx - C.turretHalfW, top - C.turretH, C.turretHalfW * 2, C.turretH);
  }
  let calls = 2 + drawWheels(ctx, bx, floorY, k.wheelA);
  const lensX = bx + face * (C.muW / 2 - C.lensInsetPx);
  const lensY = top + C.muH * 0.45;
  if (fx !== null) {
    calls += drawMuFx(ctx, fx, bx, top, floorY, face, lensX, lensY, k);
    ctx.restore();
    return calls;
  }
  if (k.cooking) {
    // Batch 117c: the cooked turret's hot band.
    ctx.fillStyle = CONFIG.archer.colCook;
    cookBand(bx, top, face, slat);
    ctx.fillRect(slat[0]!, slat[1]!, slat[2]!, slat[3]!);
    calls++;
  }
  const R = CONFIG.rogue;
  if (k.choked && R.muGrilleOn && R.muGrilleDrawOn) {
    // Batch 117b: the vent grille glows while a grille hit chokes it.
    ctx.fillStyle = R.colGrilleChoked;
    for (let v = 0; v < R.muVentU[5]!; v++) {
      ventSlat(bx, top, face, v, slat);
      ctx.fillRect(slat[0]!, slat[1]!, slat[2]!, slat[3]!);
    }
    calls += R.muVentU[5]!;
  }
  if (k.surge > 0) {
    // Batch 121: the heavy dash's sparks along the front bumper (box shapes: zig-zag bars).
    const U = CONFIG.mu;
    ctx.fillStyle = CONFIG.traps.colSpark;
    const tip = bx + face * (C.muW / 2 + C.lipW);
    const y = floorY - U.surgeTopPx;
    for (let i = 0; i < U.surgeXs.length; i++) {
      const sx = tip - face * U.surgeXs[i]!;
      const j = (i + k.surge) & 1 ? 6 : -6;
      ctx.fillRect(sx - 3 + j, y, 6, U.surgeH / 2);
      ctx.fillRect(sx - 3 - j, y + U.surgeH / 2, 6, U.surgeH / 2);
    }
    calls += U.surgeXs.length * 2;
  }
  ctx.fillStyle = k.lensRed ? C.colLensTell : C.colLens;
  ctx.beginPath();
  ctx.arc(lensX, lensY, C.lensR, 0, Math.PI * 2);
  ctx.fill();
  calls++;
  if (k.slit) {
    ctx.fillStyle = C.colScan;
    ctx.fillRect(bx + face * C.turretOffPx + k.slitOff - T.muSlitW / 2, top - C.turretH * 0.7, T.muSlitW, C.turretH * 0.3);
    calls++;
  }
  if (k.intake > 0) {
    // The intake at the front, low: a mouth that opens through the tell.
    const w = M.intakeW * k.intake;
    const fx = bx + (face * C.muW) / 2;
    ctx.fillStyle = k.plug ? M.colPlug : k.intakeGlow ? M.colIntakeGlow : M.colIntake;
    ctx.fillRect(face > 0 ? fx - w : fx, floorY - T.muWheelR * 2 - M.intakeH, w, M.intakeH);
    calls++;
  }
  if (k.brush > 0) {
    // The side brush on its arm at the front, swung up from the floor.
    const ax = bx + face * (C.muW / 2 - C.brushInsetPx);
    const len = C.brushPx * k.brush;
    ctx.fillStyle = C.colWheel;
    ctx.fillRect(ax - 2, floorY - C.brushRootPx - len, 4, len);
    ctx.fillRect(ax - C.brushTuftPx / 2, floorY - C.brushRootPx - len - 4, C.brushTuftPx, 6);
    calls += 2;
  }
  if (k.glint) {
    const g = C.glintPx;
    ctx.fillStyle = C.colGlint;
    ctx.fillRect(lensX - C.lensR * 1.6, lensY - g / 2, C.lensR * 3.2, g);
    ctx.fillRect(lensX - g / 2, lensY - C.lensR * 1.6, g, C.lensR * 3.2);
    calls += 2;
  }
  ctx.restore();
  return calls;
}

// Batch 110: the same tells in glass, LEDs and bristle, in the same rects as the box shapes.
function drawMuFx(ctx: CanvasRenderingContext2D, a: FeltArt, bx: number, top: number, floorY: number, face: number, lensX: number, lensY: number, k: MuLook): number {
  const lr = C.lensR + 2;
  let calls = a.drawKitBox(ctx, k.lensRed ? Kit.MuLensRed : Kit.MuLens, lensX - lr, lensY - lr, lr * 2, lr * 2);
  if (k.cooking) {
    // Batch 117c: the cooked turret's hot band in the intake's lit felt.
    cookBand(bx, top, face, slat);
    calls += a.drawKitBox(ctx, Kit.MuIntakeGlow, slat[0]!, slat[1]!, slat[2]!, slat[3]!);
  }
  const R = CONFIG.rogue;
  if (k.choked && R.muGrilleOn && R.muGrilleDrawOn) {
    // Batch 117b: the vent grille glows in the intake's lit felt while a grille hit chokes it.
    for (let v = 0; v < R.muVentU[5]!; v++) {
      ventSlat(bx, top, face, v, slat);
      calls += a.drawKitBox(ctx, Kit.MuIntakeGlow, slat[0]!, slat[1]!, slat[2]!, slat[3]!);
    }
  }
  if (k.surge > 0) {
    // Batch 121: the heavy dash's sparks along the front bumper, in the spark trap's two frames.
    const U = CONFIG.mu;
    const tip = bx + face * (C.muW / 2 + C.lipW);
    for (let i = 0; i < U.surgeXs.length; i++) {
      const sx = tip - face * U.surgeXs[i]!;
      calls += a.drawKitBox(ctx, ((i + k.surge) & 1) === 0 ? Kit.SparkA : Kit.SparkB, sx - 18, floorY - U.surgeTopPx, 36, U.surgeH);
    }
  }
  if (k.slit) calls += a.drawKitBox(ctx, Kit.MuSlit, bx + face * C.turretOffPx + k.slitOff - T.muSlitW / 2, top - C.turretH * 0.7 - 1, T.muSlitW, C.turretH * 0.3 + 2);
  if (k.intake > 0) {
    const w = M.intakeW * k.intake;
    const fx0 = bx + (face * C.muW) / 2;
    calls += a.drawKitBox(ctx, k.plug ? Kit.MuClog : k.intakeGlow ? Kit.MuIntakeGlow : Kit.MuIntake, face > 0 ? fx0 - w : fx0, floorY - T.muWheelR * 2 - M.intakeH, w, M.intakeH);
  }
  if (k.brush > 0) {
    const ax = bx + face * (C.muW / 2 - C.brushInsetPx);
    const len = C.brushPx * k.brush;
    calls += a.drawKitBox(ctx, Kit.BrushArm, ax - 3, floorY - C.brushRootPx - len, 6, len);
    calls += a.drawKitBox(ctx, Kit.BrushHead, ax - C.brushTuftPx / 2 - 2, floorY - C.brushRootPx - len - 6, C.brushTuftPx + 4, 8);
  }
  if (k.glint) {
    const g = C.lensR * 3.2 + 4;
    calls += a.drawKitBox(ctx, Kit.MuGlint, lensX - g / 2, lensY - g / 2, g, g);
  }
  return calls;
}

// Two wheels at the body's lower corners, each with spoke marks that turn with the angle.
// Batch 89: with the felt wheel baked, each is the tyre sprite turned by the angle.
function drawWheels(ctx: CanvasRenderingContext2D, bx: number, floorY: number, a: number): number {
  const r = T.muWheelR;
  const cy = floorY - r;
  if (wheelSprite !== null) {
    const d = wheelBox;
    for (let i = -1; i <= 1; i += 2) {
      ctx.save();
      ctx.translate(bx + i * (C.muW / 2 - C.wheelInsetPx), cy);
      ctx.rotate(a);
      ctx.drawImage(wheelSprite, wheelSx, wheelSy, wheelPx, wheelPx, -d / 2, -d / 2, d, d);
      ctx.restore();
    }
    return 2;
  }
  const ca = Math.cos(a) * r;
  const sa = Math.sin(a) * r;
  for (let i = -1; i <= 1; i += 2) {
    const cx = bx + i * (C.muW / 2 - C.wheelInsetPx);
    ctx.fillStyle = C.colWheel;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.colMuTurret;
    const k = C.spokePx;
    ctx.fillRect(cx - ca * 0.6 - k / 2, cy - sa * 0.6 - k / 2, k, k);
    ctx.fillRect(cx + ca * 0.6 - k / 2, cy + sa * 0.6 - k / 2, k, k);
  }
  return 6;
}
// @hot-end
