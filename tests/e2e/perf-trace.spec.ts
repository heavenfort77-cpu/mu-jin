import { loadavg } from 'node:os';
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
const ALL_SCENES = ['reference', 'stress', 'mu', 'warden', 'mu4', 'rush', 'prism'];
// TRACE_SCENES: a shorter list for a local smoke run only; CI runs them all.
const SCENES = process.env.TRACE_SCENES ? process.env.TRACE_SCENES.split(',') : ALL_SCENES;
const FIGHTS = new Set<string>(['mu', 'warden', 'mu4', 'rush', 'prism']);
// Pages per job: each replays round 1 in a fresh page (the first play of each fight).
const PAGES = Number(process.env.TRACE_PAGES ?? '1');
// Batch 69c: round 2 in the same page is the control (each fight already played once).
const ROUNDS = 2;

type Frame = { functionName: string; url?: string; lineNumber?: number; columnNumber?: number };
type PNode = { id: number; callFrame: Frame; parent?: number };
type Ev = {
  name: string;
  cat: string;
  ph: string;
  ts: number;
  dur?: number;
  tdur?: number;
  pid: number;
  tid: number;
  id?: string;
  args?: { name?: string; data?: { message?: string; startTime?: number; cpuProfile?: { nodes?: PNode[]; samples?: number[] }; timeDeltas?: number[] } };
};

// Batch 69b: run 119 (948fbaf) traced 5 long frames; inside each, one FunctionCall (our
// rAF callback) ran the whole frame with no GC, compile, canvas or GPU event of 1 ms or more.
// Two facts name what that time was: the slice's thread time (tdur: CPU the main thread got;
// far below dur means the thread was not running) and the V8 sampling profiler's samples
// inside the frame (which functions, or '(program)' native work, or '(garbage collector)').
type Sample = { t: number; node: number };
function profileSamples(evs: Ev[], pid: number, tid: number): { samples: Sample[]; nodes: Map<number, PNode> } {
  const nodes = new Map<number, PNode>();
  const start = new Map<string, number>();
  const last = new Map<string, number>();
  const samples: Sample[] = [];
  for (const e of evs) {
    if (e.pid !== pid || e.tid !== tid || e.id === undefined) continue;
    if (e.name === 'Profile' && e.args?.data?.startTime !== undefined) start.set(e.id, e.args.data.startTime);
  }
  for (const e of evs) {
    if (e.name !== 'ProfileChunk' || e.pid !== pid || e.id === undefined) continue;
    const d = e.args?.data;
    if (d === undefined) continue;
    for (const n of d.cpuProfile?.nodes ?? []) nodes.set(n.id, n);
    const ids = d.cpuProfile?.samples ?? [];
    const deltas = d.timeDeltas ?? [];
    let t = last.get(e.id) ?? start.get(e.id) ?? e.ts;
    for (let i = 0; i < ids.length; i++) {
      t += deltas[i] ?? 0;
      samples.push({ t, node: ids[i]! });
    }
    last.set(e.id, t);
  }
  return { samples, nodes };
}

function frameName(n: PNode | undefined): string {
  if (n === undefined) return '?';
  // Pseudo-nodes ('(program)', '(garbage collector)', '(idle)') carry no url or position.
  const f = n.callFrame;
  const url = f.url ?? '';
  const file = url === '' ? '' : url.slice(url.lastIndexOf('/') + 1);
  return (f.functionName || '(anon)') + (file === '' ? '' : `@${file}:${(f.lineNumber ?? 0) + 1}:${(f.columnNumber ?? 0) + 1}`);
}

function stackOf(nodes: Map<number, PNode>, id: number, depth: number): string {
  const parts: string[] = [];
  let n = nodes.get(id);
  for (let k = 0; k < depth && n !== undefined; k++) {
    parts.push(frameName(n));
    n = n.parent === undefined ? undefined : nodes.get(n.parent);
  }
  return parts.join(' < ');
}

