// Macro Felt in the game (batch 22; style approved 2026-12-05, documentary sample approved
// 2026-12-12). Ported from tools/art/doc-sample.mjs (itself ported from the approved style
// test): the felt dustball, the Dust Mite, the carpet rooms' backdrop and the documentary
// finish (vignette, grain). Everything is baked into canvases (sprites at boot under the
// loading card, a room's backdrop one screen per step during the room fade) and only
// drawn with drawImage in play. Values are in CONFIG.felt.

import { CONFIG } from '../config';
import type { BakeCache, Canvas2D, Ctx2D } from '../core/bake';
import { setMuSprite } from './muArt';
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

function strokes(): Stroke[] {
  const r = rng(F.seed);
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
function bakeDustball(g: Ctx2D, cx: number, cy: number, hp: number, list: Stroke[]): void {
  const P = F.dust;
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
  return null;
}

// Batch 74: rooms whose bake draws their own fixed platforms and walls (the world then skips
// them). Solids that move or change (gates, plugs, Mu's top, cobweb lids) are never baked.
export function bakesSolids(room: RoomDef): boolean {
  return F.laundry.on && room.id === RoomId.R8;
}
// @hot
export function liveSolid(room: RoomDef, k: number): boolean {
  if (k === room.gateSolid || k === room.plugSolid || k === room.muTopSolid) return true;
  const w = room.webs;
  for (let i = 0; i < w.length; i++) if (w[i] === k) return true;
  return false;
}
// @hot-end

// Batch 73: the tones for a felt room's own platforms (the box solids drawn over the bake):
// fill and lit top. Carpet rooms keep F.solid / F.solidTop.
const SOLID_CARPET: readonly string[] = [F.solid, F.solidTop];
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

// R8 Laundry Pile (batch 74): a mountain of worn clothes at dust scale. Far heaps out of focus in
// muted cloth colours (denim, a striped shirt, a red sock), a towel's terry loops as the floor,
// and every fixed fold baked as cloth: a rounded top edge, a shadowed crease, weave dots.
export function bakeLaundryChunk(g: Ctx2D, room: RoomDef, i: number, W: number, H: number): void {
  const A = F.laundry;
  const L = room.floorY;
  const x0 = i * W;
  const r = rng(F.seed + room.id * 101 + i * 7 + 17);
  const wg = g.createLinearGradient(0, 0, 0, L);
  wg.addColorStop(0, A.wallTop);
  wg.addColorStop(1, A.wallBottom);
  g.fillStyle = wg;
  g.fillRect(0, 0, W, H);
  // Far heaps: big soft mounds of cloth, out of focus, then veiled.
  const blur = 'filter' in g;
  if (blur) g.filter = `blur(${A.farBlurPx}px)`;
  for (let k = 0; k < A.heaps; k++) {
    const hx = r() * W;
    const hy = L - 40 - r() * 160;
    const col = A.cloths[Math.floor(r() * A.cloths.length)]!;
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(hx, hy + 120, 160 + r() * 140, 150 + r() * 90, (r() - 0.5) * 0.5, 0, Math.PI * 2);
    g.fill();
    // A stripe across a shirt heap.
    if (r() < 0.35) {
      g.fillStyle = A.stripe;
      g.fillRect(hx - 160, hy + 40 + r() * 60, 320, 14);
    }
  }
  if (blur) g.filter = 'none';
  g.fillStyle = `rgba(10,8,10,${A.dimFar})`;
  g.fillRect(0, 0, W, L);
  // A warm glow from the window side, low over the pile.
  const glow = g.createRadialGradient(-x0 + A.glowX, L - 260, 20, -x0 + A.glowX, L - 260, 700);
  glow.addColorStop(0, `rgba(${A.glowRgb},${A.glowAlpha})`);
  glow.addColorStop(1, `rgba(${A.glowRgb},0)`);
  g.fillStyle = glow;
  g.fillRect(0, 0, W, L);
  // The floor: a towel's terry loops, following the floor solids.
  floorSolids(g, room, x0, W, H, A.towel, A.pit);
  g.save();
  g.beginPath();
  const s = room.solids;
  for (let k = 0; k < s.length; k += 4) if (s[k + 1]! >= L) g.rect(s[k]! - x0, s[k + 1]!, s[k + 2]!, s[k + 3]!);
  g.clip();
  g.lineWidth = 1;
  for (let k = 0; k < A.loops; k++) {
    g.strokeStyle = r() < 0.5 ? A.towelLight : A.towelDark;
    g.beginPath();
    g.arc(r() * W, L + 3 + r() * (H - L - 6), 1.5 + r() * 2, Math.PI, 0);
    g.stroke();
  }
  g.fillStyle = A.towelEdge;
  g.fillRect(0, L, W, 2);
  g.restore();
  // The fixed folds and walls: stacked folded garments (each layer a rounded slab of its own
  // cloth, a lit lip, a crease); a thin ledge is one garment whose hem drapes below it. The top
  // surface sits exactly on the solid's top (where he stands); drapes only hang below.
  for (let k = 0; k < s.length; k += 4) {
    if (s[k + 1]! >= L || liveSolid(room, k / 4)) continue;
    const a = s[k]! - x0;
    const sw = s[k + 2]!;
    if (a + sw < -40 || a > W + 40) continue;
    const y = s[k + 1]!;
    const sh = s[k + 3]!;
    const layers = Math.max(1, Math.round(sh / A.layerPx));
    const lh = sh / layers;
    for (let n = layers - 1; n >= 0; n--) {
      const col = A.folds[(k / 4 + n) % A.folds.length]!;
      const ly = y + n * lh;
      const off = n === 0 ? 0 : (r() - 0.5) * 10;
      const gg = g.createLinearGradient(0, ly, 0, ly + lh);
      gg.addColorStop(0, col[1]!);
      gg.addColorStop(1, col[0]!);
      g.fillStyle = gg;
      g.beginPath();
      g.roundRect(a - 4 + off, ly, sw + 8, lh + 2, Math.min(10, lh / 2));
      g.fill();
      g.fillStyle = col[2]!;
      g.fillRect(a + 2 + off, ly, sw - 4, 2);
      g.fillStyle = 'rgba(0,0,0,0.32)';
      g.fillRect(a + 6 + off, ly + lh - 3, sw - 12, 2);
      // Weave dots.
      g.fillStyle = 'rgba(255,255,255,0.07)';
      for (let d = 0; d < (sw * lh) / 70; d++) g.fillRect(a + off + r() * sw, ly + 3 + r() * Math.max(1, lh - 5), 1, 1);
    }
    if (sh < A.drapeBelowPx) {
      // A hem hanging under a thin ledge: wavy lower edge and vertical wrinkles.
      const col = A.folds[(k / 4) % A.folds.length]!;
      const dh = A.drapePx;
      g.fillStyle = col[0]!;
      g.beginPath();
      g.moveTo(a - 4, y + sh);
      g.lineTo(a + sw + 4, y + sh);
      for (let x = sw + 4; x >= -4; x -= 12) g.lineTo(a + x, y + sh + dh * (0.6 + 0.4 * Math.sin((x0 + a + x) * 0.21)));
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let x = 10; x < sw; x += 22) {
        g.moveTo(a + x, y + sh + 2);
        g.lineTo(a + x + 3, y + sh + dh * 0.6);
      }
      g.stroke();
    }
  }
  // Out-of-focus foreground: a dark sleeve edge.
  g.fillStyle = A.fg;
  for (let k = 0; k < 10; k++) {
    g.beginPath();
    g.ellipse(r() * W, H + 28, 40 + r() * 40, 36 + r() * 16, (r() - 0.5) * 0.4, 0, Math.PI * 2);
    g.fill();
  }
}

