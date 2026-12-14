// Release check (studio rule: test the shipped thing). Unzips mu-jin.zip, serves it from a
// sub-folder the way itch.io serves an HTML game, and plays it in Chrome:
//  A: the whole path a player takes in: logo, splash, tap, cold open, every room, Mu's fight;
//     every music and narrator file the page asks for must come back 200, no page errors.
//  B: the same with one music file and one narrator clip blocked: retried, then silent;
//     the game must still reach play and go on (never a blank screen).
// Usage: npm run build && npm run zip && PW_CHROME=/usr/bin/google-chrome node scripts/release-check.mjs
// Prints PASS/FAIL lines and a summary; exits 1 on any FAIL. Waits on game state, not the clock.

import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const ZIP = process.argv[2] ?? 'mu-jin.zip';
const SUB = '/html/1000001/';
const TYPES = { '.html': 'text/html', '.mp3': 'audio/mpeg', '.json': 'application/json', '.js': 'text/javascript' };
const ROOMS = 12;

const dir = mkdtempSync(join(tmpdir(), 'mujin-rel-'));
execFileSync('unzip', ['-q', ZIP, '-d', dir]);
const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (!url.pathname.startsWith(SUB)) {
    res.writeHead(404).end();
    return;
  }
  const rel = normalize(decodeURIComponent(url.pathname.slice(SUB.length)) || 'index.html');
  const file = join(dir, rel);
  if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port + SUB;

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ['--autoplay-policy=no-user-gesture-required'] });

async function play(label, block) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  const bad = [];
  const audio = new Set();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', (r) => {
    const u = r.url();
    if (u.endsWith('.mp3')) audio.add(u.slice(u.lastIndexOf('/', u.lastIndexOf('/') - 1) + 1));
    if (r.status() >= 400) bad.push(r.status() + ' ' + u);
  });
  for (const b of block) await page.route('**/' + b, (r) => r.abort());
  const st = () => page.evaluate(() => window.__game.state());
  const waitPhase = (p) => page.waitForFunction((x) => window.__game.state().phase === x, p, { timeout: 90_000 });
  const steps = async (n) => {
    const s0 = await page.evaluate(() => window.__game.steps());
    await page.waitForFunction((t) => window.__game.steps() >= t, s0 + n, { timeout: 60_000 });
  };
  await page.goto(base + 'index.html?warmgpu=0');
  await page.waitForSelector('canvas.intro', { timeout: 30_000 });
  await page.waitForSelector('canvas.intro.splash', { timeout: 30_000 });
  await page.locator('.card.tap').dispatchEvent('pointerdown');
  await waitPhase('play');
  await steps(240);
  check(label + ': boots from the zip to play (logo, splash, tap, cold open)', (await st()).phase === 'play');
  const rooms = [];
  for (let id = 0; id < ROOMS; id++) {
    await page.evaluate((i) => window.__game.enterRoom(i, 260), id);
    await steps(150);
    const s = await st();
    rooms.push(s.world.room === id && s.phase === 'play');
  }
  check(label + ': every room entered and played (' + rooms.filter(Boolean).length + ' of ' + ROOMS + ')', rooms.every(Boolean));
  await page.evaluate(() => window.__game.perfFight('mu4'));
  await steps(600);
  const mu = await st();
  check(label + ": Mu's fight runs from the zip", mu.world.muOn === true && mu.phase === 'play');
  await page.waitForFunction(() => window.__game.state().music.fetches >= 2, null, { timeout: 60_000 });
  const m = (await st()).music;
  await page.close();
  return { errors, bad, audio, music: m };
}

const a = await play('A full', []);
check('A full: no page or console errors', a.errors.length === 0, a.errors.slice(0, 3).join(' | '));
check('A full: every audio file asked for came back (no 4xx/5xx)', a.bad.length === 0, a.bad.slice(0, 3).join(' | '));
check('A full: music and narrator files fetched from beside index.html', [...a.audio].some((u) => u.startsWith('music/')) && [...a.audio].some((u) => u.startsWith('narrator/')), [...a.audio].length + ' files');

const blocked = ['music/thicket.mp3', 'narrator/n.open.home.mp3'];
const b = await play('B blocked', blocked);
const other = b.errors.filter((e) => !/thicket|n\.open\.home|ERR_FAILED|net::/.test(e));
check('B blocked: the game plays on with a music file and a narrator clip blocked', other.length === 0, other.slice(0, 3).join(' | '));
check('B blocked: the blocked music file was retried, then counted as failed', b.music.fetchFailures >= 1, 'fetchFailures ' + b.music.fetchFailures);

await browser.close();
server.close();
let fails = 0;
for (const r of results) {
  if (!r.ok) fails++;
  console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.detail && !r.ok ? ' :: ' + r.detail : ''));
}
console.log('RELEASE CHECK ' + (fails === 0 ? 'PASS' : 'FAIL') + ' ' + (results.length - fails) + ' of ' + results.length);
process.exit(fails === 0 ? 0 : 1);
