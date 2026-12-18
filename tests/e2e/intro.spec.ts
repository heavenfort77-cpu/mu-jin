import { expect, test } from '@playwright/test';
import { withWarm, type G } from './helpers';

// Batch 134: the V logo, then the splash under the "Tap to begin" card; Enter skips the logo
// (it does not begin the game); the splash and its canvas are gone once play begins.
test('logo, skip to the splash, begin: the intro leaves nothing behind', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(withWarm('?tier=desktop&pr=1.25'));
  await expect(page.locator('canvas.intro')).toHaveCount(1);
  await expect(page.locator('canvas.intro.splash')).toHaveCount(0);
  await expect(page.locator('.card.tap')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('canvas.intro.splash')).toHaveCount(1);
  await expect(page.locator('.card.tap.over-splash')).toHaveText('Click or press Enter to begin');
  expect(await page.evaluate(() => (window as unknown as { __game: G }).__game.state().phase)).toBe('tap');
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await page.waitForFunction(() => (window as unknown as { __game: G }).__game.state().phase === 'play', null, { timeout: 60_000 });
  await expect(page.locator('canvas.intro')).toHaveCount(0);
  await expect(page.locator('.card.over-splash')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the harness scenes keep the plain card (no intro)', async ({ page }) => {
  await page.goto(withWarm('?scene=reference&tier=desktop&pr=1.25'));
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to begin');
  await expect(page.locator('canvas.intro')).toHaveCount(0);
});
