import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { bandShare, presetSeconds, render, type Preset } from '../../src/core/synth';
import { CHIME_FOR, humFor, SFX_NAMES } from '../../src/core/sfx';
import { SCRIPT } from '../../src/script/narrator';

const SR = 16000;
const CRITICAL = ['feltSlash', 'feltHurt', 'muDash', 'muBump', 'chimeStart', 'chimeDetect', 'chimeLearn', 'chimeCollect', 'chimeDock'] as const;

describe('sound presets (GDD 12)', () => {
  it('names cover every CONFIG.sfx preset', () => {
    expect([...SFX_NAMES].sort()).toEqual(Object.keys(CONFIG.sfx).sort());
  });
  for (const name of SFX_NAMES) {
    it(`${name}: finite, peak at its CONFIG peak, no click at the end`, () => {
      const p = CONFIG.sfx[name] as Preset;
      const pcm = render(p, SR);
      expect(pcm.length).toBe(Math.ceil(presetSeconds(p) * SR));
      let mx = 0;
      for (const v of pcm) { expect(Number.isFinite(v)).toBe(true); mx = Math.max(mx, Math.abs(v)); }
      expect(mx).toBeCloseTo(p.peak, 5);
      expect(mx).toBeLessThanOrEqual(0.5);
      if (!p.loop) expect(Math.abs(pcm[pcm.length - 1]!)).toBeLessThan(0.01);
    });
  }
  it('the hum loop joins without a jump', () => {
    const pcm = render(CONFIG.sfx.muHum as Preset, SR);
    const jump = Math.abs(pcm[0]! - pcm[pcm.length - 1]!);
    let step = 0;
    for (let i = 1; i < pcm.length; i++) step = Math.max(step, Math.abs(pcm[i]! - pcm[i - 1]!));
    expect(jump).toBeLessThanOrEqual(step * 1.05);
  });
  for (const name of CRITICAL) {
    it(`${name}: at least 10% of its energy in 1-4 kHz (laptop speakers)`, () => {
      const pcm = render(CONFIG.sfx[name] as Preset, SR);
      expect(bandShare(pcm, SR, 1000, 4000)).toBeGreaterThanOrEqual(0.1);
    });
  }
  it('every Mu line in the script has its own mode chime', () => {
    for (const l of SCRIPT.filter((x) => x.speaker === 'mu')) expect(CHIME_FOR[l.key], l.key).toBeDefined();
  });
  it('hum: far offstage, louder as Mu nears, never above humNear', () => {
    expect(humFor(0, false)).toBe(CONFIG.audio.humFar);
    expect(humFor(0, true)).toBeCloseTo(CONFIG.audio.humNear, 6);
    expect(humFor(300, true)).toBeGreaterThan(humFor(600, true));
    expect(humFor(5000, true)).toBe(CONFIG.audio.humFar);
  });
});
