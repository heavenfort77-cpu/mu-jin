import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { expect, test } from '@playwright/test';
import { boot, type W } from './helpers';

type Scene = 'reference' | 'stress' | 'mu' | 'warden' | 'mu4' | 'rush' | 'prism';
type Snap = { p95: number; worst: number; frames: number; long: number; heapGrowthMb: number; heapMb: number; calls: number; fps: number; emaFps: number };
type Sample = { scene: Scene; round: number; fps: number; offFps: number; ratio: number; pairs: string; p95: number; worst: number; long: number; heapGrowthMb: number; calls: number; frames: number; sfx: number; audio: string; proof: boolean; proofLine: string };

// Batch 31: the fps gate swung 0.81-1.14 against the blank page on unchanged stress code
// (runs 49016212823 to 49019342056). Its fps was a smoothed draw interval (about the last
// 20 draws), and the blank page was timed at another moment: CI run 83 timed a blank page
// alone, never loading the game, and it swung 19.26-37.27 fps over 5.3 minutes (0.52 of
// its best). So the control is now taken at the same moment in the same scene: drawing
// switched off (play, bot and sound go on) and on in alternating 2.5 s windows, 4 pairs
// per sample. fps = drawn frames over each window. Heavy scenes: the arena stress scene
// (kept) and the real heaviest play, the three-phase Mu fight held in phase 3 and the
// Warden fight held in its late mode, a bot playing, sounds on. Waits on game time (18).
const SETTLE_S = 6;
const HALF_S = 2.5;
const PAIRS = 4;
const ROUNDS = 3;
// Batch 68 (owner's call 2026-12-13 19:57: "the perf gate split across 3 parallel runners"):
// in CI each of 3 macOS jobs runs this whole spec with PERF_SHARD=1..3. Every per-sample and
// per-page gate stays here, in every shard. The fps gate moves to scripts/perf-pool.mjs,
// which pools each heavy scene's 9 samples (36 pairs) from the 3 shards' perf-out files,
// threshold unchanged. Without PERF_SHARD (local runs) the fps gate stays here, 3 samples.
const SHARD = process.env.PERF_SHARD ?? '';
// Batch 46: 'mu4', the four-phase Mu (Draft Dash owned) held in phase 4 (Spot Clean rings).
// Batch 54: 'rush', the four-room rush's Mu (T0 kit, no power cords cut: sentinels from phase
// 1), held in its last phase; 'mu' and 'mu4' have all four cords cut (the full-game fights).
// Batch 64: 'prism', the Sunbeam Prism fight in R6 on the desk art, held in phase 2.
const SCENES: Scene[] = ['reference', 'stress', 'mu', 'warden', 'mu4', 'rush', 'prism'];
const HEAVY: Scene[] = ['stress', 'mu', 'warden', 'mu4', 'rush', 'prism'];
// Batch 54: the game's long-frame log ('[long-frame]' console lines, frames over
// CONFIG.perf.logFrameMs with the event marks of the 200 ms before), tagged with the window.
let label = 'boot';
const longLines: string[] = [];
// Perf ladder 6: frames in which a room screen was first drawn after its bake, with draw ms.
const chunkLines: string[] = [];

async function untilGameTime(page: import('@playwright/test').Page, s: number): Promise<void> {
  const t0 = await page.evaluate(() => (window as unknown as W).__game.gameTime());
  await page.waitForFunction((t) => (window as unknown as W).__game.gameTime() >= t, t0 + s, { timeout: 180_000, polling: 100 });
}

// One window: drawing on or off for HALF_S of game time; the perf meter's soak covers it.
async function window1(page: import('@playwright/test').Page, off: boolean, tag = ''): Promise<Snap> {
  label = `${tag} ${off ? 'off' : 'on'}`;
  await page.evaluate((o) => {
    const g = (window as unknown as W).__game;
    g.perfDrawOff(o);
    g.perfReset();
  }, off);
  await untilGameTime(page, HALF_S);
  return page.evaluate(() => {
    const g = (window as unknown as W).__game;
    g.perfSample();
    return g.perf() as Snap;
  });
}

