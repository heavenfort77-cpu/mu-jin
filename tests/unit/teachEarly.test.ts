import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS, type StringKey } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Speaker, SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';
import { ColdOpen, Phase } from '../../src/game/coldOpen';
import { PState } from '../../src/game/player';
import { HUB } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 137 (owner playtest 2026-12-14 22:21: "no explanation on jump and drift"). Before,
// the drift lesson came 0.1-5.4 s after his first landing and jump had no narrator line.
const HZ = CONFIG.loop.stepHz;
class NoVoice implements VoiceBackend {
  available = false;
  speak(_s: SpeakerId, _k: StringKey, _t: string, _e: () => void) {
    return -1;
  }
  cancel() {}
}

function coldOpen(jumpAtS: number) {
  const lines: { text: string; t: number }[] = [];
  let now = 0;
  const sp = new SpeechQueue(new NoVoice(), { show: (_s: SpeakerId, text: string) => lines.push({ text, t: now }), hide: () => undefined });
  const c = new ColdOpen(sp);
  const inp = new Input();
  const DT = 1 / 60;
  let n = 0;
  while (now < 20 && c.phase < Phase.Enter + 1) {
    now += DT;
    n++;
    inp.keyHeld.fill(0);
    if (jumpAtS >= 0 && n >= jumpAtS * 60 && n < jumpAtS * 60 + 6) inp.keyHeld[A.Jump] = 1;
    inp.latch(DT);
    if (jumpAtS >= 0 && n === Math.round(jumpAtS * 60)) inp.pressed[A.Jump] = 1;
    c.step(inp, DT, now);
    sp.update(now);
  }
  return lines.filter((l) => l.text === STRINGS['n.open.jump']);
}

describe('jump and drift are taught before they are needed (batch 137)', () => {
  it('the cold open says the jump lesson once, before Mu arrives, if he has not jumped', () => {
    const said = coldOpen(-1);
    expect(said.length).toBe(1);
    expect(said[0]!.t).toBeGreaterThanOrEqual(CONFIG.coldOpen.jumpLineS);
    expect(said[0]!.t).toBeLessThan(CONFIG.coldOpen.muArriveS);
    // Jumped early: no lesson.
    expect(coldOpen(3).length).toBe(0);
    expect(coldOpen(CONFIG.coldOpen.jumpLineS - 1).length).toBe(0);
  });

  // The first hub line (the room's own) is not cut, so the lesson comes before his first fall
  // or, if he falls while that line plays, as the very next line.
  it('the drift lesson starts before his first fall or right after the hub line, jumps from 3 s to 30 s', () => {    for (const firstJumpS of [3, 8, 14, 20, 30]) {
      const w = new World();
      w.gains.fill(0);
      w.applyGains();
      w.enter(HUB, HUB.nestX + 200);
      const q = new SpeechQueue(new NoVoice(), { show: () => undefined, hide: () => undefined });
      let driftAt = -1;
      const keys: string[] = [];
      q.onLineStart = (sp, key) => {
        if (sp === Speaker.Narrator) keys.push(key);
        if (sp === Speaker.Narrator && key === 'n.tut.drift' && driftAt < 0) driftAt = w.playSteps / HZ;
      };
      w.onNarrate = (k) => q.say(Speaker.Narrator, k, w.playSteps / HZ);
      const inp = new Input();
      let fallAt = -1;
      for (let s = 0; s < HZ * 40; s++) {
        w.narrateOk = q.canNarrate(w.playSteps / HZ);
        w.narrateQuiet = q.tellActive;
        const jump = s / HZ >= firstJumpS && s % (2 * HZ) < 3;
        inp.pressed[A.Jump] = jump && inp.held[A.Jump] === 0 ? 1 : 0;
        inp.held[A.Jump] = jump ? 1 : 0;
        inp.moveX = 0;
        w.step(inp);
        q.update(w.playSteps / HZ);
        if (fallAt < 0 && w.player.vy > 0 && !w.player.onGround) fallAt = w.playSteps / HZ;
      }
      const msg = 'first jump at ' + firstJumpS + ' s: lines ' + keys.slice(0, 3).join(', ') + '; fall ' + fallAt + ', lesson ' + driftAt;
      expect(driftAt, msg).toBeGreaterThanOrEqual(0);
      if (driftAt > fallAt) expect(keys.slice(0, 2), msg).toEqual(['n.hub.first', 'n.tut.drift']);
    }
  });

  it('in the air before his first drift, the drift plate follows him; after it, never', () => {
    const w = new World();
    w.enter(HUB, HUB.nestX + 300);
    const p = w.player;
    p.state = PState.Play;
    const texts: string[] = [];
    const ctx = { font: '', textAlign: '', fillStyle: '', fillRect: () => undefined, fillText: (t: string) => texts.push(t) };
    const draw = () => (w as unknown as { drawGlyphs: (c: unknown, t: boolean) => number }).drawGlyphs(ctx, false);
    p.used[1] = 0;
    p.onGround = false;
    draw();
    expect(texts).toContain(STRINGS['glyph.drift']);
    texts.length = 0;
    p.onGround = true;
    draw();
    expect(texts).not.toContain(STRINGS['glyph.drift']);
    p.onGround = false;
    p.used[1] = 1;
    draw();
    expect(texts).not.toContain(STRINGS['glyph.drift']);
  });
});
