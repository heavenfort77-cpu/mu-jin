// The T0 loop's room features (batch 13, GDD 7): doors walked into with Up, the one-way
// shortcut plug, cable A at the Den's mouth, and the radiator's warm air. The world owns
// the state (gains); these are the checks and the drawing, free of allocations.

import { CONFIG } from '../config';
import { CABLE_CELL_W, Kit, type FeltArt } from './felt';
import { DOOR_CABLES, DOOR_CRACK, DOOR_CRACK_CABLES, DOOR_OPEN, GATE_OPEN_X, isCrack, type RoomDef } from './rooms';

const F = CONFIG.features;

// @hot
// The door whose rect holds the feet at x, y, or -1.
export function doorAt(room: RoomDef, x: number, y: number): number {
  const d = room.doors;
  for (let i = 0; i < d.length; i += 8) {
    if (x > d[i]! && x < d[i]! + d[i + 2]! && y > d[i + 1]! && y <= d[i + 1]! + d[i + 3]! + 1) return i;
  }
  return -1;
}

// Whether door i can be walked through now.
// cords (batch 55): Mu's four power cords all cut (always true with CONFIG.skip.cordDoor off).
export function doorOpen(room: RoomDef, i: number, cableA: boolean, cableB: boolean, cords = true): boolean {
  const lock = room.doors[i + 7]!;
  if (lock === DOOR_OPEN || lock === DOOR_CRACK) return true;
  if (lock === DOOR_CABLES || lock === DOOR_CRACK_CABLES) return cableA && cableB && cords && room.doors[i + 4]! >= 0;
  return false;
}

// Box b (x, y, w, h) overlaps rect x, y, w, h.
export function overlaps(b: Float32Array, x: number, y: number, w: number, h: number): boolean {
  return b[0]! < x + w && b[0]! + b[2]! > x && b[1]! < y + h && b[1]! + b[3]! > y;
}

// A slash box on the plug from above opens it (moved out of the room). True if it opened.
export function hitPlug(room: RoomDef, b: Float32Array, feetY: number): boolean {
  const i = room.plugSolid * 4;
  if (i < 0) return false;
  const s = room.solids;
  if (s[i]! === GATE_OPEN_X) return false;
  if (feetY > s[i + 1]! + 1) return false;
  if (!overlaps(b, s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!)) return false;
  s[i] = GATE_OPEN_X;
  return true;
}

// Cable A hangs from the ceiling to the mouth's floor; a slash anywhere on it cuts it.
export function hitCableA(room: RoomDef, b: Float32Array): boolean {
  if (room.cableAX < 0) return false;
  return overlaps(b, room.cableAX - F.cableHalfW, 0, F.cableHalfW * 2, room.cableAY);
}

// Batch 53: one of Mu's power cords, hung like cable A.
export function hitCord(room: RoomDef, b: Float32Array): boolean {
  if (room.cordX === undefined) return false;
  return overlaps(b, room.cordX - F.cableHalfW, 0, F.cableHalfW * 2, room.cordY!);
}

// A hanging cable from the ceiling to cy; cut leaves cutTopK of it hanging and a stub on the
// floor. Felt (batch 104: cropped jacket and frayed ends) when the kit is baked, else boxes.
function drawCable(ctx: CanvasRenderingContext2D, cx: number, cy: number, cut: boolean, art: FeltArt | null): number {
  if (CONFIG.felt.kit.cableOn && art !== null && art.kit !== null) {
    const x = cx - CABLE_CELL_W / 2;
    if (!cut) return art.drawKitTop(ctx, Kit.Cable, x, 0, cy);
    const top = cy * F.cutTopK;
    let n = art.drawKitTop(ctx, Kit.Cable, x, 0, top - FRAY / 2);
    n += art.drawKit(ctx, Kit.FrayDown, cx, top, 1);
    n += art.drawKitTop(ctx, Kit.Cable, x, cy - F.cutStubPx + FRAY / 2, F.cutStubPx - FRAY / 2);
    return n + art.drawKit(ctx, Kit.FrayUp, cx, cy - F.cutStubPx + FRAY / 2, 1);
  }
  ctx.fillStyle = F.colCable;
  const x = cx - F.cableHalfW / 2;
  if (!cut) ctx.fillRect(x, 0, F.cableHalfW, cy);
  else {
    ctx.fillRect(x, 0, F.cableHalfW, cy * F.cutTopK);
    ctx.fillRect(x, cy - F.cutStubPx, F.cableHalfW, F.cutStubPx);
  }
  return 1;
}
// The frayed end cell's height, px (half of it overlaps the jacket).
const FRAY = 12;

