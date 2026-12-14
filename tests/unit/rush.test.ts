import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R12, R4, R6, R9, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, Build, BUILD_NAMES, EXPERT, inMuFight, muFight3, NOVICE, step, wearBuild, type Skill } from './bots';

// Batch 53: Mu's power cords (owner, 2026-12-13: "i want full game"; the four-room rush "should
// be a difficulty barely doable so that people play full game"). After Breath of the Wild's
// Divine Beasts: four cords (R4, R6, R9, R12) feed Mu's dock; each one cut weakens Mu. All four
// cut is the full-game fight, unchanged. The rush (hub, R1, R3, R7 with the T0 kit) meets Mu
// with none cut: more Heat, faster moves and tells (capped at 1.4x, tells at least 0.4 s),
// heavy hits, little Dust (so few heals), rarer dock pauses, Roach Sentinels from phase 1.
const U = CONFIG.mu;
const HZ = CONFIG.loop.stepHz;
const STARTS = 20;
// Sweeps run many fights: a time limit well past the local run (about 5 s for the file).
const SWEEP_MS = 180000;
const SKILLS: [string, Skill][] = [
  ['expert', EXPERT],
  ['average', AVERAGE],
  ['novice', NOVICE],
];
const T0_BUILDS = [Build.Needle, Build.Knight, Build.Lens];

// A T0 kit (wall-jump; no Compress, no Draft Dash; the T0 Knight pieces where worn) against a
// Mu with `cut` cords cut. One attempt per start. Batch 120a: Mu is deterministic, so starts 3
// steps apart were near-identical fights (each skill won 0 or 20 of 20). Each start now enters
// up to START_SPREAD steps later and reacts REACT_SPREAD steps either side of the skill (a
// player's day), so the wins of 20 are a rate.
const START_SPREAD = 133;
const REACT_SPREAD = 3;
function rush(build: number, sk: Skill, cut: number) {
  let wins = 0;
  let minTell = 99;
  let sentinels = 0;
  for (let v = 0; v < STARTS; v++) {
    const { w, inp } = inMuFight(false, -1, false, cut);
    wearBuild(w, build);
    const wait = (v * 7) % (START_SPREAD + 1);
    for (let i = 0; i < wait; i++) step(w, inp, [], 0);
    const react = Math.max(1, sk.react + ((v * 3) % (REACT_SPREAD * 2 + 1)) - REACT_SPREAD);
    muFight3(w, inp, 1500, { react, heal: true });
    if (w.mu.overheated) wins++;
    minTell = Math.min(minTell, w.mu.minTellSeen / HZ);
    sentinels += w.mu.sentinels;
  }
  return { wins, minTell, sentinels };
}

function slashCord(room: RoomDef): World {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enter(room, room.cordX! - 30);
  w.mites.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 20; i++) step(w, inp, [], 0);
  w.player.facing = 1;
  step(w, inp, [A.Slash], 0);
  for (let i = 0; i < 20; i++) step(w, inp, [], 0);
  return w;
}

// Baselines (batch 120b: uncut cords kept, a heavy dash goes through the shield, Dust floor
// CONFIG.mu.cordDustMin), wins of 20: expert, average, novice. A change either way fails here.
const RUSH_WINS: Record<string, number[]> = {
  'needle-only': [0, 0, 0],
  knight: [6, 0, 0],
  lens: [0, 0, 0],
};

describe("Mu's power cords (batch 53)", () => {
  it('one cord in each of R4, R6, R9 and R12; a slash cuts it and the cut is a saved gain', () => {
    const rooms: [RoomDef, number][] = [
      [R4, Gain.CordR4],
      [R6, Gain.CordR6],
      [R9, Gain.CordR9],
      [R12, Gain.CordR12],
    ];
    for (const [room, g] of rooms) {
      expect(room.cordGain).toBe(g);
      const w = slashCord(room);
      expect(w.gains[g], `room ${room.id}`).toBe(1);
      expect(w.cordsUncut()).toBe(3);
    }
  });

  it('all four cut is the full-game fight unchanged; each uncut cord scales Mu, capped', () => {
    for (let cut = 0; cut <= 4; cut++) {
      const { w } = inMuFight(true, -1, true, cut);
      const u = 4 - cut;
      const mu = w.mu;
      expect(mu.uncut).toBe(u);
      expect(mu.heatPer).toBeCloseTo(U.heatPerPhase * (1 + U.cordHeatK * u));
      expect(mu.pace).toBeCloseTo(1 + U.cordPaceK * u);
      expect(mu.pace).toBeLessThanOrEqual(1.4 + 1e-9);
      expect(mu.dashW).toBe(u >= U.cordHeavyAt ? U.dashWisps * 2 : U.dashWisps);
      expect(mu.dustK).toBeCloseTo(Math.max(U.cordDustMin, 1 - U.cordDustK * u));
      if (u === 0) {
        expect([mu.heatPer, mu.pace, mu.dashW, mu.gritW, mu.dustK]).toEqual([U.heatPerPhase, 1, U.dashWisps, U.gritWisps, 1]);
      }
    }
  });

  it('Dust gained in the fight is scaled while Mu is on, and back to 1 on leaving', () => {
    const { w, inp } = inMuFight(false, -1, false, 2);
    expect(w.mu.on).toBe(true);
    step(w, inp, [], 0);
    expect(w.player.dustK).toBeCloseTo(1 - U.cordDustK * 2);
    w.enter(R4, 300);
    expect(w.player.dustK).toBe(1);
  });

  it('sentinels join while R12 is uncut and not once it is cut', () => {
    for (const cut of [3, 4]) {
      const { w, inp } = inMuFight(false, -1, false, cut);
      let seen = 0;
      for (let i = 0; i < HZ * 120 && w.mu.on; i++) {
        w.player.iframes = 1e9;
        step(w, inp, [], 0);
        seen = Math.max(seen, w.roaches.pool.count);
      }
      if (cut === 3) expect(seen).toBeGreaterThan(0);
      else expect(seen).toBe(0);
    }
  });

  for (const b of T0_BUILDS) {
    it(`the rush, no cords cut: ${BUILD_NAMES[b]}`, () => {
      const wins: number[] = [];
      for (const [name, sk] of SKILLS) {
        const r = rush(b, sk, 0);
        console.log(`RUSH ${BUILD_NAMES[b]} ${name}: ${r.wins}/${STARTS}, min tell ${r.minTell.toFixed(2)} s, sentinels ${r.sentinels}`);
        expect(r.minTell).toBeGreaterThanOrEqual(U.cordTellMinS - 1e-9);
        wins.push(r.wins);
      }
      expect(wins).toEqual(RUSH_WINS[BUILD_NAMES[b]]);
    }, SWEEP_MS);
  }

  it('barely doable: the rush is won, rarely; the same kit with all four cords cut wins far more', () => {
    let rushWins = 0;
    let fullWins = 0;
    let n = 0;
    for (const b of T0_BUILDS) {
      for (const [, sk] of SKILLS) {
        rushWins += RUSH_WINS[BUILD_NAMES[b]]![SKILLS.findIndex(([, s]) => s === sk)]!;
        fullWins += rush(b, sk, 4).wins;
        n += STARTS;
      }
    }
    console.log(`RUSH total ${rushWins}/${n}; same kit, all cords cut ${fullWins}/${n}`);
    expect(rushWins).toBeGreaterThan(0);
    expect(rushWins / n).toBeLessThanOrEqual(0.1);
    expect(fullWins).toBeGreaterThan(rushWins * 4);
  }, SWEEP_MS);
});
