// Speech queue (decisions 34-35, 117-120): Mu first, narrator second, captions always.
// Speech is flavour: captions (and, from the sound batch, a chime on the audio clock)
// carry every tell. The browser has one speech channel, so this queue owns it.

import { CONFIG, STRINGS, type StringKey } from '../config';

export const Speaker = { Mu: 0, Narrator: 1 } as const;
export type SpeakerId = 0 | 1;

export interface VoiceBackend {
  // True when the browser can speak at all.
  readonly available: boolean;
  // Seconds the line will take when known, 0 when unknown, -1 when not spoken.
  speak(speaker: SpeakerId, key: StringKey, text: string, onEnd: () => void): number;
  cancel(): void;
  // Pause and resume a line in progress (pause menu, hidden tab): decision 148.
  pause?(): void;
  resume?(): void;
}

export interface CaptionSink {
  show(speaker: SpeakerId, text: string): void;
  hide(speaker: SpeakerId): void;
}

interface Entry {
  key: StringKey | null;
  t: number;
}

class Ring {
  readonly items: Entry[];
  head = 0;
  size = 0;
  dropped = 0;
  constructor(n: number) {
    this.items = new Array<Entry>(n);
    for (let i = 0; i < n; i++) this.items[i] = { key: null, t: 0 };
  }
  // @hot
  push(key: StringKey, t: number): void {
    const n = this.items.length;
    if (this.size === n) {
      this.head = (this.head + 1) % n;
      this.size--;
      this.dropped++;
    }
    const e = this.items[(this.head + this.size) % n]!;
    e.key = key;
    e.t = t;
    this.size++;
  }
  // Oldest entry younger than staleS, or null. Stale entries are dropped.
  pop(now: number, staleS: number): StringKey | null {
    const n = this.items.length;
    while (this.size > 0) {
      const e = this.items[this.head]!;
      this.head = (this.head + 1) % n;
      this.size--;
      const k = e.key;
      e.key = null;
      if (k !== null && now - e.t <= staleS) return k;
      this.dropped++;
    }
    return null;
  }
  // Drops stale entries at the head without taking a fresh one.
  dropStale(now: number, staleS: number): void {
    const n = this.items.length;
    while (this.size > 0) {
      const e = this.items[this.head]!;
      if (e.key !== null && now - e.t <= staleS) return;
      e.key = null;
      this.head = (this.head + 1) % n;
      this.size--;
      this.dropped++;
    }
  }
  clear(): void {
    this.head = 0;
    this.size = 0;
  }
  // @hot-end
}

export class SpeechQueue {
  readonly mu = new Ring(CONFIG.speech.queueSize);
  readonly narrator = new Ring(CONFIG.speech.queueSize);
  voiceOn = true;
  // Set by the game while an attack tell is on screen (the music's danger reads it).
  tellActive = false;
  // Set by the game during an attack tell in a boss fight: no new narrator line starts
  // (decision 146, quiet at the peak). Nothing that is already playing is ever cut
  // (decision 148, owner, 2026-12-12: "voice line take priority over action").
  fightPeak = false;
  current: SpeakerId | -1 = -1;
  currentKey: StringKey | null = null;
  spoken = 0;
  // Called at every line start, voice on or off: Mu's mode chime rides here (decision 35).
  onLineStart: ((speaker: SpeakerId, key: StringKey) => void) | null = null;
  private endAt = 0;
  private ended = false;
  // The voice was paused by pause() and not yet resumed.
  private held = false;
  // When the current line started (run 110: a voice that ends at once must not flash the caption).
  private startAt = 0;
  private lastNarratorStart = -1e9;
  private readonly backend: VoiceBackend;
  private readonly captions: CaptionSink;
  private readonly onEnd: () => void;

  constructor(backend: VoiceBackend, captions: CaptionSink) {
    this.backend = backend;
    this.captions = captions;
    this.onEnd = () => {
      this.ended = true;
    };
  }

  say(speaker: SpeakerId, key: StringKey, now: number): void {
    if (speaker === Speaker.Mu) this.mu.push(key, now);
    else this.narrator.push(key, now);
  }

