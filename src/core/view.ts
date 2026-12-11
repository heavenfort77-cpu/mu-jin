// View: letterboxed 960x540 logical canvas, pixel-ratio valve and the two tier axes
// (decisions 39-44): screen size sets the hair tier, measured frame time sets the rung.
// The rung and pixel ratio change only under the boot card and room cards.

import { CONFIG } from '../config';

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
    const s = Math.min(w / CONFIG.view.width, h / CONFIG.view.height);
    this.cssScale = s;
    const cw = Math.round(CONFIG.view.width * s);
    const ch = Math.round(CONFIG.view.height * s);
    this.canvas.style.width = cw + 'px';
    this.canvas.style.height = ch + 'px';
    this.canvas.style.left = Math.round((w - cw) / 2) + 'px';
    this.canvas.style.top = Math.round((h - ch) / 2) + 'px';
    const pw = Math.max(1, Math.round(cw * this.pixelRatio()));
    const ph = Math.max(1, Math.round(ch * this.pixelRatio()));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.backingScale = pw / CONFIG.view.width;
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
