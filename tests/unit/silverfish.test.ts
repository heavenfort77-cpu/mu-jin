import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { S } from '../../src/core/sfx';
import { ROGUE_TEST, type RoomDef } from '../../src/game/rooms';
import { FState, type Fish } from '../../src/game/silverfish';
import { World } from '../../src/game/world';
import { step } from './bots';
import { recordSfx } from './sfxRec';

// Batch 39: the Silverfish (GDD 8, T2 dasher).
const F = CONFIG.silverfish;
const HZ = CONFIG.loop.stepHz;
const ROOM: RoomDef = { ...ROGUE_TEST, mites: Float32Array.of(), hairballs: Float32Array.of(), items: Float32Array.of(), silverfish: Float32Array.of(900) };

function make(fishX = 900, x = 500) {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enter({ ...ROOM, silverfish: Float32Array.of(fishX) }, x);
  return { w, inp: new Input(), f: () => w.fish.pool.active[0] as Fish | undefined };
}

describe('Silverfish (batch 39)', () => {
  it('level and near: it flattens for at least 0.4 s, then lunges about 220 px along the floor', () => {
    const heard = recordSfx();
    const { w, inp, f } = make(900, 700);
    f()!.dir = -1;
    let tellT = 0;
    let lungeX0 = 0;
    let lunged = false;
    for (let i = 0; i < HZ * 3 && !lunged; i++) {
      w.player.iframes = 1e9;
      w.player.x = 700;
      step(w, inp);
      const o = f()!;
      if (o.state === FState.Tell) tellT = o.t;
      if (o.state === FState.Lunge) {
        lunged = true;
        lungeX0 = o.x;
      }
    }
    expect(lunged).toBe(true);
    expect(tellT / HZ).toBeGreaterThanOrEqual(0.4);
    expect(w.fish.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
    for (let i = 0; i < HZ && f()!.state === FState.Lunge; i++) {
      w.player.iframes = 1e9;
      step(w, inp);
    }
    expect(Math.abs(f()!.x - lungeX0)).toBeGreaterThan(180);
    expect(heard[S.tellSmall]).toBeGreaterThan(0);
    expect(heard[S.fishLunge]).toBe(1);
  });

  it('not level (he is above it on a ledge): it never tells', () => {
    const { w, inp, f } = make(900, 700);
    f()!.dir = -1;
    for (let i = 0; i < HZ * 3; i++) {
      w.player.iframes = 1e9;
      w.player.x = 700;
      w.player.y = ROOM.floorY - 80;
      w.player.vy = 0;
      step(w, inp);
      expect(f()!.state).not.toBe(FState.Tell);
    }
  });

  it('it sees only ahead: behind it, level and near, it never tells', () => {
    const { w, inp, f } = make(900, 960);
    f()!.dir = -1;
    for (let i = 0; i < HZ * 2; i++) {
      w.player.iframes = 1e9;
      w.player.x = f()!.x - f()!.dir * 60;
      step(w, inp);
      if (f()!.state === FState.Walk && f()!.dir * (w.player.x - f()!.x) > 0) break;
      expect(f()!.state).not.toBe(FState.Tell);
    }
  });

  it('its head shrugs off a hit from the front; from behind, or resting after a lunge, hits land', () => {
    const { w, f } = make(900, 860);
    const o = f()!;
    o.dir = -1;
    o.state = FState.Walk;
    expect(w.fish.lands(o, 860)).toBe(false);
    expect(w.fish.glanced).toBe(1);
    expect(w.fish.lands(o, 940)).toBe(true);
    o.state = FState.Rest;
    expect(w.fish.lands(o, 860)).toBe(true);
  });

  it('a lunge hits for a standard hit; touching it otherwise is a chip', () => {
    for (const lunge of [true, false]) {
      const { w, inp, f } = make(900, 500);
      const o = f()!;
      o.state = lunge ? FState.Lunge : FState.Rest;
      o.t = 0;
      w.player.x = o.x - 4;
      w.player.iframes = 0;
      const before = w.player.wisps;
      step(w, inp);
      expect(before - w.player.wisps).toBe(lunge ? F.lungeWisps : F.contactWisps);
    }
  });

  // Fairness: a bot that sees the tell 0.15 s late jumps and drifts over the lunge, then
  // turns and slashes its back. It is never hit, and it kills them.
  it('expert bot: drift over the lunge, slash the back; never hit, all three killed', () => {
    const w = new World();
    w.gains.fill(0);
    w.applyGains();
    w.enter({ ...ROOM, silverfish: Float32Array.of(800, 1300, 1700) }, 300);
    const inp = new Input();
    const react = Math.round(0.15 * HZ);
    let last = -99;
    let t = 0;
    for (t = 0; t < HZ * 90 && w.fish.pool.count > 0; t++) {
      const p = w.player;
      const a = w.fish.pool.active;
      let near: Fish | null = null;
      for (let i = 0; i < w.fish.pool.count; i++) if (near === null || Math.abs(a[i]!.x - p.x) < Math.abs(near.x - p.x)) near = a[i]!;
      const o = near!;
      const dx = o.x - p.x;
      const toward = dx > 0 ? 1 : -1;
      const held: number[] = [];
      let mx = 0;
      const coming = (o.state === FState.Tell && o.t >= react) || o.state === FState.Lunge;
      if (coming && (p.x - o.x) * o.dir > 0) {
        // In front of it: jump and drift straight up over the lunge.
        if (p.onGround && inp.held[A.Jump] === 0) held.push(A.Jump);
        else if (!p.onGround) held.push(A.Jump);
      } else if (!p.onGround) {
        held.push(A.Jump);
      } else if (o.state === FState.Rest || (p.x - o.x) * o.dir < 0) {
        // Resting, or he is behind it: close in and slash.
        mx = Math.abs(dx) > 30 ? toward : 0;
        if (Math.abs(dx) < 46 && t - last > 18) {
          p.facing = toward;
          held.push(A.Slash);
          last = t;
        }
      } else if (Math.abs(dx) > 200) {
        mx = toward;
      }
      step(w, inp, held, mx);
    }
    console.log(`FISHBOT s=${(t / HZ).toFixed(1)} hurts=${w.player.hurts} left=${w.fish.pool.count} lunges=${w.fish.lunges} glanced=${w.fish.glanced}`);
    expect(w.fish.pool.count).toBe(0);
    expect(w.player.hurts).toBe(0);
  });
});
