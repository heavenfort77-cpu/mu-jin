import { expect, test, type Page } from '@playwright/test';
import { CONFIG } from '../../src/config';
import { noErrors, st, waitSteps, withWarm, type W } from './helpers';

// Playtest 2026-12-26, fault "settings": the pause menu's Sound, Music and "Less flashing and
// shaking" switches act at once and survive a reload. SHOTS=dir also saves pictures.
const URL = withWarm('?tier=desktop&pr=1.25');
const shot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

async function start(page: Page): Promise<void> {
  await page.goto(URL);
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await page.waitForFunction(() => (window as unknown as W).__game.state().phase === 'play', null, { timeout: 60_000 });
}
const enterHub = (page: Page) => page.evaluate(() => (window as unknown as W).__game.enterRoom(0, 400));
const menu = async (page: Page, open: boolean): Promise<void> => {
  await page.keyboard.press('p');
  await page.waitForFunction((o) => (window as unknown as W).__game.state().menuOpen === o, open);
};

test('pause menu switches: sound, music, less flashing; at once, saved, kept after a reload', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await start(page);
  await enterHub(page);
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === 'home', null, { timeout: 30_000 });
  await menu(page, true);
  const b = (t: string) => page.locator('.ptoggles button', { hasText: t });
  await expect(b('Sound')).toHaveText('Sound: on');
  await expect(b('Music')).toHaveText('Music: on');
  await expect(b('flashing')).toHaveText('Less flashing and shaking: off');
  await b('Sound').click();
  await b('Music').click();
  await b('flashing').click();
  await expect(b('Sound')).toHaveText('Sound: off');
  await expect(b('Voice')).toHaveText('Voice: on');
  let s = await st(page);
  expect(s.music.playing).toBe('');
  expect(s.reduceMotion).toBe(true);
  expect(s.voice).toBe(false);
  await menu(page, false);
  await waitSteps(page, 30);
  s = await st(page);
  expect(s.audioCtx).toBe('running');
  expect(s.masterGain).toBe(0);
  // Captions go on without a sound.
  await page.evaluate(() => (window as unknown as W).__game.say(0, 'mu.start'));
  await page.waitForFunction(() => (window as unknown as W).__game.state().caption !== null);

  await start(page);
  await enterHub(page);
  await waitSteps(page, 30);
  s = await st(page);
  expect([s.masterGain, s.music.playing, s.reduceMotion, s.voice]).toEqual([0, '', true, false]);
  await menu(page, true);
  await b('Sound').click();
  await b('Music').click();
  await menu(page, false);
  await page.waitForFunction(() => (window as unknown as W).__game.state().music.playing === 'home', null, { timeout: 30_000 });
  await waitSteps(page, 10);
  s = await st(page);
  expect(s.masterGain).toBeCloseTo(CONFIG.audio.masterGain, 5);
  expect([s.voice, s.reduceMotion, s.audioCtx]).toEqual([true, true, 'running']);
  noErrors(errors);
});

test('the browser\'s reduced motion starts "less flashing" on until the player chooses', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  expect((await st(page)).reduceMotion).toBe(true);
  await menu(page, true);
  await page.locator('.ptoggles button', { hasText: 'flashing' }).click();
  expect((await st(page)).reduceMotion).toBe(false);
  await start(page);
  expect((await st(page)).reduceMotion).toBe(false);
});

for (const [w, h] of [[748, 360], [960, 540], [1280, 720]] as const) {
  test(`the pause menu's every button can be reached at ${w}x${h}; the saving-off notice clears the room stamp`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
    });
    await page.setViewportSize({ width: w, height: h });
    await start(page);
    await enterHub(page);
    await waitSteps(page, 60);
    const n = (await page.locator('.notice').boundingBox())!;
    const c = (await page.locator('canvas.game').boundingBox())!;
    await shot(page, `notice-${w}`);
    const W2 = CONFIG.world;
    const below = Math.max(CONFIG.doc.stampY, W2.goalLineY, W2.goalLineYTouch) + 6;
    expect(n.y).toBeGreaterThan(c.y + (below * c.height) / CONFIG.view.height);
    await menu(page, true);
    await shot(page, `pause-${w}`);
    const btns = page.locator('.pause button');
    for (let i = 0; i < (await btns.count()); i++) {
      await btns.nth(i).scrollIntoViewIfNeeded();
      const r = (await btns.nth(i).boundingBox())!;
      // Scroll positions are whole pixels, boxes are not: 1 px either way.
      expect(r.y).toBeGreaterThanOrEqual(-1);
      expect(r.y + r.height).toBeLessThanOrEqual(h + 1);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(w);
      expect(await btns.nth(i).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    }
    expect((await page.locator('.pause .code').boundingBox())!.height).toBeGreaterThanOrEqual(60);
    await shot(page, `pause-end-${w}`);
  });
}
