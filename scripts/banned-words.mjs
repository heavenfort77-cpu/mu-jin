// Fails when a word the owner has banned appears anywhere in the tracked files (decision
// 131). Words are stored split so this file passes its own check.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BANNED = [['po', 'go']].map((p) => p.join(''));
const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => f && !/\.(png|jpg|mp3|ico|woff2?)$/.test(f) && f !== 'package-lock.json');
let fails = 0;
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    for (const w of BANNED) {
      if (lines[i].toLowerCase().includes(w)) {
        console.log(`BANNEDWORD ${f}:${i + 1}`);
        fails++;
      }
    }
  }
}
console.log(`BANNEDWORDS ${fails === 0 ? 'PASS' : 'FAIL'} files ${files.length} hits ${fails}`);
process.exit(fails === 0 ? 0 : 1);
