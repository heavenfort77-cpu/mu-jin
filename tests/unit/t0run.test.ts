import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { RepeatGate, S, setCueSink, SFX_NAMES, silentSfx } from '../../src/core/sfx';
import { endingToHub, muT0, newWalk, R, t0ToUpperFloor, ventToMu, ROUTE_TEST_LIMIT_MS } from './route';
import { HUB, RoomId } from '../../src/game/rooms';

// Batch 18: the whole T0 route, walked (no teleports): hub → R1 (Elite, Lens, cable B) →
// burrow → R3 (cable A, Matriarch, Thimble Shield, wall-jump) → climb to the hub's upper
// floor → Mu's door → R7 (Mu) → the ending → back in the hub. The bot cannot be hurt
// (fights' fairness is tested on its own); this proves the route connects and every gate
// opens in order. The walking helpers and the legs live in ./route (batch 32).
const HZ = CONFIG.loop.stepHz;

describe('T0 end to end (batch 18)', () => {
  it('a walked route through every T0 room reaches the ending and back to the hub', () => {
    // Batch 25: every enemy, boss and trap the route meets is heard (through the same repeat
    // gate the player uses, on game time).
    const heard = new Uint32Array(SFX_NAMES.length);
    const gate = new RepeatGate();
    setCueSink({ play: (id) => { if (gate.allow(id, R.t / HZ)) heard[id]!++; } });
    const w = newWalk();
    t0ToUpperFloor();
    // Batch 55: Mu's door also needs the four power cords (the full game); a T0 kit reaches
    // Mu only by the warm-air skip (the rush).
    ventToMu();
    expect(w.room.id).toBe(RoomId.R7);
    muT0();
    endingToHub();
    setCueSink(silentSfx);
    for (const k of ['hitThud', 'popKill', 'tellSmall', 'tellBig', 'hairRoll', 'spitThwip', 'burstFan', 'muDashTell', 'muDash', 'muBrush', 'muClank', 'tapeSnap', 'ventGust'] as const) expect(heard[S[k]], k).toBeGreaterThan(0);
    // The Elite, the Matriarch and Mu each go down with the sigh.
    expect(heard[S.bossDown]).toBe(3);
    // The small tell never repeats faster than its gap allows.
    expect(heard[S.tellSmall]! / (R.t / HZ)).toBeLessThanOrEqual(1 / CONFIG.audio.sfxGapS.tellSmall!);
    console.log('T0 walked route (bot cannot be hurt): s', (R.t / HZ).toFixed(1), 'deaths', w.deathsTotal, 'doors', w.doorsUsed);
  }, ROUTE_TEST_LIMIT_MS);
});
