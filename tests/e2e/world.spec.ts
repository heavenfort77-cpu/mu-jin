import { expect, test } from '@playwright/test';
import { CONFIG } from '../../src/config';
import { boot, noErrors, st, waitSteps, type W } from './helpers';

// Batch 6, the core loop in a real browser: slash mites for Dust, heal with it, walk
// between rooms, die and come back to the nest. Waits on game state, never the clock.
test('core loop: slash for Dust, heal, room change, death to the nest', async ({ page }) => {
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
  // Death: one wisp left, walk into the first pack; respawn at the hub nest, full health.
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
  // A first visit shows the chapter card and play waits under it (batch 22): press after it.
  await page.waitForFunction(() => !(window as unknown as W).__game.state().world.chapterOn, null, { timeout: 30_000 });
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
  // The Hairball and, since batch 9, the Elite waiting in the arena.
  expect(s.world.hairballs).toBe(2);
  expect(s.world.poolMisses).toBe(0);
  noErrors(errors);
});

// Batch 9: the Elite arena in a real browser: walking in shuts the gate and starts the fight,
// a Burst fires with no errors, and cutting cable B is saved at once (decision 73).
test('elite arena: fight starts, burst fires, cable B cut is saved', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.setFlag('coldOpenDone', 1));
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 2960));
  await page.evaluate(() => (window as unknown as W).__game.clearMites());
  await page.evaluate(() => (window as unknown as W).__game.setWisps(20));
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.fightOn, null, { timeout: 20_000 });
  await page.keyboard.up('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.bursts >= 1, null, { timeout: 60_000 });
  // Cable B: stand under the plug and up-slash from the ground (a jump swings above it).
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 3785));
  await page.evaluate(() => (window as unknown as W).__game.setWisps(20));
  for (let i = 0; i < 8; i++) {
    if ((await st(page)).world.cableCut) break;
    await page.keyboard.down('ArrowUp');
    await waitSteps(page, 2);
    await page.keyboard.press('KeyJ');
    await waitSteps(page, 4);
    await page.keyboard.up('ArrowUp');
    await waitSteps(page, 30);
  }
  const s = await st(page);
  expect(s.world.cableCut).toBe(true);
  expect(s.world.poolMisses).toBe(0);
  expect((await page.evaluate(() => (window as unknown as W).__game.flags()))['cableB']).toBe(1);
  noErrors(errors);
});

// Batch 9b: after the Elite is beaten (saved flag), Continue finds the Lens on the arena
// floor; picking it up equips it and is saved; a Slash fires a bolt and K a backflip shot.
test('lens: Continue finds it, pick-up equips and saves it, bolt and backflip fire', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.setFlag('coldOpenDone', 1));
  await page.evaluate(() => (window as unknown as W).__game.setFlag('eliteDone', 1));
  await page.reload();
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await page.waitForFunction(() => (window as unknown as W).__game.state().scene === 'world', null, { timeout: 60_000 });
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(1, 3440));
  const s0 = await st(page);
  expect(s0.world.lensX).toBe(3500);
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.lensOwned, null, { timeout: 20_000 });
  await page.keyboard.up('KeyD');
  const f = await page.evaluate(() => (window as unknown as W).__game.flags());
  expect(f['lens']).toBe(1);
  expect(f['weapon']).toBe(1);
  await waitSteps(page, 10);
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.shots >= 1, null, { timeout: 10_000 });
  await waitSteps(page, 40);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.flips === 1, null, { timeout: 10_000 });
  expect((await st(page)).world.pips).toBe(2);
  noErrors(errors);
});

// Batch 10: three quick taps make a combo finisher; holding J charges a heavy, released.
test('attack button: taps chain a finisher, a hold swings the heavy', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(0, 400));
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('KeyJ');
    await waitSteps(page, 26);
  }
  expect((await st(page)).world.finishers).toBe(1);
  await waitSteps(page, 60);
  await page.keyboard.down('KeyJ');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.charged, null, { timeout: 10_000 });
  await page.keyboard.up('KeyJ');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.heavies === 1, null, { timeout: 10_000 });
  noErrors(errors);
});

