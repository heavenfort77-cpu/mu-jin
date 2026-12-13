// Recorded narrator clips (decision 118) on the audio clock, through the voice bus.
// The cold open's clips are decoded once after "Tap to begin"; every other clip is decoded
// when its line comes up and dropped after it plays (batch 21: about 160 clips would be some
// 150 MB decoded at once, over the phone budget). A line with no clip, and every Mu line
// (decision 34), goes to the browser speech voice instead.

import type { StringKey } from '../config';
import type { Audio } from './audio';
import type { ClipSource } from './audioPack';
import { Speaker, type SpeakerId, type VoiceBackend } from './speech';

export class ClipVoice implements VoiceBackend {
  readonly available: boolean;
  decoded = 0;
  // Decodes still running; play waits for 0 under the loading card (capped).
  pending = 0;
  clipsPlayed = 0;
  private readonly buffers = new Map<StringKey, AudioBuffer>();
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

  constructor(
    private readonly audio: Audio,
    private readonly fallback: VoiceBackend,
    private readonly clips: ClipSource,
  ) {
    this.available = fallback.available || clips.size > 0;
  }

  // Once, after the audio unlock. Decode errors leave that line on the fallback voice.
  prepare(): void {
    const ctx = this.audio.ctx;
    if (ctx === null || this.decoded > 0) return;
    for (const key of this.clips.keys()) {
      if (!key.startsWith('n.open.')) continue;
      const k = key as StringKey;
      const bytes = this.clips.bytes(k);
      if (bytes === null) continue;
      try {
        this.pending++;
        ctx.decodeAudioData(bytes).then(
          (buf) => {
            this.buffers.set(k, buf);
            this.decoded++;
            this.pending--;
          },
          () => {
            this.pending--;
          },
        );
      } catch {
        // Bad clip data: the browser voice speaks this line.
        this.pending--;
      }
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
      // Decode now and play when ready (a few ms); the queue waits on onEnd meanwhile.
      const tok = this.token;
      this.onEnd = onEnd;
      const bytes = this.clips.bytes(key);
      if (bytes === null) {
        this.onEnd = null;
        return this.fallback.speak(speaker, key, text, onEnd);
      }
      try {
        ctx.decodeAudioData(bytes).then(
          (b) => {
            if (tok === this.token) this.play(b);
          },
          () => {
            if (tok === this.token) this.fallback.speak(speaker, key, text, onEnd);
          },
        );
      } catch {
        this.onEnd = null;
        return this.fallback.speak(speaker, key, text, onEnd);
      }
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
