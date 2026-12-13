import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import type { Audio } from '../../src/core/audio';
import type { AsyncClipSource } from '../../src/core/audioPack';
import { cueFor, cuesForRoom, Music, type MusicState } from '../../src/core/music';
import { RoomId } from '../../src/game/rooms';

// A fake Web Audio graph that records what the music module schedules.
class Param {
  value = 0;
  readonly log: string[] = [];
  setValueAtTime(v: number, t: number): void { this.value = v; this.log.push(`set ${v}@${t}`); }
  linearRampToValueAtTime(v: number, t: number): void { this.value = v; this.log.push(`ramp ${v}@${t}`); }
  setTargetAtTime(v: number, t: number, tc: number): void { this.value = v; this.log.push(`target ${v}@${t}/${tc}`); }
  cancelScheduledValues(t: number): void { this.log.push(`cancel@${t}`); }
}
class Node { connect(): void {} disconnect(): void {} }
class Gain extends Node { readonly gain = new Param(); }
class Src extends Node {
  buffer: { key: string; duration: number } | null = null;
  loop = false; loopStart = 0; loopEnd = 0;
  startAt = -1; from = -1; stopAt = -1;
  start(at: number, from = 0): void { this.startAt = at; this.from = from; }
  stop(t: number): void { this.stopAt = t; }
}
class Ctx {
  currentTime = 0;
  readonly sources: Src[] = [];
  readonly gains: Gain[] = [];
  readonly pending: { key: string; ok: boolean; res: (b: unknown) => void; rej: () => void }[] = [];
  createGain(): Gain { const g = new Gain(); this.gains.push(g); return g; }
  createBufferSource(): Src { const s = new Src(); this.sources.push(s); return s; }
  decodeAudioData(bytes: ArrayBuffer): Promise<unknown> {
    const key = new TextDecoder().decode(bytes);
    return new Promise((res, rej) => this.pending.push({ key, ok: !key.startsWith('bad'), res, rej: () => rej(new Error('bad')) }));
  }
  // Resolves every decode started so far (after the fetches land).
  async flush(): Promise<void> {
    await new Promise((r) => setTimeout(r, 0));
    // Keys starting with "slow" stay decoding.
    const keep = this.pending.filter((p) => p.key.startsWith('slow'));
    for (const p of this.pending) {
      if (p.key.startsWith('slow')) continue;
      if (p.ok) p.res({ key: p.key, duration: 60 }); else p.rej();
    }
    this.pending.length = 0;
    this.pending.push(...keep);
    await new Promise((r) => setTimeout(r, 0));
  }
}
// Files starting with "gone" cannot be fetched (as a blocked file on the server).
class Pack implements AsyncClipSource {
  constructor(private readonly ks: string[]) {}
  get size(): number { return this.ks.length; }
  has(k: string): boolean { return this.ks.includes(k); }
  load(k: string): Promise<ArrayBuffer> {
    return k.startsWith('gone') ? Promise.reject(new Error('404')) : Promise.resolve(new TextEncoder().encode(k).buffer as ArrayBuffer);
  }
}
const LOOPS = { home: { start: 0.5, end: 58.5 }, thicket: { start: 0.5, end: 50.5 }, tangle: { start: 0.5, end: 40.5 }, sting: { start: 0, end: 0 } };
const ALL = ['theme', 'home', 'thicket', 'tangle', 'den', 'boss', 'mu', 'ending', 'underbed', 'sting', 'shelf', 'desk', 'cables', 'sill', 'toybox', 'bin', 'prism'];

function rig(keys: string[] = ALL): { ctx: Ctx; music: Music } {
  const ctx = new Ctx();
  const audio = { ctx, master: new Gain() } as unknown as Audio;
  const music = new Music(audio, new Pack(keys), LOOPS);
  return { ctx, music };
}
const playingSrc = (ctx: Ctx, key: string): Src | undefined => ctx.sources.filter((s) => s.buffer?.key === key && s.stopAt < 0).at(-1);

