import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { Way } from '../../src/game/gear';
import { R6, R6_ARENA_X } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, Build, BUILD_NAMES, EXPERT, inMuFight, muFight3, NOVICE, prismFight, step, WAY_STRAT, wearBuild, type Skill } from './bots';

// Batch 46: the T2 bot sweep. Each build at three reaction speeds against the T2 bosses, from
// the arena door, in STARTS runs that begin a few steps apart (one run per profile flipped
// between win and loss with any small change: the fights are chaotic, so a single run is not
// a measurement). Each run is one attempt; the result is wins out of STARTS. The Prism meets
// the builds a player can have before it (the Mage pieces lie past it in R9, the Archer's in
// its arena and R10); the four-phase Mu meets all six. The bots only slash (the Lens from
// range), jump, fold, dash through Mu's rings and heal: no blink, Chain arc, Focus beam or
// charge, and they read positions, so reaction speed changes little.
const HZ = CONFIG.loop.stepHz;
const STARTS = 5;
const OFFSET = 7;
const SKILLS: [string, Skill][] = [
  ['expert', EXPERT],
  ['average', AVERAGE],
  ['novice', NOVICE],
];
interface Row { wins: number; s: number; hits: number; ringHits: number; minTell: number }

function prism(build: number, sk: Skill): Row {
  const r: Row = { wins: 0, s: 0, hits: 0, ringHits: 0, minTell: 99 };
  for (let v = 0; v < STARTS; v++) {
    const w = new World();
    w.gains.fill(0);
    w.gains[Gain.Cling] = 1;
    w.gains[Gain.WardenDone] = 1;
    w.applyGains();
    wearBuild(w, build);
    w.enter(R6, R6_ARENA_X - 100 - v * OFFSET);
    w.fish.pool.releaseAll();
    const inp = new Input();
    for (let i = 0; i < 300 && !w.prism.fightOn; i++) step(w, inp, [], 1);
    const f = prismFight(w, inp, sk);
    if (f.won) r.wins++;
    r.s += f.s / STARTS;
    r.hits += f.hits;
    r.minTell = Math.min(r.minTell, w.prism.minTellSeen / HZ);
  }
  return r;
}
function mu(build: number, sk: Skill, si: number): Row {
  const r: Row = { wins: 0, s: 0, hits: 0, ringHits: 0, minTell: 99 };
  for (let v = 0; v < STARTS; v++) {
    const { w, inp } = inMuFight(true, build, true);
    expect(w.mu.phases).toBe(4);
    if (build === Build.Mage) expect(w.gear.pieces(Way.Mage, w.gains, true)).toBe(5);
    if (build === Build.Archer) expect(w.gear.pieces(Way.Archer, w.gains, true)).toBe(5);
    for (let i = 0; i < v * OFFSET; i++) step(w, inp, [], 0);
    // Batch 128: each Way plays its searched plan for this skill (bots.ts WAY_STRAT).
    const t = muFight3(w, inp, 900, { react: sk.react, heal: true }, WAY_STRAT[build]![si]!);
    if (w.mu.overheated) r.wins++;
    r.s += t / HZ / STARTS;
    r.hits += w.player.hurts;
    r.ringHits += w.mu.ringHits;
    r.minTell = Math.min(r.minTell, w.mu.minTellSeen / HZ);
  }
  return r;
}

// Baselines (batch 46), wins of 5 per build and skill: expert, average, novice. A change either
// way fails here and goes to the owner with the new numbers.
const PRISM_WINS: Record<string, number[]> = {
  'needle-only': [5, 5, 5],
  knight: [5, 5, 5],
  rogue: [5, 5, 5],
  mix: [5, 5, 5],
};
// Batch 53: re-measured after the bot began seeing Mu's dash `react` steps late (it was flat
// across skills): 54 of 90 (was 47). Identical with CONFIG.mu.cordsOn false, so a bot change;
// the full-game fight (all four cords cut) is the batch 46 fight.
// Batch 128: each Way plays its searched plan (bots.ts WAY_STRAT), turret double only at the
// dock (option B): every profile wins 5 of 5. Mean s, expert / average / novice: Needle-only
// 122 / 132 / 123, Knight 78 / 79 / 109, Rogue and Mix 82 / 107 / 107, Mage 55 / 55 / 59,
// Archer 76 / 76 / 78.
const MU4_WINS: Record<string, number[]> = {
  'needle-only': [5, 5, 5],
  knight: [5, 5, 5],
  rogue: [5, 5, 5],
  mix: [5, 5, 5],
  mage: [5, 5, 5],
  archer: [5, 5, 5],
};
// Batch 128, decision 24 (the band): a pure Way's mean fight time is at most BAND x the Mix's
// at the same skill. Needle-only is exempt (decision 23: the hard run).
const BAND = 1.25;
const means: Record<string, number[]> = {};
const out: string[] = [];

describe('T2 bot sweep (batch 46)', () => {
  for (const b of [Build.Needle, Build.Knight, Build.Rogue, Build.Mix]) {
    it(`Prism: ${BUILD_NAMES[b]}`, () => {
      const wins: number[] = [];
      for (const [name, sk] of SKILLS) {
        const r = prism(b, sk);
        wins.push(r.wins);
        out.push(`prism ${BUILD_NAMES[b]} ${name}: ${r.wins}/${STARTS}, mean ${r.s.toFixed(1)} s, hits ${r.hits}`);
        expect(r.minTell).toBeGreaterThanOrEqual(0.4);
      }
      console.log('SWEEP ' + out.splice(0).join(' | '));
      expect(wins).toEqual(PRISM_WINS[BUILD_NAMES[b]!]);
    });
  }
  for (const b of [Build.Needle, Build.Knight, Build.Rogue, Build.Mix, Build.Mage, Build.Archer]) {
    it(`Mu four phases: ${BUILD_NAMES[b]}`, () => {
      const wins: number[] = [];
      for (const [si, [name, sk]] of SKILLS.entries()) {
        const r = mu(b, sk, si);
        wins.push(r.wins);
        (means[BUILD_NAMES[b]!] ??= []).push(r.s);
        out.push(`mu4 ${BUILD_NAMES[b]} ${name}: ${r.wins}/${STARTS}, mean ${r.s.toFixed(1)} s, hits ${r.hits}, ring hits ${r.ringHits}`);
        expect(r.minTell).toBeGreaterThanOrEqual(0.4);
      }
      console.log('SWEEP ' + out.splice(0).join(' | '));
      expect(wins).toEqual(MU4_WINS[BUILD_NAMES[b]!]);
    });
  }
  it('Mu four phases: each pure Way within the band of the Mix (decision 24)', () => {
    const mix = means['mix']!;
    expect(mix.length).toBe(SKILLS.length);
    for (const way of ['knight', 'rogue', 'mage', 'archer']) {
      const m = means[way]!;
      expect(m.length).toBe(SKILLS.length);
      const over = m.map((s, i) => (s > BAND * mix[i]! ? `${way} ${SKILLS[i]![0]} ${(s / mix[i]!).toFixed(2)}x` : '')).filter((x) => x !== '');
      expect(over).toEqual([]);
    }
  });
});
