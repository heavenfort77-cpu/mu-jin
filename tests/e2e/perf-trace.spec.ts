import { test } from '@playwright/test';
import { boot, type W } from './helpers';

// Batch 69a (measurement only, dispatch only: PERF_TRACE=1, one job per PERF_SHARD).
// Batch 67's trace (run 116) replayed only fresh-page Mu entries and logged 0 long frames,
// while the perf gate logs them in round 1 of real fights (run 117: "r1 mu on" draw 43.1 ms,
// "r1 warden on" draw 36.3 ms, "r1 mu settle" world hits 30.9 ms). That replay was not the
// gate's sequence: no reference/stress-first page, no drawing on/off windows, no Warden,
// mu4, rush or prism. This job now runs the gate's round 1 exactly (same URL, same scene
// order, settle, 4 alternating off/on pairs per scene) and traces each scene, then prints,
// for every frame of 25 ms or more on the game's main thread, what ran inside it: our script,
// garbage collection, compiling, canvas or GPU work, audio, plus the GPU process's main
// thread over the same time. Its own job, so tracing never touches the perf gate's numbers.
// The values below mirror tests/e2e/perf.spec.ts; change both together.
const SETTLE_S = 6;
const HALF_S = 2.5;
const PAIRS = 4;
const SCENES = ['reference', 'stress', 'mu', 'warden', 'mu4', 'rush', 'prism'] as const;
const FIGHTS = new Set<string>(['mu', 'warden', 'mu4', 'rush', 'prism']);
// Pages per job: each replays round 1 in a fresh page (the first play of each fight).
const PAGES = 2;

type Ev = { name: string; cat: string; ph: string; ts: number; dur?: number; pid: number; tid: number; args?: { name?: string } };

const LONG_MS = 25;
const WRAPPERS = new Set(['ThreadControllerImpl::RunTask', 'RunTask', 'FireAnimationFrame', 'TaskQueueManager::ProcessTaskFromWorkQueue', 'MessageLoop::RunTask']);

async function untilGameTime(page: import('@playwright/test').Page, s: number): Promise<void> {
  const t0 = await page.evaluate(() => (window as unknown as W).__game.gameTime());
  await page.waitForFunction((t) => (window as unknown as W).__game.gameTime() >= t, t0 + s, { timeout: 180_000, polling: 100 });
}

function kind(name: string, cat: string): string {
  if (/GC|Scavenge|MarkCompact|Sweep|Marking/i.test(name) || /v8\.gc/.test(cat)) return 'gc';
  if (/Compile|Optimize|Parse|TurboFan|Maglev|Sparkplug|Deoptimize/i.test(name)) return 'compile';
  if (/FunctionCall|EvaluateScript|v8\.callFunction|RunMicrotasks|v8\.run|V8\.Execute/i.test(name)) return 'script';
  if (/Paint|Raster|Composite|Commit|Layout|UpdateLayer|PrePaint|Canvas|GPU|Gpu|Swap|Flush|Skia|Image|Texture|Decode/i.test(name)) return 'draw';
  if (/Audio/i.test(name)) return 'audio';
  return 'other';
}

function threadOf(evs: Ev[], name: string): { pid: number; tid: number }[] {
  return evs.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === name).map((e) => ({ pid: e.pid, tid: e.tid }));
}

