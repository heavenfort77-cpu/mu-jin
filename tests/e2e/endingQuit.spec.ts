import { expect, test, type Page } from '@playwright/test';
import { boot, noErrors, waitSteps, type W } from './helpers';

// Playtest fix (window): quitting on the end screen used to replay the whole ending.
const world = (page: Page) => page.evaluate(() => (window as unknown as W).__game.state().world);
const flags = (page: Page) => page.evaluate(() => (window as unknown as W).__game.flags());
const shot = async (page: Page, tag: string) => {
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', `-${tag}.png`) });
};

test('ending: quit on the end screen, Continue: no ending, the world open', async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    for (const k of ['coldOpenDone', 'cableA', 'cling', 'shield', 'matriarchDone', 'eliteDone', 'cableB', 'cordR4', 'cordR6', 'cordR9', 'cordR12', 'muDone']) g.setFlag(k, 1);
    g.setFlag('benchRoom', 3);
  });
  await boot(page);
  await waitSteps(page, 30);
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });
  expect((await world(page)).endState).toBe(2);
  await shot(page, 'nest');
  await page.keyboard.down('d');
  await page.waitForFunction(() => { const w = (window as unknown as W).__game.state().world; return w.px >= w.endSunX - 20; }, null, { timeout: 60_000 });
  await page.keyboard.up('d');
  await waitSteps(page, 20);
  await shot(page, 'light');
  await page.keyboard.press('w');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.endState === 7, null, { timeout: 90_000 });
  expect((await flags(page))['endingSeen']).toBe(1);

  const errors = await boot(page);
  await waitSteps(page, 60);
  const w = await world(page);
  expect(w.room).toBe(3);
  expect(w.endState).toBe(0);
  expect(w.muOn).toBe(false);
  // Past where a fight would start (x 700), up to the docked Mu.
  await page.keyboard.down('d');
  await page.waitForFunction((x) => (window as unknown as W).__game.state().world.px >= x, w.px + 1250, { timeout: 60_000 });
  await page.keyboard.up('d');
  await shot(page, 'after');
  expect((await world(page)).muOn).toBe(false);
  noErrors(errors);
});
