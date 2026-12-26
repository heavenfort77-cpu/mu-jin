import { expect, test, type Frame, type Page } from '@playwright/test';
import { decodeCode, encodeCode, type SaveData } from '../../src/core/save';
import { STRINGS } from '../../src/config';
import { noErrors, waitSteps, withWarm, type W } from './helpers';

// Playtest fault "code" (2026-12-26): "Load save code" said "Save code loaded." while the old
// run went on, and the next rest saved a mix of the two runs. A loaded code now restarts the
// page into that save; these tests compare it with a plain reload of the same save.
const URL = withWarm('/?tier=desktop&pr=1.25');
const KEY = 'mujin.save.v1';
const game = (flags: Record<string, number>, voice = true): SaveData => ({ v: 1, bench: null, flags, settings: { voice, mute: false, music: true, reduceFlash: false, flashChosen: false } });
const RICH = game(
  {
    coldOpenDone: 1, eliteDone: 1, cableB: 1, lens: 1, cableA: 1, cling: 1, shield: 1, matriarchDone: 1, compress: 1, button: 1,
    benchRoom: 4, weapon: 1, worn: 1, nar0: 7, nar1: 3, nar2: 0, nar3: 0, nar4: 0, doc: 5, doc2: 0,
    playS: 1234, deaths: 5, other: 1, remnantRoom: 1, remnantX: 900, remnantY: 500, remnantDust: 40,
  },
  false,
);

type Where = Page | Frame;
const hook = (w: Where) => w.evaluate(() => { const g = (window as unknown as W).__game; return { s: g.state(), gains: g.gains(), flags: g.flags() }; });
async function tapIn(w: Where): Promise<void> {
  await w.locator('.card.tap').dispatchEvent('pointerdown');
  await w.waitForFunction(() => (window as unknown as W).__game.state().phase === 'play', null, { timeout: 60_000 });
}

// What the save decides, read from the running game (nothing that moves with time).
async function run(w: Where) {
  await w.waitForFunction(() => (window as unknown as W).__game.steps() > 0);
  const { s, gains, flags } = await hook(w);
  const { playS, ...rest } = flags;
  const x = s.world;
  return {
    gains, scene: s.scene, voice: s.voice, abilities: [s.compress.owned, s.dash.owned], worn: s.rogue.worn, fight: s.fight, coldPhase: s.scene === 'world' ? -1 : s.cold.phase,
    room: x.room, nestRoom: x.nestRoom, weapon: x.weapon, remnant: [x.remnantRoom, x.remnantDust], done: [x.eliteDone, x.cableCut, x.lensOwned],
    wisps: x.wisps, dust: x.dust, deaths: x.deaths, kills: x.kills, rests: x.rests, endState: x.endState, bursts: x.bursts, playS: playS ?? 0,
    flags: Object.fromEntries(Object.entries(rest).filter(([k]) => !/^(nar|doc)/.test(k))),
  };
}

async function openMenu(p: Page, w: Where = p): Promise<void> {
  // Keys sent to the page do not reach a frame that has no focus.
  if (w === p) await p.keyboard.press('Escape');
  else await w.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })));
  await w.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === true);
}

// The save as a plain reload plays it.
async function reference(p: Page, save: SaveData) {
  await p.goto(URL);
  await p.evaluate(([k, v]) => localStorage.setItem(k!, v!), [KEY, JSON.stringify(save)]);
  await p.reload();
  await tapIn(p);
  return run(p);
}

