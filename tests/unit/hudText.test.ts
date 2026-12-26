import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS, type StringKey } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { VS } from '../../src/core/viewSize';
import { R1, R4 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Playtest 2026-12-26 (text): the gear card had no plate and was lost over bright rooms; the boss
// name (10.3 px) and the room stamp (7.7 px) were too small on a phone; the boss bar lay across
// the letterbox bar's edge; a touch button kept its lit look after its hold was dropped.
// Drawn by the real World.draw into a recording context.
type Rect = { x0: number; y0: number; x1: number; y1: number; fill: string };
type Text = { t: string; x: number; y: number; font: string; fill: string };
const W = CONFIG.world;
const D = CONFIG.doc;
const AR = CONFIG.eliteArena;

function draw(w: World, touch: boolean, viewW: number): { rects: Rect[]; texts: Text[] } {
  const rects: Rect[] = [];
  const texts: Text[] = [];
  const own: Record<string, unknown> = {
    fillRect(x: number, y: number, rw: number, h: number) { rects.push({ x0: x, y0: y, x1: x + rw, y1: y + h, fill: String(own['fillStyle']) }); },
    fillText(t: string, x: number, y: number) { texts.push({ t, x, y, font: String(own['font']), fill: String(own['fillStyle']) }); },
    measureText: () => ({ width: 0 }),
  };
  const grad = { addColorStop: () => undefined };
  const ctx = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : k.startsWith('create') ? () => grad : () => undefined) });
  const was = VS.w;
  VS.w = viewW;
  w.draw(ctx as unknown as CanvasRenderingContext2D, 0, 1, touch);
  VS.w = was;
  return { rects, texts };
}

const px = (font: string): number => Number(/([\d.]+)px/.exec(font)![1]);
const rgba = (c: string): number[] => (c.startsWith('#') ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(1) : /\(([^)]+)\)/.exec(c)![1]!.split(',').map(Number));
const over = (c: number[], back: number[]): number[] => back.map((b, i) => c[3]! * c[i]! + (1 - c[3]!) * b);
const lum = (c: number[]): number => {
  const l = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * l[0]! + 0.7152 * l[1]! + 0.0722 * l[2]!;
};
// The letters' box: tall letters reach 0.74 of the size above the baseline, tails 0.21 below.
const top = (t: Text): number => t.y - 0.74 * px(t.font);
const bottom = (t: Text): number => t.y + 0.21 * px(t.font);

// The plate under a text: around all of it at em per letter (the widest measured in Chrome), and
// dark enough for 4.5:1 over black, grey and white.
function onPlate(rects: Rect[], t: Text, em: number, what: string): Rect {
  const half = (t.t.length * em * px(t.font)) / 2;
  const p = rects.find((r) => r.fill === W.colHudPlate && r.y0 <= top(t) && r.y1 >= bottom(t) && r.x0 <= t.x - half && r.x1 >= t.x + half);
  expect(p, what + ': a plate around the text').toBeDefined();
  for (const back of [0, 128, 255]) {
    const b = over(rgba(p!.fill), [back, back, back]);
    const [hi, lo] = [lum(over(rgba(t.fill), b)), lum(b)].sort((m, n) => n - m);
    expect((hi! + 0.05) / (lo! + 0.05), what + ' over ' + back).toBeGreaterThanOrEqual(4.5);
  }
  return p!;
}
// The health tufts, Dust bar and weapon icon end here.
const CORNER = CONFIG.lens.iconX + CONFIG.lens.iconR;
// View.fit draws the picture at 0.642 on a phone, 1165 wide at 748x360 and 996 at 640x360; a
// 1024x768 tablet at 1.067, 960 wide.
const PHONE = 0.642;
const TOUCH = [[1165, PHONE], [996, PHONE], [960, 1.067]] as const;

function boss(): World {
  const w = new World();
  w.enter(R4, 300);
  w.warden.fightOn = true;
  expect(w.bossHealth()).toBeGreaterThanOrEqual(0);
  return w;
}
const stamp = (w: World): { stampRoom: number; stampT: number } => w.doc as unknown as { stampRoom: number; stampT: number };
const bar = (rects: Rect[]): Rect => rects.find((r) => r.fill === W.colBossBack)!;

