// Batch 112: the sound bank builds presets in slices; every preset's samples must be exactly
// those recorded from the one-shot render before the change (hashes in fixtures), at 44.1 and
// 48 kHz, whatever the slice size.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { PresetRender, render, type Preset } from '../../src/core/synth';

const golden = JSON.parse(readFileSync('tests/unit/fixtures/sfx_golden.json', 'utf8')) as Record<string, string>;
const hash = (a: Float32Array) => createHash('sha1').update(Buffer.from(a.buffer)).digest('hex').slice(0, 16);

describe('sliced preset render (batch 112)', () => {
  it('one-shot render matches the recorded waveforms', () => {
    for (const sr of [44100, 48000]) for (const [k, p] of Object.entries(CONFIG.sfx)) expect(hash(render(p as Preset, sr)), `${sr}:${k}`).toBe(golden[`${sr}:${k}`]);
  });
  it('sliced render gives the same samples at any slice size', () => {
    for (const slice of [1, 97, 2048]) {
      for (const [k, p] of Object.entries(CONFIG.sfx)) {
        const r = new PresetRender(p as Preset, 48000);
        let steps = 0;
        while (!r.step(slice)) steps++;
        expect(hash(r.out), `${slice}:${k}`).toBe(golden[`48000:${k}`]);
        if (slice === 2048) expect(steps).toBeGreaterThan(0);
      }
    }
  });
});
