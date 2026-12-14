import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { TrapKind, TrapState } from '../../src/game/traps';
import { R11, ROOMS, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step } from './bots';

// Batch 137 (owner playtest 2026-12-14 22:21: "some of the trap are almost at the edge of
// drift, too much of a difficulty"; named the floor vent, the sparking wires and gaps drifted
// across). Every floor hazard (each trap held live, each hazard strip) and each gap over a
// hazard must be crossable by a drift jump launched anywhere in a window at least
// CONFIG.traps.driftWindowPx wide (studio target; launch points 5 px apart, enemies removed).
const STEP = 5;
const MIN = CONFIG.traps.driftWindowPx;

function fresh(room: RoomDef, x: number, y = room.floorY) {
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.Cling] = 1;
  w.applyGains();
  w.enter(room, x, y);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  w.fish.pool.releaseAll();
  w.fleas.pool.releaseAll();
  w.roaches.pool.releaseAll();
  return { w, inp: new Input() };
}

// Run in from up to 120 px back on a surface that starts at surfL (top y0), jump d px before
// `edge` and hold Jump. Success: no hurt and standing beyond `past` (on `onY` when given).
function cross(room: RoomDef, surfL: number, edge: number, y0: number, d: number, past: number, live: (w: World) => void, onY = -1): boolean {
  const { w, inp } = fresh(room, Math.max(surfL + 6, edge - d - 120), y0);
  const p = w.player;
  if (Math.abs(p.y - y0) > 2) return false;
  let jumped = false;
  const h0 = p.hurts;
  const z0 = p.hazardHits;
  for (let t = 0; t < 600; t++) {
    live(w);
    if (!jumped && p.x >= edge - d) jumped = true;
    step(w, inp, jumped ? [A.Jump] : [], 1);
    if (p.hurts > h0 || p.hazardHits > z0) return false;
    if (jumped && t > 5 && p.onGround) return p.x > past && (onY < 0 || Math.abs(p.y - onY) < 2);
  }
  return false;
}

// Launch points d = 0, 5, 10 ... px before the edge, as far back as the launch surface goes.
function window(surfL: number, edge: number, fn: (d: number) => boolean): { px: number; room: number } {
  let n = 0;
  const room = Math.min(400, edge - surfL - 6);
  for (let d = 0; d <= room; d += STEP) if (fn(d)) n++;
  return { px: n * STEP, room };
}

// Where a floor run-up toward x starts: past the last solid that stands on the floor or hangs
// low enough to stop a jump (bottom within 100 px of the floor), and at most 400 px back.
function floorFrom(room: RoomDef, x: number): number {
  const s = room.solids;
  let l = x - 400;
  for (let k = 4; k < s.length; k += 4) {
    const r = s[k]! + s[k + 2]!;
    if (r <= x && r > l && s[k + 1]! < room.floorY && s[k + 1]! + s[k + 3]! > room.floorY - 100) l = r;
  }
  return l;
}

export function crossings(): { name: string; px: number; room: number }[] {
  const out: { name: string; px: number; room: number }[] = [];
  const reach = [CONFIG.traps.ventHalfW + CONFIG.traps.ventPullReachPx, CONFIG.traps.snapHalfW, CONFIG.traps.sparkHalfW];
  for (const room of ROOMS) {
    const tr = room.traps;
    for (let i = 0; i < tr.length / 2; i++) {
      // A tape snap is crossed on foot by timing (it springs, lies flat, re-arms): not held live.
      if (tr[i * 2 + 1] === TrapKind.Snap) continue;
      const tx = tr[i * 2]!;
      const r = reach[tr[i * 2 + 1]!]!;
      const live = (w: World) => {
        w.traps.state[i] = TrapState.Active;
        w.traps.t[i] = 1;
      };
      const l = floorFrom(room, tx - r);
      out.push({ name: 'room ' + room.id + ' trap ' + i + ' at ' + tx, ...window(l, tx - r, (d) => cross(room, l, tx - r, room.floorY, d, tx + r, live)) });
    }
    const hz = room.hazards;
    for (let i = 0; i < hz.length / 4; i++) {
      const hx = hz[i * 4]!;
      const hw = hz[i * 4 + 2]!;
      // A strip between raised blocks is crossed block to block (listed below), not from the floor.
      const l = floorFrom(room, hx);
      if (hx - l < 40) continue;
      out.push({ name: 'room ' + room.id + ' strip at ' + hx + ' w ' + hw, ...window(l, hx, (d) => cross(room, l, hx, room.floorY, d, hx + hw, () => undefined)) });
    }
  }
  // R11's first brick bed lies between two toy blocks: block top to block top.
  const s = R11.solids;
  out.push({ name: 'room ' + R11.id + ' block 1 to block 2 over the bed', ...window(s[4]!, s[4]! + s[6]!, (d) => cross(R11, s[4]!, s[4]! + s[6]!, s[5]!, d, s[8]!, () => undefined, s[9]!)) });
  return out;
}

describe('hazard crossings leave room for the drift (batch 137)', () => {
  it('every floor hazard and gap over a hazard: drift launch window at least driftWindowPx', () => {
    const c = crossings();
    // 1 vent, 3 sparks, 4 floor strips, 1 block gap (tape snaps are crossed on foot).
    expect(c.length).toBe(9);
    // Target: driftWindowPx, or most of a launch surface shorter than that (a narrow block).
    const tight = c.filter((x) => x.px < Math.min(MIN, x.room * CONFIG.traps.driftWindowShare)).map((x) => x.name + ': ' + x.px + ' of ' + x.room + ' px');
    expect(tight, tight.join('\n')).toEqual([]);
  });
});
