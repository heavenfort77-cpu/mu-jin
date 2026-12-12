import { test } from '@playwright/test';

// Batch 31 drift control (dispatch only, PERF_DRIFT=1): the perf run's browser on a blank
// page that never loads the game, timed in 14 windows of 600 frames, about as long as the
// perf gate runs. CI run 82: every scene, the near-empty reference included, fell from
// about 27 to 14 fps between rounds, and the blank page from 27.97 to 18.80 after the
// game closed. If this page drifts the same way with no game ever loaded, the drift is the
// runner's; if it stays flat, our page slowed the browser.
test('drift control: blank page only, 14 windows', async ({ page }) => {
  test.skip(process.env.PERF_DRIFT !== '1', 'dispatch only');
  test.setTimeout(900_000);
  await page.goto('about:blank');
  const xs: number[] = [];
  for (let i = 0; i < 14; i++) {
    const fps = await page.evaluate(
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
    xs.push(fps);
    console.log(`DRIFT w${i + 1} blank fps=${fps.toFixed(2)}`);
  }
  console.log(`DRIFT range ${Math.min(...xs).toFixed(2)}-${Math.max(...xs).toFixed(2)} (${(Math.min(...xs) / Math.max(...xs)).toFixed(2)} of max)`);
});
