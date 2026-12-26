// Macro Felt in the game (batch 22; style approved 2026-12-05, documentary sample approved
// 2026-12-12). Ported from tools/art/doc-sample.mjs (itself ported from the approved style
// test): the felt dustball, the Dust Mite, the carpet rooms' backdrop and the documentary
// finish (vignette, grain). Everything is baked into canvases (sprites at boot under the
// loading card, a room's backdrop one screen per step during the room fade) and only
// drawn with drawImage in play. Values are in CONFIG.felt.

import { CONFIG } from '../config';
import { VS } from '../core/viewSize';
import type { BakeCache, Canvas2D, Ctx2D } from '../core/bake';
import { Gain } from './gains';
import { setMuBin, setMuFx, setMuSprite, setMuWheel } from './muArt';
import { RoomId, type RoomDef } from './rooms';

const F = CONFIG.felt;
const V = CONFIG.view;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Stroke {
  a: number;
  r0: number;
  r1: number;
  curl: number;
  w: number;
  front: boolean;
  pick: number;
  skew: number;
  inner: boolean;
}

// A dustball palette: the hero's (CONFIG.felt.dust) or a family member's warm one.
interface Palette {
  readonly core: string;
  readonly deep: string;
  readonly mid: string;
  readonly light: string;
  readonly rim: string;
  readonly felt: string;
}

function strokes(seed: number = F.seed): Stroke[] {
  const r = rng(seed);
  const out: Stroke[] = [];
  for (let i = 0; i < F.strokesMax; i++) {
    const a = r() * Math.PI * 2;
    const inner = r() >= F.edgeShare;
    const r0 = inner ? F.coreR * (0.9 + r() * 0.4) : F.fluffR * (0.55 + r() * 0.2);
    const r1 = inner ? F.coreR + (F.fluffR - F.coreR) * (0.35 + r() * 0.25) : F.fluffR * (0.86 + r() * 0.14);
    const curl = (r() - 0.5) * F.curl;
    const w = 0.6 + r() * 0.7;
    const front = r() < F.frontShare;
    const skew = (r() - 0.5) * F.skew;
    const pick = r();
    out.push({ a, r0, r1, curl, w, front, pick, skew, inner });
  }
  return out;
}

