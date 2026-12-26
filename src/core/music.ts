// Music (decision 146, batch 23b): the owner's score as loops cut by
// scripts/music/prep_music.py, shipped as files beside index.html (decision 147). Fetched and
// decoded when a room asks for them (at most CONFIG.music.cacheMax at once), crossfaded on two
// fixed slots, ducked under the narrator. With no music files every call is a no-op.

import { CONFIG } from '../config';
import type { Audio } from './audio';
import type { AsyncClipSource } from './audioPack';

export interface LoopPoints {
  readonly start: number;
  readonly end: number;
}

// One of the two crossfade slots: a fixed gain node and the source playing through it.
class Slot {
  src: AudioBufferSourceNode | null = null;
  key = '';
  // Audio-clock time the source started, and the buffer position it started from.
  startedAt = 0;
  from = 0;
  constructor(readonly gain: GainNode) {}
}

export class Music {
  // Test counters (read by the test hooks).
  decoded = 0;
  decodeErrors = 0;
  starts = 0;
  stings = 0;
  evictions = 0;
  duckWrites = 0;
  playing = '';
  // The Music setting. Off: nothing plays, loads or decodes, but the wanted cue and the duck
  // are still followed, so switching on again picks up where the game is.
  private on = true;
  private roomKeys: readonly string[] = [];
  private wanted = '';
  private ducked = false;
  private bus: GainNode | null = null;
  private stingGain: GainNode | null = null;
  private slots: Slot[] = [];
  private main = 0;
  private readonly buffers = new Map<string, AudioBuffer>();
  // Keys in the order they were last asked for, oldest first (the eviction order).
  private readonly recent: string[] = [];
  private readonly decoding = new Set<string>();
  // Loop position in seconds to resume from, per cue that resumes (CONFIG.music.resume).
  private readonly resumeAt = new Map<string, number>();

  constructor(
    private readonly audio: Audio,
    private readonly clips: AsyncClipSource,
    private readonly loops: Readonly<Record<string, LoopPoints>>,
  ) {}

  get available(): boolean {
    return CONFIG.music.on && this.clips.size > 0;
  }

  get decodedCount(): number {
    return this.buffers.size;
  }

  isDecoded(key: string): boolean {
    return this.buffers.has(key);
  }

  // The Music setting, at once (a player's tap: cold).
  setOn(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (!on) {
      for (const s of this.slots) this.release(s, CONFIG.music.clearS);
      this.playing = '';
      return;
    }
    this.preload(CONFIG.music.bootCues);
    this.preload(this.roomKeys);
    this.switchTo(this.wanted);
  }

