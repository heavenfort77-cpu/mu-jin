import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { S } from '../../src/core/sfx';
import { Gain, GAIN_KEYS } from '../../src/game/gains';
import { PMove } from '../../src/game/prism';
import { GATE_OPEN_X, R6, R6_ARENA_X } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, EXPERT, NOVICE, prismFight, step, type Skill } from './bots';
import { recordSfx } from './sfxRec';

// Batch 41: the Sunbeam Prism (GDD 8, T2 boss in R6).
const C = CONFIG.prism;
const HZ = CONFIG.loop.stepHz;

function arena() {
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.Cling] = 1;
  w.applyGains();
  w.enter(R6, R6_ARENA_X - 100);
  w.fish.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 300 && !w.prism.fightOn; i++) step(w, inp, [], 1);
  return { w, inp };
}

describe('the Sunbeam Prism (batch 41)', () => {
  it('walking in shuts the gate; the far wall stays shut until it shatters', () => {
    const { w, inp } = arena();
    expect(w.prism.fightOn).toBe(true);
    expect(R6.solids[R6.gateSolid * 4]).toBe(R6_ARENA_X);
    expect(R6.solids[R6.prismExitSolid! * 4]).toBeGreaterThan(0);
    for (let i = 0; i < 120; i++) {
      w.player.iframes = 1e9;
      step(w, inp, [], -1);
    }
    expect(w.player.x).toBeGreaterThan(R6_ARENA_X);
  });

  it('the Sweep hot spot hurts him on the floor, not in the air; the Split hurts in its beams only', () => {
    const { w } = arena();
    const pr = w.prism;
    pr.state = PMove.Sweep;
    pr.spotX = 2400;
    expect(pr.lightHit(2400, 0, 9, true)).toBe(C.lightWisps);
    expect(pr.lightHit(2400, 0, 9, false)).toBe(0);
    pr.state = PMove.Split;
    pr.beamN = 3;
    pr.beams[0] = 2200;
    pr.beams[1] = 2350;
    pr.beams[2] = 2500;
    expect(pr.lightHit(2350, 0, 9, true)).toBe(C.lightWisps);
    expect(pr.lightHit(2275, 0, 9, true)).toBe(0);
  });

  it('every wind-up is a pose of at least 0.4 s, in phase 2 too; phase 2 adds beams and a second sweep', () => {
    const heard = recordSfx();
    const { w, inp } = arena();
    const pr = w.prism;
    pr.hp = Math.floor(C.hp * C.phase2At);
    expect(pr.phase2()).toBe(true);
    let maxBeams = 0;
    let turned = false;
    let lastDir = 0;
    for (let i = 0; i < HZ * 40; i++) {
      w.player.iframes = 1e9;
      step(w, inp);
      maxBeams = Math.max(maxBeams, pr.beamN);
      if (pr.state === PMove.Sweep) {
        if (lastDir !== 0 && pr.spotDir !== lastDir) turned = true;
        lastDir = pr.spotDir;
      } else lastDir = 0;
    }
    expect(pr.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
    expect(maxBeams).toBe(C.splitBeams2);
    expect(turned).toBe(true);
    expect(heard[S.tellBig]).toBeGreaterThan(0);
    expect(heard[S.prismBeam]).toBeGreaterThan(0);
  });

  it('shattered: Draft Dash is his, the gates open, and it stays down on Continue', () => {
    const { w, inp } = arena();
    const b = Float32Array.of(w.prism.x - 5, R6.floorY - 30, 10, 30);
    w.prism.hp = 1;
    w.prism.hitBox(b, 9001, 1);
    step(w, inp);
    expect([w.gains[Gain.PrismDone], w.gains[Gain.Dash], w.player.airDash]).toEqual([1, 1, true]);
    expect(R6.solids[R6.gateSolid * 4]).toBe(GATE_OPEN_X);
    expect(R6.solids[R6.prismExitSolid! * 4]).toBe(GATE_OPEN_X);
    const keys: Record<string, number> = {};
    for (let i = 0; i < GAIN_KEYS.length; i++) keys[GAIN_KEYS[i]!] = w.gains[i]!;
    const w2 = new World();
    w2.gains.fill(0);
    for (let i = 0; i < GAIN_KEYS.length; i++) w2.gains[i] = keys[GAIN_KEYS[i]!] === 1 ? 1 : 0;
    w2.applyGains();
    w2.enter(R6, R6_ARENA_X - 100);
    const inp2 = new Input();
    for (let i = 0; i < 300; i++) step(w2, inp2, [], 1);
    expect(w2.prism.fightOn).toBe(false);
    expect(w2.player.x).toBeGreaterThan(R6.w - 200);
  });

  it('a new run in the same page after a win finds the arena whole (premortem: kept state)', () => {
    const a = arena();
    a.w.prism.hp = 1;
    a.w.prism.hitBox(Float32Array.of(a.w.prism.x - 5, R6.floorY - 30, 10, 30), 9002, 1);
    step(a.w, a.inp);
    expect(a.w.prism.done).toBe(true);
    const b = arena();
    expect(b.w.prism.fightOn).toBe(true);
    expect(b.w.prism.x).toBeGreaterThan(R6_ARENA_X);
    expect(b.w.prism.x).toBeLessThan(R6.prismExitX!);
    expect(R6.solids[R6.prismExitSolid! * 4]).toBe(R6.prismExitX);
  });

  const SK: [string, Skill][] = [['expert', EXPERT], ['average', AVERAGE], ['novice', NOVICE]];
  for (const [name, sk] of SK) {
    it(`${name} bot: wins; every tell at least 0.4 s`, () => {
      const { w, inp } = arena();
      const r = prismFight(w, inp, sk);
      console.log(`PRISM ${name}: ${r.won ? 'won' : r.died ? 'died' : 'timeout'} ${r.s.toFixed(1)} s, hits ${r.hits}, moves ${w.prism.moves}`);
      expect(w.prism.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
      expect(r.won).toBe(true);
      if (sk === EXPERT) expect(r.hits).toBe(0);
    });
  }

  it('mutation: a Split wind-up under 0.4 s is caught', () => {
    const c = C as unknown as { splitTellS: number };
    const old = c.splitTellS;
    c.splitTellS = 0.2;
    try {
      const { w, inp } = arena();
      for (let i = 0; i < HZ * 20; i++) {
        w.player.iframes = 1e9;
        step(w, inp);
      }
      expect(w.prism.minTellSeen / HZ).toBeLessThan(0.4);
    } finally {
      c.splitTellS = old;
    }
  });
});
