import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG, type StringKey } from '../../src/config';
import { Input } from '../../src/core/input';
import { Speaker, SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';
import { Gain } from '../../src/game/gains';
import { Cause, PState } from '../../src/game/player';
import { HUB } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { NL } from '../../src/game/narration';

// Batch 131 (owner 2026-12-14 16:18): when the dustball keeps dying without a new gain, the
// narrator breaks the fourth wall: n.death.wall.1-4 in order, once each, at 3, 5, 7 and 9
// deaths, in place of n.death.repeat, said after the respawn at the nest.

const HZ = CONFIG.loop.stepHz;
const NC = CONFIG.narration as { fourthWall: boolean };
const keep = NC.fourthWall;
afterEach(() => {
  NC.fourthWall = keep;
});

class NoVoice implements VoiceBackend {
  available = false;
  speak(_s: SpeakerId, _k: StringKey, _t: string, _e: () => void) {
    return -1;
  }
  cancel() {}
}

function rig() {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enter(HUB, HUB.nestX);
  const q = new SpeechQueue(new NoVoice(), { show: () => undefined, hide: () => undefined });
  // Each narrator line with where the dustball was when it started.
  const said: { key: StringKey; dead: boolean; x: number }[] = [];
  q.onLineStart = (sp, key) => {
    if (sp === Speaker.Narrator) said.push({ key, dead: w.player.state === PState.Dead || w.fadeT >= 0, x: w.player.x });
  };
  w.onNarrate = (k) => q.say(Speaker.Narrator, k, w.playSteps / HZ);
  const inp = new Input();
  const step = () => {
    const now = w.playSteps / HZ;
    w.narrateOk = q.canNarrate(now);
    w.narrateQuiet = q.tellActive;
    w.step(inp);
    q.update(w.playSteps / HZ);
  };
  // The narrator starts on its first step (it takes the world as it finds it then).
  step();
  // A real death (hazard hit at one wisp, cause mite), then play on past the respawn.
  const die = () => {
    const p = w.player;
    p.wisps = 1;
    p.cause = Cause.Mite;
    p.hitHazard();
    expect(p.state).toBe(PState.Dead);
    for (let i = 0; i < HZ * 30; i++) step();
  };
  const walls = () => said.filter((s) => s.key.startsWith('n.death.wall.'));
  return { w, said, die, walls };
}

describe('fourth-wall lines (batch 131)', () => {
  it('in order at deaths 3, 5, 7, 9 in place of the repeat line, after the respawn at the nest, once each', () => {
    const { w, said, die, walls } = rig();
    const at: number[] = [];
    for (let d = 1; d <= 12; d++) {
      const n = walls().length;
      die();
      if (walls().length > n) at.push(d);
    }
    expect(walls().map((s) => s.key)).toEqual(['n.death.wall.1', 'n.death.wall.2', 'n.death.wall.3', 'n.death.wall.4']);
    expect(at).toEqual([3, 5, 7, 9]);
    for (const s of walls()) {
      expect(s.dead).toBe(false);
      expect(Math.abs(s.x - HUB.nestX)).toBeLessThan(40);
    }
    // In place of the repeat line: never both for one death (12 deaths: mite, first, 4 walls,
    // the rest repeat lines at most).
    const deathLines = said.filter((s) => s.key.startsWith('n.death.')).length;
    expect(deathLines).toBeLessThanOrEqual(12);
    // Batch 133 added lines after Wall4: index it by name, not as the last line.
    expect(w.narration.said[NL.Wall4]).toBe(1);
  });

  it('a new gain starts the count again', () => {
    const { w, die, walls } = rig();
    die();
    die();
    w.gain(Gain.Penny);
    die();
    die();
    expect(walls().length).toBe(0);
    die();
    expect(walls().map((s) => s.key)).toEqual(['n.death.wall.1']);
  });

  it('switch off: no fourth-wall line, the repeat line as before', () => {
    NC.fourthWall = false;
    const { said, die, walls } = rig();
    for (let d = 1; d <= 9; d++) die();
    expect(walls().length).toBe(0);
    expect(said.map((s) => s.key)).toContain('n.death.repeat');
  });
});
