import { expect, test } from '@playwright/test';
import { boot, noErrors, st, waitRaf, waitSteps, type W } from './helpers';


test('boot: tap card, calibration under the loading card, then play; single file only', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  const errors = await boot(page, '/');
  await waitSteps(page, 60);
  const s = await st(page);
  expect(['desktop', 'phone']).toContain(s.rung);
  expect(s.bakeLayers).toBeGreaterThan(0);
  expect([...hosts]).toEqual(['127.0.0.1:4173']);
  noErrors(errors);
});

test('keyboard: A/D move, Space jumps, camera follows inside the room', async ({ page }) => {
  const errors = await boot(page);
  const s0 = await st(page);
  await page.keyboard.down('KeyD');
  await page.waitForFunction((x0) => (window as unknown as W).__game.state().x > x0 + 150, s0.x);
  await page.keyboard.up('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().onGround === true);
  const s1 = await st(page);
  await page.keyboard.press('Space');
  await page.waitForFunction((y1) => (window as unknown as W).__game.state().y < y1 - 20, s1.y);
  const s2 = await st(page);
  expect(s2.camX as number).toBeGreaterThanOrEqual(0);
  expect(s2.camY as number).toBeGreaterThanOrEqual(0);
  noErrors(errors);
});

test('pause menu stops every step; Escape resumes', async ({ page }) => {
  const errors = await boot(page);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === true);
  await expect(page.locator('.pause')).toBeVisible();
  const n = await page.evaluate(() => (window as unknown as W).__game.steps());
  await waitRaf(page, 30);
  expect(await page.evaluate(() => (window as unknown as W).__game.steps())).toBe(n);
  await page.keyboard.press('Escape');
  await waitSteps(page, 10);
  expect((await st(page)).paused).toBe(false);
  noErrors(errors);
});

test('hidden tab pauses; on return lost bakes are rebuilt', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect((await st(page)).paused).toBe(true);
  const n = await page.evaluate(() => (window as unknown as W).__game.steps());
  await waitRaf(page, 20);
  expect(await page.evaluate(() => (window as unknown as W).__game.steps())).toBe(n);
  await page.evaluate(() => (window as unknown as W).__game.loseBakes());
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const s = await st(page);
  expect(s.bakeRebuilds).toBe(s.bakeLayers);
  await waitSteps(page, 10);
  noErrors(errors);
});

test('save: flag survives reload; save code round-trips; bad code refused', async ({ page }) => {
  const errors = await boot(page);
  expect(await page.evaluate(() => (window as unknown as W).__game.setFlag('cableA', 1))).toBe(true);
  const code = (await page.evaluate(() => (window as unknown as W).__game.saveCode())) as string;
  await page.evaluate(() => (window as unknown as W).__game.newGame());
  expect(await page.evaluate(() => (window as unknown as W).__game.flags())).toEqual({});
  expect(await page.evaluate((c) => (window as unknown as W).__game.loadCode(c), code)).toBe(true);
  expect(await page.evaluate(() => (window as unknown as W).__game.loadCode('MUJIN1:junk.00000000'))).toBe(false);
  await page.reload();
  await boot(page);
  expect(await page.evaluate(() => (window as unknown as W).__game.flags())).toEqual({ cableA: 1 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Copy save code' }).click();
  await expect(page.locator('.code')).toHaveValue(/^MUJIN1:/);
  noErrors(errors);
});

test('blocked storage shows the one-line notice and the game still runs (decision 78)', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
  });
  const errors = await boot(page);
  expect((await st(page)).saveAvailable).toBe(false);
  await expect(page.locator('.notice')).toContainText('save code');
  await waitSteps(page, 30);
  noErrors(errors);
});

test('perf line on ?perf=1 and on #perf', async ({ page }) => {
  await boot(page, '?tier=desktop&pr=1.25&perf=1');
  await expect(page.locator('.perf')).toHaveText(/^PERF (PASS|FAIL) p95 /);
  await boot(page, '/?tier=desktop&pr=1.25#perf');
  await expect(page.locator('.perf')).toHaveText(/^PERF (PASS|FAIL) p95 /);
});

test('a thrown frame shows the error screen and the loop keeps running', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.throwOnce());
  await page.waitForFunction(() => (window as unknown as W).__game.state().errorShown === true);
  await waitSteps(page, 30);
  await expect(page.locator('.error')).toBeVisible();
  expect(errors).toEqual([]);
});

