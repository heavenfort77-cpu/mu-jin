import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { PerfBot, PerfFight } from '../../src/game/perfBot';
import { ROOMS, RoomId } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 64: the perf run's Prism scene (R6, desk art): the fight starts on entry, the bot
// holds it in phase 2 for the measured span and does not die.
describe('perf bot: the Prism fight (batch 64)', () => {
  it('fight on, phase 2 held, no deaths over 30 s', () => {
    const w = new World();
    w.gains.fill(0);
    for (const g of [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone]) w.gains[g] = 1;
    w.applyGains();
    const r6 = ROOMS[RoomId.R6]!;
    w.enter(r6, (r6.prismX ?? 0) + CONFIG.prism.startInPx + 80);
    const bot = new PerfBot();
    bot.start(PerfFight.Prism);
    const inp = new Input();
    for (let i = 0; i < CONFIG.loop.stepHz * 30; i++) {
      bot.drive(w, inp);
      inp.latch(1 / CONFIG.loop.stepHz);
      w.step(inp);
    }
    expect(w.prism.fightOn).toBe(true);
    expect(w.prism.phase2()).toBe(true);
    expect(w.player.deaths).toBe(0);
    expect(w.prism.moves).toBeGreaterThan(2);
  });
});