// Batch 20: R4's boss set (decision 143) from the dev link: starts in R4 at the nest, never
// touches storage, the fight starts at the gate and the team strikes with no errors.
test('warden set: ?room=r4 starts in R4, no save, the team fights', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page, '?room=r4&tier=desktop&pr=1.25');
  const s0 = await st(page);
  expect(s0.world.room).toBe(4);
  expect(s0.saveAvailable).toBe(false);
  await page.evaluate(() => (window as unknown as W).__game.setWisps(20));
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.wardenFight, null, { timeout: 30_000 });
  await page.keyboard.up('KeyD');
  await page.evaluate(() => (window as unknown as W).__game.setWisps(20));
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.wardenStrikes >= 2, null, { timeout: 60_000 });
  noErrors(errors);
});

// Batch 24: Clump Compress in the test room with real keys: S + K folds him into a pellet.
test('compress: S + K in the test room makes a pellet; K unfolds it', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.compressTest());
  await waitSteps(page, 30);
  expect((await st(page)).compress.owned).toBe(true);
  // Down is held (as a player holds it) across the step that reads the Ability press.
  await page.keyboard.down('KeyS');
  await waitSteps(page, 2);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(() => (window as unknown as W).__game.state().compress.pellet === true);
  await page.keyboard.up('KeyS');
  expect((await st(page)).compress.bodyH).toBe(CONFIG.compress.pelletH);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(() => (window as unknown as W).__game.state().compress.pellet === false);
  noErrors(errors);
});

// Batch 27: the Rogue test room with real keys: K steps through; the Cloak picked up is worn.
test('rogue: K steps through with the Safety Pin; the Ability button is on; the Cloak is worn when walked into', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.rogueTest());
  await waitSteps(page, 30);
  expect((await st(page)).rogue.pockets).toBe(CONFIG.rogue.pocketsT1);
  expect((await st(page)).rogue.abilityOn).toBe(true);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(() => (window as unknown as W).__game.state().rogue.stepThroughs === 1);
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => ((window as unknown as W).__game.state().rogue.worn & 16) === 16, null, { timeout: 20_000 });
  await page.keyboard.up('KeyD');
  noErrors(errors);
});

// Batch 28: R8 Laundry Pile and the cracks draw and run in the page (box prototype).
test('r8: the Laundry Pile and the hub crack draw without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.rogueTest());
  await waitSteps(page, 10);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(5, 300));
  await waitSteps(page, 60);
  expect((await st(page)).world.room).toBe(5);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(0, 1600));
  await waitSteps(page, 30);
  expect((await st(page)).world.room).toBe(0);
  noErrors(errors);
});

test('mu3: the dev link starts at R7 with Compress, a three-phase fight, without errors', async ({ page }) => {
  const errors = await boot(page, '?tier=desktop&pr=1.25#mu3');
  await waitSteps(page, 30);
  expect((await st(page)).world.room).toBe(3);
  noErrors(errors);
});

