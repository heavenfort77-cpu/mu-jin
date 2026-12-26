import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BrowserVoice } from '../../src/core/browserVoice';
import { Speaker, SpeechQueue } from '../../src/core/speech';

// Playtest 2026-12-26: Voice off in the pause menu while a browser-voice line is held, then on
// again. The Web Speech API's cancel() empties the queue but keeps the paused state, so only
// resume() lets the next line be heard.
class FakeSynth {
  paused = false;
  resumes = 0;
  readonly heard: string[] = [];
  private readonly queue: string[] = [];
  addEventListener(): void {}
  getVoices(): unknown[] { return []; }
  speak(u: { text: string }): void { this.queue.push(u.text); this.pump(); }
  pause(): void { this.paused = true; }
  resume(): void { this.resumes++; this.paused = false; this.pump(); }
  cancel(): void { this.queue.length = 0; }
  private pump(): void { if (!this.paused) this.heard.push(...this.queue.splice(0)); }
}
class FakeUtterance { constructor(readonly text: string) {} }

const g = globalThis as unknown as Record<string, unknown>;
let old: [unknown, unknown];
let synth: FakeSynth;
beforeEach(() => {
  old = [g.window, g.SpeechSynthesisUtterance];
  synth = new FakeSynth();
  g.window = { speechSynthesis: synth };
  g.SpeechSynthesisUtterance = FakeUtterance;
});
afterEach(() => {
  [g.window, g.SpeechSynthesisUtterance] = old;
});
const queue = (): SpeechQueue => new SpeechQueue(new BrowserVoice(), { show: () => undefined, hide: () => undefined });

describe('browser voice after the pause menu', () => {
  it('Voice off and on again with a line held: the next line is heard', () => {
    const q = queue();
    q.say(Speaker.Mu, 'mu.start', 0);
    q.update(0);
    expect(synth.heard.length).toBe(1);
    // The menu opens; Voice off (main.ts: voiceOn false, stopAll), Voice on; the menu closes.
    q.pause();
    q.voiceOn = false;
    q.stopAll();
    q.voiceOn = true;
    q.resume();
    q.say(Speaker.Mu, 'mu.detected', 1);
    q.update(1);
    expect(synth.heard.length).toBe(2);
  });

  it('a menu opened with nothing being said makes no speech calls', () => {
    const q = queue();
    q.pause();
    q.resume();
    expect([synth.paused, synth.resumes]).toEqual([false, 0]);
  });
});
