import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Gain } from '../../src/game/gains';
import { R7 } from '../../src/game/rooms';
import { ITEM_COUNT } from '../../src/game/gear';
import { AVERAGE, muFight3 } from './bots';
import * as route from './route';
import { endingToHub, newWalk, R, t0ToUpperFloor, t1Rooms, ROUTE_TEST_LIMIT_MS } from './route';
import { hubToR5, ledgeDash, r10Loop, r5ShaftToR6, r6Home, r6Prism, r9Loop } from './routeT2';

// Batch 46: the whole T2 walked (no teleports), the T2 length check. The T1 route to the hub's
// upper floor; then R1's canopy → R5 → R6 (the Prism, Draft Dash, the Goggles) → R9 (the Mage
// pieces) → back through R6 to R5's top shelf → the window ledge by dash → R10 (Spoon, Foil,
// Glow-star) → back down R5, up its shaft → R6 → the shortcut home → the crack into R7 → the
// four-phase Mu → the ending. Order is a studio assumption about a first clear. The walker
// cannot be hurt; the fights use the sweep's bots (average). Bot time, not a player's time.
const HZ = CONFIG.loop.stepHz;
const T2_GAINS = [Gain.PrismDone, Gain.Dash, Gain.Goggles, Gain.Robe, Gain.Battery, Gain.Balloon, Gain.Rubber, Gain.Spoon, Gain.Foil, Gain.Glowstar];

describe('T2 end to end (batch 46)', () => {
  it('a walked route through every T2 room reaches the ending with the T2 pieces and a four-phase Mu', () => {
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
    hubToR5();
    lap('hub to R5');
    r5ShaftToR6();
    lap('R5 shaft to R6');
    r6Prism(AVERAGE);
    lap('Prism and Goggles');
    r9Loop();
    lap('R9 loop');
    // R6's back door to R5's top shelf, the dash to the window ledge, R10 and back.
    const { walkTo, door } = route;
    walkTo(65, HZ * 120);
    door();
    ledgeDash();
    r10Loop();
    lap('R5 ledge and R10');
    r5ShaftToR6();
    r6Home();
    lap('back to R6 and home');
    // Batch 55: the crack keeps Mu's lock, which now needs all four cords; a T2 kit (R12's
    // cord needs T3) reaches Mu by the warm-air skip.
    route.ventToMu();
    route.walkTo(R7.muGateX + 120);
    expect(w.mu.phases).toBe(4);
    lap('skip to Mu');
    w.player.iframes = 1e9;
    R.t += muFight3(w, R.inp, 900, { react: AVERAGE.react, heal: true });
    expect(w.mu.overheated).toBe(true);
    expect(w.mu.spots).toBeGreaterThan(0);
    lap('Mu fight');
    endingToHub();
    lap('ending');
    for (const g of T2_GAINS) expect(w.gains[g], `gain ${g}`).toBe(1);
    expect(ITEM_COUNT).toBe(16);
    console.log(`T2 walked route (walker cannot be hurt): s ${(R.t / HZ).toFixed(1)} | ${split.join(' | ')}`);
  }, ROUTE_TEST_LIMIT_MS);
});
