import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { DOOR_CRACK, DOOR_CRACK_CABLES, HUB, R4, R7, R8, RoomId, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 28: cracks only a Compress pellet squeezes through (the crack route into R7; R4 ↔
// R8), and R8 Laundry Pile with the Rogue set behind its gates. The bot cannot be hurt.
const HZ = CONFIG.loop.stepHz;
const FL = HUB.floorY;
let w: World;
let inp: Input;
function step(held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.player.iframes = 1e9;
  w.step(inp);
}
function idle(n: number) {
  for (let i = 0; i < n; i++) step();
}
function fresh(room: RoomDef, x: number, y = room.floorY): void {
  w = new World();
  inp = new Input();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.Compress, Gain.WardenDone]) w.gains[g] = 1;
  w.applyGains();
  w.enter(room, x, y);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
}
function pellet() {
  step([A.Down, A.Ability]);
  step([A.Down]);
  expect(w.player.compressed).toBe(true);
}
// Roll (as a pellet) or walk towards x until there, a room change, or max steps.
function rollTo(x: number, max = HZ * 30) {
  const room = w.room.id;
  for (let i = 0; i < max && w.room.id === room; i++) {
    const p = w.player;
    if (Math.abs(p.x - x) <= 3) return;
    step([], p.x < x ? 1 : -1);
  }
}
function crackOf(room: RoomDef, to: number): number {
  const d = room.doors;
  for (let i = 0; i < d.length; i += 8) if (d[i + 4] === to && (d[i + 7] === DOOR_CRACK || d[i + 7] === DOOR_CRACK_CABLES)) return i;
  return -1;
}
function untilRoom(id: number, max = HZ * 3) {
  for (let i = 0; i < max && w.room.id !== id; i++) step();
  idle(40);
}

