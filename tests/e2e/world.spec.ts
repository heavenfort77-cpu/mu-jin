import { expect, test } from '@playwright/test';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Batch 6, the core loop in a real browser: slash mites for Dust, heal with it, walk
// between rooms, die and come back to the bench. Waits on game state, never the clock.
test('core loop: slash for Dust, heal, room change, death to the bench', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 420));
  await waitSteps(page, 5);
  expect((await st(page)).world.room).toBe(1);
  // Mites hop in; keep slashing toward them until two have died.
  for (let i = 0; i < 300; i++) {
    const s = await st(page);
    if (s.world.kills >= 2) break;
    await page.keyboard.press('KeyJ');
    await waitSteps(page, 22);
  }
  const s1 = await st(page);
  expect(s1.world.kills).toBeGreaterThanOrEqual(2);
  expect(s1.world.dust).toBeGreaterThan(0);
  // Heal: hold L with a heal's worth of Dust, away from the pack.
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 1250));
  await page.evaluate(() => {
    const g = (window as unknown as W).__game;
    g.setWisps(8);
    g.setDust(32);
  });
  await waitSteps(page, 3);
  await page.keyboard.down('KeyL');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.heals >= 1, null, { timeout: 20_000 });
  await page.keyboard.up('KeyL');
  const s2 = await st(page);
  expect(s2.world.wisps).toBe(12);
  expect(s2.world.dust).toBe(0);
  // Walk off R1's left edge into the hub.
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 60));
  await page.keyboard.down('KeyA');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.room === 0, null, { timeout: 20_000 });
  await page.keyboard.up('KeyA');
  // Death: one wisp left, walk into the first pack; respawn at the hub bench, full health.
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 400));
  await page.evaluate(() => (window as unknown as W).__game.setWisps(1));
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.deaths === 1, null, { timeout: 30_000 });
  await page.keyboard.up('KeyD');
  await page.waitForFunction(() => {
    const s = (window as unknown as W).__game.state();
    return s.world.room === 0 && !s.world.fading && s.world.pstate === 0;
  }, null, { timeout: 20_000 });
  const s3 = await st(page);
  expect(s3.world.wisps).toBe(20);
  expect(s3.world.poolMisses).toBe(0);
  noErrors(errors);
});

// Owner video 2026-12-12: with real calibration (no tier lock) the calibration bot's held
// Right key stayed on, so the dustball walked by himself. No input must mean no movement.
test('after a real calibration boot nothing is held and the dustball stands still', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page, './');
  const s0 = await st(page);
  expect(s0.moveX).toBe(0);
  await waitSteps(page, 90);
  const s1 = await st(page);
  expect(s1.moveX).toBe(0);
  expect(Math.abs(s1.x - s0.x)).toBeLessThan(1);
  noErrors(errors);
});

// Decision 130: hold Jump in the air to drift. A real browser crosses the first toy-brick
// bed (220 px, wider than a plain jump) with no hazard hit.
test('drift: holding Jump carries the dustball over a toy-brick bed', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 1320));
  await waitSteps(page, 5);
  await page.keyboard.down('KeyD');
  await page.keyboard.down('Space');
  await page.waitForFunction(() => {
    const s = (window as unknown as W).__game.state();
    return s.x > 1620 && s.onGround;
  }, null, { timeout: 30_000 });
  await page.keyboard.up('Space');
  await page.keyboard.up('KeyD');
  const s = await st(page);
  expect(s.world.hazardHits).toBe(0);
  expect(s.world.drifts).toBeGreaterThanOrEqual(1);
  noErrors(errors);
});