async function measure(page: import('@playwright/test').Page, scene: Scene, round: number): Promise<Sample> {
  await page.evaluate((s) => {
    const g = (window as unknown as W).__game;
    g.perfDrawOff(false);
    if (s === 'mu' || s === 'warden' || s === 'mu4' || s === 'rush' || s === 'prism') g.perfFight(s);
    else g.setScene(s);
  }, scene);
  label = `r${round} ${scene} settle`;
  await untilGameTime(page, SETTLE_S);
  const a = await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    g.perfSample();
    return { heap: (g.perf() as Snap).heapMb, sfx: g.state().sfxPlayed };
  });
  const on: Snap[] = [];
  const offs: Snap[] = [];
  // Batch 66: pair order alternates (off,on | on,off | ...), so the runner's drift within a
  // sample falls on both sides alike. Runs 85-113: drift vs on/off pair ratio corr 0.51.
  for (let i = 0; i < PAIRS; i++) {
    if (i % 2 === 0) {
      offs.push(await window1(page, true, `r${round} ${scene}`));
      on.push(await window1(page, false, `r${round} ${scene}`));
    } else {
      on.push(await window1(page, false, `r${round} ${scene}`));
      offs.push(await window1(page, true, `r${round} ${scene}`));
    }
  }
  const b = await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    g.perfSample();
    return { heap: (g.perf() as Snap).heapMb, st: g.state() };
  });
  const f = b.st.fight;
  // Proof the heavy fights were really played: in the last phase, the fight on, no deaths.
  const proof =
    scene === 'rush' ? f.muOn && f.muPhase === f.muPhases && f.muPhases === 2 && f.deaths === 0 && f.botSteps > 0
    : scene === 'mu' ? f.muOn && f.muPhase === f.muPhases && f.muPhases === 3 && f.deaths === 0 && f.botSteps > 0
    : scene === 'mu4' ? f.muOn && f.muPhase === f.muPhases && f.muPhases === 4 && f.deaths === 0 && f.botSteps > 0
    : scene === 'warden' ? f.wardenOn && f.deaths === 0 && f.botSteps > 0
    : scene === 'prism' ? f.prismOn && f.deaths === 0 && f.botSteps > 0
    : true;
  const proofLine = scene === 'mu' || scene === 'mu4' || scene === 'rush' ? `muOn=${f.muOn} phase=${f.muPhase}/${f.muPhases} heat=${f.muHeat.toFixed(1)} spots=${f.muSpots} deaths=${f.deaths}` : scene === 'warden' ? `wardenOn=${f.wardenOn} hp=${f.wardenHp.toFixed(0)} deaths=${f.deaths}` : scene === 'prism' ? `prismOn=${f.prismOn} hp=${f.prismHp.toFixed(0)} deaths=${f.deaths}` : '';
  const mean = (xs: number[]) => xs.reduce((x, y) => x + y, 0) / xs.length;
  const fps = mean(on.map((x) => x.fps));
  const offFps = mean(offs.map((x) => x.fps));
  return {
    scene,
    round,
    fps,
    offFps,
    ratio: fps / offFps,
    pairs: on.map((x, i) => `${offs[i]!.fps.toFixed(1)}/${x.fps.toFixed(1)}`).join(' '),
    p95: Math.max(...on.map((x) => x.p95)),
    worst: Math.max(...on.map((x) => x.worst)),
    long: on.reduce((x, y) => x + y.long, 0),
    heapGrowthMb: b.heap - a.heap,
    calls: Math.max(...on.map((x) => x.calls)),
    frames: on.reduce((x, y) => x + y.frames, 0),
    sfx: b.st.sfxPlayed - a.sfx,
    audio: b.st.audioCtx,
    proof,
    proofLine,
  };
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