describe('Cracks and R8 Laundry Pile (batch 28)', () => {
  it('the crack route into R7: only a pellet goes in, only with both cables cut, and the crack leads back', () => {
    const k = crackOf(HUB, RoomId.R7);
    expect(k).toBeGreaterThanOrEqual(0);
    const cx = HUB.doors[k]! + HUB.doors[k + 2]! / 2;
    expect(HUB.doors[k + 3]).toBeLessThan(CONFIG.player.bodyH);
    // Unfolded: standing in it, even pressing Up, goes nowhere.
    fresh(HUB, cx - 120);
    rollTo(cx);
    step([A.Up]);
    idle(30);
    expect(w.room.id).toBe(RoomId.Hub);
    // A pellet with the cables still on: a beep, no way through.
    fresh(HUB, cx - 120);
    pellet();
    rollTo(cx + 40);
    idle(30);
    expect([w.room.id, w.cracksUsed]).toEqual([RoomId.Hub, 0]);
    // Both cables cut: the pellet squeezes through into R7's antechamber, unfolded.
    fresh(HUB, cx - 120);
    w.gains[Gain.CableA] = 1;
    w.arena.cableCut = true;
    pellet();
    rollTo(cx + 40);
    untilRoom(RoomId.R7);
    expect([w.room.id, w.cracksUsed, w.player.compressed]).toEqual([RoomId.R7, 1, false]);
    expect(w.player.y).toBe(R7.floorY);
    expect(w.player.x).toBeLessThan(R7.muGateX);
    // Back the same way.
    const b = crackOf(R7, RoomId.Hub);
    pellet();
    rollTo(R7.doors[b]! - 10);
    untilRoom(RoomId.Hub);
    expect([w.room.id, w.player.y]).toEqual([RoomId.Hub, FL]);
  });

  it('R4 crawl → crack → R8: the Cloak in the pellet tunnel, the Shaving atop the folds, the Watch Gear under the web, the Dryer past the wall → back to R4', () => {
    const k = crackOf(R4, RoomId.R8);
    fresh(R4, R4.doors[k]! - 100);
    pellet();
    rollTo(R4.doors[k]! + 60);
    untilRoom(RoomId.R8);
    expect(w.room.id).toBe(RoomId.R8);
    expect(w.player.y).toBe(R8.floorY);
    const it = R8.items;
    // Unfolded he cannot reach the Cloak: the fold stops him at the tunnel's mouth.
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    rollTo(it[0]!, HZ * 4);
    expect(w.gains[Gain.Cloak]).toBe(0);
    // As a pellet he rolls in and takes it.
    rollTo(480);
    pellet();
    rollTo(it[0]!);
    expect(w.gains[Gain.Cloak]).toBe(1);
    // Out the far side, unfold, on to the stack of folds.
    rollTo(940);
    step([A.Ability]);
    idle(5);
    expect(w.player.compressed).toBe(false);
    // Climb: each fold from the one below with a running jump.
    const s = R8.solids;
    for (const f of [5, 6, 7]) {
      const fx = s[f * 4]!;
      const fy = s[f * 4 + 1]!;
      rollTo(fx - 50);
      for (let i = 0; i < 40 && !(w.player.onGround && w.player.y === fy); i++) step(i < 18 ? [A.Jump] : [], 1);
      idle(5);
      expect(w.player.y).toBe(fy);
    }
    rollTo(it[3]!);
    expect(w.gains[Gain.Shaving]).toBe(1);
    // Down to the web: jump, slam through it, take the Watch Gear in the sock pit, climb out.
    rollTo(it[6]!);
    for (let i = 0; i < HZ && !(w.player.onGround && w.player.y === R8.floorY); i++) step();
    rollTo(it[6]!);
    for (let i = 0; i < 12; i++) step([A.Jump]);
    step([A.Down, A.Ability]);
    for (let i = 0; i < HZ * 2 && !(w.player.onGround && w.player.y > R8.floorY); i++) step();
    idle(10);
    expect(w.gains[Gain.WatchGear]).toBe(1);
    for (let i = 0; i < 30; i++) step(i < 18 ? [A.Jump] : [], 1);
    idle(20);
    expect(w.player.y).toBe(R8.floorY);
    // The fold wall: unfolded he is stopped; as a pellet he passes under.
    const wallX = s[8 * 4]!;
    rollTo(wallX + 50, HZ * 6);
    expect(w.player.x).toBeLessThan(wallX);
    pellet();
    rollTo(it[9]!);
    expect(w.gains[Gain.Dryer]).toBe(1);
    // Home: back under the wall, unfold, a running jump over the open pit, the tunnel as a
    // pellet, into the crack to R4.
    // (The tape snap past the wall may have reset him unfolded: fold again at the wall.)
    rollTo(wallX + s[8 * 4 + 2]! + 20);
    if (!w.player.compressed) pellet();
    rollTo(wallX - 30);
    step([A.Ability]);
    idle(5);
    const pitR = s[1 * 4]!;
    rollTo(pitR + 6);
    for (let i = 0; i < 90 && !(i > 5 && w.player.onGround); i++) step(i < 18 ? [A.Jump] : [], -1);
    idle(5);
    expect([w.player.y, w.player.x < s[0 * 4 + 2]!]).toEqual([R8.floorY, true]);
    rollTo(s[4 * 4]! + s[4 * 4 + 2]! + 30);
    pellet();
    rollTo(R8.doors[0]! + 10, HZ * 60);
    untilRoom(RoomId.R4);
    expect(w.room.id).toBe(RoomId.R4);
    expect(w.cracksUsed).toBe(2);
    // All four were worn in the 6 pockets on pickup: with the Pin, the full set.
    expect(w.gear.pocketsUsed()).toBe(CONFIG.rogue.pocketsT1);
  });

  it('R8 is a real room: in ROOMS by id, with a lint nest, a chapter of its own and a music cue', () => {
    expect(R8.id).toBe(RoomId.R8);
    expect(R8.nestX).toBeGreaterThan(0);
    expect(CONFIG.music.roomCues[RoomId.R8]).toBeTruthy();
    fresh(HUB, 500);
    w.doc.on = true;
    w.enter(R8, 300);
    expect(w.doc.chapters).toBe(1);
  });
});
