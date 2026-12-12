// Scan tracked files for tokens, keys and emails before every push (studio security rules).
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const PATTERNS = [
  ['GitHub token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/],
  ['AWS key', /\bAKIA[0-9A-Z]{16}\b/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['API key', /\b(sk|rk)-[A-Za-z0-9_-]{20,}/],
  ['email', /[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com|anthropic\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/],
];
// An MP3's audio frames are compressed noise that matches the email pattern by chance (session
// 10, two music files); text a person could put there lives in the tags: ID3v2 at the start (its
// size is in the header) and ID3v1 in the last 128 bytes. Only those are scanned.
function mp3Tags(f) {
  const b = readFileSync(f);
  let head = 0;
  if (b.length >= 10 && b.toString('latin1', 0, 3) === 'ID3') head = 10 + (((b[6] & 127) << 21) | ((b[7] & 127) << 14) | ((b[8] & 127) << 7) | (b[9] & 127));
  const tail = b.length >= 128 && b.toString('latin1', b.length - 128, b.length - 125) === 'TAG' ? b.toString('latin1', b.length - 128) : '';
  return b.toString('latin1', 0, Math.min(head, b.length)).replace(/\0/g, '\n') + '\n' + tail.replace(/\0/g, '\n');
}

const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' }).split('\n').filter((f) => f && !f.endsWith('package-lock.json'));
let n = 0;
for (const f of files) {
  let t;
  try {
    t = f.endsWith('.mp3') ? mp3Tags(f) : readFileSync(f, 'utf8');
  } catch {
    continue;
  }
  t.split('\n').forEach((line, i) => {
    for (const [name, re] of PATTERNS) if (re.test(line)) {
      n++;
      console.log(`FAIL ${f}:${i + 1} ${name}`);
    }
  });
}
console.log(`SECRETSCAN ${n ? 'FAIL' : 'PASS'} files ${files.length}`);
process.exit(n ? 1 : 0);
