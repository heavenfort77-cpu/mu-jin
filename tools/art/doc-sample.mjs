// Documentary-style T0 sample (session 8, proposal for the owner's approval; studio rule 4:
// one sample at play size first). Draws one R1 screen in the approved Macro Felt style (code
// ported from claude/mujin-macro-felt-style-test.html: dustball strokes, carpet ropes, sunbeam,
// tilt-shift, foreground fibres) plus a proposed Dust Mite design and the documentary layer:
// letterbox, location stamp, a field-guide species card with a scale bar, a lower-third
// caption, vignette and grain; and a chapter card. Node + @napi-rs/canvas (dev only):
//   node tools/art/doc-sample.mjs <path to @napi-rs/canvas> <out.png>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { createCanvas } = require(process.argv[2]);
const OUT = process.argv[3];

// ---- CONFIG (approved Macro Felt values, plus the documentary layer proposals) ----
const CONFIG = {
  W: 960, H: 540, LANE_Y: 440, FG_TOP: 470, SEED: 20261205, LIGHT_ANGLE: -2.36,
  CORE_R: 15, FLUFF_R: 31, STROKES_MIN: 70, STROKES_MAX: 200, STROKE_ALPHA: 0.9, FRONT_SHARE: 0.2,
  EDGE_SHARE: 0.78, INNER_ALPHA: 0.4, CURL: 0.9, SKEW: 1.1, FELT_ALPHA: 1.0, FELT_LIT_ALPHA: 0.35,
  DUST: { core: '#3e4244', deep: '#5f6466', mid: '#7a8082', light: '#b3bcc0', rim: '#f0dcbf', felt: '#6c7173' },
  CARPET: { dark: '#4a2a27', base: '#7a4a43', mid: '#9a5d54', light: '#cba092' },
  WALL_TOP: '#120c0b', WALL_BOTTOM: '#2a1c19', FG: '#140b0a',
  BEAM_TOP: [110, 250], BEAM_FLOOR: [290, 640], BEAM_RGB: '255,214,160', BEAM_ALPHA: 0.30,
  MOTES: 70, TS_TOP: 150, TS_BOTTOM: 60, ROPE_DIM: 0.4,
  // Proposal: the Dust Mite in Macro Felt: a felted brown bead on eight hair legs, bead
  // eyes, two mandible tufts (a distinct character, not a recoloured dustball).
  MITE: { core: '#3b2e28', deep: '#5a473d', mid: '#7a6252', light: '#b8997f', rim: '#f0dcbf', leg: '#2a201b', rx: 15, ry: 10 },
  // Proposal: the documentary layer.
  DOC: {
    // Letterbox bars while the narrator speaks or a scripted beat plays, px.
    bar: 40,
    // Caption: in the bottom bar, clear of the play lane (rule above it, text, x, y, font).
    capX: 70, capY: 528, capFont: 'italic 19px "Liberation Serif", Georgia, serif', capRule: 'rgba(240,220,191,0.75)', capText: '#f4ecdf',
    // Location stamp, top left inside the bar zone.
    stampFont: '600 12px "Liberation Sans", sans-serif', stampText: 'rgba(244,236,223,0.85)',
    // Field-guide species card (first sight of a creature): box, frame, title, latin, note.
    card: { x: 640, y: 64, w: 268, h: 112 }, cardBack: 'rgba(14,10,8,0.62)', cardFrame: 'rgba(240,220,191,0.55)',
    cardTitle: '600 15px "Liberation Sans", sans-serif', cardLatin: 'italic 14px "Liberation Serif", Georgia, serif', cardNote: '13px "Liberation Serif", Georgia, serif',
    // Vignette strength and grain alpha.
    vignette: 0.55, grain: 0.05,
    // Chapter card fonts.
    chapNum: '600 13px "Liberation Sans", sans-serif', chapTitle: 'italic 40px "Liberation Serif", Georgia, serif', chapSub: '15px "Liberation Serif", Georgia, serif',
  },
  // Every visible string (proposals; narrator lines from the tone brief).
  TEXT: {
    stamp: 'THE CARPET THICKET  ·  NINE CENTIMETRES FROM THE IRON RIDGE',
    caption: 'He lands. On the floor. Where the floor was. Astonishing.',
    cardTitle: 'DUST MITE',
    cardLatin: 'Acarus pulvereus',
    cardNote1: 'Habitat: everywhere you have not looked.',
    cardNote2: 'Temperament: committed.',
    scale: '1 mm',
    chapNum: 'CHAPTER  I',
    chapTitle: 'The Carpet Thicket',
    chapSub: 'In which the dust goes looking for its family.',
  },
};

