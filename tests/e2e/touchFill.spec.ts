import { expect, test } from '@playwright/test';
import { CONFIG } from '../../src/config';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Batch 141 (owner 2026-12-15, phone video: the picture was 572 x 322 of a 780 x 360 screen;
// chose "fill the whole screen", lifted above a black caption bar). This replaces batch 138's
// check (buttons in a band right of the view): on a touch screen in landscape the picture
// fills the screen's width by showing more of the room, the caption strip under it stays
// free, and the buttons sit on top, on screen, each at least the 44 px target.
// 748x360 is the owner's S25 in full screen (780 wide less the camera cutout); 780x273 is
// the same phone in Chrome with the address bar.
for (const [w, h] of [[780, 360], [748, 360], [780, 273], [915, 412]] as const) {
  test(`phone picture fills the width at ${w}x${h}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = await boot(page, '?tier=phone&pr=1');
    const r = await page.evaluate(() => {
      const c = document.querySelector('canvas.game')!.getBoundingClientRect();
      // Ability stays hidden until it is given (zero size); the shown buttons are checked.
      const b = [...document.querySelectorAll('.btn')].map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0).map((q) => ({ l: q.left, r: q.right, t: q.top, b: q.bottom, w: q.width }));
      return { c: { l: c.left, r: c.right, t: c.top, b: c.bottom }, b };
    });
    const s = await st(page);
    // The whole width, and at least 85% of the screen's area (it was 66% on the owner's phone);
    // the rest is the caption strip under the picture.
    expect(r.c.l).toBeLessThanOrEqual(0.5);
    expect(r.c.r).toBeGreaterThanOrEqual(w - 1);
    expect(((r.c.r - r.c.l) * (r.c.b - r.c.t)) / (w * h)).toBeGreaterThanOrEqual(0.85);
    expect(r.c.b).toBeLessThanOrEqual(h + 0.5);
    expect(s.viewW).toBeGreaterThan(CONFIG.view.width);
    expect(s.viewW).toBeLessThanOrEqual(CONFIG.view.touchMaxWidth);
    // Same shape on screen as in the game: no stretch.
    expect(Math.abs((r.c.r - r.c.l) / (r.c.b - r.c.t) - s.viewW / CONFIG.view.height)).toBeLessThan(0.02);
    expect(r.b.length).toBe(4);
    for (const q of r.b) {
      expect(q.l, JSON.stringify(q)).toBeGreaterThanOrEqual(-0.5);
      expect(q.r).toBeLessThanOrEqual(w + 0.5);
      expect(q.t).toBeGreaterThanOrEqual(-0.5);
      expect(q.b).toBeLessThanOrEqual(h + 0.5);
      expect(q.w).toBeGreaterThanOrEqual(CONFIG.input.minTargetPx - 0.5);
    }
    noErrors(errors);
    await ctx.close();
  });
}

test('phone: the wider view never shows past a room\'s edges, and Mu waits out of sight in the cold open', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 748, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await boot(page, '?tier=phone&pr=1');
  const c0 = await st(page);
  // Cold open: Mu parked past the right edge of what is seen (its left end beyond the view).
  expect(c0.scene).toBe('game');
  expect(c0.cold.muX - CONFIG.coldOpen.muW / 2).toBeGreaterThanOrEqual(c0.camX + c0.viewW);
  for (let id = 0; id < 12; id++) {
    await page.evaluate((i) => (window as unknown as W).__game.enterRoom(i, 40), id);
    const roomW = await page.evaluate(() => (window as unknown as W).__game.roomW());
    for (const x of [40, roomW - 40]) {
      await page.evaluate(([i, px]) => (window as unknown as W).__game.enterRoom(i!, px!), [id, x]);
      await waitSteps(page, 20);
      const s = await st(page);
      expect(s.world.room).toBe(id);
      expect(s.camX, `room ${id} x ${x}`).toBeGreaterThanOrEqual(0);
      expect(s.camX + s.viewW, `room ${id} x ${x}`).toBeLessThanOrEqual(roomW + 0.01);
    }
  }
  noErrors(errors);
  await ctx.close();
});

test('desktop keeps the 960 view', async ({ page }) => {
  const errors = await boot(page);
  expect((await st(page)).viewW).toBe(CONFIG.view.width);
  noErrors(errors);
});

// Batch 144 (owner laptop check 2026-12-18): keyboard and mouse get "Click or press Enter to
// begin"; touch keeps "Tap to begin".
test('phone: the start card still says Tap to begin', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 748, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('/?tier=phone&pr=1');
  await expect(page.locator('.card.tap')).toHaveText('Tap to begin', { timeout: 60_000 });
  await ctx.close();
});

// Batch 146 (owner 2026-12-18): in the cold open only Move and Jump do anything, and the
// Slash and Heal buttons sat over Mu's body; they show again once play reaches the rooms.
test('phone: the cold open shows Jump only; Slash and Heal come back in the rooms', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 748, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await boot(page, '?tier=phone&pr=1');
  expect((await st(page)).scene).toBe('game');
  await waitSteps(page, 30);
  await expect(page.locator('.btn-jump')).toBeVisible();
  await expect(page.locator('.btn-slash')).toBeHidden();
  await expect(page.locator('.btn-heal')).toBeHidden();
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(0, 260));
  await waitSteps(page, 30);
  await expect(page.locator('.btn-slash')).toBeVisible();
  await expect(page.locator('.btn-heal')).toBeVisible();
  noErrors(errors);
  await ctx.close();
});
