// The shipped build must be one self-contained index.html (decision 61).
import { readdirSync, readFileSync, statSync } from 'node:fs';

const files = readdirSync('dist');
const fails = [];
if (files.length !== 1 || files[0] !== 'index.html') fails.push('dist must hold only index.html, has: ' + files.join(', '));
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
for (const pack of readdirSync('clips')) {
  const keys = JSON.parse(readFileSync(`clips/${pack}/index.json`, 'utf8'));
  for (const k of keys) if (!html.includes(`data-audio="${pack}/${k}"`)) fails.push(`missing audio block ${pack}/${k}`);
  console.log(`AUDIOPACK ${pack} ${keys.length} clips`);
}
console.log(`JSBUNDLE ${(jsBytes / 1024).toFixed(1)} kB`);
const kb = (statSync('dist/index.html').size / 1024).toFixed(1);
for (const f of fails) console.log('FAIL ' + f);
console.log(`SINGLEFILE ${fails.length ? 'FAIL' : 'PASS'} index.html ${kb} kB`);
process.exit(fails.length ? 1 : 0);
