import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { S } from '../../src/core/sfx';
import { Gain } from '../../src/game/gains';
import { Weapon } from '../../src/game/player';
import { RState } from '../../src/game/roach';
import { FLEA_TEST, R1, R10, R5, R6, R6_ARENA_X, ROACH_TEST, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { step } from './bots';
import { recordSfx } from './sfxRec';

// Batch 90: the sound audit's gaps, each heard at its moment.
const HZ = CONFIG.loop.stepHz;

function at(r: RoomDef, x: number, y = r.floorY) {
  const w = new World();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.Compress]) w.gains[g] = 1;
  w.applyGains();
  w.player.weapon = Weapon.Needle;
  w.applyLoadout();
  w.enter(r, x, y);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  w.player.iframes = 1e9;
  return { w, inp: new Input() };
}

describe('batch 90 sounds', () => {
  it('a fall ends in one felt land', () => {
    const { w, inp } = at(R1, 300);
    const heard = recordSfx();
    w.player.place(300, R1.floorY - 160);
    w.player.onGround = false;
    for (let i = 0; i < HZ && !w.player.onGround; i++) step(w, inp);
    expect(w.player.onGround).toBe(true);
    step(w, inp);
    expect(heard[S.feltLand]).toBe(1);
  });

  it('walking patters one footstep every stepEveryS; standing is silent', () => {
    const { w, inp } = at(R1, 300);
    const heard = recordSfx();
    for (let i = 0; i < HZ; i++) step(w, inp);
    expect(heard[S.feltStep]).toBe(0);
    for (let i = 0; i < HZ; i++) step(w, inp, [A.Right], 1);
    const every = Math.round(CONFIG.audio.stepEveryS * HZ);
    expect(heard[S.feltStep]).toBeGreaterThanOrEqual(Math.floor(HZ / every) - 1);
    expect(heard[S.feltStep]).toBeLessThanOrEqual(Math.floor(HZ / every));
  });

  it('catching a wall in the air plays the cling catch once', () => {
    const { w, inp } = at(R5, 40, R5.floorY - 200);
    const heard = recordSfx();
    w.player.place(CONFIG.player.bodyHalfW + 0.5, R5.floorY - 200);
    for (let i = 0; i < 20; i++) step(w, inp, [A.Left], -1);
    expect(w.player.clinging).toBe(true);
    expect(heard[S.clingCatch]).toBe(1);
  });

  it('a sunbeam taking Dust sizzles once per Dust lost', () => {
    const { w, inp } = at(R10, 400);
    const heard = recordSfx();
    w.player.dust = 20;
    const d0 = w.player.dust;
    for (let i = 0; i < HZ * 3; i++) step(w, inp);
    const lost = d0 - w.player.dust;
    expect(lost).toBeGreaterThan(0);
    expect(heard[S.heatSizzle]).toBe(lost);
  });

  it("a slash into a roach's shield clicks (shellTick), not the dust puff", () => {
    const { w, inp } = at({ ...ROACH_TEST, roaches: Float32Array.of(1000), hazards: Float32Array.of() }, 975);
    const r = w.roaches.pool.active[0]!;
    r.dir = -1;
    r.state = RState.Walk;
    const heard = recordSfx();
    w.player.facing = 1;
    step(w, inp, [A.Slash]);
    for (let i = 0; i < 6; i++) step(w, inp);
    expect(heard[S.shellTick]).toBeGreaterThan(0);
    expect(w.roaches.glanced).toBeGreaterThan(0);
  });

  it("a flea's orb blips on each bounce", () => {
    const fr = { ...FLEA_TEST, fleas: Float32Array.of(900, FLEA_TEST.floorY) };
    const { w, inp } = at(fr, 600);
    const heard = recordSfx();
    for (let i = 0; i < HZ * 8 && heard[S.orbBounce] === 0; i++) step(w, inp);
    expect(w.fleas.shots).toBeGreaterThan(0);
    expect(heard[S.orbBounce]).toBeGreaterThan(0);
  });

  it('the Prism clinks when hit and shatters with falling glass', () => {
    const { w, inp } = at(R6, R6_ARENA_X - 100);
    for (let i = 0; i < 400 && !w.prism.fightOn; i++) step(w, inp, [], 1);
    expect(w.prism.fightOn).toBe(true);
    const heard = recordSfx();
    w.player.place(w.prism.x - 30, R6.floorY);
    w.player.facing = 1;
    step(w, inp, [A.Slash]);
    for (let i = 0; i < 6; i++) step(w, inp);
    expect(heard[S.glassClink]).toBeGreaterThan(0);
    w.prism.hp = 1;
    w.prism.hitBox(Float32Array.of(w.prism.x - 5, R6.floorY - 30, 10, 30), 9001, 1);
    step(w, inp);
    expect(heard[S.glassShatter]).toBe(1);
    expect(heard[S.bossDown]).toBe(1);
  });
});
