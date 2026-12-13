import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { BakeCache } from '../../src/core/bake';
import { Input } from '../../src/core/input';
import { Doc, Species } from '../../src/game/doc';
import { FeltArt, Kit, SLAB_H, SLAB_W } from '../../src/game/felt';
import { drawNest } from '../../src/game/hubArt';
import { R1, R3, R6, ROOMS } from '../../src/game/rooms';
import { Traps, TrapKind, TrapState } from '../../src/game/traps';
import { Prism, PMove } from '../../src/game/prism';
import { drawMuBody, MuLook, setMuFx } from '../../src/game/muArt';
import { drawFeatures } from '../../src/game/roomFeatures';
import { World } from '../../src/game/world';
import { Weapon } from '../../src/game/player';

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

// Batch 94: species cards 7-10 live in seen2 (save key doc2); chapter bits are untouched.
describe('species cards for the T2/T3 creatures (batch 94)', () => {
  const NEW = [Species.Fish, Species.Flea, Species.Roach, Species.Prism];
  const cardSteps = Math.round(D.cardS * HZ) + 2;

  it('each new kind has a card, shows once, and never sets a chapter bit', () => {
    const d = new Doc();
    d.on = true;
    for (const k of NEW) {
      d.sight(k, 100, 400);
      expect(d.cardT).toBe(0);
      expect(d.cardKind).toBe(k);
      for (let i = 0; i < cardSteps; i++) d.step();
      d.sight(k, 100, 400);
      expect(d.cardT).toBe(-1);
    }
    expect(d.seen).toBe(0);
    expect(d.seen2).toBe(0b1111);
    // The R1, R3 and R7 chapters (bits 9-11, where kinds 9 and 10 would have landed; the hub,
    // bit 8, has no chapter) still show.
    for (const room of [1, 2, 3]) {
      d.enter(room);
      expect(d.blocking()).toBe(true);
      for (let i = 0; i < Math.round(D.chapterS * HZ) + 2; i++) d.step();
    }
    expect(d.chapters).toBe(3);
  });

  it('an old save (no doc2) loads the new kinds as unseen and keeps every old bit; a new save round-trips', () => {
    const d = new Doc();
    d.on = true;
    // Every old species and the hub, R1, R3 chapters, as a save from before batch 94 holds them.
    const old = { doc: 0b1111111 | (0b111 << 8) } as Record<string, number>;
    d.load(old);
    expect(d.seen).toBe(old['doc']);
    expect(d.seen2).toBe(0);
    for (let k = 0; k < 7; k++) expect(d.saw(k)).toBe(true);
    for (const k of NEW) expect(d.saw(k)).toBe(false);
    d.sight(Species.Roach, 10, 10);
    expect(d.cardKind).toBe(Species.Roach);
    const f: Record<string, number> = {};
    d.store(f);
    expect(f['doc']).toBe(old['doc']);
    expect(f['doc2']).toBe(1 << (Species.Roach - 7));
    const e = new Doc();
    e.load(f);
    expect(e.saw(Species.Roach)).toBe(true);
    expect(e.saw(Species.Fish)).toBe(false);
    expect(e.seen).toBe(old['doc']);
  });

  it('every card string exists for kinds 0-10', async () => {
    const { STRINGS } = await import('../../src/config');
    for (let k = 0; k <= Species.Prism; k++) for (const key of ['title', 'latin', 'a', 'b']) expect(`doc.card.${key}.${k}` in STRINGS).toBe(true);
  });

  it('the world shows the silverfish card when one is near', () => {
    const w = new World();
    w.doc.on = true;
    // R1's mites would show their own card first: mark the old kinds seen.
    w.doc.seen = 0b1111111;
    w.enter(R1, 300);
    for (let i = 0; i < Math.round(D.chapterS * HZ) + 2; i++) w.step(new Input());
    expect(w.doc.cardT).toBe(-1);
    const f = w.fish.pool.acquire();
    expect(f).not.toBeNull();
    f!.x = w.player.x + 40;
    f!.y = w.player.y;
    w.step(new Input());
    expect(w.doc.saw(Species.Fish)).toBe(true);
  });
});

