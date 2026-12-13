import { describe, expect, it } from 'vitest';
import { CONFIG, type StringKey } from '../../src/config';
import { Speaker, SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';

class FakeVoice implements VoiceBackend {
  available = true;
  spoken: string[] = [];
  cancels = 0;
  end: (() => void) | null = null;
  speak(_s: SpeakerId, _k: StringKey, text: string, onEnd: () => void) { this.spoken.push(text); this.end = onEnd; return 0; }
  cancel() { this.cancels++; this.end = null; }
}
class Caps {
  shown: [number, string][] = [];
  visible = new Set<number>();
  show(s: SpeakerId, t: string) { this.shown.push([s, t]); this.visible.add(s); }
  hide(s: SpeakerId) { this.visible.delete(s); }
}
const mk = () => { const v = new FakeVoice(); const c = new Caps(); return { v, c, q: new SpeechQueue(v, c) }; };

describe('speech queue', () => {
  it('Mu goes first when both wait', () => {
    const { q } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.say(Speaker.Mu, 'test.mu', 0);
    q.update(0.1);
    expect(q.current).toBe(Speaker.Mu);
  });
  it('a Mu line waits for the narrator line to end, never cuts it (decision 148)', () => {
    const { q, v } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    expect(q.current).toBe(Speaker.Narrator);
    q.say(Speaker.Mu, 'test.mu', 1);
    q.update(1);
    expect(v.cancels).toBe(0);
    expect(q.current).toBe(Speaker.Narrator);
    v.end?.();
    q.update(3);
    expect(q.current).toBe(Speaker.Mu);
  });
  it('narrator lines start at most one per narratorMinGapS (decision 144); stale lines are dropped', () => {
    const { q, v } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    v.end?.();
    q.update(0.5);
    // Said just after the first line started: it must wait out the gap, and by then it is
    // older than narratorStaleS (the gap is not shorter than the stale window), so it drops.
    q.say(Speaker.Narrator, 'test.narrator', 0);
    expect(CONFIG.speech.narratorMinGapS).toBeGreaterThanOrEqual(CONFIG.speech.narratorStaleS);
    for (let t = 1; t < CONFIG.speech.narratorMinGapS; t += 1) q.update(t);
    expect(q.current).toBe(-1);
    q.update(CONFIG.speech.narratorMinGapS + 0.1);
    expect(q.current).toBe(-1);
    expect(q.narrator.dropped).toBeGreaterThanOrEqual(1);
  });
  it('a waiting narrator line inside the stale window still plays after the gap', () => {
    const { q, v } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    v.end?.();
    const t = CONFIG.speech.narratorMinGapS - 2;
    q.say(Speaker.Narrator, 'test.narrator', t);
    q.update(t);
    q.update(CONFIG.speech.narratorMinGapS + 0.1);
    expect(q.current).toBe(Speaker.Narrator);
  });
  it('attack tells never cut a line; outside a boss fight they do not hold one back either', () => {
    const { q, v } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    q.tellActive = true;
    q.fightPeak = true;
    q.update(0.5);
    expect(v.cancels).toBe(0);
    expect(q.current).toBe(Speaker.Narrator);
    v.end?.();
    q.update(1);
    q.fightPeak = false;
    q.say(Speaker.Narrator, 'test.narrator', CONFIG.speech.narratorMinGapS + 1);
    q.update(CONFIG.speech.narratorMinGapS + 1);
    expect(q.current).toBe(Speaker.Narrator);
  });
  it('at a boss fight peak no new narrator line starts; it plays after (decision 146)', () => {
    const { q } = mk();
    q.fightPeak = true;
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0.5);
    expect(q.current).toBe(-1);
    q.fightPeak = false;
    q.update(1);
    expect(q.current).toBe(Speaker.Narrator);
  });
  it('captions carry the line with voice off or speech missing', () => {
    const { q, v, c } = mk();
    q.voiceOn = false;
    q.say(Speaker.Mu, 'test.mu', 0);
    q.update(0);
    expect(v.spoken.length).toBe(0);
    expect(c.visible.has(Speaker.Mu)).toBe(true);
    q.update(30);
    expect(c.visible.has(Speaker.Mu)).toBe(false);
  });
});

