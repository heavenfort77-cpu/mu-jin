import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain, GAIN_KEYS } from '../../src/game/gains';
import { ITEM_BALLOON, ITEM_BATTERY, ITEM_ROBE, ITEM_RUBBER } from '../../src/game/gear';
import { Weapon } from '../../src/game/player';
import { MAGE_TEST, R6, R6_ARENA_X, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step } from './bots';

// Batch 42: the Static Mage (GDD 6, T2).
const MG = CONFIG.mage;
const HZ = CONFIG.loop.stepHz;
const P = CONFIG.player;
const EMPTY: RoomDef = { ...MAGE_TEST, mites: Float32Array.of(), silverfish: Float32Array.of(), items: Float32Array.of() };

function make(room: RoomDef = EMPTY, wear: number[] = [], x = 260) {
  const w = new World();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.WardenDone, Gain.Wire, Gain.Robe, Gain.Battery, Gain.Balloon, Gain.Rubber]) w.gains[g] = 1;
  w.applyGains();
  w.gear.setMask(0);
  for (const i of wear) w.gear.autoWear(i);
  w.player.weapon = Weapon.Wire;
  w.applyLoadout();
  w.enter(room, x);
  return { w, inp: new Input() };
}

describe('the Static Mage (batch 42)', () => {
  it("the Copper Wire sends a spark that hits a mite past the swing's reach, a projectile hit (4 Dust)", () => {
    const { w, inp } = make({ ...EMPTY, mites: Float32Array.of(400) }, [], 260);
    const m = w.mites.pool.active[0]!;
    w.player.facing = 1;
    const dust0 = w.player.dust;
    step(w, inp, [A.Slash]);
    for (let i = 0; i < 20; i++) {
      m.x = 400;
      m.state = 0;
      step(w, inp);
    }
    expect(m.hp < CONFIG.mite.hp || w.mites.pool.count === 0).toBe(true);
    expect(w.player.dust - dust0).toBe(CONFIG.lens.dustPerHit);
  });

  it('Ability blinks him straight up (further with the Rubber Band); a solid above stops him under it', () => {
    for (const rubber of [false, true]) {
      const { w, inp } = make(EMPTY, rubber ? [ITEM_RUBBER] : []);
      const y0 = w.player.y;
      step(w, inp, [A.Ability]);
      // Within a step of gravity (applied after the blink in the same step).
      expect(Math.abs(y0 - w.player.y - MG.blinkPx * (rubber ? MG.rubberK : 1))).toBeLessThan(1);
      expect(w.player.blinks).toBe(1);
    }
    const roof: RoomDef = { ...EMPTY, solids: Float32Array.of(0, EMPTY.floorY, EMPTY.w, 60, 200, EMPTY.floorY - 70, 120, 10) };
    const { w, inp } = make(roof);
    step(w, inp, [A.Ability]);
    expect(w.player.y - w.player.bodyH).toBeGreaterThanOrEqual(EMPTY.floorY - 60 - 0.01);
  });

  it("the Robe's barrier soaks one hit; a full Static meter brings it back and is spent", () => {
    const { w } = make(EMPTY, [ITEM_ROBE]);
    const p = w.player;
    expect(p.barrierUp).toBe(true);
    const wisps = p.wisps;
    expect(p.hurt(4, p.x + 10)).toBe(false);
    expect([p.wisps, p.barrierUp, p.barrierSoaks]).toEqual([wisps, false, 1]);
    p.iframes = 0;
    p.hurt(4, p.x + 10);
    expect(p.wisps).toBe(wisps - 4);
    // Wall slides fill Static; a full meter recharges the barrier.
    p.static = CONFIG.stat.max - 0.01;
    p.clinging = true;
    (p as unknown as { stepStatic(r: RoomDef): void }).stepStatic(EMPTY);
    expect(p.barrierUp).toBe(true);
    expect(p.static).toBe(0);
  });

  it('Static fills 1.5x with the Battery, 2x with two Mage pieces, 3x with both', () => {
    expect(make(EMPTY, []).w.player.staticK).toBe(1);
    expect(make(EMPTY, [ITEM_BATTERY]).w.player.staticK).toBe(MG.batteryK * MG.twoPieceK);
    const solo = make(EMPTY, [ITEM_BATTERY]);
    solo.w.player.weapon = Weapon.Needle;
    solo.w.applyLoadout();
    expect(solo.w.player.staticK).toBe(MG.batteryK);
    expect(make(EMPTY, [ITEM_ROBE]).w.player.staticK).toBe(MG.twoPieceK);
  });

  it('the Balloon Scrap slows the drift', () => {
    const fall = (balloon: boolean) => {
      const { w, inp } = make(EMPTY, balloon ? [ITEM_BALLOON] : []);
      step(w, inp, [A.Jump]);
      for (let i = 0; i < 40; i++) step(w, inp, [A.Jump]);
      return w.player.vy;
    };
    expect(fall(false)).toBeCloseTo(P.driftFall, 5);
    expect(fall(true)).toBeCloseTo(P.driftFall * MG.balloonFallK, 5);
  });

  it('Chain arc: all 5 pieces and a full meter, hold Ability: up to 4 enemies in range take arcHits each', () => {
    const room: RoomDef = { ...EMPTY, mites: Float32Array.of(340, 380, 420, 460, 500), silverfish: Float32Array.of() };
    const { w, inp } = make(room, [ITEM_ROBE, ITEM_BATTERY, ITEM_BALLOON, ITEM_RUBBER], 300);
    expect(w.player.mageFull).toBe(true);
    w.player.static = CONFIG.stat.max;
    const n0 = w.mites.pool.count;
    for (let i = 0; i < Math.round(MG.arcHoldS * HZ) + 2; i++) step(w, inp, [A.Ability]);
    expect(w.player.arcs).toBe(1);
    expect(w.player.static).toBeLessThan(CONFIG.stat.max);
    // arcHits (2) kills a mite (2 hits): four gone, one left.
    expect(n0 - w.mites.pool.count).toBe(MG.arcTargets);
  });

  it('no Chain arc without the full set or a full meter', () => {
    const room: RoomDef = { ...EMPTY, mites: Float32Array.of(340) };
    const a = make(room, [ITEM_ROBE, ITEM_BATTERY], 300);
    a.w.player.static = CONFIG.stat.max;
    for (let i = 0; i < HZ; i++) step(a.w, a.inp, [A.Ability]);
    expect(a.w.player.arcs).toBe(0);
    const b = make(room, [ITEM_ROBE, ITEM_BATTERY, ITEM_BALLOON, ITEM_RUBBER], 300);
    b.w.player.static = 50;
    for (let i = 0; i < HZ; i++) step(b.w, b.inp, [A.Ability]);
    expect(b.w.player.arcs).toBe(0);
  });

  it('the Prism lays down the Copper Wire; walked into, it is owned and in hand; after Continue it still lies there', () => {
    const w = new World();
    w.gains.fill(0);
    w.gains[Gain.Cling] = 1;
    w.applyGains();
    w.enter(R6, R6_ARENA_X - 100);
    w.fish.pool.releaseAll();
    const inp = new Input();
    for (let i = 0; i < 300 && !w.prism.fightOn; i++) step(w, inp, [], 1);
    w.prism.hp = 1;
    w.prism.hitBox(Float32Array.of(w.prism.x - 5, R6.floorY - 30, 10, 30), 9003, 1);
    step(w, inp);
    expect(w.wireX).toBeGreaterThan(0);
    // Continue: a fresh world from the saved gains finds it again.
    const keys: Record<string, number> = {};
    for (let i = 0; i < GAIN_KEYS.length; i++) keys[GAIN_KEYS[i]!] = w.gains[i]!;
    const w2 = new World();
    w2.gains.fill(0);
    for (let i = 0; i < GAIN_KEYS.length; i++) w2.gains[i] = keys[GAIN_KEYS[i]!] === 1 ? 1 : 0;
    w2.applyGains();
    w2.enter(R6, w.wireX - 100);
    expect(w2.wireX).toBe(w.wireX);
    const inp2 = new Input();
    for (let i = 0; i < 200 && w2.gains[Gain.Wire] === 0; i++) step(w2, inp2, [], 1);
    expect(w2.gains[Gain.Wire]).toBe(1);
    expect(w2.player.weapon).toBe(Weapon.Wire);
  });
});
