import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { MuMove } from '../../src/game/muFight';
import { NL } from '../../src/game/narration';
import { Build, EXPERT, inMuFight, muFight3, STRAT0 } from './bots';

// Batch 130 (owner 2026-12-14 16:30): a dustball that stands on Mu's deck CONFIG.mu.deckBuckS
// without a break gets a Spot Clean that throws him off, in any phase (the deck is never a
// permanent safe spot), and the narrator hints at it the first time. Needle-only hears why
// his fight is slow at phase 2.
const U = CONFIG.mu as { deckBuckS: number };
const BUCK = U.deckBuckS;
afterEach(() => {
  U.deckBuckS = BUCK;
});

// A climbing fight; every Spot Clean's phase, and the deck time when it was chosen.
function climbFight(build: number) {
  const { w, inp } = inMuFight(true, build, true);
  w.narrateOk = true;
  const mu = w.mu as unknown as { go(s: number): void; phase: number; deckT: number; spotPhase: number };
  const spots: { phase: number; deckT: number }[] = [];
  const go = mu.go.bind(mu);
  mu.go = (s: number) => {
    if (s === MuMove.SpotTell) spots.push({ phase: mu.phase, deckT: mu.deckT });
    go(s);
  };
  muFight3(w, inp, 900, { react: EXPERT.react, heal: true }, { ...STRAT0, climb: 1 });
  return { w, spots, spotPhase: mu.spotPhase };
}

describe('the deck buck (batch 130)', () => {
  it('a dustball on the deck for deckBuckS gets a Spot Clean, before phase 4 too', () => {
    expect(BUCK).toBeGreaterThan(0);
    const { w, spots, spotPhase } = climbFight(Build.Needle);
    const early = spots.filter((s) => s.phase < spotPhase);
    expect(w.mu.deckBucks).toBeGreaterThan(0);
    expect(early.length).toBeGreaterThan(0);
    for (const s of early) expect(s.deckT).toBeGreaterThanOrEqual(BUCK * CONFIG.loop.stepHz);
    expect(w.narration.said[NL.MuHintBuck]).toBe(1);
  });
  it('off (deckBuckS 0): no Spot Clean before its phase, no hint', () => {
    U.deckBuckS = 0;
    const { w, spots, spotPhase } = climbFight(Build.Needle);
    expect(spots.filter((s) => s.phase < spotPhase)).toEqual([]);
    expect(w.mu.deckBucks).toBe(0);
    expect(w.narration.said[NL.MuHintBuck]).toBe(0);
  });
  it('the narrator says why Needle-only is slow, and only to Needle-only', () => {
    const said = (b: number) => {
      const { w, inp } = inMuFight(true, b, true);
      w.narrateOk = true;
      muFight3(w, inp, 900, { react: EXPERT.react, heal: true }, STRAT0);
      return [w.mu.phase >= 2, w.narration.said[NL.MuHintNeedle]];
    };
    expect(said(Build.Needle)).toEqual([true, 1]);
    expect(said(Build.Knight)).toEqual([true, 0]);
    expect(said(Build.Rogue)).toEqual([true, 0]);
  });
});
