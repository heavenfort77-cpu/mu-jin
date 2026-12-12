import { expect, test } from '@playwright/test';
import { boot, type W } from './helpers';

type Snap = { skipped?: number; rafs?: number; pass: boolean; p95: number; worst: number; frames: number; long: number; heapGrowthMb: number; calls: number; fps: number; line: string };

// Real play in the heaviest scene against an empty reference scene in the same run
// (rule 25), tier locked (rule 31 analogue: desktop rung, top pixel-ratio step).
// Settle 360 draws (~6 s), time 1200 draws (~20 s): game conditions, not wall clock.
async function measure(page: import('@playwright/test').Page, scene: 'reference' | 'stress'): Promise<Snap> {
  await page.evaluate((s) => (window as unknown as W).__game.setScene(s), scene);
  const d0 = await page.evaluate(() => (window as unknown as W).__game.draws());
  await page.waitForFunction((t) => (window as unknown as W).__game.draws() >= t, d0 + 360, { timeout: 120_000 });
  await page.evaluate(() => (window as unknown as W).__game.perfReset());
  const d1 = await page.evaluate(() => (window as unknown as W).__game.draws());
  const r1 = await page.evaluate(() => (window as unknown as W).__game.rafTicks());
  await page.waitForFunction((t) => (window as unknown as W).__game.draws() >= t, d1 + 1200, { timeout: 200_000 });
  await page.evaluate(() => (window as unknown as W).__game.perfSample());
  const snap = (await page.evaluate(() => (window as unknown as W).__game.perf())) as Snap;
  const d2 = await page.evaluate(() => (window as unknown as W).__game.draws());
  const r2 = await page.evaluate(() => (window as unknown as W).__game.rafTicks());
  // rAF callbacks that did not draw: the 60 fps cap skipping early frames.
  snap.skipped = r2 - r1 - (d2 - d1);
  snap.rafs = r2 - r1;
  return snap;
}

// Control: a blank page counting rAF frames in the same browser and run. If it also runs
// below 60, the runner caps the frame rate and fps is judged against the control.
async function controlFps(page: import('@playwright/test').Page): Promise<number> {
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

test('perf gate: stress vs reference', async ({ page }) => {
  const ctrl = await controlFps(page);
  await boot(page, '?tier=desktop&pr=1.5&perf=1');
  const gpu = await page.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl');
    const ext = c?.getExtension('WEBGL_debug_renderer_info');
    return ext ? String(c!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  const software = /swiftshader|llvmpipe|software/i.test(gpu);
  const ref = await measure(page, 'reference');
  const stress = await measure(page, 'stress');
  const s = await page.evaluate(() => (window as unknown as W).__game.state());
  const f = (x: number) => x.toFixed(2);
  console.log(`PERFRUN control blank-page fps=${ctrl.toFixed(2)}`);
  console.log(`PERFRUN gpu="${gpu}" software=${software} rung=${s.rung} pr=${s.pixelRatio} particles=${s.particles} boxes=${s.boxes} poolMisses=${s.poolMisses}`);
  for (const [name, r] of [['reference', ref], ['stress', stress]] as const) {
    console.log(`PERFRUN ${name} p95=${f(r.p95)}ms worst=${f(r.worst)}ms fps=${f(r.fps)} long=${r.long} heap+=${f(r.heapGrowthMb)}MB calls=${r.calls} frames=${r.frames} rafs=${r.rafs} skipped=${r.skipped}`);
  }
  const gates: [string, boolean][] = [
    ['p95 <= 10ms (stress)', stress.p95 <= 10],
    ['worst <= 25ms (stress)', stress.worst <= 25],
    ['heap flat <= 2MB (stress)', stress.heapGrowthMb <= 2],
    ['fps >= 58, or >= 95% of a capped blank-page control (stress)', software ? true : stress.fps >= Math.min(58, ctrl * 0.95)],
    ['blank-page control >= 58 fps (runner not capped)', ctrl >= 58],
    ['real GPU', !software],
  ];
  for (const [n, ok] of gates) console.log(`GATE ${ok ? 'PASS' : 'FAIL'} ${n}`);
  expect(gates.filter((g) => !g[1]).map((g) => g[0])).toEqual([]);
});

// Ladder (session 10, music drop): the stress scene with music decoded (default), with music
// never decoded (?music=0) and with the music blocks removed from the page (?music=strip),
// each twice in A B C C B A order on one runner, a blank-page control at both ends.
// Prints numbers only; the gate above decides.
test('perf ladder: music variants', async ({ page }) => {
  test.setTimeout(1_800_000);
  const c0 = await controlFps(page);
  console.log(`LADDER control-start fps=${c0.toFixed(2)}`);
  const order = ['', '&music=0', '&music=strip', '&music=strip', '&music=0', ''];
  for (let i = 0; i < order.length; i++) {
    const v = order[i]!;
    await boot(page, '?tier=desktop&pr=1.5&perf=1' + v);
    const r = await measure(page, 'stress');
    const m = (await page.evaluate(() => (window as unknown as W).__game.state())).music;
    const blocks = await page.evaluate(() => document.querySelectorAll('script[data-audio^="music/"]').length);
    console.log(`LADDER ${i + 1} variant=${v === '' ? 'default' : v.slice(1)} fps=${r.fps.toFixed(2)} p95=${r.p95.toFixed(2)}ms worst=${r.worst.toFixed(2)}ms heap+=${r.heapGrowthMb.toFixed(2)}MB musicDecoded=${m.decoded} musicBlocks=${blocks}`);
    await page.goto('about:blank');
  }
  const c1 = await controlFps(page);
  console.log(`LADDER control-end fps=${c1.toFixed(2)}`);
});
