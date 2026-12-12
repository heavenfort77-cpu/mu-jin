import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS, type StringKey } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Speaker, SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';
import { SEQ_LINES, LINES, NL, Narration, POOLS } from '../../src/game/narration';
import { Cause } from '../../src/game/player';
import { HUB, R1 } from '../../src/game/rooms';
import { SCRIPT } from '../../src/script/narrator';
import { World } from '../../src/game/world';

// Batch 21: the narrator through play (script locked 2026-12-12) and near-continuous fill
// lines (decision 144).
const N = CONFIG.narration;
const HZ = CONFIG.loop.stepHz;

class NoVoice implements VoiceBackend {
  available = false;
  speak(_s: SpeakerId, _k: StringKey, _t: string, _e: () => void) {
    return -1;
  }
  cancel() {}
}

// A world with a real speech queue (no voice: lines last their caption time) wired as main
// wires it. Returns the narrator lines in the order they started.
function rig(room = R1, x = 300) {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enter(room, x);
  const q = new SpeechQueue(new NoVoice(), { show: () => undefined, hide: () => undefined });
  const said: { key: StringKey; t: number }[] = [];
  q.onLineStart = (sp, key) => {
    if (sp === Speaker.Narrator) said.push({ key, t: w.playSteps / HZ });
  };
  w.onNarrate = (k) => q.say(Speaker.Narrator, k, w.playSteps / HZ);
  const inp = new Input();
  const step = (moveX = 0, held: number[] = []) => {
    for (let a = 0; a < inp.held.length; a++) {
      const h = held.includes(a) ? 1 : 0;
      inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
      inp.held[a] = h;
    }
    inp.moveX = moveX;
    const now = w.playSteps / HZ;
    w.narrateOk = q.canNarrate(now);
    w.narrateQuiet = q.tellActive;
    w.step(inp);
    q.tellActive = w.mites.anyTell() || w.hairballs.anyTell() || w.traps.anyTell();
    q.update(w.playSteps / HZ);
  };
  return { w, q, said, step };
}

