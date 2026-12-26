import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Audio } from '../../src/core/audio';
import type { AsyncClipSource } from '../../src/core/audioPack';
import { Input } from '../../src/core/input';
import { Music } from '../../src/core/music';
import { encodeCode, freshSave, normalise, reduceFlashOn, SaveStore } from '../../src/core/save';
import { Speaker, SpeechQueue } from '../../src/core/speech';
import { EndState } from '../../src/game/ending';
import { R1, R7, R9 } from '../../src/game/rooms';
import { TrapState } from '../../src/game/traps';
import { World } from '../../src/game/world';

// Playtest 2026-12-26, fault "settings": mute and reduceFlash were in the save with no switch,
// and reduceFlash only stopped the screen shake.

// Canvas stand-in: records each draw's alpha and the points of its lines.
function recorder() {
  const log: string[] = [];
  const t: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(t, {
    get(o, k) {
      if (k === 'fill' || k === 'stroke' || k === 'fillRect') return () => void log.push(`${String(k)} ${String(o.globalAlpha)} ${String(o.fillStyle)}`);
      if (k === 'lineTo') return (x: number, y: number) => void log.push(`line ${x},${y}`);
      return k in o ? o[k as string] : () => undefined;
    },
    set(o, k, v) {
      o[k as string] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, log };
}
const frame = (draw: (c: CanvasRenderingContext2D) => void): string => {
  const { ctx, log } = recorder();
  draw(ctx);
  return log.join('|');
};

describe('less flashing and shaking', () => {
  it('the ending\'s thuds shake the view normally and not with the setting on', () => {
    const peak = (calm: boolean): number => {
      const w = new World();
      w.enterAtNest(R7.id);
      w.reduceMotion = calm;
      w.ending.begin(R7, w.mu.x);
      w.ending.state = EndState.Steps;
      const inp = new Input();
      let m = 0;
      for (let i = 0; i < CONFIG.ending.thudShakeSteps * 3; i++) {
        w.step(inp);
        m = Math.max(m, Math.abs(w.shakeX));
      }
      return m;
    };
    expect(peak(false)).toBeGreaterThan(1);
    expect(peak(true)).toBe(0);
  });

  it('the hurt dustball blinks normally and is drawn steadily with the setting on', () => {
    const looks = (calm: boolean): number => {
      const w = new World();
      w.enter(R1, 300);
      w.mites.pool.releaseAll();
      w.reduceMotion = calm;
      const seen = new Set<string>();
      for (let i = 1; i <= 16; i++) {
        w.player.iframes = i;
        seen.add(frame((c) => w.draw(c, 1, 1, false)));
      }
      return seen.size;
    };
    expect(looks(false)).toBeGreaterThan(1);
    expect(looks(true)).toBe(1);
  });

  it('the spark trap holds one frame with the setting on, and still shows its tell and its sparks', () => {
    const w = new World();
    w.enter(R9, 300);
    const looks = (calm: boolean, s: number): Set<string> => {
      const seen = new Set<string>();
      for (let i = 0; i < 8; i++) {
        w.traps.state.fill(s);
        w.traps.t.fill(i);
        seen.add(frame((c) => w.traps.draw(c, R9, null, calm)));
      }
      return seen;
    };
    expect(looks(false, TrapState.Active).size).toBeGreaterThan(1);
    const active = looks(true, TrapState.Active);
    expect(active.size).toBe(1);
    const rest = [...looks(true, TrapState.Rest)][0];
    const tell = looks(true, TrapState.Tell);
    expect([...active][0]).not.toBe(rest);
    for (const f of tell) expect(f).not.toBe(rest);
  });

  it('switched on during a shake, the shake ends at once', () => {
    const w = new World();
    w.shakeAmp = 6;
    w.shakeX = 4;
    w.setReduceMotion(true);
    expect([w.shakeAmp, w.shakeX, w.shakeY, w.reduceMotion]).toEqual([0, 0, 0, true]);
  });
});

describe('settings in the save', () => {
  it('an old save without the new fields loads; its unchosen reduceFlash follows the browser', () => {
    const old = { v: 1, bench: null, flags: { cableA: 1 }, settings: { voice: false, mute: false, reduceFlash: false } };
    const s = normalise(old)!.settings;
    expect(s).toEqual({ voice: false, mute: false, reduceFlash: false, music: true, flashChosen: false });
    expect(reduceFlashOn(s, true)).toBe(true);
    expect(reduceFlashOn(s, false)).toBe(false);
    s.flashChosen = true;
    expect(reduceFlashOn(s, true)).toBe(false);
    expect(normalise({ v: 1, flags: {} })!.settings.music).toBe(true);
  });

  it('a save code without a flash choice keeps the choice made on this device', () => {
    const a = new SaveStore(null);
    a.data.settings.reduceFlash = true;
    a.data.settings.flashChosen = true;
    const d = freshSave();
    d.flags['cableA'] = 1;
    d.settings.music = false;
    expect(a.loadCode(encodeCode(d))).toBe(true);
    expect(a.data.flags['cableA']).toBe(1);
    expect(a.data.settings).toEqual({ voice: true, mute: false, reduceFlash: true, music: false, flashChosen: true });
  });
});

// A small fake Web Audio graph.
class Param {
  value = 1;
  setValueAtTime(v: number): void { this.value = v; }
  linearRampToValueAtTime(v: number): void { this.value = v; }
  setTargetAtTime(v: number): void { this.value = v; }
  cancelScheduledValues(): void {}
}
class Gain { readonly gain = new Param(); connect(): void {} }
class Src { buffer: unknown = null; stopped = false; connect(): void {} start(): void {} stop(): void { this.stopped = true; } }
class Ctx {
  currentTime = 0;
  destination = {};
  readonly gains: Gain[] = [];
  readonly srcs: Src[] = [];
  decodes = 0;
  createGain(): Gain { const g = new Gain(); this.gains.push(g); return g; }
  createBufferSource(): Src { const s = new Src(); this.srcs.push(s); return s; }
  decodeAudioData(): Promise<unknown> { this.decodes++; return Promise.resolve({ duration: 60 }); }
  resume(): Promise<void> { return Promise.resolve(); }
}
const settle = async (): Promise<void> => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('sound and music switches', () => {
  it('Sound off before the tap holds when the mixer is made, and comes back to full', () => {
    const g = globalThis as unknown as { window?: unknown };
    const had = g.window;
    g.window = { AudioContext: Ctx };
    try {
      const a = new Audio();
      a.setMuted(true);
      a.unlock();
      expect(a.master!.gain.value).toBe(0);
      a.setMuted(false);
      expect(a.master!.gain.value).toBe(CONFIG.audio.masterGain);
    } finally {
      g.window = had;
    }
  });

  it('Music off stops and loads nothing; on again plays the cue wanted now, with the duck right', async () => {
    const ctx = new Ctx();
    const pack = { size: 3, has: () => true, load: () => Promise.resolve(new ArrayBuffer(1)) } as unknown as AsyncClipSource;
    const m = new Music({ ctx, master: new Gain() } as unknown as Audio, pack, {});
    m.prepare();
    m.setCue('home');
    await settle();
    expect(m.playing).toBe('home');
    const bus = ctx.gains[0]!.gain;
    m.setOn(false);
    expect([m.playing, ctx.srcs[0]!.stopped]).toEqual(['', true]);
    const d = ctx.decodes;
    m.preload(['thicket', 'den']);
    m.setCue('thicket');
    m.setDuck(true);
    m.sting();
    await settle();
    expect([m.playing, m.starts, m.stings, ctx.decodes]).toEqual(['', 1, 0, d]);
    m.setOn(true);
    await settle();
    expect(m.playing).toBe('thicket');
    expect(m.isDecoded('den')).toBe(true);
    expect(bus.value).toBeCloseTo(CONFIG.music.gain * CONFIG.music.duckGain, 6);
    m.setDuck(false);
    expect(bus.value).toBeCloseTo(CONFIG.music.gain, 6);
  });

  it('Sound off mid-line stops the voice and leaves its caption for the reading time', () => {
    let cancels = 0;
    let shown = '';
    const q = new SpeechQueue(
      { available: true, speak: () => 30, cancel: () => void cancels++ },
      { show: (_s, t) => { shown = t; }, hide: () => { shown = ''; } },
    );
    q.say(Speaker.Narrator, 'save.saved', 0);
    q.update(0);
    q.hush();
    q.update(0.1);
    expect([cancels, shown !== '']).toEqual([1, true]);
    q.update(20);
    expect(shown).toBe('');
  });
});
