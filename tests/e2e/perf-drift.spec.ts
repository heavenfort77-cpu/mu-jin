import { execSync } from 'node:child_process';
import { chromium, test } from '@playwright/test';

// Perf ladder 1 (2026-12-15, dispatch only, PERF_DRIFT=1; replaces the batch 31 drift test,
// whose result stands: CI run 83, a blank page that never loads the game runs at 19-37 fps on
// the macOS runner). Question, simplest cause first: WHY is a blank page under 58 fps there?
// One blank page per browser configuration, never loading the game, measured twice in
// alternating order (so drift over time is not read as a configuration's effect):
//   rAF rate and the spread of frame intervals (a display or vsync cap shows as intervals
//   stuck on a few values); a fixed JS loop's time (a slow or throttled CPU); the rate of
//   MessageChannel turns (a busy main thread).
const BASE = ['--enable-precise-memory-info', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required'];
const METAL = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
const CONFIGS: { name: string; headless: boolean; channel?: string; args: string[] }[] = [
  { name: 'A perf-gate flags (metal, new headless)', headless: true, channel: 'chromium', args: [...METAL, ...BASE] },
  { name: 'B no flags (new headless)', headless: true, channel: 'chromium', args: [] },
  { name: 'C software GL (swiftshader)', headless: true, channel: 'chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...BASE] },
  { name: 'D gpu off', headless: true, channel: 'chromium', args: ['--disable-gpu', ...BASE] },
  { name: 'E metal, vsync and frame limit off', headless: true, channel: 'chromium', args: [...METAL, ...BASE, '--disable-gpu-vsync', '--disable-frame-rate-limit'] },
  { name: 'F headed, metal', headless: false, args: [...METAL, ...BASE] },
  { name: 'G headed, no flags', headless: false, args: [] },
  { name: 'H old headless shell, no flags', headless: true, args: [] },
];

function sh(cmd: string): string {
  try {
    return execSync(cmd, { timeout: 20_000 }).toString().trim();
  } catch (e) {
    return 'n/a (' + String(e).slice(0, 60) + ')';
  }
}

test('perf ladder 1: blank page under 8 browser configurations', async () => {
  test.skip(process.env.PERF_DRIFT !== '1', 'dispatch only');
  test.setTimeout(1_500_000);
  console.log('LADDER sys cpu=' + sh('sysctl -n machdep.cpu.brand_string') + ' ncpu=' + sh('sysctl -n hw.ncpu') + ' mem=' + sh('sysctl -n hw.memsize'));
  console.log('LADDER sys load=' + sh('sysctl -n vm.loadavg') + ' therm=' + sh('pmset -g therm | tr "\\n" " "'));
  console.log('LADDER sys display=' + sh('system_profiler SPDisplaysDataType | grep -iE "chipset|resolution|refresh|hz|vendor|metal|display type|virtual" | tr "\\n" ";" | tr -s " "'));
  for (let round = 1; round <= 2; round++) {
    const order = round === 1 ? CONFIGS : [...CONFIGS].reverse();
    for (const c of order) {
      let line = '';
      try {
        const browser = await chromium.launch({ headless: c.headless, ...(c.channel ? { channel: c.channel } : {}), args: c.args });
        const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
        await page.goto('about:blank');
        const r = await page.evaluate(
          () =>
            new Promise<{ fps: number; min: number; med: number; p95: number; max: number; loop: number; turns: number; gl: string }>((res) => {
              const t0 = performance.now();
              let x = 0;
              for (let i = 0; i < 30_000_000; i++) x = (x + i * 7) % 1000003;
              const loop = performance.now() - t0 + (x < 0 ? 1 : 0);
              let turns = 0;
              const ch = new MessageChannel();
              let counting = true;
              ch.port1.onmessage = () => {
                turns++;
                if (counting) ch.port2.postMessage(0);
              };
              let gl = 'none';
              try {
                const g = document.createElement('canvas').getContext('webgl');
                const e = g?.getExtension('WEBGL_debug_renderer_info');
                if (g && e) gl = String(g.getParameter(e.UNMASKED_RENDERER_WEBGL));
              } catch {
                gl = 'error';
              }
              const ts: number[] = [];
              let tStart = 0;
              const f = (t: number) => {
                if (ts.length === 0 && tStart === 0) {
                  tStart = t;
                  ch.port2.postMessage(0);
                }
                ts.push(t);
                if (ts.length === 331) {
                  counting = false;
                  const d: number[] = [];
                  for (let i = 31; i < ts.length; i++) d.push(ts[i]! - ts[i - 1]!);
                  d.sort((a, b) => a - b);
                  const span = ts[330]! - ts[30]!;
                  return res({ fps: (300 * 1000) / span, min: d[0]!, med: d[150]!, p95: d[285]!, max: d[299]!, loop, turns: (turns * 1000) / (ts[330]! - tStart), gl });
                }
                requestAnimationFrame(f);
              };
              requestAnimationFrame(f);
            }),
        );
        line = `fps=${r.fps.toFixed(1)} interval ms min=${r.min.toFixed(1)} med=${r.med.toFixed(1)} p95=${r.p95.toFixed(1)} max=${r.max.toFixed(1)} | loop=${r.loop.toFixed(0)}ms turns/s=${r.turns.toFixed(0)} | gl=${r.gl.slice(0, 70)}`;
        await browser.close();
      } catch (e) {
        line = 'ERROR ' + String(e).split('\n')[0]!.slice(0, 160);
      }
      console.log(`LADDER r${round} ${c.name}: ${line}`);
    }
  }
});
