// Recorded narrator clips (decision 118) on the audio clock, through the voice bus.
// The cold open's clips are decoded once after "Tap to begin"; every other clip is decoded
// when its line comes up and dropped after it plays (batch 21: about 160 clips would be some
// 150 MB decoded at once, over the phone budget). A line with no clip, and every Mu line
// (decision 34), goes to the browser speech voice instead.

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
      if (b64 === undefined || !k.startsWith('n.open.')) continue;
      try {
        this.pending++;
        ctx.decodeAudioData(bytesOf(b64)).then(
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
    const b64 = speaker === Speaker.Narrator ? this.clips[key] : undefined;
    if (b64 === undefined || ctx === null || bus === null || ctx.state !== 'running') {
      return this.fallback.speak(speaker, key, text, onEnd);
    }
    this.stopClip();
    const buf = this.buffers.get(key);
    if (buf === undefined) {
      // Decode now and play when ready (a few ms); the queue waits on onEnd meanwhile.
      const tok = this.token;
      this.onEnd = onEnd;
      try {
        ctx.decodeAudioData(bytesOf(b64)).then(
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

// Base64 clip text to bytes for decodeAudioData (no fetch: works on file:// and itch).
function bytesOf(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
