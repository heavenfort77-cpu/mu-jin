// Browser speech backend: two voices, pitched and paced apart (decisions 34, 118).
// Recorded clips replace this for the narrator (decision 118). Batch 33: each line gets its
// own utterance, and only that utterance's end or error ends the line. Before, one
// utterance per speaker was reused, so a late end event of the last line could end the next.

import { CONFIG, type StringKey } from '../config';
import { Speaker, type SpeakerId, type VoiceBackend } from './speech';

export class BrowserVoice implements VoiceBackend {
  readonly available: boolean;
  private live: SpeechSynthesisUtterance | null = null;
  private onEnd: (() => void) | null = null;
  private readonly voices: (SpeechSynthesisVoice | null)[] = [null, null];
  private readonly done = (e: Event): void => {
    if (e.target !== this.live) return;
    this.live = null;
    const f = this.onEnd;
    this.onEnd = null;
    if (f !== null) f();
  };

  constructor() {
    this.available = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    if (!this.available) return;
    this.pickVoices();
    window.speechSynthesis.addEventListener('voiceschanged', () => this.pickVoices());
  }

  speak(speaker: SpeakerId, _key: StringKey, text: string, onEnd: () => void): number {
    if (!this.available) return -1;
    // A line still queued or speaking from before is dropped; its events no longer count.
    // Batch 112: only when one of ours is live: speechSynthesis.cancel() is a blocking call to
    // the speech service (about half of a 31 ms frame on the Mac runner, trace run 151).
    if (this.live !== null) this.cancel();
    try {
      const u = new SpeechSynthesisUtterance(text);
      const mu = speaker === Speaker.Mu;
      u.rate = mu ? CONFIG.speech.muRate : CONFIG.speech.narratorRate;
      u.pitch = mu ? CONFIG.speech.muPitch : CONFIG.speech.narratorPitch;
      u.voice = this.voices[speaker] ?? null;
      u.onend = this.done;
      u.onerror = this.done;
      this.live = u;
      this.onEnd = onEnd;
      window.speechSynthesis.speak(u);
    } catch {
      this.live = null;
      this.onEnd = null;
      return -1;
    }
    return 0;
  }

  pause(): void {
    try {
      window.speechSynthesis.pause();
    } catch {
      // Speech missing: nothing to pause.
    }
  }

  resume(): void {
    try {
      window.speechSynthesis.resume();
    } catch {
      // Speech missing: nothing to resume.
    }
  }

  cancel(): void {
    this.live = null;
    this.onEnd = null;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Speech missing on this browser: captions still carry the line.
    }
  }

  // Two different English voices when the browser has them.
  private pickVoices(): void {
    const vs = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
    if (vs.length === 0) return;
    const gb = vs.find((v) => /en-gb/i.test(v.lang));
    const nar = gb ?? vs[0] ?? null;
    this.voices[Speaker.Narrator] = nar;
    this.voices[Speaker.Mu] = vs.find((v) => v !== nar) ?? vs[0] ?? null;
  }
}
