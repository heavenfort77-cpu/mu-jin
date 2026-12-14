import { expect, test } from '@playwright/test';
import { CONFIG, STRINGS, type StringKey } from '../../src/config';
import { boot, noErrors, type W } from './helpers';

// Batch 137 (owner playtest 2026-12-14 22:21: "the captions block sight"; chose "fit to bar,
// bar grows"). The longest narrator line and a Mu line sit inside the letterbox bars, whole
// (nothing clipped), on a phone in landscape, a laptop and a desktop. Batch 139 (owner's phone,
// 2026-12-15: the grown bar hid the dustball on the floor): the bars keep their size; on a
// short screen the narrator's caption also uses a strip kept free under the view, and never
// reaches above the bottom bar. 780x273 is that phone with the browser's address bar.
const longest = (Object.keys(STRINGS) as StringKey[])
  .filter((k) => k.startsWith('n.') && !k.startsWith('n.f.test'))
  .sort((a, b) => STRINGS[b].length - STRINGS[a].length)[0]!;

for (const [w, h] of [[780, 360], [780, 273], [1366, 768], [1920, 1080]] as const) {
  test(`captions inside the bars at ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const errors = await boot(page, '?tier=desktop&pr=1.25');
    const out: Record<string, { top: number; bottom: number; clipped: boolean }> = {};
    for (const [sp, key] of [['narrator', longest], ['mu', 'mu.habitDrift']] as const) {
      await page.evaluate(([s, k]) => (window as unknown as W).__game.say(s === 'mu' ? 0 : 1, k as never), [sp, key]);
      await page.waitForFunction((s) => !document.querySelector('.caption.' + s)!.classList.contains('hidden'), sp);
      out[sp] = await page.evaluate((s) => {
        const e = document.querySelector('.caption.' + s) as HTMLElement;
        const r = e.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, clipped: e.scrollHeight > e.clientHeight + 1 };
      }, sp);
    }
    const c = await page.evaluate(() => {
      const r = document.querySelector('canvas.game')!.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, h: r.height, bar: (window as unknown as W).__game.docBar() };
    });
    expect(c.bar).toBe(CONFIG.doc.bar);
    const bar = (c.bar * c.h) / CONFIG.view.height;
    expect(out['narrator']!.clipped, longest).toBe(false);
    expect(out['narrator']!.top).toBeGreaterThanOrEqual(c.bottom - bar - 0.5);
    expect(out['narrator']!.bottom).toBeLessThanOrEqual(h + 0.5);
    expect(out['mu']!.clipped).toBe(false);
    expect(out['mu']!.top).toBeGreaterThanOrEqual(c.top - 0.5);
    expect(out['mu']!.bottom).toBeLessThanOrEqual(c.top + bar + 0.5);
    noErrors(errors);
  });
}
