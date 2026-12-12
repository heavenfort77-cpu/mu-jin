import { expect, test } from '@playwright/test';
import { boot, type W } from './helpers';

type Scene = 'reference' | 'stress' | 'mu' | 'warden';
type Snap = { p95: number; worst: number; frames: number; long: number; heapGrowthMb: number; calls: number; fps: number; emaFps: number };
type Sample = Snap & { scene: Scene; round: number; rafs: number; skipped: number; sfx: number; audio: string; proof: boolean; proofLine: string };

// Batch 31: the fps gate swung 0.81-1.14 against the blank page on unchanged stress code
// (runs 49016212823 to 49019342056). Cause: the fps read was a smoothed draw interval
// (about the last 20 draws) taken at the window's end, against a blank page timed over
// 600 frames before boot. Now: fps over the whole soak window, the blank page timed before
// and after, and the scenes in interleaved rounds so runner drift hits each one alike.
// Heavy scenes: the arena stress scene (kept) and the real heaviest play, the three-phase
// Mu fight held in phase 3 and the Warden fight held in its late mode, a bot playing and
// sounds on. Settle and window wait on game time (rule 18), not draws or the wall clock.
const SETTLE_S = 6;
const WINDOW_S = 20;
const ROUNDS = 3;
const SCENES: Scene[] = ['reference', 'stress', 'mu', 'warden'];
const HEAVY: Scene[] = ['stress', 'mu', 'warden'];

async function untilGameTime(page: import('@playwright/test').Page, s: number): Promise<void> {
  const t0 = await page.evaluate(() => (window as unknown as W).__game.gameTime());
  await page.waitForFunction((t) => (window as unknown as W).__game.gameTime() >= t, t0 + s, { timeout: 180_000, polling: 250 });
}

async function measure(page: import('@playwright/test').Page, scene: Scene, round: number): Promise<Sample> {
  await page.evaluate((s) => {
    const g = (window as unknown as W).__game;
    if (s === 'mu' || s === 'warden') g.perfFight(s);
    else g.setScene(s);
  }, scene);
  await untilGameTime(page, SETTLE_S);
  await page.evaluate(() => (window as unknown as W).__game.perfReset());
  const a = await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    return { d: g.draws(), r: g.rafTicks(), sfx: g.state().sfxPlayed };
  });
  await untilGameTime(page, WINDOW_S);
  await page.evaluate(() => (window as unknown as W).__game.perfSample());
  const b = await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    return { snap: g.perf() as Snap, d: g.draws(), r: g.rafTicks(), st: g.state() };
  });
  const f = b.st.fight;
  // Proof the heavy fights were really played: in the last phase, the fight on, no deaths.
  const proof =
    scene === 'mu' ? f.muOn && f.muPhase === f.muPhases && f.muPhases === 3 && f.deaths === 0 && f.botSteps > 0
    : scene === 'warden' ? f.wardenOn && f.deaths === 0 && f.botSteps > 0
    : true;
  const proofLine = scene === 'mu' ? `muOn=${f.muOn} phase=${f.muPhase}/${f.muPhases} heat=${f.muHeat.toFixed(1)} deaths=${f.deaths}` : scene === 'warden' ? `wardenOn=${f.wardenOn} hp=${f.wardenHp.toFixed(0)} deaths=${f.deaths}` : '';
  return { ...b.snap, scene, round, rafs: b.r - a.r, skipped: b.r - a.r - (b.d - a.d), sfx: b.st.sfxPlayed - a.sfx, audio: b.st.audioCtx, proof, proofLine };
}

