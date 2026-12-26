import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { laneMin, MuMove } from '../../src/game/muFight';
import { Weapon } from '../../src/game/player';
import { R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step } from './bots';
import { rng } from './skipRunner';

// Playtest 2026-12-26 (fault "floor"): Mu pushed him through the gate and under the floor.
const P = CONFIG.player;
const C = CONFIG.coldOpen;
const HZ = CONFIG.loop.stepHz;
const EPS = 0.05;
const T0 = [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone, Gain.Shortcut];
const T1 = [...T0, Gain.WardenDone, Gain.Compress, Gain.Pin, Gain.CordR4];
const T2 = [...T1, Gain.PrismDone, Gain.Dash, Gain.Wire, Gain.CordR6];
const T3 = [...T2, Gain.CordR9, Gain.CordR12, Gain.Robe, Gain.Goggles];
// His x between the shut gate and the table leg.
const LO = R7.muGateX + CONFIG.eliteArena.gateW + P.bodyHalfW;
const HI = R7.w - CONFIG.mu.legPx - P.bodyHalfW;
const SETS = [T0, T1, T2, T3];
const WEAPONS = [
  [Weapon.Needle, Weapon.Shield],
  [Weapon.Needle, Weapon.Shield, Weapon.Pin],
  [Weapon.Needle, Weapon.Shield, Weapon.Pin, Weapon.Wire],
  [Weapon.Needle, Weapon.Shield, Weapon.Pin, Weapon.Wire],
];

function fight(gains: number[]) {
  const w = new World();
  w.gains.fill(0);
  for (const g of gains) w.gains[g] = 1;
  w.applyGains();
  w.applyLoadout();
  w.enterAtNest(R7.id);
  const inp = new Input();
  for (let i = 0; i < 600 && !w.mu.on; i++) step(w, inp, [], 1);
  expect(w.mu.on).toBe(true);
  return { w, inp };
}

// The index of a solid his body is inside of, or -1. A lip Mu drives at him overlaps his side by
// up to its own step (and its suction's, or a sentinel's gust's) until his next move clears him: only deeper than that
// counts there (and feet more than the carry's 2 px under its top: MuFight.carrying).
function insideOf(w: World): number {
  const p = w.player;
  const s = w.room.solids;
  const drive = Math.abs(w.mu.x - w.mu.px) + Math.max(CONFIG.mu.suckNearPull, CONFIG.roach.gustPush) + EPS;
  for (let i = 0; i < s.length; i += 4) {
    const k = i / 4;
    const lip = k === R7.muTopSolid + 1 || k === R7.muTopSolid + 2;
    const deep = Math.min(p.x + P.bodyHalfW - s[i]!, s[i]! + s[i + 2]! - (p.x - P.bodyHalfW));
    if (deep <= (lip ? drive : EPS)) continue;
    if (p.y <= s[i + 1]! + (lip ? 2 : 0) + EPS || p.y - p.bodyH >= s[i + 1]! + s[i + 3]! - EPS) continue;
    return k;
  }
  return -1;
}

const SEEDS = 48;
// Steps in a row he may be inside a solid (Mu moved it onto him; his next moves clear it).
const MAX_IN = 3;
const SECS = 120;