describe('music (decision 146, batch 23b)', () => {
  it('with no music pack in the page, nothing is built and every call is a no-op', () => {
    const { ctx, music } = rig([]);
    expect(music.available).toBe(false);
    music.prepare();
    music.setCue('home');
    music.setDuck(true);
    music.sting();
    expect(ctx.gains.length + ctx.sources.length).toBe(0);
  });

  it('a cue asked for before it is decoded starts when it is, looping at its loop points', async () => {
    const { ctx, music } = rig();
    music.prepare();
    music.setCue('thicket');
    expect(music.starts).toBe(0);
    await ctx.flush();
    expect(music.playing).toBe('thicket');
    const s = playingSrc(ctx, 'thicket')!;
    expect([s.loop, s.loopStart, s.loopEnd, s.from]).toEqual([true, 0.5, 50.5, 0.5]);
  });

  it('switching crossfades: the old cue ramps to 0 and stops after the fade, the new one ramps to 1', async () => {
    const { ctx, music } = rig();
    music.prepare();
    music.preload(['thicket', 'tangle']);
    await ctx.flush();
    music.setCue('thicket');
    ctx.currentTime = 10;
    music.setCue('tangle');
    const old = ctx.sources.find((s) => s.buffer?.key === 'thicket')!;
    expect(old.stopAt).toBeCloseTo(10 + CONFIG.music.crossfadeS + 0.02, 6);
    const neu = playingSrc(ctx, 'tangle')!;
    expect(neu.startAt).toBeCloseTo(10 + CONFIG.music.clearS, 6);
    expect(music.playing).toBe('tangle');
    expect(music.starts).toBe(2);
  });

  it('room cues resume where they left off, wrapped into the loop; asking again for the same cue does nothing', async () => {
    const { ctx, music } = rig();
    music.prepare();
    music.preload(['thicket', 'tangle']);
    await ctx.flush();
    music.setCue('thicket');
    ctx.currentTime = 70;
    music.setCue('tangle');
    music.setCue('tangle');
    expect(music.starts).toBe(2);
    ctx.currentTime = 80;
    music.setCue('thicket');
    const s = playingSrc(ctx, 'thicket')!;
    // Started at 0.03 from 0.5; at 70 it was at 70.47, wrapped into 0.5..50.5 = 20.47.
    expect(s.from).toBeCloseTo(0.5 + ((70 - CONFIG.music.clearS) % 50), 4);
  });

  it('ducks under the narrator: one write per change, to gain x duckGain and back', () => {
    const { ctx, music } = rig();
    music.prepare();
    const bus = ctx.gains[0]!;
    for (let i = 0; i < 5; i++) music.setDuck(true);
    expect(music.duckWrites).toBe(1);
    expect(bus.gain.value).toBeCloseTo(CONFIG.music.gain * CONFIG.music.duckGain, 6);
    music.setDuck(false);
    expect(bus.gain.value).toBeCloseTo(CONFIG.music.gain, 6);
    expect(music.duckWrites).toBe(2);
  });

  it('keeps at most cacheMax decoded cues, never dropping the playing one or the sting', async () => {
    const { ctx, music } = rig([...ALL, 'slowcue']);
    music.prepare();
    await ctx.flush();
    music.setCue('home');
    // Wanted is still decoding, so home keeps playing and must stay decoded.
    music.setCue('slowcue');
    for (const r of [RoomId.R1, RoomId.R3, RoomId.R7, RoomId.R4]) {
      music.preload(cuesForRoom(r));
      await ctx.flush();
      expect(music.decodedCount).toBeLessThanOrEqual(CONFIG.music.cacheMax);
    }
    expect(music.evictions).toBeGreaterThan(0);
    expect(music.isDecoded('home')).toBe(true);
    const before = music.stings;
    music.sting();
    expect(music.stings).toBe(before + 1);
    expect(music.playing).toBe('home');
  });

  it('silence fades the cue out; a failed decode or a file that cannot be fetched is counted and stays silent', async () => {
    const { ctx, music } = rig(['home', 'bad', 'gone']);
    music.prepare();
    await ctx.flush();
    music.setCue('home');
    ctx.currentTime = 5;
    music.setCue('');
    expect(music.playing).toBe('');
    expect(ctx.sources[0]!.stopAt).toBeCloseTo(5 + CONFIG.music.fadeOutS + 0.02, 6);
    music.setCue('bad');
    await ctx.flush();
    expect(music.decodeErrors).toBe(1);
    expect(music.playing).toBe('');
    music.setCue('home');
    await ctx.flush();
    expect(music.playing).toBe('home');
    music.setCue('gone');
    await ctx.flush();
    expect(music.decodeErrors).toBe(2);
    // The last room's cue fades out instead of playing on.
    expect(music.playing).toBe('');
  });

  it('the director: ending, cold open, Mu, Warden, hairball fights, danger, then the room', () => {
    const s: MusicState = { coldOpen: false, ending: false, muFight: false, bossFight: false, wardenFight: false, prismFight: false, room: RoomId.R1, danger: false };
    const M = CONFIG.music;
    expect(cueFor(s)).toBe('thicket');
    expect(cueFor({ ...s, danger: true })).toBe('tangle');
    expect(cueFor({ ...s, room: RoomId.Hub, danger: true })).toBe('home');
    expect(cueFor({ ...s, room: RoomId.R7 })).toBe('');
    expect(cueFor({ ...s, danger: true, bossFight: true })).toBe(M.bossCue);
    expect(cueFor({ ...s, room: RoomId.R4, wardenFight: true })).toBe(M.wardenCue);
    // Batch 92: the Prism fight and the T2/T3 rooms have their own cues.
    expect(cueFor({ ...s, room: RoomId.R6, prismFight: true, danger: true })).toBe('prism');
    expect([RoomId.R5, RoomId.R6, RoomId.R9, RoomId.R10, RoomId.R11, RoomId.R12].map((room) => cueFor({ ...s, room }))).toEqual(['shelf', 'desk', 'cables', 'sill', 'toybox', 'bin']);
    expect(cueFor({ ...s, room: RoomId.R7, muFight: true })).toBe(M.muCue);
    expect(cueFor({ ...s, coldOpen: true, room: RoomId.Hub })).toBe(M.coldOpenCue);
    expect(cueFor({ ...s, room: RoomId.R7, muFight: true, ending: true })).toBe(M.endingCue);
  });

  it('every cue the game can ask for is one the prep script makes, in every room list', () => {
    const made = new Set(ALL);
    const M = CONFIG.music;
    const asked = [...M.roomCues, ...M.dangerCues, ...M.bootCues, ...M.resume, ...M.preloadByRoom.flat(), M.coldOpenCue, M.endingCue, M.muCue, M.wardenCue, M.bossCue, M.prismCue, M.stingCue];
    for (const k of asked) if (k !== '') expect(made.has(k), k).toBe(true);
    expect(M.roomCues.length).toBe(Object.keys(RoomId).length);
    expect(M.dangerCues.length).toBe(Object.keys(RoomId).length);
    expect(M.preloadByRoom.length).toBe(Object.keys(RoomId).length);
    for (let r = 0; r < M.roomCues.length; r++) {
      for (const k of [M.roomCues[r]!, M.dangerCues[r]!]) if (k !== '') expect(M.preloadByRoom[r]!.includes(k), `room ${r} preloads ${k}`).toBe(true);
    }
  });
});

describe('music files beside the page (decision 147)', () => {
  it('fetches DIR/KEY.mp3, retries once, then rejects and counts the failure', async () => {
    const { FetchAudioPack } = await import('../../src/core/audioPack');
    const real = globalThis.fetch;
    const urls: string[] = [];
    let failFirst = 1;
    globalThis.fetch = (async (u: string) => {
      urls.push(u);
      if (u.includes('gone') || failFirst-- > 0) return { ok: false } as Response;
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) } as Response;
    }) as typeof fetch;
    try {
      const p = new FetchAudioPack('music', ['home', 'gone']);
      expect((await p.load('home')).byteLength).toBe(4);
      expect(urls).toEqual(['music/home.mp3', 'music/home.mp3']);
      await expect(p.load('gone')).rejects.toThrow();
      expect([p.fetches, p.failures]).toEqual([4, 1]);
    } finally {
      globalThis.fetch = real;
    }
  });
});
