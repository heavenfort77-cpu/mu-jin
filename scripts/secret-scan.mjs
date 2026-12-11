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
const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' }).split('\n').filter((f) => f && !f.endsWith('package-lock.json'));
let n = 0;
for (const f of files) {
  let t;
  try {
    t = readFileSync(f, 'utf8');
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
