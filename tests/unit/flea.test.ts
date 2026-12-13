import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { LState } from '../../src/game/flea';
import { Weapon } from '../../src/game/player';
import { FLEA_TEST, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, EXPERT, fleaBot, NOVICE, step, type Skill } from './bots';

// Batch 47: the Static Flea (GDD 8, T3 ranged).
const F = CONFIG.flea;
const HZ = CONFIG.loop.stepHz;

function room(xs: number[]): RoomDef {
  const a: number[] = [];
  for (const x of xs) a.push(x, FLEA_TEST.floorY);
  return { ...FLEA_TEST, fleas: Float32Array.of(...a) };
}
function at(r: RoomDef, x: number) {
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.Cling] = 1;
  w.applyGains();
  w.player.weapon = Weapon.Needle;
  w.applyLoadout();
  w.enter(r, x);
  return { w, inp: new Input() };
}

describe('the Static Flea (batch 47)', () => {
  it('in sight it crouches with its legs aglow for at least 0.4 s, then fires an orb at him', () => {
    const { w, inp } = at(room([900]), 650);
    w.player.iframes = 1e9;
    let tell = 0;
    for (let i = 0; i < HZ * 3 && w.fleas.shots === 0; i++) {
      if (w.fleas.pool.active[0]!.state === LState.Tell) tell++;
      step(w, inp);
    }
    expect(w.fleas.shots).toBe(1);
    expect(tell / HZ).toBeGreaterThanOrEqual(0.4);
    expect(w.fleas.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
    expect(w.fleas.orbs.active[0]!.vx).toBeLessThan(0);
  });

  it('too close, it hops back before it shoots', () => {
    const { w, inp } = at(room([900]), 820);
    w.player.iframes = 1e9;
    const x0 = w.fleas.pool.active[0]!.x;
    let backed = false;
    for (let i = 0; i < HZ * 3 && w.fleas.shots === 0; i++) {
      if (w.fleas.pool.active[0]!.state === LState.Back) backed = true;
      step(w, inp);
    }
    expect(backed).toBe(true);
    expect(w.fleas.pool.active[0]!.x).toBeGreaterThan(x0);
    expect(w.fleas.shots).toBe(1);
  });

  it('an orb arcs, bounces along the floor, and fades after its bounces', () => {
    const { w, inp } = at(room([1600]), 1300);
    w.player.iframes = 1e9;
    for (let i = 0; i < HZ * 3 && w.fleas.shots === 0; i++) step(w, inp);
    w.player.x = 300;
    let maxB = 0;
    for (let i = 0; i < HZ * 6 && w.fleas.orbs.count > 0; i++) {
      maxB = Math.max(maxB, w.fleas.orbs.active[0]!.bounces);
      step(w, inp);
    }
    expect(maxB).toBe(F.orbBounces);
    expect(w.fleas.orbs.count).toBe(0);
  });

  it('standing still, the orb hits him (a projectile hit, 3 wisps); a slash pops it', () => {
    for (const slash of [false, true]) {
      const { w, inp } = at(room([1000]), 760);
      const p = w.player;
      const w0 = p.wisps;
      let popped = false;
      for (let i = 0; i < HZ * 4 && p.wisps === w0 && !popped; i++) {
        let k: number[] = [];
        if (slash && w.fleas.orbs.count > 0 && Math.abs(w.fleas.orbs.active[0]!.x - p.x) < 40) {
          p.facing = 1;
          k = [A.Slash];
        }
        step(w, inp, k, 0);
        popped = w.fleas.popped > 0;
      }
      if (slash) expect(w.fleas.popped).toBe(1);
      else expect(w0 - p.wisps).toBe(F.orbWisps);
    }
  });

  const SK: [string, Skill][] = [['expert', EXPERT], ['average', AVERAGE], ['novice', NOVICE]];
  for (const [name, sk] of SK) {
    it(`${name} bot: clears three fleas; every tell at least 0.4 s`, () => {
      const { w, inp } = at(room([900, 1300, 1700]), 600);
      const r = fleaBot(w, inp, sk);
      console.log(`FLEA ${name}: ${r.won ? 'cleared' : 'not cleared'} ${r.s.toFixed(1)} s, hits ${r.hits}, shots ${w.fleas.shots}, popped ${w.fleas.popped}`);
      expect(w.fleas.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
      expect(r.won).toBe(true);
    });
  }

  it('mutation: a tell under 0.4 s is caught', () => {
    const c = F as unknown as { tellS: number };
    const old = c.tellS;
    c.tellS = 0.2;
    try {
      const { w, inp } = at(room([900]), 650);
      w.player.iframes = 1e9;
      for (let i = 0; i < HZ * 3; i++) step(w, inp);
      expect(w.fleas.minTellSeen / HZ).toBeLessThan(0.4);
    } finally {
      c.tellS = old;
    }
  });
});