test('batch 31: perfFight plays the Mu fight into phase 3, the Warden fight, then Mu again; no deaths, no errors', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await boot(page, '?tier=desktop&pr=1.25');
  await page.evaluate(() => (window as unknown as W).__game.perfFight('mu'));
  await page.waitForFunction(() => {
    const f = (window as unknown as W).__game.state().fight;
    return f.muOn && f.muPhase === 3;
  }, null, { timeout: 120_000, polling: 250 });
  await waitSteps(page, 240);
  let f = (await st(page)).fight;
  expect([f.muOn, f.muPhase, f.muPhases, f.deaths]).toEqual([true, 3, 3, 0]);
  await page.evaluate(() => (window as unknown as W).__game.perfFight('warden'));
  await page.waitForFunction(() => (window as unknown as W).__game.state().fight.wardenOn, null, { timeout: 60_000, polling: 250 });
  await waitSteps(page, 240);
  f = (await st(page)).fight;
  expect([f.wardenOn, f.deaths]).toEqual([true, 0]);
  // Back to Mu, as the perf rounds do: the fight comes back in phase 3.
  await page.evaluate(() => (window as unknown as W).__game.perfFight('mu'));
  await page.waitForFunction(() => {
    const g = (window as unknown as W).__game.state().fight;
    return g.muOn && g.muPhase === 3;
  }, null, { timeout: 120_000, polling: 250 });
  // The perf control: drawing off, play goes on, frames still counted; then back on.
  const d0 = await page.evaluate(() => (window as unknown as W).__game.draws());
  await page.evaluate(() => (window as unknown as W).__game.perfDrawOff(true));
  await waitSteps(page, 120);
  const d1 = await page.evaluate(() => (window as unknown as W).__game.draws());
  await page.evaluate(() => (window as unknown as W).__game.perfDrawOff(false));
  await waitSteps(page, 30);
  expect(d1).toBeGreaterThan(d0);
  expect((await st(page)).fight.muOn).toBe(true);
  noErrors(errors);
});

// Batch 38: Draft Dash in the page: Space, then Space again in the air, dashes once.
test('dash: Space in the air dashes once in the dash test room; landing gives it back', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.dashTest());
  await waitSteps(page, 20);
  expect((await st(page)).dash.owned).toBe(true);
  await page.keyboard.down('Space');
  await waitSteps(page, 12);
  await page.keyboard.up('Space');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => (window as unknown as W).__game.state().dash.dashes === 1);
  await page.waitForFunction(() => (window as unknown as W).__game.state().dash.spent === false, null, { timeout: 10_000 });
  noErrors(errors);
});

// Batch 40: R5 Bookshelf Peak and R6 Desktop Canyon (with Silverfish) draw and run in the page.
test('r5 r6: the bookshelf and the desk draw and run without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.dashTest());
  await waitSteps(page, 10);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(6, 300));
  await waitSteps(page, 60);
  expect((await st(page)).world.room).toBe(6);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(7, 1200));
  await waitSteps(page, 120);
  expect((await st(page)).world.room).toBe(7);
  noErrors(errors);
});

// Batch 41: the Prism's arena in R6 draws and runs in the page (the fight starts).
test('prism: the Sunbeam Prism fight starts and draws without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.dashTest());
  await waitSteps(page, 10);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(7, 2200));
  await waitSteps(page, 30);
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => (window as unknown as W).__game.state().prism.fightOn === true, null, { timeout: 20_000 });
  await page.keyboard.up('KeyD');
  await waitSteps(page, 240);
  noErrors(errors);
});

// Batch 42: the Static Mage in the page: K blinks with the Copper Wire; the Robe is worn
// when walked into.
test('mage: K blinks with the Copper Wire; the Robe is worn when walked into', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.mageTest());
  await waitSteps(page, 20);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(() => (window as unknown as W).__game.state().mage.blinks === 1);
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => ((window as unknown as W).__game.state().mage.worn & 256) === 256, null, { timeout: 20_000 });
  await page.keyboard.up('KeyD');
  expect((await st(page)).mage.barrierUp).toBe(true);
  noErrors(errors);
});

// Batch 43: R9 Cable Nest (sparks, cables, Silverfish) draws and runs in the page.
test('r9: the cable nest draws and runs without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.dashTest());
  await waitSteps(page, 10);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(8, 700));
  await waitSteps(page, 180);
  expect((await st(page)).world.room).toBe(8);
  noErrors(errors);
});

// Batch 44: R10 Window Sill (sunbeams, curtain chimney, Silverfish) draws and runs in the page.
test('r10: the window sill draws and runs without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.dashTest());
  await waitSteps(page, 10);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(9, 400));
  await waitSteps(page, 180);
  expect((await st(page)).world.room).toBe(9);
  noErrors(errors);
});

