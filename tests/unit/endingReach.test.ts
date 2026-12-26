import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { EndState } from '../../src/game/ending';
import { Gain } from '../../src/game/gains';
import { R7, ROOMS, RoomId } from '../../src/game/rooms';
import { PState } from '../../src/game/player';
import { World } from '../../src/game/world';

// Playtest fix (ending): once Mu is beaten the ending is always reachable until it is seen.
// Every walk is real input from where the player stands; nobody is moved to the light.
const HZ = CONFIG.loop.stepHz;
type Run = { w: World; inp: Input };

function step({ w, inp }: Run, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}
function until(r: Run, done: () => boolean, held: number[] = [], moveX = 0, s = 20) {
  for (let i = 0; i < HZ * s && !done(); i++) step(r, held, moveX);
  expect(done()).toBe(true);
}
function walkTo(r: Run, x: number) {
  for (let i = 0; i < HZ * 30 && Math.abs(r.w.player.x - x) > 8; i++) step(r, [], Math.sign(x - r.w.player.x));
  expect(Math.abs(r.w.player.x - x), `stopped at x ${r.w.player.x.toFixed(0)} on the way to ${x}`).toBeLessThanOrEqual(8);
  step(r);
}
const T0 = [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone, Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12];
function newRun(gains: number[], room: number): Run {
  const w = new World();
  w.gains.fill(0);
  for (const g of gains) w.gains[g] = 1;
  w.arena.setProgress(true, true, true);
  w.applyGains();
  w.enterAtNest(room);
  return { w, inp: new Input() };
}
// Walks in, starts the fight, and Mu overheats.
function won(): Run {
  const r = newRun(T0, RoomId.R7);
  until(r, () => r.w.mu.on, [], 1);
  r.w.playSteps = HZ * 600;
  r.w.deathsTotal = 2;
  r.w.mu.overheatNow();
  until(r, () => r.w.gains[Gain.MuDone] === 1);
  return r;
}
function prompted(): Run {
  const r = won();
  until(r, () => r.w.ending.state === EndState.Prompt);
  return r;
}
function screenTexts(w: World): string[] {
  const texts: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k === 'fillText' ? (s: string) => texts.push(s) : k in t ? t[k as string] : () => undefined),
    set: (t, k, v) => ((t[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  w.ending.drawScreen(ctx, false);
  return texts;
}
// From wherever he stands in R7: walk to the light, stay in it, and see it through to the hub.
function seeTheEnding(r: Run) {
  const { w } = r;
  expect(w.room.id).toBe(RoomId.R7);
  expect(w.ending.state).toBe(EndState.Prompt);
  const hurts = w.player.hurts;
  walkTo(r, w.ending.sunX);
  expect(w.mu.on).toBe(false);
  expect(w.player.hurts).toBe(hurts);
  step(r, [A.Up]);
  expect(w.ending.state).toBe(EndState.Light);
  until(r, () => w.ending.state === EndState.Screen, [], 0, 30);
  for (let i = 0; i < HZ * 2; i++) step(r);
  const texts = screenTexts(w);
  step(r, [A.Jump]);
  for (let i = 0; i < 60; i++) step(r);
  expect(w.gains[Gain.EndingSeen]).toBe(1);
  expect(w.ending.active()).toBe(false);
  expect(w.room.id).toBe(RoomId.Hub);
  expect(w.goalLine()).toBe('');
  // The hub is playable again.
  const x = w.player.x;
  for (let i = 0; i < 30; i++) step(r, [], 1);
  expect(w.player.x).toBeGreaterThan(x);
  return texts;
}
// Through the door of this room that leads to `to`, on foot.
function takeDoor(r: Run, to: number) {
  const d = r.w.room.doors;
  let k = 0;
  while (k < d.length && d[k + 4] !== to) k += 8;
  walkTo(r, d[k]! + d[k + 2]! / 2);
  step(r, [A.Up]);
  until(r, () => r.w.room.id === to && r.w.fadeT < 0);
}

describe('playtest fix: the ending cannot be lost', () => {
  it('quit after the win, then Continue in R7 (also an old save in the broken state)', () => {
    const r = newRun([...T0, Gain.MuDone], RoomId.R7);
    expect(r.w.goalLine()).toBe(STRINGS['goal.family']);
    seeTheEnding(r);
  });

  it('quit after the win with the last rest in the hub: the ending waits when he comes to R7', () => {
    const r = newRun([...T0, Gain.MuDone], RoomId.Hub);
    for (let i = 0; i < 60; i++) step(r);
    expect(r.w.ending.active()).toBe(false);
    r.w.enter(R7, R7.doors[0]! + 35);
    seeTheEnding(r);
  });

  it("a rest at R7's nest after the win leaves the way to the light open", () => {
    const r = prompted();
    walkTo(r, R7.nestX);
    step(r, [A.Up]);
    expect(r.w.rests).toBe(1);
    expect(r.w.player.state).toBe(PState.Rest);
    until(r, () => r.w.player.state === PState.Play, [], 1);
    expect(r.w.mu.on).toBe(false);
    seeTheEnding(r);
  });

  it('leaving R7 by its door and coming back by it finds the ending waiting', () => {
    const r = prompted();
    walkTo(r, R7.nestX);
    takeDoor(r, RoomId.Hub);
    expect(r.w.ending.active()).toBe(false);
    expect(r.w.goalLine()).toBe(STRINGS['goal.family']);
    takeDoor(r, RoomId.R7);
    seeTheEnding(r);
  });

  it("the won ending never runs in another room, even at the light's x with Up", () => {
    const r = prompted();
    const { w } = r;
    const sunX = w.ending.sunX;
    let rooms = 0;
    for (const room of ROOMS) {
      if (room.id === RoomId.R7 || room.w <= sunX) continue;
      w.enter(room, sunX);
      step(r);
      step(r, [A.Up]);
      expect(w.ending.active(), `room ${room.id}`).toBe(false);
      rooms++;
    }
    expect(rooms).toBeGreaterThan(0);
  });

  it('a death after the win: the respawn in R7 finds the ending waiting', () => {
    const r = prompted();
    const { w } = r;
    walkTo(r, w.ending.sunX - 300);
    w.player.iframes = 0;
    w.player.hurt(99, w.player.x + 10);
    until(r, () => w.player.deaths === 1);
    until(r, () => w.player.state === PState.Play && w.fadeT < 0);
    seeTheEnding(r);
  });

  it('the end screen keeps the stats of the win, whatever is played before the light', () => {
    const r = prompted();
    const { w } = r;
    expect(w.winSteps).toBeGreaterThanOrEqual(HZ * 600);
    w.playSteps += HZ * 3000;
    w.deathsTotal += 5;
    w.usedOther = true;
    const texts = seeTheEnding(r);
    expect(texts).toContain(STRINGS['end.time'] + ' 10:00');
    expect(texts).toContain(STRINGS['end.deaths'] + ' 2');
    expect(texts.some((s) => s.includes(STRINGS['end.needleOnly']))).toBe(true);
  });
});
