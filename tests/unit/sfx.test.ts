import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { bandShare, presetSeconds, render, type Preset } from '../../src/core/synth';
import { CHIME_FOR, humFor, SFX_NAMES } from '../../src/core/sfx';
import { SCRIPT } from '../../src/script/narrator';
import { Input } from '../../src/core/input';
import { MState } from '../../src/game/mites';
import { R1 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { cueGain, RepeatGate, S, setListener, Sfx } from '../../src/core/sfx';
import type { Audio } from '../../src/core/audio';
import { recordSfx } from './sfxRec';

const SR = 16000;
const CRITICAL = ['feltSlash', 'feltHurt', 'muDash', 'muBump', 'chimeStart', 'chimeDetect', 'chimeLearn', 'chimeCollect', 'chimeDock', 'hitThud', 'tellSmall', 'tellBig', 'spitThwip', 'burstFan', 'muDashTell', 'muBrush', 'muClank', 'slamImpact', 'tapeSnap', 'ventGust', 'larvaWind', 'hairWhirr', 'orbBounce', 'shellTick', 'glassClink', 'heatSizzle'] as const;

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

describe('batch 25: enemy sounds are placed and gated', () => {
  it('a mite near him tells with the small rustle; the same mite a room away is silent', () => {
    for (const far of [false, true]) {
      const heard = recordSfx();
      const w = new World();
      w.enter(R1, 600, R1.floorY);
      w.hairballs.pool.releaseAll();
      w.mites.pool.releaseAll();
      w.mites.spawnAt(560, R1.floorY, 1);
      const m = w.mites.pool.active[0]!;
      const inp = new Input();
      let told = false;
      for (let i = 0; i < 60 * 30 && !told; i++) {
        w.player.iframes = 1e9;
        w.player.x = far ? m.x + CONFIG.audio.cueRangePx + 50 : m.x + 60;
        w.step(inp);
        told = m.state === MState.Tell;
      }
      expect(told).toBe(true);
      expect(heard[S.tellSmall], far ? 'far' : 'near').toBe(far ? 0 : 1);
    }
  });
  it('placement: full within cueFullPx, fading to silence at cueRangePx', () => {
    setListener(1000);
    expect(cueGain(1000 + CONFIG.audio.cueFullPx)).toBe(1);
    expect(cueGain(1000 - (CONFIG.audio.cueFullPx + CONFIG.audio.cueRangePx) / 2)).toBeCloseTo(0.5, 6);
    expect(cueGain(1000 + CONFIG.audio.cueRangePx)).toBe(0);
  });
  it('repeat gate: the small tell starts at most once per its gap; others use the default', () => {
    const g = new RepeatGate();
    let n = 0;
    for (let t = 0; t < 2; t += 0.01) if (g.allow(S.tellSmall, t)) n++;
    expect(n).toBe(Math.ceil(2 / CONFIG.audio.sfxGapS.tellSmall!));
    expect(g.allow(S.feltStep, 0)).toBe(true);
    expect(g.allow(S.feltStep, CONFIG.audio.sfxMinGapS / 2)).toBe(false);
    expect(g.allow(S.feltStep, CONFIG.audio.sfxMinGapS)).toBe(true);
  });
});

// Batch 32: the bank builds in time slices and always finishes. CI run 86: on a 13-28 fps
// runner the one-preset-per-frame build outlasted the 3 s warm cap and never resumed.
describe('sound bank build (batch 32)', () => {
  function fakeAudio(): Audio {
    const node = () => ({ gain: { value: 0, setValueAtTime() {} }, connect() {} });
    const ctx = {
      sampleRate: 8000,
      currentTime: 0,
      state: 'running',
      createBuffer: () => ({ copyToChannel() {} }),
      createGain: node,
      createBufferSource: () => ({ buffer: null, loop: false, connect() {}, start() {} }),
    };
    return { ctx, sfxBus: node() } as unknown as Audio;
  }
  // Batch 112: a zero budget builds one slice (CONFIG.audio.sfxSliceSamples of work) per call, so
  // no call renders a whole preset; the bank is ready after all the slices.
  it('a zero budget builds one slice per call; the bank is ready after them all', () => {
    const sfx = new Sfx(fakeAudio());
    let calls = 0;
    while (!sfx.buildFor(0) && calls < 100000) calls++;
    expect(sfx.ready).toBe(true);
    const slice = CONFIG.audio.sfxSliceSamples;
    let most = 1;
    for (const name of SFX_NAMES) {
      const p = CONFIG.sfx[name] as Preset;
      const n = Math.ceil(presetSeconds(p) * 8000);
      let work = 2 * n;
      for (const l of p.layers) work += Math.round(l.dur * 8000);
      most += Math.ceil(work / slice) + p.layers.length + 3;
    }
    expect(calls).toBeGreaterThan(SFX_NAMES.length);
    expect(calls).toBeLessThanOrEqual(most);
  });
  it('a large budget builds the whole bank in one call', () => {
    const sfx = new Sfx(fakeAudio());
    expect(sfx.buildFor(1e9)).toBe(true);
    expect(sfx.ready).toBe(true);
  });
});
