import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STRINGS, type StringKey } from '../../src/config';
import { MuMove } from '../../src/game/muFight';
import { LINES, SEQ_LINES } from '../../src/game/narration';
import { SCRIPT } from '../../src/script/narrator';
import { NOT_SKILLS, NOT_TELLS, TEACH, TEACH_GAPS } from '../../src/game/teach';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { NL } from '../../src/game/narration';
import { Weapon } from '../../src/game/player';
import { R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { Build, inMuFight, wearBuild } from './bots';

// Batch 124 (owner 2026-12-14 15:09): every new skill or tell is taught or hinted by the
// narrator, like a documentary. A new Mu move or player method fails here until it has a
// narrator line in TEACH (or is named plumbing in NOT_SKILLS / NOT_TELLS).
// Batch 137: the cold open plays its own lines (the jump lesson among them).
const played = new Set<string>([...LINES.map((l) => l.key), ...SEQ_LINES.flat(2), ...SCRIPT.filter((l) => l.trigger.startsWith('coldopen.')).map((l) => l.key)]);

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

  // Batch 125: the four lines for the batch 124 gaps mark when their move is due.
  const due = (w: World, i: number) => w.narration.pendingAt[i]! >= 0 || w.narration.said[i] === 1;
  function plain(): World {
    const w = new World();
    w.gains.fill(0);
    w.gear.setMask(0);
    w.gains[Gain.Cling] = 1;
    w.gains[Gain.Compress] = 1;
    w.applyGains();
    w.applyLoadout();
    w.enterAtNest(R7.id);
    return w;
  }
  it('the shield charge line marks with the thimble in hand, not without', () => {
    const w = plain();
    w.step(new Input());
    expect(due(w, NL.TutCharge)).toBe(false);
    wearBuild(w, Build.Knight);
    expect(w.player.weapon).toBe(Weapon.Shield);
    w.step(new Input());
    expect(due(w, NL.TutCharge)).toBe(true);
  });
  it('the slam line marks falling once the fold is known, not before', () => {
    const fall = (w: World) => {
      w.player.y -= 200;
      for (let i = 0; i < 10; i++) w.step(new Input());
      expect([w.player.onGround, w.player.vy > 0]).toEqual([false, true]);
    };
    const w = plain();
    fall(w);
    expect(due(w, NL.TutSlam)).toBe(false);
    w.player.used[6] = 1;
    fall(w);
    expect(due(w, NL.TutSlam)).toBe(true);
  });
  it('the Static line marks once a pounce is affordable, not before', () => {
    const w = plain();
    w.player.static = CONFIG.stat.pounceCost - 1;
    w.step(new Input());
    expect(due(w, NL.TutStatic)).toBe(false);
    w.player.static = CONFIG.stat.pounceCost;
    w.step(new Input());
    expect(due(w, NL.TutStatic)).toBe(true);
  });
  it('the flick hint marks after the first flick by Mu, not before', () => {
    const { w } = inMuFight();
    w.step(new Input());
    expect([w.mu.on, due(w, NL.MuHintFlick)]).toEqual([true, false]);
    w.mu.flicks = 1;
    w.step(new Input());
    expect(due(w, NL.MuHintFlick)).toBe(true);
  });
});
