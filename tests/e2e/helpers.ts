import { expect, type Page } from '@playwright/test';
import type { GameHooks } from '../../src/main';

export type G = GameHooks;
export type W = { __game: GameHooks };

// Waits on game conditions, never wall-clock time (studio rule 18).
export async function boot(page: Page, url = '?tier=desktop&pr=1.25'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url());
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  await page.goto(url);
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await page.waitForFunction(() => (window as unknown as { __game: G }).__game.state().phase === 'play', null, { timeout: 60_000 });
  return errors;
}

export async function waitSteps(page: Page, n: number): Promise<void> {
  const s0 = await page.evaluate(() => (window as unknown as { __game: G }).__game.steps());
  await page.waitForFunction((t) => (window as unknown as { __game: G }).__game.steps() >= t, s0 + n);
}

export async function waitRaf(page: Page, n: number): Promise<void> {
  const r0 = await page.evaluate(() => (window as unknown as { __game: G }).__game.rafTicks());
  await page.waitForFunction((t) => (window as unknown as { __game: G }).__game.rafTicks() >= t, r0 + n);
}

export async function st(page: Page) {
  return page.evaluate(() => (window as unknown as { __game: G }).__game.state());
}

export function noErrors(errors: string[]): void {
  expect(errors, errors.join('\n')).toEqual([]);
}
