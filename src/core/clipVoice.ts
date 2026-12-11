// Recorded narrator clips (decision 118) on the audio clock, through the voice bus.
// Clips are decoded once after "Tap to begin"; a line whose clip is not decoded yet, and
// every Mu line (decision 34), goes to the browser speech voice instead.

import type { StringKey } from '../config';
import type { Audio } from './audio';
import { Speaker, type SpeakerId, type VoiceBackend } from './speech';

export class ClipVoice implements VoiceBackend {
  readonly available: boolean;
  decoded = 0;
  // Decodes still running; play waits for 0 under the loading card (capped).
  pending = 0;
  clipsPlayed = 0;
  private readonly buffers = new Map<StringKey, AudioBuffer>();
  private src: AudioBufferSourceNode | null = null;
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
    private readonly clips: Partial<Record<StringKey, string>>,
  ) {
    this.available = fallback.available || Object.keys(clips).length > 0;
  }

  // Once, after the audio unlock. Decode errors leave that line on the fallback voice.
  prepare(): void {
    const ctx = this.audio.ctx;
    if (ctx === null || this.decoded > 0) return;
    for (const k of Object.keys(this.clips) as StringKey[]) {
      const b64 = this.clips[k];
      if (b64 === undefined) continue;
      try {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        this.pending++;
        ctx.decodeAudioData(bytes.buffer).then(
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
      }
    }
  }

  // Seconds the line will take when known, 0 when unknown, -1 when not spoken.
  speak(speaker: SpeakerId, key: StringKey, text: string, onEnd: () => void): number {
    const ctx = this.audio.ctx;
    const bus = this.audio.voiceBus;
    const buf = speaker === Speaker.Narrator ? this.buffers.get(key) : undefined;
    if (buf === undefined || ctx === null || bus === null || ctx.state !== 'running') {
      return this.fallback.speak(speaker, key, text, onEnd);
    }
    this.stopClip();
    try {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.connect(bus);
      s.onended = this.ended;
      this.onEnd = onEnd;
      this.src = s;
      s.start(ctx.currentTime);
      this.clipsPlayed++;
      return buf.duration;
    } catch {
      this.src = null;
      this.onEnd = null;
      return this.fallback.speak(speaker, key, text, onEnd);
    }
  }

  cancel(): void {
    this.stopClip();
    this.fallback.cancel();
  }

  private stopClip(): void {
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
