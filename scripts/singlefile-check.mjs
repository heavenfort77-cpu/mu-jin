// The shipped build: one self-contained index.html (decision 61) plus the audio files beside
// it (decisions 147, 153): dist holds index.html and PACK/KEY.mp3 for each key in
// clips/PACK/index.json, nothing else, and no audio inside the page.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';

const FILE_PACKS = ['music', 'narrator'];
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
// No audio inside the page (decision 153): no data blocks, no long base64 run in a script.
let jsBytes = 0;
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
  jsBytes += m[2].length;
  if (/[A-Za-z0-9+/]{2000,}/.test(m[2])) fails.push('a base64 run of 2000+ characters inside a script (audio belongs in files beside the page)');
}
if (/data-audio=/.test(html)) fails.push('an audio data block inside the page (decision 153: files beside it)');
for (const p of readdirSync('clips')) if (!FILE_PACKS.includes(p)) fails.push(`clips/${p} is not shipped as files (add it to FILE_PACKS)`);
console.log(`JSBUNDLE ${(jsBytes / 1024).toFixed(1)} kB`);
const kb = (statSync('dist/index.html').size / 1024).toFixed(1);
for (const f of fails) console.log('FAIL ' + f);
console.log(`SINGLEFILE ${fails.length ? 'FAIL' : 'PASS'} index.html ${kb} kB`);
process.exit(fails.length ? 1 : 0);
