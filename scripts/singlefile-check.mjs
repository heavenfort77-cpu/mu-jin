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
const kb = (statSync('dist/index.html').size / 1024).toFixed(1);
for (const f of fails) console.log('FAIL ' + f);
console.log(`SINGLEFILE ${fails.length ? 'FAIL' : 'PASS'} index.html ${kb} kB`);
process.exit(fails.length ? 1 : 0);
