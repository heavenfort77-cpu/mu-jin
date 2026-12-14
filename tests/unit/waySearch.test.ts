import { appendFileSync, writeFileSync } from 'fs';
import { describe, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { AVERAGE, Build, BUILD_NAMES, EXPERT, inMuFight, muFight3, NOVICE, step, STRAT0, type Skill, type Strat } from './bots';

// Batch 128: the strategy search per Way. A player of each Way and skill tunes a plan the way
// the batch 53 runner does: the climb to the deck (Strat.climb), the Mage's Static farm
// (Strat.farm) and the bot's other knobs, in the full-game fight (four phases, all cords cut,
// as t2sweep; PHASES=3: the three-phase fight of t1sweep, no Dash). Each candidate plays TUNE starts; the best few by wins, then mean time, play
// VALID fresh starts they were not chosen on, and the best of those is the Way's plan
// (bots.ts WAY_STRAT, WAY_STRAT3). A tool, not a gate: run with WAYSEARCH=1; writes LOG.
const HZ = CONFIG.loop.stepHz;
const TUNE = Number(process.env.TUNE ?? 6);
const VALID = Number(process.env.VALID ?? 10);
const TRIES = Number(process.env.TRIES ?? 16);
const TOP = 3;
const FOUR = (process.env.PHASES ?? '4') !== '3';
// BUCK: CONFIG.mu.deckBuckS for the search (unset: as in CONFIG).
const BUCK = process.env.BUCK;
const LOG = `/tmp/waysearch${FOUR ? '' : '3'}${BUCK !== undefined ? '_b' + BUCK : ''}.log`;
const SKILLS: [string, Skill][] = [
  ['expert', EXPERT],
  ['average', AVERAGE],
  ['novice', NOVICE],
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const pick = (r: () => number, a: number, b: number): number => Math.round(a + (b - a) * r());

interface Score { wins: number; s: number }
function play(build: number, sk: Skill, st: Strat, starts: number, offset: number, stride: number): Score {
  const r: Score = { wins: 0, s: 0 };
  for (let v = 0; v < starts; v++) {
    const { w, inp } = inMuFight(true, build, FOUR);
    for (let i = 0; i < offset + v * stride; i++) step(w, inp, [], 0);
    const t = muFight3(w, inp, 900, { react: sk.react, heal: true }, st);
    if (w.mu.overheated) r.wins++;
    r.s += t / HZ / starts;
  }
  return r;
}
const better = (a: Score, b: Score): number => b.wins - a.wins || a.s - b.s;

describe.skipIf(!process.env.WAYSEARCH)('strategy search per Way (batch 128)', () => {
  it('search, then validate on fresh starts', () => {
    if (BUCK !== undefined) (CONFIG.mu as { deckBuckS: number }).deckBuckS = Number(BUCK);
    writeFileSync(LOG, `WAYSEARCH buck ${CONFIG.mu.deckBuckS} s, phases ${FOUR ? 4 : 3}, tune ${TUNE}, valid ${VALID}, knob sets ${TRIES + 1}\n`);
    const only = process.env.BUILDS ? process.env.BUILDS.split(',').map(Number) : null;
    // The same knob sets for every Way and skill, so the plans differ only by what wins.
    const r = rng(128);
    const knobs: Strat[] = [STRAT0];
    for (let k = 0; k < TRIES; k++) {
      knobs.push({
        ...STRAT0,
        dashJumpPx: pick(r, 150, 320),
        closePx: pick(r, 10, 80),
        slashGap: pick(r, 12, 30),
        mobGap: pick(r, 12, 30),
        keepPx: pick(r, 80, 260),
        healWisps: pick(r, 4, 16),
        healFarPx: pick(r, 200, 500),
        lensRange: pick(r, 120, 320),
        mites: r() < 0.5 ? 0 : 1,
      });
    }
    // The three-phase sweep fights only the T1 Ways.
    const ways = FOUR ? [Build.Needle, Build.Knight, Build.Rogue, Build.Mix, Build.Mage, Build.Archer] : [Build.Needle, Build.Knight, Build.Rogue, Build.Mix];
    for (const b of ways) {
      if (only !== null && !only.includes(b)) continue;
      for (const [name, sk] of SKILLS) {
        // Batch 132: SKILL=<name> searches one skill only.
        if (process.env.SKILL && process.env.SKILL !== name) continue;
        const tried: { st: Strat; tune: Score }[] = [];
        for (const climb of [0, 1]) {
          for (const farm of b === Build.Mage ? [0, 1] : [0]) {
            for (const kn of knobs) {
              const st = { ...kn, climb, farm };
              tried.push({ st, tune: play(b, sk, st, TUNE, 0, 3) });
            }
          }
        }
        tried.sort((x, y) => better(x.tune, y.tune));
        const floor = play(b, sk, STRAT0, VALID, 1, 5);
        const valid = tried.slice(0, TOP).map((t) => ({ ...t, valid: play(b, sk, t.st, VALID, 1, 5) }));
        valid.sort((x, y) => better(x.valid, y.valid));
        const lines = [`${BUILD_NAMES[b]} ${name}: STRAT0 fresh ${floor.wins}/${VALID} ${floor.s.toFixed(1)} s`];
        for (const t of valid) lines.push(`  tune ${t.tune.wins}/${TUNE} ${t.tune.s.toFixed(1)} s -> fresh ${t.valid.wins}/${VALID} ${t.valid.s.toFixed(1)} s ${JSON.stringify(t.st)}`);
        appendFileSync(LOG, lines.join('\n') + '\n');
      }
    }
  }, 7200000);
});
