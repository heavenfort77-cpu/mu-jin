import { expect, test, type Page } from '@playwright/test';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Playtest 2026-12-26: with both mouse buttons in use at once, the second press was lost and the
// first release too (the heavy stayed charged for ever). Browsers report the buttons between
// the first press and the last release as pointermove, not pointerdown and pointerup.
type B = 'left' | 'right';
const ORDERS: { name: string; first: B; upFirst: B }[] = [
  { name: 'left right, left up first', first: 'left', upFirst: 'left' },
  { name: 'left right, right up first', first: 'left', upFirst: 'right' },
  { name: 'right left, left up first', first: 'right', upFirst: 'left' },
  { name: 'right left, right up first', first: 'right', upFirst: 'right' },
];
const other = (b: B): B => (b === 'left' ? 'right' : 'left');

async function charged(page: Page, on: boolean): Promise<void> {
  await page.waitForFunction((v) => (window as unknown as W).__game.state().world.charged === v, on, { timeout: 15_000 });
}
const heavies = async (page: Page): Promise<number> => (await st(page)).world.heavies;
const steps = async (page: Page): Promise<number> => (await st(page)).rogue.stepThroughs;

// The hub with the Needle: Slash held charges the heavy, letting go swings it.
async function hub(page: Page): Promise<string[]> {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(0, 500));
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });
  await waitSteps(page, 10);
  await page.mouse.move(640, 300);
  return errors;
}

// The Safety Pin in hand: each Ability press is one step-through.
async function pin(page: Page): Promise<string[]> {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.rogueTest());
  await waitSteps(page, 30);
  await page.mouse.move(640, 300);
  return errors;
}

for (const o of ORDERS) {
  test('mouse chord, Slash charges and lets go: ' + o.name, async ({ page }) => {
    const errors = await hub(page);
    await page.mouse.down({ button: o.first });
    await waitSteps(page, 6);
    await page.mouse.down({ button: other(o.first) });
    await charged(page, true);
    // Twice: the second press proves the first release was counted.
    const h0 = await heavies(page);
    await page.mouse.up({ button: o.upFirst });
    await waitSteps(page, 6);
    if (o.upFirst === 'left') {
      expect(await heavies(page), 'heavy swung with the right button still down').toBe(h0 + 1);
      await waitSteps(page, 60);
      await page.mouse.down({ button: 'left' });
      await charged(page, true);
      await page.mouse.up({ button: 'left' });
      await waitSteps(page, 6);
      expect(await heavies(page), 'second heavy with the right button still down').toBe(h0 + 2);
    } else {
      expect((await st(page)).world.charged, 'letting go of the right button keeps the charge').toBe(true);
    }
    await page.mouse.up({ button: other(o.upFirst) });
    await waitSteps(page, 6);
    expect((await st(page)).world.charged, 'charged with all buttons up').toBe(false);
    expect(await heavies(page)).toBe(h0 + (o.upFirst === 'left' ? 2 : 1));
    noErrors(errors);
  });

  test('mouse chord, every right press fires the Ability: ' + o.name, async ({ page }) => {
    const errors = await pin(page);
    // Every menu request must be cancelled.
    await page.evaluate(() => {
      const w = window as unknown as { __menus: boolean[] };
      w.__menus = [];
      window.addEventListener('contextmenu', (e) => w.__menus.push(e.defaultPrevented));
    });
    const s0 = await steps(page);
    await page.mouse.down({ button: o.first });
    await waitSteps(page, 6);
    await page.mouse.down({ button: other(o.first) });
    await waitSteps(page, 6);
    expect(await steps(page), 'first right press').toBe(s0 + 1);
    // Past the Ability's cooldown.
    await waitSteps(page, 60);
    await page.mouse.up({ button: o.upFirst });
    await waitSteps(page, 6);
    expect(await steps(page)).toBe(s0 + 1);
    if (o.upFirst === 'right') {
      await page.mouse.down({ button: 'right' });
      await waitSteps(page, 6);
      expect(await steps(page), 'second right press with the left button still down').toBe(s0 + 2);
      await page.mouse.up({ button: 'right' });
    }
    await page.mouse.up({ button: other(o.upFirst) });
    await waitSteps(page, 6);
    const menus = await page.evaluate(() => (window as unknown as { __menus: boolean[] }).__menus);
    expect(menus.length).toBeGreaterThan(0);
    expect(menus.every((m) => m), 'the right button menu stays away').toBe(true);
    noErrors(errors);
  });
}

