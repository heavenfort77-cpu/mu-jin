import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { HUB, R4, R7, R8, RoomId, type RoomDef } from '../../src/game/rooms';
import { crackOf, idle, newWalk, pellet, r8Loop, rollTo, step, untilRoom } from './route';

// Batch 28: cracks only a Compress pellet squeezes through (the crack route into R7; R4 ↔
// R8), and R8 Laundry Pile with the Rogue set behind its gates. The bot cannot be hurt.
// The walking helpers and the R8 loop live in ./route (batch 32).
const FL = HUB.floorY;
let w: ReturnType<typeof newWalk>;
function fresh(room: RoomDef, x: number, y = room.floorY): void {
  w = newWalk();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.Compress, Gain.WardenDone]) w.gains[g] = 1;
  w.applyGains();
  w.enter(room, x, y);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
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
    // Both cables and (batch 55) all four power cords cut: the pellet squeezes through into
    // R7's antechamber, unfolded.
    fresh(HUB, cx - 120);
    w.gains[Gain.CableA] = 1;
    w.arena.cableCut = true;
    for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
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
    r8Loop();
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