const R = 1;
const make = (w, h) => createCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const minHair = 1;
const STROKES = (function () {
  const r = rng(CONFIG.SEED); const list = [];
  for (let i = 0; i < CONFIG.STROKES_MAX; i++) {
    const a = r() * Math.PI * 2; const inner = r() >= CONFIG.EDGE_SHARE;
    const r0 = inner ? CONFIG.CORE_R * (0.9 + r() * 0.4) : CONFIG.FLUFF_R * (0.55 + r() * 0.2);
    const r1 = inner ? CONFIG.CORE_R + (CONFIG.FLUFF_R - CONFIG.CORE_R) * (0.35 + r() * 0.25) : CONFIG.FLUFF_R * (0.86 + r() * 0.14);
    const curl = (r() - 0.5) * CONFIG.CURL; const w = 0.6 + r() * 0.7; const front = r() < CONFIG.FRONT_SHARE;
    const skew = (r() - 0.5) * CONFIG.SKEW; const pick = r();
    list.push({ a, r0, r1, curl, w, front, pick, skew, inner });
  }
  return list;
})();
// The approved dustball (ported unchanged from the style test, pass 4 = final).
function drawDustball(g, cx, cy, hp, pal) {
  const n = Math.round(CONFIG.STROKES_MIN + (CONFIG.STROKES_MAX - CONFIG.STROKES_MIN) * (hp - 1) / 19);
  const alpha = CONFIG.STROKE_ALPHA * (0.55 + 0.45 * hp / 20); const la = CONFIG.LIGHT_ANGLE;
  g.lineCap = 'round';
  const fh = g.createRadialGradient(cx, cy, CONFIG.CORE_R * 0.8, cx, cy, CONFIG.FLUFF_R * 0.92);
  fh.addColorStop(0, pal.felt); fh.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = CONFIG.FELT_ALPHA * (0.35 + 0.65 * hp / 20); g.fillStyle = fh; g.beginPath(); g.arc(cx, cy, CONFIG.FLUFF_R, 0, Math.PI * 2); g.fill();
  const lx = cx + Math.cos(la) * CONFIG.FLUFF_R * 0.3, ly = cy + Math.sin(la) * CONFIG.FLUFF_R * 0.3;
  const fl = g.createRadialGradient(lx, ly, 1, lx, ly, CONFIG.FLUFF_R * 0.7); fl.addColorStop(0, pal.light); fl.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = CONFIG.FELT_LIT_ALPHA * (0.35 + 0.65 * hp / 20); g.fillStyle = fl; g.beginPath(); g.arc(cx, cy, CONFIG.FLUFF_R, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  for (let layer = 0; layer < 2; layer++) {
    if (layer === 1) {
      const gr = g.createRadialGradient(cx + Math.cos(la) * 4, cy + Math.sin(la) * 4, 1, cx, cy, CONFIG.CORE_R);
      gr.addColorStop(0, pal.deep); gr.addColorStop(1, pal.core); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, CONFIG.CORE_R, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < n; i++) {
      const s = STROKES[i]; if ((layer === 1) !== s.front) continue;
      const ca = Math.cos(s.a), sa = Math.sin(s.a);
      const r0 = s.front ? CONFIG.CORE_R * 0.92 : s.r0;
      const r1 = s.front ? CONFIG.CORE_R + (s.r1 - CONFIG.CORE_R) * 0.6 : s.r1;
      const x0 = cx + ca * r0, y0 = cy + sa * r0; const ea = s.a + s.skew; const len = r1 - r0;
      const x1 = cx + Math.cos(ea) * r1, y1 = cy + Math.sin(ea) * r1;
      const mx = (x0 + x1) / 2 - sa * s.curl * len, my = (y0 + y1) / 2 + ca * s.curl * len;
      const ld = Math.cos(s.a - la);
      let col; if (ld > 0.6) col = pal.rim; else if (ld > 0.15) col = s.pick < 0.5 ? pal.light : pal.mid; else if (ld > -0.4) col = s.pick < 0.5 ? pal.mid : pal.deep; else col = pal.deep;
      g.globalAlpha = s.front ? alpha * 0.6 : (s.inner ? alpha * CONFIG.INNER_ALPHA : alpha);
      g.strokeStyle = col; g.lineWidth = Math.max(minHair, s.front ? s.w * 0.6 : s.w);
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
    }
    g.globalAlpha = 1;
  }
  for (let k = -1; k <= 1; k += 2) {
    const ex = cx + k * 6 - 1.5 + 2, ey = cy - 1;
    g.fillStyle = '#050506'; g.beginPath(); g.ellipse(ex, ey, 3.3, 4.2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex - 1.1, ey - 1.6, 1.1, 0, Math.PI * 2); g.fill();
  }
}
// Proposal: the Dust Mite. Felted bead body (strokes on the outline, the same graftal idea),
// eight hair legs, bead eyes with one glint, mandible tufts. crouch: 0 stand .. 1 tell pose.
function drawMite(g, cx, feetY, face, crouch, seed) {
  const M = CONFIG.MITE; const r = rng(seed);
  const rx = M.rx * (1 + 0.3 * crouch), ry = M.ry * (1 - 0.4 * crouch);
  const cy = feetY - ry - 6 * (1 - crouch) - 2;
  g.lineCap = 'round';
  g.strokeStyle = M.leg; g.lineWidth = 1.4;
  for (let k = 0; k < 4; k++) for (let s = -1; s <= 1; s += 2) {
    const ax = cx + (k - 1.5) * rx * 0.45, ay = cy + ry * 0.5;
    const kx = ax + s * (5 + k * 2), ky = ay - 3 + crouch * 3;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(kx, ky); g.lineTo(kx + s * 3, feetY); g.stroke();
  }
  const body = g.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, rx);
  body.addColorStop(0, M.mid); body.addColorStop(1, M.core);
  g.fillStyle = body; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2; const ca = Math.cos(a), sa = Math.sin(a);
    const x0 = cx + ca * rx * 0.75, y0 = cy + sa * ry * 0.75, x1 = cx + ca * (rx + 2 + r() * 4), y1 = cy + sa * (ry + 2 + r() * 4);
    const ld = Math.cos(a - CONFIG.LIGHT_ANGLE);
    g.strokeStyle = ld > 0.6 ? M.rim : ld > 0 ? M.light : M.deep; g.globalAlpha = 0.8; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 4, (y0 + y1) / 2 + (r() - 0.5) * 4, x1, y1); g.stroke();
  }
  g.globalAlpha = 1;
  const hx = cx + face * rx * 0.7;
  g.strokeStyle = M.light; g.lineWidth = 1.2;
  for (let s = -1; s <= 1; s += 2) { g.beginPath(); g.moveTo(hx, cy + 2); g.quadraticCurveTo(hx + face * 6, cy + 2 + s * 2, hx + face * 8, cy + 5 + s * 2); g.stroke(); }
  for (let k = 0; k < 2; k++) {
    const ex = hx - face * (2 + k * 5), ey = cy - 3;
    g.fillStyle = '#050506'; g.beginPath(); g.arc(ex, ey, 2.1, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 0.7, ey - 0.8, 0.7, 0, Math.PI * 2); g.fill();
  }
}

