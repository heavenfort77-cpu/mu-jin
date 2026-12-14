// Store images from the exact release zip: serves it the way itch does, boots it in Chrome at
// 1280x720 and saves the title, all 12 rooms and three fights as PNG candidates.
// Usage: PW_CHROME=/usr/bin/google-chrome node scripts/store-shots.mjs mu-jin.zip OUT_DIR
// Waits on game steps, not the clock.

import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const ZIP = process.argv[2] ?? 'mu-jin.zip';
const OUT = process.argv[3] ?? 'store-out';
const SUB = '/html/1000001/';
const TYPES = { '.html': 'text/html', '.mp3': 'audio/mpeg', '.json': 'application/json', '.js': 'text/javascript' };

mkdirSync(OUT, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'mujin-shots-'));
execFileSync('unzip', ['-q', ZIP, '-d', dir]);
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const rel = normalize(decodeURIComponent(url.pathname.slice(SUB.length)) || 'index.html');
  const file = join(dir, rel);
  if (!url.pathname.startsWith(SUB) || !file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port + SUB;

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const steps = async (n) => {
  const s0 = await page.evaluate(() => window.__game.steps());
  await page.waitForFunction((t) => window.__game.steps() >= t, s0 + n, { timeout: 90_000 });
};
const shot = (name) => page.screenshot({ path: join(OUT, name + '.png') });

await page.goto(base + 'index.html?warmgpu=0');
await page.waitForSelector('canvas.intro.splash', { timeout: 30_000 });
await page.waitForTimeout(2500);
await shot('title');
await page.locator('.card.tap').dispatchEvent('pointerdown');
await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 90_000 });
await steps(240);
await shot('coldopen');
for (let id = 0; id < 12; id++) {
  await page.evaluate((i) => window.__game.enterRoom(i, 260), id);
  await steps(200);
  await shot('room' + String(id).padStart(2, '0'));
}
for (const f of ['warden', 'prism', 'mu4']) {
  await page.evaluate((k) => window.__game.perfFight(k), f);
  for (const n of [240, 200, 200]) {
    await steps(n);
    await shot('fight-' + f + '-' + n + '-' + Date.now() % 1000);
  }
}
await browser.close();
server.close();
console.log('STORESHOTS done ' + OUT);
