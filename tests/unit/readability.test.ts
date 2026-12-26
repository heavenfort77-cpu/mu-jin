import { describe, expect, it } from 'vitest';
import { CONFIG, STRINGS } from '../../src/config';
import { Gain } from '../../src/game/gains';
import { KINDS, Kind } from '../../src/game/hairballs';
import { R1, R3, R4, R6 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 150 (post-jam player comments; owner 2026-12-23): a boss shows it is dying (a bar
// like the dust's own), an uncut power line names itself near him, and the goal line says
// what to do next.
function world(): World {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  return w;
}

describe('readability (batch 150)', () => {
  it('no boss bar out of a fight; each boss bar falls with its health', () => {
    const w = world();
    w.enter(R1, 300);
    expect(w.bossHealth()).toBe(-1);
    w.enter(R1, R1.arenaX + 400);
    expect(w.arena.elite).not.toBeNull();
    w.arena.fightOn = true;
    expect(w.bossHealth()).toBe(1);
    expect(w.bossName).toBe('boss.elite');
    w.arena.elite!.hp = KINDS[Kind.Elite]!.hp / 2;
    expect(w.bossHealth()).toBeCloseTo(0.5);
    w.enter(R3, R3.denX + 300);
    w.den.fightOn = true;
    expect(w.bossHealth()).toBe(1);
    expect(w.bossName).toBe('boss.matriarch');
    w.enter(R4, 300);
    w.warden.fightOn = true;
    w.warden.members[0]!.hp = CONFIG.warden.wardenHp / 4;
    expect(w.bossHealth()).toBeCloseTo(0.25);
    expect(w.bossName).toBe('boss.warden');
    w.enter(R6, 300);
    w.prism.fightOn = true;
    expect(w.bossHealth()).toBe(1);
    expect(w.bossName).toBe('boss.prism');
    for (const k of ['boss.elite', 'boss.matriarch', 'boss.warden', 'boss.prism'] as const) expect(STRINGS[k].length).toBeGreaterThan(0);
  });

  it('an uncut power line within reach is named; cut or far away, it is not', () => {
    const w = world();
    w.enter(R3, R3.cableAX - 100);
    expect(w.nearUncutLine()).toBe(true);
    w.player.x = R3.cableAX - CONFIG.world.lineLabelPx - 10;
    expect(w.nearUncutLine()).toBe(false);
    w.player.x = R3.cableAX;
    w.gains[Gain.CableA] = 1;
    expect(w.nearUncutLine()).toBe(false);
    w.enter(R4, R4.cordX! - 50);
    expect(w.nearUncutLine()).toBe(true);
    w.gains[Gain.CordR4] = 1;
    expect(w.nearUncutLine()).toBe(false);
    w.enter(R1, R1.cableX - 50);
    expect(w.nearUncutLine()).toBe(true);
  });

  it('the goal line: lines to cut with the count, then the open door, then back to the family, then nothing after the ending', () => {
    const w = world();
    expect(w.goalLine()).toBe(STRINGS['goal.lineA'] + '0' + STRINGS['goal.lineB']);
    w.gains[Gain.CordR6] = 1;
    expect(w.goalLine()).toBe(STRINGS['goal.lineA'] + '1' + STRINGS['goal.lineB']);
    for (const g of [Gain.CableA, Gain.CordR4, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
    w.arena.setProgress(true, true, false);
    expect(w.goalLine()).toBe(STRINGS['goal.open']);
    w.gains[Gain.MuDone] = 1;
    expect(w.goalLine()).toBe(STRINGS['goal.family']);
    w.gains[Gain.EndingSeen] = 1;
    expect(w.goalLine()).toBe('');
  });
});
