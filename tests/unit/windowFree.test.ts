import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG, STRINGS } from '../../src/config';
import { BakeCache } from '../../src/core/bake';
import { A, Input } from '../../src/core/input';
import { EndState } from '../../src/game/ending';
import { FeltArt } from '../../src/game/felt';
import { Gain, GAIN_KEYS } from '../../src/game/gains';
import { R7, RoomId } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Playtest fix (window): after Mu is beaten its bin window is empty once the family is out, the
// prompt names Up only in the light, and the ending counts as seen from its end screen on.
const HZ = CONFIG.loop.stepHz;
type Run = { w: World; inp: Input; saved: string[] };

class StubCanvas {
  constructor(public width: number, public height: number) {}
  getContext() {
    const grad = { addColorStop: () => undefined };
    return new Proxy({} as Record<string, unknown>, {
      get: (t, k) => (k in t ? t[k as string] : () => grad),
      set: (t, k, v) => ((t[k as string] = v), true),
    });
  }
}
let art: FeltArt;
const g = globalThis as unknown as { OffscreenCanvas?: unknown };
const real = g.OffscreenCanvas;
beforeAll(() => {
  g.OffscreenCanvas = StubCanvas;
  art = new FeltArt(new BakeCache());
  art.bakeMu();
});
afterAll(() => {
  g.OffscreenCanvas = real;
});

function step({ w, inp }: Run, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}
function until(r: Run, done: () => boolean, held: number[] = [], moveX = 0, s = 30) {
  for (let i = 0; i < HZ * s && !done(); i++) step(r, held, moveX);
  expect(done()).toBe(true);
}
function newRun(gains: number[], room: number): Run {
  const w = new World();
  w.gains.fill(0);
  for (const k of gains) w.gains[k] = 1;
  w.arena.setProgress(true, true, true);
  w.applyGains();
  w.enterAtNest(room);
  const saved: string[] = [];
  w.onGain = (k) => saved.push(k);
  return { w, inp: new Input(), saved };
}
const T0 = [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone, Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12];

