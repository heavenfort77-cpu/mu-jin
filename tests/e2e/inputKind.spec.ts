import { expect, test, type Page } from '@playwright/test';
import { CONFIG, STRINGS } from '../../src/config';
import { boot, noErrors, st, waitRaf, waitSteps, type W } from './helpers';

// Playtest fix (device): a laptop with a touchscreen was treated as a phone for good. The touch
// buttons and the hints now follow the input he really uses; the picture's layout keeps the
// main pointer found at load.
const PHONE = { viewport: { width: 748, height: 360 }, hasTouch: true, isMobile: true };
const LAPTOP = { viewport: { width: 1366, height: 768 }, hasTouch: true, isMobile: false };

// Records every text the game draws on a canvas.
async function recordText(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __texts: Set<string> };
    w.__texts = new Set();
    const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (this: CanvasRenderingContext2D, t: string, x: number, y: number) {
      w.__texts.add(t);
      f.call(this, t, x, y);
    };
  });
}
// A real touchscreen laptop's main pointer is its touchpad; the emulated one says "coarse".
async function touchpadFirst(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => {
      const r = mm(q);
      if (!/\((pointer|hover)/.test(q)) return r;
      return new Proxy(r, { get: (t, k) => (k === 'matches' ? !/coarse|none/.test(q) : Reflect.get(t, k)) });
    };
  });
}
async function drawn(page: Page): Promise<string[]> {
  await page.evaluate(() => (window as unknown as { __texts: Set<string> }).__texts.clear());
  await waitRaf(page, 6);
  await waitSteps(page, 6);
  return page.evaluate(() => [...(window as unknown as { __texts: Set<string> }).__texts]);
}
async function toR1(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 320));
  await page.waitForFunction(() => !(window as unknown as W).__game.state().world.chapterOn);
  await waitSteps(page, 10);
}
const rect = (page: Page) => page.evaluate(() => JSON.stringify(document.querySelector('canvas.game')!.getBoundingClientRect()));

test('touch laptop, main pointer reported as touch: a game key hides the buttons, drops the held stick and button and shows key hints; a touch brings them back', async ({ browser }) => {
  const ctx = await browser.newContext(LAPTOP);
  const page = await ctx.newPage();
  await recordText(page);
  const errors = await boot(page);
  await toR1(page);
  expect((await st(page)).touchUi).toBe(true);
  expect(await drawn(page)).toContain(STRINGS['glyph.slashTouch']);
  const r0 = await rect(page);
  const cdp = await ctx.newCDPSession(page);
  const heal = (await page.locator('.btn-heal').boundingBox())!;
  // A finger holds the stick right, another holds Heal; then a key is pressed.
  const stick = { x: 250, y: 500, id: 1 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...stick, x: 200 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [stick] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick, { x: heal.x + 20, y: heal.y + 20, id: 2 }] });
  await page.waitForFunction(() => (window as unknown as W).__game.state().moveX > 0.5);
  await expect(page.locator('.btn-heal')).toHaveClass(/held/);
  await page.keyboard.press('KeyL');
  await waitSteps(page, 4);
  const s = await st(page);
  expect(s.touchUi).toBe(false);
  expect(s.moveX).toBe(0);
  for (const c of ['.diamond', '.btn-pause', '.stick', '.stick-zone', '.btn-heal']) await expect(page.locator(c)).toBeHidden();
  await expect(page.locator('.btn.held')).toHaveCount(0);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const keys = await drawn(page);
  expect(keys).toContain(STRINGS['glyph.slash']);
  expect(keys).not.toContain(STRINGS['glyph.slashTouch']);
  // The picture itself never moves or resizes on a switch.
  expect(await rect(page)).toBe(r0);
  // More keys write nothing to the buttons again (no flicker).
  await page.evaluate(() => {
    const w = window as unknown as { __muts: number };
    w.__muts = 0;
    const o = new MutationObserver((l) => (w.__muts += l.length));
    for (const e of document.querySelectorAll('.diamond, .btn, .stick, .stick-zone')) o.observe(e, { attributes: true });
  });
  // A mouse is not a touch (the right button: a left click would use up the slash hint).
  await page.mouse.click(300, 400, { button: 'right' });
  for (const k of ['KeyA', 'KeyD', 'Space']) await page.keyboard.press(k);
  await waitSteps(page, 10);
  expect((await st(page)).touchUi).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { __muts: number }).__muts)).toBe(0);
  // A real touch on the left half: buttons and touch hints come back and that touch steers.
  await toR1(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 250, y: 500, id: 3 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 500, id: 3 }] });
  await page.waitForFunction(() => (window as unknown as W).__game.state().moveX < -0.5);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForFunction(() => (window as unknown as W).__game.state().moveX === 0);
  await toR1(page);
  await expect(page.locator('.btn-jump')).toBeVisible();
  await expect(page.locator('.btn-pause')).toBeVisible();
  expect(await drawn(page)).toContain(STRINGS['glyph.slashTouch']);
  expect(await rect(page)).toBe(r0);
  noErrors(errors);
  await ctx.close();
});

