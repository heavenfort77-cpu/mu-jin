import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { COMPRESS_TEST } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { S } from '../../src/core/sfx';
import { recordSfx } from './sfxRec';

// Batch 24: Clump Compress in the test room. Crack wall x 600-850 leaves an 18 px gap; the
// ledge's cobweb is solid 3 (x 1200-1360, top FLOOR - 80) over a pocket.
const FLOOR = COMPRESS_TEST.floorY;

function make(owned = true, x = 150) {
  const w = new World();
  w.gains.fill(0);
  if (owned) w.gains[Gain.Compress] = 1;
  w.applyGains();
  w.enter(COMPRESS_TEST, x);
  w.hairballs.pool.releaseAll();
  const inp = new Input();
  return { w, inp };
}

function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}

function run(w: World, inp: Input, n: number, held: number[] = [], moveX = 0) {
  for (let i = 0; i < n; i++) step(w, inp, held, moveX);
}

describe('Clump Compress (batch 24)', () => {
  it('full size stops at the crack; a pellet passes under it; it cannot unfold inside', () => {
    const heard = recordSfx();
    const { w, inp } = make();
    const p = w.player;
    run(w, inp, 240, [], 1);
    expect(p.x).toBeLessThan(600);
    run(w, inp, 5);
    run(w, inp, 2, [A.Down, A.Ability]);
    expect([p.compressed, p.bodyH]).toEqual([true, CONFIG.compress.pelletH]);
    run(w, inp, 1);
    // Halfway through the crack: Ability and Jump both fail to unfold him.
    for (let i = 0; i < 400 && p.x < 720; i++) step(w, inp, [], 1);
    expect(p.x).toBeGreaterThan(700);
    run(w, inp, 2, [A.Ability]);
    run(w, inp, 2);
    run(w, inp, 2, [A.Jump]);
    expect(p.compressed).toBe(true);
    expect(p.y).toBe(FLOOR);
    for (let i = 0; i < 400 && p.x < 920; i++) step(w, inp, [], 1);
    expect(p.x).toBeGreaterThan(900);
    run(w, inp, 2);
    run(w, inp, 2, [A.Ability]);
    expect([p.compressed, p.bodyH]).toEqual([false, CONFIG.player.bodyH]);
    // Batch 25: one fold, one unfold; the failed unfolds inside the crack make no sound.
    expect([heard[S.compressFold], heard[S.compressUnfold]]).toEqual([1, 1]);
  });

  it('a pellet runs at pelletSpeed', () => {
    const { w, inp } = make();
    const p = w.player;
    run(w, inp, 2, [A.Down, A.Ability]);
    run(w, inp, 2);
    const x0 = p.x;
    run(w, inp, 30, [], 1);
    expect((p.x - x0) / 30).toBeCloseTo(CONFIG.player.runSpeed * CONFIG.compress.pelletSpeed, 1);
  });

  it('without the gain, Down + Ability does nothing', () => {
    const { w, inp } = make(false);
    run(w, inp, 2, [A.Down, A.Ability]);
    expect(w.player.compressed).toBe(false);
    run(w, inp, 1, [A.Jump]);
    run(w, inp, 6, [A.Jump]);
    run(w, inp, 2, [A.Down, A.Ability, A.Jump]);
    expect(w.player.slamming).toBe(false);
  });

  it('a slam onto the cobweb breaks it and drops him into the pocket; re-entry restores it', () => {
    const heard = recordSfx();
    const { w, inp } = make(true, 1280);
    const p = w.player;
    w.player.place(1280, FLOOR - 80);
    run(w, inp, 3);
    expect(p.y).toBe(FLOOR - 80);
    step(w, inp, [A.Jump]);
    run(w, inp, 10, [A.Jump]);
    step(w, inp, [A.Down, A.Ability]);
    expect(p.slamming).toBe(true);
    for (let i = 0; i < 120 && p.y < FLOOR; i++) step(w, inp);
    expect(w.webBreaks).toBe(1);
    expect(p.y).toBe(FLOOR);
    expect(p.slams).toBe(1);
    expect([heard[S.slamDive], heard[S.webTear], heard[S.slamImpact]]).toEqual([1, 1, 1]);
    w.enter(COMPRESS_TEST, 1280);
    w.player.place(1280, FLOOR - 80);
    run(w, inp, 3);
    expect(p.y).toBe(FLOOR - 80);
  });

  it('a slam that lands on plain floor hits what is at his feet, as a heavy blow', () => {
    const { w, inp } = make(true, 300);
    w.hairballs.spawnRoom(COMPRESS_TEST);
    const hb = w.hairballs.pool.active[0]!;
    const hp0 = hb.hp;
    const p = w.player;
    p.place(hb.x - 55, FLOOR);
    step(w, inp, [A.Jump]);
    run(w, inp, 8, [A.Jump]);
    step(w, inp, [A.Down, A.Ability]);
    for (let i = 0; i < 120 && p.slamming; i++) step(w, inp);
    run(w, inp, 3);
    expect(p.used[7]).toBe(1);
    expect(hb.hp).toBeLessThan(hp0);
  });

  it('a slam ignores the drift and does not cling', () => {
    const { w, inp } = make(true, 300);
    const p = w.player;
    step(w, inp, [A.Jump]);
    run(w, inp, 10, [A.Jump]);
    step(w, inp, [A.Down, A.Ability, A.Jump]);
    run(w, inp, 3, [A.Jump]);
    expect(p.drifting).toBe(false);
    expect(p.vy).toBe(CONFIG.compress.slamVy);
  });
});
