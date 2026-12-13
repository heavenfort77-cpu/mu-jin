import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { EndState } from '../../src/game/ending';
import { Gain } from '../../src/game/gains';
import { MuMove } from '../../src/game/muFight';
import { R7, RoomId } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 17: the ending (GDD 2, decisions 6, 77, 100).
const HZ = CONFIG.loop.stepHz;
const N = CONFIG.ending;

function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}
function overheated(skip = false) {
  const w = new World();
  w.gains.fill(0);
  if (!skip) w.gains[Gain.Cling] = 1;
  w.applyGains();
  w.enterAtNest(R7.id);
  const said: string[] = [];
  w.onNarrate = (k) => said.push(k);
  const inp = new Input();
  for (let i = 0; i < 400 && !w.mu.on; i++) step(w, inp, [], 1);
  w.mu.state = MuMove.Idle;
  w.mu.heat = w.mu.heatMax() - 0.5;
  const b = new Float32Array([w.mu.x - 10, R7.floorY - 30, 20, 10]);
  w.mu.hitBox(b, 9999, 1, R7.floorY);
  // The win is saved on the world's next step.
  step(w, inp);
  return { w, inp, said };
}

describe('the ending (batch 17)', () => {
  it('overheat, spill, the one input in the light, footsteps, broom, screen, back to the hub', () => {
    const { w, inp, said } = overheated();
    w.player.iframes = 1e9;
    expect(w.mu.overheated).toBe(true);
    expect(w.gains[Gain.MuDone]).toBe(1);
    for (let i = 0; i < HZ * 4 && !w.ending.active(); i++) step(w, inp);
    expect(w.ending.state).toBe(EndState.Spill);
    for (let i = 0; i < HZ * 3 && w.ending.state === EndState.Spill; i++) step(w, inp);
    expect(w.ending.state).toBe(EndState.Prompt);
    // Up away from the light does nothing; in the light it is the one input.
    step(w, inp, [A.Up]);
    step(w, inp);
    expect(w.ending.state).toBe(EndState.Prompt);
    const sx = w.ending.sunX;
    for (let i = 0; i < HZ * 10 && Math.abs(w.player.x - sx) > 10; i++) step(w, inp, [], w.player.x < sx ? 1 : -1);
    step(w, inp, [A.Up]);
    expect(w.ending.state).toBe(EndState.Light);
    const x = w.player.x;
    for (let i = 0; i < HZ * 20 && w.ending.state !== EndState.Screen; i++) step(w, inp, [], 1);
    expect(w.player.x).toBe(x);
    expect(w.ending.thuds).toBe(N.thuds);
    expect(w.ending.state).toBe(EndState.Screen);
    expect(said).toEqual(['n.end.overheat', 'n.end.light', 'n.end.broom']);
    for (let i = 0; i < HZ * 2; i++) step(w, inp);
    step(w, inp, [A.Jump]);
    for (let i = 0; i < 60; i++) step(w, inp);
    expect(w.ending.active()).toBe(false);
    expect(w.gains[Gain.EndingSeen]).toBe(1);
    expect(w.room.id).toBe(RoomId.Hub);
  });

  it('after the ending R7 is quiet: Mu does not fight again', () => {
    const { w, inp } = overheated();
    w.gains[Gain.EndingSeen] = 1;
    w.enterAtNest(R7.id);
    for (let i = 0; i < 400; i++) step(w, inp, [], 1);
    expect(w.mu.on).toBe(false);
  });

  it('the ending screen shows the clear time, deaths and the badges', () => {
    const { w } = overheated(true);
    w.playSteps = HZ * 754;
    w.deathsTotal = 3;
    w.ending.setStats(w.playSteps / HZ, w.deathsTotal, true, true);
    const texts: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(t, k) {
        if (k === 'fillText') return (s: string) => texts.push(s);
        if (k in t) return t[k as string];
        return () => undefined;
      },
      set(t, k, v) {
        t[k as string] = v;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    w.ending.state = EndState.Screen;
    w.ending.drawScreen(ctx, false);
    expect(texts).toContain('Clear time 12:34');
    expect(texts).toContain('Deaths 3');
    expect(texts.some((s) => s.includes('Needle only') && s.includes('skipped'))).toBe(true);
  });
});

// Batch 93: the ending in felt. With the atlas baked, every piece is one atlas copy (shaft,
// pool, the motes, three family members; the broom adds its handle and head); without it,
// the box prototype draws.
describe('ending in felt', () => {
  function stubArt(baked: boolean) {
    const ids: number[] = [];
    const art = { ending: baked ? {} : null, drawEnd: (_c: unknown, id: number) => (ids.push(id), 1) };
    return { art: art as unknown as import('../../src/game/felt').FeltArt, ids };
  }
  const fills = { n: 0 };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k === 'fillRect' || k === 'fill' ? () => fills.n++ : k in t ? t[k as string] : () => undefined),
    set: (t, k, v) => ((t[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D;

  it('draws the shaft, pool, motes and family from the atlas; the broom adds two', async () => {
    const { EndCell } = await import('../../src/game/felt');
    const { w, inp } = overheated();
    w.player.iframes = 1e9;
    for (let i = 0; i < HZ * 4 && !w.ending.active(); i++) step(w, inp);
    expect(w.ending.state).toBe(EndState.Spill);
    const { art, ids } = stubArt(true);
    fills.n = 0;
    const calls = w.ending.draw(ctx, R7, art);
    const M = CONFIG.felt.ending.motes;
    expect(calls).toBe(2 + M + 3);
    expect(fills.n).toBe(0);
    expect(ids.filter((i) => i === EndCell.Mote).length).toBe(M);
    expect([EndCell.Ma, EndCell.Kid, EndCell.Pa].every((k) => ids.includes(k))).toBe(true);
    w.ending.state = EndState.Broom;
    ids.length = 0;
    expect(w.ending.draw(ctx, R7, art)).toBe(2 + M + 3 + 2);
    expect(ids.slice(-2)).toEqual([EndCell.Handle, EndCell.Broom]);
  });

  it('falls back to the box prototype when the atlas is not baked', () => {
    const { w, inp } = overheated();
    w.player.iframes = 1e9;
    for (let i = 0; i < HZ * 4 && !w.ending.active(); i++) step(w, inp);
    const { art, ids } = stubArt(false);
    fills.n = 0;
    expect(w.ending.draw(ctx, R7, art)).toBe(2);
    expect(w.ending.draw(ctx, R7, null)).toBe(2);
    expect(ids.length).toBe(0);
    expect(fills.n).toBe(4);
  });
});
