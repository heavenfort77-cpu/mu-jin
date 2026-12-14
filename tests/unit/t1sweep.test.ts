import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { AVERAGE, Build, BUILD_NAMES, EXPERT, inMuFight, inR4, Monitor, muFight3, NOVICE, walkIn, WAY_STRAT3, wardenFight, wearBuild, type Skill } from './bots';

// Batch 32: the T1 bot sweep. Each build at three reaction speeds against the T1 bosses,
// fighting from the arena door; a death starts the fight again (up to ATTEMPTS), as a
// player at the nest would. The Warden meets only the builds a player can have before it
// (the Pin and the Rogue pieces come after it). The bots only slash, jump, fold and heal:
// no Shield charge, step-through or Pin Flurry, and no seeking Mu's back for Rogue crits.
const HZ = CONFIG.loop.stepHz;
const ATTEMPTS = 5;
const SKILLS: [string, Skill][] = [
  ['expert', EXPERT],
  ['average', AVERAGE],
  ['novice', NOVICE],
];
interface Row { boss: string; build: string; skill: string; won: boolean; tries: number; s: number; hits: number }
const rows: Row[] = [];

function warden(build: number, sk: Skill): Row & { fails: string[] } {
  let s = 0;
  let hits = 0;
  const fails: string[] = [];
  for (let n = 1; n <= ATTEMPTS; n++) {
    const { w, inp } = inR4();
    wearBuild(w, build);
    walkIn(w, inp);
    const mon = new Monitor();
    const r = wardenFight(w, inp, sk, mon);
    s += r.s;
    hits += r.hits;
    fails.push(...mon.fails);
    if (r.won || !r.died) return { boss: 'warden', build: BUILD_NAMES[build]!, skill: '', won: r.won, tries: n, s, hits, fails };
  }
  return { boss: 'warden', build: BUILD_NAMES[build]!, skill: '', won: false, tries: ATTEMPTS, s, hits, fails };
}
function mu(build: number, sk: Skill, si: number): Row & { minTell: number } {
  let s = 0;
  let hits = 0;
  let minTell = 99;
  for (let n = 1; n <= ATTEMPTS; n++) {
    const { w, inp } = inMuFight(true, build);
    expect(w.mu.phases).toBe(3);
    // Every level heals against Mu (a Mu fight always takes hits); only reaction varies.
    // Batch 128: each Way plays its searched plan for this skill (bots.ts WAY_STRAT3, chosen in
    // this three-phase fight).
    const t = muFight3(w, inp, 900, { react: sk.react, heal: true }, WAY_STRAT3[build]![si]!);
    s += t / HZ;
    hits += w.player.hurts;
    minTell = Math.min(minTell, w.mu.minTellSeen / HZ);
    if (w.mu.overheated || w.player.deaths === 0) return { boss: 'mu3', build: BUILD_NAMES[build]!, skill: '', won: w.mu.overheated, tries: n, s, hits, minTell };
  }
  return { boss: 'mu3', build: BUILD_NAMES[build]!, skill: '', won: false, tries: ATTEMPTS, s, hits, minTell };
}
function log(r: Row) {
  rows.push(r);
  console.log(`SWEEP ${r.boss} ${r.build} ${r.skill}: ${r.won ? 'won' : 'lost'} try ${r.tries}, ${r.s.toFixed(1)} s total, hits ${r.hits}`);
}

describe('T1 bot sweep (batch 32)', () => {
  for (const b of [Build.Needle, Build.Knight]) {
    for (const [name, sk] of SKILLS) {
      it(`Warden: ${BUILD_NAMES[b]} ${name}`, () => {
        const r = warden(b, sk);
        r.skill = name;
        log(r);
        expect(r.fails).toEqual([]);
        // Baseline (batch 32): every profile beats the Warden but the Needle-only novice
        // (0.36 s reaction), who loses all 5 tries; a profile that stops winning fails.
        // Batch 115 (the Warden at 230 tall, his slat a real slat's width): the Needle-only
        // novice wins too, so every profile must win.
        expect(r.won).toBe(true);
        if (sk === EXPERT) expect(r.hits).toBe(0);
      });
    }
  }
  for (const b of [Build.Needle, Build.Knight, Build.Rogue, Build.Mix]) {
    for (const [si, [name, sk]] of SKILLS.entries()) {
      it(`Mu three phases: ${BUILD_NAMES[b]} ${name}`, () => {
        const r = mu(b, sk, si);
        r.skill = name;
        log(r);
        expect(r.minTell).toBeGreaterThanOrEqual(0.4);
        // Baseline (batch 32): every build at every level overheats the three-phase Mu on
        // its first try. Batch 53: the bot now sees Mu's dash `react` steps late (it was
        // flat across skills); the Needle-only average and novice bots then run out of time
        // in all 5 tries. Same numbers with CONFIG.mu.cordsOn false (a bot change, not a
        // game change).
        // Batch 128/130 (each Way plays its searched plan, WAY_STRAT3; turret double only at
        // the dock; deck buck 10 s): every profile overheats it on its first try (Needle-only
        // about 250 s, Rogue and Mix 74 s, Knight 78-102 s).
        expect([r.won, r.tries]).toEqual([true, 1]);
      });
    }
  }
});
