import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { PState, Weapon } from '../../src/game/player';
import { HUB, R1, R3, R4, R6, R7, ROOMS, RoomId, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step } from './bots';
import { rng } from './skipRunner';

// Playtest 2026-12-26 (roof): rooms had no ceiling, so the Copper Wire's blink, wall-jumps and
// the Draft Dash carried him out of the picture and over the boss gates and walls. Seeded
// random players with every gain: never above the roof, never outside a shut arena.
const P = CONFIG.player;
const HZ = CONFIG.loop.stepHz;
const GATE_W = CONFIG.eliteArena.gateW;

interface Arena {
  room: RoomDef;
  gate: number;
  undone: number;
  on: (w: World) => boolean;
}
const ARENAS: Arena[] = [
  { room: R1, gate: R1.arenaX, undone: -1, on: (w) => w.arena.fightOn },
  { room: R3, gate: R3.denX, undone: Gain.MatriarchDone, on: (w) => w.den.fightOn },
  { room: R4, gate: R4.wardenX, undone: Gain.WardenDone, on: (w) => w.warden.fightOn },
  { room: R6, gate: R6.prismX!, undone: Gain.PrismDone, on: (w) => w.prism.fightOn },
];

function world(weapon: number, undone: number, eliteDone: boolean): { w: World; inp: Input } {
  const w = new World();
  w.gains.fill(1);
  w.gains[Gain.MuDone] = 0;
  if (undone >= 0) w.gains[undone] = 0;
  w.arena.setProgress(eliteDone, eliteDone, true);
  w.applyGains();
  w.player.weapon = weapon;
  w.applyLoadout();
  return { w, inp: new Input() };
}

const headY = (w: World): number => w.player.y - w.player.bodyH;

// A random player who likes to climb. Calls each() after every step; stops when it returns false.
function play(w: World, inp: Input, seed: number, secs: number, each: (t: number) => boolean): void {
  const rnd = rng(seed);
  const p = w.player;
  const held: number[] = [];
  let dir = 1;
  let dirT = 0;
  let jumpT = 0;
  for (let i = 0; i < HZ * secs; i++) {
    if (dirT-- <= 0) {
      dir = rnd() < 0.5 ? -1 : 1;
      dirT = Math.floor(HZ * (0.1 + rnd() * 2));
    }
    held.length = 0;
    if (jumpT > 0) {
      jumpT--;
      held.push(A.Jump);
    } else if (rnd() < 0.12) jumpT = 2 + Math.floor(rnd() * 40);
    if (rnd() < 0.03) held.push(A.Slash);
    if (rnd() < 0.12) held.push(A.Ability);
    if (rnd() < 0.03) held.push(A.Down);
    if (p.wisps < 8) p.wisps = P.maxWisps;
    p.pips = 3;
    step(w, inp, held, p.state === PState.Rest ? 0 : dir);
    if (!each(i)) return;
  }
}