// Loads a code with the two presses in the middle of a Mu fight (gains, pools, speech, music).
async function loadMidFight(p: Page, w: Where, save: SaveData): Promise<void> {
  await w.evaluate(() => { (window as unknown as W & { oldPage: boolean }).oldPage = true; (window as unknown as W).__game.perfFight('mu4'); });
  const s0 = await w.evaluate(() => (window as unknown as W).__game.steps());
  await w.waitForFunction((t) => (window as unknown as W).__game.steps() > t + 200, s0);
  await openMenu(p, w);
  await w.locator('textarea.code').fill(encodeCode(save));
  const load = w.locator('.pbtn').filter({ hasText: STRINGS['pause.loadCode'] });
  await load.click();
  // The first press only asks.
  const ask = w.locator('.pbtn').filter({ hasText: STRINGS['pause.loadCodeSure'] });
  await expect(w.locator('.pmsg')).toHaveText(STRINGS['save.codeSure']);
  expect((await hook(w)).gains[24]).toBe(1);
  await ask.click();
  await w.waitForFunction(() => (window as unknown as { oldPage?: boolean }).oldPage === undefined && (window as unknown as W).__game !== undefined);
}

const block = (p: Page) =>
  p.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
  });

for (const storage of ['works', 'blocked'] as const) {
  test('a loaded code plays exactly as a reload of that save (storage ' + storage + ')', async ({ page, browser }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    const ref = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://127.0.0.1:4173/' })).newPage();
    const want = await reference(ref, RICH);
    expect([want.room, want.weapon, want.flags['deaths']]).toEqual([4, 1, 5]);

    if (storage === 'blocked') await block(page);
    await page.goto(URL);
    await page.evaluate(() => { window.name = 'host-name'; });
    await tapIn(page);
    await loadMidFight(page, page, RICH);
    await expect(page.locator('.card.tap')).toHaveText(STRINGS['boot.continueDesk']);
    await tapIn(page);
    expect(await run(page)).toEqual(want);
    await expect(page.locator('.notice')).toHaveText(STRINGS[storage === 'works' ? 'save.codeLoaded' : 'save.failed']);
    expect(await page.evaluate(() => window.name)).toBe('host-name');

    // The code copied from here is the loaded run going on, not a mix.
    // Play time stands still while the room's chapter card holds the game.
    await page.waitForFunction(() => (window as unknown as W).__game.state().world.chapterOn === false, null, { timeout: 30_000 });
    await waitSteps(page, 150);
    await openMenu(page);
    await page.getByRole('button', { name: STRINGS['pause.copyCode'] }).click();
    const c = decodeCode(await page.locator('textarea.code').inputValue())!;
    expect(c.flags).toMatchObject({ benchRoom: 4, compress: 1, deaths: 5, remnantDust: 40, weapon: 1, worn: 1 });
    expect(c.flags['dash']).toBeUndefined();
    expect(c.flags['playS']).toBeGreaterThan(1235);
    if (storage === 'works') expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY))!)).toEqual(c);

    // The hand-over is used once: a later reload plays what storage holds.
    await page.reload();
    await tapIn(page);
    expect((await run(page)).scene).toBe(storage === 'works' ? 'world' : 'game');
    await ref.context().close();
    noErrors(errors);
  });

  test('a code from before the end of the cold open starts the cold open (storage ' + storage + ')', async ({ page }) => {
    if (storage === 'blocked') await block(page);
    await page.goto(URL);
    await tapIn(page);
    await loadMidFight(page, page, game({}));
    await expect(page.locator('.card.tap')).toHaveText(STRINGS['boot.tapDesk']);
    await tapIn(page);
    const r = await run(page);
    expect(r.scene).toBe('game');
    expect(r.coldPhase).toBe(0);
    expect(r.gains.every((g) => g === 0)).toBe(true);
    expect(r.flags).toEqual({});
  });
}