// What one frame draws: the copies from Mu's sprite, and the texts.
function frame(w: World, touch = false) {
  const mu: number[][] = [];
  const texts: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(t, k) {
      if (k === 'drawImage') return (img: unknown, ...a: number[]) => (img === art.mu ? mu.push(a) : 0);
      if (k === 'fillText') return (s: string) => texts.push(s);
      return k in t ? t[k as string] : () => ({ addColorStop: () => undefined, width: 0 });
    },
    set: (t, k, v) => ((t[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  w.draw(ctx, 1, 1, touch);
  return { mu, texts };
}
// The body, with the empty bin window over it or not; the row says at rest (0) or overheated (1).
function bin(w: World): string {
  const { mu } = frame(w);
  expect(mu.length).toBeGreaterThan(0);
  const [body, patch] = mu as [number[], number[] | undefined];
  const row = body[1]! > 0 ? 'hot' : 'rest';
  if (patch === undefined) return row + ' full';
  // The patch lies inside the body, on the row of empty windows, and is its own size (1 to 1).
  expect(patch[1]).toBe(body[3]! * 2);
  expect(patch[0]! > 0).toBe(row === 'hot');
  expect(patch[4]).toBeGreaterThan(body[4]!);
  expect(patch[4]! + patch[6]!).toBeLessThan(body[4]! + body[6]!);
  expect(patch[6]! / patch[2]!).toBeCloseTo(body[6]! / body[2]!, 9);
  expect(patch[7]! / patch[3]!).toBeCloseTo(body[7]! / body[3]!, 9);
  return row + ' empty';
}
function won(): Run {
  const r = newRun(T0, RoomId.R7);
  until(r, () => r.w.mu.on, [], 1);
  return r;
}
function toScreen(r: Run) {
  const { w } = r;
  until(r, () => Math.abs(w.player.x - w.ending.sunX) < 10, [], 1);
  step(r);
  step(r, [A.Up]);
  expect(w.ending.state).toBe(EndState.Light);
  until(r, () => w.ending.state === EndState.Screen);
}

describe('playtest fix: Mu beaten', () => {
  it("the family is in the bin through the fight, and gone from it once they spill out", () => {
    const r = won();
    expect(bin(r.w)).toBe('rest full');
    r.w.mu.overheatNow();
    until(r, () => r.w.gains[Gain.MuDone] === 1);
    expect(r.w.ending.active()).toBe(false);
    expect(bin(r.w)).toBe('hot full');
    until(r, () => r.w.ending.active());
    expect(r.w.ending.state).toBe(EndState.Spill);
    expect(bin(r.w)).toBe('hot empty');
    until(r, () => r.w.ending.state === EndState.Prompt);
    expect(bin(r.w)).toBe('hot empty');
  });

  it('the bin is still empty on a later visit, before and after the ending is seen', () => {
    expect(bin(newRun([...T0, Gain.MuDone], RoomId.R7).w)).toBe('hot empty');
    expect(bin(newRun([...T0, Gain.MuDone, Gain.EndingSeen], RoomId.R7).w)).toBe('rest empty');
    expect(bin(newRun(T0, RoomId.R7).w)).toBe('rest full');
  });

  it('the prompt names Up only in the light; elsewhere it says to walk there', () => {
    const r = newRun([...T0, Gain.MuDone], RoomId.R7);
    for (const touch of [false, true]) {
      const up = STRINGS[touch ? 'end.promptTouch' : 'end.prompt'];
      r.w.enterAtNest(RoomId.R7);
      until(r, () => r.w.fadeT < 0);
      step(r);
      expect(Math.abs(r.w.player.x - R7.nestX)).toBeLessThan(10);
      expect(frame(r.w, touch).texts).not.toContain(up);
      expect(frame(r.w, touch).texts).toContain(STRINGS['end.walk']);
      until(r, () => Math.abs(r.w.player.x - r.w.ending.sunX) < 10, [], 1);
      step(r);
      expect(frame(r.w, touch).texts).toContain(up);
      expect(frame(r.w, touch).texts).not.toContain(STRINGS['end.walk']);
    }
  });

  it('the ending is saved as seen when its screen appears, not before; quitting there does not replay it', () => {
    const r = newRun([...T0, Gain.MuDone], RoomId.R7);
    const key = GAIN_KEYS[Gain.EndingSeen]!;
    const { w } = r;
    until(r, () => Math.abs(w.player.x - w.ending.sunX) < 10, [], 1);
    step(r);
    step(r, [A.Up]);
    until(r, () => w.ending.state === EndState.Fade);
    expect(r.saved).not.toContain(key);
    until(r, () => w.ending.state === EndState.Screen);
    expect(r.saved).toContain(key);
    // Quit here: Continue starts from the saved gains at the last nest rested at.
    const c = newRun([...T0, Gain.MuDone, Gain.EndingSeen], RoomId.R7);
    until(c, () => c.w.fadeT < 0);
    for (let i = 0; i < 60; i++) step(c);
    expect(c.w.room.id).toBe(RoomId.R7);
    expect(c.w.ending.active()).toBe(false);
    expect(c.w.goalLine()).toBe('');
    // The world is open: past the gate with no fight, and out by the door.
    until(c, () => c.w.player.x > R7.muGateX + CONFIG.den.startInPx + 50, [], 1);
    expect(c.w.mu.on).toBe(false);
    until(c, () => Math.abs(c.w.player.x - R7.doors[0]! - 35) < 8, [], -1);
    step(c, [A.Up]);
    until(c, () => c.w.room.id === RoomId.Hub);
  });

  it("leaving the end screen still hands back to the hub's nest", () => {
    const r = newRun([...T0, Gain.MuDone], RoomId.R7);
    toScreen(r);
    expect(r.w.room.id).toBe(RoomId.R7);
    for (let i = 0; i < HZ * 2; i++) step(r);
    step(r, [A.Jump]);
    expect(r.w.ending.active()).toBe(false);
    expect(r.w.room.id).toBe(RoomId.Hub);
    expect(r.saved.filter((k) => k === GAIN_KEYS[Gain.EndingSeen]).length).toBe(1);
  });
});