describe('playtest (roof): every room has a ceiling', () => {
  it('no random player rises above any room', () => {
    const bad: string[] = [];
    for (const room of ROOMS) {
      for (let s = 0; s < 6; s++) {
        // The Wire mostly; the last two seeds climb by wall-jump alone.
        const { w, inp } = world(s < 4 ? Weapon.Wire : Weapon.Needle, -1, true);
        w.enter(room, 60 + ((s * 0.17 + 0.05) % 1) * (room.w - 120));
        play(w, inp, 9000 + room.id * 50 + s, 40, (t) => {
          if (headY(w) >= P.roofY) return true;
          bad.push(`room ${w.room.id} seed ${s} step ${t} x ${w.player.x.toFixed(0)} head ${headY(w).toFixed(1)}`);
          return false;
        });
      }
    }
    expect(bad).toEqual([]);
  });

  it('no random player leaves a shut arena while its fight is on', () => {
    const bad: string[] = [];
    const fought = [0, 0, 0, 0];
    ARENAS.forEach((a, k) => {
      for (let s = 0; s < 14; s++) {
        const { w, inp } = world(s < 11 ? Weapon.Wire : Weapon.Needle, a.undone, a.undone >= 0);
        w.enter(a.room, a.gate + CONFIG.eliteArena.startInPx + 40);
        play(w, inp, 4000 + k * 100 + s, 60, (t) => {
          if (!a.on(w)) return w.room === a.room && w.fadeT < 0;
          fought[k]!++;
          const x = w.player.x;
          const right = a.room.prismExitX ?? a.room.w;
          if (x > a.gate + GATE_W && x < right) return true;
          bad.push(`room ${a.room.id} seed ${s} step ${t} x ${x.toFixed(0)} head ${headY(w).toFixed(1)}`);
          return false;
        });
      }
    });
    // The fights really ran: a minute or more in each arena.
    for (const n of fought) expect(n).toBeGreaterThan(HZ * 60);
    expect(bad).toEqual([]);
  });

  it('stops a jump and a wall-jump like a ceiling: speed gone, he falls at once, no sticking', () => {
    const { w, inp } = world(Weapon.Needle, -1, true);
    // R1's right wall is closed: a wall-jump a few px under the top.
    w.enter(R1, R1.w - P.bodyHalfW, P.roofY + P.bodyH + 20);
    w.player.onGround = false;
    step(w, inp, [], 1);
    step(w, inp, [A.Jump], 1);
    expect(w.player.wallJumps).toBe(1);
    let hit = -1;
    for (let i = 0; i < 10 && hit < 0; i++) {
      step(w, inp, [A.Jump], 0);
      if (headY(w) === P.roofY) hit = i;
    }
    expect(hit).toBeGreaterThanOrEqual(0);
    expect(w.player.vy).toBe(0);
    expect(w.player.onGround).toBe(false);
    for (let i = 0; i < 12; i++) step(w, inp, [], 0);
    expect(headY(w)).toBeGreaterThan(P.roofY + 10);
  });

  it('the blink stops under the ceiling and is not spent when his head is at it', () => {
    const { w, inp } = world(Weapon.Wire, -1, true);
    w.enter(R1, 1300, P.roofY + P.bodyH + 50);
    w.player.onGround = false;
    step(w, inp, [A.Ability]);
    expect(w.player.blinks).toBe(1);
    // One step of gravity after the landing.
    expect(headY(w)).toBeGreaterThanOrEqual(P.roofY);
    expect(headY(w)).toBeLessThan(P.roofY + 1);
    w.player.place(1300, P.roofY + P.bodyH);
    w.player.onGround = false;
    w.player.blinkCool = 0;
    step(w, inp, []);
    w.player.y = P.roofY + P.bodyH;
    step(w, inp, [A.Ability]);
    expect(w.player.blinks).toBe(1);
  });

  it('a pellet against the ceiling unfolds only once there is room above it', () => {
    const { w, inp } = world(Weapon.Needle, -1, true);
    w.enter(R1, 1300, P.roofY + CONFIG.compress.pelletH);
    const p = w.player;
    p.onGround = false;
    p.compressed = true;
    p.bodyH = CONFIG.compress.pelletH;
    step(w, inp, [A.Ability]);
    expect(p.compressed).toBe(true);
    for (let i = 0; i < 15; i++) step(w, inp, []);
    step(w, inp, [A.Ability]);
    expect(p.compressed).toBe(false);
    expect(headY(w)).toBeGreaterThanOrEqual(P.roofY);
  });

  it('every ledge, door and grille near the top still has room for him', () => {
    for (const r of ROOMS) {
      for (let i = 0; i < r.solids.length; i += 4) {
        // A full-height wall, or a top he can stand on under the ceiling.
        const y = r.solids[i + 1]!;
        if (y > P.roofY) expect(y - P.bodyH, `room ${r.id} solid ${i / 4}`).toBeGreaterThanOrEqual(P.roofY);
      }
      for (let i = 0; i < r.doors.length; i += 8) {
        const to = ROOMS[r.doors[i + 4]!]!;
        expect(r.doors[i + 6]! - P.bodyH, `door ${r.id} to ${to.id}`).toBeGreaterThanOrEqual(P.roofY);
      }
    }
    // With his head at the ceiling he is well inside the hub's duct grille.
    const { w, inp } = world(Weapon.Needle, -1, true);
    const v = HUB.vent!;
    w.enter(HUB, v[0]! + v[2]! / 2, P.roofY + P.bodyH);
    w.player.onGround = false;
    for (let i = 0; i < HZ * 2 && w.room.id !== RoomId.R7; i++) step(w, inp, []);
    expect(w.room).toBe(R7);
  });
});