// TRACE_LONG_MS: a lower bar for a local smoke run of this report only; CI uses 25.
// TRACE_GPU_MS: a lower GPU-task bar for a local smoke run only; CI uses 100.
const GPU_TASK_US = Number(process.env.TRACE_GPU_MS ?? '100') * 1000;
const LONG_MS = Number(process.env.TRACE_LONG_MS ?? '25');
const GPU_WRAPPERS = new Set(['Scheduler::RunTask', 'GpuChannel::ExecuteDeferredRequest', 'RendererMainThread', 'CommandBuffer::Flush', 'CommandBufferStub::OnAsyncFlush', 'CommandBufferService:PutChanged', 'ThreadControllerImpl::RunTask', 'RunTask']);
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
  // Batch 69f: game events stamped by the page (console.timeStamp 'EV ...'), on the main thread.
  const stamps = evs.filter((e) => e.pid === best.pid && e.name === 'TimeStamp' && (e.args?.data?.message ?? '').startsWith('EV '));
  const prof = profileSamples(evs, best.pid, best.tid);
  // Parent links: V8 gives children lists in some versions, parent ids in others.
  for (const n of prof.nodes.values()) {
    const kids = (n as unknown as { children?: number[] }).children ?? [];
    for (const c of kids) {
      const k = prof.nodes.get(c);
      if (k !== undefined && k.parent === undefined) k.parent = n.id;
    }
  }
  const long = frames.filter((e) => e.dur! >= LONG_MS * 1000);
  const t0 = frames.length > 0 ? frames[0]!.ts : 0;
  console.log(`TRACE ${tag} frames=${frames.length} long(>=${LONG_MS}ms)=${long.length} gpuThreadEvents=${gpu.length} profileSamples=${prof.samples.length} gameEvents=${stamps.length} (events ${evs.length})`);
  const gTasks = gpu.filter((e) => e.name === 'Scheduler::RunTask' || e.name === 'ThreadControllerImpl::RunTask').sort((a, b) => b.dur! - a.dur!).slice(0, 4);
  console.log(`TRACE ${tag} longest gpu tasks: ${gTasks.map((e) => `${(e.dur! / 1000).toFixed(1)}ms@+${((e.ts - t0) / 1000).toFixed(0)}`).join(' ') || '-'}`);
  // Batch 69e: every GPU task of 100 ms or more, long frame or not (run 124: Mu's 180-412 ms
  // tasks fell between long frames, so batch 69c printed nothing for them): what the GPU did,
  // and which of our draw functions ran on the main thread in the 40 ms before it began (the
  // drawing whose commands it is working through).
  for (const gt of gpu.filter((e) => (e.name === 'Scheduler::RunTask' || e.name === 'ThreadControllerImpl::RunTask') && e.dur! >= GPU_TASK_US)) {
    const gEnd = gt.ts + gt.dur!;
    const gIn = new Map<string, number>();
    for (const e of gpu) {
      if (e.ts < gt.ts || e.ts + e.dur! > gEnd || GPU_WRAPPERS.has(e.name) || e.dur! < 500) continue;
      gIn.set(e.name, (gIn.get(e.name) ?? 0) + e.dur! / 1000);
    }
    const gTop = [...gIn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k.slice(0, 70)}=${v.toFixed(1)}`).join(' ');
    const draws = new Map<string, number>();
    for (const sm of prof.samples) {
      if (sm.t < gt.ts - 40_000 || sm.t > gt.ts) continue;
      let n = prof.nodes.get(sm.node);
      for (let k = 0; k < 8 && n !== undefined; k++) {
        const fn = n.callFrame.functionName;
        if (/^draw|^bake|Draw$|Bake$/.test(fn) && fn !== 'draw') {
          draws.set(fn, (draws.get(fn) ?? 0) + 1);
          break;
        }
        n = n.parent === undefined ? undefined : prof.nodes.get(n.parent);
      }
    }
    const dTop = [...draws.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} x${v}`).join(' ');
    const evNear = stamps.filter((e) => e.ts >= gt.ts - 400_000 && e.ts <= gt.ts).map((e) => `${(e.args!.data!.message ?? '').slice(3)}@${((e.ts - gt.ts) / 1000).toFixed(0)}`).join(' ');
    console.log(`TRACE ${tag} gpu task ${(gt.dur! / 1000).toFixed(1)}ms@+${((gt.ts - t0) / 1000).toFixed(0)} | inner: ${gTop || '-'} | our draws in the 40 ms before: ${dTop || '-'} | game events in the 400 ms before: ${evNear || '-'}`);
  }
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
    // Batch 69c: what the GPU process did over this frame, by event name (self time not
    // separated: nested names add up), wrappers left out.
    const gIn = new Map<string, number>();
    for (const e of gpu) {
      if (e.ts + e.dur! <= f.ts || e.ts >= end || GPU_WRAPPERS.has(e.name) || e.dur! < 500) continue;
      gIn.set(e.name, (gIn.get(e.name) ?? 0) + e.dur! / 1000);
    }
    const gTop = [...gIn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k}=${v.toFixed(1)}`).join(' ');
    const call = main.filter((e) => e.name === 'FunctionCall' && e.ts >= f.ts && e.ts + e.dur! <= end).sort((a, b) => b.dur! - a.dur!)[0];
    const cpu = call === undefined ? 'no FunctionCall' : `FunctionCall dur=${(call.dur! / 1000).toFixed(1)}ms thread-cpu=${call.tdur === undefined ? '?' : (call.tdur / 1000).toFixed(1) + 'ms'}`;
    const self = new Map<string, number>();
    const stacks = new Map<string, number>();
    let ns = 0;
    for (const sm of prof.samples) {
      if (sm.t < f.ts || sm.t > end) continue;
      ns++;
      const name = frameName(prof.nodes.get(sm.node));
      self.set(name, (self.get(name) ?? 0) + 1);
      const st = stackOf(prof.nodes, sm.node, 4);
      stacks.set(st, (stacks.get(st) ?? 0) + 1);
    }
    const topSelf = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} x${v}`).join(' ; ');
    const topStack = [...stacks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `[${k}] x${v}`).join(' ; ');
    console.log(`TRACE ${tag} long +${((f.ts - t0) / 1000).toFixed(0)}ms dur=${(f.dur! / 1000).toFixed(1)}ms | ${cpu} | ${kinds || 'no gc/compile/draw/audio >=1ms'} | main: ${top || '-'} | gpu: ${g || '-'}`);
    console.log(`TRACE ${tag} long +${((f.ts - t0) / 1000).toFixed(0)}ms samples=${ns} self: ${topSelf || '-'}`);
    console.log(`TRACE ${tag} long +${((f.ts - t0) / 1000).toFixed(0)}ms gpu-inner: ${gTop || '-'}`);
    console.log(`TRACE ${tag} long +${((f.ts - t0) / 1000).toFixed(0)}ms stacks: ${topStack || '-'}`);
  }
  return long.length;
}