// Batch 45: #mu4 (Draft Dash owned): a four-phase fight; phase 4 throws its rings and draws.
test('mu4: the dev link gives a four-phase fight; a Spot Clean plays and draws without errors', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await boot(page, '?tier=desktop&pr=1.25#mu4');
  expect((await st(page)).world.room).toBe(3);
  await page.evaluate(() => (window as unknown as W).__game.perfFight('mu4'));
  await page.waitForFunction(() => (window as unknown as W).__game.state().fight.muOn, null, { timeout: 60_000, polling: 250 });
  await page.evaluate(() => (window as unknown as W).__game.muToPhase(4));
  await waitSteps(page, 30);
  const f = (await st(page)).fight;
  expect([f.muPhase, f.muPhases]).toEqual([4, 4]);
  await page.waitForFunction(() => (window as unknown as W).__game.state().fight.muSpots > 0, null, { timeout: 60_000, polling: 250 });
  await waitSteps(page, 120);
  noErrors(errors);
});

// Batch 47: #flea, the Static Flea test room: fleas tell, shoot and draw their orbs.
test('flea: the test room plays; fleas shoot their orbs without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.fleaTest());
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.fleaShots > 0, null, { timeout: 60_000, polling: 250 });
  await waitSteps(page, 120);
  expect((await st(page)).world.room).toBe(105);
  noErrors(errors);
});

// Batch 48: #roach, the Roach Sentinel test room: a roach rears, slams and gusts, drawn.
test('roach: the test room plays; a roach slams and its gust draws without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.roachTest());
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.roachSlams > 0, null, { timeout: 60_000, polling: 250 });
  await waitSteps(page, 60);
  expect((await st(page)).world.room).toBe(106);
  noErrors(errors);
});

// Batch 49: R11 Toy Box (toy blocks, brick beds, a flea nest, the chimney) draws and runs.
test('r11: the toy box draws and runs without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.dashTest());
  await waitSteps(page, 10);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(10, 300));
  await waitSteps(page, 180);
  expect((await st(page)).world.room).toBe(10);
  noErrors(errors);
});

// Batch 50: R12 Wastebasket (paper, roaches, the fold, the chimney) draws and runs.
test('r12: the wastebasket draws and runs without errors', async ({ page }) => {
  const errors = await boot(page);
  await page.evaluate(() => (window as unknown as W).__game.dashTest());
  await waitSteps(page, 10);
  await page.evaluate(() => (window as unknown as W).__game.enterRoom(11, 700));
  await waitSteps(page, 180);
  expect((await st(page)).world.room).toBe(11);
  noErrors(errors);
});

test('ending: an overheated Mu plays the felt ending to the broom and the screen without errors', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await boot(page, '?tier=desktop&pr=1.25#mu3');
  const g = () => (window as unknown as W).__game.state().world;
  // Mu's fight starts when the dustball walks into the arena.
  await page.keyboard.down('d');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.muOn === true, null, { timeout: 60_000 });
  await page.keyboard.up('d');
  await page.evaluate(() => (window as unknown as W).__game.muOverheat());
  // Spill (1), then the prompt (2).
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.endState === 2, null, { timeout: 60_000 });
  expect((await page.evaluate(g)).endArt).toBe(true);
  // Walk into the light, then Up: the one input. The footsteps and the broom follow, then the screen (7).
  const w0 = await page.evaluate(g);
  const key = w0.px < w0.endSunX ? 'd' : 'a';
  await page.keyboard.down(key);
  await page.waitForFunction((k) => { const w = (window as unknown as W).__game.state().world; return k === 'd' ? w.px >= w.endSunX - 20 : w.px <= w.endSunX + 20; }, key, { timeout: 30_000 });
  await page.keyboard.up(key);
  await waitSteps(page, 20);
  await page.keyboard.press('w');
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.endState === 5, null, { timeout: 60_000 });
  await waitSteps(page, 30);
  await page.waitForFunction(() => (window as unknown as W).__game.state().world.endState === 7, null, { timeout: 60_000 });
  // A thrown draw shows the error screen without a page error: check it too.
  expect((await st(page)).errorShown).toBe(false);
  noErrors(errors);
});
