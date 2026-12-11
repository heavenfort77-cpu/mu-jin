import { expect, test } from '@playwright/test';
import { boot, type W } from './helpers';

type Snap = { pass: boolean; p95: number; worst: number; frames: number; long: number; heapGrowthMb: number; calls: number; fps: number; line: string };

// Real play in the heaviest scene against an empty reference scene in the same run
// (rule 25), tier locked (rule 31 analogue: desktop rung, top pixel-ratio step).
// Settle 360 draws (~6 s), time 1200 draws (~20 s): game conditions, not wall clock.
async function measure(page: import('@playwright/test').Page, scene: 'reference' | 'stress'): Promise<Snap> {
  await page.evaluate((s) => (window as unknown as W).__game.setScene(s), scene);
  const d0 = await page.evaluate(() => (window as unknown as W).__game.draws());
  await page.waitForFunction((t) => (window as unknown as W).__game.draws() >= t, d0 + 360, { timeout: 120_000 });
  await page.evaluate(() => (window as unknown as W).__game.perfReset());
  const d1 = await page.evaluate(() => (window as unknown as W).__game.draws());
  await page.waitForFunction((t) => (window as unknown as W).__game.draws() >= t, d1 + 1200, { timeout: 200_000 });
  await page.evaluate(() => (window as unknown as W).__game.perfSample());
  return (await page.evaluate(() => (window as unknown as W).__game.perf())) as Snap;
}

test('perf gate: stress vs reference', async ({ page }) => {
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
  console.log(`PERFRUN gpu="${gpu}" software=${software} rung=${s.rung} pr=${s.pixelRatio} particles=${s.particles} boxes=${s.boxes} poolMisses=${s.poolMisses}`);
  for (const [name, r] of [['reference', ref], ['stress', stress]] as const) {
    console.log(`PERFRUN ${name} p95=${f(r.p95)}ms worst=${f(r.worst)}ms fps=${f(r.fps)} long=${r.long} heap+=${f(r.heapGrowthMb)}MB calls=${r.calls} frames=${r.frames}`);
  }
  const gates: [string, boolean][] = [
    ['p95 <= 10ms (stress)', stress.p95 <= 10],
    ['worst <= 25ms (stress)', stress.worst <= 25],
    ['heap flat <= 2MB (stress)', stress.heapGrowthMb <= 2],
    ['fps >= 58 (stress)', software ? true : stress.fps >= 58],
    ['real GPU', !software],
  ];
  for (const [n, ok] of gates) console.log(`GATE ${ok ? 'PASS' : 'FAIL'} ${n}`);
  expect(gates.filter((g) => !g[1]).map((g) => g[0])).toEqual([]);
});
