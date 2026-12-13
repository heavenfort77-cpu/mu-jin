// Batch 68: the fps gate pooled over the 3 parallel perf shards (owner's call 2026-12-13).
// Usage: node scripts/perf-pool.mjs <dir with shard-N.json> <expected shard count>
// Same formula as the single-job gate: per heavy scene, mean on fps / mean off fps over all
// samples >= 0.95 (or on >= 58, or a software GPU, which the shards' own real-GPU gate fails).
// A shard that did not report is a fail: a check that didn't run is not a pass.
import { readdirSync, readFileSync } from 'node:fs';

const [dir = 'perf-out', wantArg = '3'] = process.argv.slice(2);
const want = Number(wantArg);
let files = [];
try {
  files = readdirSync(dir).filter((f) => /^shard-\d+\.json$/.test(f)).sort();
} catch {
  files = [];
}
const shards = files.map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const gates = [];
gates.push([`fps shards reported (${shards.length} of ${want}: ${shards.map((s) => s.shard).join(',') || 'none'})`, shards.length === want]);
const scenes = shards.length > 0 ? Object.keys(shards[0].scenes) : [];
const software = shards.some((s) => s.software);
const f = (x) => x.toFixed(2);
for (const sc of scenes) {
  const xs = shards.flatMap((s) => s.scenes[sc] ?? []);
  const per = shards.map((s) => {
    const ys = s.scenes[sc] ?? [];
    const r = ys.reduce((a, y) => a + y.on, 0) / ys.reduce((a, y) => a + y.off, 0);
    return `s${s.shard} ${f(r)}`;
  });
  const need = shards.reduce((a, s) => a + s.rounds, 0);
  const on = xs.reduce((a, x) => a + x.on, 0) / xs.length;
  const off = xs.reduce((a, x) => a + x.off, 0) / xs.length;
  console.log(`PERFPOOL ${sc} ${per.join(' ')}`);
  gates.push([`fps >= 58, or >= 95% of the same moments with drawing off (${sc}, ${xs.length} of ${need} samples pooled over ${shards.length} shards: ${f(on)}/${f(off)} = ${f(on / off)})`, xs.length === need && xs.length > 0 && (software || on >= 58 || on / off >= 0.95)]);
}
for (const [n, ok] of gates) console.log(`GATE ${ok ? 'PASS' : 'FAIL'} ${n}`);
process.exit(gates.every((g) => g[1]) ? 0 : 1);
