import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { ITEM_COUNT, Gear, ITEM_CLOAK, ITEM_DRYER, ITEM_SHAVING, ITEM_SHELL, ITEM_WATCH } from '../../src/game/gear';
import { Weapon } from '../../src/game/player';
import { HUB, R1, R4, ROGUE_TEST, type RoomDef } from '../../src/game/rooms';
import { Warden } from '../../src/game/warden';
import { MuFight, MuMove } from '../../src/game/muFight';
import { World } from '../../src/game/world';

// Batch 27: the Safety Pin Rogue (GDD 6) and pockets to 6.
const R = CONFIG.rogue;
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
  w.hairballs.pool.releaseAll();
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
// The whole Rogue set owned, the Warden beaten (6 pockets), the Pin in hand, all 4 pieces worn.
function rogueSet(w: World) {
  for (const g of [Gain.WardenDone, Gain.Pin, Gain.Cloak, Gain.Shaving, Gain.WatchGear, Gain.Dryer]) w.gain(g);
  for (const i of [ITEM_CLOAK, ITEM_SHAVING, ITEM_WATCH, ITEM_DRYER]) w.gear.autoWear(i);
  w.setWeapon(Weapon.Pin);
}
type Priv = { critN(n: number, bolt: boolean, tx: number, tdir: number): number };

