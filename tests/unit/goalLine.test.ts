import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS } from '../../src/config';
import { VS } from '../../src/core/viewSize';
import { Gain } from '../../src/game/gains';
import { HUB, R4 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Playtest 2026-12-26: the goal line sat across the letterbox bar's lower edge in 11 px letters,
// half over black and half over the picture. It must sit in one place, readable, clear of the
// rest of the HUD. Drawn by the real World.draw into a recording context.
type Rect = { x0: number; y0: number; x1: number; y1: number; fill: string };
type Text = { t: string; x: number; y: number; font: string; fill: string };
const W = CONFIG.world;
const D = CONFIG.doc;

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
const rgba = (c: string): number[] => /\(([^)]+)\)/.exec(c)![1]!.split(',').map(Number);
const over = (c: number[], back: number[]): number[] => back.map((b, i) => c[3]! * c[i]! + (1 - c[3]!) * b);
const lum = (c: number[]): number => {
  const l = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * l[0]! + 0.7152 * l[1]! + 0.0722 * l[2]!;
};

// The smallest screens asked for: 960x540 (the itch page) and a 748x360 phone. View.fit draws
// the picture at 0.996 and 0.642 there, so that two caption lines fit.
const SCREENS = [
  { name: '960x540', touch: false, viewW: 960, scale: 0.996 },
  { name: '748x360 touch', touch: true, viewW: 1165, scale: 0.642 },
];

describe('the goal line is readable and clear of the HUD (playtest 2026-12-26)', () => {
  for (const s of SCREENS) {
    it(`${s.name}: in one place under the bar, 12 px or more, on a plate that gives 4.5:1`, () => {
      const w = new World();
      w.gains.fill(0);
      w.applyGains();
      w.enter(HUB, 400);
      const out = draw(w, s.touch, s.viewW);
      const line = out.texts.find((t) => t.t === w.goalLine())!;
      expect(line).toBeDefined();
      const f = px(line.font);
      expect(f * s.scale).toBeGreaterThanOrEqual(12);
      // Liberation Sans: tall letters reach 0.74 of the size above the baseline, tails 0.21 below.
      const top = line.y - 0.74 * f;
      const bottom = line.y + 0.21 * f;
      expect(top, 'clear of the letterbox bar').toBeGreaterThanOrEqual(D.bar);
      expect(bottom, 'clear of the species card').toBeLessThanOrEqual(D.card.y);
      const plate = out.rects.find((r) => r.fill === W.colGoalPlate)!;
      expect(plate).toBeDefined();
      expect(plate.y0).toBeGreaterThanOrEqual(D.bar);
      expect(plate.y0).toBeLessThanOrEqual(top);
      expect(plate.y1).toBeGreaterThanOrEqual(bottom);
      expect(plate.y1).toBeLessThanOrEqual(D.card.y);
      // The gear icon is the rightmost part of the health corner (tufts, Dust and Static bars).
      const corner = CONFIG.lens.iconX + CONFIG.lens.iconR;
      // Every goal text there is, at the letters' real width (Chrome, Liberation Sans: up to
      // 0.45 of the font size a letter for 500, 0.48 for 600).
      const goals = [STRINGS['goal.lineA'] + '0' + STRINGS['goal.lineB'], ...Object.values(STRINGS).filter((t) => t.startsWith('Goal: ') && t !== STRINGS['goal.lineA'])];
      expect(goals.length).toBeGreaterThanOrEqual(2);
      const charPx = s.touch ? W.goalPlateCharPxTouch : W.goalPlateCharPx;
      expect(charPx).toBeGreaterThanOrEqual((s.touch ? 0.48 : 0.45) * f);
      for (const g of goals) expect(s.viewW / 2 - (g.length * charPx) / 2 - W.goalPlatePadPx, g).toBeGreaterThanOrEqual(corner);
      // Whatever the room shows behind the plate, black to white.
      for (const back of [0, 128, 255]) {
        const b = over(rgba(plate.fill), [back, back, back]);
        const c = over(rgba(line.fill), b);
        const [hi, lo] = [lum(c), lum(b)].sort((p, q) => q - p);
        expect((hi! + 0.05) / (lo! + 0.05), 'backdrop ' + back).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${s.name}: gone while a boss bar shows, and after Mu`, () => {
      const w = new World();
      w.gains.fill(0);
      w.applyGains();
      w.enter(R4, 300);
      w.warden.fightOn = true;
      const has = (): boolean => {
        const o = draw(w, s.touch, s.viewW);
        return o.texts.some((t) => t.t.startsWith('Goal: ')) || o.rects.some((r) => r.fill === W.colGoalPlate);
      };
      expect(w.bossHealth()).toBeGreaterThanOrEqual(0);
      expect(has()).toBe(false);
      w.warden.fightOn = false;
      expect(has()).toBe(true);
      // Gone for good once the ending is seen (until then it sends him back to his family).
      w.gains[Gain.MuDone] = 1;
      w.gains[Gain.EndingSeen] = 1;
      expect(has()).toBe(false);
    });
  }
});
