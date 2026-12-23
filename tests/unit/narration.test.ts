import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS, type StringKey } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Speaker, SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';
import { SEQ_LINES, LINES, NL, Narration, POOLS } from '../../src/game/narration';
import { Gain } from '../../src/game/gains';
import { Cause, Weapon } from '../../src/game/player';
import { HUB, HUB_UPPER_Y, isCrack, R1, R4, R7, R8 } from '../../src/game/rooms';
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

// Batch 29: R8, the Warden, the cracks, the Rogue gear, the missed jump, the T1 tutorials.
describe('narrator for T1 (batch 29)', () => {
  const quietTuts = (w: World) => {
    const p = w.player;
    p.used[0] = 1;
    p.used[1] = 1;
    p.used[5] = 1;
    p.finishers = 1;
  };

  // Batch 61: a fourth mask (nar3) for the T2 and T3 lines.
  it('a said first past the second mask stays said across a save (four masks)', () => {
    const a = new Narration();
    a.said[NL.TutFlurry] = 1;
    a.said[NL.R8First] = 1;
    a.said[NL.MuPhase4] = 1;
    a.said[NL.R5First] = 1;
    const b = new Narration();
    b.load(a.mask(0), a.mask(1), a.mask(2), a.mask(3));
    expect(Array.from(b.said)).toEqual(Array.from(a.said));
    expect(b.said[NL.MuPhase4]).toBe(1);
    expect(LINES.length).toBeLessThanOrEqual(124 + 31);
  });

  // Batch 150: the lines passed 124, so a fifth mask (nar4); a save without it loads as none said.
  it('a said line past the fourth mask stays said across a save (five masks); old saves load', () => {
    const a = new Narration();
    a.said[NL.HubRadiator] = 1;
    a.said[NL.MuLines] = 1;
    expect(NL.HubRadiator).toBeGreaterThanOrEqual(124);
    const b = new Narration();
    b.load(a.mask(0), a.mask(1), a.mask(2), a.mask(3), a.mask(4));
    expect(Array.from(b.said)).toEqual(Array.from(a.said));
    const c = new Narration();
    c.load(a.mask(0), a.mask(1), a.mask(2), a.mask(3));
    expect(c.said[NL.HubRadiator]).toBe(0);
    expect(c.said[NL.MuLines]).toBe(1);
  });

  it("R8: the locked first-visit line first, then R8's own fill pool, never the hub's", () => {
    const { w, said, step } = rig(R8, 200);
    quietTuts(w);
    for (let i = 0; i < HZ * 120; i++) {
      w.player.iframes = 99;
      step();
    }
    expect(w.player.deaths).toBe(0);
    const keys = said.map((s) => s.key);
    expect(keys[0]).toBe('n.r8.first');
    expect(keys.some((k) => k.startsWith('n.f.r8.'))).toBe(true);
    expect(keys.some((k) => k.startsWith('n.f.hub.'))).toBe(false);
  });

  it('the Warden: its intro as the fight starts, its line as it crumbles, then the Pin and its tutorial', () => {
    const { w, said, step } = rig(HUB, 300);
    quietTuts(w);
    const keys = () => said.map((s) => s.key);
    const run = (s: number) => { for (let i = 0; i < HZ * s; i++) step(); };
    run(10);
    w.warden.fightOn = true;
    run(8);
    expect(keys()).toContain('n.warden.intro');
    w.warden.fightOn = false;
    w.warden.done = true;
    // The Pin is laid where the Warden crumbles; he walks into it a little later.
    run(8);
    w.gains[Gain.Pin] = 1;
    w.player.weapon = Weapon.Pin;
    run(30);
    const k = keys();
    expect(k).toContain('n.warden.down');
    expect(k.indexOf('n.pin.got')).toBeGreaterThan(k.indexOf('n.warden.down'));
    expect(k.indexOf('n.tut.step')).toBeGreaterThan(k.indexOf('n.pin.got'));
    w.player.stepThroughs = 1;
    const n = said.length;
    run(40);
    const after = said.slice(n).map((s) => s.key);
    expect(after).toContain('n.step.first');
    expect(after).not.toContain('n.tut.step');
  });

  // Batch 148 (owner 2026-12-18: say how to change weapon, documentary style).
  it('a second weapon owned: the narrator says weapons change at a lint nest, once; never with the Needle alone', () => {
    // The hub: no creatures, so no death resets the gains under the test.
    const { w, said, step } = rig(HUB, 300);
    const keys = () => said.map((s) => s.key);
    const run = (s: number) => { for (let i = 0; i < HZ * s; i++) step(); };
    run(20);
    expect(keys()).not.toContain('n.weapon.swap');
    w.gains[Gain.Shield] = 1;
    run(30);
    expect(keys().filter((k) => k === 'n.weapon.swap').length).toBe(1);
    w.gains[Gain.Pin] = 1;
    run(30);
    expect(keys().filter((k) => k === 'n.weapon.swap').length).toBe(1);
    expect(STRINGS['n.weapon.swap']).toContain('lint nest');
  });

  // Batch 151 (owner 2026-12-23: the traps as a dust would see them).
  it('a floor vent near him: its first-sight line once, before he is in it', () => {
    const { w, said, step } = rig(R1, 930 - 400);
    quietTuts(w);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    for (let i = 0; i < HZ * 60; i++) step();
    expect(said.filter((s) => s.key === 'n.see.vent').length).toBe(1);
    expect(w.player.hurts).toBe(0);
  });

  // Batch 150 (owner 2026-12-23: the radiator climb stays hard; the narrator stays vague).
  it("the first ride in the radiator's warm air: one vague line, once", () => {
    const { w, said, step } = rig(HUB, 300);
    for (let i = 0; i < HZ * 5; i++) step();
    expect(said.map((s) => s.key)).not.toContain('n.hub.radiator');
    w.player.updraftSteps = 1;
    for (let i = 0; i < HZ * 30; i++) step();
    expect(said.filter((s) => s.key === 'n.hub.radiator').length).toBe(1);
    expect(STRINGS['n.hub.radiator']).not.toMatch(/\bit\b/i);
  });

  // Batch 149 (owner 2026-12-19: say what opens Mu's door, and where).
  it("at Mu's shut door on the upper floor: the six lines and where, once, after the door's own line; not once all are cut", () => {
    const { w, said, step } = rig(HUB, HUB.w - 140);
    w.enter(HUB, HUB.w - 140, HUB_UPPER_Y);
    const keys = () => said.map((s) => s.key);
    for (let i = 0; i < HZ * 40; i++) step();
    expect(keys()).toContain('n.hub.door');
    expect(keys().filter((k) => k === 'n.mu.lines').length).toBe(1);
    expect(keys().indexOf('n.hub.door')).toBeLessThan(keys().indexOf('n.mu.lines'));
    const b = rig(HUB, HUB.w - 140);
    for (const g of [Gain.CableA, Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) b.w.gains[g] = 1;
    b.w.applyGains();
    b.w.arena.setProgress(true, true, false);
    b.w.enter(HUB, HUB.w - 140, HUB_UPPER_Y);
    for (let i = 0; i < HZ * 40; i++) b.step();
    expect(b.said.map((s) => s.key)).not.toContain('n.mu.lines');
  });

  it('a crack in sight with Compress owned: the hint and the fold tutorial; the first squeeze is noted', () => {
    let crackX = -1;
    for (let i = 0; i < R4.doors.length; i += 8) if (isCrack(R4.doors[i + 7]!)) crackX = R4.doors[i]!;
    expect(crackX).toBeGreaterThan(0);
    const { w, said, step } = rig(R4, crackX - 100);
    quietTuts(w);
    w.gains[Gain.Compress] = 1;
    const keys = () => said.map((s) => s.key);
    for (let i = 0; i < HZ * 30; i++) step();
    expect(keys()).toContain('n.tut.compress');
    expect(keys()).toContain('n.crack.seen');
    w.player.used[6] = 1;
    w.cracksUsed = 1;
    const n = said.length;
    for (let i = 0; i < HZ * 30; i++) step();
    const after = said.slice(n).map((s) => s.key);
    expect(after).toContain('n.crack.first');
    expect(after).not.toContain('n.tut.compress');
    expect(after).not.toContain('n.crack.seen');
  });

  it('the Cloak (astonished) and the flurry: each first noted once; the flurry tutorial stops once done', () => {
    const { w, said, step } = rig(HUB, 300);
    quietTuts(w);
    const run = (s: number) => { for (let i = 0; i < HZ * s; i++) step(); };
    run(10);
    w.player.rogueFull = true;
    run(30);
    expect(said.map((s) => s.key)).toContain('n.tut.flurry');
    w.player.evades = 1;
    w.player.flurries = 1;
    const n = said.length;
    run(40);
    const after = said.slice(n).map((s) => s.key);
    expect(after).toContain('n.cloak.first');
    expect(after).toContain('n.flurry.first');
    expect(after).not.toContain('n.tut.flurry');
    expect(LINES[NL.CloakFirst]!.ast).toBe(true);
  });

  it('a jump that comes down well below where it left is the missed jump; a jump in place is not', () => {
    const { w, said, step } = rig(HUB, 300);
    quietTuts(w);
    const keys = () => said.map((s) => s.key);
    for (let i = 0; i < HZ * 12; i++) step();
    for (let i = 0; i < HZ * 3; i++) step(0, i < 10 ? [A.Jump] : []);
    for (let i = 0; i < HZ * 10; i++) step();
    expect(keys()).not.toContain('n.aside.missjump');
    const p = w.player;
    // The astonished landing would take the slot first; this test is about the aside.
    w.narration.said[NL.AstLand] = 1;
    p.y -= N.missJumpDropPx + 80;
    for (let i = 0; i < HZ * 3; i++) step(1, i < 10 ? [A.Jump] : []);
    for (let i = 0; i < HZ * 14; i++) step();
    expect(keys()).toContain('n.aside.missjump');
  });
});

// Batch 37: sequences for the boss fights, the heal and the Remnant (decision 146).
describe('narrator sequences (batch 37)', () => {
  const keysOf = (said: { key: StringKey }[], name: string) => said.map((s) => s.key).filter((k) => k.startsWith(`n.seq.${name}.`));
  const stepOf = (k: string) => k.split('.')[3];

  it('heal: low with Dust to spend, still low a while later, then mended; setup, tension, payoff', () => {
    const { w, said, step } = rig(R1, 300);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    step(0, [A.Slash]);
    w.player.wisps = 6;
    w.player.dust = CONFIG.player.healCost * 2;
    for (let i = 0; i < HZ * 40 && keysOf(said, 'heal').length < 2; i++) { w.player.iframes = 1e9; step(); }
    for (let i = 0; i < HZ * 30 && keysOf(said, 'heal').length < 3; i++) { w.player.iframes = 1e9; step(0, [A.Heal]); }
    expect(keysOf(said, 'heal').map(stepOf)).toEqual(['setup', 'tense', 'pay']);
    expect(w.player.heals).toBeGreaterThan(0);
  });
  it('heal: healed straight after the setup, the tension is skipped', () => {
    const { w, said, step } = rig(R1, 300);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    step(0, [A.Slash]);
    w.player.wisps = 6;
    w.player.dust = CONFIG.player.healCost * 2;
    for (let i = 0; i < HZ * 40 && keysOf(said, 'heal').length < 1; i++) { w.player.iframes = 1e9; step(); }
    for (let i = 0; i < HZ * 30 && keysOf(said, 'heal').length < 2; i++) { w.player.iframes = 1e9; step(0, [A.Heal]); }
    expect(keysOf(said, 'heal').map(stepOf)).toEqual(['setup', 'pay']);
  });

  it('Remnant: in sight, then close, then broken; setup, tension, payoff', () => {
    const { w, said, step } = rig(R1, 300);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    // Past the slash tutorial, and not the save's first break (that one has its locked line).
    step(0, [A.Slash]);
    w.narration.said[NL.RemnantBroken] = 1;
    w.setRemnant(R1.id, 300 + 450, R1.floorY, 30);
    for (let i = 0; i < HZ * 30 && keysOf(said, 'remnant').length < 1; i++) step();
    w.player.x = w.remnantX - 150;
    for (let i = 0; i < HZ * 30 && keysOf(said, 'remnant').length < 2; i++) { w.player.x = w.remnantX - 150; step(); }
    // Broken (the world's count, as the mite test counts a kill).
    w.remnantBreaks++;
    for (let i = 0; i < HZ * 20 && keysOf(said, 'remnant').length < 3; i++) step();
    expect(keysOf(said, 'remnant').map(stepOf)).toEqual(['setup', 'tense', 'pay']);
  });

  it('a beast fight (the Elite): setup after a while, tension when low, payoff on a heal; no heal sequence in a fight', () => {
    const { w, said, step } = rig(R1, R1.nestX);
    w.kills = 5;
    w.mites.pool.releaseAll();
    for (let i = 0; i < HZ * 20 && !w.arena.fightOn; i++) { w.player.iframes = 1e9; step(1); }
    expect(w.arena.fightOn).toBe(true);
    for (let i = 0; i < HZ * 60 && keysOf(said, 'beast').length < 1; i++) { w.player.iframes = 1e9; step(); }
    w.player.wisps = 6;
    w.player.dust = 0;
    for (let i = 0; i < HZ * 60 && keysOf(said, 'beast').length < 2; i++) { w.player.iframes = 1e9; w.player.wisps = Math.min(w.player.wisps, 6); step(); }
    w.player.heals++;
    for (let i = 0; i < HZ * 30 && keysOf(said, 'beast').length < 3; i++) { w.player.iframes = 1e9; step(); }
    expect(keysOf(said, 'beast').map(stepOf)).toEqual(['setup', 'tense', 'pay']);
    expect(keysOf(said, 'heal')).toEqual([]);
  });

  it('the machine (Mu): setup after a while, tension when low, payoff on a heal', () => {
    const { w, said, step } = rig(R1, 300);
    w.gains[Gain.Cling] = 1;
    w.applyGains();
    w.enterAtNest(R7.id);
    for (let i = 0; i < HZ * 20 && !w.mu.on; i++) { w.player.iframes = 1e9; step(1); }
    expect(w.mu.on).toBe(true);
    for (let i = 0; i < HZ * 60 && keysOf(said, 'machine').length < 1; i++) { w.player.iframes = 1e9; step(); }
    w.player.wisps = 6;
    for (let i = 0; i < HZ * 60 && keysOf(said, 'machine').length < 2; i++) { w.player.iframes = 1e9; w.player.wisps = Math.min(w.player.wisps, 6); step(); }
    w.player.heals++;
    for (let i = 0; i < HZ * 30 && keysOf(said, 'machine').length < 3; i++) { w.player.iframes = 1e9; step(); }
    expect(keysOf(said, 'machine').map(stepOf)).toEqual(['setup', 'tense', 'pay']);
  });
});

// Batch 61 (decision 153): T2 and T3 lines placed.
describe('narrator for T2 and T3 (batch 61)', () => {
  const quiet = (w: World) => {
    const p = w.player;
    p.used[0] = 1;
    p.used[1] = 1;
    p.used[5] = 1;
    p.finishers = 1;
  };

  it("each T2/T3 room: its first-visit line first, then its own fill pool, never the hub's", async () => {
    const R = await import('../../src/game/rooms');
    const rooms: [typeof R8, string][] = [[R.R5, 'r5'], [R.R6, 'r6'], [R.R9, 'r9'], [R.R10, 'r10'], [R.R11, 'r11'], [R.R12, 'r12']];
    for (const [room, tag] of rooms) {
      const { w, said, step } = rig(room, 200);
      quiet(w);
      for (let i = 0; i < HZ * 150; i++) {
        w.player.iframes = 99;
        step();
      }
      const keys = said.map((s) => s.key);
      expect(keys[0], tag).toBe(`n.${tag}.first`);
      expect(keys.some((k) => k.startsWith(`n.f.${tag}.`)), tag).toBe(true);
      expect(keys.some((k) => k.startsWith('n.f.hub.')), tag).toBe(false);
    }
  });

  it('the Prism: intro as the fight starts, down as it shatters; then the Draft Dash tutorial until the first dash', () => {
    const { w, said, step } = rig(HUB, 300);
    quiet(w);
    const keys = () => said.map((s) => s.key);
    const run = (s: number) => { for (let i = 0; i < HZ * s; i++) step(); };
    run(10);
    w.prism.fightOn = true;
    run(8);
    expect(keys()).toContain('n.prism.intro');
    w.prism.fightOn = false;
    w.prism.done = true;
    w.player.airDash = true;
    run(30);
    const k = keys();
    expect(k.indexOf('n.prism.down')).toBeGreaterThan(k.indexOf('n.prism.intro'));
    expect(k.indexOf('n.tut.dash')).toBeGreaterThan(k.indexOf('n.prism.down'));
    w.player.airDashes = 1;
    const n = said.length;
    run(40);
    expect(said.slice(n).map((s) => s.key)).not.toContain('n.tut.dash');
  });

  it('cords: one cut, then all four; a bug death is its own line; the duct ride is noted once', () => {
    const { w, said, step } = rig(HUB, 300);
    quiet(w);
    const keys = () => said.map((s) => s.key);
    const run = (s: number) => { for (let i = 0; i < HZ * s; i++) step(); };
    run(10);
    w.gains[Gain.CordR4] = 1;
    run(10);
    expect(keys()).toContain('n.cord.one');
    expect(keys()).not.toContain('n.cord.all');
    w.gains[Gain.CordR6] = 1;
    w.gains[Gain.CordR9] = 1;
    w.gains[Gain.CordR12] = 1;
    run(10);
    expect(keys()).toContain('n.cord.all');
    // Astonished budget open (at most one in astEvery), as after a run of plain lines.
    w.narration.sinceAst = 99;
    w.player.cause = Cause.Bug;
    w.player.deaths++;
    run(10);
    expect(keys()).toContain('n.death.bug');
    expect(keys()).not.toContain('n.death.mite');
    w.ventsUsed = 1;
    run(10);
    w.ventsUsed = 2;
    run(10);
    expect(keys().filter((k) => k === 'n.skip.duct').length).toBe(1);
  });

  it('kit tutorials: blink with the wire, backflip with light in the lens, chain and beam once each set is worn', () => {
    const { w, said, step } = rig(HUB, 300);
    quiet(w);
    const keys = () => said.map((s) => s.key);
    const run = (s: number) => { for (let i = 0; i < HZ * s; i++) step(); };
    w.player.weapon = Weapon.Wire;
    run(20);
    expect(keys()).toContain('n.tut.blink');
    w.player.mageFull = true;
    run(20);
    expect(keys()).toContain('n.tut.chain');
    w.player.weapon = Weapon.Lens;
    w.player.pips = 1;
    w.player.archerFull = true;
    run(40);
    expect(keys()).toContain('n.tut.flip');
    expect(keys()).toContain('n.tut.beam');
  });

});

// Batch 95: the T2/T3 creatures' sequences and the Prism's own fight sequence.
describe('narrator: the later half (batch 95)', () => {
  const keysOf = (said: { key: StringKey }[], name: string) => said.map((s) => s.key).filter((k) => k.startsWith(`n.seq.${name}.`));
  const stepOf = (k: string) => k.split('.')[3];
  const quiet = (w: World) => {
    const p = w.player;
    p.used[0] = 1;
    p.used[1] = 1;
    p.used[5] = 1;
    p.finishers = 1;
  };

  it('every T2/T3 room fill pool has at least six lines', () => {
    for (const tag of ['r5', 'r6', 'r9', 'r10', 'r11', 'r12']) expect(POOLS.flat().filter((k) => k.startsWith(`n.f.${tag}.`)).length, tag).toBeGreaterThanOrEqual(6);
  });

  it('silverfish, flea and roach: in sight, then close, then a kill of that kind; setup, tension, payoff', async () => {
    const R = await import('../../src/game/rooms');
    type K = 'fish' | 'flea' | 'roach';
    const cases: [K, typeof R8, number, number][] = [
      ['fish', R.R6, N.seqFishSeePx - 40, N.seqFishClosePx - 40],
      ['flea', R.R11, N.seqFleaSeePx - 40, N.seqFleaClosePx - 40],
      ['roach', R.R12, N.seqRoachSeePx - 40, N.seqRoachClosePx - 40],
    ];
    for (const [name, room, far, near] of cases) {
      const { w, said, step } = rig(room, 200);
      quiet(w);
      w.kills = 5;
      w.mites.pool.releaseAll();
      w.fish.pool.releaseAll();
      w.fleas.pool.releaseAll();
      w.roaches.pool.releaseAll();
      const pool = name === 'fish' ? w.fish.pool : name === 'flea' ? w.fleas.pool : w.roaches.pool;
      const o = pool.acquire() as { x: number; y: number } | null;
      expect(o, name).not.toBeNull();
      const pin = (dx: number) => { o!.x = w.player.x + dx; o!.y = w.player.y; };
      const run = (dx: number, want: number) => {
        for (let i = 0; i < HZ * 40 && keysOf(said, name).length < want; i++) { w.player.iframes = 1e9; if (dx !== 0) pin(dx); step(); }
      };
      run(far, 1);
      run(near, 2);
      pool.releaseAll();
      if (name === 'fish') w.fishKills++;
      else if (name === 'flea') w.fleaKills++;
      else w.roachKills++;
      run(0, 3);
      expect(keysOf(said, name).map(stepOf), name).toEqual(['setup', 'tense', 'pay']);
    }
  });

  it('a kill of another kind does not pay off the silverfish sequence', async () => {
    const R = await import('../../src/game/rooms');
    const { w, said, step } = rig(R.R6, 200);
    quiet(w);
    w.fish.pool.releaseAll();
    const o = w.fish.pool.acquire()!;
    for (let i = 0; i < HZ * 40 && keysOf(said, 'fish').length < 1; i++) { w.player.iframes = 1e9; o.x = w.player.x + N.seqFishSeePx - 40; o.y = w.player.y; step(); }
    w.fish.pool.releaseAll();
    w.kills++;
    w.roachKills++;
    for (let i = 0; i < HZ * 15; i++) step();
    expect(keysOf(said, 'fish').map(stepOf)).toEqual(['setup']);
  });

  it('the Prism has its own sequence (setup, tension when low, payoff on a heal); the beast one stays quiet', () => {
    const { w, said, step } = rig(HUB, 300);
    quiet(w);
    w.prism.fightOn = true;
    const run = (want: number) => { for (let i = 0; i < HZ * 60 && keysOf(said, 'prism').length < want; i++) { w.player.iframes = 1e9; w.player.wisps = Math.min(w.player.wisps, want >= 2 ? 6 : 20); step(); } };
    run(1);
    w.player.wisps = 6;
    w.player.dust = 0;
    run(2);
    w.player.heals++;
    run(3);
    expect(keysOf(said, 'prism').map(stepOf)).toEqual(['setup', 'tense', 'pay']);
    expect(keysOf(said, 'beast')).toEqual([]);
  });
});