// ---- background (ported from the style test's bake) ----
function beamX(y, side) { const t = Math.max(0, Math.min(1, y / CONFIG.LANE_Y)); return CONFIG.BEAM_TOP[side] + (CONFIG.BEAM_FLOOR[side] - CONFIG.BEAM_TOP[side]) * t; }
function litAt(x, y) { const a = beamX(y, 0), b = beamX(y, 1); if (x < a || x > b) return 0; return Math.sin(((x - a) / (b - a)) * Math.PI); }
function rope(g, x, baseY, h, w, r, lit) {
  const steps = Math.ceil(h / 9);
  for (let i = 0; i < steps; i++) {
    const y = baseY - i * 9; const sway = Math.sin(i * 0.35 + x) * 3;
    g.fillStyle = i % 2 === 0 ? CONFIG.CARPET.mid : CONFIG.CARPET.base; g.beginPath(); g.ellipse(x + sway, y, w / 2, 7, -0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = CONFIG.CARPET.dark; g.globalAlpha = 0.55; g.beginPath(); g.ellipse(x + sway + w * 0.22, y + 1, w * 0.22, 6, -0.6, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    if (lit > 0) { g.fillStyle = CONFIG.CARPET.light; g.globalAlpha = 0.5 * lit; g.beginPath(); g.ellipse(x + sway - w * 0.2, y - 2, w * 0.16, 4, -0.6, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
  }
  const tip = baseY - steps * 9; g.strokeStyle = CONFIG.CARPET.light; g.globalAlpha = 0.35 + 0.4 * lit; g.lineWidth = 1;
  for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(x, tip + 4); g.lineTo(x + (r() - 0.5) * w * 1.4, tip - 6 - r() * 10); g.stroke(); }
  g.globalAlpha = 1;
}
function bake() {
  const W = CONFIG.W, H = CONFIG.H, L = CONFIG.LANE_Y; const r = rng(CONFIG.SEED + 1);
  const bg = make(W, H); const g = bg.getContext('2d');
  const q = make(W / 4, H / 4); const qg = q.getContext('2d'); qg.scale(0.25, 0.25);
  const wg = qg.createLinearGradient(0, 0, 0, H); wg.addColorStop(0, CONFIG.WALL_TOP); wg.addColorStop(1, CONFIG.WALL_BOTTOM); qg.fillStyle = wg; qg.fillRect(0, 0, W, H);
  const win = qg.createRadialGradient(170, 40, 10, 170, 40, 260); win.addColorStop(0, 'rgba(226,173,126,0.55)'); win.addColorStop(1, 'rgba(226,173,126,0)'); qg.fillStyle = win; qg.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const x = r() * W; qg.fillStyle = 'rgba(62,41,37,0.8)'; qg.beginPath(); qg.ellipse(x, L - 60 - r() * 60, 18 + r() * 20, 120 + r() * 80, 0, 0, Math.PI * 2); qg.fill(); }
  g.drawImage(q, 0, 0, W, H);
  const h2 = make(W / 2, H / 2); const hg = h2.getContext('2d'); hg.scale(0.5, 0.5);
  for (let i = 0; i < 22; i++) { const x = 20 + i * 44 + (r() - 0.5) * 20; const h = 150 + r() * 170; rope(hg, x, L + 4, h, 26 + r() * 16, r, litAt(x, L - h * 0.5) * 0.9); }
  g.drawImage(h2, 0, 0, W, H);
  g.fillStyle = 'rgba(20,10,9,' + (1 - CONFIG.ROPE_DIM) + ')'; g.fillRect(0, 0, W, L);
  g.globalCompositeOperation = 'lighter';
  const bgr = g.createLinearGradient(0, 0, 0, L); bgr.addColorStop(0, 'rgba(' + CONFIG.BEAM_RGB + ',' + CONFIG.BEAM_ALPHA + ')'); bgr.addColorStop(1, 'rgba(' + CONFIG.BEAM_RGB + ',' + (CONFIG.BEAM_ALPHA * 0.45) + ')');
  g.fillStyle = bgr; g.beginPath(); g.moveTo(CONFIG.BEAM_TOP[0], 0); g.lineTo(CONFIG.BEAM_TOP[1], 0); g.lineTo(CONFIG.BEAM_FLOOR[1], L); g.lineTo(CONFIG.BEAM_FLOOR[0], L); g.closePath(); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = CONFIG.CARPET.base; g.fillRect(0, L, W, H - L);
  for (let i = 0; i < 900; i++) { const x = r() * W, y = L + r() * (H - L); const lit = litAt(x, L); g.strokeStyle = r() < 0.5 ? CONFIG.CARPET.mid : CONFIG.CARPET.dark; if (lit > 0.3 && r() < lit) g.strokeStyle = CONFIG.CARPET.light; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 2 + r() * 2.5, Math.PI, 0); g.stroke(); }
  const pool = g.createRadialGradient(470, L + 6, 10, 470, L + 6, 230); pool.addColorStop(0, 'rgba(255,214,160,0.30)'); pool.addColorStop(1, 'rgba(255,214,160,0)');
  g.globalCompositeOperation = 'lighter'; g.fillStyle = pool; g.fillRect(0, L, W, H - L); g.globalCompositeOperation = 'source-over';
  const tsq = make(W / 4, H / 4); tsq.getContext('2d').drawImage(bg, 0, 0, W / 4, H / 4);
  const ts = make(W, H); const tsg = ts.getContext('2d'); tsg.drawImage(tsq, 0, 0, W, H);
  const tm = tsg.createLinearGradient(0, 0, 0, H); tm.addColorStop(0, 'rgba(0,0,0,1)'); tm.addColorStop(CONFIG.TS_TOP / H, 'rgba(0,0,0,0)'); tm.addColorStop(1 - CONFIG.TS_BOTTOM / H, 'rgba(0,0,0,0)'); tm.addColorStop(1, 'rgba(0,0,0,1)');
  tsg.globalCompositeOperation = 'destination-in'; tsg.fillStyle = tm; tsg.fillRect(0, 0, W, H); g.drawImage(ts, 0, 0, W, H);
  const fg = make(W, H); const f = fg.getContext('2d'); const fq = make(W / 4, H / 4); const fqg = fq.getContext('2d'); fqg.scale(0.25, 0.25); fqg.fillStyle = CONFIG.FG;
  for (let i = 0; i < 16; i++) { const x = r() * W; fqg.beginPath(); fqg.ellipse(x, H + 30, 26 + r() * 30, 40 + r() * 30, (r() - 0.5) * 0.6, 0, Math.PI * 2); fqg.fill(); }
  fqg.fillRect(0, H - 22, W, 22); f.drawImage(fq, 0, 0, W, H); f.globalCompositeOperation = 'destination-out'; f.fillRect(0, 0, W, CONFIG.FG_TOP);
  return { bg, fg };
}
// The documentary finish, baked once: vignette and a fixed grain plate.
function bakeFinish() {
  const W = CONFIG.W, H = CONFIG.H; const c = make(W, H); const g = c.getContext('2d');
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,' + CONFIG.DOC.vignette + ')');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  const r = rng(CONFIG.SEED + 9); g.globalAlpha = CONFIG.DOC.grain;
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? '#000' : '#fff'; g.fillRect(r() * W, r() * H, 1, 1); }
  g.globalAlpha = 1; return c;
}