test('trace: the perf gate round 1 (every scene, settle and off/on pairs), fresh pages', async ({ browser }) => {
  test.skip(process.env.PERF_TRACE !== '1', 'dispatch only');
  test.setTimeout(1_800_000);
  const shard = process.env.PERF_SHARD ?? '0';
  // Perf ladder 7 (2026-12-15, measurement only): wait for a quiet runner as the perf gate
  // does (ladder 5: load average under 3, at most 6 min), so a trace of the rare 100.6 ms
  // "r1 mu settle" frame (run 172) is taken on the same quiet machine the gate now uses.
  const loadStart = loadavg()[0]!;
  const waitT0 = Date.now();
  while (loadavg()[0]! >= 3 && Date.now() - waitT0 < 360_000) await new Promise((ok) => setTimeout(ok, 5_000));
  console.log(`TRACE load at start=${loadStart.toFixed(1)} waited=${((Date.now() - waitT0) / 1000).toFixed(0)}s now=${loadavg()[0]!.toFixed(1)}`);
  const cats = ['devtools.timeline', 'v8', 'v8.execute', 'disabled-by-default-v8.gc', 'disabled-by-default-v8.compile', 'blink', 'gpu', 'webaudio', 'disabled-by-default-v8.cpu_profiler', 'disabled-by-default-skia.gpu', 'disabled-by-default-skia.shaders', 'gpu.angle', 'disabled-by-default-gpu.service'];
  let total = 0;
  for (let pg = 1; pg <= PAGES; pg++) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
    let label = `s${shard}p${pg} boot`;
    page.on('console', (m) => {
      const t = m.text();
      if (t.startsWith('[long-frame]')) console.log(`TRACE game-longframe ${label}: ${t.slice(13, 400)}`);
    });
    await boot(page, '?tier=desktop&pr=1.5&perf=1');
    // Batch 69f (measurement only): stamp game events into the trace on change, once per frame:
    // chapter card, caption key, Mu on and phase, room, music track.
    await page.evaluate(() => {
      const g = (window as unknown as W).__game;
      let last: string[] = [];
      const names = ['chapter', 'caption', 'muOn', 'muPhase', 'room', 'music'];
      const tick = (): void => {
        const s = g.state() as unknown as { world: { chapterOn: boolean; room: number }; caption: unknown; fight: { muOn: boolean; muPhase: number }; music: { playing?: unknown } };
        const now = [String(s.world.chapterOn), String(s.caption), String(s.fight.muOn), String(s.fight.muPhase), String(s.world.room), String(s.music.playing)];
        for (let i = 0; i < now.length; i++) if (now[i] !== last[i]) console.timeStamp(`EV ${names[i]}=${now[i]}`);
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    for (let r = 1; r <= ROUNDS; r++) for (const sc of SCENES) {
      await browser.startTracing(page, { categories: cats });
      // Run 121: starting the profiler is itself a ~32 ms frame (CpuProfiler::StartProfiling),
      // so the scene switches 0.5 s of game time after tracing starts: frames before +500 ms
      // belong to the previous scene and the profiler start, not to this entry.
      label = `s${shard}p${pg} r${r} ${sc} (trace start, previous scene)`;
      await untilGameTime(page, 0.5);
      label = `s${shard}p${pg} r${r} ${sc} settle`;
      await page.evaluate((s) => {
        const g = (window as unknown as W).__game;
        g.perfDrawOff(false);
        if (s === 'mu' || s === 'warden' || s === 'mu4' || s === 'rush' || s === 'prism') g.perfFight(s);
        else g.setScene(s as 'reference' | 'stress');
      }, sc);
      await untilGameTime(page, SETTLE_S);
      for (let i = 0; i < PAIRS; i++) {
        const order = i % 2 === 0 ? [true, false] : [false, true];
        for (const off of order) {
          label = `s${shard}p${pg} r${r} ${sc} ${off ? 'off' : 'on'}`;
          await page.evaluate((o) => (window as unknown as W).__game.perfDrawOff(o), off);
          await untilGameTime(page, HALF_S);
        }
      }
      await page.evaluate(() => (window as unknown as W).__game.perfDrawOff(false));
      const n = report(`s${shard}p${pg} r${r} ${sc}${FIGHTS.has(sc) ? '' : ' (not a fight)'}`, await browser.stopTracing());
      total += n;
    }
    await page.close();
  }
  console.log(`TRACE shard ${shard} total long frames ${total} over ${PAGES} pages`);
});