test('captions: Mu line shows and clears; voice off still captions', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.say(0, 'test.mu'));
  await expect(page.locator('.caption.mu')).toHaveText('Pattern updated.');
  await page.waitForFunction(() => (window as unknown as W).__game.state().caption === null, null, { timeout: 30_000 });
  await expect(page.locator('.caption.mu')).toBeHidden();
  noErrors(errors);
});

// Decision 148: opening the pause menu holds a narrator line; it carries on after, not cut.
test('a narrator line survives the pause menu', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await boot(page);
  // A cold-open line may be speaking: offer the test line whenever the voice is free.
  await page.waitForFunction(() => {
    const g = (window as unknown as W).__game;
    const c = g.state().caption;
    if (c === null) g.say(1, 'test.narrator');
    return c === 'test.narrator';
    // Hang guard only: the line waits for the cold open's own lines and the narrator gap
    // (7.4 s, 7.4 s, 43.4 s, then over 60 s in CI runs 104, 103, 101, 105 on a slower runner).
  }, null, { timeout: 180_000, polling: 250 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === true);
  await waitRaf(page, 30);
  expect((await st(page)).caption).toBe('test.narrator');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === false);
  expect((await st(page)).caption).toBe('test.narrator');
  await page.waitForFunction(() => (window as unknown as W).__game.state().caption === null, null, { timeout: 30_000 });
  noErrors(errors);
});

test.describe('phone', () => {
  // Decision 149: every action button shows its name.
  test('touch buttons show their names', async ({ page }) => {
    const errors = await boot(page);
    const labels = await page.evaluate(() => ['btn-jump', 'btn-slash', 'btn-heal'].map((c) => getComputedStyle(document.querySelector('.' + c)!, '::after').content));
    expect(labels).toEqual(['"Jump"', '"Slash"', '"Heal"']);
    noErrors(errors);
  });

  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test('touch UI: diamond sizes, Jump biggest at bottom, Ability hidden until given', async ({ page }) => {
    const errors = await boot(page);
    const s = await st(page);
    expect(s.touchUi).toBe(true);
    expect(s.hairTier).toBe('phone');
    // The Ability button shows only when given (in the cold open nothing re-hides it; in a
    // room the world shows it from what is owned each step).
    await expect(page.locator('.btn-ability')).toBeHidden();
    await page.evaluate(() => (window as unknown as W).__game.setAbility(true));
    await expect(page.locator('.btn-ability')).toBeVisible();
    // Batch 146: Slash and Heal show in the rooms only (the cold open has no use for them).
    await page.evaluate(() => (window as unknown as W).__game.enterRoom(0, 260));
    await waitSteps(page, 30);
    const box = async (c: string) => (await page.locator(c).boundingBox())!;
    const jump = await box('.btn-jump');
    for (const c of ['.btn-slash', '.btn-heal', '.btn-pause']) {
      const b = await box(c);
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeLessThan(jump.width);
      expect(b.y + b.height).toBeLessThan(jump.y + jump.height);
    }
    // Nothing with a move owned in a fresh room: Ability hidden again.
    await expect(page.locator('.btn-ability')).toBeHidden();
    noErrors(errors);
  });

  test('floating stick: Down zone lights the ring; sideways moves', async ({ page }) => {
    const errors = await boot(page);
    const fire = (type: string, x: number, y: number) =>
      page.evaluate(([t, px, py]) => {
        const z = document.querySelector('.stick-zone')!;
        z.dispatchEvent(new PointerEvent(t as string, { pointerId: 7, clientX: px as number, clientY: py as number, bubbles: true, pointerType: 'touch' }));
      }, [type, x, y] as const);
    await fire('pointerdown', 150, 200);
    const a = (70 * Math.PI) / 180;
    await fire('pointermove', 150 + Math.cos(a) * 45, 200 + Math.sin(a) * 45);
    await page.waitForFunction(() => (window as unknown as W).__game.state().downHeld === true);
    await expect(page.locator('.stick')).toHaveClass(/down/);
    await fire('pointermove', 150 + 50, 200 + 5);
    await page.waitForFunction(() => ((window as unknown as W).__game.state().moveX as number) > 0.5);
    expect((await st(page)).downHeld).toBe(false);
    await fire('pointerup', 200, 205);
    await page.waitForFunction(() => (window as unknown as W).__game.state().moveX === 0);
    noErrors(errors);
  });

  test('portrait shows the turn card and pauses; landscape resumes', async ({ page }) => {
    const errors = await boot(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => (window as unknown as W).__game.state().rotateBlock === true);
    await expect(page.locator('.card')).toHaveText('Turn your phone sideways');
    const n = await page.evaluate(() => (window as unknown as W).__game.steps());
    await waitRaf(page, 20);
    expect(await page.evaluate(() => (window as unknown as W).__game.steps())).toBe(n);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => (window as unknown as W).__game.state().rotateBlock === false);
    await waitSteps(page, 10);
    noErrors(errors);
  });
});

