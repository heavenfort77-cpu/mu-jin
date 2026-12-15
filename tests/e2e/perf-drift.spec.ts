import { execSync } from 'node:child_process';
import { chromium, test, type Browser } from '@playwright/test';

// Perf ladder 2 (2026-12-15, dispatch only, PERF_DRIFT=1). Ladder 1 (CI run 167): the runner
// is an "Apple M1 (Virtual)" with 3 CPUs and a paravirtual GPU; its load average was 76 when
// the test began; headless Chrome's frame intervals on a blank page were multiples of 16.7 ms
// (missed 60 Hz ticks, 27-43 fps) under every flag set, a headed window reached 47-54 fps, and
// the same JS loop took 145-414 ms. Questions here, never loading the game:
//   1. What is keeping the machine busy (top processes), and does the blank page reach 60 fps
//      once the load has fallen? Blank page, headless and headed, every 40 s for 7 minutes.
//   2. Do single frames stall with no game code at all? A page that does a fixed 2 ms of
//      arithmetic per frame, then one that also draws a fixed canvas scene, 20 s each: how
//      many frames' own work ran over 10 ms and over 25 ms (the gate's limit).
const BASE = ['--enable-precise-memory-info', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required'];
const METAL = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];

function sh(cmd: string): string {
  try {
    return execSync(cmd, { timeout: 30_000 }).toString().trim();
  } catch (e) {
    return 'n/a (' + String(e).slice(0, 60) + ')';
  }
}
function top(tag: string): void {
  const out = sh('ps -Ao pcpu,comm -r | head -11 | tail -10').split('\n').map((l) => l.trim().replace(/\s+/, ' ').replace(/\/.*\//, '')).join('; ');
  console.log(`LADDER2 top ${tag}: load=${sh('sysctl -n vm.loadavg')} | ${out}`);
}
const launch = (headed: boolean): Promise<Browser> => chromium.launch(headed ? { headless: false, args: [...METAL, ...BASE] } : { headless: true, channel: 'chromium', args: [...METAL, ...BASE] });

async function blank(b: Browser): Promise<string> {
  const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto('about:blank');
  const r = await page.evaluate(
    () =>
      new Promise<{ fps: number; p95: number; max: number; loop: number }>((res) => {
        const t0 = performance.now();
        let x = 0;
        for (let i = 0; i < 30_000_000; i++) x = (x + i * 7) % 1000003;
        const loop = performance.now() - t0 + (x < 0 ? 1 : 0);
        const ts: number[] = [];
        const f = (t: number) => {
          ts.push(t);
          if (ts.length === 231) {
            const d: number[] = [];
            for (let i = 31; i < ts.length; i++) d.push(ts[i]! - ts[i - 1]!);
            d.sort((a, b) => a - b);
            return res({ fps: (200 * 1000) / (ts[230]! - ts[30]!), p95: d[190]!, max: d[199]!, loop });
          }
          requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
  );
  await page.close();
  return `fps=${r.fps.toFixed(1)} p95=${r.p95.toFixed(0)} max=${r.max.toFixed(0)} loop=${r.loop.toFixed(0)}ms`;
}

// Own work per frame, timed like the game's gate (performance.now around the work, not the
// frame interval): a fixed arithmetic chunk, and optionally a fixed 2D canvas scene.
async function stall(b: Browser, draw: boolean): Promise<string> {
  const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto('about:blank');
  const r = await page.evaluate(
    (withDraw) =>
      new Promise<{ n: number; med: number; p95: number; max: number; o10: number; o25: number; fps: number }>((res) => {
        const cv = document.createElement('canvas');
        cv.width = 1600;
        cv.height = 900;
        cv.style.cssText = 'position:fixed;left:0;top:0';
        document.body.appendChild(cv);
        const g = cv.getContext('2d', { alpha: false })!;
        const sp = document.createElement('canvas');
        sp.width = 512;
        sp.height = 512;
        const sg = sp.getContext('2d')!;
        for (let i = 0; i < 200; i++) {
          sg.fillStyle = `hsl(${i * 7},50%,50%)`;
          sg.fillRect((i * 37) % 480, (i * 91) % 480, 30, 30);
        }
        const w: number[] = [];
        let first = 0;
        let last = 0;
        const f = (t: number) => {
          if (first === 0) first = t;
          last = t;
          const a = performance.now();
          let x = 0;
          for (let i = 0; i < 400_000; i++) x = (x + i * 7) % 1000003;
          if (withDraw) {
            g.fillStyle = '#201814';
            g.fillRect(0, 0, 1600, 900);
            for (let i = 0; i < 300; i++) {
              g.fillStyle = i % 2 ? '#a08060' : '#604030';
              g.fillRect((i * 53 + (x % 7)) % 1560, (i * 29) % 860, 40, 40);
            }
            for (let i = 0; i < 40; i++) g.drawImage(sp, (i * 97) % 1300, (i * 61) % 600, 256, 256);
          }
          w.push(performance.now() - a);
          if (t - first >= 20_000) {
            const s = [...w].sort((p, q) => p - q);
            return res({ n: w.length, med: s[s.length >> 1]!, p95: s[Math.floor(s.length * 0.95)]!, max: s[s.length - 1]!, o10: w.filter((v) => v > 10).length, o25: w.filter((v) => v > 25).length, fps: ((w.length - 1) * 1000) / (last - first) });
          }
          requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
    draw,
  );
  await page.close();
  return `frames=${r.n} fps=${r.fps.toFixed(1)} own work ms med=${r.med.toFixed(2)} p95=${r.p95.toFixed(2)} max=${r.max.toFixed(1)} over10=${r.o10} over25=${r.o25}`;
}

test('perf ladder 2: what keeps the runner busy; stalls with no game', async () => {
  test.skip(process.env.PERF_DRIFT !== '1', 'dispatch only');
  test.setTimeout(1_500_000);
  top('start');
  const hl = await launch(false);
  const hd = await launch(true);
  const t0 = Date.now();
  for (let i = 0; i < 11; i++) {
    const at = ((Date.now() - t0) / 1000).toFixed(0);
    console.log(`LADDER2 t=${at}s load=${sh('sysctl -n vm.loadavg')} | headless ${await blank(hl)} | headed ${await blank(hd)}`);
    if (i === 5) top('mid');
    const wait = 40_000 * (i + 1) - (Date.now() - t0);
    if (i < 10 && wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  }
  top('after 7 min');
  for (let k = 1; k <= 2; k++) {
    console.log(`LADDER2 stall ${k} headless arithmetic only: ${await stall(hl, false)}`);
    console.log(`LADDER2 stall ${k} headless arithmetic + canvas: ${await stall(hl, true)}`);
    console.log(`LADDER2 stall ${k} headed arithmetic only: ${await stall(hd, false)}`);
    console.log(`LADDER2 stall ${k} headed arithmetic + canvas: ${await stall(hd, true)}`);
  }
  top('end');
  await hl.close();
  await hd.close();
});
