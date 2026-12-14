import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { RState } from '../../src/game/roach';
import { Weapon } from '../../src/game/player';
import { ROACH_TEST, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, EXPERT, roachBot, NOVICE, step, type Skill } from './bots';

// Batch 48: the Roach Sentinel (GDD 8, T3 armoured).
const RC = CONFIG.roach;
const HZ = CONFIG.loop.stepHz;

function room(xs: number[], hazards = false): RoomDef {
  return { ...ROACH_TEST, roaches: Float32Array.of(...xs), hazards: hazards ? ROACH_TEST.hazards : Float32Array.of() };
}
function at(r: RoomDef, x: number) {
  const w = new World();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.Compress]) w.gains[g] = 1;
  w.applyGains();
  w.player.weapon = Weapon.Needle;
  w.applyLoadout();
  w.enter(r, x);
  return { w, inp: new Input() };
}
const first = (w: World) => w.roaches.pool.active[0]!;

describe('the Roach Sentinel (batch 48)', () => {
  it('ahead and near, it rears up for at least 0.4 s, then slams: a standard hit right in front', () => {
    // Batch 115: just in front of its face, whatever its size.
    const { w, inp } = at(room([1000]), 1000 - RC.halfW - 18);
    first(w).dir = -1;
    const p = w.player;
    const w0 = p.wisps;
    let tell = 0;
    for (let i = 0; i < HZ * 3 && w.roaches.slams === 0; i++) {
      if (first(w).state === RState.Tell) tell++;
      step(w, inp);
    }
    expect(tell / HZ).toBeGreaterThanOrEqual(0.4);
    expect(w.roaches.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
    for (let i = 0; i < 20; i++) step(w, inp);
    expect(w0 - p.wisps).toBe(RC.slamWisps);
  });

  it('its gust shoves him back along the floor; a pellet is not shoved', () => {
    const out: number[] = [];
    for (const pellet of [false, true]) {
      const { w, inp } = at(room([1000]), 860);
      first(w).dir = -1;
      const p = w.player;
      p.iframes = 1e9;
      if (pellet) {
        step(w, inp, [A.Down, A.Ability]);
        step(w, inp, [A.Down]);
        expect(p.compressed).toBe(true);
      }
      const x0 = p.x;
      for (let i = 0; i < HZ * 3 && !(w.roaches.slams > 0 && first(w).state === RState.Rest); i++) step(w, inp, pellet ? [A.Down] : []);
      out.push(x0 - p.x);
    }
    expect(out[0]).toBeGreaterThan(RC.gustPush * (RC.slamS * HZ) * 0.8);
    expect(out[1]).toBe(0);
  });

  it('its shell turns hits from the front; its back takes them; resting after a slam its front is open', () => {
    const { w, inp } = at(room([1000]), 600);
    const r = first(w);
    r.dir = -1;
    r.state = RState.Walk;
    const hp0 = r.hp;
    expect(w.roaches.lands(r, 960)).toBe(false);
    expect(w.roaches.lands(r, 1040)).toBe(true);
    r.state = RState.Rest;
    expect(w.roaches.lands(r, 960)).toBe(true);
    expect(r.hp).toBe(hp0);
    void inp;
  });

  it('behind it, near: it turns slowly (the window), then faces him', () => {
    const { w, inp } = at(room([1000]), 1100);
    first(w).dir = -1;
    w.player.iframes = 1e9;
    let turnSteps = 0;
    for (let i = 0; i < HZ * 2 && first(w).dir === -1; i++) {
      if (first(w).state === RState.Turn) turnSteps++;
      step(w, inp);
    }
    expect(first(w).dir).toBe(1);
    expect(turnSteps).toBeGreaterThanOrEqual(Math.round(RC.turnS * HZ) - 1);
  });

  const SK: [string, Skill][] = [['expert', EXPERT], ['average', AVERAGE], ['novice', NOVICE]];
  for (const [name, sk] of SK) {
    it(`${name} bot: kills a roach met face on; every tell at least 0.4 s`, () => {
      const { w, inp } = at(room([1000]), 700);
      first(w).dir = -1;
      const r = roachBot(w, inp, sk);
      console.log(`ROACH ${name}: ${r.won ? 'killed' : 'alive'} ${r.s.toFixed(1)} s, hits ${r.hits}, slams ${w.roaches.slams}, glanced ${w.roaches.glanced}`);
      expect(w.roaches.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
      expect(r.won).toBe(true);
    });
  }

  it('mutation: a tell under 0.4 s is caught', () => {
    const c = RC as unknown as { tellS: number };
    const old = c.tellS;
    c.tellS = 0.2;
    try {
      const { w, inp } = at(room([1000]), 900);
      first(w).dir = -1;
      w.player.iframes = 1e9;
      for (let i = 0; i < HZ * 3; i++) step(w, inp);
      expect(w.roaches.minTellSeen / HZ).toBeLessThan(0.4);
    } finally {
      c.tellS = old;
    }
  });
});
