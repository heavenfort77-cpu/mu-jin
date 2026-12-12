import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { MuMove } from '../../src/game/muFight';
import { PerfBot, PerfFight } from '../../src/game/perfBot';
import { R4, R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 31: the perf scene bot plays the real heaviest fights and holds them in their last
// phase for as long as the measurement runs (here 90 s of game time each).
const HZ = CONFIG.loop.stepHz;

function run(w: World, bot: PerfBot, s: number, each?: (w: World) => void) {
  const inp = new Input();
  for (let i = 0; i < HZ * s; i++) {
    bot.drive(w, inp);
    inp.latch(1 / HZ);
    w.step(inp);
    if (each) each(w);
  }
}

describe('perf bot (batch 31)', () => {
  it('Mu: reaches phase 3, Max Suction comes, Mu never overheats, no deaths', () => {
    const w = new World();
    w.gains.fill(0);
    for (const g of [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone, Gain.Compress, Gain.WardenDone, Gain.Pin]) w.gains[g] = 1;
    w.applyGains();
    w.player.weapon = 0;
    w.applyLoadout();
    w.enterAtNest(R7.id);
    const bot = new PerfBot();
    bot.start(PerfFight.Mu);
    let p3 = 0;
    let sucks = 0;
    let wasSuck = false;
    run(w, bot, 90, (x) => {
      if (x.mu.on && x.mu.phase === 3) p3++;
      const s = x.mu.state === MuMove.SuckTell;
      if (s && !wasSuck) sucks++;
      wasSuck = s;
    });
    expect(w.mu.on).toBe(true);
    expect(w.mu.phases).toBe(3);
    expect(w.mu.phase).toBe(3);
    expect(w.mu.overheated).toBe(false);
    expect(w.player.deaths).toBe(0);
    expect(p3).toBeGreaterThan(HZ * 60);
    expect(sucks).toBeGreaterThan(3);
  });

  it('Warden: the fight stays on in its late mode, no deaths', () => {
    const w = new World();
    w.gains.fill(0);
    for (const g of [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone]) w.gains[g] = 1;
    w.applyGains();
    w.enterAtNest(R4.id);
    w.player.place(R4.wardenX + CONFIG.warden.startInPx + 60, R4.floorY);
    const bot = new PerfBot();
    bot.start(PerfFight.Warden);
    let hits = 0;
    let hp = -1;
    let late = 0;
    run(w, bot, 90, (x) => {
      const b = x.warden.members[0]!.hp;
      if (hp >= 0 && b < hp) hits++;
      if (x.warden.fightOn && b <= CONFIG.warden.wardenHp * CONFIG.warden.elroyAtK) late++;
      hp = b;
    });
    expect(w.warden.fightOn).toBe(true);
    expect(w.warden.done).toBe(false);
    expect(w.player.deaths).toBe(0);
    expect(hits).toBeGreaterThan(20);
    expect(late).toBeGreaterThan(HZ * 80);
  });
});
