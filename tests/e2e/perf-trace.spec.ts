import { test } from '@playwright/test';
import { boot, type W } from './helpers';

// Batch 67 (measurement only, dispatch only: PERF_TRACE=1). Run 114 (4359a6a) logged three
// frames of 28.8-40.5 ms in "r1 mu settle", the first Mu fight of the page; the time sat in
// different parts each frame (sound 9.4, bot 17.4, world part 7 narration 22.4). Runs 104
// and 106 logged long frames at a first fight entry too. Not named. This job traces the
// browser's main thread over the first Mu entry and, as the control in the same page, a
// second Mu entry, and prints what ran inside each frame of 25 ms or more: our code (script),
// garbage collection, compiling, or something else. Its own job, so tracing never touches
// the perf gate's numbers.

type Ev = { name: string; cat: string; ph: string; ts: number; dur?: number; pid: number; tid: number; args?: { name?: string } };

const LONG_MS = 25;
const ENTRY_S = 8;
const WRAPPERS = new Set(['ThreadControllerImpl::RunTask', 'RunTask', 'FireAnimationFrame', 'TaskQueueManager::ProcessTaskFromWorkQueue', 'MessageLoop::RunTask']);

async function untilGameTime(page: import('@playwright/test').Page, s: number): Promise<void> {
  const t0 = await page.evaluate(() => (window as unknown as W).__game.gameTime());
  await page.waitForFunction((t) => (window as unknown as W).__game.gameTime() >= t, t0 + s, { timeout: 180_000, polling: 100 });
}

function kind(name: string, cat: string): string {
  if (/GC|Scavenge|MarkCompact|Sweep/i.test(name) || /v8\.gc/.test(cat)) return 'gc';
  if (/Compile|Optimize|Parse|TurboFan|Maglev|Sparkplug|Deoptimize/i.test(name)) return 'compile';
  if (/FunctionCall|EvaluateScript|v8\.callFunction|RunMicrotasks|v8\.run|V8\.Execute/i.test(name)) return 'script';
  if (/Paint|Raster|Composite|Commit|Layout|UpdateLayer|PrePaint|Canvas|GPU|Swap/i.test(name)) return 'draw';
  if (/Audio|Decode/i.test(name)) return 'audio';
  return 'other';
}

function report(tag: string, raw: Buffer): void {
  const evs = (JSON.parse(raw.toString('utf8')) as { traceEvents: Ev[] }).traceEvents;
  const names = evs.filter((e) => e.ph === 'M' && e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
  // The game's renderer: the CrRendererMain thread with the most animation frames.
  let best = { pid: -1, tid: -1, n: -1 };
  for (const m of names) {
    const n = evs.filter((e) => e.pid === m.pid && e.tid === m.tid && e.name === 'FireAnimationFrame').length;
    if (n > best.n) best = { pid: m.pid, tid: m.tid, n };
  }
  const main = evs.filter((e) => e.pid === best.pid && e.tid === best.tid && e.ph === 'X' && typeof e.dur === 'number');
  const frames = main.filter((e) => e.name === 'FireAnimationFrame');
  const long = frames.filter((e) => e.dur! >= LONG_MS * 1000);
  const t0 = frames.length > 0 ? frames[0]!.ts : 0;
  const tot: Record<string, number> = {};
  for (const e of main) {
    if (WRAPPERS.has(e.name)) continue;
    const k = kind(e.name, e.cat);
    if (k === 'gc' || k === 'compile') tot[k] = (tot[k] ?? 0) + e.dur! / 1000;
  }
  console.log(`TRACE ${tag} main-thread frames=${frames.length} long(>=${LONG_MS}ms)=${long.length} gc=${(tot.gc ?? 0).toFixed(1)}ms compile=${(tot.compile ?? 0).toFixed(1)}ms (events ${main.length})`);
  for (const f of long) {
    const inner = main.filter((e) => e !== f && e.ts >= f.ts && e.ts + e.dur! <= f.ts + f.dur! && !WRAPPERS.has(e.name) && e.dur! >= 1000);
    const byKind: Record<string, number> = {};
    for (const e of inner) {
      const k = kind(e.name, e.cat);
      if (k === 'gc' || k === 'compile' || k === 'audio' || k === 'draw') byKind[k] = (byKind[k] ?? 0) + e.dur! / 1000;
    }
    const top = inner
      .sort((a, b) => b.dur! - a.dur!)
      .slice(0, 8)
      .map((e) => `${e.name}=${(e.dur! / 1000).toFixed(1)}`)
      .join(' ');
    const kinds = Object.entries(byKind).map(([k, v]) => `${k}=${v.toFixed(1)}`).join(' ');
    console.log(`TRACE ${tag} long frame +${((f.ts - t0) / 1000).toFixed(0)}ms dur=${(f.dur! / 1000).toFixed(1)}ms | ${kinds || 'no gc/compile/draw/audio >=1ms'} | top: ${top}`);
  }
}

// Run 115: one page, no long frame in either entry; the long frame comes in some runs only
// (runs 104, 106, 111, 114), so each job traces PAGES fresh pages.
const PAGES = 6;

test('trace: first and second Mu fight entry, main thread, fresh pages', async ({ browser }) => {
  test.skip(process.env.PERF_TRACE !== '1', 'dispatch only');
  test.setTimeout(1_200_000);
  const cats = ['devtools.timeline', 'v8', 'v8.execute', 'disabled-by-default-v8.gc', 'disabled-by-default-v8.compile', 'blink', 'webaudio'];
  for (let pg = 1; pg <= PAGES; pg++) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    let label = `p${pg} boot`;
    page.on('console', (m) => {
      const t = m.text();
      if (t.startsWith('[long-frame]')) console.log(`TRACE game-longframe ${label}: ${t.slice(13, 240)}`);
    });
    await boot(page, '?tier=desktop&pr=1.5&perf=1');
    // As the perf run's round 1 before Mu: the reference room, then the stress arena.
    for (const s of ['reference', 'stress'] as const) {
      label = `p${pg} ${s}`;
      await page.evaluate((x) => (window as unknown as W).__game.setScene(x), s);
      await untilGameTime(page, 6);
    }
    for (const entry of [1, 2]) {
      label = `p${pg} mu entry ${entry}`;
      await browser.startTracing(page, { categories: cats });
      await page.evaluate(() => (window as unknown as W).__game.perfFight('mu'));
      await untilGameTime(page, ENTRY_S);
      report(`p${pg} e${entry}`, await browser.stopTracing());
      label = `p${pg} stress between`;
      await page.evaluate(() => (window as unknown as W).__game.setScene('stress'));
      await untilGameTime(page, 6);
    }
    await page.close();
  }
});