function frameScene() {
  const W = CONFIG.W, H = CONFIG.H, L = CONFIG.LANE_Y, D = CONFIG.DOC, T = CONFIG.TEXT;
  const { bg, fg } = bake(); const out = make(W, H); const g = out.getContext('2d');
  g.drawImage(bg, 0, 0);
  const r = rng(CONFIG.SEED + 3); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgb(' + CONFIG.BEAM_RGB + ')';
  for (let i = 0; i < CONFIG.MOTES; i++) { const y = r() * L; const x = beamX(y, 0) + r() * (beamX(y, 1) - beamX(y, 0)); const s = 0.6 + r() * 1.2; g.globalAlpha = 0.55 * litAt(x, y); g.fillRect(x, y, s, s); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  drawMite(g, 560, L, -1, 0, 31);
  drawMite(g, 640, L, -1, 1, 32);
  drawDustball(g, 400, L - 26, 20, CONFIG.DUST);
  g.drawImage(fg, 0, 0);
  g.drawImage(bakeFinish(), 0, 0);
  // Letterbox while the narrator speaks.
  g.fillStyle = '#000'; g.fillRect(0, 0, W, D.bar); g.fillRect(0, H - D.bar, W, D.bar);
  g.font = D.stampFont; g.fillStyle = D.stampText; g.textAlign = 'left'; g.fillText(T.stamp, 24, 22);
  // Field-guide card with a scale bar, pointing at the nearest mite.
  const c = D.card; g.fillStyle = D.cardBack; g.fillRect(c.x, c.y, c.w, c.h);
  g.strokeStyle = D.cardFrame; g.lineWidth = 1; g.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
  g.fillStyle = D.capText; g.font = D.cardTitle; g.fillText(T.cardTitle, c.x + 14, c.y + 26);
  g.font = D.cardLatin; g.fillText(T.cardLatin, c.x + 14, c.y + 46);
  g.font = D.cardNote; g.fillStyle = 'rgba(244,236,223,0.85)'; g.fillText(T.cardNote1, c.x + 14, c.y + 72); g.fillText(T.cardNote2, c.x + 14, c.y + 92);
  g.strokeStyle = D.cardFrame; g.beginPath(); g.moveTo(c.x + 60, c.y + c.h); g.lineTo(568, L - 34); g.stroke();
  g.strokeStyle = D.capText; g.lineWidth = 2; g.beginPath(); g.moveTo(520, L + 22); g.lineTo(600, L + 22); g.moveTo(520, L + 18); g.lineTo(520, L + 26); g.moveTo(600, L + 18); g.lineTo(600, L + 26); g.stroke();
  g.font = D.stampFont; g.fillStyle = D.capText; g.textAlign = 'center'; g.fillText(T.scale, 560, L + 40); g.textAlign = 'left';
  // Lower third: a short warm rule, then the caption in italic serif.
  g.fillStyle = D.capRule; g.fillRect(D.capX - 16, D.capY - 7, 8, 2);
  g.font = D.capFont; g.fillStyle = D.capText; g.fillText(T.caption, D.capX, D.capY);
  return out;
}
function frameChapter() {
  const W = CONFIG.W, H = CONFIG.H, D = CONFIG.DOC, T = CONFIG.TEXT;
  const out = make(W, H); const g = out.getContext('2d');
  g.fillStyle = '#0b0908'; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 360); glow.addColorStop(0, 'rgba(226,173,126,0.14)'); glow.addColorStop(1, 'rgba(226,173,126,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.fillStyle = 'rgba(244,236,223,0.7)'; g.font = D.chapNum; g.fillText(T.chapNum, W / 2, H / 2 - 44);
  g.fillStyle = D.capRule; g.fillRect(W / 2 - 28, H / 2 - 32, 56, 1.5);
  g.fillStyle = D.capText; g.font = D.chapTitle; g.fillText(T.chapTitle, W / 2, H / 2 + 12);
  g.fillStyle = 'rgba(244,236,223,0.7)'; g.font = D.chapSub; g.fillText(T.chapSub, W / 2, H / 2 + 46);
  g.drawImage(bakeFinish(), 0, 0);
  return out;
}
const sheet = make(CONFIG.W, CONFIG.H * 2 + 8); const sg = sheet.getContext('2d');
sg.fillStyle = '#222'; sg.fillRect(0, 0, sheet.width, sheet.height);
sg.drawImage(frameScene(), 0, 0); sg.drawImage(frameChapter(), 0, CONFIG.H + 8);
writeFileSync(OUT, sheet.toBuffer('image/png'));
console.log('wrote', OUT);
