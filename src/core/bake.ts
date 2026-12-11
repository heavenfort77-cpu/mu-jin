// Baked layers (GDD 13): static art is drawn once into offscreen canvases.
// Android can drop canvas memory in the background, so every layer carries a sentinel
// pixel; probeAll() runs on resume and context restore and rebuilds lost layers.

export type Canvas2D = HTMLCanvasElement | OffscreenCanvas;
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface Layer {
  id: string;
  w: number;
  h: number;
  canvas: Canvas2D;
  bake: (ctx: Ctx2D, w: number, h: number) => void;
}

// The sentinel is the bottom-right pixel; bakers must leave it alone.
const SENT_R = 7;
const SENT_G = 11;
const SENT_B = 13;

function makeCanvas(w: number, h: number): Canvas2D {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function ctxOf(c: Canvas2D): Ctx2D {
  const ctx = c.getContext('2d') as Ctx2D | null;
  if (ctx === null) throw new Error('2d context unavailable');
  return ctx;
}

export class BakeCache {
  private readonly layers = new Map<string, Layer>();
  rebuilds = 0;

  // Bakes now. Call only under a loading or room card (decision 43).
  add(id: string, w: number, h: number, bake: (ctx: Ctx2D, w: number, h: number) => void): Canvas2D {
    const old = this.layers.get(id);
    if (old !== undefined) this.release(id);
    const canvas = makeCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    const layer: Layer = { id, w: canvas.width, h: canvas.height, canvas, bake };
    this.draw(layer);
    this.layers.set(id, layer);
    return canvas;
  }

  get(id: string): Canvas2D | null {
    const l = this.layers.get(id);
    return l === undefined ? null : l.canvas;
  }

  release(id: string): void {
    const l = this.layers.get(id);
    if (l === undefined) return;
    l.canvas.width = 1;
    l.canvas.height = 1;
    this.layers.delete(id);
  }

  // Returns how many layers were rebuilt.
  probeAll(): number {
    let n = 0;
    for (const l of this.layers.values()) {
      if (this.lost(l)) {
        this.draw(l);
        n++;
      }
    }
    this.rebuilds += n;
    return n;
  }

  // Test hook: blank every layer as a dropped canvas would be.
  debugLoseAll(): void {
    for (const l of this.layers.values()) ctxOf(l.canvas).clearRect(0, 0, l.w, l.h);
  }

  size(): number {
    return this.layers.size;
  }

  private lost(l: Layer): boolean {
    try {
      const ctx = ctxOf(l.canvas);
      const maybe = ctx as unknown as { isContextLost?: () => boolean };
      if (typeof maybe.isContextLost === 'function' && maybe.isContextLost()) return true;
      const p = ctx.getImageData(l.w - 1, l.h - 1, 1, 1).data;
      return p[0] !== SENT_R || p[1] !== SENT_G || p[2] !== SENT_B;
    } catch {
      return true;
    }
  }

  private draw(l: Layer): void {
    const ctx = ctxOf(l.canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, l.w, l.h);
    l.bake(ctx, l.w, l.h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgb(' + SENT_R + ',' + SENT_G + ',' + SENT_B + ')';
    ctx.fillRect(l.w - 1, l.h - 1, 1, 1);
  }
}
