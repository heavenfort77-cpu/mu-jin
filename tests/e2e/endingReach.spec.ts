import { expect, test, type Page } from '@playwright/test';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Playtest fix (ending): a reload between Mu's fall and "Stay in the light" used to lose the
// ending for good. Continue must find the family waiting, with the win's stats kept in the save.
const world = (page: Page) => page.evaluate(() => (window as unknown as W).__game.state().world);
const flags = (page: Page) => page.evaluate(() => (window as unknown as W).__game.flags());
const chapterGone = (page: Page) => page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });

test('ending: win, reload before the light, Continue, walk to the light, back to the hub', async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    for (const k of ['coldOpenDone', 'cableA', 'cling', 'shield', 'matriarchDone', 'eliteDone', 'cableB', 'cordR4', 'cordR6', 'cordR9', 'cordR12']) g.setFlag(k, 1);
    g.setFlag('playS', 600);
    g.setFlag('deaths', 2);
    g.setFlag('benchRoom', 3);
  });
  await boot(page);
  await page.keyboard.down('d');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.muOn === true, null, { timeout: 60_000 });
  await page.keyboard.up('d');
  await page.evaluate(() => (window as unknown as W).__game.muOverheat());
  await page.waitForFunction(() => (window as unknown as W).__game.flags()['muDone'] === 1, null, { timeout: 30_000 });
  const won = await flags(page);
  expect(won['endingSeen'] ?? 0).toBe(0);
  expect(won['winS']).toBeGreaterThanOrEqual(600);
  expect(won['winDeaths']).toBe(2);

  const errors = await boot(page);
  await waitSteps(page, 30);
  await chapterGone(page);
  const w0 = await world(page);
  expect(w0.room).toBe(3);
  expect(w0.endState).toBe(2);
  expect(w0.muOn).toBe(false);
  await page.keyboard.down('d');
  await page.waitForFunction(() => { const w = (window as unknown as W).__game.state().world; return w.px >= w.endSunX - 20; }, null, { timeout: 60_000 });
  await page.keyboard.up('d');
  await waitSteps(page, 20);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.keyboard.press('w');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.endState === 7, null, { timeout: 90_000 });
  await waitSteps(page, 120);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '-screen.png') });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.room === 0, null, { timeout: 30_000 });
  const end = await flags(page);
  expect(end['endingSeen']).toBe(1);
  expect(end['winS']).toBe(won['winS']);
  expect((await st(page)).errorShown).toBe(false);
  noErrors(errors);
});
