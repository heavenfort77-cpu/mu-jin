import { describe, expect, it } from 'vitest';
import { STRINGS } from '../../src/config';
import { Gain } from '../../src/game/gains';
import { DOOR_CABLES, HUB, HUB_UPPER_Y, isCrack, R4, R9, RoomId } from '../../src/game/rooms';
import { Input } from '../../src/core/input';
import { World } from '../../src/game/world';

// Batch 149 (owner 2026-12-19: "give hint of where"; "i could not get to waste basket and
// under the great canopy"): door plates name where a door leads, Mu's shut door counts the
// six power lines, a crack says when it is too narrow, and the pause menu lists the six with
// where each one is.
function world(): World {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  return w;
}

function doorTo(w: World, to: number, crack: boolean): number {
  const d = w.room.doors;
  for (let i = 0; i < d.length; i += 8) if (d[i + 4] === to && isCrack(d[i + 7]!) === crack) return i;
  throw new Error('no door to ' + to);
}

function cutAll(w: World): void {
  for (const g of [Gain.CableA, Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
  w.applyGains();
  w.arena.setProgress(true, true, false);
}

describe('route hints (batch 149)', () => {
  it('the pause list: a count and six rows with where; cut ones ticked', () => {
    const w = world();
    const rows: string[] = [];
    expect(w.goalRows(rows)).toBe(0);
    expect(rows.length).toBe(7);
    expect(rows[0]).toBe(STRINGS['goal.title'] + '0' + STRINGS['goal.of']);
    expect(rows[3]).toBe(STRINGS['goal.todo'] + STRINGS['goal.canopy']);
    expect(rows[6]).toBe(STRINGS['goal.todo'] + STRINGS['goal.waste']);
    expect(STRINGS['goal.canopy']).toContain("hub's upper floor");
    expect(STRINGS['goal.waste']).toContain('Clump Compress');
    w.gains[Gain.CableA] = 1;
    w.gains[Gain.CordR12] = 1;
    expect(w.goalRows(rows)).toBe(0b100001);
    expect(rows[0]).toBe(STRINGS['goal.title'] + '2' + STRINGS['goal.of']);
    expect(rows[1]!.startsWith(STRINGS['goal.done'])).toBe(true);
    expect(rows[6]!.startsWith(STRINGS['goal.done'])).toBe(true);
  });

  it("door plates: the hub's doors name their rooms; Mu's shut door counts the lines", () => {
    const w = world();
    w.enter(HUB, 1300, HUB_UPPER_Y);
    expect(w.doorPlate(doorTo(w, RoomId.R4, false))).toBe(STRINGS['doc.chap.title.4']);
    expect(STRINGS['doc.chap.title.4']).toBe('Under the Great Canopy');
    const mu = doorTo(w, RoomId.R7, false);
    expect(w.room.doors[mu + 7]).toBe(DOOR_CABLES);
    expect(w.doorPlate(mu)).toBe(STRINGS['door.muA'] + '0' + STRINGS['door.muB']);
    w.gains[Gain.CordR4] = 1;
    expect(w.doorPlate(mu)).toBe(STRINGS['door.muA'] + '1' + STRINGS['door.muB']);
    cutAll(w);
    expect(w.doorPlate(mu)).toBe(STRINGS['doc.chap.title.3']);
    w.enter(R4, 300);
    expect(w.doorPlate(doorTo(w, RoomId.Hub, false))).toBe(STRINGS['door.hub']);
  });

  it("the Cable Nest's crack: too narrow without Clump Compress, then names the Wastebasket", () => {
    const w = world();
    w.enter(R9, 300);
    const c = doorTo(w, RoomId.R12, true);
    expect(w.doorPlate(c)).toBe(STRINGS['door.crackShut']);
    w.gains[Gain.Compress] = 1;
    w.applyGains();
    expect(w.doorPlate(c)).toBe(STRINGS['door.crack'] + 'The Wastebasket');
  });

  it('standing on the ground in a door sets the plate; stepping off clears it', () => {
    const w = world();
    const r4 = doorTo(w, RoomId.R4, false);
    w.enter(HUB, HUB.doors[r4]! + HUB.doors[r4 + 2]! / 2, HUB_UPPER_Y);
    const inp = new Input();
    for (let i = 0; i < 10; i++) w.step(inp);
    expect(w.labelDoor).toBe(r4);
    inp.moveX = 1;
    for (let i = 0; i < 40; i++) w.step(inp);
    expect(w.labelDoor).toBe(-1);
    // Cause of a crash found in the shots: a door index from the room left behind named a
    // door this room lacks. Entering a room clears it.
    inp.moveX = 0;
    w.enter(HUB, HUB.doors[r4]! + HUB.doors[r4 + 2]! / 2, HUB_UPPER_Y);
    for (let i = 0; i < 10; i++) w.step(inp);
    expect(w.labelDoor).toBe(r4);
    w.enter(R9, 300);
    expect(w.labelDoor).toBe(-1);
  });
});