  // After the audio unlock. Builds the bus and the two slots once.
  prepare(): void {
    const ctx = this.audio.ctx;
    if (ctx === null || this.bus !== null || this.audio.master === null || !this.available) return;
    this.bus = ctx.createGain();
    this.bus.gain.value = CONFIG.music.gain;
    this.bus.connect(this.audio.master);
    for (let i = 0; i < 2; i++) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.bus);
      this.slots.push(new Slot(g));
    }
    this.stingGain = ctx.createGain();
    this.stingGain.gain.value = CONFIG.music.stingGain;
    this.stingGain.connect(this.bus);
    this.preload(CONFIG.music.bootCues);
  }

  // Starts decoding these cues (a room's cues, on entry). Evicts the oldest decoded cues
  // that are not playing or wanted when over the cap.
  preload(keys: readonly string[]): void {
    if (!this.on) {
      this.roomKeys = keys;
      return;
    }
    const ctx = this.audio.ctx;
    if (ctx === null || this.bus === null) return;
    for (const k of keys) {
      this.touch(k);
      if (this.buffers.has(k) || this.decoding.has(k) || !this.clips.has(k)) continue;
      this.decoding.add(k);
      this.clips
        .load(k)
        .then((bytes) => ctx.decodeAudioData(bytes))
        .then(
          (buf) => this.onDecoded(k, buf),
          () => this.onFailed(k),
        );
    }
  }

  // @hot
  // Every logic step: the cue the game wants now ('' for silence). Acts only on change.
  setCue(key: string): void {
    if (key === this.wanted) return;
    this.wanted = key;
    this.switchTo(key);
  }

  // Every logic step: true while the narrator speaks. Writes the bus only on change.
  setDuck(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    const ctx = this.audio.ctx;
    if (ctx === null || this.bus === null) return;
    const M = CONFIG.music;
    this.bus.gain.setTargetAtTime(on ? M.gain * M.duckGain : M.gain, ctx.currentTime, on ? M.duckAttackS : M.duckReleaseS);
    this.duckWrites++;
  }
  // @hot-end

  // The wonder sting (one-shot) if it is decoded; skipped otherwise (no waiting).
  sting(): void {
    const ctx = this.audio.ctx;
    const buf = this.buffers.get(CONFIG.music.stingCue);
    if (!this.on || ctx === null || this.stingGain === null || buf === undefined) return;
    try {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.connect(this.stingGain);
      s.start(ctx.currentTime);
      this.stings++;
    } catch {
      // The sting is flavour only.
    }
  }

  // Stops everything at once (a new run in the same page).
  stopAll(): void {
    for (const s of this.slots) this.release(s, 0);
    this.wanted = '';
    this.playing = '';
  }

  private onDecoded(k: string, buf: AudioBuffer): void {
    this.decoding.delete(k);
    this.buffers.set(k, buf);
    this.decoded++;
    this.evict();
    if (k === this.wanted && this.playing !== k) this.switchTo(k);
  }

  private onFailed(k: string): void {
    this.decoding.delete(k);
    this.decodeErrors++;
    // The room's cue cannot load: fade out rather than carry the last room's music in.
    if (k === this.wanted && this.playing !== '') {
      const M = CONFIG.music;
      this.release(this.slots[this.main]!, M.fadeOutS);
      this.playing = '';
    }
  }

  private touch(k: string): void {
    const i = this.recent.indexOf(k);
    if (i >= 0) this.recent.splice(i, 1);
    this.recent.push(k);
  }

  private evict(): void {
    for (let i = 0; i < this.recent.length && this.buffers.size > CONFIG.music.cacheMax; ) {
      const k = this.recent[i]!;
      if (k === this.wanted || k === this.playing || k === CONFIG.music.stingCue || !this.buffers.has(k)) {
        i++;
        continue;
      }
      this.buffers.delete(k);
      this.recent.splice(i, 1);
      this.evictions++;
    }
  }

  private switchTo(key: string): void {
    const ctx = this.audio.ctx;
    if (!this.on || ctx === null || this.bus === null || key === this.playing) return;
    const M = CONFIG.music;
    const now = ctx.currentTime;
    const old = this.slots[this.main]!;
    const fade = key === '' ? M.fadeOutS : M.crossfadeS;
    if (key === '') {
      this.release(old, fade);
      this.playing = '';
      return;
    }
    const buf = this.buffers.get(key);
    // Not decoded yet: the old cue keeps playing until it is (onDecoded switches).
    if (buf === undefined) {
      this.preload([key]);
      return;
    }
    this.release(old, fade);
    this.main = 1 - this.main;
    const slot = this.slots[this.main]!;
    // Whatever still fades on this slot ends first, in a short ramp (no click).
    this.release(slot, M.clearS);
    const at = now + M.clearS;
    const lp = this.loops[key];
    const s = ctx.createBufferSource();
    s.buffer = buf;
    if (lp !== undefined && lp.end > lp.start) {
      s.loop = true;
      s.loopStart = lp.start;
      s.loopEnd = lp.end;
    }
    const from = this.resumeAt.get(key) ?? (lp !== undefined ? lp.start : 0);
    s.connect(slot.gain);
    try {
      s.start(at, from);
    } catch {
      return;
    }
    slot.src = s;
    slot.key = key;
    slot.startedAt = at;
    slot.from = from;
    const g = slot.gain.gain;
    g.setValueAtTime(0, at);
    g.linearRampToValueAtTime(1, at + fade);
    this.playing = key;
    this.starts++;
  }

  // Fades a slot out over `fade` seconds and stops its source; keeps its loop position for
  // cues that resume.
  private release(slot: Slot, fade: number): void {
    const ctx = this.audio.ctx;
    const s = slot.src;
    if (ctx === null || s === null) return;
    const now = ctx.currentTime;
    if (CONFIG.music.resume.includes(slot.key)) this.resumeAt.set(slot.key, this.position(slot, now));
    const g = slot.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + Math.max(fade, 0.001));
    try {
      s.stop(now + fade + 0.02);
    } catch {
      // Already stopped.
    }
    slot.src = null;
    slot.key = '';
  }

  // Buffer position of a slot's source at audio time `now`, wrapped into its loop.
  private position(slot: Slot, now: number): number {
    const lp = this.loops[slot.key];
    const p = slot.from + Math.max(0, now - slot.startedAt);
    if (lp === undefined || lp.end <= lp.start || p < lp.end) return p;
    return lp.start + ((p - lp.start) % (lp.end - lp.start));
  }
}

// The cue for the game's state (decision 146; the mapping is CONFIG.music, studio proposals).
export interface MusicState {
  coldOpen: boolean;
  ending: boolean;
  muFight: boolean;
  bossFight: boolean;
  wardenFight: boolean;
  prismFight: boolean;
  room: number;
  danger: boolean;
}

// @hot
export function cueFor(s: MusicState): string {
  const M = CONFIG.music;
  if (s.ending) return M.endingCue;
  if (s.coldOpen) return M.coldOpenCue;
  if (s.muFight) return M.muCue;
  if (s.wardenFight) return M.wardenCue;
  if (s.prismFight) return M.prismCue;
  if (s.bossFight) return M.bossCue;
  if (s.danger) {
    const d = M.dangerCues[s.room];
    if (d !== undefined && d !== '') return d;
  }
  return M.roomCues[s.room] ?? '';
}
// @hot-end

// Cues a room may need: its own, its danger cue and its fight's (decoded on entry).
export function cuesForRoom(room: number): readonly string[] {
  return CONFIG.music.preloadByRoom[room] ?? [];
}
