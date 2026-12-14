import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { ITEM_FOIL, ITEM_GLOWSTAR, ITEM_GOGGLES, ITEM_SPOON } from '../../src/game/gear';
import { Weapon } from '../../src/game/player';
import { MAGE_TEST, R5, R5_LEDGE_X, R5_SHELF_END, R5_TOP_Y, R10, ROOMS, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step as bstep } from './bots';
import { newWalk, step } from './route';
import { ledgeDash, r10Loop } from './routeT2';

// Batch 44: R10 Window Sill and the Lens Archer's T2 pieces (GDD 6).
const AR = CONFIG.archer;
const L = CONFIG.lens;
const HZ = CONFIG.loop.stepHz;
const EMPTY: RoomDef = { ...MAGE_TEST, mites: Float32Array.of(), silverfish: Float32Array.of(), items: Float32Array.of(), sunbeams: Float32Array.of() };

function archer(room: RoomDef = EMPTY, wear: number[] = [], x = 300) {
  const w = new World();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.WardenDone, Gain.Goggles, Gain.Spoon, Gain.Glowstar, Gain.Foil]) w.gains[g] = 1;
  w.applyGains();
  w.arena.setProgress(true, true, true);
  w.gear.setMask(0);
  for (const i of wear) w.gear.autoWear(i);
  w.player.weapon = Weapon.Lens;
  w.applyLoadout();
  w.enter(room, x);
  return { w, inp: new Input() };
}

describe('R10 Window Sill (batch 44)', () => {
  it("from R5's top shelf a dash reaches the window ledge; a jump and a drift do not", () => {
    for (const dash of [false, true]) {
      const w = newWalk();
      w.gains.fill(0);
      for (const g of [Gain.Cling, Gain.WardenDone]) w.gains[g] = 1;
      if (dash) w.gains[Gain.Dash] = 1;
      w.applyGains();
      w.enter(R5, R5_SHELF_END - 60, R5_TOP_Y);
      w.mites.pool.releaseAll();
      w.hairballs.pool.releaseAll();
      for (let i = 0; i < 8; i++) step([], 1);
      step([A.Jump], 1);
      let done = false;
      for (let i = 0; i < HZ * 8 && !(i > 5 && w.player.onGround); i++) {
        if (dash && !done && w.player.vy >= 0) {
          step([], 1);
          step([A.Jump], 1);
          done = true;
          continue;
        }
        step([A.Jump], 1);
      }
      if (dash) {
        expect(w.player.y).toBe(R5_TOP_Y - 60);
        expect(w.player.x).toBeGreaterThan(R5_LEDGE_X);
      } else expect(w.player.y).toBeGreaterThan(R5_TOP_Y);
    }
  });

  it('the window → R10: the Spoon in the sun, up the chimney to the Foil on the sill, the Glow-star in the corner, back out', () => {
    const w = newWalk();
    w.gains.fill(0);
    for (const g of [Gain.Cling, Gain.WardenDone, Gain.Dash]) w.gains[g] = 1;
    w.applyGains();
    w.enter(R5, R5_SHELF_END - 60, R5_TOP_Y);
    ledgeDash();
    r10Loop();
    expect(ROOMS[R10.id]).toBe(R10);
  });
});

