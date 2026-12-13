import { describe, expect, it } from 'vitest';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { GATE_OPEN_X, HUB, HUB_UPPER_Y, R1, R3, RoomId, skipColBottom, skipColX, type RoomDef } from '../../src/game/rooms';
import { CONFIG } from '../../src/config';
import { World } from '../../src/game/world';

// Batch 13: the T0 loop's rooms (GDD 7): wall-jump, doors, the shortcut plug, cable A, the
// Den's one-way drop and climb, and the radiator's warm air (the expert skip).

function make(room: RoomDef, x: number, y = room.floorY, cling = false) {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  if (cling) w.gain(Gain.Cling);
  w.enter(room, x, y);
  w.mites.pool.releaseAll();
  w.player.iframes = 1e9;
  return { w, inp: new Input() };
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
function settle(w: World, inp: Input, n = 90) {
  for (let i = 0; i < n; i++) step(w, inp);
}
// Through a door: Up, then wait out the fade.
function useDoor(w: World, inp: Input) {
  step(w, inp, [A.Up]);
  settle(w, inp, 60);
}
// A single-wall climber: pushes into the wall on `side`, springs off whenever it clings,
// holds Jump while rising. Stops when standing at or above topY. Returns steps used.
function climb(w: World, inp: Input, side: number, topY: number, max = 1500): number {
  let held = false;
  for (let i = 0; i < max; i++) {
    const p = w.player;
    if (p.onGround && p.y <= topY + 0.5 && i > 5) return i;
    const keys: number[] = [];
    if (p.onGround && !held) keys.push(A.Jump);
    else if (p.clinging && !held) keys.push(A.Jump);
    else if (p.vy < 0 && held) keys.push(A.Jump);
    held = keys.includes(A.Jump);
    step(w, inp, keys, side);
  }
  return -1;
}
// Tries to get up a wall with jumps and drifts only (no cling): returns the best feet y.
function jumpAndDrift(w: World, inp: Input, side: number, n = 900): number {
  let best = 1e9;
  for (let i = 0; i < n; i++) {
    const p = w.player;
    const keys = p.onGround && i % 40 < 2 ? [] : [A.Jump];
    step(w, inp, keys, side);
    if (p.onGround) best = Math.min(best, p.y);
  }
  return best;
}

describe('T0 rooms (batch 13, GDD 7)', () => {
  it('wall-jump climbs the hub table leg to the upper floor; jumps and drifts cannot', () => {
    const a = make(HUB, 900, HUB.floorY, true);
    expect(climb(a.w, a.inp, 1, HUB_UPPER_Y)).toBeGreaterThan(0);
    expect(a.w.player.y).toBe(HUB_UPPER_Y);
    // On the upper floor (its edge counts: the body overlaps the slab).
    expect(a.w.player.x).toBeGreaterThan(960 - 12);
    expect(a.w.player.wallJumps).toBeGreaterThanOrEqual(2);
    const b = make(HUB, 900);
    expect(jumpAndDrift(b.w, b.inp, 1)).toBeGreaterThan(HUB_UPPER_Y + 100);
  });

  it('the shortcut plug opens only from above, drops him to the hub floor and stays open', () => {
    const below = make(HUB, 1070);
    for (let i = 0; i < 40; i++) step(below.w, below.inp, i % 20 === 0 ? [A.Up, A.Slash] : [A.Up]);
    expect(below.w.gains[Gain.Shortcut]).toBe(0);
    const { w, inp } = make(HUB, 1070, HUB_UPPER_Y);
    settle(w, inp, 5);
    expect(w.player.y).toBe(HUB_UPPER_Y);
    step(w, inp, [A.Slash]);
    expect(w.gains[Gain.Shortcut]).toBe(1);
    settle(w, inp, 60);
    expect(w.player.y).toBe(HUB.floorY);
    const again = new World();
    again.gains[Gain.Shortcut] = 1;
    again.applyGains();
    expect(HUB.solids[HUB.plugSolid * 4]).toBe(GATE_OPEN_X);
    again.gains[Gain.Shortcut] = 0;
    again.applyGains();
    expect(HUB.solids[HUB.plugSolid * 4]).toBe(1040);
  });

  it('R1 burrow leads to the Den mouth and back', () => {
    const { w, inp } = make(R1, 2180);
    useDoor(w, inp);
    expect(w.room.id).toBe(RoomId.R3);
    expect(w.player.y).toBe(230);
    const back = w.doorsUsed;
    w.player.x = 60;
    settle(w, inp, 3);
    useDoor(w, inp);
    expect(w.room.id).toBe(RoomId.R1);
    expect(w.doorsUsed).toBe(back + 1);
  });

  it('cable A is cut by one slash at the Den mouth', () => {
    const { w, inp } = make(R3, 380, 230);
    w.player.facing = 1;
    step(w, inp, [A.Slash]);
    expect(w.gains[Gain.CableA]).toBe(1);
  });

  it('the drop into the Den is one-way without wall-jump; with it the mouth is climbed', () => {
    const a = make(R3, 560);
    expect(jumpAndDrift(a.w, a.inp, -1)).toBeGreaterThan(230 + 100);
    const b = make(R3, 560, R3.floorY, true);
    expect(climb(b.w, b.inp, -1, 230)).toBeGreaterThan(0);
    expect(b.w.player.x).toBeLessThan(500 + 12);
  });

  it('the Den climb reaches the gap into the hub upper floor', () => {
    const { w, inp } = make(R3, 1780, R3.floorY, true);
    expect(climb(w, inp, 1, 100)).toBeGreaterThan(0);
    w.player.vx = 0;
    settle(w, inp, 5);
    useDoor(w, inp);
    expect(w.room.id).toBe(RoomId.Hub);
    expect(w.player.y).toBe(HUB_UPPER_Y);
  });

  it("Mu's door stays shut until both cables (and, batch 55, all four power cords) are cut, then leads to R7", () => {
    const { w, inp } = make(HUB, HUB.w - 145, HUB_UPPER_Y);
    w.gain(Gain.CableA);
    for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
    settle(w, inp, 3);
    expect(w.nearDoor).toBeGreaterThanOrEqual(0);
    useDoor(w, inp);
    expect(w.room.id).toBe(RoomId.Hub);
    w.arena.cableCut = true;
    useDoor(w, inp);
    expect(w.room.id).toBe(RoomId.R7);
  });

  // Batch 55: the one tall column became a chain of short ones (the skip to Mu, skip.test.ts);
  // drifting in the first still rises, and only to its top.
  it('warm air: drifting in the first column rises to its top and no higher', () => {
    const { w, inp } = make(HUB, skipColX(0));
    step(w, inp, [A.Jump]);
    for (let i = 0; i < 400; i++) step(w, inp, [A.Jump]);
    expect(w.player.updraftSteps).toBeGreaterThan(30);
    const top = skipColBottom(0) - CONFIG.skip.colH;
    expect(w.player.y).toBeGreaterThan(top - 10);
    expect(w.player.y).toBeLessThan(top + 10);
  });
});

// Batches 75-79: each T2/T3 felt room names every solid in its CONFIG kinds string (one letter
// per solid, floor first), and its bake draws its fixed solids (none of them live).
describe('felt room kinds', () => {
  it('one kind letter per solid, and the rooms bake their solids', async () => {
    const rooms = await import('../../src/game/rooms');
    const { bakesSolids, roomBake, liveSolid } = await import('../../src/game/felt');
    const F = CONFIG.felt;
    const list: [RoomDef, string][] = [[rooms.R5, F.shelf.kinds], [rooms.R9, F.cable.kinds], [rooms.R10, F.sill.kinds], [rooms.R11, F.toy.kinds], [rooms.R12, F.bin.kinds]];
    for (const [room, kinds] of list) {
      expect(kinds.length, `room ${room.id}`).toBe(room.solids.length / 4);
      expect(kinds[0]).toBe('f');
      expect(roomBake(room)).not.toBeNull();
      expect(bakesSolids(room)).toBe(true);
      for (let k = 0; k < kinds.length; k++) expect(liveSolid(room, k)).toBe(false);
    }
  });
});
