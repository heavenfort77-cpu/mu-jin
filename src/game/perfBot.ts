// Perf scene bot (batch 31, dev only): plays the real heaviest fights for the perf gate
// (rule 24: the heaviest scene, real play). It walks to the boss, slashes in reach, jumps a
// Mu dash that comes at him, and runs from Max Suction or a Warden wind-up. Dev holds keep
// the fight in its last phase for as long as the measurement runs: full wisps, Mu's Heat
// held under overheat once phase 3 is reached, the Warden held above zero in its late mode.
// Reached only through __game.perfFight(); never on in a normal game.

import { CONFIG } from '../config';
import { A, type Input } from '../core/input';
import { MuMove } from './muFight';
import type { World } from './world';

const P = CONFIG.player;
const CO = CONFIG.coldOpen;
const WD = CONFIG.warden;
const PR = CONFIG.prism;

// Batch 64: Prism = the Sunbeam Prism fight in R6 (desk art), held in phase 2.
export const PerfFight = { Off: 0, Mu: 1, Warden: 2, Prism: 3 } as const;

export class PerfBot {
  kind = 0;
  steps = 0;
  private lastSlash = -99;

  start(kind: number): void {
    this.kind = kind;
    this.steps = 0;
    this.lastSlash = -99;
  }

  stop(inp: Input): void {
    this.kind = 0;
    inp.keyHeld[A.Left] = 0;
    inp.keyHeld[A.Right] = 0;
    inp.keyHeld[A.Jump] = 0;
  }

  // @hot
  // Called once per logic step, before input.latch.
  drive(w: World, inp: Input): void {
    if (this.kind === 0) return;
    this.steps++;
    const p = w.player;
    p.wisps = P.maxWisps;
    let tx = p.x + 200;
    let reach = 40;
    let flee = false;
    let hop = false;
    if (this.kind === PerfFight.Mu) {
      const mu = w.mu;
      if (mu.on) {
        if (mu.phase < mu.phases && mu.heat < (mu.phases - 1) * mu.heatPer - 1) mu.heat = (mu.phases - 1) * mu.heatPer - 1;
        if (mu.phase === mu.phases && mu.heat > mu.heatMax() - mu.heatPer * 0.5) mu.heat = mu.floor() + 1;
        tx = mu.x;
        reach = CO.muW / 2 + 30;
        const inFront = (p.x - mu.x) * mu.dir > 0;
        flee = (mu.state === MuMove.SuckTell || mu.state === MuMove.Suck) && inFront;
        hop = mu.state === MuMove.Dash && inFront && Math.abs(mu.x - p.x) < 230;
      }
    } else if (this.kind === PerfFight.Prism) {
      const pr = w.prism;
      if (pr.fightOn) {
        if (!pr.phase2() || pr.hp < PR.hp * 0.2) pr.hp = PR.hp * PR.phase2At - 1;
        tx = pr.x;
        reach = 40;
        flee = pr.anyTell() && Math.abs(pr.x - p.x) < 90;
      }
    } else {
      const wd = w.warden;
      const boss = wd.members[0]!;
      if (wd.fightOn) {
        if (boss.hp > WD.wardenHp * WD.elroyAtK || boss.hp < WD.wardenHp * 0.2) boss.hp = WD.wardenHp * WD.elroyAtK;
        tx = boss.x;
        reach = 34;
        flee = wd.anyWindup() && Math.abs(boss.x - p.x) < 90;
      }
    }
    const dx = tx - p.x;
    const toward = dx > 0 ? 1 : -1;
    let mx = 0;
    if (flee) mx = -toward;
    else if (Math.abs(dx) > reach) mx = toward;
    else if (this.steps - this.lastSlash > 20) {
      p.facing = toward;
      inp.queued[A.Slash] = 1;
      this.lastSlash = this.steps;
    }
    if (hop && p.onGround) inp.queued[A.Jump] = 1;
    inp.keyHeld[A.Jump] = hop || (!p.onGround && p.vy < 0) ? 1 : 0;
    inp.keyHeld[A.Right] = mx > 0 ? 1 : 0;
    inp.keyHeld[A.Left] = mx < 0 ? 1 : 0;
  }
  // @hot-end
}