describe('speech queue with clip durations', () => {
  class ClipFake implements VoiceBackend {
    available = true;
    speak(_s: SpeakerId, _k: StringKey, _t: string, _e: () => void) { return 3; }
    cancel() {}
  }
  it('holds the caption for the clip length plus the tail, then frees the queue', () => {
    const caps: string[] = [];
    const q = new SpeechQueue(new ClipFake(), { show: (_s, t) => caps.push(t), hide: () => undefined });
    q.say(Speaker.Narrator, 'n.open.home', 0);
    q.update(0);
    expect(q.current).toBe(Speaker.Narrator);
    q.update(3 + CONFIG.speech.clipTailS - 0.01);
    expect(q.current).toBe(Speaker.Narrator);
    q.update(3 + CONFIG.speech.clipTailS + 0.01);
    expect(q.current).toBe(-1);
  });
});

describe('narrator clip index', () => {
  it('has a clip only for narrator script keys', async () => {
    const { readFileSync } = await import('node:fs');
    const keys = JSON.parse(readFileSync('clips/narrator/index.json', 'utf8')) as string[];
    const { SCRIPT } = await import('../../src/script/narrator');
    const nar = new Set(SCRIPT.filter((l) => l.speaker === 'narrator').map((l) => l.key));
    for (const k of keys) expect(nar.has(k as StringKey)).toBe(true);
    // The cold open's lines have clips (take K, decision 126). Later lines are proposals
    // until the owner locks them; they play in the browser voice until rendered (batch 17).
    const open = SCRIPT.filter((l) => l.speaker === 'narrator' && l.trigger.startsWith('coldopen.'));
    for (const l of open) expect(keys).toContain(l.key);
  });
});

describe('line start hook (decision 35)', () => {
  it('fires for every line with voice on or off, so the chime always plays', () => {
    const starts: string[] = [];
    for (const on of [true, false]) {
      const q = new SpeechQueue(new FakeVoice(), { show: () => undefined, hide: () => undefined });
      q.voiceOn = on;
      q.onLineStart = (_s, k) => starts.push(k);
      q.say(Speaker.Mu, 'mu.detected', 0);
      q.update(0);
    }
    expect(starts).toEqual(['mu.detected', 'mu.detected']);
  });
});

