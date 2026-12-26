// View: letterboxed logical canvas (960x540; wider on touch screens, batch 141), pixel-ratio valve and the two tier axes
// (decisions 39-44): screen size sets the hair tier, measured frame time sets the rung.
// The rung and pixel ratio change only under the boot card and room cards.

import { CONFIG } from '../config';
import { VS } from './viewSize';

export type Rung = 'desktop' | 'phone';
export type HairTier = 'desktop' | 'phone';

export class View {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  rung: Rung = 'desktop';
  hairTier: HairTier = 'desktop';
  // Index into CONFIG.view.pixelRatioSteps.
  prStep = 0;
  cssScale = 1;
  backingScale = 1;
  portrait = false;
  // Locked by ?tier=desktop|phone&pr=1.5 in tests (studio rule: lock the tier in tests).
  locked = false;
  // Batch 141 (owner 2026-12-15, from his phone video: the picture was 572 x 322 of a 780 x 360
  // screen, "screen is cutoff"; chose "fill the whole screen" with the picture lifted above a
  // black caption bar): on a touch screen in landscape the view fills the screen's width by
  // showing more of the room (logicalW, up to CONFIG.view.touchMaxWidth) and the see-through
  // buttons sit on top of it. This replaces batch 138's free band right of the view.
  // btnK: the diamond's scale (1 = CONFIG.input sizes; never below the 44 px minimum target).
  // touch: the device's main pointer is a finger. Set once at load: the picture's size and the
  // portrait card belong to the screen and never change with the input he uses.
  touch = false;
  btnK = 1;
  logicalW: number = CONFIG.view.width;
  // Batch 139 (owner's phone, 2026-12-15: the grown bottom bar hid the dustball on the floor):
  // where two caption lines do not fit the letterbox bar, a strip this tall (CSS px) is kept
  // free under the view for them, and the view shrinks to make room; the bars never grow.
  captionStripPx = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (ctx === null) throw new Error('2d context unavailable');
    this.ctx = ctx;
  }

  pixelRatio(): number {
    const cap = CONFIG.view.pixelRatioSteps[this.prStep] ?? 1;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  // Cold: on boot, resize, orientation change and room cards only.
  fit(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.portrait = h > w;
    const short = Math.min(w, h);
    this.hairTier = short <= CONFIG.view.phoneHairTierMaxShortSidePx ? 'phone' : 'desktop';
    let s = Math.min(w / CONFIG.view.width, h / CONFIG.view.height);
    // Two caption lines need `need` CSS px; the bottom bar gives bar * s of it, the strip the rest.
    const C = CONFIG.captions;
    const font = Math.max(C.minFontPx, Math.min(C.maxFontPx, Math.round(CONFIG.view.height * s * C.fontK)));
    const need = Math.ceil(font * C.lineK * C.lines + C.padPx * 2 + C.marginPx * 2);
    if (need > CONFIG.doc.bar * s) s = Math.min(s, (h - need) / (CONFIG.view.height - CONFIG.doc.bar));
    this.captionStripPx = Math.max(0, need - CONFIG.doc.bar * s);
    const hv = h - this.captionStripPx;
    let lw: number = CONFIG.view.width;
    if (this.touch && !this.portrait) {
      // The view keeps its height and widens to the screen (never narrower than the design
      // width, never wider than the cap).
      lw = Math.max(CONFIG.view.width, Math.min(CONFIG.view.touchMaxWidth, Math.floor(w / s)));
    }
    // Kept ready on every device: the buttons can come at the first touch (Input.touchUi).
    const I = CONFIG.input;
    const dH = I.jumpButtonPx + I.buttonPx * 2 + I.diamondGapPx * 2;
    this.btnK = this.portrait ? 1 : Math.max(I.minTargetPx / I.buttonPx, Math.min(1, (h - I.bandMarginPx * 2) / dH, (h * I.diamondMaxScreenK) / dH));
    this.logicalW = lw;
    VS.w = lw;
    const left = (w - lw * s) / 2;
    this.cssScale = s;
    const cw = Math.round(lw * s);
    const ch = Math.round(CONFIG.view.height * s);
    this.canvas.style.width = cw + 'px';
    this.canvas.style.height = ch + 'px';
    this.canvas.style.left = Math.round(left) + 'px';
    this.canvas.style.top = Math.round((hv - ch) / 2) + 'px';
    const pw = Math.max(1, Math.round(cw * this.pixelRatio()));
    const ph = Math.max(1, Math.round(ch * this.pixelRatio()));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.backingScale = pw / lw;
  }

  // Under a card: apply a measured p95 own-work time. Returns true if anything changed.
  applyMeasurement(p95Ms: number): boolean {
    if (this.locked || p95Ms <= CONFIG.tier.budgetMs) return false;
    if (this.rung === 'desktop') {
      this.rung = 'phone';
      return true;
    }
    if (this.prStep < CONFIG.view.pixelRatioSteps.length - 1) {
      this.prStep++;
      this.fit();
      return true;
    }
    return false;
  }

  lock(rung: Rung, pr: number): void {
    this.locked = true;
    this.rung = rung;
    const i = CONFIG.view.pixelRatioSteps.indexOf(pr as (typeof CONFIG.view.pixelRatioSteps)[number]);
    this.prStep = i < 0 ? 0 : i;
    this.fit();
  }
}