describe('HUD texts can be read (playtest 2026-12-26, text)', () => {
  it('every gear card sits on its own plate inside the picture, with its second line', () => {
    const w = new World();
    w.enter(R1, 400);
    const keys = (Object.keys(STRINGS) as StringKey[]).filter((k) => k.startsWith('card.') && !k.endsWith('Touch') && k !== 'card.swapHint');
    expect(keys.length).toBeGreaterThanOrEqual(20);
    for (const touch of [false, true]) {
      for (const key of keys) {
        w.arena.showCard(key, key === 'card.lens' ? 'card.swapHint' : null);
        const { rects, texts } = draw(w, touch, 960);
        const line = texts.find((t) => t.font === AR.cardFont)!;
        const p = onPlate(rects, line, line.t.length > 6 ? 0.53 : 0.58, line.t);
        expect(p.x0, line.t).toBeGreaterThanOrEqual(0);
        expect(p.y0, 'clear of the goal line').toBeGreaterThanOrEqual(W.goalPlateY + W.goalPlateHTouch);
        if (key !== 'card.lens') continue;
        expect(onPlate(rects, texts.find((t) => t.t === STRINGS['card.swapHint'])!, 0.48, 'second line')).toBe(p);
      }
    }
  });

  it('desktop: the boss bar and its name are wholly under the letterbox bar', () => {
    const { rects, texts } = draw(boss(), false, 960);
    const b = bar(rects);
    const name = texts.find((t) => t.t === STRINGS['boss.warden'])!;
    expect(b.y0).toBeGreaterThanOrEqual(D.bar);
    expect(top(name)).toBeGreaterThanOrEqual(b.y1);
    expect(bottom(name), 'clear of the notice').toBeLessThanOrEqual(CONFIG.captions.noticeY);
  });

  for (const [viewW, scale] of TOUCH) {
    it(`touch, ${viewW} wide: the boss name is 12 px or more on its plate, clear of its neighbours`, () => {
      for (const k of ['boss.elite', 'boss.matriarch', 'boss.warden', 'boss.prism'] as const) {
        const w = boss();
        w.bossHealth = () => { w.bossName = k; return 0.5; };
        const { rects, texts } = draw(w, true, viewW);
        const name = texts.find((t) => t.t === STRINGS[k])!;
        expect(px(name.font) * PHONE).toBeGreaterThanOrEqual(12);
        const p = onPlate(rects, name, 0.566, k);
        const b = bar(rects);
        expect(b.x0, 'name beside the bar').toBeGreaterThanOrEqual(name.x + (name.t.length * 0.566 * px(name.font)) / 2);
        expect([b.y0 >= p.y0, b.y1 <= p.y1, b.x1 <= p.x1]).toEqual([true, true, true]);
        expect(p.y0, 'letterbox bar').toBeGreaterThanOrEqual(D.bar);
        expect(p.y1, 'species card').toBeLessThanOrEqual(D.card.y);
        expect(p.x0, 'health corner').toBeGreaterThanOrEqual(CORNER);
      }
    });

    it(`touch, ${viewW} wide: every room stamp is 12 px or more on its plate inside the letterbox bar`, () => {
      const w = new World();
      w.doc.on = true;
      for (let r = 0; r < 12; r++) {
        stamp(w).stampRoom = r;
        stamp(w).stampT = Math.round(D.stampS * 30);
        const { rects, texts } = draw(w, true, viewW);
        const s = texts.find((t) => t.t === STRINGS[('doc.stamp.' + r) as StringKey])!;
        expect(px(s.font) * PHONE).toBeGreaterThanOrEqual(12);
        const p = onPlate(rects, s, 0.608, s.t);
        expect(p.y1, 'goal line and boss bar').toBeLessThanOrEqual(D.bar);
        expect(p.x0, 'health corner').toBeGreaterThanOrEqual(CORNER);
        // The pause button: 52 CSS px from the screen's right edge.
        expect(p.x1, 'pause button').toBeLessThanOrEqual(viewW - 52 / scale);
      }
    });
  }

  it("the stamp waits while Mu's caption is up in the top bar", () => {
    const w = new World();
    w.doc.on = true;
    stamp(w).stampRoom = 1;
    stamp(w).stampT = 60;
    const shown = (): boolean => draw(w, true, 1165).texts.some((t) => t.t === STRINGS['doc.stamp.1']);
    expect(shown()).toBe(true);
    w.doc.muSpeaking = true;
    for (let i = 0; i < D.stampS * CONFIG.loop.stepHz; i++) w.doc.step();
    expect(shown()).toBe(false);
    w.doc.muSpeaking = false;
    expect(shown()).toBe(true);
  });
});

describe('a touch button loses its lit look with its hold (playtest 2026-12-26, text)', () => {
  const lit = new Set<string>();
  const press: Record<string, (e: unknown) => void> = {};
  const el = (name: string): unknown => ({
    name,
    classList: { toggle: (c: string, on: boolean) => (c === 'held' && on ? lit.add(name) : c === 'held' && lit.delete(name)) },
    setAttribute: () => undefined,
    setPointerCapture: () => undefined,
    appendChild: () => undefined,
    addEventListener: (t: string, f: (e: unknown) => void) => { if (t === 'pointerdown') press[name] = f; },
    set className(c: string) { (this as { name: string }).name = name = c; },
  });
  const build = (): Input => {
    lit.clear();
    const g = globalThis as unknown as { document: unknown };
    const was = g.document;
    g.document = { createElement: () => el('') };
    const input = new Input();
    (input as unknown as { buildTouch(r: unknown): void }).buildTouch(el('root'));
    g.document = was;
    for (const n of ['btn btn-slash', 'btn btn-heal', 'btn btn-jump']) press[n]!({ pointerId: 1, preventDefault: () => undefined });
    expect([...lit].sort()).toEqual(['btn btn-heal', 'btn btn-jump', 'btn btn-slash']);
    return input;
  };

  it('releaseAll clears every button', () => {
    const input = build();
    input.releaseAll();
    expect(input.btnHeld[A.Slash]).toBe(0);
    expect([...lit]).toEqual([]);
  });

  it('setFightVisible(false) clears the two it hides', () => {
    build().setFightVisible(false);
    expect([...lit]).toEqual(['btn btn-jump']);
  });
});
