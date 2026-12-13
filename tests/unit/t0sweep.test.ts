import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { R1, R3 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, Build, BUILD_NAMES, EXPERT, hairFight, NOVICE, step, wearBuild, type Skill } from './bots';

// Batch 33: the T0 boss sweep, a bot that can be hurt. Each build a player can have at
// that point (the two goals come in either order, decision 90), at three reaction speeds
// (the bot sees the boss 0.15 / 0.28 / 0.36 s late); every level heals; a death restarts
// the fight, up to ATTEMPTS. Elite: Needle first, or the Knight set after the Matriarch.
// Matriarch: Needle first. Not swept: the Matriarch with the Lens after the Elite (this bot
// fights at melee range; a Lens bot needs its own range play).
const HZ = CONFIG.loop.stepHz;
const ATTEMPTS = 5;
const SKILLS: [string, Skill][] = [
  ['expert', EXPERT],
  ['average', AVERAGE],
  ['novice', NOVICE],
];

function elite(build: number) {
  const w = new World();
  w.gains.fill(0);
  wearBuild(w, build);
  w.enter(R1, R1.nestX);
  w.mites.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 900 && !w.arena.fightOn; i++) step(w, inp, [], 1);
  return { w, inp, boss: () => w.arena.elite, on: () => w.arena.fightOn, left: R1.arenaX, right: R1.w, done: () => w.arena.eliteDone };
}
function matriarch(build: number) {
  const w = new World();
  w.gains.fill(0);
  wearBuild(w, build);
  w.enter(R3, R3.nestX);
  w.mites.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 400 && !w.den.fightOn; i++) step(w, inp, [], 1);
  return { w, inp, boss: () => w.den.boss, on: () => w.den.fightOn, left: R3.denX, right: R3.w - 80, done: () => w.den.done };
}
function sweep(make: typeof elite, build: number, sk: Skill) {
  let s = 0;
  let hits = 0;
  for (let n = 1; n <= ATTEMPTS; n++) {
    const f = make(build);
    expect(f.on()).toBe(true);
    const t = hairFight(f.w, f.inp, f.boss, f.on, f.left, f.right, { react: sk.react, heal: true });
    s += t / HZ;
    hits += f.w.player.hurts;
    if (f.done() || f.w.player.deaths === 0) return { won: f.done(), tries: n, s, hits };
  }
  return { won: false, tries: ATTEMPTS, s, hits };
}

describe('T0 bot sweep (batch 33)', () => {
  const cases: [string, typeof elite, number][] = [
    ['Elite', elite, Build.Needle],
    ['Elite', elite, Build.Knight],
    ['Matriarch', matriarch, Build.Needle],
  ];
  // Baseline (batch 33): every Elite profile wins on try 1; against the Matriarch only the
  // expert Needle profile wins (her phase-1 roll leaves a 5-step jump-and-drift window,
  // owner's call). A profile that wins now and stops winning fails.
  const BASE_WIN = (boss: string, sk: Skill) => boss === 'Elite' || sk === EXPERT;
  for (const [boss, make, b] of cases) {
    for (const [name, sk] of SKILLS) {
      it(`${boss}: ${BUILD_NAMES[b]} ${name}`, () => {
        const r = sweep(make, b, sk);
        console.log(`SWEEP ${boss} ${BUILD_NAMES[b]} ${name}: ${r.won ? 'won' : 'lost'} try ${r.tries}, ${r.s.toFixed(1)} s total, hits ${r.hits}`);
        if (BASE_WIN(boss, sk)) expect(r.won).toBe(true);
      });
    }
  }
});