  // Batch 151: a warning that cannot wait: cuts the line being spoken (Mu's too) and starts at
  // once, past the gap and the fight's peak. Lines waiting keep their place.
  shout(key: StringKey, now: number): void {
    if (this.current !== -1) this.finish(true);
    this.start(Speaker.Narrator, key, now);
  }

  // @hot
  // True when nothing is speaking or waiting.
  idle(): boolean {
    return this.current === -1 && this.mu.size === 0 && this.narrator.size === 0;
  }

  // The next narrator line may start without the 15 s gap: for scripted sequences only
  // (the cold open's closing lines), never for asides.
  waiveNarratorGap(): void {
    this.lastNarratorStart = -1e9;
  }

  // True when a narrator line said now would start at once (gap, not at a fight's peak).
  canNarrate(now: number): boolean {
    return this.idle() && !this.fightPeak && now - this.lastNarratorStart >= CONFIG.speech.narratorMinGapS;
  }

  // Once per logic step with game time in seconds.
  update(now: number): void {
    // A line plays to its end: Mu waits for the narrator and the narrator for Mu (decision 148).
    if (this.current !== -1) {
      if ((this.ended && now - this.startAt >= CONFIG.speech.captionMinS) || now >= this.endAt) this.finish(false);
      else return;
    }
    const mk = this.mu.pop(now, CONFIG.speech.muStaleS);
    if (mk !== null) {
      this.start(Speaker.Mu, mk, now);
      return;
    }
    if (this.fightPeak) return;
    if (this.narrator.size === 0) return;
    if (now - this.lastNarratorStart < CONFIG.speech.narratorMinGapS) {
      this.narrator.dropStale(now, CONFIG.speech.narratorStaleS);
      return;
    }
    const nk = this.narrator.pop(now, CONFIG.speech.narratorStaleS);
    if (nk !== null) this.start(Speaker.Narrator, nk, now);
  }

  private start(sp: SpeakerId, key: StringKey, now: number): void {
    const text = STRINGS[key];
    this.current = sp;
    this.currentKey = key;
    this.ended = false;
    this.startAt = now;
    this.spoken++;
    if (sp === Speaker.Narrator) this.lastNarratorStart = now;
    const est = captionSeconds(text);
    this.captions.show(sp, text);
    if (this.onLineStart !== null) this.onLineStart(sp, key);
    const secs = this.voiceOn && this.backend.available ? this.backend.speak(sp, key, text, this.onEnd) : -1;
    if (secs > 0) this.endAt = now + secs + CONFIG.speech.clipTailS;
    else if (secs === 0) this.endAt = now + est * 2 + 2;
    else this.endAt = now + est;
  }

  private finish(cancel: boolean): void {
    if (cancel) this.backend.cancel();
    this.captions.hide(this.current as SpeakerId);
    this.current = -1;
    this.currentKey = null;
  }
  // @hot-end

  // Pause menu and hidden tab: the line holds and carries on (decision 148). Game time stops
  // too, so its end time still fits; recorded clips pause with the audio context.
  pause(): void {
    if (this.current === -1 || this.backend.pause === undefined) return;
    this.held = true;
    this.backend.pause();
  }

  // Undoes a pause even if its line was dropped meanwhile (Voice switched off in the menu): the
  // browser's voice stays paused through a cancel, and every later line would be silent.
  resume(): void {
    if (!this.held || this.backend.resume === undefined) return;
    this.held = false;
    this.backend.resume();
  }

  // Sound switched off mid-line: the voice stops, the caption stays for its reading time.
  hush(): void {
    if (this.current === -1 || this.currentKey === null) return;
    this.backend.cancel();
    this.endAt = Math.min(this.endAt, this.startAt + captionSeconds(STRINGS[this.currentKey]));
  }

  stopAll(): void {
    if (this.current !== -1) this.finish(true);
    this.mu.clear();
    this.narrator.clear();
  }
}

export function captionSeconds(text: string): number {
  let words = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 32) words++;
  return Math.max(CONFIG.speech.captionMinS, words * CONFIG.speech.captionSecondsPerWord);
}