// Perf ladder 3: the same count on a page that draws a full
// canvas every frame. Ladder 2: a headed page that draws nothing ran at 40 fps and one that
// draws ran at 60.0, so a page with nothing to draw may not show the runner's frame rate.
async function drawnFps(page: import('@playwright/test').Page): Promise<number> {
  await page.goto('about:blank');
  return page.evaluate(
    () =>
      new Promise<number>((res) => {
        const cv = document.createElement('canvas');
        cv.width = 1600;
        cv.height = 900;
        cv.style.cssText = 'position:fixed;left:0;top:0';
        document.body.appendChild(cv);
        const g = cv.getContext('2d', { alpha: false })!;
        let n = 0;
        let t0 = 0;
        const f = (t: number) => {
          g.fillStyle = n % 2 ? '#201814' : '#221a16';
          g.fillRect(0, 0, 1600, 900);
          g.fillStyle = '#a08060';
          g.fillRect((n * 7) % 1560, 400, 40, 40);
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

test('perf gate: real heaviest fights and stress, drawing on vs off at the same moment, interleaved rounds', async ({ page }) => {
  // Perf ladder 5 (CI run 171). The job's own setup (npm ci, build, browser download) leaves the
  // 3-CPU runner with a 1-minute load average of 48-84 when the test begins, and it takes minutes
  // to fall. The shard that started at once (load 84) logged frames of 31.8 and 39.4 ms in round 1
  // and failed; the two that first waited for a quiet machine (135 s and 361 s) had no FAIL line,
  // worst frame 0.3-7.4 ms, in the same first use of every scene. So the test waits until the
  // load average is under 3, at most 6 minutes. No gate or limit changes.
  const loadStart = loadavg()[0]!;
  const waitT0 = Date.now();
  if (SHARD !== '') {
    while (loadavg()[0]! >= 3 && Date.now() - waitT0 < 360_000) await new Promise((ok) => setTimeout(ok, 5_000));
  }
  console.log(`PERFRUN load at start=${loadStart.toFixed(1)} waited=${((Date.now() - waitT0) / 1000).toFixed(0)}s now=${loadavg()[0]!.toFixed(1)}`);
  const blankBefore = await blankFps(page);
  const drawnBefore = await drawnFps(page);
  page.on('console', (m) => {
    const t = m.text();
    if (t.startsWith('[long-frame]')) longLines.push(`${label}: ${t.slice(13)}`);
    if (t.startsWith('[chunk-first]')) chunkLines.push(`${label}: ${t.slice(14)}`);
  });
  // Perf ladder 6: shard 1 runs with the room-screen priming off (the control), 2 and 3 with it on.
  const primeOff = SHARD === '1';
  await boot(page, '?tier=desktop&pr=1.5&perf=1' + (primeOff ? '&prime=0' : ''));
  // Perf ladder 4 (measurement): a second thread that only waits. A worker's 4 ms timer chain
  // reports every gap over 20 ms with its wall-clock time. A long frame with a worker gap at
  // the same time means the whole machine stalled; one without means the page's main thread
  // was busy (our code or the browser's own work on it).
  await page.evaluate(() => {
    const src = 'let p=Date.now();const f=()=>{const n=Date.now();if(n-p>20)postMessage([n,n-p]);p=n;setTimeout(f,0)};f();';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const gaps: number[][] = [];
    w.onmessage = (e) => gaps.push(e.data as number[]);
    (window as unknown as { __stall: number[][] }).__stall = gaps;
  });
  const gpu = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl');
    const ext = c?.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(c!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  const software = /swiftshader|llvmpipe|software/i.test(gpu);
  const s0 = await page.evaluate(() => (window as unknown as W).__game.state());
  const samples: Sample[] = [];
  for (let r = 1; r <= ROUNDS; r++) {
    for (const sc of SCENES) {
      const l0 = loadavg()[0]!;
      samples.push(await measure(page, sc, r));
      // Perf ladder 5 (measurement): the machine's 1-minute load average around each sample.
      console.log(`PERFRUN load r${r} ${sc} before=${l0.toFixed(1)} after=${loadavg()[0]!.toFixed(1)}`);
    }
  }
  const s1 = await page.evaluate(() => (window as unknown as W).__game.state());
  const stallGaps = await page.evaluate(() => (window as unknown as { __stall: number[][] }).__stall);
  const blankAfter = await blankFps(page);
  const drawnAfter = await drawnFps(page);
  console.log(`PERFRUN control drawn-page fps before=${drawnBefore.toFixed(2)} after=${drawnAfter.toFixed(2)} (the runner-cap gate, ladder 4)`);
  const ctrl = median([blankBefore, blankAfter]);

  const f = (x: number) => x.toFixed(2);
  console.log(`PERFRUN control blank-page fps before=${f(blankBefore)} after=${f(blankAfter)} median=${f(ctrl)}`);
  console.log(`PERFRUN gpu="${gpu}" software=${software} rung=${s0.rung} pr=${s0.pixelRatio}`);
  // Batch 32: the sound bank's state after boot and after the last sample (run 86 played none).
  console.log(`PERFRUN sound boot: ready=${s0.sfxReady} warmWait=${f(s0.warmWaitMs)}ms build=${f(s0.sfxBuildMs)}ms maxStep=${f(s0.sfxBuildMaxStepMs)}ms played=${s0.sfxPlayed} ctx=${s0.audioCtx} | end: ready=${s1.sfxReady} build=${f(s1.sfxBuildMs)}ms played=${s1.sfxPlayed} ctx=${s1.audioCtx}`);
  // Batch 57: proof the warm draw ran under the loading card, and what it cost there.
  console.log(`PERFRUN warm draw under the card: world=${f(s0.warmWorldMs)}ms coldOpen=${f(s0.warmColdMs)}ms text=${f(s0.warmTextMs)}ms`);
  console.log(`PERFRUN gpu rehearsal under the card: entries=${s0.warmGpuEntries} steps=${s0.warmGpuSteps} draws=${s0.warmGpuDraws} flushes=${s0.warmGpuFlushes} captions=${s0.warmGpuCaptions} time=${f(s0.warmGpuMs)}ms (rehearsal ${f(s0.warmGpuRunMs)}ms, settle longest frame ${f(s0.warmGpuSettleMaxMs)}ms) capped=${s0.warmGpuCapped} sounds=${s0.warmGpuSfx}`);
  for (const x of samples) {
    console.log(
      `PERFRUN r${x.round} ${x.scene} fps on=${f(x.fps)} off=${f(x.offFps)} ratio=${f(x.ratio)} pairs(off/on)=${x.pairs} p95=${f(x.p95)}ms worst=${f(x.worst)}ms long=${x.long} heap+=${f(x.heapGrowthMb)}MB calls=${x.calls} frames=${x.frames} sfx=${x.sfx} audio=${x.audio} ${x.proofLine}`,
    );
  }
  for (const sc of SCENES) {
    const r = samples.filter((x) => x.scene === sc).map((x) => x.ratio);
    console.log(`PERFRUN spread ${sc} on/off ratio ${f(Math.min(...r))}-${f(Math.max(...r))}`);
  }

  // p95, worst and heap: every sample of every heavy scene must pass.
  const heavy = samples.filter((x) => HEAVY.includes(x.scene));
  const fights = samples.filter((x) => x.scene === 'mu' || x.scene === 'warden' || x.scene === 'mu4' || x.scene === 'prism');
  const all = (n: string, ok: (x: Sample) => boolean): [string, boolean] => {
    const bad = heavy.filter((x) => !ok(x)).map((x) => `r${x.round} ${x.scene}`);
    return [`${n} (every heavy sample${bad.length ? '; fails: ' + bad.join(', ') : ''})`, bad.length === 0];
  };
  const gates: [string, boolean][] = [
    all('p95 <= 10ms', (x) => x.p95 <= 10),
    all('worst <= 25ms', (x) => x.worst <= 25),
    all('heap flat <= 2MB', (x) => x.heapGrowthMb <= 2),
    // fps per heavy scene over its 3 samples pooled (12 on/off pairs, 60 s): one 2.5 s pair
    // swings 0.77-1.25 on this runner and a 20 s sample of the 4-call reference 0.97-1.03
    // (CI run 84), finer than 0.95 can resolve per sample. Chosen after run 84; first
    // judged on the next run.
    ...(SHARD !== '' ? ([] as Scene[]) : HEAVY).map((sc): [string, boolean] => {
      const xs = samples.filter((x) => x.scene === sc);
      const on = xs.reduce((a, x) => a + x.fps, 0) / xs.length;
      const off = xs.reduce((a, x) => a + x.offFps, 0) / xs.length;
      return [`fps >= 58, or >= 95% of the same moments with drawing off (${sc}, ${xs.length} samples pooled: ${f(on)}/${f(off)} = ${f(on / off)})`, software || on >= 58 || on / off >= 0.95];
    }),
    [`fights played: last phase, fight on, no deaths (${fights.filter((x) => x.proof).length} of ${fights.length})`, fights.every((x) => x.proof)],
    [`sounds on in the fights: audio running and sounds played (${fights.filter((x) => x.audio === 'running' && x.sfx > 0).length} of ${fights.length})`, fights.every((x) => x.audio === 'running' && x.sfx > 0)],
    ['warm draw ran under the loading card (world, cold open and text)', s0.warmWorldMs > 0 && s0.warmColdMs > 0 && s0.warmTextMs > 0],
    // Batch 69d: every fight set and every room rehearsed (17 entries), drawn, silent, not capped.
    ['gpu rehearsal ran in full under the loading card (17 entries, draws counted and sent to the GPU, silent, not capped)', s0.warmGpuEntries === 17 && s0.warmGpuDraws > 0 && s0.warmGpuFlushes === s0.warmGpuDraws && s0.warmGpuCaptions && s0.warmGpuSfx === 0 && !s0.warmGpuCapped],
    // Batch 57: settle windows count too (run 103's first world frame, 162.3 ms, was in one).
    [`no frame over 25 ms after boot, settle windows included (${longLines.filter((l) => !l.startsWith('boot')).length} logged)`, longLines.every((l) => l.startsWith('boot'))],
    // Perf ladders 2 and 3 (CI runs 168, 169): a page that draws nothing ran at 40-50 fps in a
    // headed window that drew a canvas at 60.0, so the blank page did not show the runner's
    // frame rate. The control is now a page that draws a full canvas each frame; same limit.
    [`drawn-page control >= 58 fps (runner not capped; before ${drawnBefore.toFixed(1)}, after ${drawnAfter.toFixed(1)})`, Math.min(drawnBefore, drawnAfter) >= 58],
    ['real GPU', !software],
  ];
  // Ladder 4 result (CI run 170): the worker's timer chain reported about 11,400 gaps over
  // 20 ms per shard (23 a second), so it is not an idle clock on this runner and cannot say
  // whether a long frame was a whole-machine stall. Its count is logged; nothing is read from it.
  console.log(`PERFRUN stallwatch (not a valid control, see ladder 4): worker gaps over 20 ms: ${stallGaps.length} (longest ${stallGaps.reduce((m, g) => Math.max(m, g[1]!), 0)} ms)`);
  const cms = chunkLines.map((l) => Number(/draw=([\d.]+)ms/.exec(l)?.[1] ?? 0)).sort((x, y) => x - y);
  console.log(`PERFRUN chunkfirst priming ${primeOff ? 'OFF (control)' : 'on'}: ${chunkLines.length} frames first drew a room screen in play; draw ms median=${cms.length ? cms[cms.length >> 1]!.toFixed(1) : '-'} max=${cms.length ? cms[cms.length - 1]!.toFixed(1) : '-'} over10=${cms.filter((v) => v > 10).length} over25=${cms.filter((v) => v > 25).length}`);
  for (const l of chunkLines.slice(0, 40)) console.log(`PERFRUN chunkfirst ${l}`);
  for (const l of longLines.slice(0, 60)) console.log(`PERFRUN longframe ${l}`);
  console.log(`PERFRUN longframes total ${longLines.length} (marks: 1 sentinel, 2xx Mu move xx, 3 mite, 4 sound, 5 speech, 7 clip file arrived; batch 63: steps, step ms (bot, world, post, sound, rest), draw ms, worldDraws, clips fetched)`);
  if (SHARD !== '') {
    // The pooling job's input: every heavy sample's on and off fps, and whether the GPU was real.
    const out = { shard: Number(SHARD), rounds: ROUNDS, software, scenes: Object.fromEntries(HEAVY.map((sc) => [sc, samples.filter((x) => x.scene === sc).map((x) => ({ round: x.round, on: x.fps, off: x.offFps }))])) };
    mkdirSync('perf-out', { recursive: true });
    writeFileSync(`perf-out/shard-${SHARD}.json`, JSON.stringify(out));
    for (const sc of HEAVY) {
      const xs = samples.filter((x) => x.scene === sc);
      const on = xs.reduce((a, x) => a + x.fps, 0) / xs.length;
      const off = xs.reduce((a, x) => a + x.offFps, 0) / xs.length;
      console.log(`PERFRUN shard ${SHARD} fps ${sc} ${xs.length} samples: ${f(on)}/${f(off)} = ${f(on / off)} (gated pooled over 3 shards by perf-pool)`);
    }
  }
  for (const [n, ok] of gates) console.log(`GATE ${ok ? 'PASS' : 'FAIL'} ${n}`);
  expect(gates.filter((g) => !g[1]).map((g) => g[0])).toEqual([]);
});
