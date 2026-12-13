// Batch 91: which narrator lines the game can play (event lines, sequences, fill pools and any
// other 'n.' key in the game code) and which have an Edwin clip in clips/narrator. A report, not
// a gate: lines without a clip play in the browser voice until rendered (batch 17), and the
// batch-61 proposals wait for the owner. From the repo root:
// npx vitest run -c tools/audio/vitest.config.ts --silent=false
import { readdirSync, readFileSync } from 'node:fs';
import { it } from 'vitest';
it('narrator clip report', async () => {
  const { LINES, SEQ_LINES, POOLS } = await import('../../src/game/narration');
  const { SCRIPT } = await import('../../src/script/narrator');
  const clips = new Set(JSON.parse(readFileSync('clips/narrator/index.json', 'utf8')) as string[]);
  const files = new Set(readdirSync('clips/narrator').filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)));
  const placed = new Map<string, string>();
  for (const l of LINES as any[]) placed.set(l.key, 'event');
  for (const s of SEQ_LINES) for (const st of s) for (const k of st) placed.set(k, 'sequence');
  POOLS.forEach((p) => p.forEach((k) => placed.set(k, 'fill')));
  for (const dir of ['src/game', 'src']) {
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.ts'))) {
      const src = readFileSync(`${dir}/${f}`, 'utf8');
      for (const m of src.matchAll(/'(n\.[a-z0-9]+(?:\.[a-zA-Z0-9]+)+)'/g)) if (!placed.has(m[1]!)) placed.set(m[1]!, `code ${f}`);
    }
  }
  const script = new Map((SCRIPT as any[]).filter((l) => l.speaker === 'narrator').map((l) => [l.key, l]));
  const missing: string[] = [];
  for (const [k, why] of placed) if (!clips.has(k)) missing.push(`${k} (${why}${script.has(k) ? '' : ', not in the script'})`);
  const noFile = [...clips].filter((k) => !files.has(k));
  const unplaced = [...clips].filter((k) => !placed.has(k));
  console.log(`CLIPS placed ${placed.size}, with a clip ${placed.size - missing.length}, without ${missing.length}; index ${clips.size}, index keys with no mp3 ${noFile.length}, clips not placed ${unplaced.length}`);
  for (const m of missing) console.log(`NOCLIP ${m}`);
  for (const k of noFile) console.log(`NOFILE ${k}`);
  for (const k of unplaced) console.log(`UNPLACED ${k}`);
});
