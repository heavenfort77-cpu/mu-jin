import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { R7, RoomId } from '../../src/game/rooms';
import { muFight3 } from './bots';
import { endingToHub, newWalk, R, t0ToUpperFloor, t1Rooms, ventToMu, walkTo, ROUTE_TEST_LIMIT_MS } from './route';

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
    t1Rooms(lap);
    // Batch 55: the door needs all four cords; a T1 kit reaches Mu by the warm-air skip.
    ventToMu();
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
  }, ROUTE_TEST_LIMIT_MS);
});
