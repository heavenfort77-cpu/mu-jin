import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { FLEA_TEST, R12, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, Build, BUILD_NAMES, EXPERT, fleaBot, NOVICE, roachBot, wearBuild, type Skill } from './bots';

// Batch 52: the T3 bot sweep, the new enemies against every build. The T3 bosses are the T2
// ones (the Prism, the four-phase Mu; t2sweep.test.ts; the Mu fight's sentinels are switched
// off). Each build at three reaction speeds, STARTS starts 7 px apart, one attempt each:
// - a flea nest: R11's four fleas on a flat floor (the flea bot does not jump brick beds);
// - R12 itself: its two Roach Sentinels among the paper, mites cleared.
// Result: clears out of STARTS, total hits taken.
const HZ = CONFIG.loop.stepHz;
const STARTS = 5;
const NEST: RoomDef = { ...FLEA_TEST, fleas: Float32Array.of(390, FLEA_TEST.floorY, 820, FLEA_TEST.floorY, 1380, FLEA_TEST.floorY, 1560, FLEA_TEST.floorY) };
const SKILLS: [string, Skill][] = [
  ['expert', EXPERT],
  ['average', AVERAGE],
  ['novice', NOVICE],
];
const BUILDS = [Build.Needle, Build.Knight, Build.Rogue, Build.Mix, Build.Mage, Build.Archer];

function arm(build: number): World {
  const w = new World();
  w.gains.fill(0);
  for (const g of [Gain.Cling, Gain.WardenDone, Gain.Compress, Gain.Dash]) w.gains[g] = 1;
  w.applyGains();
  wearBuild(w, build);
  return w;
}
function run(kind: 'fleas' | 'roaches', build: number, sk: Skill): { wins: number; hits: number; s: number } {
  let wins = 0;
  let hits = 0;
  let s = 0;
  for (let v = 0; v < STARTS; v++) {
    const w = arm(build);
    const inp = new Input();
    let r: { s: number; hits: number; won: boolean };
    if (kind === 'fleas') {
      w.enter(NEST, 200 + v * 7);
      r = fleaBot(w, inp, sk, 120);
    } else {
      w.enter(R12, 700 + v * 7);
      w.mites.pool.releaseAll();
      r = roachBot(w, inp, sk, 120);
    }
    if (r.won) wins++;
    hits += r.hits;
    s += r.s / STARTS;
  }
  return { wins, hits, s };
}

// Baselines (batch 52), clears of 5: expert, average, novice. A change either way fails here.
// The roach bot is weak among R12's paper: clears take 90-120 s of 120 and the expert loses
// where slower profiles win (a bot artifact, not a balance reading; open item).
const FLEA_WINS: Record<string, number[]> = {
  'needle-only': [5, 5, 5],
  knight: [5, 5, 5],
  rogue: [5, 5, 5],
  mix: [5, 5, 5],
  mage: [5, 5, 5],
  archer: [5, 5, 5],
};
// Batch 115 (the Roach at about 95 long, its reach scaled): every profile of every build wins
// 5 of 5 (the novice used to lose with four builds).
const ROACH_WINS: Record<string, number[]> = {
  'needle-only': [5, 5, 5],
  knight: [5, 5, 5],
  rogue: [5, 5, 5],
  mix: [5, 5, 5],
  mage: [5, 5, 5],
  archer: [5, 5, 5],
};

describe('T3 bot sweep (batch 52)', () => {
  for (const [kind, base] of [['fleas', FLEA_WINS], ['roaches', ROACH_WINS]] as const) {
    for (const b of BUILDS) {
      it(`${kind}: ${BUILD_NAMES[b]}`, () => {
        const wins: number[] = [];
        const out: string[] = [];
        for (const [name, sk] of SKILLS) {
          const r = run(kind, b, sk);
          wins.push(r.wins);
          out.push(`${name} ${r.wins}/${STARTS}, mean ${r.s.toFixed(1)} s, hits ${r.hits}`);
        }
        console.log(`SWEEP ${kind} ${BUILD_NAMES[b]}: ${out.join(' | ')}`);
        expect(wins).toEqual(base[BUILD_NAMES[b]!]);
      });
    }
  }
});
void HZ;
