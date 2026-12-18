import { expect, test } from '@playwright/test';
import { noErrors, st, withWarm, type W } from './helpers';

// Batch 142 (owner 2026-12-15: a bestiary on the title screen and in the pause menu, for
// players who missed the species card in play; an entry shows once its creature has been met).
const URL = withWarm('?tier=desktop&pr=1.25');

test('bestiary: empty on a first visit, met creatures with pictures after, on the title and in the pause menu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(URL);
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to begin');
  // First visit: the button is there, nothing is met, no picture is drawn.
  await page.locator('.bestbtn').click();
  await expect(page.locator('.bestiary')).toBeVisible();
  await expect(page.locator('.bcount')).toHaveText('0 of 11 met');
  await expect(page.locator('.bent')).toHaveCount(11);
  await expect(page.locator('.bent.unmet')).toHaveCount(11);
  // A key press with the list open does not start the game.
  await page.keyboard.press('Space');
  expect((await st(page)).phase).toBe('tap');
  await page.locator('.bclose').click();
  await expect(page.locator('.bestiary')).toBeHidden();

  // A save that has met the mite, both hairballs, Mu, the larva, the Warden, the silverfish,
  // the flea and the Prism (not the Matriarch, not the roach).
  await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    g.setFlag('doc', 0x77);
    g.setFlag('doc2', 0xb);
    g.setFlag('coldOpenDone', 1);
  });
  await page.goto(URL);
  await expect(page.locator('.card.tap')).toHaveText('Click or press Enter to continue');
  await page.locator('.bestbtn').click();
  await expect(page.locator('.bcount')).toHaveText('9 of 11 met');
  await expect(page.locator('.bent.unmet')).toHaveCount(2);
  await expect(page.locator('.bname').first()).toHaveText('DUST MITE');
  await expect(page.locator('.blatin').first()).toHaveText('Acarus pulvereus');
  await page.waitForFunction(() => (window as unknown as W).__game.state().bestiaryDrawn === 9, null, { timeout: 60_000 });
  // Each met entry's picture has something in it; an unmet one is blank.
  const filled = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLCanvasElement>('.bent')].map((row) => {
      const c = row.querySelector('canvas')!;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
      return { unmet: row.classList.contains('unmet'), share: n / (c.width * c.height) };
    }),
  );
  for (const f of filled) {
    if (f.unmet) expect(f.share).toBe(0);
    else expect(f.share).toBeGreaterThan(0.02);
  }
  // Batch 143: a size bar under each met entry only; Mu's bar fills its track; the dustball's
  // bar is the same width in every entry; every bar is on screen and at least 2 px wide.
  await expect(page.locator('.bsize')).toHaveCount(9);
  await expect(page.locator('.bent.unmet .bsize')).toHaveCount(0);
  await expect(page.locator('.bsrow')).toHaveCount(18);
  const bars = await page.evaluate(() =>
    [...document.querySelectorAll('.bsize')].map((box) => {
      const r = [...box.querySelectorAll('.bsrow')].map((row) => ({
        bar: row.querySelector('.bsbar')!.getBoundingClientRect().width,
        track: row.querySelector('.bstrack')!.getBoundingClientRect().width,
        mm: row.querySelector('.bsmm')!.textContent,
      }));
      return { name: box.parentElement!.querySelector('.bname')!.textContent, c: r[0]!, you: r[1]! };
    }),
  );
  const mu = bars.find((b) => b.name === 'THE PREDATOR')!;
  expect(mu.c.bar).toBeCloseTo(mu.c.track, 0);
  for (const b of bars) {
    expect(b.c.track, b.name!).toBeGreaterThan(100);
    expect(b.c.bar, b.name!).toBeGreaterThanOrEqual(2);
    expect(b.you.bar).toBeCloseTo(bars[0]!.you.bar, 0);
    expect(b.you.mm).toBe(bars[0]!.you.mm);
    expect(b.c.mm).toMatch(/^\d+\.\d mm$/);
  }
  await page.locator('.bclose').click();

  // The game still starts after the early bake, and the pause menu has the same list.
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await page.waitForFunction(() => (window as unknown as W).__game.state().phase === 'play', null, { timeout: 60_000 });
  await expect(page.locator('.bestbtn')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === true);
  await page.getByRole('button', { name: 'Bestiary' }).click();
  await expect(page.locator('.bestiary')).toBeVisible();
  await expect(page.locator('.bcount')).toHaveText('9 of 11 met');
  await page.waitForFunction(() => (window as unknown as W).__game.state().bestiaryDrawn === 9);
  // Escape closes the list first, then the menu.
  await page.keyboard.press('Escape');
  await expect(page.locator('.bestiary')).toBeHidden();
  expect((await st(page)).menuOpen).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === false);
  noErrors(errors);
});