// Mu's body in body px (origin at the body box's top left, front to the left, wheels left to
// the per-frame draw). The approved parts: lid with its one specular line, the dark bumper
// low at the front, the stereo lens glass, the dust-bin window glowing with the family
// inside, seams, the vent grille at the back, the LiDAR turret on top.
function bakeMuBody(g: Ctx2D, list: Stroke[]): void {
  const C = CONFIG.coldOpen;
  const P = F.mu;
  const W = C.muW;
  const H = C.muH;
  const body = g.createLinearGradient(0, 0, 0, H);
  body.addColorStop(0, P.body);
  body.addColorStop(1, P.shade);
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(0, 2, W, H - 2, P.cornerPx);
  g.fill();
  // The lid and its one hard specular line (the only sharp shine in the game).
  g.fillStyle = P.top;
  g.beginPath();
  g.roundRect(6, 0, W - 10, 7, 3.5);
  g.fill();
  g.strokeStyle = P.spec;
  g.lineWidth = 1;
  g.globalAlpha = 0.9;
  g.beginPath();
  g.moveTo(10, 3.5);
  g.lineTo(W - 14, 3.5);
  g.stroke();
  g.globalAlpha = 0.22;
  g.fillStyle = P.spec;
  g.fillRect(18, 9, W - 40, 3);
  g.globalAlpha = 1;
  // The flexible bumper, low across the front.
  g.fillStyle = P.bumper;
  g.beginPath();
  g.moveTo(0, H * 0.55);
  g.quadraticCurveTo(0, H, P.cornerPx, H);
  g.lineTo(W * 0.32, H);
  g.lineTo(W * 0.32, H - 7);
  g.lineTo(9, H - 7);
  g.quadraticCurveTo(5, H - 7, 5, H * 0.55);
  g.closePath();
  g.fill();
  // Seams.
  g.strokeStyle = P.seam;
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(W * 0.56, 12);
  g.lineTo(W * 0.56, H);
  g.moveTo(W * 0.72, 8);
  g.lineTo(W * 0.72, H);
  g.stroke();
  // The stereo lens glass at the front (the front lens itself is drawn per frame: its tell).
  g.fillStyle = P.glass;
  g.beginPath();
  g.roundRect(4, H * 0.3, 34, 15, 5);
  g.fill();
  g.fillStyle = P.lensDark;
  g.beginPath();
  g.arc(30, H * 0.3 + 7.5, 3.5, 0, Math.PI * 2);
  g.fill();
  // The dust-bin window: the family swept inside, lit by the motor's warm glow (imu).
  const wx = W * 0.25;
  const wy = H * 0.24;
  const ww = W * 0.27;
  const wh = H * 0.5;
  g.fillStyle = P.glass;
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 6);
  g.fill();
  g.save();
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 6);
  g.clip();
  const inner = g.createRadialGradient(wx + ww / 2, wy + wh, 2, wx + ww / 2, wy + wh, ww * 0.7);
  inner.addColorStop(0, P.inner);
  inner.addColorStop(1, 'rgba(255,138,58,0)');
  g.globalAlpha = P.innerAlpha;
  g.fillStyle = inner;
  g.fillRect(wx, wy, ww, wh);
  g.globalAlpha = 1;
  for (let k = 0; k < 3; k++) {
    g.save();
    g.translate(wx + ww * (0.22 + k * 0.28), wy + wh * (0.66 - (k % 2) * 0.1));
    g.scale(P.familyK, P.familyK);
    bakeDustball(g, 0, 0, 20, list);
    g.restore();
  }
  g.restore();
  g.strokeStyle = P.glassGlint;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(wx + 5, wy + 3);
  g.lineTo(wx + 16, wy + 3);
  g.stroke();
  g.strokeStyle = P.seam;
  g.lineWidth = 1;
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 6);
  g.stroke();
  // The vent grille at the back.
  g.fillStyle = P.seam;
  for (let k = 0; k < 5; k++) {
    g.beginPath();
    g.roundRect(W * 0.78, H * 0.3 + k * 4.5, W * 0.15, 2, 1);
    g.fill();
  }
  // The LiDAR turret on top (its red scan slit is drawn per frame).
  const tw = C.turretHalfW * 2;
  const tx = W / 2 - C.turretHalfW;
  const tg = g.createLinearGradient(tx, 0, tx + tw, 0);
  tg.addColorStop(0, P.shade);
  tg.addColorStop(0.4, P.body);
  tg.addColorStop(1, P.shade);
  g.fillStyle = tg;
  g.beginPath();
  g.roundRect(tx, -C.turretH, tw, C.turretH + 2, 5);
  g.fill();
  g.fillStyle = P.top;
  g.beginPath();
  g.roundRect(tx + 3, -C.turretH - 2, tw - 6, 5, 2.5);
  g.fill();
  g.fillStyle = P.turretBand;
  g.fillRect(tx + 2, -C.turretH * 0.72, tw - 4, C.turretH * 0.32);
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
    if (F.mu.on) this.bakeMu();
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
    const sx = rx / R;
    const sy = ry / R;
    ctx.save();
    ctx.translate(x, y);
    if (spin !== 0) ctx.rotate(spin);
    ctx.drawImage(this.hair, v * c, this.hairY[k]!, c, c, -half * sx, -half * sy, 2 * half * sx, 2 * half * sy);
    ctx.restore();
    return 1;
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
    this.mu = this.cache.add('felt.mu', w, h * 2, (g) => {
      for (let row = 0; row < 2; row++) {
        g.save();
        g.translate(0, row * h);
        g.scale(S, S);
        g.translate(P.padPx, P.padPx + C.turretH);
        bakeMuBody(g, this.list);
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
    });
    setMuSprite(this.mu, w, h, S);
  }

  // A room starts baking on entry (carpet rooms; R6's desk when its sample is switched on).
  startRoom(room: RoomDef): void {
    if (this.roomId === room.id) return;
    for (let i = 0; i < this.ids.length; i++) this.cache.release(this.ids[i]!);
    this.roomId = room.id;
    this.chunksDone = 0;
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
    return this.chunksDone >= this.chunks;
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
    const b = Math.min(this.chunks - 1, Math.floor((cx + W - 1) / W));
    let calls = 0;
    for (let i = a; i <= b; i++) {
      const c = this.cache.get(this.ids[i]!);
      if (c === null) continue;
      ctx.drawImage(c, i * W, 0, W, V.height);
      calls++;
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
    ctx.drawImage(this.finish, 0, 0, V.width, V.height);
    return 1;
  }
  // @hot-end
}