// The approved dustball at health hp (1..20), centred at (cx, cy), in sprite units.
// P is the palette (the hero's by default); eyes false leaves the eyes to the caller (the family).
function bakeDustball(g: Ctx2D, cx: number, cy: number, hp: number, list: Stroke[], P: Palette = F.dust, eyes = true): void {
  const n = Math.round(F.strokesMin + ((F.strokesMax - F.strokesMin) * (hp - 1)) / 19);
  const alpha = F.strokeAlpha * (0.55 + (0.45 * hp) / 20);
  const la = F.lightAngle;
  g.lineCap = 'round';
  const fh = g.createRadialGradient(cx, cy, F.coreR * 0.8, cx, cy, F.fluffR * 0.92);
  fh.addColorStop(0, P.felt);
  fh.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = F.feltAlpha * (0.35 + (0.65 * hp) / 20);
  g.fillStyle = fh;
  g.beginPath();
  g.arc(cx, cy, F.fluffR, 0, Math.PI * 2);
  g.fill();
  const lx = cx + Math.cos(la) * F.fluffR * 0.3;
  const ly = cy + Math.sin(la) * F.fluffR * 0.3;
  const fl = g.createRadialGradient(lx, ly, 1, lx, ly, F.fluffR * 0.7);
  fl.addColorStop(0, P.light);
  fl.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = F.feltLitAlpha * (0.35 + (0.65 * hp) / 20);
  g.fillStyle = fl;
  g.beginPath();
  g.arc(cx, cy, F.fluffR, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  for (let layer = 0; layer < 2; layer++) {
    if (layer === 1) {
      const gr = g.createRadialGradient(cx + Math.cos(la) * 4, cy + Math.sin(la) * 4, 1, cx, cy, F.coreR);
      gr.addColorStop(0, P.deep);
      gr.addColorStop(1, P.core);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, F.coreR, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < n; i++) {
      const s = list[i]!;
      if ((layer === 1) !== s.front) continue;
      const ca = Math.cos(s.a);
      const sa = Math.sin(s.a);
      const r0 = s.front ? F.coreR * 0.92 : s.r0;
      const r1 = s.front ? F.coreR + (s.r1 - F.coreR) * 0.6 : s.r1;
      const x0 = cx + ca * r0;
      const y0 = cy + sa * r0;
      const ea = s.a + s.skew;
      const len = r1 - r0;
      const x1 = cx + Math.cos(ea) * r1;
      const y1 = cy + Math.sin(ea) * r1;
      const mx = (x0 + x1) / 2 - sa * s.curl * len;
      const my = (y0 + y1) / 2 + ca * s.curl * len;
      const ld = Math.cos(s.a - la);
      let col: string = P.deep;
      if (ld > 0.6) col = P.rim;
      else if (ld > 0.15) col = s.pick < 0.5 ? P.light : P.mid;
      else if (ld > -0.4) col = s.pick < 0.5 ? P.mid : P.deep;
      g.globalAlpha = s.front ? alpha * 0.6 : s.inner ? alpha * F.innerAlpha : alpha;
      g.strokeStyle = col;
      g.lineWidth = Math.max(F.minHairPx / F.dustK, s.front ? s.w * 0.6 : s.w);
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(mx, my, x1, y1);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  if (!eyes) return;
  for (let k = -1; k <= 1; k += 2) {
    const ex = cx + k * 6 + 0.5;
    const ey = cy - 1;
    g.fillStyle = F.eye;
    g.beginPath();
    g.ellipse(ex, ey, 3.3, 4.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = F.glint;
    g.beginPath();
    g.arc(ex - 1.1, ey - 1.6, 1.1, 0, Math.PI * 2);
    g.fill();
  }
}

// The approved Dust Mite: felted bead, eight hair legs, bead eyes, mandible tufts. crouch:
// 0 stands, 1 the tell pose. Sprite units, feet at feetY.
// Batch 134: the hero at full health, for the logo and the splash (src/core/intro.ts).
export function bakeHeroDust(g: Ctx2D, cx: number, cy: number): void {
  bakeDustball(g, cx, cy, 20, strokes());
}

function bakeMite(g: Ctx2D, cx: number, feetY: number, face: number, crouch: number, seed: number): void {
  const M = F.mite;
  const r = rng(seed);
  const rx = M.rx * (1 + 0.3 * crouch);
  const ry = M.ry * (1 - 0.4 * crouch);
  const cy = feetY - ry - 6 * (1 - crouch) - 2;
  g.lineCap = 'round';
  g.strokeStyle = M.leg;
  g.lineWidth = 1.4;
  for (let k = 0; k < 4; k++) {
    for (let s = -1; s <= 1; s += 2) {
      const ax = cx + (k - 1.5) * rx * 0.45;
      const ay = cy + ry * 0.5;
      const kx = ax + s * (5 + k * 2);
      const ky = ay - 3 + crouch * 3;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(kx, ky);
      g.lineTo(kx + s * 3, feetY);
      g.stroke();
    }
  }
  const body = g.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, rx);
  body.addColorStop(0, M.mid);
  body.addColorStop(1, M.core);
  g.fillStyle = body;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const x0 = cx + ca * rx * 0.75;
    const y0 = cy + sa * ry * 0.75;
    const x1 = cx + ca * (rx + 2 + r() * 4);
    const y1 = cy + sa * (ry + 2 + r() * 4);
    const ld = Math.cos(a - F.lightAngle);
    g.strokeStyle = ld > 0.6 ? M.rim : ld > 0 ? M.light : M.deep;
    g.globalAlpha = 0.8;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 4, (y0 + y1) / 2 + (r() - 0.5) * 4, x1, y1);
    g.stroke();
  }
  g.globalAlpha = 1;
  const hx = cx + face * rx * 0.7;
  g.strokeStyle = M.light;
  g.lineWidth = 1.2;
  for (let s = -1; s <= 1; s += 2) {
    g.beginPath();
    g.moveTo(hx, cy + 2);
    g.quadraticCurveTo(hx + face * 6, cy + 2 + s * 2, hx + face * 8, cy + 5 + s * 2);
    g.stroke();
  }
  for (let k = 0; k < 2; k++) {
    const ex = hx - face * (2 + k * 5);
    const ey = cy - 3;
    g.fillStyle = F.eye;
    g.beginPath();
    g.arc(ex, ey, 2.1, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = F.glint;
    g.beginPath();
    g.arc(ex - 0.7, ey - 0.8, 0.7, 0, Math.PI * 2);
    g.fill();
  }
}

interface HairLook {
  core: string;
  deep: string;
  mid: string;
  light: string;
  rim: string;
}

// Proposal (waiting for the owner): a felt hairball of radius R centred at (cx, cy): a dark
// tangled core wrapped in arcs of hair lit from the one warm light, a few loose strands, bead
// eyes peeking through. kind 1 (Elite) adds a crown of stiff strands; kind 2 (Matriarch)
// wears the thimble as a helm and hangs two braided loops.
export function bakeHairball(g: Ctx2D, cx: number, cy: number, R: number, kind: number, seed: number): void {
  const H = F.hair;
  const look: HairLook = kind === 1 ? H.elite : kind === 2 ? H.matriarch : H.ball;
  const r = rng(seed);
  const la = F.lightAngle;
  const core = g.createRadialGradient(cx + Math.cos(la) * R * 0.2, cy + Math.sin(la) * R * 0.2, 1, cx, cy, R * 0.85);
  core.addColorStop(0, look.deep);
  core.addColorStop(1, look.core);
  g.fillStyle = core;
  g.beginPath();
  g.arc(cx, cy, R * 0.85, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  const strand = (k: number) => {
    const a = r() * Math.PI * 2;
    const span = 0.6 + r() * 1.1;
    const rad = R * (0.5 + r() * 0.55);
    const ox = (r() - 0.5) * R * 0.24;
    const oy = (r() - 0.5) * R * 0.24;
    const mid = a + span / 2;
    const ld = Math.cos(mid - la) * (rad / R);
    g.strokeStyle = ld > 0.55 ? look.rim : ld > 0.15 ? look.light : ld > -0.3 ? look.mid : look.deep;
    g.globalAlpha = 0.75 + r() * 0.25;
    g.lineWidth = (0.7 + r() * 0.9) * (R / 22);
    g.beginPath();
    g.arc(cx + ox, cy + oy, rad, a, a + span);
    g.stroke();
    void k;
  };
  for (let k = 0; k < H.strands; k++) strand(k);
  // Loose strands curling out from the edge.
  for (let k = 0; k < H.loose; k++) {
    const a = r() * Math.PI * 2;
    const x0 = cx + Math.cos(a) * R * 0.9;
    const y0 = cy + Math.sin(a) * R * 0.9;
    const x1 = cx + Math.cos(a + 0.3) * R * (1.2 + r() * 0.25);
    const y1 = cy + Math.sin(a + 0.3) * R * (1.2 + r() * 0.25);
    g.strokeStyle = Math.cos(a - la) > 0.3 ? look.light : look.mid;
    g.globalAlpha = 0.8;
    g.lineWidth = 0.8 * (R / 22);
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x1 + (r() - 0.5) * R * 0.3, y0 + (r() - 0.5) * R * 0.3, x1, y1);
    g.stroke();
  }
  g.globalAlpha = 1;
  // Bead eyes, low and to the front, half hidden by a few strands.
  const er = Math.max(2, R * 0.11);
  for (let k = -1; k <= 1; k += 2) {
    const ex = cx + k * R * 0.28;
    const ey = cy + R * 0.12;
    g.fillStyle = F.eye;
    g.beginPath();
    g.arc(ex, ey, er, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = F.glint;
    g.beginPath();
    g.arc(ex - er * 0.35, ey - er * 0.4, er * 0.35, 0, Math.PI * 2);
    g.fill();
  }
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 0.8;
    g.strokeStyle = look.mid;
    g.globalAlpha = 0.85;
    g.lineWidth = 0.9 * (R / 22);
    g.beginPath();
    g.arc(cx + (r() - 0.5) * R * 0.5, cy - R * 0.55, R * 0.75, a + 0.9, a + 1.6);
    g.stroke();
  }
  g.globalAlpha = 1;
  if (kind === 1) {
    // The bull's crown: stiff strands bristling from the top.
    for (let k = 0; k < 18; k++) {
      const a = -Math.PI / 2 + (k / 17 - 0.5) * 1.6;
      g.strokeStyle = k % 3 === 0 ? look.light : look.mid;
      g.lineWidth = 1.2 * (R / 22);
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8);
      g.lineTo(cx + Math.cos(a) * R * (1.25 + r() * 0.2), cy + Math.sin(a) * R * (1.25 + r() * 0.2));
      g.stroke();
    }
  }
  if (kind === 2) {
    // Two braided loops hanging at her sides.
    for (let s = -1; s <= 1; s += 2) {
      for (let k = 0; k < 5; k++) {
        g.strokeStyle = k % 2 === 0 ? look.light : look.mid;
        g.lineWidth = 1.6 * (R / 22);
        g.beginPath();
        g.ellipse(cx + s * R * 0.92, cy + R * (0.05 + k * 0.16), R * 0.09, R * 0.07, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // The thimble, worn as a helm (she lays it down when beaten: the Thimble Shield).
    const tw = R * 0.62;
    const th = R * 0.55;
    const tx = cx - tw / 2;
    const ty = cy - R * 0.98 - th * 0.55;
    const tg = g.createLinearGradient(tx, 0, tx + tw, 0);
    tg.addColorStop(0, H.thimbleDark);
    tg.addColorStop(0.35, H.thimble);
    tg.addColorStop(1, H.thimbleDark);
    g.fillStyle = tg;
    g.beginPath();
    g.moveTo(tx, ty + th);
    g.lineTo(tx + tw * 0.08, ty + th * 0.15);
    g.quadraticCurveTo(cx, ty - th * 0.12, tx + tw * 0.92, ty + th * 0.15);
    g.lineTo(tx + tw, ty + th);
    g.closePath();
    g.fill();
    g.fillStyle = H.thimbleDark;
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.arc(tx + tw * (0.2 + k * 0.15), ty + th * (0.32 + row * 0.2), Math.max(0.6, R * 0.018), 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = H.thimble;
    g.fillRect(tx - 1, ty + th - 2, tw + 2, 3);
  }
}

// A carpet fibre rope (back row), sprite units.
function rope(g: Ctx2D, x: number, baseY: number, h: number, w: number, r: () => number, lit: number): void {
  const C = F.carpet;
  const steps = Math.ceil(h / 9);
  for (let i = 0; i < steps; i++) {
    const y = baseY - i * 9;
    const sway = Math.sin(i * 0.35 + x) * 3;
    g.fillStyle = i % 2 === 0 ? C.mid : C.base;
    g.beginPath();
    g.ellipse(x + sway, y, w / 2, 7, -0.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = C.dark;
    g.globalAlpha = 0.55;
    g.beginPath();
    g.ellipse(x + sway + w * 0.22, y + 1, w * 0.22, 6, -0.6, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    if (lit > 0) {
      g.fillStyle = C.light;
      g.globalAlpha = 0.5 * lit;
      g.beginPath();
      g.ellipse(x + sway - w * 0.2, y - 2, w * 0.16, 4, -0.6, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
  }
  const tip = baseY - steps * 9;
  g.strokeStyle = C.light;
  g.globalAlpha = 0.35 + 0.4 * lit;
  g.lineWidth = 1;
  for (let k = 0; k < 9; k++) {
    g.beginPath();
    g.moveTo(x, tip + 4);
    g.lineTo(x + (r() - 0.5) * w * 1.4, tip - 6 - r() * 10);
    g.stroke();
  }
  g.globalAlpha = 1;
}

// Light from a room's sunbeam columns (x, w pairs) at a room x: 0 outside, 1 at the centre.
function litAt(sb: Float32Array, x: number): number {
  for (let i = 0; i < sb.length; i += 2) {
    const a = sb[i]!;
    const w = sb[i + 1]!;
    if (x >= a && x <= a + w) return Math.sin(((x - a) / w) * Math.PI);
  }
  return 0;
}

// Batch 62 (sample, CONFIG.felt.deskArtOn): R6 Desktop Canyon at dust scale. The wall and the
// window glow, far giants out of focus, a fallen pencil behind the canyons, the desk's lit
// top edge and wood face following the room's floor solids, heat patches as light shafts with
// glare on the lacquer, motes in the light, a dark foreground. One screen (chunk i).
// Batch 62: R6 gets the desk backdrop only with the sample switched on (CONFIG.felt.deskArtOn).
export function deskArt(room: RoomDef): boolean {
  return F.deskArtOn && room.id === RoomId.R6;
}

// Batch 71: rooms with a baked felt backdrop other than the carpet rooms: the bake for each,
// or null (box prototype). One screen per call.
type RoomBake = (g: Ctx2D, room: RoomDef, i: number, W: number, H: number) => void;
export function roomBake(room: RoomDef): RoomBake | null {
  if (deskArt(room)) return bakeDeskChunk;
  if (F.altar.on && room.id === RoomId.R7) return bakeAltarChunk;
  if (F.abyss.on && room.id === RoomId.R4) return bakeAbyssChunk;
  if (F.laundry.on && room.id === RoomId.R8) return bakeLaundryChunk;
  if (F.shelf.on && room.id === RoomId.R5) return bakeShelfChunk;
  if (F.cable.on && room.id === RoomId.R9) return bakeCableChunk;
  if (F.sill.on && room.id === RoomId.R10) return bakeSillChunk;
  if (F.toy.on && room.id === RoomId.R11) return bakeToyChunk;
  if (F.bin.on && room.id === RoomId.R12) return bakeBinChunk;
  if (F.hub.on && room.id === RoomId.Hub) return bakeHubChunk;
  return null;
}

// Batch 74: rooms whose bake draws their own fixed platforms and walls (the world then skips
// them). Solids that move or change (gates, plugs, Mu's top, cobweb lids) are never baked.
export function bakesSolids(room: RoomDef): boolean {
  const id = room.id;
  if (id === RoomId.R8) return F.laundry.on;
  // Batches 75-79: the T2/T3 rooms bake theirs too.
  if (id === RoomId.R5) return F.shelf.on;
  if (id === RoomId.R9) return F.cable.on;
  if (id === RoomId.R10) return F.sill.on;
  // Batch 115: R7's leg, rail, plug and cables.
  if (id === RoomId.R7) return F.altar.on;
  if (id === RoomId.R11) return F.toy.on;
  if (id === RoomId.R12) return F.bin.on;
  if (id === RoomId.Hub) return F.hub.on;
  return false;
}
// @hot
export function liveSolid(room: RoomDef, k: number): boolean {
  if (k === room.gateSolid || k === room.plugSolid || (room.muTopSolid >= 0 && k >= room.muTopSolid && k <= room.muTopSolid + 2)) return true;
  const w = room.webs;
  for (let i = 0; i < w.length; i++) if (w[i] === k) return true;
  return false;
}
// @hot-end

// Batch 73: the tones for a felt room's own platforms (the box solids drawn over the bake):
// fill and lit top. Carpet rooms keep F.solid / F.solidTop.
const SOLID_CARPET: readonly string[] = [F.solid, F.solidTop];
// Batch 107: the felt slab style for a room's drawn platforms (Kit.SlabPile / SlabSlat / SlabWood).
export function slabFor(room: RoomDef): number {
  if (room.id === RoomId.R4) return Kit.SlabSlat;
  if (room.id === RoomId.R6) return Kit.SlabWood;
  return Kit.SlabPile;
}
const SOLID_ABYSS: readonly string[] = [F.abyss.slat, F.abyss.slatTop];
export function solidTones(room: RoomDef): readonly string[] {
  if (room.id === RoomId.R4 && F.abyss.on) return SOLID_ABYSS;
  return SOLID_CARPET;
}

// The floor of a baked room follows its floor solids (those at or below the floor line), so
// a pit stays open: material in each solid's rect, dark everywhere else below the floor line.
function floorSolids(g: Ctx2D, room: RoomDef, x0: number, W: number, H: number, fill: string | CanvasGradient, pit: string): void {
  const L = room.floorY;
  g.fillStyle = pit;
  g.fillRect(0, L, W, H - L);
  g.fillStyle = fill;
  const s = room.solids;
  for (let i = 0; i < s.length; i += 4) {
    if (s[i + 1]! < L) continue;
    const a = s[i]! - x0;
    const b = a + s[i + 2]!;
    if (b < 0 || a > W) continue;
    g.fillRect(a, s[i + 1]!, s[i + 2]!, s[i + 3]!);
  }
}

// R4 Under-Bed Abyss (batch 73): darkness under the bed. The bed's underside is a ceiling of
// giant slats and sagging box-spring cloth far above; lost things loom out of focus (a sock,
// a coin on edge); thin cracks of light fall where the room's sunbeams are (decision 20);
// dusty floorboards, the cobweb pit left open.
export function bakeAbyssChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.abyss;
  const L = room.floorY;
  const x0 = i * W;
  const r = rng(F.seed + room.id * 101 + i * 7 + 13);
  const wg = g.createLinearGradient(0, 0, 0, L);
  wg.addColorStop(0, A.wallTop);
  wg.addColorStop(1, A.wallBottom);
  g.fillStyle = wg;
  g.fillRect(0, 0, W, H);
  const blur = 'filter' in g;
  // The bed's underside: box-spring cloth sagging between giant slats.
  if (blur) g.filter = `blur(${A.farBlurPx}px)`;
  g.fillStyle = A.cloth;
  g.beginPath();
  g.moveTo(0, 0);
  for (let x = 0; x <= W; x += 40) g.lineTo(x, A.clothY + Math.sin((x0 + x) * 0.012) * 10);
  g.lineTo(W, 0);
  g.closePath();
  g.fill();
  g.fillStyle = A.slatFar;
  for (let sx = A.slatGapPx - (x0 % A.slatGapPx) - A.slatW; sx < W; sx += A.slatGapPx) g.fillRect(sx, 0, A.slatW, A.slatY);
  // Lost things, out of focus on the far floor: a sock heap and a coin on edge.
  for (let k = 0; k < 2; k++) {
    const fx = r() * W;
    const kind = (i + k) % 2;
    g.fillStyle = kind === 0 ? A.sock : A.coin;
    g.beginPath();
    if (kind === 0) g.ellipse(fx, L - 50, 150 + r() * 60, 70 + r() * 30, (r() - 0.5) * 0.3, 0, Math.PI * 2);
    else g.ellipse(fx, L - 120, 28, 120, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (blur) g.filter = 'none';
  g.fillStyle = `rgba(4,3,5,${A.dimFar})`;
  g.fillRect(0, 0, W, L);
  // Cracks of light: thin warm shafts from the bed's edge, with a pool on the boards.
  const sb = room.sunbeams;
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < sb.length; k += 2) {
    const a = sb[k]! - x0;
    const b = a + sb[k + 1]!;
    if (b < -A.leanPx || a > W + A.leanPx) continue;
    const gr = g.createLinearGradient(0, 0, 0, L);
    gr.addColorStop(0, `rgba(${A.lightRgb},${A.lightAlpha})`);
    gr.addColorStop(1, `rgba(${A.lightRgb},${A.lightAlpha * 0.5})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(a - A.leanPx + 10, 0);
    g.lineTo(b - A.leanPx - 10, 0);
    g.lineTo(b, L);
    g.lineTo(a, L);
    g.closePath();
    g.fill();
    // Motes in the crack.
    g.fillStyle = `rgba(${A.lightRgb},0.55)`;
    for (let m = 0; m < A.motes; m++) {
      const t = r();
      const mx = a - A.leanPx * (1 - t) + r() * (b - a);
      g.fillRect(mx, t * L, 1.2, 1.2);
    }
    const pool = g.createRadialGradient((a + b) / 2, L + 4, 4, (a + b) / 2, L + 4, A.poolPx);
    pool.addColorStop(0, `rgba(${A.lightRgb},0.35)`);
    pool.addColorStop(1, `rgba(${A.lightRgb},0)`);
    g.fillStyle = pool;
    g.fillRect(0, L - A.poolPx, W, H - L + A.poolPx);
  }
  g.globalCompositeOperation = 'source-over';
  // Dusty floorboards, the pit left open.
  floorSolids(g, room, x0, W, H, A.board, A.pit);
  g.save();
  g.beginPath();
  const s = room.solids;
  for (let k = 0; k < s.length; k += 4) if (s[k + 1]! >= L) g.rect(s[k]! - x0, s[k + 1]!, s[k + 2]!, s[k + 3]!);
  g.clip();
  g.strokeStyle = A.boardSeam;
  g.lineWidth = 2;
  g.beginPath();
  for (let bx = A.boardPx - (x0 % A.boardPx); bx < W; bx += A.boardPx) {
    g.moveTo(bx, L);
    g.lineTo(bx - 24, H);
  }
  g.stroke();
  g.strokeStyle = A.grain;
  g.lineWidth = 1;
  for (let k = 0; k < A.grainLines; k++) {
    const y = L + 4 + r() * (H - L - 8);
    const x = r() * W;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 30 + r() * 120, y + (r() - 0.5) * 2);
    g.stroke();
  }
  // Grey dust lying on the boards (the dustball's own kind, everywhere down here).
  g.fillStyle = A.fuzz;
  for (let k = 0; k < A.fuzzN; k++) {
    g.beginPath();
    g.ellipse(r() * W, L + 2 + r() * 8, 6 + r() * 16, 1.5 + r() * 2, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = A.boardEdge;
  g.fillRect(0, L, W, 1);
  g.restore();
  // Out-of-focus foreground: dark fuzz at the bottom edge.
  g.fillStyle = A.fg;
  for (let k = 0; k < 12; k++) {
    g.beginPath();
    g.ellipse(r() * W, H + 26, 30 + r() * 30, 34 + r() * 20, 0, 0, Math.PI * 2);
    g.fill();
  }
}

// R7 Baseboard Altar (batch 71): Mu's room, the Spotless Void. The baseboard towers as a dark
// painted giant with a lit moulding; the floor is sterile pale tile with no dust on it; Mu's
// dock at the far right; the window's warm light from the left fades into the machine's cold.
export function bakeAltarChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.altar;
  const L = room.floorY;
  const x0 = i * W;
  const r = rng(F.seed + room.id * 101 + i * 7 + 9);
  // Wall above the baseboard.
  const wg = g.createLinearGradient(0, 0, 0, L);
  wg.addColorStop(0, A.wallTop);
  wg.addColorStop(1, A.wallBottom);
  g.fillStyle = wg;
  g.fillRect(0, 0, W, H);
  const top = L - A.boardPx;
  // The altar: a giant wall outlet above the dock, out of focus, its two cords running down
  // behind the board to Mu's dock (the power that lets Mu run).
  const ox = room.w - A.outletFromRightPx - x0;
  if (ox > -A.outletW && ox < W + A.outletW) {
    const blur = 'filter' in g;
    if (blur) g.filter = `blur(${A.outletBlurPx}px)`;
    const oy = top - A.outletH - A.outletAbovePx;
    g.fillStyle = A.outlet;
    g.beginPath();
    g.roundRect(ox - A.outletW / 2, oy, A.outletW, A.outletH, 18);
    g.fill();
    g.fillStyle = A.outletShade;
    g.fillRect(ox + A.outletW / 2 - 14, oy + 10, 10, A.outletH - 20);
    for (let k = 0; k < 2; k++) {
      const sy = oy + A.outletH * (0.3 + k * 0.4);
      g.fillStyle = A.socket;
      g.beginPath();
      g.roundRect(ox - 40, sy - 26, 80, 52, 14);
      g.fill();
      // A plug in each socket, its cord falling to the board.
      g.fillStyle = A.plug;
      g.fillRect(ox - 28, sy - 20, 56, 40);
      g.strokeStyle = A.cord;
      g.lineWidth = A.cordPx;
      g.beginPath();
      g.moveTo(ox - 10 + k * 20, sy + 20);
      g.bezierCurveTo(ox - 30 + k * 60, top - 20, ox + 40 + k * 40, top - 10, ox + 60 + k * 30, top + 4);
      g.stroke();
    }
    if (blur) g.filter = 'none';
  }
  // The baseboard: a giant plank whose face runs from the moulding down to the floor.
  const face = g.createLinearGradient(0, top, 0, L);
  face.addColorStop(0, A.board);
  face.addColorStop(1, A.boardDark);
  g.fillStyle = face;
  g.fillRect(0, top, W, A.boardPx);
  // Paint grain: long faint strokes along the plank.
  g.lineWidth = 1;
  for (let k = 0; k < A.grainLines; k++) {
    const y = top + A.mouldPx + r() * (A.boardPx - A.mouldPx);
    const x = r() * W;
    g.strokeStyle = r() < 0.5 ? A.grainLight : A.grainDark;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 40 + r() * 160, y + (r() - 0.5) * 2);
    g.stroke();
  }
  // The moulding: a rounded bead along the top, lit from above, and its shadow.
  const mg = g.createLinearGradient(0, top - A.mouldPx, 0, top + A.mouldPx);
  mg.addColorStop(0, A.mouldLight);
  mg.addColorStop(0.45, A.mould);
  mg.addColorStop(1, A.boardDark);
  g.fillStyle = mg;
  g.fillRect(0, top - A.mouldPx, W, A.mouldPx * 2);
  g.fillStyle = A.mouldEdge;
  g.fillRect(0, top - A.mouldPx, W, 2);
  // The window's warm light, strongest at the room's left end; the machine's cold at the right.
  const roomW = room.w;
  const warm = g.createLinearGradient(-x0, 0, roomW - x0, 0);
  warm.addColorStop(0, `rgba(${A.warmRgb},${A.warmAlpha})`);
  warm.addColorStop(0.55, `rgba(${A.warmRgb},0)`);
  warm.addColorStop(0.7, `rgba(${A.coldRgb},0)`);
  warm.addColorStop(1, `rgba(${A.coldRgb},${A.coldAlpha})`);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = warm;
  g.fillRect(0, 0, W, L);
  g.globalCompositeOperation = 'source-over';
  // Scuffs on the paint where Mu's bumper has hit the board, low along the right half.
  g.fillStyle = A.scuff;
  for (let k = 0; k < A.scuffs; k++) {
    const x = x0 + r() * W;
    if (x < roomW * 0.4) continue;
    g.beginPath();
    g.ellipse(x - x0, L - 18 - r() * 30, 12 + r() * 30, 2 + r() * 3, 0, 0, Math.PI * 2);
    g.fill();
  }
  // The Spotless Void: sterile pale tile, a hard reflection of the board, grout lines.
  g.fillStyle = A.tile;
  g.fillRect(0, L, W, H - L);
  // The board's reflection in the gloss: a hard dark band, no mid-tones (mid-greys fail the
  // contrast gate against both the core and the light fluff).
  g.fillStyle = A.tileRefl;
  g.fillRect(0, L, W, A.reflPx);
  const tg = g.createLinearGradient(0, L + A.reflPx, 0, H);
  tg.addColorStop(0, A.tile);
  tg.addColorStop(1, A.tileFront);
  g.fillStyle = tg;
  g.fillRect(0, L + A.reflPx, W, H - L - A.reflPx);
  g.strokeStyle = A.grout;
  g.lineWidth = 1;
  g.beginPath();
  for (let gx = A.tilePx - (x0 % A.tilePx); gx < W; gx += A.tilePx) {
    g.moveTo(gx, L);
    g.lineTo(gx - (H - L) * A.tileLean, H);
  }
  for (let gy = L + A.tileRowPx; gy < H; gy += A.tileRowPx) {
    g.moveTo(0, gy);
    g.lineTo(W, gy);
  }
  g.stroke();
  // The specular line along the tile's front edge (the only hard shine, like Mu's).
  g.fillStyle = A.tileShine;
  g.fillRect(0, L, W, 1);
  // Mu's dock at the far right: a low dark slab, two contacts, a green charge light.
  const dx = (room.dockX >= 0 ? room.dockX : -9999) - x0;
  if (dx > -A.dockW && dx < W + A.dockW) {
    const bx = dx + CONFIG.coldOpen.muW / 2 - 10;
    g.fillStyle = A.dock;
    g.beginPath();
    g.moveTo(bx, L);
    g.lineTo(bx, L - A.dockH + 14);
    g.quadraticCurveTo(bx, L - A.dockH, bx + 14, L - A.dockH);
    g.lineTo(bx + A.dockW, L - A.dockH);
    g.lineTo(bx + A.dockW, L);
    g.closePath();
    g.fill();
    g.fillStyle = A.dockEdge;
    g.fillRect(bx + 14, L - A.dockH, A.dockW - 14, 2);
    g.fillStyle = A.contact;
    g.fillRect(bx - 3, L - 22, 5, 9);
    g.fillRect(bx - 3, L - 40, 5, 9);
    g.fillStyle = A.led;
    g.beginPath();
    g.arc(bx + 26, L - A.dockH + 16, 3, 0, Math.PI * 2);
    g.fill();
  }
  // Batch 115: the Goliath arena's furniture as near giants, tops off screen.
  eachFixed(room, A.kinds, x0, W, (a, y, w, h, k, kind) => {
    if (kind === 'L') {
      // The table leg: turned wood running up out of the frame, a metal glide at its foot.
      const lg = g.createLinearGradient(a, 0, a + w, 0);
      lg.addColorStop(0, A.wood[2]!);
      lg.addColorStop(0.35, A.wood[1]!);
      lg.addColorStop(1, A.wood[0]!);
      g.fillStyle = lg;
      g.fillRect(a, y, w, h);
      g.strokeStyle = 'rgba(30,18,10,0.35)';
      g.lineWidth = 2;
      for (let gx = a + 8; gx < a + w - 4; gx += 11) {
        g.beginPath();
        g.moveTo(gx, y);
        g.bezierCurveTo(gx + 4, y + h * 0.3, gx - 4, y + h * 0.6, gx + 2, y + h);
        g.stroke();
      }
      for (const ry of [y + h * 0.16, y + h * 0.5]) {
        g.fillStyle = A.wood[0]!;
        g.beginPath();
        g.roundRect(a - 6, ry, w + 12, 26, 12);
        g.fill();
        g.fillStyle = A.wood[2]!;
        g.fillRect(a - 2, ry + 3, w + 4, 4);
      }
      const gy = y + h - 30;
      const gg = g.createLinearGradient(a, 0, a + w, 0);
      gg.addColorStop(0, A.glide[2]!);
      gg.addColorStop(0.4, A.glide[1]!);
      gg.addColorStop(1, A.glide[0]!);
      g.fillStyle = gg;
      g.beginPath();
      g.roundRect(a - 10, gy, w + 20, 30, [14, 14, 3, 3]);
      g.fill();
    } else if (kind === 'r') {
      // The rail: a beam out of the leg, lit along its top, its end grain toward us.
      g.fillStyle = A.wood[1]!;
      g.fillRect(a, y, w, h + 14);
      g.fillStyle = A.wood[2]!;
      g.fillRect(a, y, w, 3);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(a, y + h + 14, w, 6);
      g.fillStyle = A.wood[0]!;
      g.beginPath();
      g.ellipse(a + w - 6, y + (h + 14) / 2, 7, (h + 14) / 2, 0, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 'c') {
      // A hanging cable: two strands falling from the table top, slack across the platform.
      const t = A.hangPx;
      for (let pass = 0; pass < 2; pass++) {
        g.strokeStyle = pass === 0 ? A.hang[1]! : A.hang[2]!;
        g.lineWidth = pass === 0 ? t : 2;
        const off = pass === 0 ? 0 : -t / 2 + 2;
        g.beginPath();
        g.moveTo(a - A.hangRisePx * 0.4, -20);
        g.bezierCurveTo(a - 30, y * 0.6, a - 10, y + off, a + 20, y + t / 2 + off);
        g.lineTo(a + w - 20, y + t / 2 + off);
        g.bezierCurveTo(a + w + 10, y + off, a + w + 30, y * 0.6, a + w + A.hangRisePx * 0.4, -20);
        g.stroke();
      }
    }
  });
  // Out-of-focus foreground: one soft dark band (nothing grows on the Void).
  const fgG = g.createLinearGradient(0, H - A.fgPx, 0, H);
  fgG.addColorStop(0, 'rgba(10,9,9,0)');
  fgG.addColorStop(1, A.fg);
  g.fillStyle = fgG;
  g.fillRect(0, H - A.fgPx, W, A.fgPx);
}

export function bakeDeskChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const D = F.desk;
  const L = room.floorY;
  const x0 = i * W;
  const r = rng(F.seed + room.id * 101 + i * 7 + 5);
  const wg = g.createLinearGradient(0, 0, 0, L);
  wg.addColorStop(0, D.wallTop);
  wg.addColorStop(1, D.wallBottom);
  g.fillStyle = wg;
  g.fillRect(0, 0, W, H);
  // The window glow: one warm light from the upper left of the room (strongest on screen 0).
  const wx = -x0 * 0.35 - 120;
  const glow = g.createRadialGradient(wx, -60, 40, wx, -60, W * 0.9);
  glow.addColorStop(0, `rgba(${D.windowRgb},${D.windowAlpha})`);
  glow.addColorStop(1, `rgba(${D.windowRgb},0)`);
  g.fillStyle = glow;
  g.fillRect(0, 0, W, L);
  // Far giants: tall spines and a cup running off the top, soft (depth of field).
  const blur = 'filter' in g;
  if (blur) g.filter = `blur(${D.giantBlurPx}px)`;
  for (let k = 0; k < 9; k++) {
    const x = r() * W;
    const w = 50 + r() * 90;
    const top = -40 + r() * 120;
    g.fillStyle = D.giants[k % D.giants.length]!;
    g.fillRect(x, top, w, L - 30 - top);
    g.fillStyle = `rgba(${D.windowRgb},0.10)`;
    g.fillRect(x, top, 4, L - 30 - top);
  }
  if (blur) g.filter = 'none';
  g.fillStyle = 'rgba(14,9,7,0.35)';
  g.fillRect(0, 0, W, L);
  // A fallen pencil lying behind the canyons, dimmed.
  const py = L - 46;
  g.fillStyle = D.pencilDark;
  g.fillRect(-20, py, W + 40, 34);
  g.fillStyle = D.pencil;
  g.fillRect(-20, py + 4, W + 40, 12);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = -20; x < W + 20; x += 120) g.fillRect(x, py, 2, 34);
  // Dimmed into the background toward the lane, so it stays dark behind him (3:1 gate).
  const dim = g.createLinearGradient(0, L - 110, 0, L - 50);
  dim.addColorStop(0, 'rgba(14,9,7,0)');
  dim.addColorStop(1, `rgba(14,9,7,${D.backDim})`);
  g.fillStyle = dim;
  g.fillRect(-20, L - 110, W + 40, 110);
  // Heat patches: slanted shafts over their gameplay columns, a pool and glare on the desk.
  const sb = room.sunbeams;
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < sb.length; k += 2) {
    const a = sb[k]! - x0;
    const b = a + sb[k + 1]!;
    if (b < -F.beamLeanPx || a > W + F.beamLeanPx) continue;
    const gr = g.createLinearGradient(0, 0, 0, L);
    gr.addColorStop(0, `rgba(${F.beamRgb},${F.beamAlpha})`);
    gr.addColorStop(0.7, `rgba(${F.beamRgb},${F.beamAlpha * 0.5})`);
    gr.addColorStop(1, `rgba(${F.beamRgb},${F.beamAlpha * D.beamFloorK})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(a - F.beamLeanPx, 0);
    g.lineTo(b - F.beamLeanPx * 0.4, 0);
    g.lineTo(b, L);
    g.lineTo(a, L);
    g.closePath();
    g.fill();
    for (let m = 0; m < D.motes; m++) {
      const t = r();
      const y = r() * L;
      const x = a - F.beamLeanPx * (1 - y / L) + t * (b - a);
      g.fillStyle = `rgba(${F.beamRgb},${0.25 + r() * 0.4})`;
      g.fillRect(x, y, 1.5, 1.5);
    }
  }
  g.globalCompositeOperation = 'source-over';
  // The desk: every solid that reaches the bottom is desk; its top edge lit, its face grained.
  const so = room.solids;
  for (let k = 0; k < so.length; k += 4) {
    const sx = so[k]! - x0;
    const sy = so[k + 1]!;
    const sw = so[k + 2]!;
    if (sx > W || sx + sw < 0 || sy === 0) continue;
    if (sy + so[k + 3]! < H - 1) {
      // A raised plank (the ruler): pale, with tick marks along its face.
      const sh = so[k + 3]!;
      g.fillStyle = D.ruler;
      g.fillRect(sx, sy, sw, sh);
      g.fillStyle = D.rulerTick;
      for (let t = 6; t < sw; t += 10) g.fillRect(sx + t, sy + 2, 1, t % 50 === 6 ? sh - 4 : sh / 2);
      g.fillStyle = 'rgba(14,9,7,0.55)';
      g.fillRect(sx + 4, sy + sh, sw - 4, 6);
      continue;
    }
    const deep = sy > L;
    const face = g.createLinearGradient(0, sy, 0, H);
    face.addColorStop(0, deep ? D.woodDark : D.wood);
    face.addColorStop(1, D.woodDark);
    g.fillStyle = face;
    g.fillRect(sx, sy, sw, H - sy);
    g.fillStyle = deep ? D.wood : D.woodTop;
    g.fillRect(sx, sy, sw, D.edgePx);
    if (deep) {
      // A canyon: its walls in shadow, darkest at the bottom.
      const cg = g.createLinearGradient(0, L, 0, sy);
      cg.addColorStop(0, 'rgba(20,13,10,0.2)');
      cg.addColorStop(1, D.gap);
      g.fillStyle = cg;
      g.fillRect(sx, L, sw, sy - L);
      g.fillStyle = D.gap;
      g.fillRect(sx, L, 10, sy - L);
      g.fillRect(sx + sw - 10, L, 10, sy - L);
      g.fillStyle = 'rgba(14,9,7,0.5)';
      g.fillRect(sx, sy, sw, H - sy);
    }
  }
  g.strokeStyle = D.grain;
  g.lineWidth = 1;
  for (let k = 0; k < D.grainLines; k++) {
    const y = L + D.edgePx + 2 + r() * (H - L - 20);
    const x = r() * W;
    const len = 60 + r() * 220;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 4, x + len * 0.7, y + (r() - 0.5) * 4, x + len, y + (r() - 0.5) * 3);
    g.stroke();
  }
  // Heat patches on the desk top: the pool of light and a glare line on the lacquer.
  for (let k = 0; k < sb.length; k += 2) {
    const c = sb[k]! - x0 + sb[k + 1]! / 2;
    if (c < -300 || c > W + 300) continue;
    const pool = g.createRadialGradient(c, L + 4, 8, c, L + 4, 200);
    pool.addColorStop(0, `rgba(${F.beamRgb},${D.poolAlpha})`);
    pool.addColorStop(1, `rgba(${F.beamRgb},0)`);
    g.fillStyle = pool;
    g.fillRect(c - 220, L, 440, H - L);
    g.fillStyle = D.glare;
    g.fillRect(c - sb[k + 1]! / 2, L, sb[k + 1]!, 2);
  }
  // Foreground: the near edge of the desk, out of focus and darkest.
  g.fillStyle = D.fg;
  for (let k = 0; k < 10; k++) {
    g.beginPath();
    g.ellipse(r() * W, H + 26, 40 + r() * 50, 34 + r() * 20, (r() - 0.5) * 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.fillRect(0, H - 10, W, 10);
}

// R8 Laundry Pile (batch 74; batch 114 near giants): inside a mountain of worn clothes at dust
// scale. Giant drapes of cloth hang from far above, their threads, a seam's stitches and a shirt
// button bigger than the dustball; a towel's terry loops as the floor. Fixed solids: a jeans
// cuff rolled over the tunnel (denim twill, orange stitches), hems of cloth with stitches and a
// drape below, and a knitted sweater's wall (giant knit stitches, ribbing at its foot).
export function bakeLaundryChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.laundry;
  const N = A.near;
  const L = room.floorY;
  const x0 = i * W;
  wallFill(g, W, H, L, A.wallTop, A.wallBottom);
  // Giant drapes: vertical folds of cloth from off the top down to the towel, on a room-wide
  // grid so the screens join. Each fold: a lit crest and shadowed troughs, then its threads.
  eachSlot(x0, W, N.foldStep, N.foldStep, F.seed + 4000, (r, x) => {
    const col = A.cloths[Math.floor(r() * A.cloths.length)]!;
    const w = N.foldStep * (1.1 + r() * 0.5);
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.6)');
    gr.addColorStop(0.5, col);
    gr.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = col;
    g.fillRect(x, 0, w, L + 2);
    g.fillStyle = gr;
    g.fillRect(x, 0, w, L + 2);
    // Threads: the weave at dust scale.
    g.fillStyle = `rgba(0,0,0,${N.threadAlpha})`;
    for (let y = 0; y < L; y += N.threadPx) g.fillRect(x, y, w, 1);
    g.fillStyle = `rgba(255,255,255,${N.threadAlpha * 0.4})`;
    for (let tx = x + 2; tx < x + w; tx += N.threadPx) g.fillRect(tx, 0, 1, L);
    // The fold's foot crumples on the towel.
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.ellipse(x + w / 2, L, w * 0.55, 18, 0, Math.PI, 0);
    g.fill();
  });
  // A seam across the drapes with giant stitches, and a shirt button, room-wide.
  const sy = N.seamY;
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(0, sy - 6, W, 14);
  g.fillStyle = N.stitch;
  for (let x = -((x0 + 1000) % (N.stitchLen * 2)); x < W; x += N.stitchLen * 2) g.fillRect(x, sy, N.stitchLen, 4);
  for (let b = 0; b < N.buttons.length; b++) {
    const bx = N.buttons[b]! - x0;
    if (bx < -N.buttonR - 10 || bx > W + N.buttonR + 10) continue;
    const by = N.buttonY;
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.ellipse(bx + 8, by + 10, N.buttonR, N.buttonR * 0.9, 0, 0, Math.PI * 2);
    g.fill();
    const bg2 = g.createRadialGradient(bx - N.buttonR * 0.4, by - N.buttonR * 0.4, 4, bx, by, N.buttonR);
    bg2.addColorStop(0, N.button[2]!);
    bg2.addColorStop(0.6, N.button[1]!);
    bg2.addColorStop(1, N.button[0]!);
    g.fillStyle = bg2;
    g.beginPath();
    g.arc(bx, by, N.buttonR, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = N.button[0]!;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(bx, by, N.buttonR * 0.72, 0, Math.PI * 2);
    g.stroke();
    // Four holes and the thread through them, each hole near the dustball's size.
    g.fillStyle = '#0a0808';
    for (let h = 0; h < 4; h++) {
      g.beginPath();
      g.arc(bx + (h % 2 ? 1 : -1) * N.buttonR * 0.26, by + (h < 2 ? -1 : 1) * N.buttonR * 0.26, N.buttonR * 0.11, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = N.stitch;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(bx - N.buttonR * 0.26, by - N.buttonR * 0.26);
    g.lineTo(bx + N.buttonR * 0.26, by + N.buttonR * 0.26);
    g.moveTo(bx + N.buttonR * 0.26, by - N.buttonR * 0.26);
    g.lineTo(bx - N.buttonR * 0.26, by + N.buttonR * 0.26);
    g.stroke();
  }
  g.fillStyle = `rgba(10,8,10,${N.veil})`;
  g.fillRect(0, 0, W, L);
  // A warm glow from the window side, low over the pile.
  const glow = g.createRadialGradient(-x0 + A.glowX, L - 260, 20, -x0 + A.glowX, L - 260, 700);
  glow.addColorStop(0, `rgba(${A.glowRgb},${A.glowAlpha})`);
  glow.addColorStop(1, `rgba(${A.glowRgb},0)`);
  g.fillStyle = glow;
  g.fillRect(0, 0, W, L);
  // The floor: a towel's terry loops, each loop near half the dustball's height.
  floorSolids(g, room, x0, W, H, A.towel, A.pit);
  clipFloor(g, room, x0);
  g.lineWidth = N.loopW;
  for (let row = 0; row < 4; row++) {
    eachSlot(x0, W, N.loopStep, 20, F.seed + 4100 + row * 13, (r, x) => {
      g.strokeStyle = r() < 0.5 ? A.towelLight : A.towelDark;
      const lr = N.loopR * (0.75 + r() * 0.5);
      g.beginPath();
      g.arc(x + (row % 2) * N.loopStep * 0.5, L + 6 + row * 14 + lr, lr, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
    });
  }
  g.fillStyle = A.towelEdge;
  g.fillRect(0, L, W, 2);
  g.restore();
  eachFixed(room, A.kinds, x0, W, (a, y, sw, sh, k, kind) => {
    const r = rng(F.seed + room.id * 101 + k * 31);
    if (kind === 'c') {
      // A jeans cuff rolled over the tunnel: denim twill, a rounded roll, orange stitches.
      const D = N.denim;
      const gg = g.createLinearGradient(0, y, 0, y + sh);
      gg.addColorStop(0, D[2]!);
      gg.addColorStop(0.25, D[1]!);
      gg.addColorStop(1, D[0]!);
      g.fillStyle = gg;
      g.beginPath();
      g.roundRect(a - 6, y, sw + 12, sh, [sh * 0.45, sh * 0.45, 10, 10]);
      g.fill();
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(220,230,255,0.14)';
      g.lineWidth = 2;
      g.beginPath();
      for (let d = -sh; d < sw + sh; d += 7) {
        g.moveTo(a + d, y + sh);
        g.lineTo(a + d + sh * 0.6, y);
      }
      g.stroke();
      g.restore();
      g.fillStyle = N.stitch;
      for (let x = 14; x < sw - 10; x += N.stitchLen * 2) g.fillRect(a + x, y + sh * 0.62, N.stitchLen, 4);
      // Frayed threads hang from its lower edge over the tunnel.
      g.strokeStyle = D[1]!;
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 8; x < sw; x += 14 + r() * 10) {
        g.moveTo(a + x, y + sh - 2);
        g.quadraticCurveTo(a + x + 4, y + sh + 6, a + x + (r() - 0.5) * 8, y + sh + 6 + r() * 8);
      }
      g.stroke();
    } else if (kind === 'k') {
      // A knitted sweater's wall: rows of giant V stitches, ribbing at its foot, wool fuzz.
      const K = N.knit;
      g.fillStyle = K[0]!;
      g.fillRect(a, y, sw, sh);
      const rib = N.ribPx;
      for (let ry = y + sh - rib - N.knitH; ry > y - N.knitH; ry -= N.knitH) {
        for (let kx = a + ((ry / N.knitH) % 2 ? N.knitW / 2 : 0) - N.knitW; kx < a + sw; kx += N.knitW) {
          for (let side = 0; side < 2; side++) {
            g.fillStyle = K[1 + side]!;
            g.beginPath();
            g.ellipse(kx + N.knitW * (0.32 + side * 0.36), ry + N.knitH * 0.5, N.knitW * 0.2, N.knitH * 0.6, side ? 0.55 : -0.55, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      // Ribbing: vertical ridges at the foot.
      for (let x = a; x < a + sw; x += 18) {
        g.fillStyle = K[1]!;
        g.fillRect(x + 2, y + sh - rib, 10, rib);
        g.fillStyle = K[2]!;
        g.fillRect(x + 3, y + sh - rib, 3, rib);
      }
      g.strokeStyle = 'rgba(220,200,190,0.25)';
      g.lineWidth = 1;
      g.beginPath();
      for (let f = 0; f < sw / 6; f++) {
        const fx = a + r() * sw;
        g.moveTo(fx, y + sh);
        g.quadraticCurveTo(fx + 4, y + sh + 6, fx + (r() - 0.5) * 12, y + sh + 4 + r() * 8);
      }
      g.stroke();
      // Its lit edge facing the room.
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(a + sw - 6, y, 6, sh);
    } else {
      // A hem of cloth across the pile: the doubled edge, a stitch line, and the cloth draping below.
      const col = A.folds[k % A.folds.length]!;
      const dh = A.drapePx;
      g.fillStyle = col[0]!;
      g.beginPath();
      g.moveTo(a - 4, y + sh);
      g.lineTo(a + sw + 4, y + sh);
      for (let x = sw + 4; x >= -4; x -= 12) g.lineTo(a + x, y + sh + dh * (0.6 + 0.4 * Math.sin((x0 + a + x) * 0.21)));
      g.closePath();
      g.fill();
      slab(g, a - 4, y, sw + 8, sh, col, 6);
      g.fillStyle = N.stitch;
      for (let x = 10; x < sw - 6; x += N.stitchLen * 2) g.fillRect(a + x, y + sh * 0.5, N.stitchLen, 3);
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let x = 10; x < sw; x += 22) {
        g.moveTo(a + x, y + sh + 2);
        g.lineTo(a + x + 3, y + sh + dh * 0.6);
      }
      g.stroke();
    }
  });
  foreground(g, x0, W, H, A.fg, F.seed + 4200);
}

// Batches 75-79: helpers for the T2/T3 room bakes. Things that can cross a screen's edge are
// placed on a room-wide grid with a seed per slot (never per screen), so both screens draw the
// same shape and the seam does not show.
type SolidFn = (a: number, y: number, w: number, h: number, k: number, kind: string) => void;
// Calls fn for each fixed solid above the floor line that shows on screen i (a is screen x),
// with its kind letter from the room's CONFIG kinds string (one letter per solid, in order).
function eachFixed(room: RoomDef, kinds: string, x0: number, W: number, fn: SolidFn): void {
  const s = room.solids;
  const L = room.floorY;
  for (let k = 0; k < s.length; k += 4) {
    if (s[k + 1]! >= L || liveSolid(room, k / 4)) continue;
    const a = s[k]! - x0;
    if (a + s[k + 2]! < -80 || a > W + 80) continue;
    fn(a, s[k + 1]!, s[k + 2]!, s[k + 3]!, k / 4, kinds[k / 4] ?? '?');
  }
}
// Calls fn(slot rng, screen x) for each slot of step px whose x is within margin of screen i.
function eachSlot(x0: number, W: number, step: number, margin: number, seed: number, fn: (r: () => number, x: number, n: number) => void): void {
  for (let n = Math.floor((x0 - margin) / step); n * step < x0 + W + margin; n++) fn(rng(seed + n * 977), n * step - x0, n);
}
function wallFill(g: Ctx2D, W: number, H: number, L: number, top: string, bottom: string): void {
  const wg = g.createLinearGradient(0, 0, 0, L);
  wg.addColorStop(0, top);
  wg.addColorStop(1, bottom);
  g.fillStyle = wg;
  g.fillRect(0, 0, W, H);
}
function blurOn(g: Ctx2D, px: number): void {
  if ('filter' in g) g.filter = `blur(${px}px)`;
}
function blurOff(g: Ctx2D): void {
  if ('filter' in g) g.filter = 'none';
}
// Clips to the room's floor solids (so a pit stays open); pair with g.restore().
function clipFloor(g: Ctx2D, room: RoomDef, x0: number): void {
  g.save();
  g.beginPath();
  const s = room.solids;
  for (let k = 0; k < s.length; k += 4) if (s[k + 1]! >= room.floorY) g.rect(s[k]! - x0, s[k + 1]!, s[k + 2]!, s[k + 3]!);
  g.clip();
}
// Sunbeam shafts with motes and a pool on the floor (R10), additive.
function beams(g: Ctx2D, sb: Float32Array, x0: number, W: number, H: number, L: number, rgb: string, alpha: number, lean: number, motes: number, poolPx: number, seed: number): void {
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < sb.length; k += 2) {
    const a = sb[k]! - x0;
    const b = a + sb[k + 1]!;
    if (b < -lean || a > W + lean) continue;
    const r = rng(seed + k * 13);
    const gr = g.createLinearGradient(0, 0, 0, L);
    gr.addColorStop(0, `rgba(${rgb},${alpha})`);
    gr.addColorStop(1, `rgba(${rgb},${alpha * 0.55})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(a - lean, 0);
    g.lineTo(b - lean, 0);
    g.lineTo(b, L);
    g.lineTo(a, L);
    g.closePath();
    g.fill();
    g.fillStyle = `rgba(${rgb},0.6)`;
    for (let m = 0; m < motes; m++) {
      const t = r();
      g.fillRect(a - lean * (1 - t) + r() * (b - a), t * L, 1.4, 1.4);
    }
    const cx = (a + b) / 2;
    const pool = g.createRadialGradient(cx, L + 4, 4, cx, L + 4, poolPx);
    pool.addColorStop(0, `rgba(${rgb},0.4)`);
    pool.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = pool;
    g.fillRect(0, L - poolPx, W, H - L + poolPx);
  }
  g.globalCompositeOperation = 'source-over';
}
// A rounded slab with a top-lit gradient, a lit lip and a dark underside line.
function slab(g: Ctx2D, a: number, y: number, w: number, h: number, c: readonly string[], rad: number): void {
  const gg = g.createLinearGradient(0, y, 0, y + h);
  gg.addColorStop(0, c[1]!);
  gg.addColorStop(1, c[0]!);
  g.fillStyle = gg;
  g.beginPath();
  g.roundRect(a, y, w, h, Math.min(rad, h / 2, w / 2));
  g.fill();
  g.fillStyle = c[2]!;
  g.fillRect(a + Math.min(rad, 3), y, w - 2 * Math.min(rad, 3), 2);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(a + 2, y + h - 2, w - 4, 2);
}
// Dark out-of-focus lumps along the bottom edge.
function foreground(g: Ctx2D, x0: number, W: number, H: number, col: string, seed: number): void {
  g.fillStyle = col;
  eachSlot(x0, W, 90, 80, seed, (r, x) => {
    g.beginPath();
    g.ellipse(x + r() * 60, H + 26, 34 + r() * 34, 32 + r() * 18, (r() - 0.5) * 0.4, 0, Math.PI * 2);
    g.fill();
  });
}

// R5 Bookshelf Peak (batch 75; batch 114 near giants): inside a bookcase at dust scale. Giant
// standing books fill the back, their feet on the bottom shelf's board and their tops far off
// screen: cloth threads, a gilt band, part of a stamped letter. Cool light pours through the
// gap between two books under the window. Baked solids: card slips jutting from the seams,
// wooden rulers wedged on their edge and one lying flat (millimetre ticks), a slip under the window.
export function bakeShelfChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.shelf;
  const N = A.near;
  const L = room.floorY;
  const x0 = i * W;
  wallFill(g, W, H, L, A.wallTop, A.wallBottom);
  // Giant spines between the seams.
  for (let s = 0; s < N.seams.length - 1; s++) {
    const a = N.seams[s]! + N.gaps[s]! / 2 - x0;
    const b = N.seams[s + 1]! - N.gaps[s + 1]! / 2 - x0;
    if (b < -20 || a > W + 20) continue;
    const r = rng(F.seed + 5000 + s * 31);
    const c = N.cloth[s % N.cloth.length]!;
    const gr = g.createLinearGradient(a, 0, b, 0);
    gr.addColorStop(0, c[0]!);
    gr.addColorStop(0.45, c[1]!);
    gr.addColorStop(0.82, c[2]!);
    gr.addColorStop(1, c[1]!);
    g.fillStyle = gr;
    g.fillRect(a, 0, b - a, L + 2);
    // Cloth threads.
    g.fillStyle = `rgba(0,0,0,${N.weaveAlpha})`;
    for (let y = (s * 3) % N.weavePx; y < L; y += N.weavePx) g.fillRect(a, y, b - a, 1);
    for (let x = a + 2; x < b; x += N.weavePx) g.fillRect(x, 0, 1, L);
    // Gilt band near the foot, worn at the edges (its height differs book to book).
    const by = L - N.bandUp + Math.round((r() - 0.5) * 2 * N.bandJitter);
    g.fillStyle = N.gilt;
    g.fillRect(a + 6, by, b - a - 12, N.bandH);
    g.fillStyle = N.giltDark;
    g.fillRect(a + 6, by + 4, b - a - 12, 2);
    g.fillRect(a + 6, by + N.bandH - 6, b - a - 12, 2);
    // Part of a giant stamped letter above the band, a different shape on each book (its top
    // is off screen): stem and leg, a bowl, stem and bar, or two stems.
    g.globalAlpha = N.letterAlpha;
    g.strokeStyle = N.gilt;
    g.lineWidth = N.letterW;
    g.lineCap = 'butt';
    const lx = a + (b - a) * (0.25 + r() * 0.3);
    const foot = by - 50;
    const shape = s % 4;
    g.beginPath();
    if (shape === 0) {
      g.moveTo(lx, -10);
      g.lineTo(lx, foot);
      g.moveTo(lx + 8, foot * 0.45);
      g.lineTo(lx + 110, foot);
    } else if (shape === 1) {
      g.arc(lx + 60, foot * 0.55, Math.min(120, foot * 0.4), Math.PI * 0.15, Math.PI * 1.85);
    } else if (shape === 2) {
      g.moveTo(lx, -10);
      g.lineTo(lx, foot);
      g.moveTo(lx - 70, foot * 0.35);
      g.lineTo(lx + 90, foot * 0.35);
    } else {
      g.moveTo(lx, -10);
      g.lineTo(lx, foot);
      g.moveTo(lx + 130, -10);
      g.lineTo(lx + 130, foot);
    }
    g.stroke();
    // The serif under each letter.
    g.fillStyle = N.gilt;
    g.fillRect(lx - N.letterW, foot - N.letterW * 0.25, N.letterW * 3, N.letterW * 0.5);
    g.globalAlpha = 1;
    // The cover board's foot on the shelf, bumped dark.
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(a, L - 10, b - a, 10);
  }
  g.fillStyle = `rgba(6,4,3,${N.veil})`;
  g.fillRect(0, 0, W, L);
  // The gap under the window: glass light from top to the shelf.
  const ws = N.windowSeam;
  const wx = N.seams[ws]! - x0;
  const wh = N.gaps[ws]! / 2;
  if (wx > -A.glowR && wx < W + A.glowR) {
    const wg2 = g.createLinearGradient(0, 0, 0, L);
    wg2.addColorStop(0, A.windowTop);
    wg2.addColorStop(1, A.windowLow);
    g.fillStyle = wg2;
    g.fillRect(wx - wh + 10, 0, wh * 2 - 20, L);
    // Far out of focus through the glass: the garden's soft dark shapes low down, then the
    // window's frame (a mullion and a glazing bar, giant at dust scale).
    g.save();
    g.beginPath();
    g.rect(wx - wh + 10, 0, wh * 2 - 20, L);
    g.clip();
    g.fillStyle = A.windowFar;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.ellipse(wx - wh + 30 + k * 50, L - 40 - (k % 2) * 50, 50, 120, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = A.ledge[0]!;
    g.fillRect(wx - A.mullionPx / 2, 0, A.mullionPx, L);
    g.fillRect(wx - wh + 10, A.barY, wh * 2 - 20, A.mullionPx);
    g.fillStyle = A.ledge[1]!;
    g.fillRect(wx - A.mullionPx / 2, 0, 4, L);
    g.fillRect(wx - wh + 10, A.barY, wh * 2 - 20, 4);
    g.restore();
    const glow = g.createRadialGradient(wx, A.glowY, 20, wx, A.glowY, A.glowR);
    glow.addColorStop(0, `rgba(${A.glowRgb},${A.glowAlpha})`);
    glow.addColorStop(1, `rgba(${A.glowRgb},0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
  }
  // Paper motes in the window light.
  g.fillStyle = `rgba(${A.glowRgb},0.5)`;
  eachSlot(x0, W, 40, 0, F.seed + 5100, (r, x) => {
    const d = Math.abs(x + x0 - A.glowX);
    if (d < A.glowR * 0.8 && r() < 0.8) g.fillRect(x + r() * 40, r() * L, 1.2, 1.2);
  });
  // The bottom shelf's board.
  floorSolids(g, room, x0, W, H, A.board, A.pit);
  clipFloor(g, room, x0);
  g.strokeStyle = A.grain;
  g.lineWidth = 2;
  eachSlot(x0, W, 60, 260, F.seed + 5200, (r, x) => {
    const y = L + 6 + r() * (H - L - 12);
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + 70, y + (r() - 0.5) * 5, x + 160, y + (r() - 0.5) * 5, x + 240, y);
    g.stroke();
  });
  g.fillStyle = A.boardEdge;
  g.fillRect(0, L, W, 2);
  g.fillStyle = A.fuzz;
  eachSlot(x0, W, 70, 30, F.seed + 5300, (r, x) => {
    g.beginPath();
    g.ellipse(x + r() * 50, L + 2 + r() * 6, 5 + r() * 12, 1.5 + r() * 1.5, 0, 0, Math.PI * 2);
    g.fill();
  });
  g.restore();
  eachFixed(room, A.kinds, x0, W, (a, y, w, h, k, kind) => {
    if (kind === 'b' || kind === 'w') {
      // A card slip: the dark seam it juts from, the card's edge with its plies, its shadow.
      const c = kind === 'w' ? A.ledge : A.card;
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.fillRect(a + 6, y + h, w - 6, 8);
      slab(g, a, y, w, h, c, 2);
      g.fillStyle = A.cardPly;
      g.fillRect(a + 3, y + Math.round(h * 0.4), w - 6, 1);
      if (h > 10) g.fillRect(a + 3, y + Math.round(h * 0.7), w - 6, 1);
    } else {
      // A wooden ruler: on its edge (u) or lying flat (s), millimetre ticks on the lit edge.
      slab(g, a, y, w, h, A.ruler, 2);
      g.fillStyle = N.tickInk;
      if (h > w) {
        for (let t = 0, ty = y + 6; ty < y + h - 4; t++, ty += N.tickPx) g.fillRect(a + 2, ty, t % 10 === 0 ? 16 : t % 5 === 0 ? 11 : 6, 1.5);
        g.fillStyle = A.ruler[2]!;
        g.fillRect(a, y + 2, 2, h - 4);
      } else {
        for (let t = 0, tx = a + 6; tx < a + w - 4; t++, tx += N.tickPx) g.fillRect(tx, y + 2, 1.5, t % 10 === 0 ? 10 : t % 5 === 0 ? 7 : 4);
      }
    }
  });
  foreground(g, x0, W, H, A.fg, F.seed + 5400);
}

// R9 Cable Nest (batch 76): the dark behind the desk. Giant cables hang out of focus from above
// in loops; a power strip's LEDs glow far off; blue sparks in the gloom (GDD: static sparks).
// Baked solids: the cables he stands on, rubber with a lit line, their ends drooping away
// into the dark below.
export function bakeCableChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.cable;
  const L = room.floorY;
  const x0 = i * W;
  wallFill(g, W, H, L, A.wallTop, A.wallBottom);
  // Far cables, out of focus: loops hanging from above the view.
  blurOn(g, A.farBlurPx);
  g.lineCap = 'round';
  eachSlot(x0, W, 150, 260, F.seed + 6000, (r, x) => {
    const w = 120 + r() * 220;
    const sag = 120 + r() * (L - 140);
    g.strokeStyle = A.far[Math.floor(r() * A.far.length)]!;
    g.lineWidth = 14 + r() * 18;
    g.beginPath();
    g.moveTo(x, -20);
    g.bezierCurveTo(x, sag, x + w, sag, x + w, -20);
    g.stroke();
  });
  // The power strip far off, low on the wall, with its LEDs.
  eachSlot(x0, W, A.stripEveryPx, 300, F.seed + 6100, (r, x) => {
    const sx = x + r() * 300;
    const sy = L - 120 - r() * 60;
    g.fillStyle = A.strip;
    g.fillRect(sx, sy, 260, 46);
    g.fillStyle = A.led;
    g.beginPath();
    g.arc(sx + 30, sy + 23, 6, 0, Math.PI * 2);
    g.fill();
  });
  blurOff(g);
  g.lineCap = 'butt';
  g.fillStyle = `rgba(4,5,8,${A.dimFar})`;
  g.fillRect(0, 0, W, L);
  // LED glows and blue sparks, additive, after the veil so they stay bright.
  g.globalCompositeOperation = 'lighter';
  eachSlot(x0, W, A.stripEveryPx, 300, F.seed + 6100, (r, x) => {
    const sx = x + r() * 300 + 30;
    const sy = L - 120 - r() * 60 + 23;
    const gl = g.createRadialGradient(sx, sy, 1, sx, sy, 70);
    gl.addColorStop(0, `rgba(${A.ledRgb},0.5)`);
    gl.addColorStop(1, `rgba(${A.ledRgb},0)`);
    g.fillStyle = gl;
    g.fillRect(sx - 70, sy - 70, 140, 140);
  });
  eachSlot(x0, W, 110, 40, F.seed + 6200, (r, x) => {
    if (r() > A.sparkChance) return;
    const sx = x + r() * 100;
    const sy = 40 + r() * (L - 80);
    // Far glints only: small and soft, never the floor sparks' shape (those hurt; these don't).
    const gl = g.createRadialGradient(sx, sy, 0.5, sx, sy, A.glintPx);
    gl.addColorStop(0, `rgba(${A.sparkRgb},${A.glintAlpha})`);
    gl.addColorStop(1, `rgba(${A.sparkRgb},0)`);
    g.fillStyle = gl;
    g.fillRect(sx - A.glintPx, sy - A.glintPx, 2 * A.glintPx, 2 * A.glintPx);
  });
  g.globalCompositeOperation = 'source-over';
  // The floor under the desk: dark, dusty, a cold lit edge.
  floorSolids(g, room, x0, W, H, A.floor, A.pit);
  clipFloor(g, room, x0);
  g.fillStyle = A.fuzz;
  eachSlot(x0, W, 40, 30, F.seed + 6300, (r, x) => {
    g.beginPath();
    g.ellipse(x + r() * 30, L + 3 + r() * (H - L - 6), 6 + r() * 14, 1.5 + r() * 2, 0, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = A.floorEdge;
  g.fillRect(0, L, W, 2);
  g.restore();
  // The cables he stands on. Their ends droop away into the dark first (behind), then the
  // standing length: a rubber tube, top lit, its top exactly at the solid's top.
  eachFixed(room, A.kinds, x0, W, (a, y, w, h, k) => {
    const c = A.cables[k % A.cables.length]!;
    const r = rng(F.seed + room.id * 101 + k * 31);
    // The droops are thinner and veiled, so they never read as walls to stand on.
    g.lineCap = 'round';
    g.globalAlpha = A.droopAlpha;
    g.strokeStyle = c[0]!;
    g.lineWidth = h * 0.7;
    g.beginPath();
    g.moveTo(a + 2, y + h / 2);
    g.bezierCurveTo(a - 30, y + h / 2, a - 50 - r() * 30, y + 80, a - 60 - r() * 40, L + 40);
    g.moveTo(a + w - 2, y + h / 2);
    g.bezierCurveTo(a + w + 30, y + h / 2, a + w + 50 + r() * 30, y + 80, a + w + 70 + r() * 40, L + 40);
    g.stroke();
    g.globalAlpha = 1;
    g.lineCap = 'butt';
    slab(g, a, y, w, h, c, h / 2);
    g.fillStyle = c[2]!;
    g.fillRect(a + 4, y + 2, w - 8, 1);
    // A twist-tie band and two moulding lines along the rubber.
    g.fillStyle = A.tie;
    const tx = a + 20 + r() * (w - 50);
    g.fillRect(tx, y - 0, 6, h);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(a + 6, y + h * 0.62, w - 12, 1);
  });
  foreground(g, x0, W, H, A.fg, F.seed + 6400);
}

// R10 Window Sill (batch 77): the world's bright edge. The window glass behind, the outside out
// of focus (sky, far green), mullions, sunbeams with motes falling onto the painted sill, the
// far corner sinking into shade. Baked solids: the curtain (cloth in folds, a tie-back on its
// top), the window frame and the high sill, painted wood.
// Batch 115: a braided cord filling one solid: strands as diagonal bands, lit edge, shaded edge.
function braid(g: Ctx2D, a: number, y: number, w: number, h: number, c: readonly string[], twist: number): void {
  g.fillStyle = c[0]!;
  g.fillRect(a, y, w, h);
  g.save();
  g.beginPath();
  g.rect(a, y, w, h);
  g.clip();
  g.lineWidth = twist * 0.55;
  for (let ty = y - w; ty < y + h + w; ty += twist) {
    g.strokeStyle = c[1]!;
    g.beginPath();
    g.moveTo(a, ty);
    g.lineTo(a + w, ty + w * 0.7);
    g.stroke();
    g.strokeStyle = c[2]!;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(a + 2, ty - 3);
    g.lineTo(a + w * 0.6, ty + w * 0.42 - 3);
    g.stroke();
    g.lineWidth = twist * 0.55;
  }
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(a + w - 4, y, 4, h);
}

export function bakeSillChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.sill;
  const L = room.floorY;
  const x0 = i * W;
  // Sky through the glass.
  const sky = g.createLinearGradient(0, 0, 0, L);
  sky.addColorStop(0, A.skyTop);
  sky.addColorStop(1, A.skyLow);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  blurOn(g, A.farBlurPx);
  // Far trees and a roof line, out of focus.
  eachSlot(x0, W, 120, 200, F.seed + 7000, (r, x) => {
    g.fillStyle = A.trees[Math.floor(r() * A.trees.length)]!;
    g.beginPath();
    g.ellipse(x + r() * 80, L - 40 - r() * 80, 90 + r() * 80, 70 + r() * 60, 0, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = A.roof;
  g.fillRect(0, L - 60, W, 60);
  blurOff(g);
  // Glass streaks.
  g.strokeStyle = A.streak;
  g.lineWidth = 18;
  eachSlot(x0, W, 260, 200, F.seed + 7100, (r, x) => {
    g.beginPath();
    g.moveTo(x + r() * 100, 0);
    g.lineTo(x + 140 + r() * 100, L);
    g.stroke();
  });
  // Batch 115: water spots on the glass at the dust's scale (rings wider than he is).
  const N = A.near;
  const sr = rng(F.seed + 7050 + i * 13);
  g.lineWidth = 3;
  for (let s2 = 0; s2 < N.spots; s2++) {
    const sx = sr() * W, sy = 30 + sr() * (L - 120), rad = N.spotR + sr() * N.spotSpread;
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.ellipse(sx, sy, rad, rad * (0.8 + sr() * 0.3), 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(200,210,220,0.08)';
    g.fill();
  }
  // Mullions as near giants: broad painted bars, tops and bottoms off screen, brush strokes
  // and one paint drip each (the transom is far above, off screen).
  for (let mx = N.mullionPx / 2 - (x0 % N.mullionPx); mx < W + N.mullionW; mx += N.mullionPx) {
    const a = mx - N.mullionW / 2;
    const mg = g.createLinearGradient(a, 0, a + N.mullionW, 0);
    mg.addColorStop(0, A.frame[0]!);
    mg.addColorStop(0.25, A.mullion);
    mg.addColorStop(0.8, A.frame[1]!);
    mg.addColorStop(1, A.frame[0]!);
    g.fillStyle = mg;
    g.fillRect(a, 0, N.mullionW, L);
    const br = rng(F.seed + 7060 + Math.round(mx + x0));
    g.lineWidth = 2;
    for (let b = 0; b < N.strokes; b++) {
      const bx = a + 6 + br() * (N.mullionW - 12);
      const by = br() * L;
      g.strokeStyle = br() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,112,96,0.3)';
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + (br() - 0.5) * 4, by + 60 + br() * 160);
      g.stroke();
    }
    const dx = a + N.mullionW * (0.3 + br() * 0.4);
    const dy = L * (0.35 + br() * 0.2);
    g.fillStyle = A.frame[2]!;
    g.fillRect(dx - 6, dy, 12, N.dripPx);
    g.beginPath();
    g.ellipse(dx, dy + N.dripPx, 10, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(dx + 4, dy + 6, 3, N.dripPx);
  }
  // Sunbeams falling across the glass onto the sill.
  beams(g, room.sunbeams, x0, W, H, L, A.beamRgb, A.beamAlpha, A.leanPx, A.motes, A.poolPx, F.seed + 7200);
  // The far corner sinks into shade (the Glow-star waits there).
  const sh = g.createLinearGradient(A.shadeFromX - x0, 0, room.w - x0, 0);
  sh.addColorStop(0, 'rgba(20,16,14,0)');
  sh.addColorStop(0.25, `rgba(20,16,14,${A.shade})`);
  sh.addColorStop(1, `rgba(12,10,9,${A.shadeEnd})`);
  g.fillStyle = sh;
  g.fillRect(0, 0, W, H);
  // The painted sill: chips and hairline cracks.
  floorSolids(g, room, x0, W, H, A.paint, A.pit);
  clipFloor(g, room, x0);
  g.strokeStyle = A.crack;
  g.lineWidth = 1;
  eachSlot(x0, W, 60, 60, F.seed + 7300, (r, x) => {
    let px = x + r() * 50;
    let py = L + 5 + r() * (H - L - 10);
    g.beginPath();
    g.moveTo(px, py);
    for (let s = 0; s < 4; s++) {
      px += 6 + r() * 14;
      py += (r() - 0.5) * 6;
      g.lineTo(px, py);
    }
    g.stroke();
  });
  g.fillStyle = A.chip;
  eachSlot(x0, W, 90, 20, F.seed + 7400, (r, x) => g.fillRect(x + r() * 80, L + 4 + r() * (H - L - 8), 3 + r() * 5, 2 + r() * 2));
  g.fillStyle = A.paintEdge;
  g.fillRect(0, L, W, 2);
  g.restore();
  // Re-shade the floor's far corner (the clip painted over it).
  g.fillStyle = sh;
  g.fillRect(0, L + 2, W, H - L - 2);
  eachFixed(room, A.kinds, x0, W, (a, y, w, h, k, kind) => {
    if (kind === 'c') {
      // Batch 115: the curtain as a near giant. Its drop hangs further back (veiled, he can
      // pass there), folds wider than the screen's quarter, the weave as threads at his scale.
      // The part he clings to in front is a thick braided tassel cord.
      const da = a + w / 2 - N.dropW / 2;
      const cg = g.createLinearGradient(da, 0, da + N.dropW, 0);
      for (let f = 0, nf = Math.round(N.dropW / N.foldPx) * 2; f <= nf; f++) cg.addColorStop(f / nf, f % 2 === 0 ? A.curtain[0]! : A.curtain[1]!);
      // The drop runs from above the screen to the sill, its hem off to the floor's shade.
      g.globalAlpha = 0.55;
      g.fillStyle = cg;
      g.fillRect(da, 0, N.dropW, L);
      g.globalAlpha = 1;
      const fade = g.createLinearGradient(0, L * 0.55, 0, L);
      fade.addColorStop(0, 'rgba(239,226,200,0)');
      fade.addColorStop(1, 'rgba(239,226,200,0.55)');
      g.fillStyle = fade;
      g.fillRect(da, L * 0.55, N.dropW, L * 0.45);
      g.strokeStyle = 'rgba(30,36,24,0.12)';
      g.lineWidth = 1;
      g.beginPath();
      for (let wy = 0; wy < L; wy += N.weavePx) {
        g.moveTo(da, wy);
        g.lineTo(da + N.dropW, wy + 2);
      }
      g.stroke();
      braid(g, a, y, w, h, A.curtain, N.twistPx);
    } else {
      // Batch 115: the hanging piece is the blind's braided cord; the sill a painted rail.
      if (h > w) {
        braid(g, a, y, w, h, N.blindCord, N.twistPx);
      } else {
        slab(g, a, y, w, h, A.frame, 2);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(a + 2, y + h, w - 4, 4);
      }
    }
  });
  foreground(g, x0, W, H, A.fg, F.seed + 7500);
}

// The hub (batch 106): home ground, by the radiator. Warm wallpaper and a skirting board, the
// cast-iron radiator in its own glow, worn floorboards with lint, the tabletop on its leg, the
// wall stub by the Den's climb, and Mu's dock bay on the upper floor with its fixed cord. The
// plugs and power cords that drop when cut are drawn each frame (hubArt.ts drawHubLive).
export function bakeHubChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.hub;
  const C = CONFIG.coldOpen;
  const L = room.floorY;
  const x0 = i * W;
  wallFill(g, W, H, L, A.wallTop, A.wallBottom);
  g.fillStyle = A.stripe;
  for (let sx = A.stripePx - (x0 % A.stripePx); sx < W; sx += A.stripePx) g.fillRect(sx, 0, 2, L);
  // The radiator's glow on the wall and floor.
  const rx = 70 + 145 - x0;
  const glow = g.createRadialGradient(rx, L - 220, 20, rx, L - 220, A.glowR);
  glow.addColorStop(0, `rgba(${A.glowRgb},${A.glowAlpha})`);
  glow.addColorStop(1, `rgba(${A.glowRgb},0)`);
  g.fillStyle = glow;
  g.fillRect(0, 0, W, L - A.skirtPx);
  // The wall darkens toward the floor so the dustball reads against it (contrast gate).
  const low = g.createLinearGradient(0, L - 140, 0, L);
  low.addColorStop(0, 'rgba(10,6,4,0)');
  low.addColorStop(1, `rgba(10,6,4,${A.lowShade})`);
  g.fillStyle = low;
  g.fillRect(0, L - 140, W, 140);
  // Skirting board along the floor (the gap at the Den's climb is the wall stub's).
  slab(g, 0, L - A.skirtPx, W, A.skirtPx, A.skirt, 0);
  // Floorboards.
  const r = rng(F.seed + 10600 + i * 13);
  floorSolids(g, room, x0, W, H, A.board[1]!, '#0c0907');
  clipFloor(g, room, x0);
  for (let px = -(x0 % A.plankPx); px < W; px += A.plankPx) {
    const bg = g.createLinearGradient(0, L, 0, H);
    bg.addColorStop(0, A.board[2]!);
    bg.addColorStop(0.15, A.board[1]!);
    bg.addColorStop(1, A.board[0]!);
    g.fillStyle = bg;
    g.fillRect(px, L, A.plankPx, H - L);
    g.fillStyle = A.seam;
    g.fillRect(px, L, 2, H - L);
    g.strokeStyle = 'rgba(20,12,8,0.35)';
    g.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      const gy = L + 10 + r() * (H - L - 16);
      g.beginPath();
      g.moveTo(px + 4, gy);
      g.bezierCurveTo(px + 50, gy - 2 + r() * 4, px + 100, gy + r() * 4 - 2, px + A.plankPx - 4, gy);
      g.stroke();
    }
  }
  const pool = g.createRadialGradient(rx, L + 10, 10, rx, L + 10, A.glowR * 0.8);
  pool.addColorStop(0, `rgba(${A.glowRgb},${A.glowAlpha * 0.9})`);
  pool.addColorStop(1, `rgba(${A.glowRgb},0)`);
  g.fillStyle = pool;
  g.fillRect(0, L, W, H - L);
  g.lineCap = 'round';
  eachSlot(x0, W, Math.max(8, (W / A.lint) | 0), 20, F.seed + 10610, (q, x) => {
    const lx = x + q() * 20;
    const ly = L + 4 + q() * (H - L - 8);
    for (let k = 0; k < 6; k++) {
      g.strokeStyle = k % 2 === 0 ? 'rgba(200,184,160,0.35)' : 'rgba(120,104,88,0.4)';
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(lx, ly);
      g.lineTo(lx + (q() - 0.5) * 8, ly + (q() - 0.5) * 4);
      g.stroke();
    }
  });
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, L, W, 3);
  // The radiator (the room's second solid) as the approved near giant (Macro Felt ROOM_NEAR,
  // batch 113): a few wide cast-iron columns whose tops run off the screen, the lower header pipe
  // as the ledge the dustball stands on (the solid's top), giant feet down to the floor, the
  // valve wheel beside it. Only the solid's rect is solid; columns above it are wall behind.
  const s = room.solids;
  const ra = s[4]! - x0;
  const ry = s[5]!;
  const rw = s[6]!;
  const rh = s[7]!;
  const N = A.near;
  if (ra < W + 200 && ra + rw > -200) {
    const I = A.iron;
    const col = (x: number, w: number, top: number, bot: number): void => {
      const cg = g.createLinearGradient(x, 0, x + w, 0);
      cg.addColorStop(0, I[1]!);
      cg.addColorStop(0.25, I[2]!);
      cg.addColorStop(0.6, I[1]!);
      cg.addColorStop(1, I[0]!);
      g.fillStyle = cg;
      g.beginPath();
      g.roundRect(x, top, w, bot - top, w * 0.4);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(x + w * 0.16, top + w * 0.4, w * 0.07, bot - top - w * 0.8);
      // Paint drips, swollen at the bottom.
      for (let d = 0; d < 3; d++) {
        g.fillStyle = 'rgba(240,228,205,0.55)';
        g.beginPath();
        g.ellipse(x + w * (0.25 + r() * 0.5), top + 40 + r() * (bot - top - 80), N.drip, N.drip * (2.2 + r() * 2.5), 0, 0, Math.PI * 2);
        g.fill();
      }
    };
    // The dark back between the columns (still wall: nothing to walk into).
    g.fillStyle = 'rgba(12,8,6,0.55)';
    g.fillRect(ra, -10, rw, ry + 10);
    const n = N.count;
    const cw = (rw - (n - 1) * N.gap) / n;
    for (let k = 0; k < n; k++) col(ra + k * (cw + N.gap), cw, N.topY, ry + rh);
    const pipe = (y: number, h: number): void => {
      const pg = g.createLinearGradient(0, y, 0, y + h);
      pg.addColorStop(0, I[2]!);
      pg.addColorStop(0.4, I[1]!);
      pg.addColorStop(1, I[0]!);
      g.fillStyle = pg;
      g.beginPath();
      g.roundRect(ra - 12, y, rw + 24, h, h / 2);
      g.fill();
    };
    pipe(N.upperPipeY, N.pipeH);
    // The ledge: the lower header pipe's top is the solid's top.
    pipe(ry, N.pipeH);
    g.fillStyle = I[2]!;
    g.fillRect(ra - 4, ry + 1, rw + 8, 2);
    // Giant feet under the body, down to the floor (behind the lane: he walks past them).
    for (const fx of [ra + 18, ra + rw - 18 - N.footW]) {
      const lg = g.createLinearGradient(fx, 0, fx + N.footW, 0);
      lg.addColorStop(0, I[2]!);
      lg.addColorStop(1, I[0]!);
      g.fillStyle = lg;
      g.fillRect(fx, ry + rh, N.footW, L - (ry + rh));
      g.fillRect(fx - 10, L - 10, N.footW + 20, 10);
    }
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(ra, ry + rh, rw, 6);
    // The valve wheel beside the body, with its pipe into it.
    const vx = ra + rw + N.valveR + 24;
    const vy = ry + rh * 0.55;
    g.fillStyle = I[1]!;
    g.fillRect(ra + rw, vy - 9, vx - ra - rw, 18);
    g.strokeStyle = A.valve;
    g.lineWidth = 12;
    g.beginPath();
    g.arc(vx, vy, N.valveR, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 8;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4;
      g.beginPath();
      g.moveTo(vx - Math.cos(a) * N.valveR, vy - Math.sin(a) * N.valveR);
      g.lineTo(vx + Math.cos(a) * N.valveR, vy + Math.sin(a) * N.valveR);
      g.stroke();
    }
    g.fillStyle = '#5a2418';
    g.beginPath();
    g.arc(vx, vy, 10, 0, Math.PI * 2);
    g.fill();
  }
  // Mu's dock bay (the art's door at roomW - 220): a dark bay in a steel frame, standby light.
  const dx = room.w - 220 - x0;
  const dy = L - 360;
  if (dx < W + 20 && dx + 150 > -20) {
    const D = A.dock;
    // An arched bay cut into the wall: steel trim, a dark tunnel, charging contacts on the sill.
    const arch = (inset: number): void => {
      const x1 = dx + inset;
      const x2 = dx + 150 - inset;
      const top = dy + inset;
      const rr = 40 - inset;
      g.beginPath();
      g.moveTo(x1, dy + 110);
      g.lineTo(x1, top + rr);
      g.quadraticCurveTo(x1, top, x1 + rr, top);
      g.lineTo(x2 - rr, top);
      g.quadraticCurveTo(x2, top, x2, top + rr);
      g.lineTo(x2, dy + 110);
      g.closePath();
    };
    const trim = g.createLinearGradient(dx, dy, dx + 150, dy + 110);
    trim.addColorStop(0, D[2]!);
    trim.addColorStop(0.5, D[1]!);
    trim.addColorStop(1, D[0]!);
    g.fillStyle = trim;
    arch(-6);
    g.fill();
    const bay = g.createLinearGradient(0, dy, 0, dy + 110);
    bay.addColorStop(0, '#040405');
    bay.addColorStop(1, C.colDoor);
    g.fillStyle = bay;
    arch(0);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(dx + 20, dy + 96, 110, 6);
    for (const cx of [dx + 52, dx + 88]) {
      const bc = g.createLinearGradient(0, dy + 102, 0, dy + 110);
      bc.addColorStop(0, '#f3dc92');
      bc.addColorStop(1, '#7a5a22');
      g.fillStyle = bc;
      g.fillRect(cx, dy + 102, 10, 8);
    }
    g.fillStyle = D[0]!;
    g.fillRect(dx - 6, dy + 108, 162, 4);
    const led = g.createRadialGradient(dx + 75, dy - 14, 0, dx + 75, dy - 14, 6);
    led.addColorStop(0, `rgba(${A.dockLedRgb},0.95)`);
    led.addColorStop(1, `rgba(${A.dockLedRgb},0)`);
    g.fillStyle = led;
    g.fillRect(dx + 68, dy - 21, 14, 14);
    // The fixed cord along the wall to the left of the bay (its plug is drawn live).
    g.fillStyle = A.plugHead[0]!;
    g.fillRect(dx - 160, dy + 29, 160, 4);
    g.fillStyle = A.plugHead[1]!;
    g.fillRect(dx - 160, dy + 29, 160, 1.5);
    // The right cord toward R1 (cable B), from the bay's edge.
    g.fillStyle = A.plugHead[0]!;
    g.fillRect(dx + 150, dy + 69, 60, 4);
    g.fillStyle = A.plugHead[1]!;
    g.fillRect(dx + 150, dy + 69, 60, 1.5);
  }
  // The tabletop, its leg, the wall stub by the Den's climb.
  eachFixed(room, A.kinds, x0, W, (a, y, w, h, _k, kind) => {
    if (kind === 't') {
      slab(g, a, y, w, h, A.table, 3);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(a + 2, y + h, w - 4, 5);
    } else if (kind === 'l') {
      const lg = g.createLinearGradient(a, 0, a + w, 0);
      lg.addColorStop(0, A.table[1]!);
      lg.addColorStop(0.35, A.table[2]!);
      lg.addColorStop(1, A.table[0]!);
      g.fillStyle = lg;
      g.fillRect(a, y, w, h);
      g.fillStyle = A.table[0]!;
      g.fillRect(a - 2, y + h - 10, w + 4, 10);
    } else if (kind === 'w') {
      slab(g, a, y, w, h, A.skirt, 2);
    }
  });
}

// R11 Toy Box (batch 78; batch 114 near giants): inside the lid, a kingdom perfectly kept, at
// dust scale. The keyhole, wide as two dustballs, pours a beam in from above. Giant toys tower
// out of focus with their tops off screen: the curve of a beach ball, a toy tyre's tread, a
// doll's face so close that one unblinking eye fills the dark. Baked solids: broken crayon
// stubs lying on their sides (wax, a paper wrapper), a crayon stub standing on its end against
// the back wall, and a yo-yo string hanging from above.
export function bakeToyChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.toy;
  const N = A.near;
  const L = room.floorY;
  const x0 = i * W;
  wallFill(g, W, H, L, A.wallTop, A.wallBottom);
  g.fillStyle = A.ply;
  for (let bx = A.plyPx - (x0 % A.plyPx); bx < W; bx += A.plyPx) g.fillRect(bx, 0, 4, L);
  blurOn(g, N.blurPx);
  eachSlot(x0, W, N.toyStep, N.toyStep, F.seed + 8000, (r, x, n) => {
    const kind = ((n % 3) + 3) % 3;
    const fx = x + N.toyStep * (0.3 + r() * 0.3);
    if (kind === 0) {
      // A beach ball's lower curve: its centre far above, its gores as curved bands (each
      // band a meridian seen from the side), shaded round.
      const R = N.ballR;
      const cy = L - R + 30;
      g.save();
      g.beginPath();
      g.arc(fx, cy, R, 0, Math.PI * 2);
      g.clip();
      for (let s = 0; s < 6; s++) {
        g.fillStyle = s % 3 === 2 ? A.ballWhite : A.ball[s % 3]!;
        g.beginPath();
        g.ellipse(fx, cy, R * (1 - s / 6), R, 0, 0, Math.PI * 2);
        g.fill();
      }
      const sh = g.createRadialGradient(fx - R * 0.3, cy - R * 0.5, R * 0.2, fx, cy, R);
      sh.addColorStop(0, 'rgba(0,0,0,0)');
      sh.addColorStop(1, 'rgba(0,0,0,0.75)');
      g.fillStyle = sh;
      g.fillRect(fx - R, cy - R, R * 2, R * 2);
      g.restore();
    } else if (kind === 1) {
      // A toy tyre standing: a band of rubber with tread lugs, going up off screen.
      const tw = N.tyreW;
      g.fillStyle = A.wheel;
      g.fillRect(fx, 0, tw, L + 2);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      for (let y = (n * 37) % N.lugPx; y < L; y += N.lugPx) {
        g.fillRect(fx, y, tw * 0.42, N.lugPx * 0.45);
        g.fillRect(fx + tw * 0.58, y + N.lugPx * 0.5, tw * 0.42, N.lugPx * 0.45);
      }
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(fx + tw * 0.45, 0, tw * 0.1, L);
    } else {
      // A doll's face so close that one eye fills the dark: skin, a painted iris, lashes.
      const ey = N.eyeY;
      g.fillStyle = A.face;
      g.beginPath();
      g.ellipse(fx, ey + N.eyeR, N.eyeR * 5, N.eyeR * 4, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = A.eyeWhite;
      g.beginPath();
      g.ellipse(fx, ey, N.eyeR * 1.5, N.eyeR, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = A.eye;
      g.beginPath();
      g.arc(fx + N.eyeR * 0.2, ey, N.eyeR * 0.8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#05070a';
      g.beginPath();
      g.arc(fx + N.eyeR * 0.2, ey, N.eyeR * 0.36, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = A.eyeGlint;
      g.beginPath();
      g.arc(fx - N.eyeR * 0.15, ey - N.eyeR * 0.3, N.eyeR * 0.14, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#120c0a';
      g.lineWidth = N.lashW;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const an = Math.PI * (1.12 + k * 0.13);
        const sx = fx + Math.cos(an) * N.eyeR * 1.5;
        const sy = ey + Math.sin(an) * N.eyeR;
        g.moveTo(sx, sy);
        g.quadraticCurveTo(sx + Math.cos(an) * N.lashLen * 0.6, sy + Math.sin(an) * N.lashLen * 0.8, sx + Math.cos(an) * N.lashLen, sy + Math.sin(an) * N.lashLen - 20);
      }
      g.stroke();
    }
  });
  blurOff(g);
  g.fillStyle = `rgba(6,4,3,${N.veil})`;
  g.fillRect(0, 0, W, L);
  // The keyhole in the lid (wide as two dustballs) and its beam, falling right.
  const kx = A.keyholeX - x0;
  if (kx > -A.beamLenPx && kx < W + N.keyholeR * 2) {
    const kr = N.keyholeR;
    g.globalCompositeOperation = 'lighter';
    const bg = g.createLinearGradient(kx, 0, kx + A.beamLenPx * 0.6, L);
    bg.addColorStop(0, `rgba(${A.beamRgb},${A.beamAlpha})`);
    bg.addColorStop(1, `rgba(${A.beamRgb},0)`);
    g.fillStyle = bg;
    g.beginPath();
    g.moveTo(kx - kr * 0.5, 0);
    g.lineTo(kx + kr * 0.5, 0);
    g.lineTo(kx + A.beamLenPx * 0.6 + 140, L);
    g.lineTo(kx + A.beamLenPx * 0.6 - 60, L);
    g.closePath();
    g.fill();
    g.fillStyle = `rgba(${A.beamRgb},0.9)`;
    g.beginPath();
    g.arc(kx, -kr * 0.3, kr, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(kx - kr * 0.45, 0);
    g.lineTo(kx + kr * 0.45, 0);
    g.lineTo(kx + kr * 0.7, kr * 1.4);
    g.lineTo(kx - kr * 0.7, kr * 1.4);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  // The box's floor: plywood with drips of paint, each near the dustball's size.
  floorSolids(g, room, x0, W, H, A.floor, A.pit);
  clipFloor(g, room, x0);
  g.strokeStyle = A.floorGrain;
  g.lineWidth = 2;
  eachSlot(x0, W, 70, 260, F.seed + 8200, (r, x) => {
    const y = L + 6 + r() * (H - L - 12);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 180 + r() * 80, y + (r() - 0.5) * 4);
    g.stroke();
  });
  eachSlot(x0, W, 160, 40, F.seed + 8100, (r, x) => {
    g.fillStyle = A.flecks[Math.floor(r() * A.flecks.length)]!;
    g.beginPath();
    g.ellipse(x + r() * 120, L + 10 + r() * (H - L - 24), N.dripPx * (0.5 + r()), N.dripPx * 0.25, 0, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = A.floorEdge;
  g.fillRect(0, L, W, 2);
  g.restore();
  // A crayon stub: wax shaded as a cylinder, a paper wrapper with a printed band, broken ends.
  const crayon = (a: number, y: number, w: number, h: number, n: number, standing: boolean): void => {
    const c = A.blocks[n % A.blocks.length]!;
    const gg = standing ? g.createLinearGradient(a, 0, a + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    gg.addColorStop(0, c[1]!);
    gg.addColorStop(0.3, c[2]!);
    gg.addColorStop(0.55, c[1]!);
    gg.addColorStop(1, c[0]!);
    g.fillStyle = gg;
    g.fillRect(a, y, w, h);
    // The paper wrapper over the middle, its printed band and a giant letter's edge.
    g.fillStyle = A.wrapper;
    if (standing) g.fillRect(a, y + h * 0.3, w, h * 0.5);
    else g.fillRect(a + w * 0.28, y, w * 0.44, h);
    g.fillStyle = c[1]!;
    if (standing) g.fillRect(a, y + h * 0.4, w, N.bandPx);
    else g.fillRect(a + w * 0.28, y + h * 0.3, w * 0.44, N.bandPx);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    if (standing) g.fillRect(a, y + h * 0.3, w * 0.12, h * 0.5);
    else g.fillRect(a + w * 0.28, y + h - h * 0.2, w * 0.44, h * 0.2);
    // The wrapper's printed zigzag and its peeled, torn edge.
    g.strokeStyle = c[0]!;
    g.lineWidth = 2;
    g.beginPath();
    if (standing) {
      for (let zx = a; zx < a + w; zx += N.zigPx) {
        g.moveTo(zx, y + h * 0.62);
        g.lineTo(zx + N.zigPx / 2, y + h * 0.62 + N.zigPx * 0.6);
        g.lineTo(zx + N.zigPx, y + h * 0.62);
      }
    } else {
      for (let zy = y; zy < y + h; zy += N.zigPx) {
        g.moveTo(a + w * 0.6, zy);
        g.lineTo(a + w * 0.6 + N.zigPx * 0.6, zy + N.zigPx / 2);
        g.lineTo(a + w * 0.6, zy + N.zigPx);
      }
    }
    g.stroke();
    g.fillStyle = A.wrapper;
    g.beginPath();
    if (standing) {
      g.moveTo(a + w * 0.55, y + h * 0.3);
      g.lineTo(a + w + 6, y + h * 0.18);
      g.lineTo(a + w, y + h * 0.32);
    } else {
      g.moveTo(a + w * 0.28, y + h * 0.4);
      g.lineTo(a + w * 0.12, y + h * 0.15);
      g.lineTo(a + w * 0.28, y + h * 0.1);
    }
    g.closePath();
    g.fill();
    // Scrapes in the wax where it was used.
    g.fillStyle = 'rgba(255,255,255,0.12)';
    for (let k2 = 0; k2 < 6; k2++) {
      if (standing) g.fillRect(a + 8 + k2 * (w / 6), y + 8, 3, h * 0.2);
      else g.fillRect(a + w * 0.76 + (k2 % 3) * 8, y + 6 + k2 * (h / 7), 6, 2);
    }
    // Broken ends: jagged wax, paler.
    g.fillStyle = c[2]!;
    if (standing) {
      g.fillRect(a, y, w, 3);
    } else {
      for (let e = 0; e < 2; e++) {
        const ex = e === 0 ? a : a + w - 5;
        for (let yy = y + 2; yy < y + h - 2; yy += 9) g.fillRect(ex + ((yy / 9) % 2) * 2, yy, 3, 6);
      }
      g.fillRect(a + 2, y, w - 4, 2);
    }
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(a + 4, y + h, w - 4, 4);
  };
  eachFixed(room, A.kinds, x0, W, (a, y, w, h, k, kind) => {
    if (kind === 'b') crayon(a, y, w, h, k, false);
    else if (kind === 't') crayon(a, y, w, h, k, true);
    else {
      // A yo-yo string hanging from above: twisted cord, frayed at its end.
      g.fillStyle = A.string[1]!;
      g.fillRect(a, y, w, h);
      g.strokeStyle = A.string[0]!;
      g.lineWidth = 2;
      g.beginPath();
      for (let ty = y + 4; ty < y + h; ty += 9) {
        g.moveTo(a, ty);
        g.lineTo(a + w, ty - 7);
      }
      g.stroke();
      g.fillStyle = A.string[2]!;
      g.fillRect(a + 3, y, 3, h);
      g.strokeStyle = A.string[1]!;
      g.lineWidth = 2;
      g.beginPath();
      for (let f = 0; f < 5; f++) {
        g.moveTo(a + 3 + f * 3.5, y + h - 2);
        g.lineTo(a + f * 5 - 2, y + h + 8 + (f % 2) * 6);
      }
      g.stroke();
    }
  });
  foreground(g, x0, W, H, A.fg, F.seed + 8300);
}

// R12 Wastebasket (batch 79): inside the bin. Its wire-mesh wall with light through the holes,
// the rim's bright arc far above, things thrown away out of focus (paper balls, a peel, an
// apple core, a broken pencil). Crumpled paper underfoot. Baked solids: crumpled paper balls
// (faceted, a ruled line here and there), a twisted paper column and a cardboard ledge, the
// heavy folded letter hanging from the rim (ruled lines, a margin, creases).
export function bakeBinChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.bin;
  const L = room.floorY;
  const x0 = i * W;
  wallFill(g, W, H, L, A.wallTop, A.wallBottom);
  // The rim's light far above.
  const rim = g.createLinearGradient(0, 0, 0, A.rimPx);
  rim.addColorStop(0, `rgba(${A.rimRgb},${A.rimAlpha})`);
  rim.addColorStop(1, `rgba(${A.rimRgb},0)`);
  g.fillStyle = rim;
  g.fillRect(0, 0, W, A.rimPx);
  // The mesh: a diagonal lattice with light through its holes, fading down.
  g.strokeStyle = A.mesh;
  g.lineWidth = 3;
  g.beginPath();
  const m = A.meshPx;
  for (let d = -L - (x0 % m); d < W + L; d += m) {
    g.moveTo(d, 0);
    g.lineTo(d + L, L);
    g.moveTo(d + L, 0);
    g.lineTo(d, L);
  }
  g.stroke();
  g.fillStyle = `rgba(${A.rimRgb},0.16)`;
  for (let hy = m / 2; hy < L * 0.7; hy += m / 2) {
    const off = ((hy / (m / 2)) % 2) * (m / 2);
    for (let hx = off - (x0 % m); hx < W; hx += m) g.fillRect(hx - 2, hy - 2, 4, 4);
  }
  blurOn(g, A.farBlurPx);
  // Batch 115: the thrown-away things as near giants, their tops off screen.
  const N = A.near;
  eachSlot(x0, W, N.step, 400, F.seed + 9000, (r, x, n) => {
    const kind = n % 3;
    const fx = x + r() * 120;
    if (kind === 0) {
      // A banana peel: one giant limp petal rising off screen, freckles and fibre strings.
      g.fillStyle = A.peel;
      g.beginPath();
      g.moveTo(fx - 260, L);
      g.quadraticCurveTo(fx - 300, L * 0.3, fx - 120, -40);
      g.lineTo(fx + 200, -40);
      g.quadraticCurveTo(fx + 260, L * 0.4, fx + 220, L);
      g.closePath();
      g.fill();
      g.fillStyle = A.peelStem;
      for (let f = 0; f < N.freckles; f++) {
        g.beginPath();
        g.ellipse(fx - 180 + r() * 360, 30 + r() * (L - 80), N.freckleR + r() * 8, N.freckleR * 0.7 + r() * 5, r(), 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(200,190,140,0.5)';
      g.lineWidth = 4;
      for (let f = 0; f < N.fibres; f++) {
        const sx = fx - 150 + r() * 300;
        g.beginPath();
        g.moveTo(sx, 0);
        g.quadraticCurveTo(sx + (r() - 0.5) * 80, L * 0.5, sx + (r() - 0.5) * 60, L);
        g.stroke();
      }
    } else if (kind === 1) {
      // A pencil shaft crossing the screen, both ends off it: hexagon facets, grain, a gilt band.
      g.save();
      g.translate(fx, L * 0.55);
      g.rotate(N.pencilTilt);
      const pw = N.pencilW;
      const tones = [A.pencil, '#a8843a', '#6a4e1c'];
      for (let f = 0; f < 3; f++) {
        g.fillStyle = tones[f]!;
        g.fillRect(-1400, -pw / 2 + (f * pw) / 3, 2800, pw / 3 + 1);
      }
      g.strokeStyle = 'rgba(40,28,10,0.35)';
      g.lineWidth = 2;
      for (let k = 0; k < 12; k++) {
        const gy = -pw / 2 + r() * pw;
        g.beginPath();
        g.moveTo(-1400, gy);
        g.lineTo(1400, gy + (r() - 0.5) * 10);
        g.stroke();
      }
      g.fillStyle = 'rgba(210,180,90,0.7)';
      g.fillRect(-60 + r() * 200, -pw / 2, 26, pw);
      g.restore();
    } else {
      // A crumpled sheet as a wall of giant facets (irregular, overlapping), ruled lines at
      // his scale crossing them.
      const fp = N.facetPx;
      g.fillStyle = A.ball[1]!;
      g.beginPath();
      for (let e = 0; e <= 8; e++) g.lineTo(fx - 420 + Math.sin(e * 1.7) * 60, (e / 8) * L);
      for (let e = 8; e >= 0; e--) g.lineTo(fx + 420 + Math.cos(e * 2.3) * 60, (e / 8) * L);
      g.closePath();
      g.fill();
      g.save();
      g.clip();
      for (let f = 0; f < 70; f++) {
        const px = fx - 460 + r() * 920, py = r() * L;
        g.fillStyle = f % 4 === 0 ? A.ballShade : A.ball[Math.floor(r() * 3)]!;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + (r() - 0.3) * fp * 1.6, py + (r() - 0.5) * fp);
        g.lineTo(px + (r() - 0.7) * fp * 1.2, py + (0.3 + r()) * fp);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = A.rule;
      g.lineWidth = 3;
      g.beginPath();
      for (let ry = 10; ry < L; ry += N.rulePx) {
        g.moveTo(fx - 480, ry);
        g.lineTo(fx + 480, ry + 30);
      }
      g.stroke();
      g.restore();
    }
  });
  blurOff(g);
  g.fillStyle = `rgba(6,7,9,${A.dimFar})`;
  g.fillRect(0, 0, W, L);
  // The paper bed underfoot: pale sheets in shade with creases.
  floorSolids(g, room, x0, W, H, A.paper, A.pit);
  clipFloor(g, room, x0);
  g.strokeStyle = A.crease;
  g.lineWidth = 1;
  eachSlot(x0, W, 28, 40, F.seed + 9100, (r, x) => {
    const px = x + r() * 28;
    const py = L + 3 + r() * (H - L - 6);
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + 8 + r() * 20, py + (r() - 0.5) * 12);
    g.lineTo(px + 14 + r() * 26, py + (r() - 0.5) * 12);
    g.stroke();
  });
  g.fillStyle = A.paperEdge;
  g.fillRect(0, L, W, 2);
  g.restore();
  eachFixed(room, A.kinds, x0, W, (a, y, w, h, k, kind) => {
    const r = rng(F.seed + room.id * 101 + k * 31);
    if (kind === 'p') {
      // Batch 115: a ridge of a giant crumpled sheet lying on the bed (no whole ball): long
      // facets inside the solid, torn ends, ruled lines at his scale, flat top at the solid's top.
      // The bed's own paper bulging up: the floor's tone, skirts that run into the bed.
      const ridge = A.ball;
      g.fillStyle = A.paper;
      g.beginPath();
      g.moveTo(a - N.creasePx, y + h);
      g.lineTo(a, y + 6);
      g.lineTo(a + w * 0.4, y);
      g.lineTo(a + w, y + 4);
      g.lineTo(a + w + N.creasePx, y + h);
      g.closePath();
      g.fill();
      const ct = Math.max(3, Math.round(w / N.creasePx));
      for (let c = 0; c < ct; c++) {
        const cx = a + (c / ct) * w, cw = w / ct;
        g.fillStyle = c % 2 === 0 ? ridge[2]! : r() < 0.5 ? ridge[0]! : A.ballShade;
        g.globalAlpha = 0.6;
        g.beginPath();
        g.moveTo(cx, y + 2 + r() * 4);
        g.lineTo(cx + cw, y + 2 + r() * 4);
        g.lineTo(cx + cw * (r() * 1.4 - 0.2), y + h);
        g.closePath();
        g.fill();
        g.globalAlpha = 1;
      }
      g.strokeStyle = A.rule;
      g.lineWidth = 2;
      g.beginPath();
      for (let ry = y + 12; ry < y + h; ry += N.rulePx * 0.5) {
        g.moveTo(a - 10, ry + 4);
        g.quadraticCurveTo(a + w / 2, ry - 6, a + w + 10, ry + 4);
      }
      g.stroke();
      g.fillStyle = A.paperEdge;
      g.fillRect(a, y, w, 2);
    } else if (kind === 'c') {
      // A twisted paper column: pale, diagonal creases.
      slab(g, a, y, w, h, A.ball, 3);
      g.strokeStyle = A.ballShade;
      g.lineWidth = 2;
      g.beginPath();
      for (let cy = y + 10; cy < y + h - 6; cy += 16) {
        g.moveTo(a + 2, cy);
        g.lineTo(a + w - 2, cy + 9);
      }
      g.stroke();
    } else if (kind === 'l') {
      // A cardboard ledge: brown, corrugated edge toward us.
      slab(g, a, y, w, h, A.card, 1);
      g.fillStyle = A.card[0]!;
      for (let cx = a + 3; cx < a + w - 3; cx += 5) g.fillRect(cx, y + 4, 2, h - 6);
    } else {
      // The heavy folded letter hanging from the rim: ruled lines, a margin, fold creases, a
      // shadowed lower edge exactly at the solid's bottom (the crack under it stays clear).
      const pg = g.createLinearGradient(a, 0, a + w, 0);
      pg.addColorStop(0, A.letter[0]!);
      pg.addColorStop(0.5, A.letter[1]!);
      pg.addColorStop(1, A.letter[0]!);
      g.fillStyle = pg;
      g.fillRect(a, y, w, h);
      g.fillStyle = A.rule;
      for (let ly = y + 24; ly < y + h - 6; ly += A.rulePx) g.fillRect(a + 4, ly, w - 8, 1);
      g.fillStyle = A.margin;
      g.fillRect(a + 36, y, 2, h);
      // Handwriting as squiggles (no words), on some lines.
      g.strokeStyle = A.ink;
      g.lineWidth = 1.2;
      g.beginPath();
      for (let ly = y + 24 + A.rulePx * 3; ly < y + h - A.rulePx * 2; ly += A.rulePx) {
        if (r() < 0.35) continue;
        let px = a + 44;
        g.moveTo(px, ly - 4);
        const end = a + w - 10 - r() * 80;
        while (px < end) {
          px += 4;
          g.lineTo(px, ly - 4 - Math.abs(Math.sin(px * 0.9)) * 5);
        }
      }
      g.stroke();
      // Folds: a dark crease and a lit ridge across the sheet.
      for (let f = 1; f <= 2; f++) {
        const fy = y + (h * f) / 3;
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(a, fy, w, 4);
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(a, fy + 4, w, 2);
      }
      const sg = g.createLinearGradient(0, y + h - 40, 0, y + h);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(1, 'rgba(0,0,0,0.5)');
      g.fillStyle = sg;
      g.fillRect(a, y + h - 40, w, 40);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(a + w, y, 6, h);
    }
  });
  foreground(g, x0, W, H, A.fg, F.seed + 9200);
}

// Batches 80-84: the remaining creatures in felt. Each is baked once under the loading card into
// one atlas; a cell holds one look of one creature in its nominal box (feet at the box bottom,
// facing right) plus padding for legs, antennae and tails. Play draws a cell stretched into the
// creature's current box, so every pose tell (squash, rear, lean) is the same as before.
type Look5 = readonly string[]; // [core, deep, mid, light, rim]
// Fuzzy felt rim around an ellipse, lit from F.lightAngle (as the approved mite).
function fuzzRim(g: Ctx2D, cx: number, cy: number, rx: number, ry: number, c: Look5, n: number, len: number, r: () => number): void {
  g.lineWidth = 1;
  g.globalAlpha = 0.8;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const x0 = cx + ca * rx * 0.8;
    const y0 = cy + sa * ry * 0.8;
    const x1 = cx + ca * (rx + 1 + r() * len);
    const y1 = cy + sa * (ry + 1 + r() * len);
    const ld = Math.cos(a - F.lightAngle);
    g.strokeStyle = ld > 0.6 ? c[4]! : ld > 0 ? c[3]! : c[1]!;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 2, (y0 + y1) / 2 + (r() - 0.5) * 2, x1, y1);
    g.stroke();
  }
  g.globalAlpha = 1;
}
function bead(g: Ctx2D, x: number, y: number, R: number): void {
  g.fillStyle = F.eye;
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = F.glint;
  g.beginPath();
  g.arc(x - R * 0.35, y - R * 0.4, R * 0.35, 0, Math.PI * 2);
  g.fill();
}
function bodyGrad(g: Ctx2D, cx: number, cy: number, R: number, c: Look5): CanvasGradient {
  const gr = g.createRadialGradient(cx - R * 0.35, cy - R * 0.45, 0.5, cx, cy, R * 1.1);
  gr.addColorStop(0, c[3]!);
  gr.addColorStop(0.45, c[2]!);
  gr.addColorStop(1, c[0]!);
  return gr;
}

// Silverfish (box 32 x 8): a tapered body of silver scales, its armoured head plate darker
// (the front third, as the box showed), three tail filaments, two long antennae.
function bakeSilverfish(g: Ctx2D, r: () => number): void {
  const c = F.critters.fish;
  const W2 = 16;
  const H = 8;
  g.lineCap = 'round';
  g.strokeStyle = c[1]!;
  g.lineWidth = 0.8;
  for (let s = -1; s <= 1; s++) {
    g.beginPath();
    g.moveTo(-W2 + 1, -H / 2);
    g.quadraticCurveTo(-W2 - 5, -H / 2 + s * 3, -W2 - 10, -H / 2 + s * 5 - 1);
    g.stroke();
  }
  for (let s = -1; s <= 1; s += 2) {
    g.beginPath();
    g.moveTo(W2 - 1, -H + 2);
    g.quadraticCurveTo(W2 + 5, -H - 4 + s, W2 + 10, -H + s * 3 - 2);
    g.stroke();
  }
  // Short legs under the front half.
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.moveTo(4 + k * 4, -2);
    g.lineTo(2 + k * 4, 0);
    g.stroke();
  }
  // The body: head at +x, widest a third back, tapering to the tail.
  g.fillStyle = bodyGrad(g, 2, -H / 2, W2, c);
  g.beginPath();
  g.moveTo(W2, -H / 2);
  g.bezierCurveTo(W2, -H, 4, -H - 0.5, -2, -H + 0.5);
  g.bezierCurveTo(-8, -H + 1.5, -W2 + 2, -H / 2 - 1, -W2, -H / 2);
  g.bezierCurveTo(-W2 + 2, -H / 2 + 1, -8, -1, -2, 0);
  g.bezierCurveTo(4, 0.5, W2, 0, W2, -H / 2);
  g.fill();
  // Scale bands and sheen.
  g.strokeStyle = c[1]!;
  g.lineWidth = 0.7;
  for (let k = -12; k < 8; k += 3) {
    g.beginPath();
    g.arc(k, -H / 2, H * 0.5, -0.9, 0.9);
    g.stroke();
  }
  g.strokeStyle = c[4]!;
  g.globalAlpha = 0.7;
  g.beginPath();
  g.moveTo(-10, -H + 2);
  g.quadraticCurveTo(0, -H, 10, -H + 1.5);
  g.stroke();
  g.globalAlpha = 1;
  // The armoured head plate.
  g.fillStyle = F.critters.fishHead;
  g.beginPath();
  g.ellipse(W2 - 5, -H / 2, 6, H / 2 + 0.3, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = c[3]!;
  g.fillRect(W2 - 9, -H + 1, 7, 1);
  bead(g, W2 - 3, -H / 2 - 1, 1.2);
  g.lineCap = 'butt';
  void r;
}

// Static Flea (box 16 x 10): a flattened glossy body leaning forward, the big folded hind
// leg, bristles; tell look: the legs glow (the box showed a glow at its feet).
function bakeFlea(g: Ctx2D, r: () => number, glow: boolean): void {
  const c = F.critters.flea;
  const legCol = glow ? F.critters.fleaGlow : c[0]!;
  if (glow) {
    g.globalCompositeOperation = 'lighter';
    const gl = g.createRadialGradient(-2, -2, 1, -2, -2, 12);
    gl.addColorStop(0, `rgba(${F.critters.fleaGlowRgb},0.7)`);
    gl.addColorStop(1, `rgba(${F.critters.fleaGlowRgb},0)`);
    g.fillStyle = gl;
    g.fillRect(-14, -14, 28, 16);
    g.globalCompositeOperation = 'source-over';
  }
  g.lineCap = 'round';
  g.strokeStyle = legCol;
  g.lineWidth = 1.6;
  // The big hind leg: thigh up and back, shin down to the floor.
  g.beginPath();
  g.moveTo(-3, -4);
  g.lineTo(-9, -8);
  g.lineTo(-7, 0);
  g.stroke();
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(1, -3);
  g.lineTo(2, 0);
  g.moveTo(4, -3);
  g.lineTo(6, 0);
  g.stroke();
  g.fillStyle = bodyGrad(g, 0, -6, 8, c);
  g.beginPath();
  g.ellipse(0, -6, 7, 4.5, -0.35, 0, Math.PI * 2);
  g.fill();
  // Glossy, not fuzzy: a few short bristles on the back and one long gloss highlight.
  fuzzRim(g, -1, -7, 5.5, 3.2, c, 8, 0.8, r);
  g.strokeStyle = c[4]!;
  g.globalAlpha = 0.8;
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(-0.5, -6.5, 4.5, 2.5, -0.35, Math.PI * 1.1, Math.PI * 1.7);
  g.stroke();
  g.globalAlpha = 1;
  // Head and mouth spike.
  g.fillStyle = c[1]!;
  g.beginPath();
  g.ellipse(6.5, -4, 2.6, 2.2, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = c[0]!;
  g.beginPath();
  g.moveTo(8.5, -3.5);
  g.lineTo(10.5, -1.5);
  g.stroke();
  bead(g, 7, -4.8, 1);
  g.lineCap = 'butt';
}

// Roach Sentinel (box 44 x 18): a glossy oval, the dark shield over its front half (the shell
// that blocks frontal hits, as the box showed), head tucked under it, spiny legs, antennae
// swept back. Wings (box 72 x 13): two amber veined wings, spread.
function bakeRoach(g: Ctx2D, r: () => number): void {
  const c = F.critters.roach;
  const W2 = 22;
  const H = 18;
  g.lineCap = 'round';
  g.strokeStyle = c[0]!;
  g.lineWidth = 1.3;
  for (let k = 0; k < 3; k++) {
    const ax = -8 + k * 9;
    g.beginPath();
    g.moveTo(ax, -5);
    g.lineTo(ax - 5 + k * 2, -2);
    g.lineTo(ax - 8 + k * 4, 0);
    g.stroke();
  }
  g.fillStyle = bodyGrad(g, -2, -H / 2, W2, c);
  g.beginPath();
  g.ellipse(-1, -H / 2 - 1, W2 - 1, H / 2 - 1, 0, 0, Math.PI * 2);
  g.fill();
  // Wing-case seam and gloss.
  g.strokeStyle = c[1]!;
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-W2 + 3, -H / 2 - 1);
  g.lineTo(2, -H / 2 - 1);
  g.stroke();
  g.strokeStyle = c[4]!;
  g.globalAlpha = 0.75;
  g.lineWidth = 1.4;
  g.beginPath();
  g.ellipse(-6, -H + 5, 10, 2.5, -0.08, Math.PI * 1.05, Math.PI * 1.95);
  g.stroke();
  g.globalAlpha = 1;
  // The shield over the front half.
  g.fillStyle = F.critters.roachShield;
  g.beginPath();
  g.ellipse(W2 - 9, -H / 2 - 1, 11, H / 2 - 0.5, 0, -Math.PI / 2, Math.PI / 2);
  g.lineTo(W2 - 9 - 4, -1.5);
  g.lineTo(W2 - 9 - 4, -H + 1.5);
  g.closePath();
  g.fill();
  g.strokeStyle = F.critters.roachShieldRim;
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(W2 - 9, -H / 2 - 1, 11, H / 2 - 0.5, 0, -Math.PI / 2, Math.PI / 2);
  g.stroke();
  g.fillStyle = c[3]!;
  g.fillRect(W2 - 12, -H + 2, 6, 1);
  bead(g, W2 - 2, -H / 2 + 2, 1.3);
  // Antennae, swept back over the body.
  g.strokeStyle = c[0]!;
  g.lineWidth = 0.8;
  for (let s = 0; s < 2; s++) {
    g.beginPath();
    g.moveTo(W2 - 1, -H / 2 + 1);
    g.bezierCurveTo(W2 + 8, -H - 2 - s * 3, W2 - 6, -H - 8 - s * 2, -W2 + 2 + s * 8, -H - 4 - s * 2);
    g.stroke();
  }
  g.lineCap = 'butt';
  void r;
}
function bakeRoachWings(g: Ctx2D): void {
  const c = F.critters.roachWing;
  for (let s = -1; s <= 1; s += 2) {
    g.fillStyle = c[0]!;
    g.beginPath();
    g.moveTo(0, -11);
    g.quadraticCurveTo(s * 30, -16, s * 36, -6);
    g.quadraticCurveTo(s * 20, 0, 0, -3);
    g.closePath();
    g.fill();
    g.strokeStyle = c[1]!;
    g.lineWidth = 0.7;
    g.beginPath();
    for (let v = 0; v < 4; v++) {
      g.moveTo(0, -8 + v);
      g.quadraticCurveTo(s * 16, -12 + v * 2, s * (26 + v * 2), -7 + v * 1.5);
    }
    g.stroke();
  }
}

// Mothball Warden (box 56 x 74): a camphor golem of three stacked chalky balls, crystalline
// facets and pits, two deep eye hollows (toward +x), a faint vapour rising off him.
function bakeWarden(g: Ctx2D, r: () => number): void {
  const c = F.critters.warden;
  const parts = [[0, -22, 25], [2, -48, 21], [6, -66, 12], [-20, -44, 9], [22, -40, 9]] as const;
  // Vapour: thin wisps curling up off his shoulders.
  g.strokeStyle = F.critters.vapour;
  g.lineWidth = 1.5;
  g.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const vx = -16 + k * 11;
    g.beginPath();
    g.moveTo(vx, -60 - (k % 2) * 6);
    g.bezierCurveTo(vx - 4, -68, vx + 5, -72, vx + 1, -80 - r() * 4);
    g.stroke();
  }
  g.lineCap = 'butt';
  for (const [x, y, R] of parts) {
    g.fillStyle = bodyGrad(g, x, y, R, c);
    g.beginPath();
    g.arc(x, y, R, 0, Math.PI * 2);
    g.fill();
    // Facets: small flat planes catching the light.
    for (let k = 0; k < R; k++) {
      const a = r() * Math.PI * 2;
      const d = r() * R * 0.8;
      const fx = x + Math.cos(a) * d;
      const fy = y + Math.sin(a) * d;
      const lit = Math.cos(a - F.lightAngle) > 0;
      g.fillStyle = lit ? c[4]! : c[1]!;
      g.globalAlpha = 0.35;
      g.beginPath();
      g.moveTo(fx, fy - 2);
      g.lineTo(fx + 2.5, fy);
      g.lineTo(fx, fy + 1.5);
      g.closePath();
      g.fill();
    }
    // Pits.
    g.globalAlpha = 0.5;
    g.fillStyle = c[0]!;
    for (let k = 0; k < R / 4; k++) {
      g.beginPath();
      g.arc(x + (r() - 0.5) * R * 1.2, y + (r() - 0.5) * R * 1.2, 0.8 + r(), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // Chalky edge: a lit rim on the light side, a soft shadow rim opposite (no fur).
    g.lineWidth = 1.2;
    g.strokeStyle = c[4]!;
    g.globalAlpha = 0.6;
    g.beginPath();
    g.arc(x, y, R - 0.6, F.lightAngle - 1, F.lightAngle + 1);
    g.stroke();
    g.strokeStyle = c[0]!;
    g.beginPath();
    g.arc(x, y, R - 0.6, F.lightAngle + 2.2, F.lightAngle + 4.1);
    g.stroke();
    g.globalAlpha = 1;
  }
  // Eye hollows with a cold glint.
  for (let k = 0; k < 2; k++) {
    const ex = 7 + k * 6;
    g.fillStyle = F.critters.wardenEye;
    g.beginPath();
    g.ellipse(ex, -67, 2.2, 3, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = F.critters.wardenEyeGlint;
    g.fillRect(ex - 0.5, -68, 1, 1);
  }
}

// Moth larva (box 30 x 14): a soft segmented grub in its role's tint, a dark head capsule at
// the front, prolegs, fine setae. Curled (box 15 x 12.6): the same grub in a C, head tucked.
function bakeLarva(g: Ctx2D, r: () => number, tint: string): void {
  const c = F.critters.larva;
  const segs = 6;
  for (let k = 0; k < segs; k++) {
    const t = k / (segs - 1);
    const x = -12 + t * 22;
    const R = 5.2 + Math.sin(t * Math.PI) * 1.8;
    const y = -R - 0.5;
    const gr = g.createRadialGradient(x - 1.5, y - 2, 0.5, x, y, R);
    gr.addColorStop(0, c[4]!);
    gr.addColorStop(0.5, tint);
    gr.addColorStop(1, c[1]!);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, R, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = c[0]!;
    g.fillRect(x - 0.8, -1.2, 1.6, 1.4);
  }
  fuzzRim(g, -1, -6.5, 14, 6, c, 40, 1.2, r);
  g.fillStyle = F.critters.larvaHead;
  g.beginPath();
  g.ellipse(12, -5.5, 4, 4.2, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = c[3]!;
  g.fillRect(11, -9, 3, 1);
  bead(g, 13.5, -6, 0.9);
}
function bakeLarvaCurled(g: Ctx2D, r: () => number): void {
  const c = F.critters.larva;
  g.lineCap = 'round';
  g.strokeStyle = F.critters.larvaCurled;
  g.lineWidth = 6.5;
  g.beginPath();
  g.arc(0, -6.3, 4.4, -0.6, Math.PI * 1.7);
  g.stroke();
  g.strokeStyle = c[1]!;
  g.lineWidth = 0.7;
  for (let k = 0; k < 6; k++) {
    const a = -0.6 + (k / 6) * (Math.PI * 2.3);
    g.beginPath();
    g.moveTo(Math.cos(a) * 1.4, -6.3 + Math.sin(a) * 1.4);
    g.lineTo(Math.cos(a) * 7.6, -6.3 + Math.sin(a) * 7.6);
    g.stroke();
  }
  fuzzRim(g, 0, -6.3, 7.4, 6.3, c, 26, 1, r);
  g.fillStyle = F.critters.larvaHead;
  g.beginPath();
  g.arc(3.2, -9.6, 2.4, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'butt';
}

// Sunbeam Prism (box 56 x 90): a glass prism on its base: cool glass with a bright leading
// edge, inner reflections, a spectral band along one face, a lit base line. Shards (box 56 x 8).
function bakePrism(g: Ctx2D): void {
  const P = F.critters.prism;
  const w2 = 28;
  const h = 90;
  const gl = g.createLinearGradient(-w2, 0, w2, 0);
  gl.addColorStop(0, P.glass[0]!);
  gl.addColorStop(0.5, P.glass[1]!);
  gl.addColorStop(1, P.glass[2]!);
  g.fillStyle = gl;
  g.beginPath();
  g.moveTo(-w2, 0);
  g.lineTo(w2, 0);
  g.lineTo(0, -h);
  g.closePath();
  g.fill();
  // Inner faces: a darker back face and a lighter front face meeting at an inner ridge.
  g.fillStyle = P.backFace;
  g.beginPath();
  g.moveTo(-w2 + 10, -4);
  g.lineTo(6, -4);
  g.lineTo(2, -h + 16);
  g.closePath();
  g.fill();
  // The spectral band along the right face.
  const sp = g.createLinearGradient(w2 - 2, -2, w2 * 0.2, -h * 0.75);
  const bands = P.spectrum;
  for (let i = 0; i < bands.length; i++) sp.addColorStop(i / (bands.length - 1), bands[i]!);
  g.globalAlpha = P.spectrumAlpha;
  g.strokeStyle = sp;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(w2 - 4, -3);
  g.lineTo(3, -h + 10);
  g.stroke();
  g.globalAlpha = 1;
  // Bright edges: the left edge catches the window, the base glows on the desk.
  g.strokeStyle = P.edge;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-w2 + 1, -1);
  g.lineTo(-1, -h + 2);
  g.stroke();
  g.lineWidth = 1;
  g.strokeStyle = P.rim;
  g.beginPath();
  g.moveTo(-w2, 0);
  g.lineTo(0, -h);
  g.lineTo(w2, 0);
  g.closePath();
  g.stroke();
  g.fillStyle = P.edge;
  g.fillRect(-w2 + 2, -2, 2 * w2 - 4, 2);
  // Glints.
  g.fillStyle = '#ffffff';
  g.fillRect(-12, -h * 0.45, 2, 2);
  g.fillRect(-3, -h + 12, 1.5, 4);
}
function bakeShards(g: Ctx2D, r: () => number): void {
  const P = F.critters.prism;
  for (let k = 0; k < 9; k++) {
    const x = -24 + r() * 48;
    const s = 3 + r() * 6;
    g.fillStyle = r() < 0.5 ? P.glass[0]! : P.glass[1]!;
    g.beginPath();
    g.moveTo(x - s, 0);
    g.lineTo(x + s * 0.8, 0);
    g.lineTo(x + (r() - 0.5) * s, -s - r() * 3);
    g.closePath();
    g.fill();
    g.strokeStyle = P.edge;
    g.lineWidth = 0.7;
    g.stroke();
  }
}

// The creature atlas's cells, in order: id, box width, box height, padding (all box px).
export const Crit = {
  Fish: 0, FishFlash: 1,
  Flea: 2, FleaTell: 3, FleaFlash: 4,
  Roach: 5, RoachFlash: 6, RoachWings: 7,
  Warden: 8, WardenFlash: 9,
  LarvaAmbush: 10, LarvaFlank: 11, LarvaShy: 12, LarvaFlash: 13, LarvaCurled: 14,
  Prism: 15, PrismGlint: 16, PrismShards: 17,
} as const;
const CRIT_BOX: readonly (readonly [number, number, number])[] = [
  [32, 8, 12], [32, 8, 12],
  [16, 10, 8], [16, 10, 8], [16, 10, 8],
  // Batch 115: the Roach's box is its baked body's real height (the shell dome rises 26
  // units above its feet, measured by tests/unit/bossArt.test.ts), so the art fills its hit box.
  [44, 26, 12], [44, 26, 12], [72, 13, 6],
  [56, 74, 10], [56, 74, 10],
  [30, 14, 6], [30, 14, 6], [30, 14, 6], [30, 14, 6], [15, 12.6, 6],
  [56, 90, 8], [56, 90, 8], [56, 8, 6],
];

// Batch 115 (boss scale): the Roach, the Warden and the Prism are baked at their CONFIG size,
// not stretched at draw time: their bake functions draw in the boxes above, scaled by this
// factor (vector strokes, so the baked cell is sharp at size).
export function critK(id: number): number {
  if (id >= Crit.Roach && id <= Crit.RoachWings) return (CONFIG.roach.halfW * 2) / 44;
  if (id === Crit.Warden || id === Crit.WardenFlash) return CONFIG.warden.wardenH / 74;
  if (id >= Crit.Prism && id <= Crit.PrismShards) return CONFIG.prism.h / 90;
  return 1;
}

// Batches 85-89: small pieces in felt, one atlas under the loading card (CONFIG.felt.bits). Each
// cell is a square or a box drawn about its centre; items are the real things they are named for.
// Item icons, box 22 x 22 centred: each is a small found thing with a soft glow under it.
function itemGlow(g: Ctx2D): void {
  const gl = g.createRadialGradient(0, 0, 1, 0, 0, 11);
  gl.addColorStop(0, `rgba(${F.bits.glowRgb},${F.bits.glowAlpha})`);
  gl.addColorStop(1, `rgba(${F.bits.glowRgb},0)`);
  g.fillStyle = gl;
  g.fillRect(-11, -11, 22, 22);
}
function bakeItem(g: Ctx2D, gain: number, r: () => number): void {
  const B = F.bits;
  itemGlow(g);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (gain) {
    case Gain.Shell: {
      // Bottle-cap shell: a crimped cap, painted top, a lit rim.
      g.fillStyle = B.capSide;
      g.beginPath();
      for (let k = 0; k <= 12; k++) g.lineTo(-8 + k * (16 / 12), 4 + (k % 2) * 1.5);
      g.lineTo(7, -1);
      g.lineTo(-7, -1);
      g.closePath();
      g.fill();
      g.fillStyle = B.capTop;
      g.beginPath();
      g.ellipse(0, -1.5, 7.5, 3, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = B.metalLit;
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(0, -1.5, 7.5, 3, 0, Math.PI, Math.PI * 1.8);
      g.stroke();
      break;
    }
    case Gain.Button: {
      g.fillStyle = B.button[0]!;
      g.beginPath();
      g.arc(0, 0, 7, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = B.button[1]!;
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, 0, 5.5, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = B.button[2]!;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.arc((k % 2 ? 1.6 : -1.6), (k < 2 ? -1.6 : 1.6), 0.9, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    case Gain.Penny: {
      g.fillStyle = B.copper[0]!;
      g.beginPath();
      g.ellipse(0, 0, 7.5, 7, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = B.copper[1]!;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(0, 0, 6, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = B.copper[2]!;
      g.beginPath();
      g.arc(0, 0, 6.8, Math.PI * 1.1, Math.PI * 1.6);
      g.stroke();
      break;
    }
    case Gain.Paperclip: {
      g.strokeStyle = B.steel;
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(-2, 5);
      g.lineTo(-2, -5);
      g.arc(0.5, -5, 2.5, Math.PI, 0);
      g.lineTo(3, 6);
      g.arc(-0.5, 6, 3.5, 0, Math.PI);
      g.lineTo(-4, -6);
      g.arc(-0.5, -6.5, 3.5, Math.PI, 0);
      g.stroke();
      break;
    }
    case Gain.Cloak: {
      // Tissue: a soft crumpled square, folds in shadow.
      g.fillStyle = B.tissue[0]!;
      g.beginPath();
      g.moveTo(-8, -5);
      g.quadraticCurveTo(-2, -8, 7, -6);
      g.quadraticCurveTo(9, 0, 6, 6);
      g.quadraticCurveTo(-1, 8, -7, 5);
      g.quadraticCurveTo(-9, 0, -8, -5);
      g.fill();
      g.strokeStyle = B.tissue[1]!;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-5, -3);
      g.lineTo(2, 1);
      g.lineTo(5, -2);
      g.moveTo(-3, 4);
      g.lineTo(1, 2);
      g.stroke();
      break;
    }
    case Gain.Shaving: {
      // Pencil shaving: a curled fan of wood with a painted frill.
      g.fillStyle = B.wood;
      g.beginPath();
      g.moveTo(0, 2);
      g.arc(0, 2, 8, Math.PI * 1.05, Math.PI * 1.95);
      g.closePath();
      g.fill();
      g.strokeStyle = B.paint;
      g.lineWidth = 1.6;
      g.beginPath();
      for (let k = 0; k <= 10; k++) {
        const a = Math.PI * (1.05 + 0.09 * k);
        g.lineTo(Math.cos(a) * (8 + (k % 2)), 2 + Math.sin(a) * (8 + (k % 2)));
      }
      g.stroke();
      g.strokeStyle = 'rgba(80,50,20,0.5)';
      g.lineWidth = 0.6;
      g.beginPath();
      for (let k = 1; k < 5; k++) {
        const a = Math.PI * (1.05 + 0.18 * k);
        g.moveTo(0, 2);
        g.lineTo(Math.cos(a) * 7, 2 + Math.sin(a) * 7);
      }
      g.stroke();
      break;
    }
    case Gain.WatchGear: {
      g.fillStyle = B.brass[0]!;
      g.beginPath();
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const R = k % 2 ? 7.5 : 6;
        g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      }
      g.closePath();
      g.fill();
      g.fillStyle = B.brass[1]!;
      g.beginPath();
      g.arc(0, 0, 4.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = F.eye;
      g.beginPath();
      g.arc(0, 0, 1.4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = B.brass[2]!;
      g.lineWidth = 0.8;
      g.beginPath();
      g.arc(0, 0, 5.8, Math.PI * 1.1, Math.PI * 1.6);
      g.stroke();
      break;
    }
    case Gain.Dryer: {
      // Dryer sheet: a pale translucent sheet, dimpled, one corner turned.
      g.fillStyle = B.sheet;
      g.beginPath();
      g.moveTo(-8, -6);
      g.lineTo(8, -7);
      g.lineTo(7, 6);
      g.lineTo(-7, 7);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(160,170,190,0.5)';
      for (let k = 0; k < 14; k++) g.fillRect(-6 + r() * 12, -5 + r() * 10, 0.9, 0.9);
      g.fillStyle = B.sheetFold;
      g.beginPath();
      g.moveTo(7, 6);
      g.lineTo(2, 6.5);
      g.lineTo(6.5, 1);
      g.closePath();
      g.fill();
      break;
    }
    case Gain.Robe: {
      // A wool sock: knitted ribs, a darker heel and toe.
      g.fillStyle = B.wool[0]!;
      g.beginPath();
      g.moveTo(-4, -8);
      g.lineTo(2, -8);
      g.lineTo(2, 1);
      g.quadraticCurveTo(8, 1, 8, 5);
      g.quadraticCurveTo(8, 8, 3, 8);
      g.lineTo(-2, 8);
      g.quadraticCurveTo(-5, 8, -4, 3);
      g.closePath();
      g.fill();
      g.strokeStyle = B.wool[1]!;
      g.lineWidth = 0.7;
      g.beginPath();
      for (let y = -7; y < -3; y += 1.5) {
        g.moveTo(-4, y);
        g.lineTo(2, y);
      }
      g.stroke();
      g.fillStyle = B.wool[2]!;
      g.beginPath();
      g.arc(6, 5, 2.4, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case Gain.Battery: {
      g.fillStyle = B.battery[0]!;
      g.fillRect(-4, -7, 8, 14);
      g.fillStyle = B.battery[1]!;
      g.fillRect(-4, -2, 8, 4);
      g.fillStyle = B.metalLit;
      g.fillRect(-1.5, -8.5, 3, 1.5);
      g.fillRect(-3, -6, 1, 12);
      break;
    }
    case Gain.Balloon: {
      // A torn balloon scrap with its knot.
      g.fillStyle = B.balloon[0]!;
      g.beginPath();
      g.moveTo(-7, -4);
      g.quadraticCurveTo(0, -9, 7, -3);
      g.lineTo(5, 0);
      g.lineTo(7, 3);
      g.quadraticCurveTo(0, 6, -6, 3);
      g.lineTo(-4, 0);
      g.closePath();
      g.fill();
      g.fillStyle = B.balloon[1]!;
      g.beginPath();
      g.ellipse(-2, -4, 3, 1.2, -0.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = B.balloon[2]!;
      g.beginPath();
      g.arc(0, 6, 1.8, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case Gain.Rubber: {
      g.strokeStyle = B.rubber;
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(0, 0, 7.5, 5, 0.3, 0, Math.PI * 2);
      g.stroke();
      break;
    }
    case Gain.Goggles: {
      // Two glass beads on a thread.
      g.strokeStyle = B.thread;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-8, 1);
      g.quadraticCurveTo(0, -2, 8, 1);
      g.stroke();
      for (let s = -1; s <= 1; s += 2) {
        const gr = g.createRadialGradient(s * 4 - 1, -1, 0.5, s * 4, 0, 4);
        gr.addColorStop(0, '#ffffff');
        gr.addColorStop(0.4, B.bead);
        gr.addColorStop(1, B.beadDeep);
        g.fillStyle = gr;
        g.beginPath();
        g.arc(s * 4, 0, 3.6, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    case Gain.Spoon: {
      g.fillStyle = B.chrome[0]!;
      g.beginPath();
      g.ellipse(-4, 0, 4.2, 3, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(-1, -0.8, 9, 1.6);
      g.fillStyle = B.chrome[1]!;
      g.beginPath();
      g.ellipse(-4.5, -0.8, 2, 1, 0, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case Gain.Glowstar: {
      g.globalCompositeOperation = 'lighter';
      const gl = g.createRadialGradient(0, 0, 1, 0, 0, 10);
      gl.addColorStop(0, `rgba(${B.starRgb},0.6)`);
      gl.addColorStop(1, `rgba(${B.starRgb},0)`);
      g.fillStyle = gl;
      g.fillRect(-10, -10, 20, 20);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = B.star;
      g.beginPath();
      for (let p = 0; p < 10; p++) {
        const R = p % 2 === 0 ? 7 : 3;
        const a = -Math.PI / 2 + (p * Math.PI) / 5;
        g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      }
      g.closePath();
      g.fill();
      break;
    }
    case Gain.Foil: {
      // A crinkled foil wrapper: facets of silver.
      const pts = [-8, -3, -3, -7, 4, -6, 8, -1, 5, 6, -2, 7, -7, 3];
      g.fillStyle = B.foil[0]!;
      g.beginPath();
      for (let p = 0; p < pts.length; p += 2) g.lineTo(pts[p]!, pts[p + 1]!);
      g.closePath();
      g.fill();
      for (let p = 0; p < pts.length; p += 4) {
        g.fillStyle = r() < 0.5 ? B.foil[1]! : B.foil[2]!;
        g.beginPath();
        g.moveTo((r() - 0.5) * 3, (r() - 0.5) * 3);
        g.lineTo(pts[p]!, pts[p + 1]!);
        g.lineTo(pts[(p + 2) % pts.length]!, pts[(p + 3) % pts.length]!);
        g.closePath();
        g.fill();
      }
      break;
    }
    default: {
      g.fillStyle = B.thread;
      g.beginPath();
      g.arc(0, 0, 6, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
}
const ITEM_GAINS: readonly number[] = [Gain.Shell, Gain.Button, Gain.Penny, Gain.Paperclip, Gain.Cloak, Gain.Shaving, Gain.WatchGear, Gain.Dryer, Gain.Robe, Gain.Battery, Gain.Balloon, Gain.Rubber, Gain.Goggles, Gain.Spoon, Gain.Glowstar, Gain.Foil];

// A Dust cache (box 34 x 28, centre): three clumps of saved dust bundled with a red thread.
function bakeCache(g: Ctx2D, r: () => number): void {
  const c = F.bits.cache;
  const parts = [[-5, 3, 8], [6, 4, 7], [0, -4, 8]] as const;
  for (const [x, y, R] of parts) {
    g.fillStyle = bodyGrad(g, x, y, R, c);
    g.beginPath();
    g.arc(x, y, R, 0, Math.PI * 2);
    g.fill();
    fuzzRim(g, x, y, R, R, c, 40, 2.2, r);
  }
  g.strokeStyle = F.bits.cacheThread;
  g.lineWidth = 1.2;
  g.beginPath();
  g.ellipse(0, 1, 12, 4, 0.1, 0, Math.PI * 2);
  g.moveTo(10, 3);
  g.quadraticCurveTo(14, 6, 13, 10);
  g.stroke();
}
// The Remnant (box 40 x 40, centre): his own lost dust, a pale ghost of the dustball in a cold glow.
function bakeRemnant(g: Ctx2D, list: Stroke[]): void {
  const R = F.bits;
  const gl = g.createRadialGradient(0, 0, 2, 0, 0, 20);
  gl.addColorStop(0, `rgba(${R.remnantRgb},0.55)`);
  gl.addColorStop(1, `rgba(${R.remnantRgb},0)`);
  g.fillStyle = gl;
  g.fillRect(-20, -20, 40, 40);
  g.save();
  g.globalAlpha = R.remnantAlpha;
  const k = CONFIG.remnant.drawR / F.fluffR;
  g.scale(k, k);
  bakeDustball(g, 0, 0, 8, list);
  g.restore();
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(${R.remnantRgb},0.35)`;
  g.fillRect(-20, -20, 40, 40);
  g.globalCompositeOperation = 'source-over';
}
// A glow bead (Lens bolt, flea orb): core, colour, fade; box d x d.
function bakeGlow(g: Ctx2D, d: number, core: string, rgb: string, crackle: boolean, r: () => number): void {
  const R = d / 2;
  const gl = g.createRadialGradient(0, 0, 0.5, 0, 0, R);
  gl.addColorStop(0, core);
  gl.addColorStop(0.3, `rgba(${rgb},0.9)`);
  gl.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gl;
  g.fillRect(-R, -R, d, d);
  if (!crackle) return;
  g.strokeStyle = core;
  g.lineWidth = 0.7;
  g.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = r() * Math.PI * 2;
    g.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2);
    g.lineTo(Math.cos(a + 0.3) * R * 0.5, Math.sin(a + 0.3) * R * 0.5);
    g.lineTo(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8);
  }
  g.stroke();
}
// A hit puff (box 32, centre): a soft flash ringed with loose fibres.
function bakePuff(g: Ctx2D, r: () => number): void {
  const gl = g.createRadialGradient(0, 0, 1, 0, 0, 14);
  gl.addColorStop(0, 'rgba(255,250,235,0.8)');
  gl.addColorStop(1, 'rgba(255,250,235,0)');
  g.fillStyle = gl;
  g.fillRect(-16, -16, 32, 32);
  g.strokeStyle = F.bits.fibre;
  g.lineWidth = 0.8;
  g.beginPath();
  for (let k = 0; k < 14; k++) {
    const a = r() * Math.PI * 2;
    const d = 8 + r() * 5;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (r() - 0.5) * 4, y + (r() - 0.5) * 4, x + Math.cos(a) * 3, y + Math.sin(a) * 3);
  }
  g.stroke();
}
// Sticky tape tile (box 64 x 16, top-left origin): glossy translucent tape with a sheen line,
// dust and fibres stuck in it; tiles end to end.
function bakeTape(g: Ctx2D, r: () => number): void {
  const T = F.bits.tape;
  const gr = g.createLinearGradient(0, 0, 0, 16);
  gr.addColorStop(0, T[1]!);
  gr.addColorStop(1, T[0]!);
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 16);
  g.fillStyle = T[2]!;
  g.fillRect(0, 0, 64, 1.5);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(0, 4, 64, 1);
  g.fillStyle = F.bits.speck;
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    g.ellipse(4 + r() * 56, 5 + r() * 8, 1.2 + r() * 1.8, 0.8 + r(), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = F.bits.speck;
  g.lineWidth = 0.6;
  g.beginPath();
  for (let k = 0; k < 4; k++) {
    const x = 4 + r() * 56;
    const y = 5 + r() * 8;
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 3, y - 2, x + 6 + r() * 4, y + (r() - 0.5) * 3);
  }
  g.stroke();
  g.fillStyle = 'rgba(0,0,0,0.25)';
  g.fillRect(0, 14.5, 64, 1.5);
}
// Mu's wheel (box 2R, centre): a rubber tyre with tread notches, a pale hub, three spokes.
function bakeWheel(g: Ctx2D): void {
  const R = CONFIG.tells.muWheelR;
  const W = F.bits.wheel;
  g.fillStyle = W[0]!;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = W[1]!;
  g.lineWidth = 1.2;
  g.beginPath();
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.moveTo(Math.cos(a) * (R - 2.2), Math.sin(a) * (R - 2.2));
    g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
  }
  g.stroke();
  g.fillStyle = W[2]!;
  g.beginPath();
  g.arc(0, 0, R * 0.55, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = W[3]!;
  g.lineWidth = 1.6;
  g.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5);
  }
  g.stroke();
  g.fillStyle = W[4]!;
  g.beginPath();
  g.arc(-R * 0.25, -R * 0.3, R * 0.15, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(0, 0, R - 0.6, Math.PI * 1.1, Math.PI * 1.6);
  g.stroke();
}
// The bits atlas's cells after the 16 items: ids, then each cell's box w, h.
export const Bit = { Cache: 16, Remnant: 17, Bolt: 18, BigBolt: 19, Orb: 20, Puff: 21, Tape: 22, Wheel: 23 } as const;
const BIT_BOX: readonly (readonly [number, number])[] = [
  ...ITEM_GAINS.map(() => [22, 22] as const),
  [34, 28], [40, 40], [16, 16], [26, 26], [18, 18], [32, 32], [64, 16], [CONFIG.tells.muWheelR * 2 + 2, CONFIG.tells.muWheelR * 2 + 2],
];
// Gain id → item cell (-1: not an item icon).
const ITEM_CELL = new Int8Array(64).fill(-1);
for (let i = 0; i < ITEM_GAINS.length; i++) ITEM_CELL[ITEM_GAINS[i]!] = i;

// The style test's Mu width in its own units (front end x 10 to back end x 710).
const MU_UNITS = 700;
// Mu's body in body px (origin at the body box's top left, front to the left, wheels left to
// the per-frame draw). The approved parts: lid with its one specular line, the dark bumper
// low at the front, the stereo lens glass, the dust-bin window glowing with the family
// inside, seams, the vent grille at the back, the LiDAR turret on top.
// kin: batch 103, the warm family's stroke lists in window order (Ma, Kid, Pa); null = the old
// three grey hero dustballs (CONFIG.felt.mu.binKinOn off). inside: how many are in the bin.
function bakeMuBody(g: Ctx2D, list: Stroke[], kin: Stroke[][] | null = null, inside = 3): void {
  // Batch 115 (owner 2026-12-14, Mu as the true Goliath): the approved style test's option A
  // (claude/mujin-macro-felt-style-test.html, bakeMu), drawn in its own units scaled to the
  // body's width (MU_UNITS wide from its front end at x 10; lid top y 98, floor y 258), so the
  // approved shapes keep their proportions at size. The drive wheels are drawn per frame.
  const C = CONFIG.coldOpen;
  const P = F.mu;
  const k = C.muW / MU_UNITS;
  g.save();
  g.scale(k, k);
  g.translate(-10, -98);
  const body = g.createLinearGradient(0, 108, 0, 236);
  body.addColorStop(0, P.body);
  body.addColorStop(1, P.shade);
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(10, 108, 700, 128, 60);
  g.fill();
  // The lid and its one hard specular line (the only sharp shine in the game).
  g.fillStyle = P.top;
  g.beginPath();
  g.roundRect(18, 98, 684, 20, 10);
  g.fill();
  g.strokeStyle = P.spec;
  g.lineWidth = 2;
  g.globalAlpha = 0.9;
  g.beginPath();
  g.moveTo(40, 109);
  g.lineTo(680, 109);
  g.stroke();
  g.globalAlpha = 0.25;
  g.fillStyle = P.spec;
  g.fillRect(70, 124, 570, 10);
  g.globalAlpha = 1;
  // The flexible bumper low at the front (and, batch 115, its twin at the back), each with the
  // rubber lip a dustball can stand on (CONFIG.coldOpen.lipH, lipW).
  const lip = C.lipW / k;
  for (let side = 0; side < 2; side++) {
    g.save();
    if (side === 1) {
      g.translate(720, 0);
      g.scale(-1, 1);
    }
    g.fillStyle = P.bumper;
    g.beginPath();
    g.moveTo(10, 172);
    g.quadraticCurveTo(10, 236, 70, 236);
    g.lineTo(200, 236);
    g.lineTo(200, 214);
    g.lineTo(46, 214);
    g.quadraticCurveTo(30, 214, 28, 172);
    g.closePath();
    g.fill();
    g.beginPath();
    g.roundRect(10 - lip, 214, lip + 40, 9, 4);
    g.fill();
    g.fillStyle = P.seam;
    g.fillRect(10 - lip + 2, 214, lip + 36, 1.5);
    g.restore();
  }
  // Seams.
  g.strokeStyle = P.seam;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(300, 140);
  g.lineTo(300, 236);
  g.moveTo(420, 118);
  g.lineTo(420, 236);
  g.stroke();
  // The stereo lens glass at the front (the front lens itself is drawn per frame: its tell).
  g.fillStyle = P.glass;
  g.beginPath();
  g.roundRect(24, 146, 100, 44, 14);
  g.fill();
  g.fillStyle = P.lensDark;
  g.beginPath();
  g.arc(96, 168, 10, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = P.seam;
  g.lineWidth = 2;
  g.stroke();
  // The vent grille at the back.
  g.fillStyle = P.seam;
  for (let v = 0; v < 6; v++) {
    g.beginPath();
    g.roundRect(520, 146 + v * 10, 80, 5, 2);
    g.fill();
  }
  // The dust-bin window: the family swept inside, lit by the motor's warm glow (imu), drawn
  // at the hero's own size (redrawn bigger, never stretched).
  const wx = 140, wy = 134, ww = 140, wh = 78;
  g.fillStyle = P.glass;
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 16);
  g.fill();
  g.save();
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 16);
  g.clip();
  const inner = g.createRadialGradient(210, 196, 6, 210, 196, 80);
  inner.addColorStop(0, P.inner);
  inner.addColorStop(1, 'rgba(255,138,58,0)');
  g.globalAlpha = P.innerAlpha;
  g.fillStyle = inner;
  g.fillRect(wx, wy, ww, wh);
  g.globalAlpha = 1;
  const kk = (F.dustK * P.binKinK) / k;
  for (let m = 0; m < inside; m++) {
    g.save();
    if (kin !== null) {
      const who = BIN_KIN[m]!;
      const M = who === EndCell.Ma ? F.ending.ma : who === EndCell.Pa ? F.ending.pa : F.ending.kid;
      g.translate(wx + ww * (0.22 + m * 0.28), wy + wh * P.kinFloorK - F.coreR * M.sy * kk);
      g.scale(kk, kk);
      bakeKin(g, who, kin[m]!);
    } else {
      g.translate(wx + ww * (0.22 + m * 0.28), wy + wh * (0.62 - (m % 2) * 0.08));
      g.scale(kk, kk);
      bakeDustball(g, 0, 0, 20, list);
    }
    g.restore();
  }
  g.restore();
  g.strokeStyle = P.glassGlint;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(160, 142);
  g.lineTo(190, 142);
  g.stroke();
  g.strokeStyle = P.seam;
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 16);
  g.stroke();
  // The LiDAR turret over the front third (its red scan slit is drawn per frame).
  const tg = g.createLinearGradient(160, 0, 250, 0);
  tg.addColorStop(0, P.shade);
  tg.addColorStop(0.4, P.body);
  tg.addColorStop(1, P.shade);
  g.fillStyle = tg;
  g.beginPath();
  g.roundRect(160, 66, 90, 38, 10);
  g.fill();
  g.fillStyle = P.top;
  g.beginPath();
  g.roundRect(166, 60, 78, 12, 6);
  g.fill();
  g.fillStyle = P.turretBand;
  g.fillRect(162, 74, 86, 12);
  g.restore();
}

// Batches 97+: the kit atlas (the last box shapes in felt). Cell ids and each cell's box, game px.
export const Kit = {
  Pin: 0, Wire: 1, Ring: 2, Web: 3,
  SparkStub: 4, SparkTip: 5, SparkTipTell: 6, VentFrame: 7, VentLouvre: 8, SnapFlat: 9, SnapEnd: 10,
  Grille: 11,
  Door: 12, Cable: 13, FrayDown: 14, FrayUp: 15, Plug: 16,
  IconNeedle: 17, IconLens: 18, IconShield: 19, IconPin: 20, IconWire: 21,
  PlugHead: 22,
  SlabPile: 23, SlabSlat: 24, SlabWood: 25, EdgeLit: 26, EdgeShade: 27, Nest: 28, NestLit: 29,
  Tuft: 30, TuftEmpty: 31, GaugeBack: 32, GaugeFill: 33, GaugeCrack: 34, CrackEdge: 35, Stitch: 36,
  StaticBack: 37, StaticFill: 38, HeatBack: 39, HeatFill: 40, HeatMark: 41,
  Gate: 42, PickLens: 43, PickShield: 44,
  LightCol: 45, LightSpot: 46, LightWedge: 47, Crumb: 48, GritWall: 49, BrushArm: 50, BrushHead: 51,
  Wisp: 52, Fibre: 53, SparkA: 54, SparkB: 55, SnapArc: 56, Strand: 57, Dart: 58, Snare: 59,
  Crack: 60, Backlight: 61, MuLens: 62, MuLensRed: 63, MuSlit: 64, MuIntake: 65, MuIntakeGlow: 66,
  MuClog: 67, MuGlint: 68,
  Mote: 69, Fleck: 70, Pip: 71, PipEmpty: 72, FlashOval: 73,
  VentWarn: 74, SuckL: 75, SuckR: 76,
} as const;
// Batch 107: a slab tile's size and the lip rows the tiles below it skip, px.
export const SLAB_W = 256;
export const SLAB_H = 128;
const SLAB_LIP = 48;
// Batch 105: the HUD weapon icon cell, px (drawn at 1x, centred on the HUD's icon spot).
export const ICON_CELL = 32;
const TRP = CONFIG.traps;
// Batch 104: the cable cell's width, px (the drawn cable is CONFIG.features.cableHalfW wide, plus fuzz).
export const CABLE_CELL_W = 10;
// The ring's radius: the barrier's old line (player core + 7).
const RING_R = CONFIG.player.coreR + 7;
const KIT_BOX: readonly (readonly [number, number])[] = [
  [32, 14], [32, 16], [RING_R * 2 + 10, RING_R * 2 + 10], [128, 16],
  // The trap pieces, at the old boxes' sizes (traps.ts draw).
  [TRP.sparkHalfW * 2 - 10, 5], [10, 6], [10, 6], [TRP.ventHalfW * 2, TRP.ventH], [TRP.ventHalfW * 2, TRP.ventH], [TRP.snapHalfW * 2 - 8, 4], [10, 4],
  // The duct grille, the hub's slot (rooms.ts skipVent: w x h/2).
  [CONFIG.skip.ventHalfW * 2, CONFIG.skip.ventH * 0.5],
  // Batch 104: a doorway (stretched to each door), a hanging cable the view's height (cropped to
  // each cable's length), its frayed cut ends (down, up), the hub's shortcut plug (60 x 20).
  [64, 84], [CABLE_CELL_W, CONFIG.view.height], [12, 12], [12, 12], [60, 20],
  // Batch 105: the HUD weapon icons (Needle, Lens, Thimble Shield, Safety Pin, Copper Wire).
  [32, 32], [32, 32], [32, 32], [32, 32], [32, 32],
  // Batch 106: a plug head (the hub's cable and power-cord plugs), stretched to 16 or 12 px.
  [16, 16],
  // Batch 107: slab tiles (pile, slat, wood), the lit and shaded edge strips, the nest (rest, lit).
  [256, 128], [256, 128], [256, 128], [6, 8], [6, 8], [96, 36], [96, 36],
  // Batch 108: the HUD: a health tuft and its empty socket, the Dust gauge (back with stitched
  // edges, fill, cracked part, the crack's edge, a heal stitch), the Static meter, Mu's Heat bar.
  [28, 28], [28, 28], [154, 14], [150, 10], [150, 10], [8, 14], [4, 14],
  [CONFIG.stat.barW + 4, CONFIG.stat.barH + 4], [CONFIG.stat.barW, CONFIG.stat.barH], [CONFIG.mu.barW + 4, CONFIG.mu.barH + 4], [CONFIG.mu.barW, CONFIG.mu.barH], [4, CONFIG.mu.barH + 6],
  // Batch 109: a fight gate (a curtain of matted lint, cropped from the top to the gate's height),
  // the Lens and the Thimble Shield lying on the floor.
  [CONFIG.eliteArena.gateW, CONFIG.view.height], [24, 24], [28, 28],
  // Batch 110: attack and effect shapes in felt and light, each stretched into the old shape's
  // own rect (tells and hit boxes unchanged): the Prism's light column, hot spot and beam wedge,
  // Mu's grit crumb, grit wall, brush arm and head, an air wisp, a lint fibre, two spark frames,
  // the snap tape's arc, hair strand and dart, the snare, a crack, the tape's backlight, and Mu's
  // lens (dark, red), scan slit, intake (shut, pulling, clogged) and glint.
  [32, 64], [64, 32], [64, 128], [8, 8], [16, 64], [6, 32], [20, 8],
  [32, 8], [4, 8], [36, CONFIG.traps.sparkReachUpPx + 4], [36, CONFIG.traps.sparkReachUpPx + 4], [CONFIG.traps.snapHalfW * 2, CONFIG.traps.snapReachUpPx], [10, 10], [10, 10], [32, 16],
  [16, 64], [32, 16], [16, 16], [16, 16], [8, 6], [26, 12], [26, 12],
  [26, 12], [24, 24],
  // Batch 111: a dust mote (pickup), a fleck, a Lens pip lit and empty, the mite's tell flash.
  [10, 10], [4, 4], [8, 8], [8, 8], [32, 20],
  // Batch 150 (post-jam: vents read as lift): a vent's red grille glow (tell and pull), and
  // one streak falling inward from each side while it pulls.
  [TRP.ventHalfW * 2, TRP.ventH], [12, 10], [12, 10],
];

// A soft warm glow under a thing on the floor, centred at (0, 0), half-width hw.
function floorGlow(g: Ctx2D, hw: number, hh: number): void {
  const K = F.kit;
  g.save();
  g.scale(1, hh / hw);
  const gl = g.createRadialGradient(0, 0, 1, 0, 0, hw);
  gl.addColorStop(0, `rgba(${K.glowRgb},${K.glowAlpha})`);
  gl.addColorStop(1, `rgba(${K.glowRgb},0)`);
  g.fillStyle = gl;
  g.fillRect(-hw, -hw, hw * 2, hw * 2);
  g.restore();
}

// Batch 97: the Safety Pin lying on its side, centred, 32 x 14: the coil at the left, the two
// wires, the clasp head at the right; steel lit from the upper left.
function bakePin(g: Ctx2D, glow = true): void {
  const St = F.kit.steel;
  if (glow) floorGlow(g, 16, 5);
  g.lineCap = 'round';
  // Lower wire (the bar), then the pin wire above it, crossing into the clasp.
  for (let pass = 0; pass < 2; pass++) {
    g.strokeStyle = pass === 0 ? St[0]! : St[1]!;
    g.lineWidth = pass === 0 ? 2.2 : 1.2;
    g.beginPath();
    g.moveTo(-11, 2.5);
    g.lineTo(9, 2.5);
    g.moveTo(-11, -1);
    g.lineTo(10, -2.6);
    g.stroke();
  }
  g.strokeStyle = St[2]!;
  g.lineWidth = 0.7;
  g.beginPath();
  g.moveTo(-9, 1.9);
  g.lineTo(5, 1.9);
  g.stroke();
  // The coil: one and a half turns.
  g.strokeStyle = St[0]!;
  g.lineWidth = 2.2;
  g.beginPath();
  g.ellipse(-12, 0.8, 3, 3.4, 0, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = St[1]!;
  g.lineWidth = 1.2;
  g.beginPath();
  g.ellipse(-12, 0.8, 3, 3.4, 0, Math.PI * 0.6, Math.PI * 2.3);
  g.stroke();
  g.strokeStyle = St[2]!;
  g.lineWidth = 0.7;
  g.beginPath();
  g.arc(-12.6, -0.4, 2.2, Math.PI * 1.05, Math.PI * 1.55);
  g.stroke();
  // The clasp head: a folded cap over both wire ends.
  const cap = g.createLinearGradient(8, -5, 14, 5);
  cap.addColorStop(0, St[2]!);
  cap.addColorStop(0.5, St[1]!);
  cap.addColorStop(1, St[0]!);
  g.fillStyle = cap;
  g.beginPath();
  g.roundRect(7.5, -5, 6.5, 9.5, 2.2);
  g.fill();
  g.strokeStyle = St[0]!;
  g.lineWidth = 0.6;
  g.stroke();
}

// Batch 97: the Copper Wire lying coiled, centred, 32 x 16: four loops, two loose tails.
function bakeWire(g: Ctx2D, glow = true): void {
  const Cu = F.kit.copper;
  if (glow) floorGlow(g, 16, 5);
  g.lineCap = 'round';
  for (let pass = 0; pass < 3; pass++) {
    g.strokeStyle = Cu[pass]!;
    g.lineWidth = pass === 0 ? 2.4 : pass === 1 ? 1.4 : 0.6;
    g.beginPath();
    g.moveTo(-15, 5);
    g.quadraticCurveTo(-12, 4, -9, 3);
    for (let k = 0; k < 4; k++) {
      const cx = -6 + k * 4.5;
      if (pass === 2) g.moveTo(cx - 3.5, -2.5);
      g.ellipse(cx, 0, 4.2, 5, 0.25, pass === 2 ? Math.PI * 1.1 : 0, pass === 2 ? Math.PI * 1.5 : Math.PI * 2);
    }
    if (pass < 2) {
      g.moveTo(9, 3);
      g.quadraticCurveTo(12, 6, 15, 4);
    }
    g.stroke();
  }
}

// Batch 98: the Robe's barrier, centred: a halo of short charged wool fibres lying along the
// old ring's line, a faint glow inside, a few bright static glints. Lit from the upper left.
function bakeRing(g: Ctx2D, r: () => number): void {
  const K = F.kit;
  const R = RING_R;
  const gl = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R + 4);
  gl.addColorStop(0, `rgba(${K.ringGlowRgb},0)`);
  gl.addColorStop(0.75, `rgba(${K.ringGlowRgb},${K.ringGlowAlpha})`);
  gl.addColorStop(1, `rgba(${K.ringGlowRgb},0)`);
  g.fillStyle = gl;
  g.beginPath();
  g.arc(0, 0, R + 4, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  const la = F.lightAngle;
  for (let i = 0; i < K.ringStrokes; i++) {
    const a = r() * Math.PI * 2;
    const rr = R + (r() - 0.5) * 3;
    const len = 0.18 + r() * 0.22;
    const lit = Math.cos(a - la);
    g.strokeStyle = K.ringWool[lit > 0.4 ? 2 : lit > -0.3 ? 1 : 0]!;
    g.globalAlpha = 0.55 + r() * 0.4;
    g.lineWidth = 0.7 + r() * 0.6;
    const curl = (r() - 0.5) * 3;
    g.beginPath();
    g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    g.quadraticCurveTo(Math.cos(a + len / 2) * (rr + curl), Math.sin(a + len / 2) * (rr + curl), Math.cos(a + len) * rr, Math.sin(a + len) * rr);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.fillStyle = K.ringWool[2]!;
  for (let i = 0; i < 6; i++) {
    const a = r() * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * R, Math.sin(a) * R, 0.9, 0, Math.PI * 2);
    g.fill();
  }
}

// Batch 99: a cobweb sheet, centred, 128 x 16 (stretched over each web's box plus overhang):
// two anchor threads, crossing strands that sag, a faint film between, caught dust specks.
function bakeWeb(g: Ctx2D, r: () => number): void {
  const K = F.kit;
  const w = 128;
  const h = 16;
  const top = -h / 2 + K.webOverhangPx;
  const bot = h / 2 - K.webOverhangPx;
  g.fillStyle = `rgba(${K.silkRgb},${K.silkAlpha * 0.12})`;
  g.fillRect(-w / 2, top, w, bot - top);
  g.lineCap = 'round';
  g.strokeStyle = `rgba(${K.silkRgb},${K.silkAlpha})`;
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-w / 2, top);
  g.quadraticCurveTo(0, top + 1.5, w / 2, top);
  g.moveTo(-w / 2, bot);
  g.quadraticCurveTo(0, bot + 2.5, w / 2, bot);
  g.stroke();
  g.lineWidth = 0.55;
  // Strands from the top thread to anywhere below, at uneven angles, some broken short.
  for (let i = 0; i < 26; i++) {
    const d = -w / 2 + r() * w;
    const e = d + (r() - 0.5) * 34;
    const sag = 1 + r() * 2.5;
    const end = r() < 0.2 ? 0.45 + r() * 0.3 : 1;
    g.globalAlpha = 0.35 + r() * 0.5;
    g.beginPath();
    g.moveTo(d, top);
    g.quadraticCurveTo((d + e) / 2, top + (bot - top) * 0.5 * end + sag, d + (e - d) * end, top + (bot - top) * end);
    g.stroke();
  }
  // Loose threads hanging under the bottom one.
  for (let i = 0; i < 5; i++) {
    const d = -w / 2 + 8 + r() * (w - 16);
    g.globalAlpha = 0.4 + r() * 0.3;
    g.beginPath();
    g.moveTo(d, bot + 1);
    g.quadraticCurveTo(d + 1, bot + K.webOverhangPx * 0.6, d - 0.5, bot + K.webOverhangPx * 0.9);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < K.webSpecks; i++) {
    g.fillStyle = i % 2 === 0 ? F.dust.mid : F.dust.light;
    g.beginPath();
    g.arc(-w / 2 + 6 + r() * (w - 12), top + 1 + r() * (bot - top - 2), 0.8 + r() * 0.9, 0, Math.PI * 2);
    g.fill();
  }
}

// Batch 100: the trap pieces, each centred in its old box (w x h).
// A frayed wire's insulated stub lying on the floor, its cut end on the right.
function bakeSparkStub(g: Ctx2D, w: number, h: number): void {
  const I = F.kit.insulation;
  const gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
  gr.addColorStop(0, I[1]!);
  gr.addColorStop(1, I[0]!);
  g.fillStyle = gr;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, h / 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(-w / 2 + 3, -h / 2 + 1.2);
  g.lineTo(w / 2 - 3, -h / 2 + 1.2);
  g.stroke();
  // The cut ring of copper at its end.
  g.fillStyle = F.kit.copper[1]!;
  g.beginPath();
  g.ellipse(w / 2 - 1, 0, 1.2, h / 2 - 0.5, 0, 0, Math.PI * 2);
  g.fill();
}
// The bare copper strands fanning out of the cut end; hot (the tell) glows at the tips.
function bakeSparkTip(g: Ctx2D, w: number, h: number, hot: boolean): void {
  const Cu = F.kit.copper;
  if (hot) {
    const gl = g.createRadialGradient(w / 2 - 2, 0, 0.5, w / 2 - 2, 0, w * 0.8);
    gl.addColorStop(0, CONFIG.traps.colSparkTell);
    gl.addColorStop(1, 'rgba(255,210,122,0)');
    g.fillStyle = gl;
    g.fillRect(-w / 2, -h / 2, w, h);
  }
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const a = (k - 2) * 0.32;
    g.strokeStyle = hot ? (k % 2 ? CONFIG.traps.colSparkTell : Cu[2]!) : Cu[k % 3]!;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-w / 2, 0);
    g.quadraticCurveTo(0, a * 3, -w / 2 + Math.cos(a) * (w - 1), Math.sin(a) * (h / 2 - 0.5));
    g.stroke();
  }
}
// The vent's frame: a metal plate with a dark recess and two screws.
function bakeVentFrame(g: Ctx2D, w: number, h: number): void {
  const M = F.kit.ventMetal;
  const gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
  gr.addColorStop(0, M[2]!);
  gr.addColorStop(0.35, M[1]!);
  gr.addColorStop(1, M[0]!);
  g.fillStyle = gr;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, 2);
  g.fill();
  g.fillStyle = CONFIG.traps.colVentSlot;
  g.fillRect(-w / 2 + 5, -h / 2 + 2.5, w - 10, h - 5);
  g.fillStyle = M[2]!;
  for (const sx of [-w / 2 + 2.5, w / 2 - 2.5]) {
    g.beginPath();
    g.arc(sx, 0, 1, 0, Math.PI * 2);
    g.fill();
  }
}
// The louvres (drawn over the recess, rattled in the tell): slats lit on their top edge.
function bakeVentLouvre(g: Ctx2D, w: number, h: number): void {
  const M = F.kit.ventMetal;
  const T = CONFIG.traps;
  for (let k = 0; k < T.ventSlots; k++) {
    const x = -w / 2 + 6 + k * T.ventSlotGap;
    g.fillStyle = M[1]!;
    g.fillRect(x + 4, -h / 2 + 3, T.ventSlotGap - 4, h - 6);
    g.fillStyle = M[2]!;
    g.fillRect(x + 4, -h / 2 + 3, T.ventSlotGap - 4, 1);
  }
}
// The snap's tape lying flat: translucent, fibrous, a shine along it; the end piece lifts.
function bakeSnapTape(g: Ctx2D, w: number, h: number, r: () => number): void {
  const K = F.kit;
  g.fillStyle = `rgba(${K.tapeRgb},${K.tapeAlpha})`;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.fillStyle = 'rgba(120,110,90,0.35)';
  for (let i = 0; i < w / 4; i++) g.fillRect(-w / 2 + r() * w, -h / 2 + r() * h, 1.2, 0.6);
  g.fillStyle = CONFIG.traps.colTapeShine;
  g.globalAlpha = 0.6;
  g.fillRect(-w / 2 + 2, -h / 2 + 0.6, w - 4, 0.7);
  g.globalAlpha = 1;
}

// Batch 101: the duct grille, centred, w x h: a dark throat with warm air glowing up from
// inside, a metal rim, three bars lit from below (the only light here comes up the duct).
function bakeGrille(g: Ctx2D, w: number, h: number): void {
  const K = F.kit;
  const M = K.ventMetal;
  g.fillStyle = CONFIG.features.colVent;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, 3);
  g.fill();
  const gl = g.createLinearGradient(0, -h / 2, 0, h / 2);
  gl.addColorStop(0, `rgba(${K.grilleGlowRgb},0)`);
  gl.addColorStop(1, `rgba(${K.grilleGlowRgb},${K.grilleGlowAlpha})`);
  g.fillStyle = gl;
  g.fillRect(-w / 2 + 3, -h / 2 + 2, w - 6, h - 4);
  g.strokeStyle = M[1]!;
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 3);
  g.stroke();
  for (let k = 1; k < 4; k++) {
    const x = -w / 2 + (w * k) / 4;
    const bar = g.createLinearGradient(0, -h / 2, 0, h / 2);
    bar.addColorStop(0, M[0]!);
    bar.addColorStop(1, M[2]!);
    g.fillStyle = bar;
    g.fillRect(x - 1.5, -h / 2 + 1, 3, h - 2);
  }
}

// Batch 104: a doorway centred, w x h: a dark burrow mouth (arched top, inset so the rim's
// fibres fit the cell), deeper toward the top, a faint warm floor light at its foot, and a
// frayed felt rim lit from the upper left. Stretched to each door's rect.
function bakeDoor(g: Ctx2D, w: number, h: number, r: () => number): void {
  const K = F.kit;
  const i = K.doorInsetPx;
  const x0 = -w / 2 + i;
  const x1 = w / 2 - i;
  const y0 = -h / 2 + i;
  const y1 = h / 2;
  const ar = (x1 - x0) * 0.42;
  const mouth = (): void => {
    g.beginPath();
    g.moveTo(x0, y1);
    g.lineTo(x0, y0 + ar);
    g.quadraticCurveTo(x0, y0, x0 + ar, y0);
    g.lineTo(x1 - ar, y0);
    g.quadraticCurveTo(x1, y0, x1, y0 + ar);
    g.lineTo(x1, y1);
    g.closePath();
  };
  g.fillStyle = CONFIG.features.colDoorway;
  mouth();
  g.fill();
  const deep = g.createLinearGradient(0, y0, 0, y1);
  deep.addColorStop(0, 'rgba(0,0,0,0.55)');
  deep.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = deep;
  mouth();
  g.fill();
  const lit = g.createRadialGradient(0, y1, 1, 0, y1, (x1 - x0) * 0.75);
  lit.addColorStop(0, `rgba(${K.doorGlowRgb},${K.doorGlowAlpha})`);
  lit.addColorStop(1, `rgba(${K.doorGlowRgb},0)`);
  g.fillStyle = lit;
  mouth();
  g.fill();
  // The rim: a soft felt band along the edge, then short curled fibres across it, a few lit on
  // the upper left, most in the felt's mid and dark.
  const D = K.doorFelt;
  g.strokeStyle = D[0]!;
  g.globalAlpha = 0.85;
  g.lineWidth = i * 1.4;
  mouth();
  g.stroke();
  g.strokeStyle = D[1]!;
  g.globalAlpha = 0.45;
  g.lineWidth = i * 0.7;
  mouth();
  g.stroke();
  g.globalAlpha = 1;
  const per = 2 * (y1 - y0 - ar) + (x1 - x0 - 2 * ar) + Math.PI * ar;
  g.lineCap = 'round';
  for (let k = 0; k < K.doorFibres; k++) {
    let d = r() * per;
    let x: number;
    let y: number;
    let nx: number;
    let ny: number;
    const side = y1 - y0 - ar;
    if (d < side) {
      x = x0;
      y = y1 - d;
      nx = -1;
      ny = 0;
    } else if ((d -= side) < (Math.PI * ar) / 2) {
      const a = Math.PI + d / ar;
      x = x0 + ar + Math.cos(a) * ar;
      y = y0 + ar + Math.sin(a) * ar;
      nx = Math.cos(a);
      ny = Math.sin(a);
    } else if ((d -= (Math.PI * ar) / 2) < x1 - x0 - 2 * ar) {
      x = x0 + ar + d;
      y = y0;
      nx = 0;
      ny = -1;
    } else if ((d -= x1 - x0 - 2 * ar) < (Math.PI * ar) / 2) {
      const a = Math.PI * 1.5 + d / ar;
      x = x1 - ar + Math.cos(a) * ar;
      y = y0 + ar + Math.sin(a) * ar;
      nx = Math.cos(a);
      ny = Math.sin(a);
    } else {
      x = x1;
      y = y0 + ar + (d - (Math.PI * ar) / 2);
      nx = 1;
      ny = 0;
    }
    const light = -nx * 0.6 - ny * 0.8;
    const len = 1.5 + r() * r() * (i + 2);
    const t = (r() - 0.5) * 1.6;
    const lit = light > 0.3 && r() < K.doorLitShare;
    g.strokeStyle = lit ? D[2]! : r() < 0.55 ? D[1]! : D[0]!;
    g.globalAlpha = lit ? 0.7 : 0.45 + r() * 0.4;
    g.lineWidth = 0.4 + r() * 0.6;
    const ex = x + (nx - ny * t) * len;
    const ey = y + (ny + nx * t) * len;
    g.beginPath();
    g.moveTo(x - nx * len * 0.7, y - ny * len * 0.7);
    g.quadraticCurveTo(x + ny * t * 2, y - nx * t * 2, ex, ey);
    g.stroke();
  }
  g.globalAlpha = 1;
}

// Batch 104: a hanging cable, centred, w x h (top at -h/2): a felt-wrapped jacket lit from the
// left, a twist every few px, a little fuzz. Cropped from the top to each cable's length.
function bakeCable(g: Ctx2D, w: number, h: number, r: () => number): void {
  const K = F.kit;
  const C = K.cableJacket;
  const cw = CONFIG.features.cableHalfW;
  const jacket = g.createLinearGradient(-cw / 2, 0, cw / 2, 0);
  jacket.addColorStop(0, C[1]!);
  jacket.addColorStop(0.3, C[2]!);
  jacket.addColorStop(1, C[0]!);
  g.fillStyle = jacket;
  g.fillRect(-cw / 2, -h / 2, cw, h);
  g.strokeStyle = C[0]!;
  g.lineWidth = 0.8;
  g.globalAlpha = 0.6;
  for (let y = -h / 2; y < h / 2; y += K.cableTwistPx) {
    g.beginPath();
    g.moveTo(-cw / 2, y);
    g.lineTo(cw / 2, y + K.cableTwistPx * 0.6);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.lineCap = 'round';
  for (let k = 0; k < ((h / 6) | 0); k++) {
    const y = -h / 2 + r() * h;
    const sd = r() < 0.5 ? -1 : 1;
    g.strokeStyle = sd < 0 ? C[2]! : C[1]!;
    g.globalAlpha = 0.5;
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo((sd * cw) / 2, y);
    g.lineTo(sd * (cw / 2 + 0.8 + r() * (w / 2 - cw / 2 - 1)), y + (r() - 0.5) * 3);
    g.stroke();
  }
  g.globalAlpha = 1;
}

// Batch 104: a cut cable's frayed end centred, w x h, the jacket at the top and copper strands
// splaying down (up: flipped, the floor stub's end).
function bakeFray(g: Ctx2D, w: number, h: number, up: boolean, r: () => number): void {
  const K = F.kit;
  const C = K.cableJacket;
  const cw = CONFIG.features.cableHalfW;
  g.save();
  if (up) g.scale(1, -1);
  g.fillStyle = C[1]!;
  g.fillRect(-cw / 2, -h / 2, cw, h * 0.3);
  g.fillStyle = C[0]!;
  g.fillRect(-cw / 2, -h / 2 + h * 0.3 - 1, cw, 1.2);
  g.lineCap = 'round';
  const Q = K.copper;
  for (let k = 0; k < 9; k++) {
    const x = -cw / 2 + 0.8 + (k / 8) * (cw - 1.6);
    g.strokeStyle = Q[k % 3]!;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, -h / 2 + h * 0.3);
    g.quadraticCurveTo(x + (r() - 0.5) * 3, 0, x * 1.6 + (r() - 0.5) * 3, h / 2 - 1 - r() * 2);
    g.stroke();
  }
  g.restore();
}

// Batch 104: the hub's shortcut plug lying in the floor, centred, w x h: a moulded plastic
// body (lit from the upper left), grip ridges, two brass prongs, felt dust on its top.
function bakePlug(g: Ctx2D, w: number, h: number, r: () => number): void {
  const K = F.kit;
  const P = K.plugBody;
  const bw = w - 12;
  const x0 = -w / 2;
  const body = g.createLinearGradient(0, -h / 2, 0, h / 2);
  body.addColorStop(0, P[2]!);
  body.addColorStop(0.45, P[1]!);
  body.addColorStop(1, P[0]!);
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(x0, -h / 2, bw, h, 5);
  g.fill();
  g.strokeStyle = P[0]!;
  g.lineWidth = 1;
  for (let k = 0; k < 5; k++) {
    const x = x0 + 6 + k * 3.5;
    g.beginPath();
    g.moveTo(x, -h / 2 + 4);
    g.lineTo(x, h / 2 - 4);
    g.stroke();
  }
  // The face where the prongs leave the body.
  g.fillStyle = P[0]!;
  g.fillRect(x0 + bw - 3, -h / 2 + 2, 3, h - 4);
  const B = K.brass;
  for (let k = 0; k < 2; k++) {
    const y = (k === 0 ? -1 : 1) * h * 0.22;
    const pr = g.createLinearGradient(0, y - 2, 0, y + 2);
    pr.addColorStop(0, B[2]!);
    pr.addColorStop(1, B[0]!);
    g.fillStyle = pr;
    g.fillRect(x0 + bw, y - 1.8, 11, 3.6);
    g.fillStyle = B[1]!;
    g.fillRect(x0 + bw + 6, y - 0.6, 2, 1.2);
  }
  // Dust settled on its top edge (the room's felt).
  g.lineCap = 'round';
  const D = K.doorFelt;
  for (let k = 0; k < 22; k++) {
    const x = x0 + 2 + r() * (bw - 4);
    g.strokeStyle = D[1 + (k % 2)]!;
    g.globalAlpha = 0.6;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(x, -h / 2 + 0.6);
    g.lineTo(x + (r() - 0.5) * 4, -h / 2 + 0.6 - r() * 1.4);
    g.stroke();
  }
  g.globalAlpha = 1;
}

// Batch 107: a platform tile centred, w x h, its top the platform's top: a lit lip, the body
// darkening downward, then the texture: carpet pile loops, or wood grain with a knot. The
// texture wraps across the tile's width so tiles meet without a seam.
function bakeSlab(g: Ctx2D, w: number, h: number, id: number, r: () => number): void {
  const K = F.kit;
  const T = id === Kit.SlabPile ? K.pile : id === Kit.SlabSlat ? K.slat : K.wood;
  g.translate(-w / 2, -h / 2);
  const body = g.createLinearGradient(0, 0, 0, h);
  body.addColorStop(0, T[2]!);
  body.addColorStop(0.08, T[1]!);
  body.addColorStop(0.36, T[0]!);
  body.addColorStop(1, T[0]!);
  g.fillStyle = body;
  g.fillRect(0, 0, w, h);
  const wrap = (fn: (dx: number) => void): void => {
    fn(0);
    fn(-w);
    fn(w);
  };
  g.lineCap = 'round';
  if (id === Kit.SlabPile) {
    // Carpet pile: rows of small loops, lighter near the top.
    for (let k = 0; k < 900; k++) {
      const x = r() * w;
      const y = 3 + r() * (h - 3);
      const lit = Math.max(0, 1 - y / (h * 0.36));
      g.strokeStyle = lit > 0.85 ? T[3]! : lit > 0.4 ? T[2]! : T[2]!;
      g.globalAlpha = 0.16 + 0.4 * lit;
      g.lineWidth = 0.8;
      wrap((dx) => {
        g.beginPath();
        g.arc(x + dx, y, 1.6 + r() * 1.2, Math.PI, Math.PI * 2);
        g.stroke();
      });
    }
    g.globalAlpha = 1;
    // The lip: fibres standing up off the top, lit.
    for (let k = 0; k < 160; k++) {
      const x = r() * w;
      g.strokeStyle = k % 3 === 0 ? T[3]! : T[2]!;
      g.globalAlpha = 0.8;
      g.lineWidth = 0.7;
      const t = (r() - 0.5) * 2;
      wrap((dx) => {
        g.beginPath();
        g.moveTo(x + dx, 3);
        g.lineTo(x + dx + t, 0.5);
        g.stroke();
      });
    }
    g.globalAlpha = 1;
    g.fillStyle = T[3]!;
    g.fillRect(0, 2, w, 1.4);
  } else {
    // Wood: grain lines along the length, a knot, the lit top edge.
    for (let k = 0; k < 14; k++) {
      const y = 4 + r() * (h - 6);
      const ph = r() * Math.PI * 2;
      g.strokeStyle = k % 3 === 0 ? T[2]! : T[0]!;
      g.globalAlpha = 0.35;
      g.lineWidth = 0.8 + r() * 0.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const yy = y + Math.sin((x / w) * Math.PI * 2 * 2 + ph) * 1.5;
        if (x === 0) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      g.stroke();
    }
    const kx = w * (0.2 + r() * 0.6);
    g.strokeStyle = T[0]!;
    g.globalAlpha = 0.6;
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(kx, 9, 4, 2, 0, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = T[3]!;
    g.fillRect(0, 0, w, 2);
  }
}

// Batch 107: a platform's side edge, stretched to its height: lit on the left, shaded on the right.
function bakeEdge(g: Ctx2D, w: number, h: number, lit: boolean): void {
  const e = g.createLinearGradient(-w / 2, 0, w / 2, 0);
  if (lit) {
    e.addColorStop(0, 'rgba(255,230,200,0.22)');
    e.addColorStop(1, 'rgba(255,230,200,0)');
  } else {
    e.addColorStop(0, 'rgba(0,0,0,0)');
    e.addColorStop(1, 'rgba(0,0,0,0.5)');
  }
  g.fillStyle = e;
  g.fillRect(-w / 2, -h / 2, w, h);
}

// Batch 107: the lint nest centred, w x h (its foot on the cell's bottom 4 px up): a bowl of
// lint fibres round a shadowed hollow, two soft tufts at the rim; lit: warm glow and warm rims.
function bakeNest(g: Ctx2D, w: number, h: number, lit: boolean, r: () => number): void {
  const K = F.kit;
  const N = CONFIG.world;
  const L = K.nestLint;
  const foot = h / 2 - 4;
  if (lit) {
    // An oval glow that fades out inside the cell (no edge shows).
    g.save();
    g.scale(1, (h - 4) / w);
    const gl = g.createRadialGradient(0, 0, 2, 0, 0, w / 2 - 1);
    gl.addColorStop(0, `rgba(${K.nestGlowRgb},0.55)`);
    gl.addColorStop(1, `rgba(${K.nestGlowRgb},0)`);
    g.fillStyle = gl;
    g.fillRect(-w / 2, -w / 2, w, w);
    g.restore();
  }
  const cy = foot - N.nestBowlY;
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath();
  g.ellipse(0, foot, N.nestRx, 3, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = L[0]!;
  g.beginPath();
  g.ellipse(0, cy, N.nestRx - 2, N.nestRy - 1, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = K.nestHollow;
  g.beginPath();
  g.ellipse(0, foot - N.nestHollowY, N.nestRx * N.nestHollowKx, N.nestRy * N.nestHollowKy, 0, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  const la = F.lightAngle;
  for (let k = 0; k < K.nestFibres; k++) {
    const a = r() * Math.PI * 2;
    const rr = 0.72 + r() * 0.34;
    const x = Math.cos(a) * N.nestRx * rr;
    const y = cy + Math.sin(a) * N.nestRy * rr;
    if (Math.sin(a) < -0.2 && rr < 0.85) continue;
    const litK = Math.cos(a - la);
    g.strokeStyle = lit && litK > 0 ? `rgb(${K.nestGlowRgb})` : L[litK > 0.4 ? 2 : litK > -0.3 ? 1 : 0]!;
    g.globalAlpha = 0.5 + r() * 0.45;
    g.lineWidth = 0.6 + r() * 0.6;
    const len = 0.25 + r() * 0.3;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(Math.cos(a + len / 2) * N.nestRx * rr, cy + Math.sin(a + len / 2) * N.nestRy * rr - 2 * r(), Math.cos(a + len) * N.nestRx * rr, cy + Math.sin(a + len) * N.nestRy * rr);
    g.stroke();
  }
  for (const sx of [-1, 1]) {
    const tx = sx * (N.nestRx - N.nestTuftIn);
    const ty = foot - N.nestTuftY;
    for (let k = 0; k < 50; k++) {
      const a = r() * Math.PI * 2;
      const rr = N.nestTuftR * (0.4 + r() * 0.7);
      const litK = Math.cos(a - la);
      g.strokeStyle = lit && litK > 0.2 ? `rgb(${K.nestGlowRgb})` : L[litK > 0.3 ? 2 : 1]!;
      g.globalAlpha = 0.55 + r() * 0.4;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(tx + Math.cos(a) * rr * 0.4, ty + Math.sin(a) * rr * 0.4);
      g.lineTo(tx + Math.cos(a + 0.4) * rr, ty + Math.sin(a + 0.4) * rr);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}

// Batch 108: HUD cells, centred, w x h. Felt and thread in the HUD's own colours: the tufts are
// little bursts of cream lint, the bars are felt strips with stitched edges, fills are fibre-
// textured and lit along the top, the cracked part is torn dark felt.
function bakeHud(g: Ctx2D, id: number, w: number, h: number, r: () => number): void {
  const W = CONFIG.world;
  const K = F.kit;
  g.lineCap = 'round';
  const strip = (col: string, alpha: number, rad: number): void => {
    g.globalAlpha = alpha;
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, rad);
    g.fill();
    g.globalAlpha = 1;
  };
  const fibres = (n: number, cols: readonly string[], a: number): void => {
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + r() * w;
      const y = -h / 2 + 1 + r() * (h - 2);
      g.strokeStyle = cols[k % cols.length]!;
      g.globalAlpha = a * (0.6 + r() * 0.4);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 2 + r() * 4, y + (r() - 0.5) * 1.6);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const stitches = (col: string): void => {
    g.strokeStyle = col;
    g.lineWidth = 0.9;
    g.globalAlpha = 0.7;
    for (let x = -w / 2 + 4; x < w / 2 - 4; x += 6) {
      g.beginPath();
      g.moveTo(x, -h / 2 + 1.2);
      g.lineTo(x + 3, -h / 2 + 1.2);
      g.moveTo(x, h / 2 - 1.2);
      g.lineTo(x + 3, h / 2 - 1.2);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  if (id === Kit.Tuft || id === Kit.TuftEmpty) {
    const R = 11;
    const full = id === Kit.Tuft;
    if (full) {
      const core = g.createRadialGradient(-3, -3, 1, 0, 0, R);
      core.addColorStop(0, '#fffaf0');
      core.addColorStop(0.6, W.colHudTuft);
      core.addColorStop(1, K.hudTuftShade);
      g.fillStyle = core;
      g.beginPath();
      g.arc(0, 0, R - 3, 0, Math.PI * 2);
      g.fill();
    }
    const la = F.lightAngle;
    for (let k = 0; k < (full ? 120 : 70); k++) {
      const a = r() * Math.PI * 2;
      const r0 = R - 4 + r() * 2;
      const r1 = R - 1 + r() * 3;
      const lit = Math.cos(a - la);
      g.strokeStyle = full ? (lit > 0.3 ? '#fffaf0' : lit > -0.4 ? W.colHudTuft : K.hudTuftShade) : W.colHudTuft;
      g.globalAlpha = full ? 0.6 + r() * 0.4 : 0.2 + r() * 0.15;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a + 0.12) * r1, Math.sin(a + 0.12) * r1);
      g.stroke();
    }
    g.globalAlpha = 1;
    if (!full) {
      g.strokeStyle = W.colHudEmpty;
      g.lineWidth = 1.2;
      g.setLineDash([2, 2]);
      g.beginPath();
      g.arc(0, 0, R - 2, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
  } else if (id === Kit.GaugeBack || id === Kit.StaticBack || id === Kit.HeatBack) {
    strip(K.hudFelt, 0.82, h / 2);
    fibres(w, ['#3b3029', '#4a3d34'], 0.6);
    stitches(id === Kit.HeatBack ? K.hudHeatThread : K.hudThread);
  } else if (id === Kit.GaugeFill || id === Kit.StaticFill || id === Kit.HeatFill) {
    const base = id === Kit.GaugeFill ? W.colHudDust : id === Kit.StaticFill ? CONFIG.stat.colBar : CONFIG.mu.colHeat;
    const fg = g.createLinearGradient(0, -h / 2, 0, h / 2);
    fg.addColorStop(0, '#fff8ea');
    fg.addColorStop(0.3, base);
    fg.addColorStop(1, K.hudFillShade);
    g.fillStyle = fg;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = base;
    g.globalAlpha = 0.5;
    g.fillRect(-w / 2, -h / 2 + 1, w, h - 2);
    g.globalAlpha = 1;
    fibres(w * 1.4, ['#fff8ea', base, K.hudFillShade], 0.55);
  } else if (id === Kit.GaugeCrack) {
    strip(K.hudTorn, 0.9, 0);
    fibres(w, ['#1a120e', '#3a2c22'], 0.8);
  } else if (id === Kit.CrackEdge) {
    // The crack's line down the gauge (the Remnant's path), with frayed fibres either side.
    const c = CONFIG.remnant.crackPath;
    g.strokeStyle = CONFIG.remnant.colCrackLine;
    g.lineWidth = CONFIG.remnant.crackLineW;
    g.beginPath();
    g.moveTo(c[0]!, -h / 2 + 2 + c[1]!);
    for (let k = 2; k < c.length; k += 2) g.lineTo(c[k]!, -h / 2 + 2 + c[k + 1]!);
    g.stroke();
    fibres(8, [CONFIG.remnant.colCrackLine], 0.6);
  } else if (id === Kit.Stitch || id === Kit.HeatMark) {
    // A cross-stitch across the bar: a heal mark, or a phase floor on the Heat bar.
    g.strokeStyle = id === Kit.Stitch ? K.hudThread : CONFIG.mu.colHeatFloor;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-w / 2 + 0.5, -h / 2 + 1);
    g.lineTo(w / 2 - 0.5, h / 2 - 1);
    g.moveTo(w / 2 - 0.5, -h / 2 + 1);
    g.lineTo(-w / 2 + 0.5, h / 2 - 1);
    g.stroke();
  }
}

// Batch 110: an effect cell centred, w x h. Light is soft-edged glow, debris is felt and lint,
// Mu's parts are glass, plastic and lit LEDs, all in the old shapes' own colours.
function bakeFx(g: Ctx2D, id: number, w: number, h: number, r: () => number): void {
  const K = F.kit;
  const P = CONFIG.prism;
  const U = CONFIG.mu;
  const TR = CONFIG.traps;
  const C = CONFIG.coldOpen;
  g.lineCap = 'round';
  const glowRect = (rgb: string, a: number): void => {
    const gx = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    gx.addColorStop(0, `rgba(${rgb},0)`);
    gx.addColorStop(0.5, `rgba(${rgb},${a})`);
    gx.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gx;
    g.fillRect(-w / 2, -h / 2, w, h);
  };
  const oval = (rgb: string, a: number, rx: number, ry: number): void => {
    g.save();
    g.scale(1, ry / rx);
    const og = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    og.addColorStop(0, `rgba(${rgb},${a})`);
    og.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = og;
    g.fillRect(-rx, -rx, rx * 2, rx * 2);
    g.restore();
  };
  const fibre = (x: number, y: number, len: number, a: number, col: string, wd: number): void => {
    g.strokeStyle = col;
    g.lineWidth = wd;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.5) * len * 0.5, y + Math.sin(a + 0.5) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  };
  if (id === Kit.LightCol) {
    // The split beam is its hit width: solid light to within a tenth of each edge, a white core.
    const gx = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    gx.addColorStop(0, `rgba(${K.fxLightRgb},0)`);
    gx.addColorStop(0.1, `rgba(${K.fxLightRgb},1)`);
    gx.addColorStop(0.9, `rgba(${K.fxLightRgb},1)`);
    gx.addColorStop(1, `rgba(${K.fxLightRgb},0)`);
    g.fillStyle = gx;
    g.fillRect(-w / 2, -h / 2, w, h);
    glowRect('255,255,255', 0.55);
  } else if (id === Kit.LightSpot) {
    // The hot spot: a solid oval to its edges' last tenth.
    g.save();
    g.scale(1, h / w);
    const og = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    og.addColorStop(0, 'rgba(255,255,255,1)');
    og.addColorStop(0.35, `rgba(${K.fxLightRgb},1)`);
    og.addColorStop(0.9, `rgba(${K.fxLightRgb},0.95)`);
    og.addColorStop(1, `rgba(${K.fxLightRgb},0)`);
    g.fillStyle = og;
    g.fillRect(-w / 2, -w / 2, w, w);
    g.restore();
  } else if (id === Kit.LightWedge) {
    // Narrow at the apex (the old 6 px), as wide as the cell at the spot; soft sides.
    const tw = 6 / (P.spotW / 2);
    for (let k = 4; k >= 0; k--) {
      const sp = k * 0.06;
      g.fillStyle = `rgba(${K.fxLightRgb},${0.22 + (4 - k) * 0.18})`;
      g.beginPath();
      g.moveTo((-tw / 2 - sp * 0.3) * w, -h / 2);
      g.lineTo((tw / 2 + sp * 0.3) * w, -h / 2);
      g.lineTo((0.5 + sp) * w * 0.92, h / 2);
      g.lineTo((-0.5 - sp) * w * 0.92, h / 2);
      g.closePath();
      g.fill();
    }
  } else if (id === Kit.Crumb) {
    g.fillStyle = U.colGrit;
    g.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const rr = (w / 2 - 1) * (0.7 + r() * 0.3);
      if (k === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(-1, 0, 3, 2);
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.fillRect(-2, -2, 2, 1);
  } else if (id === Kit.GritWall) {
    glowRect('201,194,180', 0.35);
    for (let k = 0; k < 90; k++) {
      const y = -h / 2 + Math.pow(r(), 0.6) * h;
      const x = (r() - 0.5) * w * 0.9;
      g.fillStyle = k % 3 === 0 ? '#f0e8da' : U.colSpot;
      g.globalAlpha = 0.6 + r() * 0.4;
      g.beginPath();
      g.arc(x, y, 0.6 + r() * 1.3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  } else if (id === Kit.BrushArm) {
    const ag = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    ag.addColorStop(0, '#5a6068');
    ag.addColorStop(0.4, C.colWheel);
    ag.addColorStop(1, '#0e1012');
    g.fillStyle = ag;
    g.beginPath();
    g.roundRect(-w / 2 + 1, -h / 2, w - 2, h, 2);
    g.fill();
  } else if (id === Kit.BrushHead) {
    for (let k = 0; k < 40; k++) {
      const x = (r() - 0.5) * (w - 2);
      g.strokeStyle = k % 3 === 0 ? '#8a9098' : C.colWheel;
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(x * 0.3, h / 2 - 1);
      g.lineTo(x, -h / 2 + 1 + r() * 2);
      g.stroke();
    }
  } else if (id === Kit.Wisp) {
    oval('250,250,255', 0.85, w / 2, h / 2);
  } else if (id === Kit.VentWarn) {
    g.fillStyle = TR.colVentWarn;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 2);
    g.fill();
  } else if (id === Kit.SuckL || id === Kit.SuckR) {
    const f = id === Kit.SuckL ? 1 : -1;
    g.strokeStyle = TR.colSuck;
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-f * (w / 2 - 1), -h / 2 + 1);
    g.lineTo(f * (w / 2 - 1), h / 2 - 1);
    g.stroke();
  } else if (id === Kit.Fibre) {
    fibre(0, h / 2 - 1, h - 2, -Math.PI / 2 + 0.2, TR.colFibre, 1);
  } else if (id === Kit.SparkA || id === Kit.SparkB) {
    // Three bolts as the old arcs (zig 7 px, four steps up the reach), glow under a white core.
    const ph = id === Kit.SparkA ? 0 : 1;
    const base = h / 2 - 2;
    for (const pass of [0, 1]) {
      g.strokeStyle = pass === 0 ? `rgba(191,232,255,0.35)` : '#ffffff';
      g.lineWidth = pass === 0 ? 4 : 1;
      for (let b = -1; b <= 1; b++) {
        g.beginPath();
        g.moveTo(b * 8, base);
        for (let k = 1; k <= 4; k++) g.lineTo(b * 8 + ((k + ph + b) & 1 ? 7 : -7), base - (k * TR.sparkReachUpPx) / 4);
        g.stroke();
      }
    }
  } else if (id === Kit.SnapArc) {
    // The tape's snap: the old half ring (outer reach, 6 px in), glossy tape with a shine.
    const tape = g.createLinearGradient(0, -h / 2, 0, h / 2);
    tape.addColorStop(0, 'rgba(250,246,232,0.95)');
    tape.addColorStop(1, TR.colTape);
    g.fillStyle = tape;
    g.beginPath();
    g.ellipse(0, h / 2, w / 2, h, 0, Math.PI, 0);
    g.lineTo(w / 2 - 6, h / 2);
    g.ellipse(0, h / 2, w / 2 - 6, h - 8, 0, 0, Math.PI, true);
    g.fill();
    g.strokeStyle = TR.colTapeShine;
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(0, h / 2, w / 2 - 2, h - 3, 0, Math.PI * 1.15, Math.PI * 1.6);
    g.stroke();
  } else if (id === Kit.Strand || id === Kit.Dart) {
    const col = id === Kit.Strand ? CONFIG.hairball.colStrand : CONFIG.elite.colDart;
    for (let k = 0; k < 9; k++) fibre((r() - 0.5) * 4, (r() - 0.5) * 4, 3 + r() * 2, r() * Math.PI * 2, col, 0.8);
    g.fillStyle = col;
    g.beginPath();
    g.arc(0, 0, id === Kit.Dart ? 2.4 : 1.8, 0, Math.PI * 2);
    g.fill();
  } else if (id === Kit.Snare) {
    for (let k = 0; k < 10; k++) {
      const t = (r() - 0.5) * 3;
      g.strokeStyle = CONFIG.hairball.colSnare;
      g.lineWidth = 0.8 + r() * 0.6;
      g.beginPath();
      if (k % 2 === 0) {
        g.moveTo(-w / 2, -h / 2 + t);
        g.quadraticCurveTo(0, t * 2, w / 2, h / 2 + t);
      } else {
        g.moveTo(-w / 2, h / 2 + t);
        g.quadraticCurveTo(0, t * 2, w / 2, -h / 2 + t);
      }
      g.stroke();
    }
  } else if (id === Kit.Crack) {
    g.fillStyle = CONFIG.crack.col;
    g.beginPath();
    g.moveTo(-w / 2 + 2, h / 2);
    for (let y = h / 2; y > -h / 2; y -= 6) g.lineTo(-w / 2 + 1 + r() * 3, y);
    g.lineTo(0, -h / 2);
    for (let y = -h / 2; y < h / 2; y += 6) g.lineTo(w / 2 - 1 - r() * 3, y);
    g.lineTo(w / 2 - 2, h / 2);
    g.closePath();
    g.fill();
    for (let k = 0; k < 14; k++) fibre((r() < 0.5 ? -1 : 1) * (w / 2 - 2), -h / 2 + r() * h, 2 + r() * 2, r() * Math.PI * 2, '#5a4a3e', 0.6);
  } else if (id === Kit.Backlight) {
    oval('255,236,200', 1, w / 2, h / 2);
    g.globalAlpha = 0.55;
    g.fillStyle = 'rgba(255,236,200,0.5)';
    g.fillRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 4);
    g.globalAlpha = 1;
  } else if (id === Kit.MuLens || id === Kit.MuLensRed) {
    const R = w / 2 - 2;
    if (id === Kit.MuLensRed) oval('255,59,48', 0.6, w / 2, w / 2);
    const lg = g.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, R);
    lg.addColorStop(0, id === Kit.MuLensRed ? '#ffb0a8' : '#6a7480');
    lg.addColorStop(0.5, id === Kit.MuLensRed ? C.colLensTell : C.colLens);
    lg.addColorStop(1, '#05070a');
    g.fillStyle = lg;
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath();
    g.arc(-R * 0.35, -R * 0.35, R * 0.22, 0, Math.PI * 2);
    g.fill();
  } else if (id === Kit.MuSlit) {
    // A lit LED slit as bright as the old bar: solid red core, hot centre line, a soft halo.
    oval('255,59,48', 0.8, w / 2, h / 2);
    g.fillStyle = CONFIG.coldOpen.colScan;
    g.beginPath();
    g.roundRect(-w / 2 + 0.5, -h / 2 + 1, w - 1, h - 2, 1.5);
    g.fill();
    g.fillStyle = '#ffd0cc';
    g.fillRect(-w / 2 + 2, -0.5, w - 4, 1);
  } else if (id === Kit.MuIntake || id === Kit.MuIntakeGlow || id === Kit.MuClog) {
    const mg = g.createLinearGradient(0, -h / 2, 0, h / 2);
    mg.addColorStop(0, '#050506');
    mg.addColorStop(1, U.colIntake);
    g.fillStyle = mg;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 3);
    g.fill();
    if (id === Kit.MuIntakeGlow) {
      g.fillStyle = U.colIntakeGlow;
      g.beginPath();
      g.roundRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 2);
      g.fill();
      oval('255,200,190', 0.9, w / 2 - 4, h / 2 - 3);
    }
    if (id === Kit.MuClog) {
      for (let k = 0; k < 40; k++) fibre((r() - 0.5) * (w - 4), (r() - 0.5) * (h - 4), 3 + r() * 3, r() * Math.PI * 2, k % 2 ? U.colPlug : '#e0d4c2', 0.9);
    }
    g.strokeStyle = '#737b84';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(-w / 2 + 0.5, -h / 2 + 0.5, w - 1, h - 1, 3);
    g.stroke();
  } else if (id === Kit.Mote) {
    // A warm puff of dust with a lit core.
    oval('242,223,184', 0.5, w / 2, h / 2);
    for (let k = 0; k < 24; k++) fibre((r() - 0.5) * 2, (r() - 0.5) * 2, 2 + r() * 2.5, r() * Math.PI * 2, k % 2 ? CONFIG.world.colMote : '#fff8ea', 0.6);
    g.fillStyle = '#fff8ea';
    g.beginPath();
    g.arc(0, 0, 1.6, 0, Math.PI * 2);
    g.fill();
  } else if (id === Kit.Fleck) {
    oval('255,242,216', 1, w / 2, h / 2);
  } else if (id === Kit.Pip || id === Kit.PipEmpty) {
    const lit = id === Kit.Pip;
    if (lit) oval('255,233,168', 0.6, w / 2, h / 2);
    const pg = g.createRadialGradient(-1, -1, 0.3, 0, 0, w / 2 - 1);
    pg.addColorStop(0, lit ? '#fffbe8' : 'rgba(255,233,168,0.35)');
    pg.addColorStop(1, lit ? CONFIG.lens.colPip : 'rgba(255,233,168,0.12)');
    g.fillStyle = pg;
    g.beginPath();
    g.arc(0, 0, w / 2 - 1.5, 0, Math.PI * 2);
    g.fill();
  } else if (id === Kit.FlashOval) {
    // The tell's closing flash: a white bloom over the body's oval.
    g.save();
    g.scale(1, h / w);
    const fg = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    fg.addColorStop(0, 'rgba(255,255,255,1)');
    fg.addColorStop(0.75, 'rgba(255,255,255,0.9)');
    fg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fg;
    g.fillRect(-w / 2, -w / 2, w, w);
    g.restore();
  } else if (id === Kit.MuGlint) {
    oval('255,255,255', 0.5, w / 4, w / 4);
    for (const [sx, sy] of [[w / 2, 1.2], [1.2, w / 2]] as const) {
      g.save();
      g.scale(sx / (w / 2), sy / (w / 2));
      const sg = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      sg.addColorStop(0, 'rgba(255,255,255,1)');
      sg.addColorStop(0.7, 'rgba(255,255,255,0.9)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg;
      g.fillRect(-w / 2, -w / 2, w, w);
      g.restore();
    }
  }
}

// Batch 109: a fight gate centred, w x h (top at the ceiling): a curtain of matted lint and hair
// hanging in strands, darker at its core, lit on the left, tangled knots, a ragged fringe at
// the bottom of the cell (cropped off for shorter gates; the floor hides the crop).
function bakeGate(g: Ctx2D, w: number, h: number, r: () => number): void {
  const K = F.kit;
  const G = K.gateLint;
  const body = g.createLinearGradient(-w / 2, 0, w / 2, 0);
  body.addColorStop(0, G[1]!);
  body.addColorStop(0.5, G[0]!);
  body.addColorStop(1, '#0b0807');
  g.fillStyle = body;
  g.fillRect(-w / 2 + 2, -h / 2, w - 4, h);
  g.lineCap = 'round';
  for (let k = 0; k < K.gateStrands; k++) {
    const x = -w / 2 + 1 + r() * (w - 2);
    const y = -h / 2 + r() * h;
    const len = 12 + r() * 40;
    const lit = x < -w / 6;
    g.strokeStyle = lit && r() < 0.5 ? G[2]! : r() < 0.5 ? G[1]! : G[0]!;
    g.globalAlpha = 0.45 + r() * 0.45;
    g.lineWidth = 0.6 + r() * 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (r() - 0.5) * 6, y + len / 2, x + (r() - 0.5) * 3, y + len);
    g.stroke();
  }
  for (let k = 0; k < h / 60; k++) {
    const y = -h / 2 + 20 + r() * (h - 40);
    g.fillStyle = G[1]!;
    g.globalAlpha = 0.7;
    g.beginPath();
    g.ellipse((r() - 0.5) * (w - 10), y, 4 + r() * 3, 3 + r() * 2, r(), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

// Batch 106: a plug head centred, w x h: moulded plastic lit from the upper left, a grip seam,
// the cord's strain relief at the bottom.
function bakePlugHead(g: Ctx2D, w: number, h: number): void {
  const P = F.hub.plugHead;
  const body = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  body.addColorStop(0, P[2]!);
  body.addColorStop(0.5, P[1]!);
  body.addColorStop(1, P[0]!);
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 4, 3);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 0.8;
  g.stroke();
  g.fillStyle = P[0]!;
  g.fillRect(-w / 2 + 4, -1, w - 8, 1);
  g.fillRect(-2, h / 2 - 3, 4, 3);
}

// Batch 105: a HUD weapon icon centred in its 32 x 32 cell: a soft dark felt patch behind it so
// it reads over any room, then the object lit from the upper left with a 1 px dark edge.
// patch false (batch 109): the same object lying in the room, with a pickup glint, no dark patch.
function bakeIcon(g: Ctx2D, id: number, patch = true): void {
  const K = F.kit;
  const H = CONFIG.lens;
  const pr = patch ? ICON_CELL / 2 : 12;
  const pg = g.createRadialGradient(0, 0, 2, 0, 0, pr);
  if (patch) {
    pg.addColorStop(0, `rgba(${K.iconPatchRgb},${K.iconPatchAlpha})`);
    pg.addColorStop(0.7, `rgba(${K.iconPatchRgb},${K.iconPatchAlpha * 0.6})`);
    pg.addColorStop(1, `rgba(${K.iconPatchRgb},0)`);
  } else {
    pg.addColorStop(0, `rgba(${K.glowRgb},${K.glowAlpha})`);
    pg.addColorStop(1, `rgba(${K.glowRgb},0)`);
  }
  g.fillStyle = pg;
  g.fillRect(-pr, -pr, pr * 2, pr * 2);
  if (!patch) g.scale(0.85, 0.85);
  g.save();
  g.shadowColor = K.iconEdge;
  g.shadowBlur = 1.5;
  g.lineCap = 'round';
  const St = K.steel;
  if (id === Kit.IconNeedle) {
    // A sewing needle corner to corner, the eye up right, a cream thread through it.
    g.rotate(-Math.PI / 4);
    const body = g.createLinearGradient(0, -1.6, 0, 1.6);
    body.addColorStop(0, St[2]!);
    body.addColorStop(0.5, St[1]!);
    body.addColorStop(1, St[0]!);
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(-14.5, 0);
    g.lineTo(9.5, -2.4);
    g.quadraticCurveTo(13.5, 0, 9.5, 2.4);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = St[2]!;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-10, -0.5);
    g.lineTo(6, -1.6);
    g.stroke();
    g.fillStyle = K.iconEdge;
    g.beginPath();
    g.ellipse(8.8, 0, 2.4, 0.8, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = H.colNeedle;
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(8.8, 0);
    g.bezierCurveTo(12, -6, 15, 3, 9.5, 8);
    g.stroke();
  } else if (id === Kit.IconLens) {
    // A round lens: pale glass, a steel rim, a bright glint on the upper left.
    const R = CONFIG.lens.iconR - 1.5;
    const glass = g.createRadialGradient(-3, -3, 1, 0, 0, R);
    glass.addColorStop(0, `rgba(${K.lensRgb},${K.lensAlpha[0]})`);
    glass.addColorStop(1, `rgba(${K.lensRgb},${K.lensAlpha[1]})`);
    g.fillStyle = glass;
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = St[0]!;
    g.lineWidth = 2.6;
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = H.colIcon;
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(0, 0, R, Math.PI * 0.9, Math.PI * 1.9);
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.globalAlpha = 0.85;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(0, 0, R * 0.62, Math.PI * 1.08, Math.PI * 1.42);
    g.stroke();
    g.globalAlpha = 1;
  } else if (id === Kit.IconShield) {
    // The Thimble Shield: a silver thimble, its dome dimpled, a rolled rim at the base.
    const sh = g.createLinearGradient(-10, -10, 10, 8);
    sh.addColorStop(0, St[2]!);
    sh.addColorStop(0.5, St[1]!);
    sh.addColorStop(1, St[0]!);
    g.fillStyle = sh;
    g.beginPath();
    g.moveTo(-10, 8);
    g.lineTo(-9, -3);
    g.quadraticCurveTo(-8, -11, 0, -11);
    g.quadraticCurveTo(8, -11, 9, -3);
    g.lineTo(10, 8);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = St[0]!;
    for (let row = 0; row < 3; row++) {
      for (let k = -2; k <= 2; k++) {
        const x = k * 3.4 + (row % 2) * 1.7;
        const y = -6 + row * 3.6;
        if (Math.abs(x) > 7 - (row === 0 ? 2 : 0)) continue;
        g.beginPath();
        g.arc(x, y, 0.9, 0, Math.PI * 2);
        g.fill();
      }
    }
    const rim = g.createLinearGradient(0, 4, 0, 9);
    rim.addColorStop(0, St[2]!);
    rim.addColorStop(1, St[0]!);
    g.fillStyle = rim;
    g.beginPath();
    g.roundRect(-11, 4.5, 22, 4.5, 2);
    g.fill();
  } else if (id === Kit.IconPin) {
    g.rotate(-0.5);
    g.scale(0.95, 0.95);
    bakePin(g, false);
  } else if (id === Kit.IconWire) {
    g.rotate(-0.35);
    g.scale(0.9, 0.9);
    bakeWire(g, false);
  }
  g.restore();
}

// Batch 93: the ending's atlas cells, in order (see FeltArt.bakeEnding).
export const EndCell = { Shaft: 0, Handle: 1, Broom: 2, Pool: 3, Mote: 4, Ma: 5, Pa: 6, Kid: 7 } as const;
// A family member's cell, game px (room for the fluff and each one's feature).
export const KIN_CELL = 60;
// Batch 103: the family in Mu's bin window, left to right as in the nest.
const BIN_KIN = [EndCell.Ma, EndCell.Kid, EndCell.Pa] as const;
export const BROOM_PAD = 8;

// A family member (EndCell.Ma, Pa or Kid) centred at (0, 0), game px: the hero's felt and light
// in the warm kin palette with its own strokes, proportions, eyes and one feature each, so the
// three are distinct in the hero's style rather than recolours of him (studio rule).
function bakeKin(g: Ctx2D, who: number, list: Stroke[]): void {
  const E = F.ending;
  const K = E.kin;
  const M = who === EndCell.Ma ? E.ma : who === EndCell.Pa ? E.pa : E.kid;
  g.save();
  g.scale(M.sx, M.sy);
  bakeDustball(g, 0, 0, 20, list, K, false);
  g.restore();
  const top = -F.fluffR * M.sy;
  g.lineCap = 'round';
  if (who === EndCell.Ma) {
    // A loose curl on her crown, lit from the upper left.
    g.strokeStyle = K.light;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-1, top + 6);
    g.bezierCurveTo(-6, top - 1, 4, top - 5, 3, top + 1);
    g.bezierCurveTo(2, top + 4, -2, top + 2, 0, top);
    g.stroke();
    g.strokeStyle = K.rim;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-4, top + 2);
    g.quadraticCurveTo(-3, top - 2, 1, top - 3);
    g.stroke();
  } else if (who === EndCell.Pa) {
    // A heavy fringe hanging over his eyes.
    for (let k = 0; k < 7; k++) {
      const x0 = -9 + k * 3;
      g.strokeStyle = k % 2 === 0 ? K.deep : K.mid;
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(x0, -F.coreR * M.sy - 2);
      g.quadraticCurveTo(x0 + 2, -5, x0 + 1 + (k - 3) * 0.6, -2.4);
      g.stroke();
    }
  } else {
    // Two tufts standing up off-centre, a child's cowlick.
    g.strokeStyle = K.light;
    g.lineWidth = 1.1;
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      g.moveTo(2 + k * 2, top + 4);
      g.quadraticCurveTo(3 + k * 4, top - 2, 6 + k * 3, top - 4 + k);
      g.stroke();
    }
  }
  const ey = -0.6 * M.sy * 2;
  for (let k = -1; k <= 1; k += 2) {
    const ex = k * M.eyeGap * M.sx;
    g.fillStyle = E.eye;
    g.beginPath();
    g.ellipse(ex, ey, M.eyeRx * M.sx * 1.2, M.eyeRy * M.sy * 1.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = F.glint;
    g.beginPath();
    g.arc(ex - M.eyeRx * M.sx * 0.35, ey - M.eyeRy * M.sy * 0.4, who === EndCell.Kid ? 0.9 : 0.6, 0, Math.PI * 2);
    g.fill();
    if (who === EndCell.Ma) {
      // Content in the light: a lid over the top half of each eye.
      g.fillStyle = E.lid;
      g.beginPath();
      g.ellipse(ex, ey - 0.4, M.eyeRx * M.sx * 1.35, M.eyeRy * M.sy * 0.75, 0, Math.PI, Math.PI * 2);
      g.fill();
    }
  }
}

// The sunbeam shaft tile, w x h game px: soft edges, brighter lower down, faint ray streaks.
function bakeShaft(g: Ctx2D, w: number, h: number, r: () => number): void {
  const E = F.ending;
  const hx = CONFIG.ending.sunHalfW;
  const soft = hx * E.sunSoft;
  const gx = g.createLinearGradient(0, 0, w, 0);
  const a = E.sunAlpha;
  gx.addColorStop(0, `rgba(${E.sunRgb},0)`);
  gx.addColorStop(soft / w, `rgba(${E.sunRgb},${a * 0.55})`);
  gx.addColorStop(0.5, `rgba(${E.sunRgb},${a})`);
  gx.addColorStop(1 - soft / w, `rgba(${E.sunRgb},${a * 0.55})`);
  gx.addColorStop(1, `rgba(${E.sunRgb},0)`);
  g.fillStyle = gx;
  g.fillRect(0, 0, w, h);
  const gy = g.createLinearGradient(0, 0, 0, h);
  gy.addColorStop(0, 'rgba(0,0,0,0.45)');
  gy.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = gy;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < E.rays; i++) {
    const x = soft + r() * (w - soft * 2);
    const rw = 4 + r() * 10;
    const ra = 0.05 + r() * 0.08;
    const gr = g.createLinearGradient(x - rw / 2, 0, x + rw / 2, 0);
    gr.addColorStop(0, `rgba(${E.sunRgb},0)`);
    gr.addColorStop(0.5, `rgba(${E.sunRgb},${ra})`);
    gr.addColorStop(1, `rgba(${E.sunRgb},0)`);
    g.fillStyle = gr;
    g.fillRect(x - rw / 2, 0, rw, h);
  }
}

// The broom head, w x h game px inside a pad: a fan of straws under a stitched band.
function bakeBroom(g: Ctx2D, w: number, h: number, r: () => number): void {
  const E = F.ending;
  const p = BROOM_PAD;
  const cx = p + w / 2;
  const bandY = p + h * 0.16;
  const topW = w * 0.5;
  g.lineCap = 'round';
  // Shadow side first, then the straws from back to front, lit from the left.
  for (let i = 0; i < E.straws; i++) {
    const u = r();
    const x0 = cx + (u - 0.5) * topW;
    const x1 = cx + (u - 0.5) * w * (0.92 + r() * 0.1);
    const y1 = p + h * (0.9 + r() * 0.1);
    const lit = 1 - u + (r() - 0.5) * 0.5;
    g.strokeStyle = E.straw[lit > 0.75 ? 2 : lit > 0.35 ? 1 : 0]!;
    g.lineWidth = 1 + r() * 1.2;
    g.globalAlpha = 0.85;
    g.beginPath();
    g.moveTo(x0, bandY);
    g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 6, (bandY + y1) / 2, x1, y1);
    g.stroke();
  }
  g.globalAlpha = 1;
  // The bound top: a tapered cap of straw, then two red stitch rows.
  g.fillStyle = E.straw[1]!;
  g.beginPath();
  g.moveTo(cx - topW * 0.35, p);
  g.lineTo(cx + topW * 0.35, p);
  g.lineTo(cx + topW / 2, bandY + 2);
  g.lineTo(cx - topW / 2, bandY + 2);
  g.closePath();
  g.fill();
  g.strokeStyle = E.band;
  g.lineWidth = 3;
  for (let k = 0; k < 2; k++) {
    const y = p + 5 + k * 7;
    const half = topW * (0.37 + k * 0.06);
    g.beginPath();
    g.moveTo(cx - half, y);
    g.lineTo(cx + half, y);
    g.stroke();
  }
  // Shade on the right, the far side from the light.
  const sh = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  sh.addColorStop(0.55, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = sh;
  g.fillRect(p, p, w, h);
  g.globalCompositeOperation = 'source-over';
}

// The handle tile, w x h game px: a round pole, lit on the left, with grain.
function bakeHandle(g: Ctx2D, w: number, h: number, r: () => number): void {
  const E = F.ending;
  const gx = g.createLinearGradient(0, 0, w, 0);
  gx.addColorStop(0, E.wood[0]!);
  gx.addColorStop(0.3, E.wood[1]!);
  gx.addColorStop(1, E.wood[0]!);
  g.fillStyle = gx;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = E.wood[0]!;
  g.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const x = 2 + r() * (w - 4);
    g.globalAlpha = 0.35;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + (r() - 0.5) * 2, h);
    g.stroke();
  }
  g.globalAlpha = 1;
}

export class FeltArt {
  // Sprite atlases (null until baked; the world draws box shapes until then).
  dust: Canvas2D | null = null;
  mites: Canvas2D | null = null;
  finish: Canvas2D | null = null;
  // The baked room and how many of its screens are done; the foreground strip per screen.
  roomId = -1;
  chunksDone = 0;
  chunks = 0;
  bakeSteps = 0;
  // The baked screens' cache ids for the current room (made on room start, never per frame).
  private ids: string[] = [];
  private readonly cache: BakeCache;
  private readonly list = strokes();
  private readonly dustCell = Math.ceil(F.fluffR * 2 * F.dustK * F.artScale) + 4;
  private readonly miteCellW = Math.ceil(F.mite.cellW * F.miteK * F.artScale);
  private readonly miteCellH = Math.ceil(F.mite.cellH * F.miteK * F.artScale);

  constructor(cache: BakeCache) {
    this.cache = cache;
  }

  // Under the loading card at boot: the dustball (20 health levels), the mite (2 faces x 3
  // crouch levels) and the documentary finish plate; the hairball family when switched on.
  bakeSprites(): void {
    if (F.hairArtOn) this.bakeHair();
    if (F.critters.on) this.bakeCritters();
    if (F.bits.on) this.bakeBits();
    if (F.mu.on) this.bakeMu();
    if (F.ending.on) this.bakeEnding();
    this.bakeKit();
    const c = this.dustCell;
    const k = F.dustK * F.artScale;
    this.dust = this.cache.add('felt.dust', c * 20, c, (g) => {
      for (let hp = 1; hp <= 20; hp++) {
        g.save();
        g.translate((hp - 1) * c + c / 2, c / 2);
        g.scale(k, k);
        bakeDustball(g, 0, 0, hp, this.list);
        g.restore();
      }
    });
    const mw = this.miteCellW;
    const mh = this.miteCellH;
    const mk = F.miteK * F.artScale;
    this.mites = this.cache.add('felt.mites', mw * 6, mh, (g) => {
      for (let i = 0; i < 6; i++) {
        g.save();
        g.translate(i * mw + mw / 2, mh - 2);
        g.scale(mk, mk);
        bakeMite(g, 0, 0, i < 3 ? 1 : -1, (i % 3) / 2, F.seed + 31 + i);
        g.restore();
      }
    });
    this.finish = this.cache.add('felt.finish', V.width, V.height, (g, w, h) => {
      const v = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, `rgba(0,0,0,${F.vignette})`);
      g.fillStyle = v;
      g.fillRect(0, 0, w, h);
      const r = rng(F.seed + 9);
      g.globalAlpha = F.grain;
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = r() < 0.5 ? '#000' : '#fff';
        g.fillRect(r() * w, r() * (h - 2), 1, 1);
      }
      g.globalAlpha = 1;
    });
  }

  // Batches 97+: the kit atlas (CONFIG.felt.kit), cells packed in rows; rects in game px.
  kit: Canvas2D | null = null;
  private readonly kitCell = new Float32Array(KIT_BOX.length * 4);

  bakeKit(): void {
    const S = F.artScale;
    const c = this.kitCell;
    // Rows are 256 px, or as wide as the widest cell (batch 108: the Heat bar).
    let rowW = 256;
    for (let id = 0; id < KIT_BOX.length; id++) if (KIT_BOX[id]![0] > rowW) rowW = KIT_BOX[id]![0];
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (let id = 0; id < KIT_BOX.length; id++) {
      const [bw, bh] = KIT_BOX[id]!;
      if (x + bw > rowW) {
        x = 0;
        y += rowH + 2;
        rowH = 0;
      }
      c[id * 4] = x;
      c[id * 4 + 1] = y;
      c[id * 4 + 2] = bw;
      c[id * 4 + 3] = bh;
      x += bw + 2;
      rowH = Math.max(rowH, bh);
    }
    this.kit = this.cache.add('felt.kit', Math.ceil(rowW * S), Math.ceil((y + rowH + 2) * S), (g) => {
      const r = rng(F.seed + 97);
      g.scale(S, S);
      for (let id = 0; id < KIT_BOX.length; id++) {
        g.save();
        g.beginPath();
        g.rect(c[id * 4]!, c[id * 4 + 1]!, c[id * 4 + 2]!, c[id * 4 + 3]!);
        g.clip();
        g.translate(c[id * 4]! + c[id * 4 + 2]! / 2, c[id * 4 + 1]! + c[id * 4 + 3]! / 2);
        if (id === Kit.Pin) bakePin(g);
        else if (id === Kit.Wire) bakeWire(g);
        else if (id === Kit.Ring) bakeRing(g, r);
        else if (id === Kit.Web) bakeWeb(g, r);
        else if (id === Kit.SparkStub) bakeSparkStub(g, c[id * 4 + 2]!, c[id * 4 + 3]!);
        else if (id === Kit.SparkTip || id === Kit.SparkTipTell) bakeSparkTip(g, c[id * 4 + 2]!, c[id * 4 + 3]!, id === Kit.SparkTipTell);
        else if (id === Kit.VentFrame) bakeVentFrame(g, c[id * 4 + 2]!, c[id * 4 + 3]!);
        else if (id === Kit.VentLouvre) bakeVentLouvre(g, c[id * 4 + 2]!, c[id * 4 + 3]!);
        else if (id === Kit.SnapFlat || id === Kit.SnapEnd) bakeSnapTape(g, c[id * 4 + 2]!, c[id * 4 + 3]!, r);
        else if (id === Kit.Grille) bakeGrille(g, c[id * 4 + 2]!, c[id * 4 + 3]!);
        else if (id === Kit.Door) bakeDoor(g, c[id * 4 + 2]!, c[id * 4 + 3]!, r);
        else if (id === Kit.Cable) bakeCable(g, c[id * 4 + 2]!, c[id * 4 + 3]!, r);
        else if (id === Kit.FrayDown || id === Kit.FrayUp) bakeFray(g, c[id * 4 + 2]!, c[id * 4 + 3]!, id === Kit.FrayUp, r);
        else if (id === Kit.Plug) bakePlug(g, c[id * 4 + 2]!, c[id * 4 + 3]!, r);
        else if (id === Kit.PlugHead) bakePlugHead(g, c[id * 4 + 2]!, c[id * 4 + 3]!);
        else if (id >= Kit.SlabPile && id <= Kit.SlabWood) bakeSlab(g, c[id * 4 + 2]!, c[id * 4 + 3]!, id, r);
        else if (id === Kit.EdgeLit || id === Kit.EdgeShade) bakeEdge(g, c[id * 4 + 2]!, c[id * 4 + 3]!, id === Kit.EdgeLit);
        else if (id === Kit.Nest || id === Kit.NestLit) bakeNest(g, c[id * 4 + 2]!, c[id * 4 + 3]!, id === Kit.NestLit, r);
        else if (id >= Kit.Tuft && id <= Kit.HeatMark) bakeHud(g, id, c[id * 4 + 2]!, c[id * 4 + 3]!, r);
        else if (id === Kit.Gate) bakeGate(g, c[id * 4 + 2]!, c[id * 4 + 3]!, r);
        else if (id >= Kit.LightCol) bakeFx(g, id, c[id * 4 + 2]!, c[id * 4 + 3]!, r);
        else if (id === Kit.PickLens) bakeIcon(g, Kit.IconLens, false);
        else if (id === Kit.PickShield) bakeIcon(g, Kit.IconShield, false);
        else if (id >= Kit.IconNeedle) bakeIcon(g, id);
        g.restore();
      }
    });
    setMuFx(this);
  }

  // @hot
  // Kit cell id centred at (x, y), its box scaled by k. Returns draw calls.
  drawKit(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, k: number): number {
    const a = this.kit;
    if (a === null) return 0;
    const c = this.kitCell;
    const S = F.artScale;
    const o = id * 4;
    const w = c[o + 2]! * k;
    const h = c[o + 3]! * k;
    ctx.drawImage(a, c[o]! * S, c[o + 1]! * S, c[o + 2]! * S, c[o + 3]! * S, x - w / 2, y - h / 2, w, h);
    return 1;
  }

  // Kit cell id stretched into a box (x, y top left, w x h). Returns draw calls.
  drawKitBox(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, w: number, h: number): number {
    const a = this.kit;
    if (a === null) return 0;
    const c = this.kitCell;
    const S = F.artScale;
    const o = id * 4;
    ctx.drawImage(a, c[o]! * S, c[o + 1]! * S, c[o + 2]! * S, c[o + 3]! * S, x, y, w, h);
    return 1;
  }

  // Batch 107: a platform (x, y top-left, w x h) in slab style id: tiles of the slab cell, the
  // first row with its lit lip, rows below from the flat body under it, then the lit and shaded edges.
  drawSlab(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, w: number, h: number): number {
    const a = this.kit;
    if (a === null) return 0;
    const c = this.kitCell;
    const S = F.artScale;
    const o = id * 4;
    const sx = c[o]! * S;
    const sy = c[o + 1]! * S;
    let calls = 0;
    for (let ox = 0; ox < w; ox += SLAB_W) {
      const cw = w - ox < SLAB_W ? w - ox : SLAB_W;
      const h0 = h < SLAB_H ? h : SLAB_H;
      ctx.drawImage(a, sx, sy, cw * S, h0 * S, x + ox, y, cw, h0);
      calls++;
      for (let oy = h0; oy < h; ) {
        const hh = h - oy < SLAB_H - SLAB_LIP ? h - oy : SLAB_H - SLAB_LIP;
        ctx.drawImage(a, sx, sy + SLAB_LIP * S, cw * S, hh * S, x + ox, y + oy, cw, hh);
        oy += hh;
        calls++;
      }
    }
    const ew = w < 12 ? w / 2 : 6;
    calls += this.drawKitBox(ctx, Kit.EdgeLit, x, y, ew, h);
    return calls + this.drawKitBox(ctx, Kit.EdgeShade, x + w - ew, y, ew, h);
  }

  // Batch 110: the Prism's beam: the cell's top centre at (ax, ay), its bottom centre at (bx, by),
  // its bottom width bw (the cell itself narrows toward the top). One drawImage.
  drawKitBeam(ctx: CanvasRenderingContext2D, id: number, ax: number, ay: number, bx: number, by: number, bw: number): number {
    const a = this.kit;
    if (a === null) return 0;
    const c = this.kitCell;
    const S = F.artScale;
    const o = id * 4;
    ctx.save();
    ctx.transform(bw, 0, bx - ax, by - ay, ax, ay);
    ctx.drawImage(a, c[o]! * S, c[o + 1]! * S, c[o + 2]! * S, c[o + 3]! * S, -0.5, 0, 1, 1);
    ctx.restore();
    return 1;
  }

  // Batch 110: kit cell id stretched along the segment (x0, y0) to (x1, y1), h thick.
  drawKitLine(ctx: CanvasRenderingContext2D, id: number, x0: number, y0: number, x1: number, y1: number, h: number): number {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return 0;
    ctx.save();
    ctx.transform(dx / len, dy / len, -dy / len, dx / len, x0, y0);
    const n = this.drawKitBox(ctx, id, 0, -h / 2, len, h);
    ctx.restore();
    return n;
  }

  // Batch 109: whether the room draws its shut gate as the felt curtain (World.drawRoom), so a
  // fight's box gate stays off.
  feltGate(room: RoomDef): boolean {
    return CONFIG.felt.kit.gateOn && CONFIG.felt.kit.slabOn && this.kit !== null && this.roomReady(room);
  }

  // Batch 108: part of kit cell id (sx, sy, sw, sh in the cell, game px) into a box. One drawImage.
  drawKitPart(ctx: CanvasRenderingContext2D, id: number, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number): number {
    const a = this.kit;
    if (a === null || sw <= 0 || w <= 0) return 0;
    const c = this.kitCell;
    const S = F.artScale;
    const o = id * 4;
    ctx.drawImage(a, (c[o]! + sx) * S, (c[o + 1]! + sy) * S, sw * S, sh * S, x, y, w, h);
    return 1;
  }

  // Batch 104: the top h px of kit cell id, unstretched, its top-left at (x, y) (a hanging
  // cable cropped to its length). Returns draw calls.
  // w: drawn width (default the cell's own; batch 106: the hub's thinner power cords).
  drawKitTop(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, h: number, w = 0): number {
    const a = this.kit;
    if (a === null || h <= 0) return 0;
    const c = this.kitCell;
    const S = F.artScale;
    const o = id * 4;
    const hh = h < c[o + 3]! ? h : c[o + 3]!;
    ctx.drawImage(a, c[o]! * S, c[o + 1]! * S, c[o + 2]! * S, hh * S, x, y, w > 0 ? w : c[o + 2]!, hh);
    return 1;
  }
  // @hot-end

  // Batch 93: the ending as one atlas under the loading card: the sunbeam shaft tile, the
  // broom handle tile (both stretched to the floor), the broom head, the floor pool, a mote
  // and the three family members. Cell rects are game px: x, y, w, h.
  ending: Canvas2D | null = null;
  readonly endCell = new Float32Array(8 * 4);

  bakeEnding(): void {
    const E = F.ending;
    const N = CONFIG.ending;
    const S = F.artScale;
    const c = this.endCell;
    const set = (id: number, x: number, y: number, w: number, h: number): void => {
      c[id * 4] = x;
      c[id * 4 + 1] = y;
      c[id * 4 + 2] = w;
      c[id * 4 + 3] = h;
    };
    const shaftW = N.sunHalfW * 2 * (1 + E.sunSoft);
    const poolW = N.sunHalfW * 2 * E.poolK;
    const th = E.shaftTileH;
    set(EndCell.Shaft, 0, 0, shaftW, th);
    set(EndCell.Handle, shaftW + 2, 0, N.handleW, th);
    const by = th + 2;
    set(EndCell.Broom, 0, by, N.broomW + BROOM_PAD * 2, N.broomH + BROOM_PAD * 2);
    const ry = by + N.broomH + BROOM_PAD * 2 + 2;
    set(EndCell.Pool, 0, ry, poolW, E.poolH * 2);
    set(EndCell.Mote, poolW + 2, ry, 8, 8);
    for (let k = 0; k < 3; k++) set(EndCell.Ma + k, poolW + 12 + k * (KIN_CELL + 2), ry, KIN_CELL, KIN_CELL);
    const w = Math.max(shaftW + N.handleW + 4, N.broomW + BROOM_PAD * 2, poolW + 12 + 3 * (KIN_CELL + 2));
    const h = ry + Math.max(KIN_CELL, E.poolH * 2) + 2;
    const kin = [strokes(F.seed + E.ma.seed), strokes(F.seed + E.pa.seed), strokes(F.seed + E.kid.seed)];
    this.ending = this.cache.add('felt.ending', Math.ceil(w * S), Math.ceil(h * S), (g) => {
      const r = rng(F.seed + 93);
      g.scale(S, S);
      g.save();
      g.beginPath();
      g.rect(0, 0, shaftW, th);
      g.clip();
      bakeShaft(g, shaftW, th, r);
      g.restore();
      g.save();
      g.translate(c[EndCell.Handle * 4]!, 0);
      bakeHandle(g, N.handleW, th, r);
      g.restore();
      g.save();
      g.translate(0, by);
      bakeBroom(g, N.broomW, N.broomH, r);
      g.restore();
      const pool = g.createRadialGradient(poolW / 2, ry + E.poolH, 1, poolW / 2, ry + E.poolH, poolW / 2);
      pool.addColorStop(0, `rgba(${E.sunRgb},${E.poolAlpha})`);
      pool.addColorStop(1, `rgba(${E.sunRgb},0)`);
      g.save();
      g.translate(0, ry + E.poolH);
      g.scale(1, (E.poolH * 2) / poolW);
      g.translate(0, -(ry + E.poolH));
      g.fillStyle = pool;
      g.fillRect(0, ry + E.poolH - poolW / 2, poolW, poolW);
      g.restore();
      const mx = poolW + 6;
      const my = ry + 4;
      const mote = g.createRadialGradient(mx, my, 0.2, mx, my, 4);
      mote.addColorStop(0, 'rgba(255,240,210,0.95)');
      mote.addColorStop(0.4, `rgba(${E.sunRgb},0.5)`);
      mote.addColorStop(1, `rgba(${E.sunRgb},0)`);
      g.fillStyle = mote;
      g.fillRect(poolW + 2, ry, 8, 8);
      for (let k = 0; k < 3; k++) {
        g.save();
        g.translate(c[(EndCell.Ma + k) * 4]! + KIN_CELL / 2, ry + KIN_CELL / 2);
        bakeKin(g, EndCell.Ma + k, kin[k]!);
        g.restore();
      }
    });
  }

  // @hot
  // Ending cell id stretched into the box (x, y top-left, w x h room px). Returns draw calls.
  drawEnd(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, w: number, h: number): number {
    const a = this.ending;
    if (a === null) return 0;
    const c = this.endCell;
    const S = F.artScale;
    const o = id * 4;
    ctx.drawImage(a, c[o]! * S, c[o + 1]! * S, c[o + 2]! * S, c[o + 3]! * S, x, y, w, h);
    return 1;
  }
  // @hot-end

  // Batch 70 (owner 2026-12-14: "do up all graphics and audio"): the hairball family as one
  // atlas, under the loading card. Row = kind (hairball, Elite, Matriarch), column = look
  // (rest, tell flash, hurt flash, dizzy); the flashes are tints baked in, so play only copies.
  hair: Canvas2D | null = null;
  readonly hairCell = [0, 0, 0];
  readonly hairR = [CONFIG.hairball.r, CONFIG.elite.r, CONFIG.matriarch.r];
  private hairY = [0, 0, 0];

  bakeHair(): void {
    const H = F.hair;
    const S = F.artScale;
    let h = 0;
    let w = 0;
    for (let k = 0; k < 3; k++) {
      // Room for the loose strands, the Elite's crown and the Matriarch's thimble.
      this.hairCell[k] = Math.ceil(this.hairR[k]! * H.cellK * 2 * S);
      this.hairY[k] = h;
      h += this.hairCell[k]!;
      w = Math.max(w, this.hairCell[k]! * 4);
    }
    const tints = [null, null, null, null] as (string | null)[];
    this.hair = this.cache.add('felt.hair', w, h, (g) => {
      for (let k = 0; k < 3; k++) {
        const c = this.hairCell[k]!;
        const look = k === 1 ? CONFIG.elite : k === 2 ? CONFIG.matriarch : CONFIG.hairball;
        tints[1] = look.colTellFlash;
        tints[2] = CONFIG.world.colDustCore;
        tints[3] = look.colDizzy;
        for (let v = 0; v < 4; v++) {
          const x0 = v * c;
          const y0 = this.hairY[k]!;
          g.save();
          g.beginPath();
          g.rect(x0, y0, c, c);
          g.clip();
          g.translate(x0 + c / 2, y0 + c / 2);
          g.scale(S, S);
          bakeHairball(g, 0, 0, this.hairR[k]!, k, F.seed + 51 + k);
          g.restore();
          const t = tints[v] ?? null;
          if (t === null) continue;
          g.save();
          g.globalCompositeOperation = 'source-atop';
          g.globalAlpha = H.tintK[v]!;
          g.fillStyle = t;
          g.fillRect(x0, y0, c, c);
          g.restore();
        }
      }
    });
  }

  // @hot
  // One hairball of kind k in look v, centred at (x, y), radii rx, ry in room px, turned by
  // spin (radians; rolling). Returns draw calls.
  drawHair(ctx: CanvasRenderingContext2D, k: number, v: number, x: number, y: number, rx: number, ry: number, spin: number): number {
    if (this.hair === null) return 0;
    const c = this.hairCell[k]!;
    const R = this.hairR[k]!;
    const half = (c / F.artScale) / 2;
    const sx = (rx / R) * F.hair.bodyK[k]!;
    const sy = (ry / R) * F.hair.bodyK[k]!;
    ctx.save();
    ctx.translate(x, y);
    if (spin !== 0) ctx.rotate(spin);
    ctx.drawImage(this.hair, v * c, this.hairY[k]!, c, c, -half * sx, -half * sy, 2 * half * sx, 2 * half * sy);
    ctx.restore();
    return 1;
  }
  // @hot-end

  // Batches 80-84: the creature atlas (silverfish, Static Flea, Roach Sentinel, the Warden and
  // his larvae, the Prism), one cell per look, packed in shelves; flashes are baked tints.
  crit: Canvas2D | null = null;
  // Per cell: atlas x, y, w, h (px); then box w, h, padding (box px).
  private readonly critCell = new Float32Array(CRIT_BOX.length * 4);
  private readonly critBox = new Float32Array(CRIT_BOX.length * 3);

  bakeCritters(): void {
    const S = F.artScale;
    const maxW = 1024;
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (let id = 0; id < CRIT_BOX.length; id++) {
      const ck = critK(id);
      const bw = CRIT_BOX[id]![0] * ck;
      const bh = CRIT_BOX[id]![1] * ck;
      const pad = CRIT_BOX[id]![2] * ck;
      const cw = Math.ceil((bw + 2 * pad) * S);
      const ch = Math.ceil((bh + 2 * pad) * S);
      if (x + cw > maxW) {
        x = 0;
        y += rowH;
        rowH = 0;
      }
      this.critCell.set([x, y, cw, ch], id * 4);
      this.critBox.set([bw, bh, pad], id * 3);
      x += cw;
      rowH = Math.max(rowH, ch);
    }
    const C = F.critters;
    const flashMite = CONFIG.world.colMiteFlash;
    const W = CONFIG.warden;
    this.crit = this.cache.add('felt.critters', maxW, y + rowH, (g) => {
      const cell = (id: number, fn: (r: () => number) => void, tint: string | null): void => {
        const o = id * 4;
        const cx = this.critCell[o]!;
        const cy = this.critCell[o + 1]!;
        const cw = this.critCell[o + 2]!;
        const ch = this.critCell[o + 3]!;
        const bh = this.critBox[id * 3 + 1]!;
        const pad = this.critBox[id * 3 + 2]!;
        g.save();
        g.beginPath();
        g.rect(cx, cy, cw, ch);
        g.clip();
        g.translate(cx + cw / 2, cy + (pad + bh) * S);
        g.scale(S * critK(id), S * critK(id));
        fn(rng(F.seed + 300 + (id >> 1) * 17));
        g.restore();
        if (tint === null) return;
        g.save();
        g.beginPath();
        g.rect(cx, cy, cw, ch);
        g.clip();
        g.globalCompositeOperation = 'source-atop';
        g.globalAlpha = C.flashK;
        g.fillStyle = tint;
        g.fillRect(cx, cy, cw, ch);
        g.restore();
      };
      cell(Crit.Fish, (r) => bakeSilverfish(g, r), null);
      cell(Crit.FishFlash, (r) => bakeSilverfish(g, r), flashMite);
      cell(Crit.Flea, (r) => bakeFlea(g, r, false), null);
      cell(Crit.FleaTell, (r) => bakeFlea(g, r, true), null);
      cell(Crit.FleaFlash, (r) => bakeFlea(g, r, true), flashMite);
      cell(Crit.Roach, (r) => bakeRoach(g, r), null);
      cell(Crit.RoachFlash, (r) => bakeRoach(g, r), flashMite);
      cell(Crit.RoachWings, () => bakeRoachWings(g), null);
      cell(Crit.Warden, (r) => bakeWarden(g, r), null);
      cell(Crit.WardenFlash, (r) => bakeWarden(g, r), W.colFlash);
      cell(Crit.LarvaAmbush, (r) => bakeLarva(g, r, W.colAmbush), null);
      cell(Crit.LarvaFlank, (r) => bakeLarva(g, r, W.colFlank), null);
      cell(Crit.LarvaShy, (r) => bakeLarva(g, r, W.colShy), null);
      cell(Crit.LarvaFlash, (r) => bakeLarva(g, r, W.colShy), W.colFlash);
      cell(Crit.LarvaCurled, (r) => bakeLarvaCurled(g, r), null);
      cell(Crit.Prism, () => bakePrism(g), null);
      cell(Crit.PrismGlint, () => bakePrism(g), CONFIG.prism.colGlint);
      cell(Crit.PrismShards, (r) => bakeShards(g, r), null);
    });
  }

  // @hot
  // Creature cell id stretched into its current box: centre x, feet at footY, w x h room px,
  // facing face (-1 mirrors). Returns draw calls.
  drawCrit(ctx: CanvasRenderingContext2D, id: number, x: number, footY: number, w: number, h: number, face: number): number {
    const a = this.crit;
    if (a === null) return 0;
    const o = id * 4;
    const b = id * 3;
    const bw = this.critBox[b]!;
    const bh = this.critBox[b + 1]!;
    const pad = this.critBox[b + 2]!;
    const kx = w / bw;
    const ky = h / bh;
    const dw = (bw + 2 * pad) * kx;
    const dh = (bh + 2 * pad) * ky;
    const top = footY - (bh + pad) * ky;
    if (face < 0) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(a, this.critCell[o]!, this.critCell[o + 1]!, this.critCell[o + 2]!, this.critCell[o + 3]!, -dw / 2, top, dw, dh);
      ctx.restore();
    } else ctx.drawImage(a, this.critCell[o]!, this.critCell[o + 1]!, this.critCell[o + 2]!, this.critCell[o + 3]!, x - dw / 2, top, dw, dh);
    return 1;
  }

  // The Prism on its base at (x, base), its apex leaned by lean px (the Sweep tell).
  drawPrism(ctx: CanvasRenderingContext2D, id: number, x: number, base: number, lean: number): number {
    const a = this.crit;
    if (a === null) return 0;
    const o = id * 4;
    const b = id * 3;
    const bw = this.critBox[b]!;
    const bh = this.critBox[b + 1]!;
    const pad = this.critBox[b + 2]!;
    ctx.save();
    ctx.translate(x, base);
    if (lean !== 0) ctx.transform(1, 0, -lean / bh, 1, 0, 0);
    ctx.drawImage(a, this.critCell[o]!, this.critCell[o + 1]!, this.critCell[o + 2]!, this.critCell[o + 3]!, -(bw / 2 + pad), -(bh + pad), bw + 2 * pad, bh + 2 * pad);
    ctx.restore();
    return 1;
  }
  // @hot-end

  // Batches 85-89: the small pieces (items, caches, the Remnant, bolts, orbs, hit puffs, tape,
  // Mu's wheel), one atlas in shelves; cell x, y, w, h (px) then box w, h (box px).
  bits: Canvas2D | null = null;
  private readonly bitCell = new Float32Array(BIT_BOX.length * 4);
  private readonly bitBox = new Float32Array(BIT_BOX.length * 2);

  bakeBits(): void {
    const S = F.artScale;
    const maxW = 512;
    let x = 0;
    let y = 0;
    let rowH = 0;
    for (let id = 0; id < BIT_BOX.length; id++) {
      const [bw, bh] = BIT_BOX[id]!;
      const cw = Math.ceil(bw * S);
      const ch = Math.ceil(bh * S);
      if (x + cw > maxW) {
        x = 0;
        y += rowH;
        rowH = 0;
      }
      this.bitCell.set([x, y, cw, ch], id * 4);
      this.bitBox.set([bw, bh], id * 2);
      x += cw;
      rowH = Math.max(rowH, ch);
    }
    this.bits = this.cache.add('felt.bits', maxW, y + rowH, (g) => {
      const cell = (id: number, fn: (r: () => number) => void, topLeft = false): void => {
        const o = id * 4;
        g.save();
        g.beginPath();
        g.rect(this.bitCell[o]!, this.bitCell[o + 1]!, this.bitCell[o + 2]!, this.bitCell[o + 3]!);
        g.clip();
        if (topLeft) g.translate(this.bitCell[o]!, this.bitCell[o + 1]!);
        else g.translate(this.bitCell[o]! + this.bitCell[o + 2]! / 2, this.bitCell[o + 1]! + this.bitCell[o + 3]! / 2);
        g.scale(S, S);
        fn(rng(F.seed + 700 + id * 13));
        g.restore();
      };
      for (let i = 0; i < ITEM_GAINS.length; i++) cell(i, (r) => bakeItem(g, ITEM_GAINS[i]!, r));
      cell(Bit.Cache, (r) => bakeCache(g, r));
      cell(Bit.Remnant, () => bakeRemnant(g, this.list));
      cell(Bit.Bolt, (r) => bakeGlow(g, 16, '#ffffff', F.bits.boltRgb, false, r));
      cell(Bit.BigBolt, (r) => bakeGlow(g, 26, '#ffffff', F.bits.boltRgb, false, r));
      cell(Bit.Orb, (r) => bakeGlow(g, 18, '#ffffff', F.bits.orbRgb, true, r));
      cell(Bit.Puff, (r) => bakePuff(g, r));
      cell(Bit.Tape, (r) => bakeTape(g, r), true);
      cell(Bit.Wheel, () => bakeWheel(g));
    });
    const o = Bit.Wheel * 4;
    setMuWheel(this.bits, this.bitCell[o]!, this.bitCell[o + 1]!, this.bitCell[o + 2]!, this.bitBox[Bit.Wheel * 2]!);
  }

  // @hot
  // Bit cell id centred at (x, y), scaled by k. Returns draw calls.
  drawBit(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, k: number): number {
    const a = this.bits;
    if (a === null) return 0;
    const o = id * 4;
    const w = this.bitBox[id * 2]! * k;
    const h = this.bitBox[id * 2 + 1]! * k;
    ctx.drawImage(a, this.bitCell[o]!, this.bitCell[o + 1]!, this.bitCell[o + 2]!, this.bitCell[o + 3]!, x - w / 2, y - h / 2, w, h);
    return 1;
  }
  // An item lying in the world (gain id) centred at (x, y); 0 if it has no icon.
  drawItem(ctx: CanvasRenderingContext2D, gain: number, x: number, y: number): number {
    const c = ITEM_CELL[gain]!;
    if (c < 0) return 0;
    return this.drawBit(ctx, c, x, y, 1);
  }
  // A sticky-tape strip over (x, y, w, h): the tile end to end, the last one cut.
  drawTape(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): number {
    const a = this.bits;
    if (a === null) return 0;
    const o = Bit.Tape * 4;
    const tw = this.bitBox[Bit.Tape * 2]!;
    const sx = this.bitCell[o]!;
    const sy = this.bitCell[o + 1]!;
    const sw = this.bitCell[o + 2]!;
    const sh = this.bitCell[o + 3]!;
    let calls = 0;
    for (let k = 0; k < w; k += tw) {
      const part = Math.min(tw, w - k);
      ctx.drawImage(a, sx, sy, (sw * part) / tw, sh, x + k, y, part, h);
      calls++;
    }
    return calls;
  }
  // @hot-end

  // Batch 72: Mu as approved (option A, 2026-12-05: sterile white, red scan on the turret
  // only), fitted to the game's body box (muW x muH plus the turret). Row 0 at rest, row 1
  // overheated. Front faces left; the fight mirrors it. Moving parts (wheels, scan slit,
  // front lens, brush, intake) stay drawn per frame by muArt.ts.
  mu: Canvas2D | null = null;
  bakeMu(): void {
    const C = CONFIG.coldOpen;
    const P = F.mu;
    const S = F.artScale;
    const w = Math.ceil((C.muW + P.padPx * 2) * S);
    const h = Math.ceil((C.muH + C.turretH + P.padPx * 2) * S);
    const E = F.ending;
    const kin = P.binKinOn ? [strokes(F.seed + E.ma.seed), strokes(F.seed + E.kid.seed), strokes(F.seed + E.pa.seed)] : null;
    // Playtest fix (window): the bin window's part of the cell, whole sprite px.
    const u = C.muW / MU_UNITS;
    const bx = Math.floor((P.padPx + (P.binU[0]! - 10) * u) * S);
    const by = Math.floor((P.padPx + C.turretH + (P.binU[1]! - 98) * u) * S);
    const bw = Math.ceil(P.binU[2]! * u * S);
    const bh = Math.ceil(P.binU[3]! * u * S);
    this.mu = this.cache.add('felt.mu', w, h * 2 + bh + P.binGapPx, (g) => {
      for (let row = 0; row < 2; row++) {
        g.save();
        g.translate(0, row * h);
        g.scale(S, S);
        g.translate(P.padPx, P.padPx + C.turretH);
        bakeMuBody(g, this.list, kin);
        g.restore();
        if (row === 1) {
          g.save();
          g.globalCompositeOperation = 'source-atop';
          g.globalAlpha = P.hotAlpha;
          g.fillStyle = C.colMuHot;
          g.fillRect(0, h, w, h);
          g.restore();
        }
      }
      // The same body again with nobody in the bin, only round the window: at rest, overheated.
      for (let hot = 0; hot < 2; hot++) {
        const x = hot * (bw + P.binGapPx);
        g.save();
        g.beginPath();
        g.rect(x, h * 2, bw, bh);
        g.clip();
        g.save();
        g.translate(x - bx, h * 2 - by);
        g.scale(S, S);
        g.translate(P.padPx, P.padPx + C.turretH);
        bakeMuBody(g, this.list, kin, 0);
        g.restore();
        if (hot === 1) {
          g.globalAlpha = P.hotAlpha;
          g.fillStyle = C.colMuHot;
          g.fillRect(x, h * 2, bw, bh);
        }
        g.restore();
      }
    });
    setMuSprite(this.mu, w, h, S);
    setMuBin(bx, by, bw, bh);
  }

  // Perf ladder 6: per screen of the current room, 0 = baked and never drawn, 1 = drawn in
  // play first, 2 = primed. firstDraws counts the 1s, primed the 2s (read by the perf log).
  private readonly chunkSeen = new Uint8Array(16);
  needsPrime = false;
  firstDraws = 0;
  primed = 0;

  // A room starts baking on entry (carpet rooms; R6's desk when its sample is switched on).
  startRoom(room: RoomDef): void {
    if (this.roomId === room.id) return;
    for (let i = 0; i < this.ids.length; i++) this.cache.release(this.ids[i]!);
    this.roomId = room.id;
    this.chunksDone = 0;
    this.chunkSeen.fill(0);
    this.needsPrime = false;
    this.chunks = room.carpet || roomBake(room) !== null ? Math.ceil(room.w / V.width) : 0;
    this.ids = [];
    for (let i = 0; i < this.chunks; i++) this.ids.push(`felt.room.${room.id}.${i}`);
  }

  // One screen per call, under the room fade (decision 43). True once the room is done.
  bakeStep(room: RoomDef): boolean {
    if (this.roomId !== room.id) this.startRoom(room);
    if (this.chunksDone >= this.chunks) return true;
    const i = this.chunksDone;
    const bake = roomBake(room) ?? ((g: Ctx2D, r: RoomDef, k: number, w: number, h: number) => this.bakeChunk(g, r, k, w, h));
    this.cache.add(this.ids[i]!, V.width, V.height, (g, w, h) => bake(g, room, i, w, h));
    this.chunksDone++;
    this.bakeSteps++;
    if (this.chunksDone >= this.chunks) this.needsPrime = true;
    return this.chunksDone >= this.chunks;
  }

  // Perf ladder 6: draws every screen of the room's fresh backdrop once, 1 px, so each is sent
  // to the graphics chip now (under the fade or card) and not when the camera first reaches it.
  // Cold: once per room entry. Returns the screens drawn.
  primeRoom(ctx: CanvasRenderingContext2D): number {
    this.needsPrime = false;
    let n = 0;
    for (let i = 0; i < this.chunksDone; i++) {
      const c = this.cache.get(this.ids[i]!);
      if (c === null) continue;
      ctx.drawImage(c, 0, 0, 1, 1);
      this.chunkSeen[i] = 2;
      n++;
    }
    this.primed += n;
    return n;
  }

  // Batch 111: a felt room still baking its screens (false for rooms with no bake).
  roomPending(room: RoomDef): boolean {
    return this.roomId === room.id && this.chunks > 0 && this.chunksDone < this.chunks;
  }

  roomReady(room: RoomDef): boolean {
    return this.roomId === room.id && this.chunks > 0 && this.chunksDone >= this.chunks;
  }

  private bakeChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
    const C = F.carpet;
    const L = room.floorY;
    const x0 = i * W;
    const r = rng(F.seed + room.id * 101 + i * 7 + 1);
    const wg = g.createLinearGradient(0, 0, 0, H);
    wg.addColorStop(0, F.wallTop);
    wg.addColorStop(1, F.wallBottom);
    g.fillStyle = wg;
    g.fillRect(0, 0, W, H);
    // Far fibres: soft dark trunks.
    g.fillStyle = F.farFibre;
    for (let k = 0; k < 26; k++) {
      g.beginPath();
      g.ellipse(r() * W, L - 60 - r() * 60, 18 + r() * 20, 120 + r() * 80, 0, 0, Math.PI * 2);
      g.fill();
    }
    // The back row of carpet ropes, lit where a sunbeam falls.
    for (let k = 0; k < 22; k++) {
      const x = 20 + k * 44 + (r() - 0.5) * 20;
      const h = 150 + r() * 170;
      rope(g, x, L + 4, h, 26 + r() * 16, r, litAt(room.sunbeams, x0 + x) * 0.9);
    }
    g.fillStyle = `rgba(20,10,9,${1 - F.ropeDim})`;
    g.fillRect(0, 0, W, L);
    // Sunbeams: soft slanted shafts over the gameplay columns (the light is the column).
    const sb = room.sunbeams;
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < sb.length; k += 2) {
      const a = sb[k]! - x0;
      const b = a + sb[k + 1]!;
      if (b < -F.beamLeanPx || a > W + F.beamLeanPx) continue;
      const gr = g.createLinearGradient(0, 0, 0, L);
      gr.addColorStop(0, `rgba(${F.beamRgb},${F.beamAlpha})`);
      gr.addColorStop(1, `rgba(${F.beamRgb},${F.beamAlpha * 0.45})`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(a - F.beamLeanPx, 0);
      g.lineTo(b - F.beamLeanPx * 0.4, 0);
      g.lineTo(b, L);
      g.lineTo(a, L);
      g.closePath();
      g.fill();
      const pool = g.createRadialGradient((a + b) / 2, L + 6, 10, (a + b) / 2, L + 6, 230);
      pool.addColorStop(0, `rgba(${F.beamRgb},0.30)`);
      pool.addColorStop(1, `rgba(${F.beamRgb},0)`);
      g.fillStyle = pool;
      g.fillRect(0, L, W, H - L);
    }
    g.globalCompositeOperation = 'source-over';
    // The carpet floor: tufts, lit under the beams.
    g.fillStyle = C.base;
    g.fillRect(0, L, W, H - L);
    g.lineWidth = 1;
    for (let k = 0; k < 900; k++) {
      const x = r() * W;
      const y = L + r() * (H - L - 2);
      const lit = litAt(sb, x0 + x);
      g.strokeStyle = lit > 0.3 && r() < lit ? C.light : r() < 0.5 ? C.mid : C.dark;
      g.beginPath();
      g.arc(x, y, 2 + r() * 2.5, Math.PI, 0);
      g.stroke();
    }
    // Foreground fibres along the bottom edge (macro depth: out of focus, darkest).
    g.fillStyle = F.fg;
    for (let k = 0; k < 16; k++) {
      g.beginPath();
      g.ellipse(r() * W, H + 30, 26 + r() * 30, 40 + r() * 30, (r() - 0.5) * 0.6, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(0, H - 12, W, 10);
  }

  // @hot
  // The room backdrop for the view (camera x, y in room px). Returns draw calls.
  drawRoom(ctx: CanvasRenderingContext2D, room: RoomDef, cx: number): number {
    if (!this.roomReady(room)) return 0;
    const W = V.width;
    const a = Math.max(0, Math.floor(cx / W));
    // Batch 141: as many chunks as the view is wide (the view may be wider than a chunk).
    const b = Math.min(this.chunks - 1, Math.floor((cx + VS.w - 1) / W));
    let calls = 0;
    for (let i = a; i <= b; i++) {
      const c = this.cache.get(this.ids[i]!);
      if (c === null) continue;
      ctx.drawImage(c, i * W, 0, W, V.height);
      calls++;
      // Perf ladder 6 (measurement): a screen's first draw since it was baked (not primed).
      if (this.chunkSeen[i] === 0) {
        this.chunkSeen[i] = 1;
        this.firstDraws++;
      }
    }
    return calls;
  }

  // The dustball at health wisps (1..20), centred at (x, y), stretched by sx, sy.
  drawDust(ctx: CanvasRenderingContext2D, x: number, y: number, wisps: number, sx: number, sy: number): number {
    if (this.dust === null) return 0;
    const c = this.dustCell;
    const hp = wisps < 1 ? 1 : wisps > 20 ? 20 : Math.round(wisps);
    const s = c / F.artScale;
    ctx.drawImage(this.dust, (hp - 1) * c, 0, c, c, x - (s * sx) / 2, y - (s * sy) / 2, s * sx, s * sy);
    return 1;
  }

  // A mite with feet at (x, feetY), facing face (-1, 1), crouched 0..1, stretched by sx, sy.
  drawMite(ctx: CanvasRenderingContext2D, x: number, feetY: number, face: number, crouch: number, sx: number, sy: number): number {
    if (this.mites === null) return 0;
    const lvl = crouch < 0.25 ? 0 : crouch < 0.75 ? 1 : 2;
    const i = (face > 0 ? 0 : 3) + lvl;
    const w = this.miteCellW / F.artScale;
    const h = this.miteCellH / F.artScale;
    ctx.drawImage(this.mites, i * this.miteCellW, 0, this.miteCellW, this.miteCellH, x - (w * sx) / 2, feetY - h * sy + 2 / F.artScale, w * sx, h * sy);
    return 1;
  }

  drawFinish(ctx: CanvasRenderingContext2D): number {
    if (this.finish === null) return 0;
    ctx.drawImage(this.finish, 0, 0, VS.w, V.height);
    return 1;
  }
  // @hot-end
}
