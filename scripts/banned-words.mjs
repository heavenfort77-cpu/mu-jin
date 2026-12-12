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
    // Encoded data (the inlined voice clips, batch 21b) is not text: runs of 80 or more
    // base64 characters are removed before the scan, so random letters inside them do not
    // count. Any word in prose, code or strings is still scanned.
    const line = lines[i].replace(/[A-Za-z0-9+/=]{80,}/g, ' ').toLowerCase();
    for (const w of BANNED) {
      if (line.includes(w)) {
        console.log(`BANNEDWORD ${f}:${i + 1}`);
        fails++;
      }
    }
  }
}
console.log(`BANNEDWORDS ${fails === 0 ? 'PASS' : 'FAIL'} files ${files.length} hits ${fails}`);
process.exit(fails === 0 ? 0 : 1);
