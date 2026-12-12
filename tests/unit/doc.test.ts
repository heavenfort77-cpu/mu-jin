import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { BakeCache } from '../../src/core/bake';
import { Input } from '../../src/core/input';
import { Doc, Species } from '../../src/game/doc';
import { FeltArt } from '../../src/game/felt';
import { R1 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 22: the documentary layer and Macro Felt in the game.
const D = CONFIG.doc;
const HZ = CONFIG.loop.stepHz;

// A canvas stand-in that records draw calls (no pixels): enough to run every bake and draw.
class StubCanvas {
  width: number;
  height: number;
  static calls: string[] = [];
  constructor(w: number, h: number) {
    this.width = w;
    this.height = h;
  }
  getContext() {
    const grad = { addColorStop: () => undefined };
    return new Proxy({} as Record<string, unknown>, {
      get(t, k) {
        if (k in t) return t[k as string];
        if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => grad;
        return (...a: unknown[]) => {
          StubCanvas.calls.push(String(k));
          void a;
        };
      },
      set(t, k, v) {
        t[k as string] = v;
        return true;
      },
    });
  }
}

describe('documentary layer (batch 22)', () => {
  it('a first visit shows its chapter card and play waits under it; a second visit does not', () => {
    const w = new World();
    w.doc.on = true;
    w.enter(R1, 300);
    expect(w.doc.blocking()).toBe(true);
    const x = w.player.x;
    const inp = new Input();
    inp.moveX = 1;
    for (let i = 0; i < Math.round(D.chapterS * HZ) - 2; i++) w.step(inp);
    expect(w.player.x).toBe(x);
    for (let i = 0; i < 10; i++) w.step(inp);
    expect(w.doc.blocking()).toBe(false);
    expect(w.player.x).toBeGreaterThan(x);
    const seen = w.doc.seen;
    const d = new Doc();
    d.on = true;
    d.seen = seen;
    d.enter(R1.id);
    expect(d.blocking()).toBe(false);
  });

  it('a creature card shows once per save; letterbox eases in and holds through a short pause', () => {
    const d = new Doc();
    d.on = true;
    let saves = 0;
    d.onSeen = () => saves++;
    d.sight(Species.Mite, 100, 400);
    expect(d.cardT).toBe(0);
    for (let i = 0; i < D.cardS * HZ + 2; i++) d.step();
    expect(d.cardT).toBe(-1);
    d.sight(Species.Mite, 100, 400);
    expect(d.cardT).toBe(-1);
    expect(saves).toBe(1);
    d.speaking = true;
    for (let i = 0; i < D.barEaseS * HZ + 2; i++) d.step();
    expect(d.boxK).toBe(1);
    d.speaking = false;
    for (let i = 0; i < D.barHoldS * HZ - 2; i++) d.step();
    expect(d.boxK).toBe(1);
    for (let i = 0; i < (D.barHoldS + D.barEaseS) * HZ + 2; i++) d.step();
    expect(d.boxK).toBe(0);
  });

  it('felt sprites bake; the dustball, a mite and a room screen are one drawImage each', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const art = new FeltArt(new BakeCache());
      art.bakeSprites();
      for (let i = 0; i < 8 && !art.bakeStep(R1); i++);
      expect(art.roomReady(R1)).toBe(true);
      expect(art.chunks).toBe(Math.ceil(R1.w / CONFIG.view.width));
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      StubCanvas.calls = [];
      expect(art.drawDust(c, 100, 100, 20, 1, 1)).toBe(1);
      expect(art.drawMite(c, 100, 480, 1, 0.5, 1, 1)).toBe(1);
      expect(art.drawRoom(c, R1, 0)).toBe(1);
      expect(art.drawRoom(c, R1, 500)).toBe(2);
      expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(StubCanvas.calls.length);
    } finally {
      g.OffscreenCanvas = old;
    }
  });
});
