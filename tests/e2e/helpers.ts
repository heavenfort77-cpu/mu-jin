import { expect, type Page } from '@playwright/test';
import type { GameHooks } from '../../src/main';

export type G = GameHooks;
export type W = { __game: GameHooks };

// Batch 69d: the GPU rehearsal under the loading card proves nothing on a software GPU and
// adds seconds to every boot, so e2e boots switch it off (warmgpu=0) unless the URL names
// warmgpu itself (the rehearsal's own test) or is a perf run (perf=1).
export function withWarm(url: string): string {
  if (url.includes('warmgpu=') || url.includes('perf=1')) return url;
  const hash = url.indexOf('#');
  const head = hash < 0 ? url : url.slice(0, hash);
  const tail = hash < 0 ? '' : url.slice(hash);
  return head + (head.includes('?') ? '&' : '?') + 'warmgpu=0' + tail;
}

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
  await page.goto(withWarm(url));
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
