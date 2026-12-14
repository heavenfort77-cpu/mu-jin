import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Build, climbStats, EXPERT, inMuFight, muFight3, STRAT0 } from './bots';

// Batch 123 (bot gaps): the Mu bot can climb to the deck and work the turret (STRAT0.climb),
// and the Mage can farm Static on a wall for his chain arc (STRAT0.farm). These check that the
// bot does each thing in a real four-phase fight; balance numbers live in the sweeps.
function fight(build: number, climb: number, farm: number) {
  const { w, inp } = inMuFight(true, build, true);
  muFight3(w, inp, 900, { react: EXPERT.react, heal: true }, { ...STRAT0, climb, farm });
  return { w, s: { ...climbStats } };
}

describe('the Mu bot climbs and farms (batch 123)', () => {
  // Batch 130: these check the bot's climb and farm mechanics with the deck buck off (with it
  // on, an always-climbing bot is thrown off and loses; deckBuck.test.ts and the sweeps cover it).
  const U = CONFIG.mu as { deckBuckS: number };
  const buck = U.deckBuckS;
  beforeAll(() => {
    U.deckBuckS = 0;
  });
  afterAll(() => {
    U.deckBuckS = buck;
  });
  it('the Archer climbs to the deck and cooks the turret with the Focus beam', () => {
    const { w, s } = fight(Build.Archer, 1, 0);
    expect(w.mu.overheated).toBe(true);
    expect(s.launches).toBeGreaterThan(0);
    expect(s.decks).toBeGreaterThan(0);
    expect(w.mu.turretHits).toBeGreaterThan(0);
    expect(w.player.beams).toBeGreaterThan(0);
    expect(w.mu.cooks).toBe(w.player.beams);
  });
  it('every Way reaches the turret', () => {
    for (const b of [Build.Needle, Build.Knight, Build.Rogue, Build.Mix, Build.Mage]) {
      const { w, s } = fight(b, 1, 0);
      expect([b, s.decks > 0, w.mu.turretHits > 0]).toEqual([b, true, true]);
    }
  });
  it('the Mage farms Static on a wall and stalls Mu with chain arcs', () => {
    const { w, s } = fight(Build.Mage, 0, 1);
    expect(w.mu.overheated).toBe(true);
    expect(s.farms).toBeGreaterThan(0);
    expect(w.player.arcs).toBeGreaterThan(0);
    expect(w.mu.stalls).toBeGreaterThan(0);
  });
  it('off (STRAT0) the bot never climbs or farms', () => {
    const { s } = fight(Build.Mage, 0, 0);
    expect([s.climbs, s.farms, s.launches]).toEqual([0, 0, 0]);
  });
});
