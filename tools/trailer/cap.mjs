// Trailer footage: steps the game's clock (Playwright clock) and pipes canvas JPEGs to ffmpeg.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, renameSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from '/home/claude/mu-jin/node_modules/playwright-core/index.mjs';
const DIR = '/tmp/capdist', OUT = process.argv[2] ?? '/tmp/cap/clips', PLAN = process.argv[3] ?? 'probe';
const T = { '.html': 'text/html', '.mp3': 'audio/mpeg', '.json': 'application/json' };
const srv = createServer((q, r) => { let f = join(DIR, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r); }).listen(4198);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
await p.clock.install();
await p.goto('http://127.0.0.1:4198/?tier=desktop&pr=1.5&music=0');
const until = async (fn, arg, ms = 120000) => { const t0 = Date.now(); while (!(await p.evaluate(fn, arg).catch(() => false))) { if (Date.now() - t0 > ms) throw new Error('timeout ' + fn); await p.clock.runFor(100); await new Promise((o) => setTimeout(o, 20)); } };
const run = (ms) => p.clock.runFor(ms);
const G = (f, a) => p.evaluate(f, a);
async function clip(name, sec, sel = 'canvas.game', each = null, fps = 30) {
  const tmp = `${OUT}/${name}.part.mp4`;
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-f', 'mp4', tmp]);
  const n = Math.round(sec * fps); const t0 = Date.now();
  // Real speed: each video frame advances exactly 60/fps logic steps of the game (60 Hz),
  // read from the game's own step counter (the fake clock fires rAF faster than real time).
  const st0 = await G(() => window.__game.steps());
  for (let i = 0; i < n; i++) {
    if (each) await each(i);
    const target = st0 + Math.round(((i + 1) * 60) / fps);
    while ((await G(() => window.__game.steps())) < target) await run(2);
    const d = await G((s) => document.querySelector(s).toDataURL('image/jpeg', 0.92), sel);
    if (!ff.stdin.write(Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'))) await new Promise((o) => ff.stdin.once('drain', o));
  }
  ff.stdin.end(); const code = await new Promise((o) => ff.on('close', o));
  if (code === 0) renameSync(tmp, `${OUT}/${name}.mp4`);
  console.log(`CLIP ${name} ${n} frames ${((Date.now() - t0) / n).toFixed(0)} ms/frame exit ${code}`);
}
// Boot: logo, splash, tap.
await until(() => document.querySelector('canvas.intro') !== null);
const plan = (await import(`/tmp/cap/plan-${PLAN}.mjs`)).default;
await plan({ p, clip, until, run, G });
await b.close(); srv.close();
