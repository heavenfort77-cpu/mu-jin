import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { LState } from '../../src/game/flea';
import { Weapon } from '../../src/game/player';
import { FLEA_TEST, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, EXPERT, NOVICE, step, type Skill } from './bots';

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

// The fairness bot: walk at the nearest flea; an orb coming within reach: slash it (a pop),
// or jump it when it is above slash height; slash a flea in reach; heal when low. It sees the
// flea's state `react` steps late (it acts on the pose it saw).
function fleaBot(w: World, inp: Input, sk: Skill, maxS = 60): { s: number; hits: number; won: boolean } {
  const seen = new Uint8Array(64);
  let last = -99;
  let t = 0;
  const h0 = w.player.hurts;
  for (t = 0; t < HZ * maxS && w.fleas.pool.count > 0 && w.player.deaths === 0; t++) {
    const p = w.player;
    const held: number[] = [];
    let mx = 0;
    let fl = w.fleas.pool.active[0]!;
    for (let i = 1; i < w.fleas.pool.count; i++) if (Math.abs(w.fleas.pool.active[i]!.x - p.x) < Math.abs(fl.x - p.x)) fl = w.fleas.pool.active[i]!;
    seen[t % 64] = fl.state;
    const st = seen[(t - Math.min(t, sk.react)) % 64]!;
    let orb = -1;
    let od = 1e9;
    for (let i = 0; i < w.fleas.orbs.count; i++) {
      const o = w.fleas.orbs.active[i]!;
      const d = o.x - p.x;
      if ((d > 0 ? o.vx < 0 : o.vx > 0) && Math.abs(d) < Math.abs(od)) {
        od = d;
        orb = i;
      }
    }
    const dx = fl.x - p.x;
    if (orb >= 0 && Math.abs(od) < 46) {
      p.facing = od > 0 ? 1 : -1;
      if (t - last > 10) {
        held.push(A.Slash);
        last = t;
      }
    } else if (sk.heal && p.wisps <= 8 && p.dust >= CONFIG.player.healCost && p.onGround && w.fleas.orbs.count === 0) {
      held.push(A.Heal);
    } else if (Math.abs(dx) < 34) {
      p.facing = dx > 0 ? 1 : -1;
      if (t - last > 14) {
        held.push(A.Slash);
        last = t;
      }
    } else if (st !== LState.Tell || Math.abs(dx) > 200) {
      mx = dx > 0 ? 1 : -1;
    }
    step(w, inp, held, mx);
  }
  return { s: t / HZ, hits: w.player.hurts - h0, won: w.fleas.pool.count === 0 };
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
