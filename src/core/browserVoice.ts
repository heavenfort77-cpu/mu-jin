// Browser speech backend: two voices, pitched and paced apart (decisions 34, 118).
// Utterances are made once and reused. Recorded clips replace this later (decision 118).

import { CONFIG, type StringKey } from '../config';
import { Speaker, type SpeakerId, type VoiceBackend } from './speech';

export class BrowserVoice implements VoiceBackend {
  readonly available: boolean;
  private readonly utt: SpeechSynthesisUtterance[] = [];
  private onEnd: (() => void) | null = null;

  constructor() {
    this.available = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    if (!this.available) return;
    const mu = new SpeechSynthesisUtterance('');
    mu.rate = CONFIG.speech.muRate;
    mu.pitch = CONFIG.speech.muPitch;
    const nar = new SpeechSynthesisUtterance('');
    nar.rate = CONFIG.speech.narratorRate;
    nar.pitch = CONFIG.speech.narratorPitch;
    const done = (): void => {
      const f = this.onEnd;
      this.onEnd = null;
      if (f !== null) f();
    };
    mu.onend = done;
    mu.onerror = done;
    nar.onend = done;
    nar.onerror = done;
    this.utt.push(mu, nar);
    this.pickVoices();
    window.speechSynthesis.addEventListener('voiceschanged', () => this.pickVoices());
  }

  speak(speaker: SpeakerId, _key: StringKey, text: string, onEnd: () => void): number {
    const u = this.utt[speaker];
    if (!this.available || u === undefined) return -1;
    this.onEnd = onEnd;
    u.text = text;
    try {
      window.speechSynthesis.speak(u);
    } catch {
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
    const mu = this.utt[Speaker.Mu];
    const nar = this.utt[Speaker.Narrator];
    if (vs.length === 0 || mu === undefined || nar === undefined) return;
    const gb = vs.find((v) => /en-gb/i.test(v.lang));
    nar.voice = gb ?? vs[0] ?? null;
    mu.voice = vs.find((v) => v !== nar.voice) ?? vs[0] ?? null;
  }
}
