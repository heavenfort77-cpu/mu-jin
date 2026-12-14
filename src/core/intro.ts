// Batch 134 (owner 2026-12-14 21:40): the "V" logo before the title, then the splash-art
// title. The V is felt: two tapered arms of dust fibre with a stitch down each, a sunbeam
// behind, and the dustball dropping into its crook. The splash is the dust's macro view: a
// carpet forest, a sunbeam, the dustball in the light and Mu, the Goliath, filling the right
// of the screen with its red eye on. Both are baked once into canvases (and again only on a
// resize); each frame only draws them, the fades, the pooled motes and Mu's eye.
// Values are in CONFIG.intro.

import { CONFIG } from '../config';
import { bakeHeroDust } from '../game/felt';
import { make, setFlag } from './dom';

const I = CONFIG.intro;
const F = CONFIG.felt;
const MOTE_COL = 'rgb(' + F.beamRgb + ')';

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ease(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return 1 - (1 - c) * (1 - c) * (1 - c);
}

// A tapered arm from (ax, ay) (width wa) to (bx, by) (width wb), as felt: a shaded body,
// fibres along it, fuzz off both edges and a stitch down the middle.
function feltArm(g: CanvasRenderingContext2D, ax: number, ay: number, wa: number, bx: number, by: number, wb: number, r: () => number): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const P = F.dust;
  const grad = g.createLinearGradient(ax + nx * wa, ay + ny * wa, ax - nx * wa, ay - ny * wa);
  grad.addColorStop(0, P.deep);
  grad.addColorStop(0.55, P.mid);
  grad.addColorStop(1, P.light);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(ax + (nx * wa) / 2, ay + (ny * wa) / 2);
  g.lineTo(bx + (nx * wb) / 2, by + (ny * wb) / 2);
  g.lineTo(bx - (nx * wb) / 2, by - (ny * wb) / 2);
  g.lineTo(ax - (nx * wa) / 2, ay - (ny * wa) / 2);
  g.closePath();
  g.fill();
  g.lineCap = 'round';
  const cols = [P.deep, P.mid, P.light, P.rim];
  for (let i = 0; i < I.vFibres; i++) {
    const u = r();
    const w = wa + (wb - wa) * u;
    const side = r() * 2 - 1;
    const edge = Math.abs(side) > 0.8;
    const x = ax + dx * u + (nx * w * side) / 2;
    const y = ay + dy * u + (ny * w * side) / 2;
    const l = len * (edge ? 0.012 + r() * 0.03 : 0.03 + r() * 0.06);
    const a = edge ? Math.atan2(ny * side, nx * side) + (r() - 0.5) * 1.6 : Math.atan2(dy, dx) + (r() - 0.5) * 0.5;
    g.strokeStyle = cols[side < -0.2 ? (r() < 0.5 ? 0 : 1) : r() < 0.35 ? 3 : 2]!;
    g.globalAlpha = 0.35 + r() * 0.55;
    g.lineWidth = Math.max(1, len * 0.0025 * (0.6 + r()));
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.globalAlpha = 0.7;
  g.strokeStyle = P.rim;
  g.lineWidth = Math.max(1, len * 0.004);
  g.setLineDash([len * 0.022, len * 0.018]);
  g.beginPath();
  g.moveTo(ax + dx * 0.06, ay + dy * 0.06);
  g.lineTo(ax + dx * 0.9, ay + dy * 0.9);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class Intro {
  // 0 logo, 1 splash, 2 closed.
  state = 0;
  private readonly el: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private vImg: HTMLCanvasElement | null = null;
  private glowImg: HTMLCanvasElement | null = null;
  private dustImg: HTMLCanvasElement | null = null;
  private splashImg: HTMLCanvasElement | null = null;
  private W = 0;
  private H = 0;
  private t0 = 0;
  private splashT0 = 0;
  private raf = 0;
  // Motes: x, y (share of the screen), drift speed, size; a fixed pool.
  private readonly motes = new Float32Array(I.motes * 4);
  private readonly frameFn = (now: number): void => this.frame(now);
  private readonly resizeFn = (): void => this.fit();

  constructor(root: HTMLElement, private readonly onSplash: () => void) {
    this.el = make('canvas', 'intro', root) as HTMLCanvasElement;
    this.g = this.el.getContext('2d')!;
    const r = rng(I.seed);
    for (let i = 0; i < I.motes; i++) {
      this.motes[i * 4] = r();
      this.motes[i * 4 + 1] = r();
      this.motes[i * 4 + 2] = 0.2 + r() * 0.8;
      this.motes[i * 4 + 3] = 0.5 + r();
    }
    this.fit();
    window.addEventListener('resize', this.resizeFn);
    this.el.addEventListener('pointerdown', (e) => {
      if (this.state !== 0) return;
      e.preventDefault();
      this.skip();
    });
    this.t0 = performance.now();
    if (!I.logoOn) this.skip();
    this.raf = requestAnimationFrame(this.frameFn);
  }

  // The logo is over: show the splash and the "Tap to begin" card.
  skip(): void {
    if (this.state !== 0) return;
    this.state = 1;
    this.splashT0 = performance.now();
    setFlag(this.el, 'splash', true);
    this.onSplash();
  }

  close(): void {
    if (this.state === 2) return;
    this.state = 2;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resizeFn);
    this.el.remove();
    this.vImg = null;
    this.glowImg = null;
    this.dustImg = null;
    this.splashImg = null;
  }

  private fit(): void {
    const pr = Math.min(window.devicePixelRatio || 1, I.maxPixelRatio);
    const W = Math.max(1, Math.round(window.innerWidth * pr));
    const H = Math.max(1, Math.round(window.innerHeight * pr));
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.el.width = W;
    this.el.height = H;
    this.bakeV();
    this.bakeSplash();
  }

  private vSize(): number {
    return Math.min(this.W, this.H) * I.vSize;
  }

  private bakeV(): void {
    const W = this.W;
    const H = this.H;
    const s = this.vSize();
    const c = canvas(W, H);
    const g = c.getContext('2d')!;
    const cx = W / 2;
    const y0 = H / 2 - s * 0.55;
    const y1 = y0 + s;
    const gc = canvas(W, H);
    const gg = gc.getContext('2d')!;
    const glow = gg.createRadialGradient(cx - s * 0.3, y0, 0, cx - s * 0.3, y0, s * 1.3);
    glow.addColorStop(0, 'rgba(' + F.beamRgb + ',' + I.vGlow + ')');
    glow.addColorStop(1, 'rgba(' + F.beamRgb + ',0)');
    gg.fillStyle = glow;
    gg.fillRect(0, 0, W, H);
    this.glowImg = gc;
    const r = rng(I.seed + 1);
    // Thin right arm first, the thick left arm over it, like a serif V.
    feltArm(g, cx + s * I.vSpread, y0, s * I.vThin, cx + s * 0.02, y1, s * 0.035, r);
    feltArm(g, cx - s * I.vSpread, y0, s * I.vThick, cx - s * 0.01, y1, s * 0.04, r);
    this.vImg = c;
    // The hero's sprite, baked at sprite units times k (fluffR * k = the dust's radius).
    const R = s * I.vDustK;
    const k = R / F.fluffR;
    const d = canvas(Math.ceil(R * 2.4), Math.ceil(R * 2.4));
    const dg = d.getContext('2d')!;
    dg.translate(d.width / 2, d.height / 2);
    dg.scale(k, k);
    bakeHeroDust(dg, 0, 0);
    this.dustImg = d;
  }

  private bakeSplash(): void {
    const W = this.W;
    const H = this.H;
    const c = canvas(W, H);
    const g = c.getContext('2d')!;
    const r = rng(I.seed + 2);
    const fy = H * I.floorK;
    const wall = g.createLinearGradient(0, 0, 0, fy);
    wall.addColorStop(0, F.wallTop);
    wall.addColorStop(1, F.wallBottom);
    g.fillStyle = wall;
    g.fillRect(0, 0, W, H);
    // The sunbeam, leaning in from the upper left (the one warm light).
    const bx0 = W * I.beamX0;
    const bx1 = W * I.beamX1;
    const lean = W * I.beamLean;
    const beam = g.createLinearGradient(0, 0, lean, fy);
    beam.addColorStop(0, 'rgba(' + F.beamRgb + ',' + I.beamAlpha + ')');
    beam.addColorStop(1, 'rgba(' + F.beamRgb + ',' + I.beamAlpha * 0.35 + ')');
    g.save();
    g.filter = 'blur(' + Math.round(H * 0.012) + 'px)';
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(bx0, -H * 0.05);
    g.lineTo(bx1, -H * 0.05);
    g.lineTo(bx1 + lean, fy + H * 0.05);
    g.lineTo(bx0 + lean, fy + H * 0.05);
    g.closePath();
    g.fill();
    g.restore();
    const beamAt = (x: number, y: number): boolean => {
      const u = y / fy;
      return x > bx0 + lean * u && x < bx1 + lean * u;
    };
    // Mu, the Goliath: its front fills the right of the screen, the rest off the edge.
    const mx = W * I.muX;
    const top = H * I.muTop;
    const bot = fy + H * 0.015;
    const rad = (bot - top) * 0.55;
    const body = g.createLinearGradient(0, top, 0, bot);
    body.addColorStop(0, I.muTopCol);
    body.addColorStop(0.55, I.muMidCol);
    body.addColorStop(1, I.muLowCol);
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(W * 1.2, top);
    g.lineTo(mx + rad, top);
    g.quadraticCurveTo(mx, top, mx, top + rad);
    g.lineTo(mx, bot - rad * 0.3);
    g.quadraticCurveTo(mx, bot, mx + rad * 0.3, bot);
    g.lineTo(W * 1.2, bot);
    g.closePath();
    g.fill();
    // Warm rim on its front edge where the beam reaches it.
    g.strokeStyle = 'rgba(' + F.beamRgb + ',0.55)';
    g.lineWidth = Math.max(2, H * 0.006);
    g.beginPath();
    g.moveTo(mx + rad, top);
    g.quadraticCurveTo(mx, top, mx, top + rad);
    g.lineTo(mx, bot - rad * 0.3);
    g.stroke();
    // The bumper band, the lidar turret and the seam on top.
    const by = top + (bot - top) * 0.58;
    g.fillStyle = I.muBandCol;
    g.fillRect(mx + W * 0.002, by, W, (bot - top) * 0.16);
    const tw = W * 0.12;
    const tx = mx + W * 0.2;
    const tg = g.createLinearGradient(tx, 0, tx + tw, 0);
    tg.addColorStop(0, I.muLowCol);
    tg.addColorStop(0.35, I.muTurretCol);
    tg.addColorStop(1, I.muLowCol);
    g.fillStyle = tg;
    g.beginPath();
    g.roundRect(tx, top - H * 0.075, tw, H * 0.09, H * 0.02);
    g.fill();
    g.fillStyle = I.muBandCol;
    g.fillRect(tx + tw * 0.08, top - H * 0.045, tw * 0.84, H * 0.012);
    // The front's curve turns away from the light: shade its left edge.
    const fr = g.createLinearGradient(mx, 0, mx + W * 0.08, 0);
    fr.addColorStop(0, 'rgba(60,52,44,0.35)');
    fr.addColorStop(1, 'rgba(60,52,44,0)');
    g.fillStyle = fr;
    g.beginPath();
    g.moveTo(mx + rad, top);
    g.quadraticCurveTo(mx, top, mx, top + rad);
    g.lineTo(mx, bot);
    g.lineTo(mx + W * 0.08, bot);
    g.lineTo(mx + W * 0.08, top);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    g.lineWidth = Math.max(1, H * 0.003);
    g.beginPath();
    g.moveTo(mx + rad * 0.4, top + (bot - top) * 0.2);
    g.lineTo(W, top + (bot - top) * 0.2);
    g.stroke();
    // The side brush, splayed on the carpet ahead of it.
    g.strokeStyle = I.muBrushCol;
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const a = Math.PI * (0.62 + r() * 0.5);
      const l = H * (0.07 + r() * 0.05);
      g.globalAlpha = 0.5 + r() * 0.4;
      g.lineWidth = Math.max(1, H * 0.0025);
      g.beginPath();
      g.moveTo(mx + W * 0.03, bot - H * 0.005);
      g.lineTo(mx + W * 0.03 + Math.cos(a) * l, bot - H * 0.005 + Math.sin(a) * l * 0.25);
      g.stroke();
    }
    g.globalAlpha = 1;
    // The carpet: a fibre forest at the dust's scale.
    const C = F.carpet;
    const floor = g.createLinearGradient(0, fy, 0, H);
    floor.addColorStop(0, C.base);
    floor.addColorStop(1, C.dark);
    g.fillStyle = floor;
    g.fillRect(0, fy, W, H - fy);
    // Mu's shadow on the carpet: a flat ellipse under its front.
    g.save();
    g.translate(mx + W * 0.1, fy + H * 0.02);
    g.scale(1, 0.22);
    const shade = g.createRadialGradient(0, 0, 0, 0, 0, W * 0.4);
    shade.addColorStop(0, 'rgba(0,0,0,0.6)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shade;
    g.fillRect(-W * 0.5, -W * 0.5, W, W);
    g.restore();
    const fc = [C.dark, C.base, C.mid, C.light];
    for (let i = 0; i < I.fibres; i++) {
      const x = r() * W;
      const y = fy + r() * (H - fy);
      const h = H * (0.03 + r() * 0.07) * (0.4 + (0.6 * (y - fy)) / (H - fy + 1));
      const lit = beamAt(x, fy) && x < mx;
      g.strokeStyle = fc[lit ? 2 + (r() < 0.5 ? 1 : 0) : r() < 0.6 ? 0 : 1]!;
      g.globalAlpha = 0.5 + r() * 0.5;
      g.lineWidth = Math.max(1, H * 0.003 * (0.6 + r()));
      const lx = (r() - 0.5) * h * 0.5;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + lx * 0.2, y - h * 0.6, x + lx, y - h);
      g.stroke();
    }
    g.globalAlpha = 1;
    // The dustball, small in the light, facing the machine.
    const R = H * I.dustK;
    const dx = W * I.dustX;
    const dy = fy - R * 0.55;
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath();
    g.ellipse(dx, fy + R * 0.12, R * 0.9, R * 0.18, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(dx, dy);
    g.scale(R / F.fluffR, R / F.fluffR);
    bakeHeroDust(g, 0, 0);
    g.restore();
    // Front fibres over the dust's feet, so he stands in the carpet.
    for (let i = 0; i < 60; i++) {
      const x = dx + (r() - 0.5) * R * 2.4;
      const h = R * (0.2 + r() * 0.35);
      g.strokeStyle = fc[2 + (r() < 0.5 ? 1 : 0)]!;
      g.globalAlpha = 0.6 + r() * 0.4;
      g.lineWidth = Math.max(1, H * 0.003);
      g.beginPath();
      g.moveTo(x, fy + R * 0.2);
      g.lineTo(x + (r() - 0.5) * h * 0.4, fy + R * 0.2 - h);
      g.stroke();
    }
    g.globalAlpha = 1;
    // The title: the hanzi, then the name, letter-spaced.
    g.textBaseline = 'alphabetic';
    g.fillStyle = I.titleCol;
    g.shadowColor = 'rgba(0,0,0,0.7)';
    g.shadowBlur = H * 0.012;
    g.font = '700 ' + Math.round(H * I.titleK) + 'px ' + I.hanFont;
    g.fillText('無塵', W * I.titleX, H * I.titleY);
    g.font = Math.round(H * I.titleK * 0.3) + 'px ' + I.latinFont;
    g.fillStyle = F.dust.rim;
    let x = W * I.titleX + H * 0.006;
    const word = I.titleLatin;
    for (let i = 0; i < word.length; i++) {
      const ch = word.charAt(i);
      g.fillText(ch, x, H * (I.titleY + I.titleK * 0.42));
      x += g.measureText(ch).width + H * I.titleK * 0.09;
    }
    g.shadowBlur = 0;
    // The documentary finish: vignette and grain.
    const vig = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,' + I.vignette + ')');
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,240,220,0.05)';
    for (let i = 0; i < I.grain; i++) g.fillRect(r() * W, r() * H, 1, 1);
    this.splashImg = c;
  }

  // @hot
  // Motes drift up through the beam; t in seconds.
  private drawMotes(g: CanvasRenderingContext2D, t: number, alpha: number, xOff: number): void {
    const W = this.W;
    const H = this.H;
    g.fillStyle = MOTE_COL;
    for (let i = 0; i < I.motes; i++) {
      const k = i * 4;
      const u = (this.motes[k + 1]! - t * 0.02 * this.motes[k + 2]! + 10) % 1;
      const x = (W * (xOff + I.beamX0 + (I.beamX1 - I.beamX0) * this.motes[k]!) + W * I.beamLean * u) | 0;
      const y = (H * I.floorK * u) | 0;
      const sz = Math.max(1, H * 0.0035 * this.motes[k + 3]!);
      g.globalAlpha = alpha * (0.25 + 0.5 * Math.abs(Math.sin(t * 0.7 + i)));
      g.fillRect(x, y, sz, sz);
    }
    g.globalAlpha = 1;
  }

  private frame(now: number): void {
    if (this.state === 2) return;
    this.raf = requestAnimationFrame(this.frameFn);
    const g = this.g;
    const W = this.W;
    const H = this.H;
    if (this.state === 0) {
      const t = (now - this.t0) / 1000;
      if (t >= I.logoS) {
        this.skip();
        return;
      }
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      const fade = Math.min(1, t / I.fadeS, (I.logoS - t) / I.fadeS);
      g.globalAlpha = fade;
      g.drawImage(this.glowImg!, 0, 0);
      const s = this.vSize();
      const y0 = H / 2 - s * 0.55;
      const wipe = ease(t / I.drawS);
      g.save();
      g.beginPath();
      g.rect(0, 0, W, y0 + (s * 1.05 + H * 0.02) * wipe);
      g.clip();
      g.drawImage(this.vImg!, 0, 0);
      g.restore();
      const d = this.dustImg!;
      const u = ease((t - I.dropAt) / I.dropS);
      if (t > I.dropAt) {
        const yEnd = y0 + s * (1 - I.vDustUp);
        const yy = -d.height + (yEnd + d.height) * u;
        g.drawImage(d, W / 2 - d.width / 2, yy - d.height / 2);
      }
      this.drawMotes(g, t, fade, I.logoMoteX);
      g.globalAlpha = 1;
      return;
    }
    const t = (now - this.splashT0) / 1000;
    g.globalAlpha = 1;
    g.drawImage(this.splashImg!, 0, 0);
    // Mu's eye, slow and steady: it is watching.
    const pulse = 0.55 + 0.45 * Math.sin(t * I.eyeHz * Math.PI * 2);
    const ex = W * I.muX + W * 0.012;
    const ey = H * I.muTop + (H * I.floorK - H * I.muTop) * 0.66;
    g.fillStyle = I.eyeCol;
    g.globalAlpha = 0.25 * pulse;
    g.beginPath();
    g.arc(ex, ey, H * 0.03, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.6 + 0.4 * pulse;
    g.beginPath();
    g.arc(ex, ey, H * 0.009, 0, Math.PI * 2);
    g.fill();
    this.drawMotes(g, t, 1, 0);
    const fadeIn = 1 - Math.min(1, t / I.fadeS);
    if (fadeIn > 0) {
      g.globalAlpha = fadeIn;
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
    }
    g.globalAlpha = 1;
  }
  // @hot-end
}
