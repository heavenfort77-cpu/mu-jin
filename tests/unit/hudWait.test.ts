import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS } from '../../src/config';
import { Input } from '../../src/core/input';
import { Ui } from '../../src/core/ui';
import { Species } from '../../src/game/doc';
import { PState } from '../../src/game/player';
import { R1 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Playtest 2026-12-26 (text 2): the gear card, the species card and the "Saved" notice share the
// top of the picture and covered each other; the gear card's second line was 9.6 px on a phone;
// the Heat bar lay under Mu's own caption.
const HZ = CONFIG.loop.stepHz;
const AR = CONFIG.eliteArena;
const D = CONFIG.doc;

function recorder(): { ctx: CanvasRenderingContext2D; texts: Map<string, string>; rects: [number, number, string][] } {
  const texts = new Map<string, string>();
  const rects: [number, number, string][] = [];
  const own: Record<string, unknown> = {
    fillText(t: string) { texts.set(t, String(own['font'])); },
    fillRect(_x: number, y: number, _w: number, h: number) { rects.push([y, y + h, String(own['fillStyle'])]); },
    measureText: () => ({ width: 0 }),
  };
  const grad = { addColorStop: () => undefined };
  const ctx = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : k.startsWith('create') ? () => grad : () => undefined) });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts, rects };
}
const texts = (w: World): Map<string, string> => {
  const r = recorder();
  w.draw(r.ctx, 0, 1, true);
  return r.texts;
};
const MITE = STRINGS['doc.card.title.0'];
const SPOON = STRINGS['card.spoon'];

function quiet(): World {
  const w = new World();
  w.doc.on = true;
  w.doc.seen = 0x7fffff00;
  w.enter(R1, 400);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  return w;
}

describe('texts at the top of the picture take turns (playtest 2026-12-26, text 2)', () => {
  it('a gear card first: the species card comes after it, whole', () => {
    const w = quiet();
    const input = new Input();
    w.arena.showCard('card.spoon');
    let both = 0;
    let gear = 0;
    let species = 0;
    for (let i = 0; i < (AR.cardS + D.cardS) * HZ + 20; i++) {
      w.step(input);
      // The world looks for creatures in view every step.
      w.doc.sight(Species.Mite, w.player.x + 50, w.player.y);
      const t = texts(w);
      if (t.has(SPOON)) gear++;
      if (t.has(MITE)) species++;
      if (t.has(SPOON) && t.has(MITE)) both++;
    }
    expect(both).toBe(0);
    expect(gear).toBeGreaterThanOrEqual(AR.cardS * HZ - 2);
    expect(species).toBeGreaterThanOrEqual(D.cardS * HZ - 2);
  });

  it('a species card first: it gives way to the gear card and then shows the rest of its time', () => {
    const w = quiet();
    const input = new Input();
    let both = 0;
    let gear = 0;
    let species = 0;
    for (let i = 0; i < (AR.cardS + D.cardS) * HZ + 20; i++) {
      if (i === 0) w.doc.sight(Species.Mite, w.player.x + 50, w.player.y);
      if (i === 60) w.arena.showCard('card.spoon');
      w.step(input);
      const t = texts(w);
      if (t.has(SPOON)) gear++;
      if (t.has(MITE)) species++;
      if (t.has(SPOON) && t.has(MITE)) both++;
    }
    expect(both).toBe(0);
    expect(gear).toBeGreaterThanOrEqual(AR.cardS * HZ - 2);
    expect(species).toBeGreaterThanOrEqual(D.cardS * HZ - 2);
  });

  it('a gear card shown at rest ends on time (what waits for it does not wait for ever)', () => {
    const w = quiet();
    w.player.state = PState.Rest;
    w.arena.showCard('card.needle');
    const input = new Input();
    for (let i = 0; i < AR.cardS * HZ; i++) w.step(input);
    expect(w.player.state).toBe(PState.Rest);
    expect(w.arena.cardT).toBe(0);
  });

  it('the notice waits for the gear card and then keeps its whole time', () => {
    const hidden = { on: true };
    const notice = { classList: { toggle: (_c: string, on: boolean) => (hidden.on = on) }, textContent: '' };
    const ui = Object.assign(Object.create(Ui.prototype) as object, { notice, noticeUntil: 0, lastTickAt: 0 }) as unknown as Ui;
    let now = 10;
    const run = (steps: number, card: boolean): number => {
      let shown = 0;
      for (let i = 0; i < steps; i++) {
        now += 1 / HZ;
        ui.tick(now, card);
        if (!hidden.on) shown++;
      }
      return shown;
    };
    run(1, false);
    ui.showNotice('Saved', now, 2);
    let shown = run(30, false);
    expect(shown).toBe(30);
    expect(run(AR.cardS * HZ, true), 'under the card').toBe(0);
    shown += run(4 * HZ, false);
    expect(Math.abs(shown - 2 * HZ)).toBeLessThanOrEqual(2);
  });
});

describe('phone sizes and the Heat bar (playtest 2026-12-26, text 2)', () => {
  it("the gear card's second line is 12 px or more on a 748x360 phone", () => {
    const w = quiet();
    w.arena.showCard('card.lens', 'card.swapHint');
    const font = texts(w).get(STRINGS['card.swapHint'])!;
    expect(Number(/([\d.]+)px/.exec(font)![1]) * 0.642).toBeGreaterThanOrEqual(12);
  });

  it("the Heat bar with its marks is wholly under the letterbox bar, where Mu's caption is", () => {
    const w = quiet();
    w.mu.on = true;
    w.mu.phases = 3;
    const r = recorder();
    w.mu.drawHud(r.ctx);
    expect(r.rects.length).toBeGreaterThanOrEqual(3);
    for (const [y0, y1] of r.rects) {
      expect(y0).toBeGreaterThanOrEqual(D.bar);
      expect(y1).toBeLessThanOrEqual(D.card.y);
    }
  });
});
