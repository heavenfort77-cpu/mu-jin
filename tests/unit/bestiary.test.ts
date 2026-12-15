import { describe, expect, it } from 'vitest';
import { BESTIARY_ORDER, cardText, metCount, metFromBits, metFromFlags } from '../../src/game/bestiary';
import { Species } from '../../src/game/doc';

describe('bestiary (batch 142)', () => {
  it('lists every species once', () => {
    expect([...BESTIARY_ORDER].sort((a, b) => a - b)).toEqual(Object.values(Species).sort((a, b) => a - b));
  });
  it('every species has its card title, Latin name and two lines', () => {
    for (const k of BESTIARY_ORDER) for (const t of cardText(k)) expect(t.length, 'species ' + k).toBeGreaterThan(0);
  });
  it('reads met species from the field guide bits, not the chapter bits', () => {
    // doc: species 0 and 4, plus chapter bits (8 and up); doc2: kinds 7 and 10.
    const m = metFromBits((1 << 0) | (1 << 4) | (1 << 8) | (1 << 12), (1 << 0) | (1 << 3));
    expect(m).toBe((1 << Species.Mite) | (1 << Species.Mu) | (1 << Species.Fish) | (1 << Species.Prism));
    expect(metCount(m)).toBe(4);
    expect(metFromFlags({})).toBe(0);
    expect(metFromFlags({ doc: 0x7f, doc2: 0xf })).toBe(0x7ff);
    expect(metCount(0x7ff)).toBe(11);
  });
});