// Blank page counting rAF frames in the same browser: the runner's own frame rate.
async function blankFps(page: import('@playwright/test').Page): Promise<number> {
  await page.goto('about:blank');
  return page.evaluate(
    () =>
      new Promise<number>((res) => {
        let n = 0;
        let t0 = 0;
        const f = (t: number) => {
          if (n === 30) t0 = t;
          if (n === 30 + 600) return res((600 * 1000) / (t - t0));
          n++;
          requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
  );
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

test('perf gate: real heaviest fights and stress vs blank page, interleaved rounds', async ({ page }) => {
  const blankBefore = await blankFps(page);
  await boot(page, '?tier=desktop&pr=1.5&perf=1');
  const gpu = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl');
    const ext = c?.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(c!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  const software = /swiftshader|llvmpipe|software/i.test(gpu);
  const s0 = await page.evaluate(() => (window as unknown as W).__game.state());
  const samples: Sample[] = [];
  for (let r = 1; r <= ROUNDS; r++) for (const sc of SCENES) samples.push(await measure(page, sc, r));
  const blankAfter = await blankFps(page);
  const ctrl = median([blankBefore, blankAfter]);

  const f = (x: number) => x.toFixed(2);
  console.log(`PERFRUN control blank-page fps before=${f(blankBefore)} after=${f(blankAfter)} median=${f(ctrl)}`);
  console.log(`PERFRUN gpu="${gpu}" software=${software} rung=${s0.rung} pr=${s0.pixelRatio}`);
  for (const x of samples) {
    console.log(
      `PERFRUN r${x.round} ${x.scene} fps=${f(x.fps)} (${f(x.fps / ctrl)} of blank) emaFps=${f(x.emaFps)} p95=${f(x.p95)}ms worst=${f(x.worst)}ms long=${x.long} heap+=${f(x.heapGrowthMb)}MB calls=${x.calls} frames=${x.frames} rafs=${x.rafs} skipped=${x.skipped} sfx=${x.sfx} audio=${x.audio} ${x.proofLine}`,
    );
  }
  for (const sc of SCENES) {
    const xs = samples.filter((x) => x.scene === sc);
    const w = xs.map((x) => x.fps / ctrl);
    const e = xs.map((x) => x.emaFps / ctrl);
    console.log(`PERFRUN spread ${sc} window ratio ${f(Math.min(...w))}-${f(Math.max(...w))}, smoothed ratio ${f(Math.min(...e))}-${f(Math.max(...e))}`);
  }

  // Every sample of every heavy scene must pass (no median over samples: a gate per sample).
  const heavy = samples.filter((x) => HEAVY.includes(x.scene));
  const fights = samples.filter((x) => x.scene === 'mu' || x.scene === 'warden');
  const all = (n: string, ok: (x: Sample) => boolean): [string, boolean] => {
    const bad = heavy.filter((x) => !ok(x)).map((x) => `r${x.round} ${x.scene}`);
    return [`${n} (every heavy sample${bad.length ? '; fails: ' + bad.join(', ') : ''})`, bad.length === 0];
  };
  const gates: [string, boolean][] = [
    all('p95 <= 10ms', (x) => x.p95 <= 10),
    all('worst <= 25ms', (x) => x.worst <= 25),
    all('heap flat <= 2MB', (x) => x.heapGrowthMb <= 2),
    all('fps >= 58, or >= 95% of a capped blank-page control', (x) => software || x.fps >= Math.min(58, ctrl * 0.95)),
    [`fights played: last phase, fight on, no deaths (${fights.filter((x) => x.proof).length} of ${fights.length})`, fights.every((x) => x.proof)],
    [`sounds on in the fights: audio running and sounds played (${fights.filter((x) => x.audio === 'running' && x.sfx > 0).length} of ${fights.length})`, fights.every((x) => x.audio === 'running' && x.sfx > 0)],
    ['blank-page control >= 58 fps (runner not capped)', ctrl >= 58],
    ['real GPU', !software],
  ];
  for (const [n, ok] of gates) console.log(`GATE ${ok ? 'PASS' : 'FAIL'} ${n}`);
  expect(gates.filter((g) => !g[1]).map((g) => g[0])).toEqual([]);
});
