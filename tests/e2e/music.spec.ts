import { expect, test } from '@playwright/test';
import { CONFIG } from '../../src/config';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Music (decision 146, batch 23b), shipped as files beside the page (decision 147).
test('music: theme in the cold open, room cues on room change, within the decode cap', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  const on = (await st(page)).music.on;
  test.skip(!on, 'no music pack in the page yet');
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === 'theme', null, { timeout: 30_000 });
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 420));
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === 'thicket', null, { timeout: 30_000 });
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(2, 200));
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === 'den', null, { timeout: 30_000 });
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(0, 400));
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === 'home', null, { timeout: 30_000 });
  await waitSteps(page, 30);
  const m = (await st(page)).music;
  expect(m.errors).toBe(0);
  expect(m.held).toBeLessThanOrEqual(CONFIG.music.cacheMax);
  // One start per cue change, none per frame.
  expect(m.starts).toBeLessThanOrEqual(6);
  console.log(`MUSIC starts ${m.starts} decoded ${m.decoded} held ${m.held} evictions ${m.evictions} duck writes ${m.duckWrites} stings ${m.stings}`);
  noErrors(errors);
});

// Decision 147: a music file the server cannot give is retried once, then that room is
// silent; the game plays on with no other error.
test('music: a blocked music file leaves its room silent and the game running', async ({ page }) => {
  test.setTimeout(120_000);
  await page.route('**/music/den.mp3', (r) => r.abort());
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 420));
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === 'thicket', null, { timeout: 30_000 });
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(2, 200));
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.fetchFailures >= 1, null, { timeout: 30_000 });
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === '', null, { timeout: 30_000 });
  await waitSteps(page, 60);
  const m = (await st(page)).music;
  expect(m.fetches).toBeGreaterThanOrEqual(2);
  noErrors(errors.filter((e) => !e.includes('den.mp3') && !e.includes('ERR_FAILED')));
});
