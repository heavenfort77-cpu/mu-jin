// Recorded narrator clips (decision 118) on the audio clock, through the voice bus.
// Clips are files beside index.html (batch 60, decision 153), fetched, not inlined. The cold
// open's clips are decoded once after "Tap to begin"; every other clip is fetched in the
// background, decoded when its line comes up and dropped after it plays (batch 21: about
// 160 clips would be some 150 MB decoded at once, over the phone budget). A line with no clip, and every Mu line
// (decision 34), goes to the browser speech voice instead.

import { CONFIG, type StringKey } from '../config';
import type { Audio } from './audio';
import type { AsyncClipSource } from './audioPack';
import { Speaker, type SpeakerId, type VoiceBackend } from './speech';

export class ClipVoice implements VoiceBackend {
  readonly available: boolean;
  decoded = 0;
  // Boot clips still loading; play waits for 0 under the loading card (capped).
  pending = 0;
  clipsPlayed = 0;
  // Batch 60: clip files fetched and kept, and fetches that failed after their retry.
  fetched = 0;
  fetchFailed = 0;
  private readonly buffers = new Map<StringKey, AudioBuffer>();
  // Compressed MP3 bytes by key (decision 153: files beside the page, fetched, not inlined).
  private readonly raw = new Map<string, ArrayBuffer>();
  private readonly loading = new Map<string, Promise<ArrayBuffer>>();
  // Clips whose fetch and retry both failed: never asked for again (run 109: a blocked clip
  // was fetched 6 times, by the boot, the background and its line).
  private readonly failed = new Set<string>();
  private trickleAt = 0;
  private src: AudioBufferSourceNode | null = null;
  // Bumped on every stop, so a decode that finishes after its line was cut never plays.
  private token = 0;
  private onEnd: (() => void) | null = null;
  private readonly ended = (): void => {
    this.src = null;
    const f = this.onEnd;
    this.onEnd = null;
    if (f !== null) f();
  };
  private readonly trickleNext = (): void => {
    this.trickle();
  };

  constructor(
    private readonly audio: Audio,
    private readonly fallback: VoiceBackend,
    private readonly clips: AsyncClipSource,
    private readonly keys: readonly string[],
  ) {
    this.available = fallback.available || clips.size > 0;
  }

  // Once, after the audio unlock: the cold open's clips are fetched and decoded under the
  // loading card, then every other clip is fetched in the background, one at a time.
  // A clip that cannot be fetched or decoded leaves its line on the fallback voice.
  prepare(): void {
    const ctx = this.audio.ctx;
    if (ctx === null || this.decoded > 0 || this.pending > 0) return;
    const boot: Promise<void>[] = [];
    for (const key of this.keys) {
      if ((!key.startsWith(CONFIG.speech.clipBootPrefix) && !key.startsWith(CONFIG.speech.clipShoutPrefix)) || !this.clips.has(key)) continue;
      const k = key as StringKey;
      this.pending++;
      boot.push(
        this.fetchBytes(k)
          .then((bytes) => ctx.decodeAudioData(bytes.slice(0)))
          .then(
            (buf) => {
              this.buffers.set(k, buf);
              this.decoded++;
              this.pending--;
            },
            () => {
              this.pending--;
            },
          ),
      );
    }
    void Promise.allSettled(boot).then(this.trickleNext);
  }

  // Fetched once per key (with the pack's one retry); a key that failed stays on the fallback.
  private fetchBytes(key: string): Promise<ArrayBuffer> {
    const have = this.raw.get(key);
    if (have !== undefined) return Promise.resolve(have);
    if (this.failed.has(key)) return Promise.reject(new Error('clip unavailable: ' + key));
    const running = this.loading.get(key);
    if (running !== undefined) return running;
    const p = this.clips.load(key).then(
      (b) => {
        this.raw.set(key, b);
        this.loading.delete(key);
        this.fetched++;
        return b;
      },
      (e: unknown) => {
        this.loading.delete(key);
        this.failed.add(key);
        this.fetchFailed++;
        throw e;
      },
    );
    this.loading.set(key, p);
    return p;
  }

  // Background fetch of the next clip not yet held, then a short gap.
  private trickle(): void {
    while (this.trickleAt < this.keys.length) {
      const key = this.keys[this.trickleAt++]!;
      if (this.raw.has(key) || this.failed.has(key) || !this.clips.has(key)) continue;
      void this.fetchBytes(key)
        .catch(() => undefined)
        .then(() => setTimeout(this.trickleNext, CONFIG.speech.clipTrickleGapMs));
      return;
    }
  }

  // Seconds the line will take when known, 0 when unknown, -1 when not spoken.
  speak(speaker: SpeakerId, key: StringKey, text: string, onEnd: () => void): number {
    const ctx = this.audio.ctx;
    const bus = this.audio.voiceBus;
    const has = speaker === Speaker.Narrator && this.clips.has(key);
    // Batch 32: every new line stops the last clip first. A clip whose line ended on game
    // time while the audio clock lagged kept playing, and its late onended ended the next
    // line too (the shared end callback): the new line's caption vanished.
    this.stopClip();
    if (!has || ctx === null || bus === null || ctx.state !== 'running') {
      return this.fallback.speak(speaker, key, text, onEnd);
    }
    const buf = this.buffers.get(key);
    if (buf === undefined) {
      // Fetch if not held yet, decode, play when ready; the queue waits on onEnd meanwhile.
      const tok = this.token;
      this.onEnd = onEnd;
      this.fetchBytes(key)
        .then((bytes) => ctx.decodeAudioData(bytes.slice(0)))
        .then(
          (b) => {
            if (tok === this.token) this.play(b);
          },
          () => {
            if (tok !== this.token) return;
            this.onEnd = null;
            this.fallback.speak(speaker, key, text, onEnd);
          },
        );
      return 0;
    }
    this.onEnd = onEnd;
    return this.play(buf) ? buf.duration : this.fallback.speak(speaker, key, text, onEnd);
  }

  // Starts a decoded clip on the voice bus; false if it could not start.
  private play(buf: AudioBuffer): boolean {
    const ctx = this.audio.ctx;
    const bus = this.audio.voiceBus;
    if (ctx === null || bus === null) return false;
    try {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.connect(bus);
      s.onended = this.ended;
      this.src = s;
      s.start(ctx.currentTime);
      this.clipsPlayed++;
      return true;
    } catch {
      this.src = null;
      // The line ends at once (its caption still shows for its reading time).
      this.ended();
      return false;
    }
  }

  // Clips pause with the audio context; a line on the browser voice pauses there.
  pause(): void {
    this.fallback.pause?.();
  }

  resume(): void {
    this.fallback.resume?.();
  }

  cancel(): void {
    this.stopClip();
    this.fallback.cancel();
  }

  private stopClip(): void {
    this.token++;
    const s = this.src;
    this.src = null;
    this.onEnd = null;
    if (s === null) return;
    s.onended = null;
    try {
      s.stop();
    } catch {
      // Already stopped.
    }
    s.disconnect();
  }
}
