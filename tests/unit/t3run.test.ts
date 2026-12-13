import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Gain } from '../../src/game/gains';
import { AVERAGE, muFight3 } from './bots';
import * as route from './route';
import { endingToHub, newWalk, R, t0ToUpperFloor, t1Rooms, ROUTE_TEST_LIMIT_MS } from './route';
import { hubCrackToMu, hubToR5, ledgeDash, r10Loop, r5ShaftToR6, r6Home, r6Prism, r9Loop } from './routeT2';
import { r11Loop, r12Loop } from './routeT3';

// Batch 52: the whole T3 walked (no teleports), the T3 length check. The T2 route, with R12
// (from R9's floor slot, before leaving R9) and R11 (from R1's toy box lid, once home from R6)
// added, then the four-phase Mu (sentinels as configured) and the ending. Order is a studio
// assumption about a first clear. The walker cannot be hurt; the fights use the sweep's bots
// (average). Bot time, not a player's time.
const HZ = CONFIG.loop.stepHz;
const T3_GAINS = [Gain.CacheR11, Gain.CacheR12, Gain.PrismDone, Gain.Dash, Gain.Goggles, Gain.Robe, Gain.Rubber, Gain.Spoon, Gain.Foil, Gain.Glowstar];

describe('T3 end to end (batch 52)', () => {
  it('a walked route through all twelve rooms reaches the ending', () => {
    const w = newWalk();
    const split: string[] = [];
    let mark = 0;
    const lap = (name: string) => {
      split.push(`${name} ${((R.t - mark) / HZ).toFixed(1)}`);
      mark = R.t;
    };
    const seen = new Set<number>();
    const look = () => seen.add(w.room.id);
    t0ToUpperFloor();
    lap('T0 to upper floor');
    t1Rooms(lap);
    hubToR5();
    look();
    r5ShaftToR6();
    look();
    r6Prism(AVERAGE);
    lap('to R6 and the Prism');
    // R9: its loop ends back in R6, so walk its pieces first, then the slot into R12.
    r9Loop();
    route.walkTo(1015, HZ * 90);
    route.door();
    look();
    r12Loop();
    route.walkTo(75, HZ * 60);
    route.door();
    lap('R9 and R12');
    route.walkTo(65, HZ * 120);
    route.door();
    ledgeDash();
    r10Loop();
    look();
    r5ShaftToR6();
    r6Home();
    lap('R10 and home');
    r11Loop();
    lap('R11');
    hubCrackToMu();
    look();
    expect(w.mu.phases).toBe(4);
    // Batch 53: the full game cuts all four of Mu's power cords on the way.
    expect(w.cordsUncut()).toBe(0);
    w.player.iframes = 1e9;
    R.t += muFight3(w, R.inp, 900, { react: AVERAGE.react, heal: true });
    expect(w.mu.overheated).toBe(true);
    lap('Mu fight');
    endingToHub();
    lap('ending');
    for (const g of T3_GAINS) expect(w.gains[g], `gain ${g}`).toBe(1);
    console.log(`T3 walked route (walker cannot be hurt): s ${(R.t / HZ).toFixed(1)} | ${split.join(' | ')}`);
  }, ROUTE_TEST_LIMIT_MS);
});
