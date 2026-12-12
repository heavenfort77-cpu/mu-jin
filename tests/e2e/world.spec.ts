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

// Batch 8: the Remnant is saved at once and survives a reload (decision 75); one needle hit
// breaks it and mends the gauge.
test('remnant: death leaves it, a reload keeps it, one slash breaks it', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.setFlag('coldOpenDone', 1));
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 400));
  await page.evaluate(() => (window as unknown as W).__game.setDust(40));
  await page.evaluate(() => (window as unknown as W).__game.setWisps(1));
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.deaths === 1, null, { timeout: 30_000 });
  await page.keyboard.up('KeyD');
  const f = await page.evaluate(() => (window as unknown as W).__game.flags());
  expect(f['remnantRoom']).toBe(1);
  expect(f['remnantDust']).toBe(40);
  await page.reload();
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await page.waitForFunction(() => (window as unknown as W).__game.state().phase === 'play', null, { timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as W).__game.state().scene === 'world', null, { timeout: 20_000 });
  const s1 = await st(page);
  expect(s1.world.remnantRoom).toBe(1);
  expect(s1.world.remnantDust).toBe(40);
  expect(s1.world.dustCap).toBe(64);
  const rx = f['remnantX']!;
  await page.evaluate((x) => (window as unknown as W).__game.enterRoom(1, x - 30), rx);
  // Short wait: a mite's tell is 27 steps, so the slash lands before any hop.
  await waitSteps(page, 6);
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.remnantBreaks === 1, null, { timeout: 10_000 });
  const s2 = await st(page);
  expect(s2.world.dustCap).toBe(96);
  expect(s2.world.dust).toBeGreaterThanOrEqual(40);
  expect((await page.evaluate(() => (window as unknown as W).__game.flags()))['remnantRoom']).toBe(-1);
  noErrors(errors);
});

// Batch 8b: the Tangled Hairball rolls and spits in a real browser; nothing leaks.
test('hairball: shivers and rolls, rears back and spits, no errors', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 2350));
  await page.evaluate(() => (window as unknown as W).__game.clearMites());
  await page.evaluate(() => (window as unknown as W).__game.setWisps(20));
  await page.waitForFunction(() => {
    const s = (window as unknown as W).__game.state().world;
    return s.rolls >= 1 && s.spits >= 1;
  }, null, { timeout: 40_000 });
  const s = await st(page);
  expect(s.world.hairballs).toBe(1);
  expect(s.world.poolMisses).toBe(0);
  noErrors(errors);
});
