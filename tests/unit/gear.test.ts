import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { armorDamage } from '../../src/game/gear';
import { Weapon } from '../../src/game/player';
import { HUB, R1, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 15: the Knight kit, pockets, armor and the Static meter (GDD 4-6).
const K = CONFIG.knight;
const HZ = CONFIG.loop.stepHz;

function make(room: RoomDef, x: number, y = room.floorY) {
  const w = new World();
  w.gains.fill(0);
  w.gear.setMask(0);
  w.applyGains();
  w.applyLoadout();
  w.enter(room, x, y);
  w.mites.pool.releaseAll();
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
function tap(w: World, inp: Input, a: number) {
  step(w, inp, [a]);
  step(w, inp);
}

describe('Knight kit (batch 15)', () => {
  it('armor follows the GDD table: DR rounding and minimum 1', () => {
    // GDD 4 table: armor 0/25/50/75/100 → chip 2,2,1,1,1; standard 4,3,3,2,2; heavy 8,6,5,5,4.
    const rows: [number, number, number, number][] = [[0, 2, 4, 8], [25, 2, 3, 6], [50, 1, 3, 5], [75, 1, 2, 5], [100, 1, 2, 4]];
    for (const [a, c, s, h] of rows) {
      expect([armorDamage(2, a), armorDamage(4, a), armorDamage(8, a)], `armor ${a}`).toEqual([c, s, h]);
    }
  });

  it('picking up the canopy pieces wears them; two trinkets fill the pockets; armor slows the heal', () => {
    const { w, inp } = make(R1, 600, 170);
    w.gain(Gain.Cling);
    step(w, inp);
    expect(w.gains[Gain.Shell]).toBe(1);
    expect(w.arena.cardKey).toBe('card.shell');
    w.player.x = 720;
    step(w, inp);
    expect(w.gains[Gain.Button]).toBe(1);
    expect(w.player.armor).toBe(50);
    expect(w.player.healSteps).toBe(Math.round((1 + 2 * K.healPer25S) * HZ));
    w.gain(Gain.Penny);
    w.gear.autoWear(2);
    w.gain(Gain.Paperclip);
    w.gear.autoWear(3);
    expect(w.gear.pocketsUsed()).toBe(K.pockets);
    expect(w.gear.worn[3]).toBe(0);
    expect(w.gear.toggle(3)).toBe(false);
    w.gear.toggle(1);
    expect(w.gear.toggle(3)).toBe(true);
  });

  it('the nest loadout panel: Down opens, Jump toggles, Slash closes; Ability cycles weapons', () => {
    const { w, inp } = make(HUB, HUB.nestX);
    w.gain(Gain.Shield);
    w.gain(Gain.Shell);
    w.gear.autoWear(0);
    w.applyLoadout();
    tap(w, inp, A.Up);
    expect(w.player.state).toBe(3);
    tap(w, inp, A.Down);
    expect(w.gear.open).toBe(true);
    tap(w, inp, A.Down);
    expect(w.gear.cursor).toBe(1);
    tap(w, inp, A.Jump);
    expect(w.gear.worn[0]).toBe(0);
    expect(w.player.armor).toBe(0);
    tap(w, inp, A.Up);
    tap(w, inp, A.Jump);
    expect(w.player.weapon).toBe(Weapon.Shield);
    tap(w, inp, A.Slash);
    expect(w.gear.open).toBe(false);
    expect(w.player.state).toBe(3);
    tap(w, inp, A.Ability);
    expect(w.player.weapon).toBe(Weapon.Needle);
  });

  // Batch 147 (owner 2026-12-18: "how to change weapon? was it even stated?"): every new
  // weapon's card says where to change weapon; the Needle's does not.
  it('a weapon card carries the "change weapon at a lint nest" line', () => {
    const { w } = make(R1, 300);
    w.gain(Gain.Shield);
    w.setWeapon(Weapon.Shield);
    expect(w.arena.cardKey).toBe('card.shield');
    expect(w.arena.cardSub).toBe('card.swapHint');
    expect(STRINGS['card.swapHint']).toContain('lint nest');
    w.setWeapon(Weapon.Needle);
    expect(w.arena.cardSub).toBe(null);
  });

  it('the Thimble Shield bashes for 2 needle-hits; its charge rushes forward and blocks a dart from the front', () => {
    const { w, inp } = make(R1, 300);
    w.gain(Gain.Shield);
    w.setWeapon(Weapon.Shield);
    w.player.facing = 1;
    tap(w, inp, A.Slash);
    expect(w.player.bashes).toBe(1);
    expect(w.player.swingHits).toBe(K.bashHits);
    for (let i = 0; i < 40; i++) step(w, inp);
    const x0 = w.player.x;
    step(w, inp, [A.Ability]);
    const d = w.hairballs.darts.acquire()!;
    d.x = w.player.x + 14;
    d.y = w.player.coreY();
    d.vx = -1;
    d.life = 60;
    const wisps = w.player.wisps;
    step(w, inp);
    expect(w.player.charges).toBe(1);
    expect(w.blocks).toBe(1);
    expect(w.player.wisps).toBe(wisps);
    for (let i = 0; i < 20; i++) step(w, inp);
    expect(w.player.x - x0).toBeGreaterThan(K.chargeVx * K.chargeS * HZ * 0.8);
  });

  it('worn armor reduces a hit; Knight 2-piece halves knockback', () => {
    const { w } = make(R1, 300);
    w.gain(Gain.Shield);
    w.gain(Gain.Shell);
    w.gear.autoWear(0);
    w.setWeapon(Weapon.Shield);
    expect(w.player.knockK).toBe(K.twoPieceKnock);
    const before = w.player.wisps;
    w.player.hurt(4, w.player.x + 10);
    // Armor 25 turns a standard 4w hit into 3w (GDD 4 table).
    expect(before - w.player.wisps).toBe(3);
    expect(Math.abs(w.player.vx)).toBeCloseTo(CONFIG.player.hurtVx * K.twoPieceKnock);
  });

  it('Static fills on carpet and wall slides, never in the hub; a pounce spends it for a harder hit', () => {
    const { w, inp } = make(R1, 100);
    w.gain(Gain.Cling);
    // Back and forth on the carpet before the vent (batch 19 put a vent at x 890).
    for (let i = 0; i < 300; i++) step(w, inp, [], i % 100 < 50 ? 1 : -1);
    expect(w.player.static).toBeGreaterThan(20);
    const hub = make(HUB, 500);
    hub.w.gain(Gain.Cling);
    for (let i = 0; i < 100; i++) step(hub.w, hub.inp, [], i % 50 < 25 ? 1 : -1);
    expect(hub.w.player.static).toBe(0);
    w.player.static = 50;
    w.player.sinceWallJump = 2;
    w.player.slashCool = 0;
    tap(w, inp, A.Slash);
    expect(w.player.pounces).toBe(1);
    expect(w.player.static).toBe(50 - CONFIG.stat.pounceCost);
    expect(w.player.swingHits).toBe(1 + CONFIG.stat.pounceHits);
  });
});
