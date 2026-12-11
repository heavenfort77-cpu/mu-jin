import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Speaker, SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';

class FakeVoice implements VoiceBackend {
  available = true;
  spoken: string[] = [];
  cancels = 0;
  end: (() => void) | null = null;
  speak(_s: SpeakerId, text: string, onEnd: () => void) { this.spoken.push(text); this.end = onEnd; }
  cancel() { this.cancels++; this.end = null; }
}
class Caps {
  shown: [number, string][] = [];
  visible = new Set<number>();
  show(s: SpeakerId, t: string) { this.shown.push([s, t]); this.visible.add(s); }
  hide(s: SpeakerId) { this.visible.delete(s); }
}
const mk = () => { const v = new FakeVoice(); const c = new Caps(); return { v, c, q: new SpeechQueue(v, c) }; };

describe('speech queue', () => {
  it('Mu goes first when both wait', () => {
    const { q } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.say(Speaker.Mu, 'test.mu', 0);
    q.update(0.1);
    expect(q.current).toBe(Speaker.Mu);
  });
  it('a Mu line cuts the narrator', () => {
    const { q, v } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    expect(q.current).toBe(Speaker.Narrator);
    q.say(Speaker.Mu, 'test.mu', 1);
    q.update(1);
    expect(v.cancels).toBe(1);
    expect(q.current).toBe(Speaker.Mu);
  });
  it('narrator at most one line per 15 s; stale lines are dropped', () => {
    const { q, v } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    v.end?.();
    q.update(3);
    q.say(Speaker.Narrator, 'test.narrator', 3);
    for (let t = 3; t < CONFIG.speech.narratorMinGapS; t += 1) q.update(t);
    expect(q.current).toBe(-1);
    q.update(CONFIG.speech.narratorMinGapS + 0.1);
    expect(q.current).toBe(-1);
    expect(q.narrator.dropped).toBeGreaterThanOrEqual(1);
  });
  it('a waiting narrator line inside the stale window still plays after the gap', () => {
    const { q, v } = mk();
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0);
    v.end?.();
    const t = CONFIG.speech.narratorMinGapS - 2;
    q.say(Speaker.Narrator, 'test.narrator', t);
    q.update(t);
    q.update(CONFIG.speech.narratorMinGapS + 0.1);
    expect(q.current).toBe(Speaker.Narrator);
  });
  it('narrator is silent during attack tells', () => {
    const { q } = mk();
    q.tellActive = true;
    q.say(Speaker.Narrator, 'test.narrator', 0);
    q.update(0.5);
    expect(q.current).toBe(-1);
    q.tellActive = false;
    q.update(1);
    expect(q.current).toBe(Speaker.Narrator);
  });
  it('captions carry the line with voice off or speech missing', () => {
    const { q, v, c } = mk();
    q.voiceOn = false;
    q.say(Speaker.Mu, 'test.mu', 0);
    q.update(0);
    expect(v.spoken.length).toBe(0);
    expect(c.visible.has(Speaker.Mu)).toBe(true);
    q.update(30);
    expect(c.visible.has(Speaker.Mu)).toBe(false);
  });
});
