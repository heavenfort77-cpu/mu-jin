import { it } from 'vitest';
import { film, giveArt } from './film';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { R6, R6_ARENA_X } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { Build, EXPERT, Monitor, WAY_STRAT, inMuFight, inR4, muFight3, prismFight, step, walkIn, wardenFight, wearBuild } from '../../tests/unit/bots';
import * as route from '../../tests/unit/route';
import { R, newWalk, t0ToUpperFloor, t1Rooms } from '../../tests/unit/route';
import { hubToR5, ledgeDash, r10Loop, r5ShaftToR6, r6Prism, r9Loop } from '../../tests/unit/routeT2';
import { AVERAGE } from '../../tests/unit/bots';
const OUT = process.env.FILM_OUT ?? '/tmp/film';
const ONLY = (process.env.FILM ?? '').split(',');
const t0 = Date.now();
const done = (name: string, f: { frames: number }, r: unknown) => console.log(`FILM ${name} ${JSON.stringify(r)} frames ${f.frames} after ${((Date.now() - t0) / 1000).toFixed(0)} s`);

it.runIf(ONLY.includes('warden'))('warden, expert', async () => {
  const { w, inp } = inR4();
  await giveArt(w);
  const f = film(w, OUT + '/warden', 2, 4000);
  walkIn(w, inp);
  const r = wardenFight(w, inp, EXPERT, new Monitor());
  f.stop(); done('warden', f, r);
});
it.runIf(ONLY.includes('prism'))('prism, expert, knight', async () => {
  const w = new World();
  w.gains.fill(0); w.gains[Gain.Cling] = 1; w.gains[Gain.WardenDone] = 1; w.applyGains();
  wearBuild(w, Build.Knight);
  w.enter(R6, R6_ARENA_X - 100);
  w.fish.pool.releaseAll();
  await giveArt(w);
  const inp = new Input();
  const f = film(w, OUT + '/prism', 2, 4000);
  for (let i = 0; i < 300 && !w.prism.fightOn; i++) step(w, inp, [], 1);
  const r = prismFight(w, inp, EXPERT);
  f.stop(); done('prism', f, r);
});
it.runIf(ONLY.includes('mu'))('mu, expert, knight, four phases', async () => {
  const { w, inp } = inMuFight(true, Build.Knight, true);
  await giveArt(w);
  const f = film(w, OUT + '/mu', 2, 6000);
  const t = muFight3(w, inp, 400, { react: EXPERT.react, heal: true }, WAY_STRAT[Build.Knight]![0]!);
  f.stop(); done('mu', f, { s: t / 60, hurts: w.player.hurts, won: w.mu.overheated });
});
it.runIf(ONLY.includes('rooms'))('rooms, walked route (T2 rooms)', async () => {
  const w = newWalk();
  t0ToUpperFloor();
  t1Rooms(() => {});
  await giveArt(w);
  const f = film(w, OUT + '/rooms', 2, 6000);
  f.on = true; hubToR5(); r5ShaftToR6();
  f.on = false; r6Prism(AVERAGE);
  f.on = true; r9Loop();
  route.walkTo(65, 60 * 120); route.door(); ledgeDash(); r10Loop();
  f.stop(); done('rooms', f, { t: R.t });
});
