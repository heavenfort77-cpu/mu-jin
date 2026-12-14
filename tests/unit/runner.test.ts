import { describe, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Build, BUILD_NAMES, EXPERT, inMuFight, muFight3, step, STRAT0, wearBuild, type Strat } from './bots';

// Batch 53: a speedrunner's way at the rush. Runners exploit the boss's AI, tune one strategy
// over many attempts and choose the loadout. Here: a random search over the Mu bot's strategy
// knobs (Strat) at expert reaction with heals, per T0 build, scored on TUNE starts; the best
// few are then played on fresh starts (VALID) they were not chosen on, so luck in the choice
// does not count. A tool, not a gate: run with RUNNER=1.
const HZ = CONFIG.loop.stepHz;
const TUNE = 20;
const VALID = Number(process.env.VALID ?? 60);
const TRIES = Number(process.env.TRIES ?? 48);
const CUT = Number(process.env.CUT ?? 0);

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const pick = (r: () => number, a: number, b: number): number => Math.round(a + (b - a) * r());

function play(build: number, st: Strat, starts: number, offset: number, stride: number): number {
  let wins = 0;
  for (let v = 0; v < starts; v++) {
    const { w, inp } = inMuFight(false, -1, false, CUT);
    wearBuild(w, build);
    for (let i = 0; i < offset + v * stride; i++) step(w, inp, [], 0);
    muFight3(w, inp, 1500, { react: EXPERT.react, heal: true }, st);
    if (w.mu.overheated) wins++;
  }
  return wins;
}

describe.skipIf(!process.env.RUNNER)('runner search (batch 53)', () => {
  it('search, then validate on fresh starts', () => {
    const r = rng(53);
    const out: string[] = [];
    const only = process.env.BUILDS ? process.env.BUILDS.split(',').map(Number) : null;
    for (const b of [Build.Needle, Build.Knight, Build.Lens]) {
      if (only !== null && !only.includes(b)) continue;
      const tried: { st: Strat; tune: number }[] = [{ st: STRAT0, tune: play(b, STRAT0, TUNE, 0, 3) }];
      for (let k = 0; k < TRIES; k++) {
        const st: Strat = {
          dashJumpPx: pick(r, 150, 320),
          closePx: pick(r, 10, 80),
          slashGap: pick(r, 12, 30),
          mobGap: pick(r, 12, 30),
          roachGap: pick(r, 8, 24),
          keepPx: pick(r, 80, 260),
          healWisps: pick(r, 4, 16),
          healFarPx: pick(r, 200, 500),
          lensRange: pick(r, 120, 320),
          roachExtra: pick(r, 0, 120),
          mites: r() < 0.5 ? 0 : 1,
          block: STRAT0.block,
          blockPx: STRAT0.blockPx,
          bracePx: STRAT0.bracePx,
          climb: STRAT0.climb,
          farm: STRAT0.farm,
        };
        tried.push({ st, tune: play(b, st, TUNE, 0, 3) });
      }
      tried.sort((x, y) => y.tune - x.tune);
      const base = play(b, STRAT0, VALID, 1, 5);
      out.push(`${BUILD_NAMES[b]}: default strategy ${tried.find((x) => x.st === STRAT0)!.tune}/${TUNE} tuning, ${base}/${VALID} fresh`);
      for (const t of tried.slice(0, 3)) {
        const v = play(b, t.st, VALID, 1, 5);
        out.push(`  best tuning ${t.tune}/${TUNE} -> fresh ${v}/${VALID}  ${JSON.stringify(t.st)}`);
      }
    }
    console.log(`RUNNER cords cut ${CUT}, ${TRIES} strategies per build, expert reaction (${(EXPERT.react / HZ).toFixed(2)} s)\n` + out.join('\n'));
  }, 3600000);
});