// Batch 60 (decision 153): narrator clips are files beside the page, fetched, not inlined.
describe('narrator clips as files (batch 60)', () => {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  function rig(fail: Set<string>) {
    const loads: string[] = [];
    const played: unknown[] = [];
    const ctx = {
      state: 'running',
      currentTime: 0,
      decodeAudioData: (b: ArrayBuffer) => Promise.resolve({ duration: b.byteLength }),
      createBufferSource: () => ({ buffer: null as unknown, onended: null, connect() {}, disconnect() {}, start() { played.push(this.buffer); }, stop() {} }),
    };
    const keys = ['n.open.a', 'n.open.b', 'n.f.x', 'n.f.y'];
    const clips = {
      size: keys.length,
      has: (k: string) => keys.includes(k),
      load: (k: string) => {
        loads.push(k);
        return fail.has(k) ? Promise.reject(new Error('blocked')) : Promise.resolve(new ArrayBuffer(10 + keys.indexOf(k)));
      },
    };
    return { ctx, keys, clips, loads, played, audio: { ctx, voiceBus: {} } };
  }

  it('boot clips decode under the card, the rest are fetched once each in the background', async () => {
    const { ClipVoice } = await import('../../src/core/clipVoice');
    const r = rig(new Set());
    const cv = new ClipVoice(r.audio as never, new FakeVoice(), r.clips as never, r.keys);
    cv.prepare();
    expect(cv.pending).toBe(2);
    await sleep(5 * CONFIG.speech.clipTrickleGapMs + 50);
    expect(cv.pending).toBe(0);
    expect(cv.decoded).toBe(2);
    expect([...r.loads].sort()).toEqual([...r.keys].sort());
    // A line fetched in the background plays its own bytes without a second fetch.
    const fb = new FakeVoice();
    const cv2 = new ClipVoice(r.audio as never, fb, r.clips as never, r.keys);
    cv2.prepare();
    await sleep(5 * CONFIG.speech.clipTrickleGapMs + 50);
    const before = r.loads.length;
    cv2.speak(Speaker.Narrator, 'n.f.y' as StringKey, 'y', () => undefined);
    await sleep(10);
    expect(r.loads.length).toBe(before);
    expect(cv2.clipsPlayed).toBe(1);
    expect(r.played.at(-1)).toEqual({ duration: 13 });
    expect(fb.spoken).toEqual([]);
  });

  it('a blocked clip file goes to the fallback voice and is never fetched again', async () => {
    const { ClipVoice } = await import('../../src/core/clipVoice');
    const r = rig(new Set(['n.f.x']));
    const fb = new FakeVoice();
    const cv = new ClipVoice(r.audio as never, fb, r.clips as never, r.keys);
    cv.speak(Speaker.Narrator, 'n.f.x' as StringKey, 'x text', () => undefined);
    await sleep(10);
    expect(fb.spoken).toEqual(['x text']);
    expect(cv.fetchFailed).toBe(1);
    expect(cv.clipsPlayed).toBe(0);
    // Run 109: a failed clip is not fetched again, by the line or the background.
    const n = r.loads.length;
    cv.speak(Speaker.Narrator, 'n.f.x' as StringKey, 'x text', () => undefined);
    cv.prepare();
    await sleep(5 * CONFIG.speech.clipTrickleGapMs + 50);
    expect(r.loads.filter((k) => k === 'n.f.x').length).toBe(1);
    expect(r.loads.length).toBeGreaterThan(n);
    expect(fb.spoken).toEqual(['x text', 'x text']);
  });

  it('a line cut while its clip is still loading never plays late', async () => {
    const { ClipVoice } = await import('../../src/core/clipVoice');
    const r = rig(new Set());
    const fb = new FakeVoice();
    const cv = new ClipVoice(r.audio as never, fb, r.clips as never, r.keys);
    cv.speak(Speaker.Narrator, 'n.f.x' as StringKey, 'x', () => undefined);
    cv.cancel();
    await sleep(10);
    expect(cv.clipsPlayed).toBe(0);
    expect(fb.spoken).toEqual([]);
  });
});

// Batch 32: a clip still playing when its line ends on game time must not end the next line.
describe('a late clip end never ends the next line (batch 32)', () => {
  it('line A (clip) ends on time, line B on the fallback voice, then A ends: B stays', async () => {
    const { ClipVoice } = await import('../../src/core/clipVoice');
    const sources: { onended: (() => void) | null }[] = [];
    const ctx = {
      state: 'running',
      currentTime: 0,
      createBufferSource: () => {
        const s = { buffer: null, onended: null as (() => void) | null, connect() {}, disconnect() {}, start() {}, stop() {} };
        sources.push(s);
        return s;
      },
    };
    const audio = { ctx, voiceBus: {} };
    const fb = new FakeVoice();
    const keyA = 'test.narrator' as StringKey;
    const clips = { size: 1, has: (k: string) => k === keyA, load: () => Promise.reject(new Error('none')) };
    const cv = new ClipVoice(audio as never, fb, clips as never, [keyA]);
    (cv as unknown as { buffers: Map<string, unknown> }).buffers.set(keyA, { duration: 1 });
    const caps = new Caps();
    const q = new SpeechQueue(cv, caps);
    q.say(Speaker.Narrator, keyA, 0);
    q.update(0);
    expect(q.currentKey).toBe(keyA);
    // Game time runs past the clip's end + tail while the audio clock lags: A ends on time.
    q.update(5);
    expect(q.currentKey).toBe(null);
    const keyB = 'mu.overheat' as StringKey;
    q.say(Speaker.Narrator, keyB, 30);
    q.update(30);
    expect(q.currentKey).toBe(keyB);
    // A's clip now ends late: B must not end with it.
    sources[0]!.onended?.();
    q.update(30.1);
    expect(q.currentKey).toBe(keyB);
  });
});