// Batches 97+: the kit atlas bakes and every cell is one drawImage.
describe('kit atlas (batches 97+)', () => {
  it('bakes every kit cell; each draws as one drawImage', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const art = new FeltArt(new BakeCache());
      art.bakeSprites();
      expect(art.kit).not.toBeNull();
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      StubCanvas.calls = [];
      for (const id of Object.values(Kit)) {
        expect(art.drawKit(c, id, 100, 100, 1)).toBe(1);
        expect(art.drawKitBox(c, id, 100, 100, 20, 10)).toBe(1);
      }
      expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(Object.values(Kit).length * 2);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 104: doors, cables, cords and the plug draw from the kit (no box fills), cut or not.
  it('room features draw in felt in every room, cut and uncut', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const art = new FeltArt(new BakeCache());
      art.bakeSprites();
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      let rooms = 0;
      for (const room of ROOMS) {
        for (const cut of [false, true]) {
          StubCanvas.calls = [];
          const n = drawFeatures(c, room, 0, cut, cut, -1, cut, true, art);
          let want = 0;
          const d = room.doors;
          // Batch 110: cracks are a felt cell too, and the warm air is airBands wisps per column.
          for (let i = 0; i < d.length; i += 8) if (d[i + 7] === 0 || d[i + 7] === 3 || d[i + 7] === 4 || !room.hubArt) want++;
          want += (room.updrafts.length / 4) * CONFIG.features.airBands;
          if (room.cableAX >= 0) want += cut ? 4 : 1;
          if (room.cordX !== undefined) want += cut ? 4 : 1;
          if (room.plugSolid >= 0) want++;
          if (room.vent !== undefined) want++;
          expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(want);
          expect(n).toBeGreaterThanOrEqual(want);
          if (want > 0) rooms++;
        }
      }
      expect(rooms).toBeGreaterThan(10);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 107: platforms tile the slab cell (no box fills); the nest is one drawImage.
  it('felt slabs tile and the nest draws from the kit', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const art = new FeltArt(new BakeCache());
      art.bakeSprites();
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      for (const [w, h] of [[120, 12], [22, 230], [500, 250], [300, 20], [80, 380]] as const) {
        StubCanvas.calls = [];
        const n = art.drawSlab(c, Kit.SlabPile, 10, 10, w, h);
        const rows = h <= SLAB_H ? 1 : 1 + Math.ceil((h - SLAB_H) / (SLAB_H - 48));
        const want = Math.ceil(w / SLAB_W) * rows + 2;
        expect(n).toBe(want);
        expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(want);
        expect(StubCanvas.calls.filter((k) => k === 'fillRect').length).toBe(0);
      }
      StubCanvas.calls = [];
      expect(drawNest(c, 100, 400, true, art)).toBe(1);
      expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(1);
      expect(StubCanvas.calls.filter((k) => k === 'ellipse' || k === 'arc').length).toBe(0);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 108: the felt HUD draws only kit images (no circles, bars or lines), crack included.
  it('HUD tufts, gauge, Static and Heat draw from the kit', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const w = new World() as unknown as { art: FeltArt; player: { wisps: number; dust: number; dustCap: number; cling: boolean; static: number }; mu: { on: boolean; heat: number; heatMax: () => number; drawHud: (c: CanvasRenderingContext2D, a: FeltArt) => number }; drawHud: (c: CanvasRenderingContext2D) => number; drawStatic: (c: CanvasRenderingContext2D) => number };
      w.art = new FeltArt(new BakeCache());
      w.art.bakeSprites();
      const P = CONFIG.player;
      w.player.wisps = P.maxWisps / 2;
      w.player.dust = P.dustMax * 0.6;
      w.player.dustCap = P.dustMax * 0.7;
      w.player.cling = true;
      w.player.static = CONFIG.stat.max / 2;
      w.mu.on = true;
      w.mu.heat = w.mu.heatMax() * 0.4;
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      StubCanvas.calls = [];
      const n = w.drawHud(c) + w.drawStatic(c) + w.mu.drawHud(c, w.art);
      const shapes = StubCanvas.calls.filter((k) => k === 'fillRect' || k === 'arc' || k === 'lineTo' || k === 'ellipse').length;
      expect(shapes).toBe(0);
      expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(n);
      expect(n).toBeGreaterThan(12);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 109: in felt, a shut gate is the room's lint curtain; the fights draw no box gate, and
  // the Lens, the Thimble and cable B are kit images.
  it('fight gates, pickups and cable B draw in felt', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const w = new World() as unknown as { art: FeltArt; arena: { fightOn: boolean; lensX: number; cableCut: boolean; draw: (c: CanvasRenderingContext2D, r: typeof R1, a: FeltArt) => number }; den: { fightOn: boolean; shieldX: number; draw: (c: CanvasRenderingContext2D, r: typeof R3, a: FeltArt) => number } };
      w.art = new FeltArt(new BakeCache());
      w.art.bakeSprites();
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      for (const room of [R1, R3]) {
        w.art.startRoom(room);
        while (!w.art.bakeStep(room));
        expect(w.art.feltGate(room)).toBe(true);
      }
      w.art.startRoom(R1);
      while (!w.art.bakeStep(R1));
      for (const cut of [false, true]) {
        w.arena.fightOn = true;
        w.arena.lensX = R1.arenaX + 300;
        w.arena.cableCut = cut;
        StubCanvas.calls = [];
        const n = w.arena.draw(c, R1, w.art);
        expect(StubCanvas.calls.filter((k) => k === 'fillRect' || k === 'arc').length).toBe(0);
        expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(n);
      }
      w.art.startRoom(R3);
      while (!w.art.bakeStep(R3));
      w.den.fightOn = true;
      w.den.shieldX = R3.denX + 300;
      StubCanvas.calls = [];
      const n = w.den.draw(c, R3, w.art);
      expect(StubCanvas.calls.filter((k) => k === 'fillRect' || k === 'arc').length).toBe(0);
      expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBe(n);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 110: traps' attacks, the Prism's light and Mu's tells draw only kit images.
  it('attack and effect shapes draw from the kit', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const art = new FeltArt(new BakeCache());
      art.bakeSprites();
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      const shapes = (): number => StubCanvas.calls.filter((k) => k === 'fillRect' || k === 'arc' || k === 'lineTo' || k === 'ellipse').length;
      const room = { traps: Float32Array.of(100, TrapKind.Vent, 300, TrapKind.Snap, 500, TrapKind.Spark), floorY: 400 } as unknown as typeof R1;
      for (const st of [TrapState.Tell, TrapState.Active]) {
        const tr = new Traps();
        tr.spawn(room);
        for (let i = 0; i < 3; i++) {
          tr.state[i] = st;
          tr.t[i] = 9;
        }
        StubCanvas.calls = [];
        tr.draw(c, room, art);
        expect(shapes()).toBe(0);
      }
      art.startRoom(R6);
      while (!art.bakeStep(R6));
      const pr = new Prism();
      pr.spawn(R6);
      for (const mv of [PMove.Sweep, PMove.Split]) {
        pr.state = mv;
        pr.beamN = 3;
        StubCanvas.calls = [];
        pr.draw(c, R6, art);
        expect(shapes()).toBe(0);
      }
      setMuFx(art);
      const k = new MuLook();
      k.lensRed = true;
      k.slit = true;
      k.intake = 1;
      k.intakeGlow = true;
      k.brush = 1;
      k.glint = true;
      StubCanvas.calls = [];
      drawMuBody(c, 500, 400, k);
      expect(shapes()).toBe(0);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 111: the Lens pips and the hub's Mu glimpse are kit images (no circles or boxes).
  it('pips and the glimpse draw from the kit', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const w = new World() as unknown as { art: FeltArt; player: { pips: number }; glimpseT: number; drawPips: (c: CanvasRenderingContext2D) => number; drawGlimpse: (c: CanvasRenderingContext2D) => number };
      w.art = new FeltArt(new BakeCache());
      w.art.bakeSprites();
      setMuFx(w.art);
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      const shapes = (): number => StubCanvas.calls.filter((k) => k === 'fillRect' || k === 'arc' || k === 'lineTo' || k === 'ellipse').length;
      w.player.pips = 2;
      StubCanvas.calls = [];
      w.drawPips(c);
      expect(shapes()).toBe(0);
      w.glimpseT = 10;
      StubCanvas.calls = [];
      w.drawGlimpse(c);
      expect(shapes()).toBe(0);
      expect(StubCanvas.calls.filter((k) => k === 'drawImage').length).toBeGreaterThan(2);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 111: a room change holds the fade at black until the new room's felt is baked, so the
  // box fallback never shows under the lifting fade.
  it('room fade lifts only once the new room is baked', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const w = new World() as unknown as { art: FeltArt; fadeT: number; fadeHolds: number; room: typeof R1; enter: (r: typeof R1, x: number) => void; startFade: (r: typeof R1, x: number, respawn: boolean) => void; step: (i: Input) => void };
      w.art = new FeltArt(new BakeCache());
      w.art.bakeSprites();
      w.enter(R1, 300);
      while (!w.art.bakeStep(R1));
      w.startFade(R3, 200, false);
      const inp = new Input();
      const half = Math.round(CONFIG.world.roomFadeS * CONFIG.loop.stepHz);
      let lifted = 0;
      for (let i = 0; i < 400 && w.fadeT >= 0; i++) {
        w.step(inp);
        if (w.fadeT > half) {
          lifted++;
          expect(w.room).toBe(R3);
          expect(w.art.roomReady(R3)).toBe(true);
        }
      }
      expect(w.fadeT).toBe(-1);
      expect(lifted).toBeGreaterThan(0);
      expect(w.fadeHolds).toBeGreaterThan(0);
    } finally {
      g.OffscreenCanvas = old;
    }
  });

  // Batch 105: each weapon's HUD icon is one felt drawImage (the Lens adds its pips; the Wire
  // shows its own coil even before the Lens is owned).
  it('HUD weapon icons draw from the kit', () => {
    const g = globalThis as unknown as { OffscreenCanvas?: unknown };
    const old = g.OffscreenCanvas;
    g.OffscreenCanvas = StubCanvas;
    try {
      const w = new World();
      w.art = new FeltArt(new BakeCache());
      w.art.bakeSprites();
      const c = new StubCanvas(1, 1).getContext() as unknown as CanvasRenderingContext2D;
      const gear = (w as unknown as { drawGear: (x: CanvasRenderingContext2D) => number }).drawGear.bind(w);
      const imgs = (): number => StubCanvas.calls.filter((k) => k === 'drawImage').length;
      const strokes = (): number => StubCanvas.calls.filter((k) => k === 'stroke').length;
      for (const [weap, lens, want] of [[Weapon.Pin, false, 1], [Weapon.Shield, false, 1], [Weapon.Wire, false, 1], [Weapon.Needle, false, 0], [Weapon.Needle, true, 1], [Weapon.Lens, true, 1 + CONFIG.lens.pipsMax]] as const) {
        w.player.weapon = weap;
        w.arena.lensOwned = lens;
        StubCanvas.calls = [];
        gear(c);
        expect(imgs()).toBe(want);
        expect(strokes()).toBe(0);
      }
    } finally {
      g.OffscreenCanvas = old;
    }
  });
});
