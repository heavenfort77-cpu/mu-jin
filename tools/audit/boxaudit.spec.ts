// Batch 106: which source lines still draw raw shapes (fillRect, arc, ellipse, rect, roundRect,
// lineTo, strokeRect) on the game canvas while play runs, scene by scene across the journey.
// Felt sprites are drawImage and are not counted; text is not counted. Writes
// tools/audit/boxaudit.txt: one line per source line, its count and the scenes it drew in.
// Run: PW_CHROME=<chrome> npx playwright test -c tools/audit/playwright.config.ts
import { test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { boot, waitRaf, waitSteps } from '../../tests/e2e/helpers';
import { ROOMS } from '../../src/game/rooms';

const PATCH = () => {
  const P = CanvasRenderingContext2D.prototype as any;
  const w = window as any;
  w.__audit = { on: false, n: 0, scene: '', hits: {} as Record<string, Record<string, number>> };
  for (const name of ['fillRect', 'strokeRect', 'arc', 'ellipse', 'rect', 'roundRect', 'lineTo']) {
    const orig = P[name];
    P[name] = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
      const A = w.__audit;
      if (A.on && (++A.n & 7) === 0 && this.canvas && (this.canvas as HTMLCanvasElement).isConnected) {
        const st = new Error().stack!.split('\n');
        let key = '?';
        for (let i = 2; i < st.length; i++) {
          const m = /\/src\/([^?:]+)[^:]*:(\d+):\d+/.exec(st[i]!);
          if (m) {
            const fn = /at (?:new )?([\w.$<>]+) \(/.exec(st[i]!);
            key = `${m[1]}:${m[2]} ${fn ? fn[1] : ''} ${name}`;
            break;
          }
        }
        const h = (A.hits[key] ??= {});
        h[A.scene] = (h[A.scene] ?? 0) + 1;
      }
      return orig.apply(this, a);
    };
  }
};

test('box audit', async ({ page }) => {
  await page.addInitScript(PATCH);
  const G = () => (window as any).__game;
  const all: Record<string, Record<string, Record<string, number>>> = {};
  const rec = async (scene: string, frames = 30) => {
    await page.evaluate((s) => { const A = (window as any).__audit; A.scene = s; A.on = true; }, scene);
    await waitRaf(page, frames);
    await page.evaluate(() => { (window as any).__audit.on = false; });
    all[scene] = await page.evaluate(() => (window as any).__audit.hits);
    dump();
  };
  const dump = () => {
    const m: Record<string, Record<string, number>> = {};
    for (const h of Object.values(all)) for (const [k, v] of Object.entries(h)) for (const [sc, n] of Object.entries(v)) (m[k] ??= {})[sc] = n;
    const rows = Object.entries(m).map(([k, v]) => [k, Object.values(v).reduce((a, b) => a + b, 0), Object.keys(v).join(',')] as const);
    rows.sort((a, b) => a[0].localeCompare(b[0]));
    writeFileSync(`tools/audit/boxaudit_${part}.txt`, rows.map((r) => `${r[1]}\t${r[0]}\t${r[2]}`).join('\n') + '\n');
  };
  // Cold open (the first beats), then every room at four spots.
  const part = process.env.AUDIT_PART ?? 'all';
  if (part !== 'fights') {
  await boot(page, '?tier=desktop&pr=1.25');
  await rec('coldopen', 90);
  for (let id = 0; id < 12; id++) {
    for (const f of [0.08, 0.35, 0.65, 0.92]) {
      await page.evaluate(([i, x]) => (window as any).__game.enterRoom(i, x), [id, Math.round(ROOMS[id]!.w * f)] as const);
      // The dev jump skips the room fade that covers the bake (one screen per step, at most 8).
      await waitSteps(page, 12);
      await rec(`room${id}`, 12);
    }
  }
  // Death and the Remnant; pause menu.
  await page.evaluate(() => (window as any).__game.enterRoom(1, 400));
  await waitSteps(page, 12);
  await page.evaluate(() => (window as any).__game.setWisps(0));
  await rec('death', 60);
  await page.keyboard.press('Escape');
  await rec('pause', 15);
  await page.keyboard.press('Escape');
  }
  // Sandboxes and fights (query links: a hash change alone does not reload the page).
  for (const h of ['warden', 'mu3', 'mu4', 'flea', 'roach', 'rogue', 'mage', 'compress', 'dash']) {
    await boot(page, `?tier=desktop&pr=1.25&room=${h === 'warden' ? 'r4' : h}`);
    await rec(h, 60);
  }
  await boot(page, '?tier=desktop&pr=1.25&room=mu3');
  await page.evaluate(() => (window as any).__game.muOverheat());
  await rec('ending', 240);
  void G;
  console.log('BOXAUDIT done');
});