export function drawFeatures(ctx: CanvasRenderingContext2D, room: RoomDef, t: number, cableACut: boolean, cableBCut: boolean, nearDoor: number, cordCut = false, cords = true, art: FeltArt | null = null): number {
  let calls = 0;
  const u = room.updrafts;
  const fx = CONFIG.felt.kit.fxOn && art !== null && art.kit !== null;
  if (u.length > 0 && fx) {
    // Batch 110: the warm shimmer as faint wisps in the same bands.
    ctx.globalAlpha = CONFIG.felt.kit.shimmerAlpha;
    for (let i = 0; i < u.length; i += 4) {
      for (let k = 0; k < F.airBands; k++) {
        const y = u[i + 1]! + u[i + 3]! - ((t * F.airRisePx + k * (u[i + 3]! / F.airBands)) % u[i + 3]!);
        calls += art.drawKitBox(ctx, Kit.Wisp, u[i]! + 4, y - 1, u[i + 2]! - 8, 4);
      }
    }
    ctx.globalAlpha = 1;
  } else if (u.length > 0) {
    // Warm shimmer: faint bands drifting up (hint only, never a marker of danger).
    ctx.fillStyle = F.colWarmAir;
    for (let i = 0; i < u.length; i += 4) {
      for (let k = 0; k < F.airBands; k++) {
        const y = u[i + 1]! + u[i + 3]! - ((t * F.airRisePx + k * (u[i + 3]! / F.airBands)) % u[i + 3]!);
        ctx.fillRect(u[i]! + 4, y, u[i + 2]! - 8, 2);
      }
      calls++;
    }
  }
  const d = room.doors;
  for (let i = 0; i < d.length; i += 8) {
    // A crack is a dark slit in every room, the hub's too (its art draws no cracks).
    if (isCrack(d[i + 7]!) && fx) {
      calls += art.drawKitBox(ctx, Kit.Crack, d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!);
      continue;
    }
    if (isCrack(d[i + 7]!)) {
      ctx.fillStyle = CONFIG.crack.col;
      ctx.fillRect(d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!);
      calls++;
      continue;
    }
    if (room.hubArt && d[i + 7]! !== DOOR_OPEN) continue;
    if (CONFIG.felt.kit.doorOn && art !== null && art.kit !== null) {
      calls += art.drawKitBox(ctx, Kit.Door, d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!);
      continue;
    }
    ctx.fillStyle = F.colDoorway;
    ctx.fillRect(d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!);
    calls++;
  }
  if (nearDoor >= 0 && doorOpen(room, nearDoor, cableACut, cableBCut, cords)) {
    const x = d[nearDoor]! + d[nearDoor + 2]! / 2;
    const y = d[nearDoor + 1]! - F.arrowGapPx;
    ctx.fillStyle = F.colArrow;
    ctx.beginPath();
    ctx.moveTo(x, y - F.arrowPx);
    ctx.lineTo(x + F.arrowPx, y);
    ctx.lineTo(x - F.arrowPx, y);
    ctx.closePath();
    ctx.fill();
    calls++;
  }
  if (room.cableAX >= 0) calls += drawCable(ctx, room.cableAX, room.cableAY, cableACut, art);
  if (room.vent !== undefined) {
    // The duct grille: felt when the kit atlas is baked (batch 101), else a dark slot with
    // three bars (box prototype).
    const v = room.vent;
    if (CONFIG.felt.kit.grilleOn && art !== null && art.kit !== null) {
      calls += art.drawKitBox(ctx, Kit.Grille, v[0]!, v[1]!, v[2]!, v[3]! * 0.5);
    } else {
      ctx.fillStyle = F.colVent;
      ctx.fillRect(v[0]!, v[1]!, v[2]!, v[3]! * 0.5);
      ctx.fillStyle = F.colCable;
      for (let k = 1; k < 4; k++) ctx.fillRect(v[0]! + (v[2]! * k) / 4 - 1, v[1]!, 2, v[3]! * 0.5);
      calls += 4;
    }
  }
  if (room.cordX !== undefined) calls += drawCable(ctx, room.cordX, room.cordY!, cordCut, art);
  if (room.plugSolid >= 0) {
    const s = room.solids;
    const i = room.plugSolid * 4;
    if (s[i]! !== GATE_OPEN_X && CONFIG.felt.kit.plugOn && art !== null && art.kit !== null) {
      calls += art.drawKitBox(ctx, Kit.Plug, s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!);
    } else if (s[i]! !== GATE_OPEN_X) {
      ctx.fillStyle = F.colPlug;
      ctx.fillRect(s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!);
      calls++;
    }
  }
  return calls;
}
// @hot-end
