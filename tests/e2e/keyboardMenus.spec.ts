import { expect, test, type Page } from '@playwright/test';
import { boot, noErrors, st, waitRaf, waitSteps, withWarm, type W } from './helpers';

// Playtest fault "keys" (2026-12-26): a keyboard-only player could not use the menus. Every
// press here is a real key press.
const URL = withWarm('?tier=desktop&pr=1.25');

const focused = (page: Page) => page.evaluate(() => (document.activeElement === document.body ? '' : (document.activeElement?.textContent ?? '')));
const flags = (page: Page) => page.evaluate(() => (window as unknown as W).__game.flags());
const inPlay = (page: Page) => page.waitForFunction(() => (window as unknown as W).__game.state().phase === 'play', null, { timeout: 60_000 });
const menu = (page: Page, on: boolean) => page.waitForFunction((o) => (window as unknown as W).__game.state().menuOpen === o, on, { timeout: 10_000 });

async function savedTitle(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(URL);
  await page.evaluate(() => (window as unknown as W).__game.setFlag('coldOpenDone', 1));
  await page.goto(URL);
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to continue');
  return errors;
}

async function openRoom(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 300));
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });
  await waitSteps(page, 30);
}

test('title: Enter on New game asks, then erases; the old save does not start', async ({ page }) => {
  const errors = await savedTitle(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await focused(page)).toBe('New game');
  await page.keyboard.press('Enter');
  await waitRaf(page, 3);
  expect((await st(page)).phase).toBe('tap');
  await expect(page.locator('.newgame')).toHaveText('Press again to erase your save');
  // A held Enter does not answer the question by itself.
  await page.keyboard.down('Enter');
  expect(await flags(page)).toEqual({});
  await page.keyboard.down('Enter');
  await waitRaf(page, 3);
  expect((await st(page)).phase).toBe('tap');
  await page.keyboard.up('Enter');
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to begin');
  // No button has the focus now: Enter begins.
  await page.keyboard.press('Enter');
  await inPlay(page);
  expect((await st(page)).scene).toBe('game');
  noErrors(errors);
});

test('title: a key held down on New game asks once and erases nothing', async ({ page }) => {
  const errors = await savedTitle(page);
  await page.keyboard.press('ArrowUp');
  expect(await focused(page)).toBe('New game');
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect((await flags(page))['coldOpenDone']).toBe(1);
  expect((await st(page)).phase).toBe('tap');
  noErrors(errors);
});

test('title: arrows walk the buttons with a ring, the Bestiary opens, scrolls and closes by key', async ({ page }) => {
  // A window small enough for the list to need its scroll.
  await page.setViewportSize({ width: 800, height: 450 });
  const errors = await savedTitle(page);
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('Bestiary');
  expect(await page.locator('.bestbtn').evaluate((e) => getComputedStyle(e).outlineStyle + ' ' + getComputedStyle(e).outlineWidth)).toBe('solid 3px');
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('New game');
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('');
  await page.keyboard.press('ArrowDown');
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await expect(page.locator('.bestiary')).toBeVisible();
    expect((await st(page)).phase).toBe('tap');
    const top = () => page.locator('.bestiary').evaluate((e) => e.scrollTop);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const low = await top();
    expect(low).toBeGreaterThan(0);
    await page.keyboard.press('ArrowUp');
    expect(await top()).toBeLessThan(low);
    // Tab reaches Close and never a button hidden under the list.
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('Close');
    await page.keyboard.press('Tab');
    expect(['', 'Close']).toContain(await focused(page));
    await page.keyboard.press('Escape');
    await expect(page.locator('.bestiary')).toBeHidden();
    expect(await focused(page)).toBe('Bestiary');
  }
  // Past the buttons, Space continues the save.
  await page.keyboard.press('ArrowUp');
  expect(await focused(page)).toBe('');
  await page.keyboard.press('Space');
  await inPlay(page);
  expect((await st(page)).scene).toBe('world');
  noErrors(errors);
});

test('pause menu: Resume is focused, arrows walk, Space and Enter press once, closing gives the keys back', async ({ page }) => {
  const errors = await boot(page);
  await openRoom(page);
  await page.keyboard.press('Escape');
  await menu(page, true);
  expect(await focused(page)).toBe('Resume');
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('Bestiary');
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('Voice: on');
  await page.keyboard.press('Space');
  expect(await focused(page)).toBe('Voice: off');
  await page.keyboard.press('Enter');
  expect(await focused(page)).toBe('Voice: on');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect(await focused(page)).toBe('Resume');
  await page.keyboard.press('ArrowUp');
  expect(await focused(page)).toBe('Load save code');
  await page.keyboard.press('ArrowDown');
  expect(await focused(page)).toBe('Resume');

  // Space on Resume closes the menu and is not a jump.
  await page.keyboard.press('Space');
  await menu(page, false);
  expect(await focused(page)).toBe('');
  for (let i = 0; i < 6; i++) {
    await waitSteps(page, 2);
    expect((await st(page)).onGround, 'the closing key does not jump').toBe(true);
  }
  // The next Space jumps and opens nothing.
  await page.keyboard.down('Space');
  await page.waitForFunction(() => (window as unknown as W).__game.state().onGround === false, null, { timeout: 10_000 });

  // Pausing with Jump still down: its repeats press nothing, and Esc closes.
  await page.keyboard.press('Escape');
  await menu(page, true);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await waitRaf(page, 3);
  expect((await st(page)).menuOpen).toBe(true);
  await page.keyboard.press('Escape');
  await menu(page, false);
  expect(await focused(page)).toBe('');
  noErrors(errors);
});

test('save code box: every letter types, P does not close the menu, Esc does', async ({ page }) => {
  const errors = await boot(page);
  await openRoom(page);
  await page.keyboard.press('Escape');
  await menu(page, true);
  await page.locator('.code').focus();
  const text = 'MUJ-wasdjklp ABC p end';
  await page.keyboard.type(text);
  await expect(page.locator('.code')).toHaveValue(text);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('x');
  await expect(page.locator('.code')).toHaveValue('MUJ-wasdjklp ABC p enxd');
  expect((await st(page)).menuOpen).toBe(true);
  await page.keyboard.press('Escape');
  await menu(page, false);
  expect(await focused(page)).toBe('');
  noErrors(errors);
});