describe('Mu never pushes him through the floor or the gate', () => {
  it('random players, every phase set: feet on or over the floor, body out of solids, inside the shut arena', () => {
    const bad: string[] = [];
    const seen = new Set<number>();
    let pellet = 0;
    let ran = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const set = seed % SETS.length;
      const { w, inp } = fight(SETS[set]!);
      const p = w.player;
      const mu = w.mu;
      const rnd = rng(seed * 7919 + 13);
      p.weapon = WEAPONS[set]![(seed >> 2) % WEAPONS[set]!.length]!;
      mu.toPhase(1 + ((seed >> 2) % mu.phases));
      let dir = 1;
      let dirT = 0;
      let jumpT = 0;
      let inT = 0;
      let hist = '';
      for (let i = 0; i < HZ * SECS && w.mu.on; i++) {
        // The fight goes on: full wisps, Dust for the air moves, Heat held under the end.
        p.wisps = P.maxWisps;
        mu.heat = Math.min(mu.heat, mu.heatMax() - 30);
        if (dirT-- <= 0) {
          dir = rnd() < 0.12 ? 0 : rnd() < 0.5 ? -1 : 1;
          dirT = (HZ * (0.2 + rnd() * 2)) | 0;
        }
        const held: number[] = [];
        if (jumpT > 0) {
          jumpT--;
          held.push(A.Jump);
        } else if (rnd() < 0.05) jumpT = (5 + rnd() * 70) | 0;
        if (rnd() < 0.05) held.push(A.Slash);
        if (rnd() < 0.03) held.push(A.Ability);
        if (rnd() < 0.02) held.push(A.Heal);
        if (rnd() < 0.03) held.push(A.Down);
        if (rnd() < 0.015) held.push(A.Down, A.Ability);
        if (rnd() < 0.03) held.push(A.Up);
        ran++;
        const stops = w.hitStops;
        step(w, inp, held, dir);
        if (!mu.on) break;
        if (w.hitStops !== stops) continue;
        if (p.y - p.bodyH < 0) {
          // Over the walls' top is the ceiling's fault (its own fix): put back under it.
          p.y = p.bodyH;
          p.x = Math.min(HI, Math.max(LO, p.x));
          p.vy = 0;
          inT = 0;
          continue;
        }
        seen.add(mu.state);
        if (p.compressed) pellet++;
        const s = insideOf(w);
        inT = s >= 0 ? inT + 1 : 0;
        const under = p.y > R7.floorY + EPS;
        const out = p.x < LO - EPS || p.x > HI + EPS;
        const now = `x ${p.x.toFixed(1)} y ${p.y.toFixed(1)} vy ${p.vy.toFixed(2)} vx ${p.vx.toFixed(1)} mu ${mu.x.toFixed(0)} state ${mu.state} in solid ${s} for ${inT}`;
        if (under || out || inT > MAX_IN) {
          bad.push(`seed ${seed} step ${i}: ${hist} then ${now}`);
          break;
        }
        hist = now;
      }
    }
    expect(bad).toEqual([]);
    // The players really met the fight: its game time, every move, and the pellet form.
    expect(ran).toBeGreaterThan(40 * SECS * HZ);
    for (const m of [MuMove.Dash, MuMove.EdgeDrive, MuMove.Edge, MuMove.Dock, MuMove.Suck, MuMove.Spot]) expect(seen.has(m)).toBe(true);
    expect(pellet).toBeGreaterThan(HZ);
  }, 60000);

  // Mu's dash carries him to the gate, rising, his head at the lip: up onto the lip, unhurt by it.
  for (const pellet of [false, true]) {
    it(`a lip driven at him against the gate squeezes him up onto it (${pellet ? 'pellet' : 'full size'})`, () => {
      const { w, inp } = fight(T3);
      const p = w.player;
      const mu = w.mu;
      mu.x = laneMin(R7) + 40;
      mu.state = MuMove.Dash;
      mu.t = 0;
      mu.dir = -1;
      mu.target = laneMin(R7);
      if (pellet) {
        p.compressed = true;
        p.bodyH = CONFIG.compress.pelletH;
      }
      p.x = LO;
      p.y = R7.floorY - C.lipH + 12;
      p.vy = 0;
      p.onGround = false;
      p.iframes = 1e6;
      const lip = R7.floorY - C.lipH;
      for (let i = 0; i < 30 && !p.onGround; i++) {
        p.vy = -1.6;
        step(w, inp);
        expect(p.y).toBeLessThanOrEqual(R7.floorY);
        expect(p.x).toBeGreaterThanOrEqual(LO);
      }
      expect(p.y).toBe(lip);
      for (let i = 0; i < 30; i++) step(w, inp);
      expect(p.y).toBe(lip);
      expect(p.x).toBeGreaterThanOrEqual(LO);
    });
  }

  it('a dash faster than the gate is thick stops at the gate', () => {
    const { w, inp } = fight(T3);
    const p = w.player;
    p.x = LO + 1;
    p.facing = -1;
    // His dash, recoil and swing speeds add up: 29 px a step was seen in the random runs.
    const move = p as unknown as { moveX(dx: number, room: typeof R7): void };
    move.moveX(-29, R7);
    expect(p.x).toBe(LO);
    step(w, inp);
    expect(p.x).toBeGreaterThanOrEqual(LO);
  });
});
