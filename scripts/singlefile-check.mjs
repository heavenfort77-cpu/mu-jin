// The shipped build: one self-contained index.html (decision 61) plus the music files beside
// it (decision 147): dist holds index.html and music/KEY.mp3 for each key in
// clips/music/index.json, nothing else, and no music inside the page.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

const FILE_PACKS = ['music'];
const files = readdirSync('dist');
const fails = [];
const allowed = new Set(['index.html', ...FILE_PACKS.filter((p) => existsSync(`clips/${p}/index.json`))]);
for (const f of files) if (!allowed.has(f)) fails.push('unexpected in dist: ' + f);
if (!files.includes('index.html')) fails.push('dist has no index.html');
for (const pack of FILE_PACKS) {
  if (!existsSync(`clips/${pack}/index.json`)) continue;
  const keys = JSON.parse(readFileSync(`clips/${pack}/index.json`, 'utf8'));
  const have = existsSync(`dist/${pack}`) ? readdirSync(`dist/${pack}`) : [];
  const want = new Set(keys.map((k) => k + '.mp3'));
  for (const k of keys) {
    const f = `dist/${pack}/${k}.mp3`;
    if (!existsSync(f)) fails.push('missing file ' + f);
    else if (statSync(f).size !== statSync(`clips/${pack}/${k}.mp3`).size) fails.push('size differs ' + f);
  }
  for (const h of have) if (!want.has(h)) fails.push(`unexpected file dist/${pack}/${h}`);
  const kb = have.reduce((n, h) => n + statSync(`dist/${pack}/${h}`).size, 0) / 1024;
  console.log(`FILEPACK ${pack} ${have.length} files ${kb.toFixed(1)} kB`);
}
const html = readFileSync('dist/index.html', 'utf8');
if (/<script[^>]+\bsrc=["'](?!data:)/i.test(html)) fails.push('external <script src>');
if (/<link[^>]+\bhref=["'](?!data:)/i.test(html)) fails.push('external <link href>');
if (/\b(src|href)=["']https?:/i.test(html)) fails.push('remote URL in src/href');
if (/\burl\(\s*["']?https?:/i.test(html)) fails.push('remote url() in CSS');
// Batch 23a: audio lives in non-JS data blocks, never in the JS bundle, and every clip in
// each pack's index has its block.
let jsBytes = 0;
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
  if (/data-audio=/.test(m[1])) continue;
  jsBytes += m[2].length;
  if (/[A-Za-z0-9+/]{2000,}/.test(m[2])) fails.push('a base64 run of 2000+ characters inside a JS script (audio belongs in a data block)');
}
for (const pack of readdirSync('clips').filter((p) => !FILE_PACKS.includes(p))) {
  const keys = JSON.parse(readFileSync(`clips/${pack}/index.json`, 'utf8'));
  for (const k of keys) if (!html.includes(`data-audio="${pack}/${k}"`)) fails.push(`missing audio block ${pack}/${k}`);
  console.log(`AUDIOPACK ${pack} ${keys.length} clips`);
}
console.log(`JSBUNDLE ${(jsBytes / 1024).toFixed(1)} kB`);
for (const pack of FILE_PACKS) if (html.includes(`data-audio="${pack}/`)) fails.push(`${pack} is inside the page (decision 147: files beside it)`);
const kb = (statSync('dist/index.html').size / 1024).toFixed(1);
for (const f of fails) console.log('FAIL ' + f);
console.log(`SINGLEFILE ${fails.length ? 'FAIL' : 'PASS'} index.html ${kb} kB`);
process.exit(fails.length ? 1 : 0);
