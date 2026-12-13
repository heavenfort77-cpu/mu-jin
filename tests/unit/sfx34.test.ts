import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { S } from '../../src/core/sfx';
import { Gain } from '../../src/game/gains';
import { BState, Kind } from '../../src/game/hairballs';
import { HUB, R1, RoomId } from '../../src/game/rooms';
import { WState } from '../../src/game/warden';
import { World } from '../../src/game/world';
import { Build, inR4, step, walkIn, wearBuild } from './bots';
import { crackOf, newWalk, pellet, rollTo, untilRoom } from './route';
import { recordSfx } from './sfxRec';

// Batch 34: the sounds that had none, each heard at its moment.
const HZ = CONFIG.loop.stepHz;

describe('batch 34 sounds', () => {
  it('a rolling hairball whirrs again and again while it rolls', () => {
    const heard = recordSfx();
    const w = new World();
    w.enter(R1, 600, R1.floorY);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    const b = w.hairballs.spawn(Kind.Hairball, 200, R1.floorY)!;
    b.state = BState.Roll;
    b.t = 0;
    b.dir = 1;
    const inp = new Input();
    let rolled = 0;
    for (let i = 0; i < HZ && b.state === BState.Roll; i++) {
      w.player.iframes = 1e9;
      w.step(inp);
      rolled++;
    }
    // The ball's step count reaches each multiple of the whirr gap once per roll step.
    expect(heard[S.hairWhirr]).toBe(Math.floor(rolled / Math.round(CONFIG.audio.rollWhirrS * HZ)));
    expect(heard[S.hairWhirr]).toBeGreaterThan(0);
  });

  it('a mote picked up ticks', () => {
    const heard = recordSfx();
    const w = new World();
    w.enter(R1, 600, R1.floorY);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    (w as unknown as { dropMotes(x: number, y: number, n: number): void }).dropMotes(w.player.x, w.player.y - 20, 3);
    const inp = new Input();
    for (let i = 0; i < HZ * 2; i++) w.step(inp);
    expect(w.motesTaken).toBeGreaterThan(0);
    expect(heard[S.moteTick]).toBeGreaterThan(0);
    expect(heard[S.feltStep]).toBe(0);
  });

  it('a pellet squeezing into a crack squeaks once', () => {
    const heard = recordSfx();
    const w = newWalk();
    w.gains.fill(0);
    // Batch 55: the crack into R7 also needs the four power cords.
    for (const g of [Gain.Cling, Gain.Compress, Gain.WardenDone, Gain.CableA, Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
    w.applyGains();
    w.arena.cableCut = true;
    const k = crackOf(HUB, RoomId.R7);
    const cx = HUB.doors[k]! + HUB.doors[k + 2]! / 2;
    w.enter(HUB, cx - 120);
    w.mites.pool.releaseAll();
    pellet();
    rollTo(cx + 40);
    untilRoom(RoomId.R7);
    expect(w.room.id).toBe(RoomId.R7);
    expect(heard[S.crackSqueeze]).toBe(1);
  });

  it('a larva winding up chitters with its small tell; the Warden does not', () => {
    const heard = recordSfx();
    const { w, inp } = inR4();
    walkIn(w, inp);
    let larva = 0;
    let warden = 0;
    const was = [0, 0, 0, 0];
    for (let i = 0; i < HZ * 30; i++) {
      w.player.iframes = 1e9;
      step(w, inp);
      for (let m = 0; m < 4; m++) {
        const s = w.warden.members[m]!.state;
        if (s === WState.Windup && was[m] !== WState.Windup) {
          if (m === 0) warden++;
          else larva++;
        }
        was[m] = s;
      }
    }
    expect(larva).toBeGreaterThan(0);
    expect(heard[S.larvaWind]).toBe(larva);
  });

  it('the step-through rushes and each Pin Flurry stab jabs', () => {
    const heard = recordSfx();
    const w = new World();
    w.gains.fill(0);
    w.gains[Gain.WardenDone] = 1;
    wearBuild(w, Build.Rogue);
    w.enter(R1, 600, R1.floorY);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    const inp = new Input();
    for (let i = 0; i < HZ * 2; i++) step(w, inp, [A.Ability]);
    for (let i = 0; i < HZ; i++) step(w, inp);
    expect(w.player.stepThroughs).toBe(1);
    expect(w.player.flurries).toBe(1);
    expect(heard[S.stepRush]).toBe(1);
    expect(heard[S.flurryStab]).toBe(CONFIG.rogue.flurryStabs);
  });
});
