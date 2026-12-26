import { createRequire } from 'node:module';
const require = createRequire('/home/claude/mu-jin/package.json');
const { chromium } = require('playwright-core');
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const DIST = process.env.DIST ?? '/home/claude/mu-jin/dist', OUT = process.env.OUT ?? '/tmp/pt/browser.txt', SH = process.env.SH ?? '/tmp/pt/shots/';
writeFileSync(OUT, ''); const log = (s) => { appendFileSync(OUT, s + '\n'); };
const T = { '.html': 'text/html', '.mp3': 'audio/mpeg' };
const srv = createServer(async (q, r) => { try { const u = decodeURIComponent(q.url.split('?')[0]); const p = join(DIST, u === '/' ? 'index.html' : u); r.writeHead(200, { 'content-type': T[extname(p)] ?? 'application/octet-stream' }); r.end(await readFile(p)); } catch { r.writeHead(404); r.end(); } }).listen(4796);
const URL = 'http://127.0.0.1:4796/index.html?warmgpu=0&tier=desktop&pr=1';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const DESK = { viewport: { width: 1280, height: 720 } }, PHONE = { viewport: { width: 748, height: 360 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const st = (p) => p.evaluate(() => window.__game.state());
const steps = async (p, n) => { const s = await p.evaluate(() => window.__game.steps()); await p.waitForFunction((t) => window.__game.steps() >= t, s + n, { timeout: 90000 }); };
async function open(o, init, url = URL) { const c = await b.newContext(o); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') p.errs.push('c:' + m.text().slice(0, 120)); }); if (init) await init(p, c); await p.goto(url); await p.waitForSelector('.card.tap', { timeout: 30000 }); return p; }
async function start(p) { await p.locator('.card.tap').dispatchEvent('pointerdown'); await p.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 90000 }); }
const room = async (p, r, x) => { await p.evaluate(([r, x]) => window.__game.enterRoom(r, x), [r, x]); await p.waitForFunction(() => !window.__game.state().world.chapterOn, null, { timeout: 30000 }).catch(() => {}); };
const save = (p, f) => p.evaluate((f) => { const g = window.__game; for (const k in f) g.setFlag(k, f[k]); }, f);
const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
const run = async (n, f) => { if (only.length && !only.includes(n)) return; try { await f(); } catch (e) { log(`${n} SCRIPT-ERROR ${String(e).split('\n')[0]}`); } for (const c of b.contexts()) await c.close(); console.log(n); };

await run('keyboard', async () => {
  const p = await open(DESK); await start(p); await save(p, { coldOpenDone: 1, cling: 1 }); await p.reload(); await p.waitForSelector('.card.tap');
  let f = []; for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); f.push(await p.evaluate(() => document.activeElement?.textContent?.slice(0, 20) + '/' + document.activeElement?.tagName)); if (f.at(-1).startsWith('New game')) break; }
  log('keyboard: Tab order on the title: ' + f.join(' > '));
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  log(`keyboard: Enter on "New game": phase ${(await st(p)).phase}, button "${await p.locator('.newgame').textContent()}"`);
  await p.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 60000 }).catch(() => {});
  if ((await st(p)).phase !== 'play') await start(p);
  await room(p, 0, 400); await steps(p, 10); await p.keyboard.press('KeyP'); await p.waitForTimeout(400); log('keyboard: paused ' + (await st(p)).menuOpen);
  await p.locator('.pause .pbtn', { hasText: 'Voice' }).focus(); const v0 = await p.locator('.pause .pbtn', { hasText: 'Voice' }).textContent();
  await p.keyboard.press('Space'); await p.waitForTimeout(200); const v1 = await p.locator('.pause .pbtn', { hasText: 'Voice' }).textContent(); await p.keyboard.press('Enter'); await p.waitForTimeout(200); const v2 = await p.locator('.pause .pbtn', { hasText: 'Voice' }).textContent();
  log(`keyboard: Voice button: start "${v0}", after Space "${v1}", after Enter "${v2}"`);
  log('keyboard: arrows move menu focus: ' + await (async () => { await p.locator('.pause .pbtn').first().focus(); await p.keyboard.press('ArrowDown'); return p.evaluate(() => document.activeElement?.textContent); })());
  await p.screenshot({ path: SH + 'pause-desk.png' });
});
await run('code', async () => {
  const p = await open(DESK); await start(p); await save(p, { coldOpenDone: 1 }); await room(p, 0, 400); await p.keyboard.press('KeyP'); await p.waitForTimeout(300);
  await p.locator('textarea.code').click(); await p.keyboard.type('MUJ-wasdjklp ABC p end'); await p.waitForTimeout(200);
  log(`code: typed "MUJ-wasdjklp ABC p end" -> box "${await p.locator('textarea.code').inputValue().catch(() => 'n/a')}", menu still open ${(await st(p)).menuOpen}`);
  if (!(await st(p)).menuOpen) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  // a code with progress, loaded mid-run
  const code = await p.evaluate(() => { const g = window.__game; g.setFlag('cling', 1); g.setFlag('compress', 1); g.setFlag('benchRoom', 4); const c = g.saveCode(); g.setFlag('cling', 0); g.setFlag('compress', 0); g.setFlag('benchRoom', 0); return c; });
  await p.locator('textarea.code').fill(code); await p.locator('.pbtn', { hasText: 'Load save code' }).click(); await p.waitForTimeout(300);
  const g1 = await p.evaluate(() => window.__game.gains()); const s = await st(p);
  log(`code: message "${await p.locator('.pmsg').textContent()}"; world now: room ${s.world.room} cling ${g1[2]} compress ${g1[16]} (code says room 4, both 1)`);
  await p.locator('.pbtn', { hasText: 'Resume' }).click(); await room(p, 0, 230); await steps(p, 20); await p.keyboard.down('ArrowUp'); await steps(p, 5); await p.keyboard.up('ArrowUp'); await steps(p, 5);
  const fl = await p.evaluate(() => window.__game.flags()); log(`code: after resting on: benchRoom ${fl.benchRoom} compress ${fl.compress} playS ${fl.playS} rests ${(await st(p)).world.rests}`);
});
await run('mouse', async () => {
  const p = await open(DESK); await start(p); await room(p, 0, 500); await steps(p, 10); await p.evaluate(() => { for (const g of [3]) window.__game.setGain(g); });
  await p.mouse.move(640, 300); await p.mouse.down({ button: 'left' }); await steps(p, 6); await p.mouse.down({ button: 'right' }); await steps(p, 6); await p.mouse.up({ button: 'left' }); await steps(p, 6); await p.mouse.up({ button: 'right' }); await steps(p, 90);
  const a = await st(p); await steps(p, 60); const c = await st(p);
  log(`mouse: left+right chord, all released 1.5 s: heavy still charging? charged ${a.world.charged} -> ${c.world.charged}`);
  await p.mouse.move(640, 300); await p.mouse.down(); await steps(p, 5); await p.mouse.move(640, 800); await p.mouse.up(); await steps(p, 90); log(`mouse: released off the picture: charged ${(await st(p)).world.charged}`);
  await p.screenshot({ path: SH + 'hub-desk.png' });
});
await run('touchlaptop', async () => {
  const p = await open({ viewport: { width: 1366, height: 768 }, hasTouch: true, isMobile: false }); log(`touchlaptop: coarse ${await p.evaluate(() => matchMedia('(pointer: coarse)').matches)}, title text "${await p.locator('.card').first().textContent()}"`);
  await start(p); await room(p, 1, 300); await p.keyboard.press('KeyD'); await steps(p, 30); log(`touchlaptop: after a key press touchUi ${(await st(p)).touchUi}; buttons shown ${await p.locator('.diamond').isVisible().catch(() => false)}`); await p.screenshot({ path: SH + 'touchlaptop.png' });
});
await run('blocked', async () => {
  let p = await open(DESK, (p) => p.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); })); await start(p); await room(p, 0, 230); await steps(p, 60); log(`blocked storage: phase ${(await st(p)).phase} errors ${p.errs.join('|')}`); await p.screenshot({ path: SH + 'nostorage.png' });
  p = await open(DESK, (p) => p.route('**/*.mp3', (r) => r.abort())); await start(p); await room(p, 0, 230); await steps(p, 200); const s = await st(p); log(`blocked audio files: phase ${s.phase} fetchFailed ${s.clipsFetchFailed} caption ${s.caption} shownError ${s.errorShown}`);
  p = await open(DESK, (p) => p.addInitScript(() => { window.AudioContext = undefined; window.webkitAudioContext = undefined; delete window.speechSynthesis; })); await start(p); await room(p, 0, 230); await steps(p, 120); log(`no Web Audio at all: phase ${(await st(p)).phase} err ${(await st(p)).errorShown} ${p.errs.join('|').slice(0, 200)}`);
});
await run('fingers', async () => {
  const p = await open(PHONE); const cdp = await p.context().newCDPSession(p); await start(p); await room(p, 1, 500); await steps(p, 10); await p.evaluate(() => window.__game.setGain(3)); await steps(p, 5);
  const bx = async (q) => { const r = await p.locator(q).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  for (const q of ['.btn-jump', '.btn-slash', '.btn-ability', '.btn-heal', '.btn-pause']) { const r = await p.locator(q).boundingBox(); log(`fingers: ${q} ${r ? Math.round(r.width) + 'x' + Math.round(r.height) + ' at ' + Math.round(r.x) + ',' + Math.round(r.y) : 'hidden'}`); }
  const j = await bx('.btn-jump'), s = await bx('.btn-slash');
  const ev = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await ev('touchStart', [{ x: 120, y: 250, id: 1 }]); await ev('touchMove', [{ x: 170, y: 250, id: 1 }]); await ev('touchStart', [{ x: 170, y: 250, id: 1 }, { ...j, id: 2 }]); await steps(p, 10); await ev('touchStart', [{ x: 170, y: 250, id: 1 }, { ...j, id: 2 }, { ...s, id: 3 }]); await steps(p, 5);
  await ev('touchCancel', []); await steps(p, 60); const a = await st(p); await steps(p, 40); const c = await st(p); log(`fingers: call arrives (touch cancel) mid-move: moveX ${c.moveX}, x ${a.x.toFixed(0)}->${c.x.toFixed(0)} charged ${c.world.charged}`);
  // two fingers on one button, first lifts
  await ev('touchStart', [{ ...s, id: 5 }]); await steps(p, 3); await ev('touchStart', [{ ...s, id: 5 }, { x: s.x + 6, y: s.y + 6, id: 6 }]); await steps(p, 3); await ev('touchEnd', [{ x: s.x + 6, y: s.y + 6, id: 6 }]); await steps(p, 3); await ev('touchEnd', []); await steps(p, 90); log(`fingers: two thumbs on Slash, both lifted: charged ${(await st(p)).world.charged}`);
  await p.screenshot({ path: SH + 'phone-r1.png' }); await p.locator('.btn-pause').dispatchEvent('pointerdown', { pointerId: 9 }); await p.waitForTimeout(600); await p.screenshot({ path: SH + 'phone-pause.png' });
  const h = await p.evaluate(() => { const e = document.querySelector('.pause'); return [e.scrollHeight, e.clientHeight, getComputedStyle(e).overflowY]; }); log('fingers: pause menu scroll ' + h);
});
await run('rotate', async () => {
  const p = await open({ ...PHONE, viewport: { width: 360, height: 748 } }); await p.screenshot({ path: SH + 'portrait-title.png' }); await p.locator('.card.tap').dispatchEvent('pointerdown'); await p.waitForTimeout(3000); let s = await st(p); log(`rotate: portrait phase ${s.phase}: rotateBlock ${s.rotateBlock} paused ${s.paused}`); await p.screenshot({ path: SH + 'portrait.png' }); await p.setViewportSize({ width: 748, height: 360 }); await p.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 60000 }); await steps(p, 60); s = await st(p); log(`rotate: phase ${s.phase} landscape: block ${s.rotateBlock} paused ${s.paused} viewW ${s.viewW}`);
  await p.setViewportSize({ width: 748, height: 200 }); await p.waitForTimeout(600); await steps(p, 20); await p.screenshot({ path: SH + 'short.png' });
});
await run('newcomer', async () => {
  for (const [n, o] of [['desk', DESK], ['phone', PHONE]]) { const p = await open(o); await p.screenshot({ path: SH + `new-${n}-0title.png` }); await start(p); const caps = []; for (let i = 0; i < 90; i++) { await steps(p, 30); const s = await st(p); const cap = await p.evaluate(() => [...document.querySelectorAll('.caption:not(.hidden)')].map((e) => e.textContent).join(' || ')); if (caps.at(-1)?.[1] !== cap) caps.push([i / 2, cap, s.cold.phase]); if ([4, 16, 36, 60, 85].includes(i)) await p.screenshot({ path: SH + `new-${n}-${i}.png` }); }
    log(`newcomer ${n} does nothing for 45 s: ` + caps.map((c) => `${c[0]}s[${c[2]}] ${c[1]}`).join(' / ')); const s = await st(p); log(`newcomer ${n}: phase after 45 s ${s.cold.phase} dodges ${s.cold.dodges} swallowed ${s.cold.swallowed} scene ${s.scene}`); }
});
await run('screens', async () => {
  for (const [n, w, h] of [['ultrawide', 2560, 1080], ['itch', 960, 540], ['tablet', 1024, 768], ['small', 640, 360]]) { const p = await open({ viewport: { width: w, height: h } }); await start(p); await room(p, 1, 330); await steps(p, 90); await p.screenshot({ path: SH + `scr-${n}.png` }); const c = await p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); const cap = [...document.querySelectorAll('.caption:not(.hidden)')].map((e) => { const q = e.getBoundingClientRect(); return [e.textContent.slice(0, 20), Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height), e.scrollHeight > e.clientHeight]; }); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), JSON.stringify(cap)]; }); log(`screens ${n}: canvas ${c}`); }
});
await run('returner', async () => {
  const p = await open(DESK); await start(p); await save(p, { coldOpenDone: 1, cableA: 1, cling: 1, shield: 1, matriarchDone: 1, eliteDone: 1, cableB: 1, lens: 1, compress: 1, wardenDone: 1, dash: 1, prismDone: 1, cordR4: 1, cordR6: 1, cordR9: 1, cordR12: 1, benchRoom: 3, muDone: 1 }); await p.reload(); await p.waitForSelector('.card.tap'); await start(p); await steps(p, 60); await p.screenshot({ path: SH + 'postwin.png' }); await p.keyboard.down('KeyD'); await steps(p, 60 * 14); await p.keyboard.up('KeyD'); const s = await st(p); log(`returner after winning but quitting: endState ${s.world.endState} x ${s.x.toFixed(0)} muOn ${s.world.muOn}`); await p.screenshot({ path: SH + 'postwin2.png' });
});
await b.close(); srv.close();
