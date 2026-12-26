import { expect, test } from '@playwright/test';
import { noErrors, st, waitSteps, withWarm, type W } from './helpers';
import { STRINGS } from '../../src/config';

// Batch 141 (owner 2026-12-15: "the game can save correct but i see neither save point nor
// continue button"): lint nests wear a name plate, a rest says it saved, and the title offers
// "Tap to continue" and "New game" (second tap erases) once there is a save.
const URL = withWarm('?tier=desktop&pr=1.25');

async function tapIn(page: import('@playwright/test').Page): Promise<void> {
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await page.waitForFunction(() => (window as unknown as W).__game.state().phase === 'play', null, { timeout: 60_000 });
}

test('save point and continue: nest plate, Saved notice, Continue and New game on the title', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(URL);
  // A first visit: plain "Tap to begin", no New game button.
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to begin');
  await expect(page.locator('.newgame')).toBeHidden();
  await tapIn(page);

  // A nest away from the hub: its name from a distance, what it does in reach.
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(3, 40));
  await waitSteps(page, 10);
  const nx = (await st(page)).world.nestX;
  expect(nx).toBeGreaterThan(0);
  await page.evaluate((x) => (window as unknown as W).__game.enterRoom(3, x - 900), nx);
  await waitSteps(page, 10);
  expect((await st(page)).world.nestPlate).toBe(0);
  await page.evaluate((x) => (window as unknown as W).__game.enterRoom(3, x - 200), nx);
  await waitSteps(page, 10);
  expect((await st(page)).world.nestPlate).toBe(1);
  await page.evaluate((x) => (window as unknown as W).__game.enterRoom(3, x), nx);
  await waitSteps(page, 30);
  expect((await st(page)).world.nestPlate).toBe(2);

  // Resting there saves, and says so.
  await expect(page.locator('.notice')).toBeHidden();
  // A room's chapter card holds the game while it shows: rest once it has gone.
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });
  await waitSteps(page, 5);
  await page.keyboard.down('ArrowUp');
  await expect(page.locator('.notice')).toHaveText('Saved at the lint nest.');
  await page.keyboard.up('ArrowUp');
  expect((await page.evaluate(() => (window as unknown as W).__game.flags()))['benchRoom']).toBe(3);
  expect(await page.evaluate(() => (window as unknown as W).__game.setFlag('coldOpenDone', 1))).toBe(true);

  // Back on the title: Continue, and it resumes in that nest's room.
  await page.goto(URL);
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to continue');
  await expect(page.locator('.newgame')).toBeVisible();
  await expect(page.locator('.newgame')).toHaveText('New game');
  await tapIn(page);
  await expect(page.locator('.newgame')).toBeHidden();
  const s = await st(page);
  expect(s.scene).toBe('world');
  expect(s.world.room).toBe(3);

  // New game: the first tap asks, the second erases; the title is a first visit again.
  await page.goto(URL);
  await page.locator('.newgame').click();
  await expect(page.locator('.newgame')).toHaveText('Press again to erase your save');
  expect((await st(page)).phase).toBe('tap');
  expect((await page.evaluate(() => (window as unknown as W).__game.flags()))['benchRoom']).toBe(3);
  await page.locator('.newgame').click();
  await expect(page.locator('.newgame')).toBeHidden();
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to begin');
  expect(await page.evaluate(() => (window as unknown as W).__game.flags())).toEqual({});
  await tapIn(page);
  expect((await st(page)).scene).toBe('game');
  noErrors(errors);
});

// Batch 147 (player report on itch 2026-12-18: stuck in the weapon panel, "it says press
// slash to close, but that's not doing anything"): on desktop the panel names its key (J), and
// J closes it. Batch 148: the hint does not name Esc (a full-page game in the browser exits
// full page on Esc); Esc still shuts the panel in a window, without opening the menu.
test('desktop: the nest loadout panel names J and click, and J, a left click or Esc close it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(URL);
  await tapIn(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(3, 40));
  await waitSteps(page, 10);
  const nx = (await st(page)).world.nestX;
  await page.evaluate((x) => (window as unknown as W).__game.enterRoom(3, x), nx);
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });
  await waitSteps(page, 5);
  await page.keyboard.down('ArrowUp');
  await waitSteps(page, 5);
  await page.keyboard.up('ArrowUp');
  for (const key of ['j', 'click', 'Escape']) {
    await page.keyboard.press('ArrowDown');
    await waitSteps(page, 5);
    expect((await st(page)).world.gearOpen, 'open before ' + key).toBe(true);
    if (key === 'click') await page.mouse.click(300, 300);
    else await page.keyboard.press(key);
    await waitSteps(page, 5);
    const s = await st(page);
    expect(s.world.gearOpen, key + ' closes').toBe(false);
    expect(s.menuOpen, key + ' opens no menu').toBe(false);
  }
  expect(STRINGS['gear.help']).toContain('J/click close');
  expect(STRINGS['gear.help']).not.toContain('Esc');
  expect(errors).toEqual([]);
});

// Batch 148 (owner 2026-12-18, "esc in full page"): the browser keeps Esc for leaving full
// page, so leaving full page pauses the game; a window that was never full page does not.
test('leaving full page opens the pause menu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  // The screen stays 1280 x 720 while the page's size changes (Playwright's own resize moves
  // the screen with it).
  const cdp = await page.context().newCDPSession(page);
  const size = (width: number, height: number) =>
    cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false, screenWidth: 1280, screenHeight: 720 });
  await size(1280, 720);
  await page.goto(URL);
  await tapIn(page);
  await waitSteps(page, 30);
  expect((await st(page)).menuOpen).toBe(false);
  await size(1100, 640);
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === true, null, { timeout: 10_000 });
  await page.keyboard.press('p');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === false, null, { timeout: 10_000 });
  // Resizing a page that is not full page leaves play alone.
  await size(1000, 600);
  await waitSteps(page, 30);
  expect((await st(page)).menuOpen).toBe(false);
  expect(errors).toEqual([]);
});

// Batch 150 (post-jam player: "wish attack was mapped to the mouse"): on desktop a left click
// on the picture slashes; a click on a menu does not reach play.
test('desktop: a left click on the picture slashes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(URL);
  await tapIn(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 300));
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });
  await waitSteps(page, 10);
  expect((await st(page)).world.slashUsed).toBe(0);
  const box = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await waitSteps(page, 6);
  await page.mouse.up();
  await waitSteps(page, 6);
  expect((await st(page)).world.slashUsed).toBe(1);
  expect(errors).toEqual([]);
});
