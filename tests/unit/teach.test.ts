import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STRINGS, type StringKey } from '../../src/config';
import { MuMove } from '../../src/game/muFight';
import { LINES, SEQ_LINES } from '../../src/game/narration';
import { NOT_SKILLS, NOT_TELLS, TEACH, TEACH_GAPS } from '../../src/game/teach';

// Batch 124 (owner 2026-12-14 15:09): every new skill or tell is taught or hinted by the
// narrator, like a documentary. A new Mu move or player method fails here until it has a
// narrator line in TEACH (or is named plumbing in NOT_SKILLS / NOT_TELLS).
const played = new Set<string>([...LINES.map((l) => l.key), ...SEQ_LINES.flat(2)]);

describe('the narrator teaches every skill and tell (batch 124)', () => {
  it('every Mu move is a taught tell, a listed gap or not a tell', () => {
    const missing = Object.keys(MuMove).filter((m) => !(`mu.${m}` in TEACH) && !TEACH_GAPS.includes(`mu.${m}`) && !NOT_TELLS.includes(m));
    expect(missing).toEqual([]);
  });

  it('every player method is a taught skill, a listed gap or plumbing', () => {
    const src = readFileSync('src/game/player.ts', 'utf8');
    const names = [...src.matchAll(/^ {2}private ([a-zA-Z]+)\(/gm)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(10);
    const missing = names.filter((m) => !(`player.${m}` in TEACH) && !TEACH_GAPS.includes(`player.${m}`) && !NOT_SKILLS.includes(m));
    expect(missing).toEqual([]);
  });

  it('every teaching line exists and is one the narrator plays; no gap is also taught', () => {
    const bad: string[] = [];
    for (const [id, keys] of Object.entries(TEACH)) {
      for (const k of keys) if (!(k in STRINGS) || !played.has(k as StringKey)) bad.push(`${id} ${k}`);
    }
    expect(bad).toEqual([]);
    expect(TEACH_GAPS.filter((g) => g in TEACH)).toEqual([]);
  });
});