describe("the Lens Archer's pieces (batch 44)", () => {
  it("the Goggles' ward ignores the first shot in a room; the next one lands; a new room raises it again", () => {
    const { w } = archer(EMPTY, [ITEM_GOGGLES]);
    const p = w.player;
    expect(p.wardUp).toBe(true);
    const wisps = p.wisps;
    p.shotHit(2, p.x + 5);
    expect([p.wisps, p.wards]).toEqual([wisps, 1]);
    p.shotHit(2, p.x + 5);
    expect(p.wisps).toBe(wisps - 2);
    w.enter(EMPTY, 300);
    expect(p.wardUp).toBe(true);
  });

  it('the Chrome Spoon: a bolt glances back off its first wall', () => {
    const room: RoomDef = { ...EMPTY, solids: Float32Array.of(0, EMPTY.floorY, EMPTY.w, 60, 400, 0, 20, EMPTY.floorY) };
    for (const spoon of [false, true]) {
      const { w, inp } = archer(room, spoon ? [ITEM_SPOON] : [], 330);
      w.player.facing = 1;
      bstep(w, inp, [A.Slash]);
      let back = false;
      for (let i = 0; i < 30; i++) {
        bstep(w, inp);
        const b = (w as unknown as { bolts: { active: { vx: number }[]; count: number } }).bolts;
        for (let k = 0; k < b.count; k++) if (b.active[k]!.vx < 0) back = true;
      }
      expect(back, spoon ? 'spoon' : 'no spoon').toBe(spoon);
    }
  });

  it('the Glow-star regrows one pip out of the sun', () => {
    const { w, inp } = archer(EMPTY, [ITEM_GLOWSTAR]);
    w.player.pips = 0;
    for (let i = 0; i < Math.round(AR.glowS * HZ) + 2; i++) bstep(w, inp);
    expect(w.player.pips).toBe(AR.glowMax);
    for (let i = 0; i < Math.round(AR.glowS * HZ) * 2; i++) bstep(w, inp);
    expect(w.player.pips).toBe(AR.glowMax);
  });

  it("the Goggles and the Foil slow the sun's drain to a quarter; two Archer pieces charge pips twice as fast", () => {
    const sun: RoomDef = { ...EMPTY, sunbeams: Float32Array.of(100, 600) };
    const drain = (wear: number[]) => {
      const { w, inp } = archer(sun, wear);
      w.player.dust = 96;
      w.player.pips = 0;
      for (let i = 0; i < HZ * 8; i++) bstep(w, inp);
      return { dust: 96 - w.player.dust, pips: w.player.pips };
    };
    const none = drain([]);
    const both = drain([ITEM_GOGGLES, ITEM_FOIL]);
    expect(none.dust).toBe(Math.round(8 * L.sunDrainPerS));
    expect(both.dust).toBe(Math.round((8 * L.sunDrainPerS) / 4));
    // Goggles + Lens = 2 pieces: pips twice as fast (capped at pipsMax).
    expect(both.pips).toBeGreaterThanOrEqual(Math.min(L.pipsMax, none.pips * 2));
  });

  it('Focus beam: all 5 pieces, a pip, hold Ability: a pip spent; mites along the beam take beamHits', () => {
    const room: RoomDef = { ...EMPTY, mites: Float32Array.of(480, 560, 620) };
    const { w, inp } = archer(room, [ITEM_GOGGLES, ITEM_SPOON, ITEM_GLOWSTAR, ITEM_FOIL], 300);
    expect(w.player.archerFull).toBe(true);
    w.player.facing = 1;
    w.player.pips = 3;
    // Contact hits off (knockback would lift the core above the mites).
    w.player.iframes = 1e9;
    const x0 = w.player.x;
    for (let i = 0; i < Math.round(AR.beamHoldS * HZ) + 2; i++) bstep(w, inp, [A.Ability]);
    expect(w.player.beams).toBe(1);
    expect(w.player.pips).toBe(2);
    expect(w.player.x).toBe(x0);
    expect(w.mites.pool.count).toBe(0);
    // A short tap, released, is still the backflip shot.
    for (let i = 0; i < 20; i++) bstep(w, inp);
    bstep(w, inp, [A.Ability]);
    bstep(w, inp, [A.Ability]);
    for (let i = 0; i < 10; i++) bstep(w, inp);
    expect([w.player.beams, w.player.pips]).toEqual([1, 1]);
    expect(w.player.x).toBeLessThan(x0);
  });
  it('batch 123: with the 5 pieces and a pip, a Compress fold or unfold (Down + Ability) is neither a backflip nor a beam', () => {
    const { w, inp } = archer(EMPTY, [ITEM_GOGGLES, ITEM_SPOON, ITEM_GLOWSTAR, ITEM_FOIL], 300);
    w.gains[Gain.Compress] = 1;
    w.applyGains();
    expect(w.player.archerFull).toBe(true);
    w.player.pips = 3;
    for (let i = 0; i < 5; i++) bstep(w, inp);
    const x0 = w.player.x;
    // A tap folds (as the bot and a player fold before Max Suction).
    bstep(w, inp, [A.Down, A.Ability]);
    expect(w.player.compressed).toBe(true);
    for (let i = 0; i < 20; i++) bstep(w, inp, [A.Down]);
    // A fold held past the beam's hold time.
    bstep(w, inp);
    bstep(w, inp, [A.Ability]);
    expect(w.player.compressed).toBe(false);
    for (let i = 0; i < Math.round(AR.beamHoldS * HZ) + 4; i++) bstep(w, inp, [A.Ability]);
    for (let i = 0; i < 20; i++) bstep(w, inp);
    expect([w.player.beams, w.player.flips, w.player.pips]).toEqual([0, 0, 3]);
    expect(w.player.x).toBe(x0);
    // The Lens's own press still works after it.
    for (let i = 0; i < Math.round(AR.beamHoldS * HZ) + 2; i++) bstep(w, inp, [A.Ability]);
    expect([w.player.beams, w.player.pips]).toEqual([1, 2]);
  });
});
