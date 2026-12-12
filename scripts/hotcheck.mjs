// CLI: node scripts/hotcheck.mjs src. Prints PASS/FAIL and failing lines only.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { checkSource } from './hotcheck-core.mjs';

// Files that hold per-frame or per-event code must mark at least one hot region.
const REQUIRED = [
  'src/main.ts',
  'src/core/loop.ts',
  'src/core/input.ts',
  'src/core/camera.ts',
  'src/core/pool.ts',
  'src/core/speech.ts',
  'src/core/perf.ts',
  'src/core/ui.ts',
  'src/arena/testArena.ts',
  'src/game/coldOpen.ts',
  'src/game/heatMap.ts',
  'src/game/hubArt.ts',
  'src/game/player.ts',
  'src/game/mites.ts',
  'src/game/world.ts',
  'src/game/warden.ts',
  'src/game/narration.ts',
  'src/game/felt.ts',
  'src/game/doc.ts',
];

function walk(d, out) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|js|mjs)$/.test(n)) out.push(p);
  }
  return out;
}

const root = process.argv[2] ?? 'src';
const files = walk(root, []);
let fails = 0;
let regions = 0;
const seen = new Set();
for (const f of files) {
  const rel = relative(process.cwd(), f).split('\\').join('/');
  const r = checkSource(readFileSync(f, 'utf8'));
  regions += r.regions;
  if (r.regions > 0) seen.add(rel);
  for (const x of r.failures) {
    fails++;
    console.log(`FAIL ${rel}:${x.line} ${x.rule}: ${x.code}`);
  }
}
for (const req of REQUIRED) {
  if (!seen.has(req)) {
    fails++;
    console.log(`FAIL ${req}: no @hot region (required file)`);
  }
}
console.log(`HOTCHECK ${fails === 0 ? 'PASS' : 'FAIL'} files ${files.length} regions ${regions} failures ${fails}`);
process.exit(fails === 0 ? 0 : 1);
