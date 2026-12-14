import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { laneMax, laneMin, MuMove } from '../../src/game/muFight';
import { Weapon } from '../../src/game/player';
import { R7 } from '../../src/game/rooms';
import { NL } from '../../src/game/narration';
import { World } from '../../src/game/world';

// Batch 117a (owner 2026-12-14: each Way heats Mu its own way; the Knight anchors): a shield
// charge facing Mu blocks its dash or braces against its suction.
const KN = CONFIG.knight;
const C = CONFIG.coldOpen;
const HZ = CONFIG.loop.stepHz;

// cut: power cords cut (4, the full game; 0, the rush: a heavy dash).
function inFight(cut = 4) {
  const w = new World();
  w.gains.fill(0);
  w.gear.setMask(0);
  w.gains[Gain.Shield] = 1;
  for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12].slice(0, cut)) w.gains[g] = 1;
  w.applyGains();
  w.applyLoadout();
  w.enterAtNest(R7.id);
  const inp = new Input();
  for (let i = 0; i < 400 && !w.mu.on; i++) {
    inp.moveX = 1;
    w.step(inp);
  }
  inp.moveX = 0;
  return { w, inp };
}

// Mu mid-move at the lane's middle, facing left toward him; he is charging (Shield in hand)
// with the given facing, just inside the reach of its front.
function meet(state: number, facing: number, weapon: number = Weapon.Shield, cut = 4) {
  const { w, inp } = inFight(cut);
  const mu = w.mu;
  const p = w.player;
  mu.x = (laneMin(R7) + laneMax(R7)) / 2;
  mu.px = mu.x;
  mu.dir = -1;
  mu.target = laneMin(R7);
  mu.state = state;
  mu.t = 0;
  p.weapon = weapon;
  const gap = state === MuMove.Suck ? CONFIG.mu.intakePx - 6 : C.lipW;
  p.place(mu.x - C.muW / 2 - gap, R7.floorY);
  p.facing = facing;
  p.slashFacing = facing;
  p.dashT = p.dashSteps;
  p.dashCool = 0;
  const heat = mu.heat;
  const hurts = p.hurts;
  const blocks = mu.shieldBlocks;
  w.step(inp);
  return { w, mu, p, dHeat: mu.heat - heat, hurt: p.hurts - hurts, blocks: mu.shieldBlocks - blocks };
}

describe('the Knight against Mu (batch 117a)', () => {
  it('a charge facing the dash front blocks it: no hit, a Heat burst, Mu recoils without resting, the charge cools', () => {
    const r = meet(MuMove.Dash, 1);
    expect(r.hurt).toBe(0);
    expect(r.blocks).toBe(1);
    expect(r.dHeat).toBeGreaterThanOrEqual(KN.muBlockHeat - CONFIG.mu.ventPerS);
    expect(r.mu.state).toBe(MuMove.Dash);
    expect(r.mu.target).toBeGreaterThan(r.mu.x);
    expect(r.p.dashT).toBe(0);
    expect(r.p.dashCool).toBeGreaterThanOrEqual(Math.round(KN.muBlockCoolS * HZ) - 1);
    // The recoil ends in Idle (no rest) and is no miss (no strain).
    const s0 = r.mu.strainHeat;
    for (let i = 0; i < 600 && r.mu.state === MuMove.Dash; i++) r.w.step(new Input());
    expect(r.mu.state).toBe(MuMove.Idle);
    expect(r.mu.strainHeat).toBe(s0);
  });
  it('a charge facing the intake braces against Max Suction: no gulp, a Heat burst', () => {
    const r = meet(MuMove.Suck, 1);
    expect(r.hurt).toBe(0);
    expect(r.blocks).toBe(1);
    expect(r.mu.state).toBe(MuMove.Dash);
  });
  it('no block with his back to it, without the Shield, or with the switch off', () => {
    expect(meet(MuMove.Dash, -1).hurt).toBe(1);
    expect(meet(MuMove.Dash, 1, Weapon.Needle).hurt).toBe(1);
    const k = KN as unknown as { muBlockOn: boolean };
    k.muBlockOn = false;
    try {
      const r = meet(MuMove.Dash, 1);
      expect(r.hurt).toBe(1);
      expect(r.blocks).toBe(0);
    } finally {
      k.muBlockOn = true;
    }
  });
  // Batch 121 (owner 2026-12-14 14:09, "both"): the heavy-dash cue, a look and a line.
  it('a cord-fed heavy dash goes through the shield: a hit, no block, and the prey line once', () => {
    const r = meet(MuMove.Dash, 1, Weapon.Shield, 0);
    expect(r.mu.dashW).toBeGreaterThan(CONFIG.mu.dashWisps);
    expect(r.hurt).toBe(1);
    expect(r.blocks).toBe(0);
    expect(r.mu.shieldBreaks).toBe(1);
    r.w.step(new Input());
    const n = r.w.narration;
    expect(n.pendingAt[NL.MuPreySurge]! >= 0 || n.said[NL.MuPreySurge] === 1).toBe(true);
    // A light dash (the full game) is blocked and breaks nothing.
    const f = meet(MuMove.Dash, 1);
    expect(f.blocks).toBe(1);
    expect(f.mu.shieldBreaks).toBe(0);
    // Back to the charge facing away: a hit, but no break (the shield was not set).
    expect(meet(MuMove.Dash, -1, Weapon.Shield, 0).mu.shieldBreaks).toBe(0);
  });
  it('a heavy dash sparks through its tell and the dash; a light dash and other moves never', () => {
    for (const [cut, heavy] of [[0, true], [4, false]] as const) {
      const { w } = inFight(cut);
      const mu = w.mu;
      for (const st of [MuMove.DashTell, MuMove.Dash, MuMove.Idle, MuMove.SuckTell, MuMove.EdgeTell]) {
        mu.state = st;
        let seen = 0;
        for (let t = 0; t < HZ; t++) {
          mu.t = t;
          seen |= mu.surgeFrame();
        }
        const want = heavy && (st === MuMove.DashTell || st === MuMove.Dash) ? 3 : 0;
        expect(seen, `cut ${cut} state ${st}`).toBe(want);
      }
    }
  });
});
