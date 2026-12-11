import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs module without types
import { checkSource, RULES } from '../../scripts/hotcheck-core.mjs';

type R = { regions: number; failures: { rule: string }[] };
const hot = (body: string): R => checkSource('// @hot\n' + body + '\n// @hot-end\n') as R;

// Mutation test of the monitor: every rule must fire on its bad line inside a hot
// region and stay quiet on the same line outside one.
const BAD: [string, string][] = [
  ['object creation (new)', 'const v = new Vec3();'],
  ['array or object literal', 'const o = { a: 1 };'],
  ['empty array literal', 'list = [];'],
  ['closure (=>)', 'cb(() => 1);'],
  ['function expression', 'cb(function () {});'],
  ['template string', 'const s = `x${y}`;'],
  ['spread', 'f(...args);'],
  ['array chain / traversal', 'xs.filter(isAlive);'],
  ['Object/JSON helper', 'JSON.stringify(state);'],
  ['string building', 'label = n.toFixed(1);'],
  ['name lookup', 'document.querySelector(sel);'],
  ['DOM read', 'el.getBoundingClientRect();'],
  ['unchecked DOM write', 'el.textContent = text;'],
  ['audio-node creation', 'ctx.createOscillator();'],
  ['console', 'console.log(x);'],
];

describe('hotcheck', () => {
  it('has a mutation case for every rule', () => {
    const names = (RULES as [string, RegExp][]).map((r) => r[0]).sort();
    expect(BAD.map((b) => b[0]).sort()).toEqual(names);
  });
  for (const [rule, line] of BAD) {
    it('fires: ' + rule, () => {
      expect(hot(line).failures.map((f) => f.rule)).toContain(rule);
      expect((checkSource(line) as R).failures.length).toBe(0);
    });
  }
  it('passes clean hot code and ignores comments and strings', () => {
    const r = hot('x += vx * dt;\nif (a[i]! > 0) b[i] = 1;\n// new Thing() in a comment\nctx.fillStyle = "a => b";\nsetText(el, s);');
    expect(r.failures).toEqual([]);
  });
  it('catches unclosed and stray markers', () => {
    expect((checkSource('// @hot\nx = 1;\n') as R).failures[0]?.rule).toBe('@hot not closed');
    expect((checkSource('// @hot-end\n') as R).failures[0]?.rule).toBe('@hot-end without @hot');
  });
});
