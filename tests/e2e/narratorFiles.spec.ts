import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Read as a file: Playwright's Node loader needs an import attribute for JSON modules (run 108).
const NARRATOR_KEYS = JSON.parse(readFileSync('clips/narrator/index.json', 'utf8')) as string[];

// Batch 60 (decision 153, owner, 2026-12-13: no audio inside the page): narrator clips are
// files beside index.html, fetched once each after the tap; none is a data block in the page.
test('narrator clips: files beside the page, each fetched once in the background', async ({ page }) => {
  test.setTimeout(120_000);
  const asked = new Map<string, number>();
  page.on('request', (r) => {
    const m = /\/narrator\/([^/]+)\.mp3$/.exec(new URL(r.url()).pathname);
    if (m !== null) asked.set(m[1]!, (asked.get(m[1]!) ?? 0) + 1);
  });
  const errors = await boot(page);
  expect(await page.locator('script[data-audio]').count()).toBe(0);
  await page.waitForFunction((n) => (window as unknown as W).__game.state().clipsFetched >= n, NARRATOR_KEYS.length, { timeout: 90_000 });
  const s = await st(page);
  // Batch 138: four cold-open clips (n.open.*) are decoded at boot; the jump lesson is the fourth.
  // Batch 151: and the two boss-fight shouts (n.shout.*), which must sound at once.
  expect(s.clipsDecoded).toBe(6);
  expect(s.clipsFetchFailed).toBe(0);
  expect(asked.size).toBe(NARRATOR_KEYS.length);
  expect(Math.max(...asked.values())).toBe(1);
  noErrors(errors);
});

// Premortem (loading change): a clip file the server cannot give is retried once, its line
// falls back to the browser voice with its caption, and the game plays on.
test('narrator clips: a blocked clip is retried once and the cold open plays on', async ({ page }) => {
  test.setTimeout(120_000);
  let tries = 0;
  await page.route('**/narrator/n.open.home.mp3', (r) => {
    tries++;
    return r.abort();
  });
  const errors = await boot(page);
  await page.waitForFunction(() => (window as unknown as W).__game.state().clipsFetchFailed >= 1, null, { timeout: 30_000 });
  await expect(page.locator('.caption.narrator')).toBeVisible({ timeout: 30_000 });
  await waitSteps(page, 60);
  const s = await st(page);
  // The other three cold-open clips (batch 138: four in all) and the two shouts (batch 151).
  expect(s.clipsDecoded).toBe(5);
  expect(tries).toBe(2);
  noErrors(errors.filter((e) => !e.includes('n.open.home') && !e.includes('ERR_FAILED')));
});