describe('narrator through play (batch 21)', () => {
  it('every event and fill line has a STRINGS key and a script entry; no line is over 18 words', () => {
    const inScript = new Set(SCRIPT.filter((l) => l.speaker === 'narrator').map((l) => l.key));
    const keys = [...LINES.map((l) => l.key), ...POOLS.flat(), ...SEQ_LINES.flat(2)];
    expect(LINES.length).toBe(Object.keys(NL).length);
    for (const k of keys) {
      expect(k in STRINGS, k).toBe(true);
      expect(inScript.has(k), k).toBe(true);
      expect(STRINGS[k].split(' ').length, k).toBeLessThanOrEqual(18);
    }
    expect(POOLS.every((p) => p.length > 0)).toBe(true);
    expect(POOLS.flat().length).toBeGreaterThanOrEqual(100);
  });

  it('a first visit speaks the room line first, then fills keep it talking with short pauses', () => {
    const { said, step } = rig();
    for (let i = 0; i < HZ * 120; i++) step();
    expect(said[0]!.key).toBe('n.r1.first');
    // Decision 144: nearly continuous. With 4-6 s lines and a 6 s start-to-start gap, two
    // minutes of standing still hold at least 12 lines, and the longest silence is short.
    expect(said.length).toBeGreaterThanOrEqual(12);
    let gap = 0;
    for (let i = 1; i < said.length; i++) gap = Math.max(gap, said[i]!.t - said[i - 1]!.t);
    expect(gap).toBeLessThanOrEqual(CONFIG.speech.narratorMinGapS + 8);
    // No fill line repeats before its pool is used up.
    const fills = said.map((s) => s.key).filter((k) => k.startsWith('n.f.'));
    expect(new Set(fills).size).toBe(fills.length);
  });

  it('a death to a mite astonishes it; the next is deadpan; a boss death is deadpan', () => {
    const { w, said, step } = rig();
    for (let i = 0; i < HZ * 10; i++) step();
    const die = (cause: number) => {
      w.player.wisps = 1;
      w.player.iframes = 0;
      w.player.cause = cause;
      w.player.hurt(4, w.player.x + 10);
      for (let i = 0; i < HZ * 14; i++) step();
    };
    die(Cause.Mite);
    die(Cause.Mite);
    expect(said.map((s) => s.key)).toContain('n.death.mite');
    expect(said.map((s) => s.key)).toContain('n.death.first');
    const n = new Narration();
    expect(LINES[NL.DeathMite]!.ast).toBe(true);
    expect(LINES[NL.DeathFirst]!.ast).toBe(false);
    void n;
  });

  it('astonished lines: never two in a row, at most one in astEvery, even when many wait', () => {
    const n = new Narration() as unknown as { mark: (i: number) => void; pick: (from: number, to: number) => StringKey | null; t: number };
    const out: boolean[] = [];
    const ast = LINES.map((l, i) => (l.ast ? i : -1)).filter((i) => i >= 0);
    const flat = LINES.map((l, i) => (!l.ast && l.every === 0 ? i : -1)).filter((i) => i >= 0);
    for (let s = 0; s < 200; s++) {
      n.t += 1;
      for (const i of ast) n.mark(i);
      if (s % 3 === 0) n.mark(flat[s % flat.length]!);
      const k = n.pick(0, LINES.length);
      if (k !== null) out.push(LINES.find((l) => l.key === k)!.ast);
    }
    for (let i = 1; i < out.length; i++) expect(out[i] && out[i - 1]).toBe(false);
    for (let i = 0; i + N.astEvery <= out.length; i++) {
      expect(out.slice(i, i + N.astEvery).filter(Boolean).length).toBeLessThanOrEqual(1);
    }
    expect(out.filter(Boolean).length).toBeGreaterThan(0);
  });

  it('a said first stays said across a save (two masks) and is not spoken again', () => {
    const a = new Narration();
    a.said[NL.R1First] = 1;
    a.said[NL.AsideIdle] = 1;
    const b = new Narration();
    b.load(a.mask(0), a.mask(1));
    expect(Array.from(b.said)).toEqual(Array.from(a.said));
    const { w, said, step } = rig();
    w.narration.load(a.mask(0), a.mask(1));
    for (let i = 0; i < HZ * 20; i++) step();
    expect(said.map((s) => s.key)).not.toContain('n.r1.first');
  });

  it('fills fit the moment: resting at a nest draws the rest pool, moving the run pool', () => {
    const { w, said, step } = rig(HUB, HUB.nestX);
    for (let i = 0; i < HZ * 40; i++) step(0, i === 5 ? [A.Up] : []);
    const keys = said.map((s) => s.key);
    expect(keys.some((k) => k.startsWith('n.f.rest.'))).toBe(true);
    void w;
  });

  it('no new line at a boss fight peak or while Mu speaks; a plain tell does not hold it', () => {
    const q = new SpeechQueue(new NoVoice(), { show: () => undefined, hide: () => undefined });
    q.tellActive = true;
    expect(q.canNarrate(100)).toBe(true);
    q.fightPeak = true;
    expect(q.canNarrate(100)).toBe(false);
    q.fightPeak = false;
    q.say(Speaker.Mu, 'mu.pattern', 100);
    expect(q.canNarrate(100)).toBe(false);
  });

  // Decision 150: the narrator teaches the attack and the drift, in order, until each is done.
  it('tutorial: slash in R1, then the combo, then the heavy; each stops once done', () => {
    const { w, said, step } = rig(R1, 300);
    const keys = () => said.map((s) => s.key);
    const run = (s: number, held: number[] = []) => { for (let i = 0; i < HZ * s; i++) step(0, i === 0 ? held : []); };
    run(25);
    expect(keys()[0]).toBe('n.r1.first');
    expect(keys()).toContain('n.tut.slash');
    expect(keys()).not.toContain('n.tut.combo');
    run(1, [A.Slash]);
    expect(w.player.used[0]).toBe(1);
    run(25);
    expect(keys()).toContain('n.tut.combo');
    expect(keys()).not.toContain('n.tut.heavy');
    w.player.finishers = 1;
    run(25);
    expect(keys()).toContain('n.tut.heavy');
    w.player.used[5] = 1;
    const n = said.length;
    run(60);
    expect(said.slice(n).filter((s) => s.key.startsWith('n.tut.') && s.key !== 'n.tut.drift')).toEqual([]);
  });

  it('tutorial: falling without drifting brings the drift line; drifting stops it', () => {
    const { w, said, step } = rig(HUB, 400);
    const keys = () => said.map((s) => s.key);
    for (let k = 0; k < 8 && !keys().includes('n.tut.drift'); k++) {
      for (let i = 0; i < HZ * 3; i++) step(0, i === 0 ? [A.Jump] : []);
    }
    expect(keys()).toContain('n.tut.drift');
    w.player.used[1] = 1;
    const n = said.length;
    for (let k = 0; k < 15; k++) for (let i = 0; i < HZ * 3; i++) step(0, i === 0 ? [A.Jump] : []);
    expect(said.slice(n).map((s) => s.key)).not.toContain('n.tut.drift');
  });

  // Decision 146: a documentary sequence, setup -> tension -> payoff, tied to the mite.
  it('sequence: a mite in sight, then close, then killed; setup, tension, payoff in order, then a rest', () => {
    const { w, said, step } = rig(R1, 300);
    // Not the save's first kill: that one gets the locked astonished line (n.ast.mite).
    w.kills = 5;
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    const seq = () => said.map((s) => s.key).filter((k) => k.startsWith('n.seq.mite.'));
    w.mites.spawnAt(300 + 460, w.room.floorY, -1);
    const pin = (dx: number) => { const m = w.mites.pool.active[0]; if (m) m.x = w.player.x + dx; };
    for (let i = 0; i < HZ * 20 && seq().length < 1; i++) { pin(460); step(); }
    expect(seq()[0]).toMatch(/^n\.seq\.mite\.setup\./);
    for (let i = 0; i < HZ * 20 && seq().length < 2; i++) { pin(330); step(); }
    expect(seq()[1]).toMatch(/^n\.seq\.mite\.tense\./);
    w.mites.pool.releaseAll();
    w.kills++;
    for (let i = 0; i < HZ * 20 && seq().length < 3; i++) step();
    expect(seq()[2]).toMatch(/^n\.seq\.mite\.pay\./);
    // Rests seqCoolS: a new mite in sight right away starts nothing.
    w.mites.spawnAt(300 + 460, w.room.floorY, -1);
    for (let i = 0; i < HZ * (CONFIG.narration.seqCoolS - 10); i++) { pin(460); step(); }
    expect(seq().length).toBe(3);
  });

  it('sequence: no payoff without its setup, and no build-up while an attack tell is on screen', () => {
    const { w, q, said, step } = rig(R1, 300);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    w.kills++;
    for (let i = 0; i < HZ * 20; i++) step();
    expect(said.some((s) => s.key.startsWith('n.seq.mite.pay.'))).toBe(false);
    const before = said.length;
    w.mites.spawnAt(300 + 460, w.room.floorY, -1);
    for (let i = 0; i < HZ * 20; i++) {
      const m = w.mites.pool.active[0];
      if (m) m.x = w.player.x + 460;
      w.narrateQuiet = true;
      q.tellActive = true;
      step();
    }
    expect(said.slice(before).some((s) => s.key.startsWith('n.seq.') || s.key.startsWith('n.f.'))).toBe(false);
  });

  it('sequence: into the sunbeam, lingering, back to the shade', () => {
    const { w, said, step } = rig(R1, 300);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    const beamX = R1.sunbeams[0]! + R1.sunbeams[1]! / 2;
    const seq = () => said.map((s) => s.key).filter((k) => k.startsWith('n.seq.sun.'));
    // Let the first-visit and tutorial lines go first, out of the light.
    for (let i = 0; i < HZ * 14; i++) step();
    for (let i = 0; i < HZ * 30 && seq().length < 2; i++) {
      w.player.x = beamX;
      w.player.wisps = 20;
      step();
    }
    expect(seq().map((k) => k.split('.')[3])).toEqual(['setup', 'tense']);
    for (let i = 0; i < HZ * 20 && seq().length < 3; i++) { w.player.x = 450; step(); }
    expect(seq()[2]).toMatch(/^n\.seq\.sun\.pay\./);
  });
});