// Batch 33: the browser voice gives each line its own utterance; a late end of the last one
// never ends the next line.
describe('browser voice: a late end never ends the next line (batch 33)', () => {
  it('line A, then line B, then A ends late: only B ending ends B', async () => {
    const spoken: { onend: ((e: Event) => void) | null; target?: unknown }[] = [];
    class Utt {
      text: string;
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      onend: ((e: Event) => void) | null = null;
      onerror: ((e: Event) => void) | null = null;
      constructor(t = '') { this.text = t; }
    }
    const g = globalThis as unknown as Record<string, unknown>;
    const old = { w: g.window, u: g.SpeechSynthesisUtterance };
    g.SpeechSynthesisUtterance = Utt;
    g.window = { speechSynthesis: { speak: (u: Utt) => spoken.push(u), cancel() {}, pause() {}, resume() {}, getVoices: () => [], addEventListener() {} } };
    try {
      const { BrowserVoice } = await import('../../src/core/browserVoice');
      const bv = new BrowserVoice();
      let endsA = 0;
      let endsB = 0;
      bv.speak(Speaker.Narrator, 'test.narrator' as StringKey, 'A', () => endsA++);
      bv.speak(Speaker.Narrator, 'test.narrator' as StringKey, 'B', () => endsB++);
      const a = spoken[0] as unknown as Utt;
      const b = spoken[1] as unknown as Utt;
      // Fired by the engine with event.target set to the utterance that ended.
      a.onend?.({ target: a } as unknown as Event);
      expect([endsA, endsB]).toEqual([0, 0]);
      b.onend?.({ target: b } as unknown as Event);
      expect(endsB).toBe(1);
    } finally {
      g.window = old.w;
      g.SpeechSynthesisUtterance = old.u;
    }
  });
});

// Batch 112: speechSynthesis.cancel() blocks on the speech service; it is called only when a
// line of ours is still live (a new line after the last one ended does not call it).
describe('browser voice cancels only a live line (batch 112)', () => {
  it('no cancel when idle, one cancel to replace a live line', async () => {
    class Utt {
      text: string;
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      onend: ((e: Event) => void) | null = null;
      onerror: ((e: Event) => void) | null = null;
      constructor(t = '') { this.text = t; }
    }
    const spoken: Utt[] = [];
    let cancels = 0;
    const g = globalThis as unknown as Record<string, unknown>;
    const old = { w: g.window, u: g.SpeechSynthesisUtterance };
    g.SpeechSynthesisUtterance = Utt;
    g.window = { speechSynthesis: { speak: (u: Utt) => spoken.push(u), cancel: () => cancels++, pause() {}, resume() {}, getVoices: () => [], addEventListener() {} } };
    try {
      const { BrowserVoice } = await import('../../src/core/browserVoice');
      const bv = new BrowserVoice();
      bv.speak(Speaker.Mu, 'test.narrator' as StringKey, 'A', () => undefined);
      expect(cancels).toBe(0);
      const a = spoken[0]!;
      a.onend?.({ target: a } as unknown as Event);
      bv.speak(Speaker.Mu, 'test.narrator' as StringKey, 'B', () => undefined);
      expect(cancels).toBe(0);
      bv.speak(Speaker.Mu, 'test.narrator' as StringKey, 'C', () => undefined);
      expect(cancels).toBe(1);
    } finally {
      g.window = old.w;
      g.SpeechSynthesisUtterance = old.u;
    }
  });
});

// Run 110: a voice that ends a line at once (a speech engine that errors) must not flash the
// caption: it stays at least captionMinS.
describe('caption minimum when the voice ends at once (run 110)', () => {
  it('stays up captionMinS, then clears', () => {
    class Instant implements VoiceBackend {
      available = true;
      speak(_s: SpeakerId, _k: StringKey, _t: string, onEnd: () => void) { onEnd(); return 0; }
      cancel() {}
    }
    const c = new Caps();
    const q = new SpeechQueue(new Instant(), c);
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    q.update(CONFIG.speech.captionMinS - 0.1);
    expect(c.visible.has(Speaker.Narrator)).toBe(true);
    q.update(CONFIG.speech.captionMinS + 0.01);
    expect(c.visible.has(Speaker.Narrator)).toBe(false);
  });
});