describe('Rogue gear (batch 27)', () => {
  it('pockets are 4 in T0 and 6 once the Warden crumbles: 3 trinkets fit, not 4', () => {
    const { w } = make(HUB, 500);
    expect(w.gear.pockets).toBe(K.pockets);
    for (const g of [Gain.Shaving, Gain.WatchGear, Gain.Dryer, Gain.Button]) w.gain(g);
    w.gear.autoWear(ITEM_SHAVING);
    w.gear.autoWear(ITEM_WATCH);
    w.gear.autoWear(ITEM_DRYER);
    expect(w.gear.pocketsUsed()).toBe(K.pockets);
    expect(w.gear.worn[ITEM_DRYER]).toBe(0);
    w.gain(Gain.WardenDone);
    expect(w.gear.pockets).toBe(R.pocketsT1);
    expect(w.gear.toggle(ITEM_DRYER)).toBe(true);
    expect(w.gear.toggle(1)).toBe(false);
  });

  it('one armor slot: the Cloak swaps the Shell out; armor costs no pockets; the save mask keeps 8 bits', () => {
    const g = new Gear();
    g.autoWear(ITEM_SHELL);
    g.autoWear(ITEM_CLOAK);
    expect(g.worn[ITEM_CLOAK]).toBe(0);
    expect(g.toggle(ITEM_CLOAK)).toBe(true);
    expect(g.worn[ITEM_SHELL]).toBe(0);
    expect(g.worn[ITEM_CLOAK]).toBe(1);
    expect(g.pocketsUsed()).toBe(0);
    g.autoWear(ITEM_DRYER);
    const m = g.mask();
    const h = new Gear();
    h.setMask(m);
    expect(Array.from(h.worn)).toEqual(Array.from(g.worn));
    // A batch 15 save (4 bits: Shell + Button) reads back with the Rogue bits off.
    h.setMask(0b0011);
    // Old saves' bits keep their items; every later item (batch 42 added the Mage's 4) reads 0.
    expect(Array.from(h.worn)).toEqual([1, 1, ...new Array<number>(ITEM_COUNT - 2).fill(0)]);
  });

  it('the Warden lays down the Safety Pin; walking into it owns it and puts it in hand', () => {
    const { w, inp } = make(R4, 100);
    w.warden.wonNow = true;
    w.warden.members[0]!.x = 300;
    step(w, inp);
    expect(w.gains[Gain.Compress]).toBe(1);
    expect(w.pinX).toBe(300);
    expect(w.gains[Gain.Pin]).toBe(0);
    w.player.x = 300;
    step(w, inp);
    expect(w.gains[Gain.Pin]).toBe(1);
    expect(w.player.weapon).toBe(Weapon.Pin);
    expect(w.arena.cardKey).toBe('card.pin');
    expect(w.pinX).toBe(-1);
    // Left behind and come back: it waits in the arena; taken, it is gone for good.
    const back = make(R4, 100);
    back.w.gains[Gain.WardenDone] = 1;
    back.w.enter(R4, 100);
    expect(back.w.pinX).toBe(R4.wardenX + R.pinInPx);
    w.enter(R4, 100);
    expect(w.pinX).toBe(-1);
  });

  it('the Pin stabs longer, thinner and quicker than the Needle', () => {
    const { w, inp } = make(R1, 300);
    step(w, inp, [A.Slash]);
    const needleCool = w.player.slashCool;
    const reach = w.player.swingReach;
    for (let i = 0; i < 40; i++) step(w, inp);
    w.gain(Gain.Pin);
    w.setWeapon(Weapon.Pin);
    step(w, inp, [A.Slash]);
    expect(w.player.swingReach - reach).toBe(R.stabReachPx);
    expect(w.player.swingThick).toBe(R.stabThickPx);
    expect(w.player.slashCool).toBeLessThan(needleCool);
  });

  it('step-through: a straight rush, untouchable, turning round at its end; Watch Gear halves its wait', () => {
    const { w, inp } = make(R1, 300);
    w.gain(Gain.Pin);
    w.setWeapon(Weapon.Pin);
    w.player.facing = 1;
    const x0 = w.player.x;
    step(w, inp, [A.Ability]);
    expect(w.player.stepThroughs).toBe(1);
    expect(w.player.iframes).toBeGreaterThan(0);
    expect(w.player.hurt(4, w.player.x + 5)).toBe(false);
    for (let i = 0; i < Math.round(R.stepS * HZ) + 1; i++) step(w, inp);
    expect(w.player.x - x0).toBeGreaterThan(R.stepVx * R.stepS * HZ * 0.8);
    expect(w.player.facing).toBe(-1);
    expect(w.player.stepCool).toBeGreaterThan(Math.round(R.stepCoolS * R.watchCoolK * HZ));
    const g = make(R1, 300);
    g.w.gain(Gain.Pin);
    g.w.gain(Gain.WatchGear);
    g.w.gear.autoWear(ITEM_WATCH);
    g.w.setWeapon(Weapon.Pin);
    step(g.w, g.inp, [A.Ability]);
    expect(g.w.player.stepCool).toBe(Math.round(R.stepCoolS * R.watchCoolK * HZ));
  });

  it('Tissue Cloak: every 4th hit misses, after i-frames and before armor', () => {
    const { w } = make(R1, 300);
    w.gain(Gain.Cloak);
    w.gear.autoWear(ITEM_CLOAK);
    w.applyLoadout();
    const start = w.player.wisps;
    const landed: boolean[] = [];
    for (let k = 0; k < 8; k++) {
      w.player.iframes = 0;
      w.player.stun = 0;
      landed.push(w.player.hurt(2, w.player.x + 10));
    }
    expect(landed).toEqual([true, true, true, false, true, true, true, false]);
    expect(w.player.evades).toBe(2);
    expect(start - w.player.wisps).toBe(6 * 2);
    // Off when the Cloak is taken off.
    w.gear.toggle(ITEM_CLOAK);
    w.applyLoadout();
    expect(w.player.evadeEvery).toBe(0);
  });

  it('Rogue 2-piece: a melee hit on a turned back gets extra needle-hits; Pencil Shaving adds more; bolts never crit', () => {
    const { w } = make(R1, 300);
    const crit = (w as unknown as Priv).critN.bind(w);
    w.gain(Gain.Pin);
    w.setWeapon(Weapon.Pin);
    expect(w.player.critBonus).toBe(0);
    expect(crit(1, false, 330, 1)).toBe(1);
    w.gain(Gain.Cloak);
    w.gear.autoWear(ITEM_CLOAK);
    w.applyLoadout();
    expect(w.player.critBonus).toBe(R.critHits);
    // Target right of him, facing right: its back is to him.
    expect(crit(1, false, 330, 1)).toBe(1 + R.critHits);
    // Facing him: no crit. Behind him on the left, facing left: a back again.
    expect(crit(1, false, 330, -1)).toBe(1);
    expect(crit(1, false, 270, -1)).toBe(1 + R.critHits);
    expect(crit(1, true, 330, 1)).toBe(1);
    w.gain(Gain.Shaving);
    w.gear.autoWear(ITEM_SHAVING);
    w.applyLoadout();
    expect(crit(1, false, 330, 1)).toBe(1 + R.critHits + R.shavingCritHits);
  });

  it('crits reach the Warden team and Mu: the back takes more, the face does not', () => {
    const wd = new Warden();
    wd.spawn(R4);
    wd.fightOn = true;
    const m = wd.members[1]!;
    m.x = 500;
    m.dir = 1;
    const hp = m.hp;
    const b = Float32Array.of(480, R4.floorY - 40, 40, 40);
    wd.hitBox(b, 1, 1, R4.floorY, 1, 450);
    expect(hp - m.hp).toBe(2);
    m.dir = -1;
    wd.hitBox(b, 2, 1, R4.floorY, 1, 450);
    expect(hp - m.hp).toBe(3);
    expect(wd.crits).toBe(1);
    // Mu: a hit on its back (it faces away from him) heats it more (GDD 6: backstab the filter).
    // Batch 117b: on the grille end of its body (its rear quarter), where he lands from behind.
    const mu = new MuFight(1920, 540);
    mu.on = true;
    mu.state = MuMove.Idle;
    mu.x = 600;
    mu.dir = 1;
    const fy = 460;
    const rear = mu.x - CONFIG.coldOpen.muW / 2;
    const mb = Float32Array.of(rear + 10, fy - 40, 20, 30);
    mu.hitBox(mb, 1, 1, fy, 1, rear - 20);
    const back = mu.heat;
    mu.dir = -1;
    mu.hitBox(mb, 2, 1, fy, 1, rear - 20);
    expect(back).toBeCloseTo(2 * (mu.heat - back));
    expect(mu.crits).toBe(1);
  });

  it('Pin Flurry: Ability held with all 5 Rogue pieces stabs 5 times; 4 pieces do not', () => {
    const { w, inp } = make(R1, 300);
    rogueSet(w);
    expect(w.player.rogueFull).toBe(true);
    const id0 = w.player.slashId;
    for (let i = 0; i < Math.round(R.flurryHoldS * HZ) + R.flurryStabs * (Math.round(R.flurryGapS * HZ) + 1) + 4; i++) step(w, inp, [A.Ability]);
    expect(w.player.flurries).toBe(1);
    expect(w.player.slashId - id0).toBe(R.flurryStabs);
    const four = make(R1, 300);
    rogueSet(four.w);
    four.w.gear.toggle(ITEM_DRYER);
    four.w.applyLoadout();
    for (let i = 0; i < 60; i++) step(four.w, four.inp, [A.Ability]);
    expect(four.w.player.flurries).toBe(0);
  });

  it('Dryer Sheet halves a snare', () => {
    const { w } = make(R1, 300);
    w.player.snare(40);
    expect(w.player.snareT).toBe(40);
    w.gain(Gain.Dryer);
    w.gear.autoWear(ITEM_DRYER);
    w.applyLoadout();
    w.player.snare(40);
    expect(w.player.snareT).toBe(Math.round(40 * R.dryerSnareK));
  });

  it('the Ability button shows for the Shield alone and for the Pin; the swap cycle reaches the Pin', () => {
    const { w } = make(HUB, 500);
    expect(w.abilityOwned()).toBe(false);
    w.gain(Gain.Shield);
    expect(w.abilityOwned()).toBe(true);
    const p = make(HUB, 500);
    p.w.gain(Gain.Pin);
    expect(p.w.abilityOwned()).toBe(true);
    expect(p.w.owns(Weapon.Pin)).toBe(true);
  });

  it('the Rogue test room holds the Cloak and three trinkets; picking them up wears them in 6 pockets', () => {
    const { w, inp } = make(ROGUE_TEST, 260);
    w.gain(Gain.WardenDone);
    w.gain(Gain.Pin);
    w.setWeapon(Weapon.Pin);
    for (const x of [380, 480, 580, 680]) {
      w.player.x = x;
      step(w, inp);
    }
    expect(w.itemsTaken).toBe(4);
    expect(w.gear.pocketsUsed()).toBe(R.pocketsT1);
    expect(w.player.rogueFull).toBe(true);
    expect(w.player.evadeEvery).toBe(R.evadeEvery);
  });

  it('the Rogue test room (id 8, outside the doc tables) starts no chapter card or stamp, so play is not paused', () => {
    // Cause of run 75's e2e failure: STAMP[8] and CH_TITLE[8] read undefined, which is !== null.
    const { w } = make(HUB, 500);
    w.doc.on = true;
    w.enter(ROGUE_TEST, 260);
    expect(w.doc.chapters).toBe(0);
    w.enter(R1, 100);
    expect(w.doc.chapters).toBe(1);
  });
});
