import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Gain } from '../../src/game/gains';
import { Weapon } from '../../src/game/player';
import { HUB, HUB_UPPER_Y, R4, R7, RoomId } from '../../src/game/rooms';
import { AVERAGE, Monitor, muFight3, wardenFight } from './bots';
import { crackOf, door, endingToHub, newWalk, pellet, R, r8Loop, rollTo, t0ToUpperFloor, untilRoom, walkTo } from './route';

// Batch 32: the whole T1 walked (no teleports), the T1 length check. The T0 route to the
// hub's upper floor, then R4 (the crawl, the Warden, Compress, the Pin), the crack into R8
// and its four Rogue pieces, back to R4 and up to the hub, Mu's door, the three-phase Mu
// (the Compress phase), the ending, back in the hub. Order: R4 before Mu, so Mu has its
// three phases (studio assumption about a first clear). The walker cannot be hurt; the
// fights use the sweep's bots. Caches are left, as on the T0 route. Bot time, not a
// player's time.
const HZ = CONFIG.loop.stepHz;

describe('T1 end to end (batch 32)', () => {
  it('a walked route through every T1 room reaches the ending with the Rogue set and a three-phase Mu', () => {
    const w = newWalk();
    const split: string[] = [];
    let mark = 0;
    const lap = (name: string) => {
      split.push(`${name} ${((R.t - mark) / HZ).toFixed(1)}`);
      mark = R.t;
    };
    t0ToUpperFloor();
    lap('T0 to upper floor');
    // The hub's upper-floor door to R4.
    const d = HUB.doors;
    let k = -1;
    for (let i = 0; i < d.length; i += 8) if (d[i + 4] === RoomId.R4) k = i;
    walkTo(d[k]! + 22);
    door();
    expect(w.room.id).toBe(RoomId.R4);
    // Along the crawl to the arena; the Warden fight, the walker unhurt.
    walkTo(R4.wardenX + CONFIG.warden.startInPx + 60, HZ * 120);
    expect(w.warden.fightOn).toBe(true);
    lap('hub to Warden');
    w.player.iframes = 1e9;
    const mon = new Monitor();
    const wf = wardenFight(w, R.inp, AVERAGE, mon);
    R.t += Math.round(wf.s * HZ);
    expect(wf.won).toBe(true);
    expect(mon.fails).toEqual([]);
    expect([w.gains[Gain.WardenDone], w.gains[Gain.Compress]]).toEqual([1, 1]);
    lap('Warden fight');
    // The Pin lies where the Warden crumbled: walked into, owned and in hand.
    walkTo(w.pinX);
    expect(w.gains[Gain.Pin]).toBe(1);
    expect(w.player.weapon).toBe(Weapon.Pin);
    // Back along the crawl to the crack, a pellet into R8.
    const c = crackOf(R4, RoomId.R8);
    walkTo(R4.doors[c]! - 100, HZ * 120);
    pellet();
    rollTo(R4.doors[c]! + 60);
    untilRoom(RoomId.R8);
    expect(w.room.id).toBe(RoomId.R8);
    lap('Pin and R4 to R8');
    r8Loop();
    expect(w.gear.pocketsUsed()).toBe(CONFIG.rogue.pocketsT1);
    lap('R8 loop');
    // R4's door back to the hub's upper floor, Mu's door.
    expect(w.player.compressed).toBe(false);
    walkTo(R4.doors[0]! + 30, HZ * 120);
    door();
    expect([w.room.id, w.player.y]).toEqual([RoomId.Hub, HUB_UPPER_Y]);
    walkTo(HUB.w - 145);
    door();
    expect(w.room.id).toBe(RoomId.R7);
    walkTo(R7.muGateX + 120);
    expect(w.mu.on).toBe(true);
    expect(w.mu.phases).toBe(3);
    lap('R8 to Mu');
    w.player.iframes = 1e9;
    R.t += muFight3(w, R.inp);
    expect(w.mu.overheated).toBe(true);
    lap('Mu fight');
    endingToHub();
    lap('ending');
    console.log(`T1 walked route (walker cannot be hurt): s ${(R.t / HZ).toFixed(1)} | ${split.join(' | ')}`);
  });
});