test('touch laptop, main pointer a touchpad: starts with keys and mouse; a touch brings the buttons, a menu tap does not', async ({ browser }) => {
  const ctx = await browser.newContext(LAPTOP);
  const page = await ctx.newPage();
  await recordText(page);
  await touchpadFirst(page);
  await page.goto('/?tier=desktop&pr=1&warmgpu=0');
  await expect(page.locator('.card.tap')).toHaveText(STRINGS['boot.tapDesk'], { timeout: 60_000 });
  const errors = await boot(page);
  await toR1(page);
  const s = await st(page);
  expect(s.touchUi).toBe(false);
  expect(s.viewW).toBe(CONFIG.view.width);
  await expect(page.locator('.btn')).toHaveCount(0);
  expect(await drawn(page)).toContain(STRINGS['glyph.slash']);
  await page.keyboard.press('KeyP');
  await expect(page.locator('.pause')).toBeVisible();
  await page.locator('.pause .pbtn').first().tap();
  await expect(page.locator('.pause')).toBeHidden();
  expect((await st(page)).touchUi).toBe(false);
  await page.touchscreen.tap(900, 400);
  await expect(page.locator('.btn-jump')).toBeVisible();
  expect((await st(page)).touchUi).toBe(true);
  expect((await st(page)).viewW).toBe(CONFIG.view.width);
  expect(await drawn(page)).toContain(STRINGS['glyph.slashTouch']);
  await page.keyboard.press('KeyD');
  await expect(page.locator('.btn-jump')).toBeHidden();
  // A tall window on a laptop is not a phone to turn.
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForFunction(() => document.querySelector('canvas.game')!.getBoundingClientRect().width <= 700);
  expect((await st(page)).rotateBlock).toBe(false);
  noErrors(errors);
  await ctx.close();
});

test('the start card follows the input: a key on a touch device names the keys', async ({ browser }) => {
  const ctx = await browser.newContext(LAPTOP);
  const page = await ctx.newPage();
  await page.goto('/?tier=desktop&pr=1&warmgpu=0');
  const card = page.locator('.card.tap');
  await expect(card).toHaveText(STRINGS['boot.tap'], { timeout: 60_000 });
  await page.keyboard.press('KeyD');
  await expect(card).toHaveText(STRINGS['boot.tapDesk']);
  await card.tap();
  await page.waitForFunction(() => (window as unknown as W).__game.state().phase === 'play', null, { timeout: 60_000 });
  expect((await st(page)).touchUi).toBe(true);
  await ctx.close();
});

test('phone: buttons and touch hints stay through play and typing a save code; portrait still asks to turn', async ({ browser }) => {
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await recordText(page);
  const errors = await boot(page, '?tier=phone&pr=1');
  await toR1(page);
  const s = await st(page);
  expect(s.touchUi).toBe(true);
  expect(s.viewW).toBeGreaterThan(CONFIG.view.width);
  expect(await drawn(page)).toContain(STRINGS['glyph.slashTouch']);
  const r0 = await rect(page);
  await page.locator('.btn-jump').tap();
  await page.locator('.btn-pause').tap();
  await expect(page.locator('.pause')).toBeVisible();
  await page.locator('textarea.code').focus();
  await page.keyboard.press('KeyL');
  expect((await st(page)).touchUi).toBe(true);
  await page.locator('.pause .pbtn').first().tap();
  await expect(page.locator('.btn-jump')).toBeVisible();
  // A keyboard on a phone or tablet: key hints, the same picture, and portrait still blocks.
  await page.keyboard.press('KeyD');
  await expect(page.locator('.btn-jump')).toBeHidden();
  expect(await rect(page)).toBe(r0);
  await page.setViewportSize({ width: 360, height: 748 });
  await page.waitForFunction(() => (window as unknown as W).__game.state().rotateBlock === true);
  noErrors(errors);
  await ctx.close();
});

test('desktop: no touch buttons, hints name the key and the mouse, and each new text fits its plate or the screen', async ({ page }) => {
  await recordText(page);
  const errors = await boot(page);
  await toR1(page);
  expect((await st(page)).touchUi).toBe(false);
  await expect(page.locator('.btn')).toHaveCount(0);
  expect(await drawn(page)).toContain(STRINGS['glyph.slash']);
  expect(STRINGS['glyph.slash']).toMatch(/^J or click/);
  const plates = (['glyph.slash', 'glyph.heavy', 'glyph.shot', 'glyph.swap', 'glyph.compress', 'glyph.slam'] as const).map((k) => STRINGS[k]);
  const cards = (['card.pin', 'card.wire', 'card.compress'] as const).map((k) => STRINGS[k]);
  for (const t of [...plates.slice(2), ...cards]) expect(t).toContain('K or right-click');
  const w = await page.evaluate(
    ([p, c, pf, cf]) => {
      const g = document.createElement('canvas').getContext('2d')!;
      g.font = pf as string;
      const a = (p as string[]).map((t) => g.measureText(t).width);
      g.font = cf as string;
      return { a, b: (c as string[]).map((t) => g.measureText(t).width) };
    },
    [plates, cards, '600 ' + CONFIG.world.hintFontPx + 'px system-ui, sans-serif', CONFIG.eliteArena.cardFont] as const,
  );
  w.a.forEach((x, i) => expect(x, plates[i]).toBeLessThanOrEqual(plates[i]!.length * CONFIG.world.hintCharPx + CONFIG.world.hintPadPx));
  w.b.forEach((x, i) => expect(x, cards[i]).toBeLessThanOrEqual(CONFIG.view.width - 40));
  noErrors(errors);
});