// Batch 69d: with the GPU rehearsal on, so a new player and a returning player both start
// from a game the rehearsal's own World never touched.
const WARM_URL = '?tier=desktop&pr=1.25&warmgpu=1';
test('cold open plays to the imu line, then Continue skips it', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await boot(page, WARM_URL);
  const r = await st(page);
  expect(r.warmGpuEntries).toBeGreaterThan(0);
  expect(r.warmGpuDraws).toBeGreaterThan(0);
  expect(r.warmGpuSfx).toBe(0);
  expect(r.warmGpuFlushes).toBe(r.warmGpuDraws);
  // Batch 69h: the warm-up captions ran over the card and are gone once play starts.
  expect(r.warmGpuCaptions).toBe(true);
  await expect(page.locator('.caption.warm')).toHaveCount(0);
  expect(r.scene).toBe('game');
  expect(await page.evaluate(() => (window as unknown as W).__game.plugsMatchGains())).toBe(true);
  expect((await page.evaluate(() => (window as unknown as W).__game.gains())).every((g) => g === 0)).toBe(true);
  console.log(`GPU rehearsal: entries ${r.warmGpuEntries} steps ${r.warmGpuSteps} draws ${r.warmGpuDraws} ${r.warmGpuMs.toFixed(0)} ms capped=${r.warmGpuCapped}`);
  await page.waitForFunction(() => (window as unknown as W).__game.state().cold.phase === 10, null, { timeout: 150_000 });
  await expect(page.locator('.caption.narrator')).toHaveText(/Imu/);
  // Batch 102: the cold open drew its felt family and dustball without a thrown draw.
  expect((await st(page)).cold.felt).toBe(true);
  expect((await st(page)).cold.hubFelt).toBe(true);
  expect((await st(page)).errorShown).toBe(false);
  // Batch 6: the world takes over in the same room after the imu line.
  expect((await st(page)).scene).toBe('world');
  // Recorded narrator clips (decision 118): all decoded, every narrator line played as a clip.
  const v = await st(page);
  // Batch 137: an idle cold open also plays the jump lesson (n.open.jump): 4 narrator lines.
  // Batch 151: the two boss-fight shouts are decoded at the start too (6), not played here.
  expect(v.clipsDecoded).toBe(6);
  expect(v.clipsPlayed).toBe(4);
  // Sound presets (batch 4): built once after the tap, every cold-open beat played, hum
  // written only on change (not per frame).
  expect(v.sfxReady).toBe(true);
  expect(v.warmWaitMs).toBeLessThan(3000);
  // Batch 57: the world and the cold open were drawn once under the loading card.
  expect(v.warmWorldMs).toBeGreaterThan(0);
  expect(v.warmColdMs).toBeGreaterThan(0);
  expect(v.warmTextMs).toBeGreaterThan(0);
  expect(v.sfxPlayed).toBeGreaterThanOrEqual(11);
  expect(v.humWrites).toBeGreaterThan(2);
  expect(v.humWrites).toBeLessThan(400);
  console.log(`SFX build ${v.sfxBuildMs.toFixed(1)} ms (max step ${v.sfxBuildMaxStepMs.toFixed(1)}), warm wait ${v.warmWaitMs.toFixed(0)} ms, played ${v.sfxPlayed}, hum writes ${v.humWrites}`);
  expect(await page.evaluate(() => (window as unknown as W).__game.flags())).toMatchObject({ coldOpenDone: 1 });
  await page.reload();
  await boot(page, WARM_URL);
  const s = await st(page);
  expect(s.cold.phase).toBe(10);
  expect(s.cold.swallowed).toBe(3);
  // Batch 6: Continue starts in the world at the hub nest.
  expect(s.scene).toBe('world');
  expect(s.world.room).toBe(0);
  noErrors(errors);
});