test('mouse: a button let go outside, unseen, or at blur is let go in play', async ({ page }) => {
  const errors = await hub(page);
  // Outside the window, with the right button still down.
  let h = await heavies(page);
  await page.mouse.down({ button: 'left' });
  await page.mouse.down({ button: 'right' });
  await charged(page, true);
  await page.mouse.move(-60, -60);
  await page.mouse.up({ button: 'left' });
  await waitSteps(page, 6);
  expect(await heavies(page), 'let go outside the window').toBe(h + 1);
  await page.mouse.up({ button: 'right' });
  await page.mouse.move(640, 300);
  await waitSteps(page, 60);

  // A release the page never heard of: the next move says no button is down.
  h = await heavies(page);
  await page.mouse.down({ button: 'left' });
  await charged(page, true);
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', button: -1, buttons: 0 })));
  await waitSteps(page, 6);
  expect(await heavies(page), 'release never seen').toBe(h + 1);
  await page.mouse.up({ button: 'left' });
  await waitSteps(page, 60);

  // Focus lost with both down; moves with them still down do not press again.
  await page.mouse.down({ button: 'left' });
  await page.mouse.down({ button: 'right' });
  await charged(page, true);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.move(660, 310);
  await charged(page, false);
  await waitSteps(page, 60);
  expect((await st(page)).world.charged).toBe(false);
  await page.mouse.up({ button: 'left' });
  await page.mouse.up({ button: 'right' });
  // And the next press counts.
  await page.mouse.down({ button: 'left' });
  await charged(page, true);
  await page.mouse.up({ button: 'left' });
  await charged(page, false);
  noErrors(errors);
});

test('mouse: buttons pressed on the menu never act in play, alone or together', async ({ page }) => {
  const errors = await pin(page);
  const s0 = await steps(page);
  const h0 = await heavies(page);
  const menu = (open: boolean) => page.waitForFunction((v) => (window as unknown as W).__game.state().menuOpen === v, open, { timeout: 10_000 });
  await page.keyboard.press('KeyP');
  await menu(true);
  await page.mouse.move(8, 8);
  await page.mouse.down({ button: 'left' });
  await page.mouse.down({ button: 'right' });
  await page.keyboard.press('KeyP');
  await menu(false);
  // Dragged onto the picture with both still down.
  await page.mouse.move(640, 300);
  await waitSteps(page, 60);
  expect(await steps(page)).toBe(s0);
  expect((await st(page)).world.charged).toBe(false);
  // The right button let go and pressed again, now on the picture, counts.
  await page.mouse.up({ button: 'right' });
  await page.mouse.down({ button: 'right' });
  await waitSteps(page, 6);
  expect(await steps(page)).toBe(s0 + 1);
  await page.mouse.up({ button: 'right' });
  await page.mouse.up({ button: 'left' });
  await waitSteps(page, 6);
  expect(await heavies(page)).toBe(h0);
  noErrors(errors);
});

// Windows opens the menu where the right button is let go: a press that began on the picture
// must not open one over another element.
test('right press on the picture let go over another element: no menu', async ({ page }) => {
  await boot(page);
  const menu = () => page.evaluate(() => document.body.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  expect(await menu()).toBe(true);
  await page.mouse.move(640, 300);
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  expect(await menu()).toBe(false);
});
