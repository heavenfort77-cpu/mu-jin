import { describe, expect, it } from 'vitest';
import { BESTIARY_ORDER, cardText, dustLengthPx, lengthPx, metCount, metFromBits, metFromFlags, mmText, trackPx } from '../../src/game/bestiary';
import { CONFIG } from '../../src/config';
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
  it('size bar (batch 143): one scale for every entry, Mu fills it, sizes in mm by the field guide ruler', () => {
    const t = trackPx();
    expect(lengthPx(Species.Mu)).toBe(t);
    for (const k of BESTIARY_ORDER) {
      expect(lengthPx(k), 'species ' + k).toBeGreaterThan(0);
      expect(lengthPx(k) / t).toBeLessThanOrEqual(1);
    }
    expect(dustLengthPx()).toBeCloseTo(CONFIG.felt.fluffR * 2 * CONFIG.felt.dustK, 6);
    expect(mmText(CONFIG.doc.scalePx)).toBe('1.0 mm');
    expect(mmText(lengthPx(Species.Mite))).toBe((lengthPx(Species.Mite) / CONFIG.doc.scalePx).toFixed(1) + ' mm');
    // The flea is smaller than the mite, the matriarch larger than the dustball (the scale reads).
    expect(lengthPx(Species.Flea)).toBeLessThan(lengthPx(Species.Mite));
    expect(lengthPx(Species.Matriarch)).toBeGreaterThan(dustLengthPx());
  });
});
