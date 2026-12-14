import { expect, test } from '@playwright/test';
import { CONFIG } from '../../src/config';
import { boot, noErrors } from './helpers';

// Batch 138 (owner playtest 2026-12-14: "on phones the touch buttons cover the right edge of
// the play area"): on a touch screen in landscape the buttons sit in a band right of the game
// view, none over it, each at least the 44 px target.
for (const [w, h] of [[780, 360], [780, 310], [915, 412]] as const) {
  test(`touch buttons clear of the view at ${w}x${h}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = await boot(page, '?tier=phone&pr=1');
    const r = await page.evaluate(() => {
      const c = document.querySelector('canvas.game')!.getBoundingClientRect();
      // Ability stays hidden until it is given (zero size); the shown buttons are checked.
      const b = [...document.querySelectorAll('.diamond .btn')].map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0).map((q) => ({ l: q.left, r: q.right, t: q.top, b: q.bottom, w: q.width }));
      return { c: { l: c.left, r: c.right, t: c.top, b: c.bottom }, b };
    });
    expect(r.b.length).toBe(3);
    for (const q of r.b) {
      expect(q.l, JSON.stringify(q)).toBeGreaterThanOrEqual(r.c.r - 0.5);
      expect(q.r).toBeLessThanOrEqual(w + 0.5);
      expect(q.b).toBeLessThanOrEqual(h + 0.5);
      expect(q.w).toBeGreaterThanOrEqual(CONFIG.input.minTargetPx - 0.5);
    }
    noErrors(errors);
    await ctx.close();
  });
}