// A frame whose storage the browser itself refuses (an opaque origin), as an embedding site may.
test('a code loads in a sandboxed frame with no storage', async ({ page }) => {
  await page.route('**/*', async (route) => {
    if (route.request().url().endsWith('/host.html')) {
      await route.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><iframe name="host-frame" sandbox="allow-scripts" style="border:0;width:1280px;height:720px" src="' + URL + '"></iframe>' });
      return;
    }
    const r = await route.fetch();
    await route.fulfill({ response: r, headers: { ...r.headers(), 'access-control-allow-origin': '*' } });
  });
  await page.goto('/host.html');
  const f = page.frame({ name: 'host-frame' })!;
  await tapIn(f);
  expect((await hook(f)).s.saveAvailable).toBe(false);
  await loadMidFight(page, f, RICH);
  await expect(f.locator('.card.tap')).toHaveText(STRINGS['boot.continueDesk']);
  await tapIn(f);
  const r = await run(f);
  expect([r.scene, r.room, r.weapon, r.gains[16], r.gains[24], r.flags['deaths']]).toEqual(['world', 4, 1, 1, 0, 5]);
  expect(await f.evaluate(() => window.name)).toBe('host-frame');
});

test('a bad code changes nothing and says so; editing the code or reopening the menu asks again', async ({ page }) => {
  await page.goto(URL);
  await tapIn(page);
  await page.evaluate(() => { (window as unknown as { oldPage: boolean }).oldPage = true; (window as unknown as W).__game.enterRoom(1, 300); });
  await waitSteps(page, 10);
  await openMenu(page);
  const box = page.locator('textarea.code');
  const btn = page.locator('textarea.code ~ .pbtn').nth(1);
  const msg = page.locator('.pmsg');
  const before = await page.evaluate((k) => [JSON.stringify((window as unknown as W).__game.flags()), localStorage.getItem(k)], KEY);
  for (const bad of ['', 'junk', encodeCode(RICH).slice(0, -1) + 'z']) {
    await box.fill(bad);
    for (let i = 0; i < 2; i++) {
      await btn.click();
      await expect(msg).toHaveText(STRINGS['save.codeBad']);
      await expect(btn).toHaveText(STRINGS['pause.loadCode']);
    }
  }
  await box.fill(encodeCode(RICH));
  await btn.click();
  await expect(btn).toHaveText(STRINGS['pause.loadCodeSure']);
  await box.fill(encodeCode(game({ coldOpenDone: 1 })));
  await expect(btn).toHaveText(STRINGS['pause.loadCode']);
  await btn.click();
  await expect(btn).toHaveText(STRINGS['pause.loadCodeSure']);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as W).__game.state().menuOpen === false);
  await openMenu(page);
  await expect(btn).toHaveText(STRINGS['pause.loadCode']);
  expect(await page.evaluate((k) => [JSON.stringify((window as unknown as W).__game.flags()), localStorage.getItem(k)], KEY)).toEqual(before);
  expect(await page.evaluate(() => (window as unknown as { oldPage?: boolean }).oldPage)).toBe(true);
  expect((await hook(page)).s.world.room).toBe(1);
});

test('Copy says "copied" only when the clipboard took it', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { clip: string; got: string };
    w.clip = 'refuse';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      get: () => (w.clip === 'none' ? undefined : { writeText: (t: string) => { if (w.clip === 'refuse') return Promise.reject(new Error('no')); w.got = t; return Promise.resolve(); } }),
    });
  });
  await page.goto(URL);
  await tapIn(page);
  await openMenu(page);
  const copy = page.getByRole('button', { name: STRINGS['pause.copyCode'] });
  const box = page.locator('textarea.code');
  for (const mode of ['refuse', 'none', 'ok']) {
    await page.evaluate((m) => { (window as unknown as { clip: string }).clip = m; }, mode);
    await copy.click();
    await expect(page.locator('.pmsg')).toHaveText(STRINGS[mode === 'ok' ? 'save.copied' : 'save.copyManual']);
    const sel = await box.evaluate((b) => { const t = b as HTMLTextAreaElement; return t.value.slice(t.selectionStart, t.selectionEnd); });
    expect(decodeCode(sel)).not.toBeNull();
  }
  expect(await page.evaluate(() => (window as unknown as { got: string }).got)).toBe(await box.inputValue());
});
