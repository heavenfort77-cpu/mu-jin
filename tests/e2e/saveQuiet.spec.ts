import { expect, test } from '@playwright/test';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Batch 140. Storage writes are synchronous: CI runs 161 and 162 each logged one long frame
// (152 ms, 74 ms) in the world-step section that holds the narrator's callback, in Mu's fight,
// where a narrator "first" wrote the save. Soft changes now wait for a moment outside play.
test('soft saves: no storage write during Mu\'s fight; the pause menu writes them', async ({ page }) => {
  const errors = await boot(page);
  await waitSteps(page, 60);
  await page.evaluate(() => (window as unknown as W).__game.perfFight('mu4'));
  const g = () => page.evaluate(() => ({ w: (window as unknown as W).__game.saveWrites(), d: (window as unknown as W).__game.saveDirty() }));
  const before = await g();
  // The fight's first narrator lines and Mu's field-guide sighting fall inside these steps
  // (measured on b187d82: writes at fight steps 240 and 265).
  await page.waitForFunction(() => (window as unknown as W).__game.saveDirty() === true, null, { timeout: 60_000 });
  await waitSteps(page, 600);
  const mid = await g();
  expect((await st(page)).world.muOn).toBe(true);
  expect(mid.d).toBe(true);
  expect(mid.w).toBe(before.w);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === true);
  const after = await g();
  expect(after.w).toBe(before.w + 1);
  expect(after.d).toBe(false);
  // What waited is in storage now: a reload keeps the field guide's Mu sighting.
  const stored = await page.evaluate(() => {
    let found = false;
    for (let i = 0; i < localStorage.length; i++) {
      const v = localStorage.getItem(localStorage.key(i)!)!;
      if (v.includes('"flags"')) found = v === JSON.stringify(JSON.parse(v)) && v.includes('nar0');
    }
    return found;
  });
  expect(stored).toBe(true);
  noErrors(errors);
});

test('soft saves: a hidden tab writes them', async ({ page }) => {
  const errors = await boot(page);
  await waitSteps(page, 60);
  await page.evaluate(() => (window as unknown as W).__game.perfFight('mu4'));
  await page.waitForFunction(() => (window as unknown as W).__game.saveDirty() === true, null, { timeout: 60_000 });
  const w0 = await page.evaluate(() => (window as unknown as W).__game.saveWrites());
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate(() => (window as unknown as W).__game.saveDirty())).toBe(false);
  expect(await page.evaluate(() => (window as unknown as W).__game.saveWrites())).toBe(w0 + 1);
  noErrors(errors);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  // Batch 140: the Pause button showed "Paused", wider than its 44 px box; "Ability" was
  // wider than a button shrunk to 44 px (batch 138). Labels now scale with the button.
  test('every touch button label fits inside its button', async ({ page }) => {
    const errors = await boot(page);
    // The Ability button is hidden until a weapon gives a move: shown here so it is measured.
    await page.evaluate(() => (window as unknown as W).__game.setAbility(true));
    await expect(page.locator('.btn-ability')).toBeVisible();
    const rows = await page.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d')!;
      return [...document.querySelectorAll<HTMLElement>('.btn')].map((b) => {
        const cs = getComputedStyle(b, '::after');
        c.font = cs.font;
        const label = b.getAttribute('data-label') ?? '';
        return { cls: b.className, label, text: c.measureText(label).width, box: b.clientWidth };
      });
    });
    expect(rows.length).toBe(5);
    for (const r of rows) expect(r.text, r.cls + ' "' + r.label + '"').toBeLessThanOrEqual(r.box - 2);
    expect(await page.locator('.btn-pause').getAttribute('aria-label')).toBe('Pause');
    noErrors(errors);
  });
});