function report(tag: string, raw: Buffer): number {
  const evs = (JSON.parse(raw.toString('utf8')) as { traceEvents: Ev[] }).traceEvents;
  // The game's renderer: the CrRendererMain thread with the most animation frames.
  let best = { pid: -1, tid: -1, n: -1 };
  for (const m of threadOf(evs, 'CrRendererMain')) {
    const n = evs.filter((e) => e.pid === m.pid && e.tid === m.tid && e.name === 'FireAnimationFrame').length;
    if (n > best.n) best = { pid: m.pid, tid: m.tid, n };
  }
  const main = evs.filter((e) => e.pid === best.pid && e.tid === best.tid && e.ph === 'X' && typeof e.dur === 'number');
  const gpuIds = threadOf(evs, 'CrGpuMain');
  const gpu = evs.filter((e) => e.ph === 'X' && typeof e.dur === 'number' && gpuIds.some((g) => g.pid === e.pid && g.tid === e.tid));
  const frames = main.filter((e) => e.name === 'FireAnimationFrame');
  const long = frames.filter((e) => e.dur! >= LONG_MS * 1000);
  const t0 = frames.length > 0 ? frames[0]!.ts : 0;
  console.log(`TRACE ${tag} frames=${frames.length} long(>=${LONG_MS}ms)=${long.length} gpuThreadEvents=${gpu.length} (events ${evs.length})`);
  for (const f of long) {
    const end = f.ts + f.dur!;
    const inner = main.filter((e) => e !== f && e.ts >= f.ts && e.ts + e.dur! <= end && !WRAPPERS.has(e.name) && e.dur! >= 1000);
    const byKind: Record<string, number> = {};
    for (const e of inner) {
      const k = kind(e.name, e.cat);
      if (k !== 'script' && k !== 'other') byKind[k] = (byKind[k] ?? 0) + e.dur! / 1000;
    }
    const top = inner
      .sort((a, b) => b.dur! - a.dur!)
      .slice(0, 10)
      .map((e) => `${e.name}[${e.cat}]=${(e.dur! / 1000).toFixed(1)}`)
      .join(' ');
    const g = gpu
      .filter((e) => e.ts < end && e.ts + e.dur! > f.ts && e.dur! >= 2000)
      .sort((a, b) => b.dur! - a.dur!)
      .slice(0, 6)
      .map((e) => `${e.name}=${(e.dur! / 1000).toFixed(1)}`)
      .join(' ');
    const kinds = Object.entries(byKind).map(([k, v]) => `${k}=${v.toFixed(1)}`).join(' ');
    console.log(`TRACE ${tag} long +${((f.ts - t0) / 1000).toFixed(0)}ms dur=${(f.dur! / 1000).toFixed(1)}ms | ${kinds || 'no gc/compile/draw/audio >=1ms'} | main: ${top || '-'} | gpu: ${g || '-'}`);
  }
  return long.length;
}

test('trace: the perf gate round 1 (every scene, settle and off/on pairs), fresh pages', async ({ browser }) => {
  test.skip(process.env.PERF_TRACE !== '1', 'dispatch only');
  test.setTimeout(1_800_000);
  const shard = process.env.PERF_SHARD ?? '0';
  const cats = ['devtools.timeline', 'v8', 'v8.execute', 'disabled-by-default-v8.gc', 'disabled-by-default-v8.compile', 'blink', 'gpu', 'webaudio'];
  let total = 0;
  for (let pg = 1; pg <= PAGES; pg++) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    let label = `s${shard}p${pg} boot`;
    page.on('console', (m) => {
      const t = m.text();
      if (t.startsWith('[long-frame]')) console.log(`TRACE game-longframe ${label}: ${t.slice(13, 400)}`);
    });
    await boot(page, '?tier=desktop&pr=1.5&perf=1');
    for (const sc of SCENES) {
      await browser.startTracing(page, { categories: cats });
      label = `s${shard}p${pg} r1 ${sc} settle`;
      await page.evaluate((s) => {
        const g = (window as unknown as W).__game;
        g.perfDrawOff(false);
        if (s === 'mu' || s === 'warden' || s === 'mu4' || s === 'rush' || s === 'prism') g.perfFight(s);
        else g.setScene(s);
      }, sc);
      await untilGameTime(page, SETTLE_S);
      for (let i = 0; i < PAIRS; i++) {
        const order = i % 2 === 0 ? [true, false] : [false, true];
        for (const off of order) {
          label = `s${shard}p${pg} r1 ${sc} ${off ? 'off' : 'on'}`;
          await page.evaluate((o) => (window as unknown as W).__game.perfDrawOff(o), off);
          await untilGameTime(page, HALF_S);
        }
      }
      await page.evaluate(() => (window as unknown as W).__game.perfDrawOff(false));
      const n = report(`s${shard}p${pg} r1 ${sc}${FIGHTS.has(sc) ? '' : ' (not a fight)'}`, await browser.stopTracing());
      total += n;
    }
    await page.close();
  }
  console.log(`TRACE shard ${shard} total long frames ${total} over ${PAGES} pages`);
});
