// Mu's body, box prototype (shared by the cold open and the fight, so both show the same
// machine). Every tell is drawn on the body (decisions 137-139): the turret's red scan slit,
// the front lens glowing red, the nose lifted on the rear wheel, the wheels' spokes, the
// lens glint, and the side brush raised before a flick or an edge clean.

import { CONFIG } from '../config';

const C = CONFIG.coldOpen;
const T = CONFIG.tells;
const M = CONFIG.mu;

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
  ctx.fillStyle = k.hot > 0 ? C.colMuHot : C.colMu;
  ctx.fillRect(bx - C.muW / 2, top, C.muW, C.muH);
  ctx.fillStyle = C.colMuTurret;
  ctx.fillRect(bx - C.turretHalfW, top - C.turretH, C.turretHalfW * 2, C.turretH);
  let calls = 2 + drawWheels(ctx, bx, floorY, k.wheelA);
  const lensX = bx + face * (C.muW / 2 - C.lensInsetPx);
  const lensY = top + C.muH * 0.45;
  ctx.fillStyle = k.lensRed ? C.colLensTell : C.colLens;
  ctx.beginPath();
  ctx.arc(lensX, lensY, C.lensR, 0, Math.PI * 2);
  ctx.fill();
  calls++;
  if (k.slit) {
    ctx.fillStyle = C.colScan;
    ctx.fillRect(bx + k.slitOff - T.muSlitW / 2, top - C.turretH * 0.7, T.muSlitW, C.turretH * 0.3);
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

// Two wheels at the body's lower corners, each with spoke marks that turn with the angle.
function drawWheels(ctx: CanvasRenderingContext2D, bx: number, floorY: number, a: number): number {
  const r = T.muWheelR;
  const cy = floorY - r;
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
