import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { HitKind, MuFight, MuMove } from '../../src/game/muFight';

// Batch 117c (owner 2026-12-14: each Way heats Mu its own way; the Archer overheats the motor):
// a full-Archer bolt adds a little Heat; a Focus beam across the turret cooks it over time.
const AR = CONFIG.archer;
const U = CONFIG.mu;
const C = CONFIG.coldOpen;
const HZ = CONFIG.loop.stepHz;
const fy = 460;

function mu() {
  const m = new MuFight(1920, 540);
  m.on = true;
  m.state = MuMove.Idle;
  m.x = 900;
  m.dir = -1;
  m.heat = 10;
  return m;
}
const body = Float32Array.of(900 - C.muW / 2 - 10, fy - 60, 20, 20);
function turretBox(m: MuFight) {
  const tx = m.x + m.dir * C.turretOffPx;
  return Float32Array.of(tx - 10, fy - C.muH - C.turretH / 2 - 5, 20, 10);
}

describe('the Archer against Mu (batch 117c)', () => {
  it('a bolt adds muBoltHits on top of its hit; a strike does not', () => {
    const m = mu();
    let h = m.heat;
    m.hitBox(body, 1, 1, fy, 0, 0, HitKind.Bolt);
    expect(m.heat - h).toBeCloseTo((1 + AR.muBoltHits) * U.heatPerHit, 5);
    h = m.heat;
    m.hitBox(body, 2, 1, fy, 0, 0, HitKind.Strike);
    expect(m.heat - h).toBeCloseTo(U.heatPerHit, 5);
    expect(AR.muBoltHits).toBeGreaterThan(0);
  });
  it('a beam across the turret cooks it for muCookS; on the body it does not', () => {
    const m = mu();
    m.hitBox(body, 1, 3, fy, 0, 0, HitKind.Beam);
    expect(m.cooks).toBe(0);
    m.hitBox(turretBox(m), 2, 3, fy, 0, 0, HitKind.Beam);
    expect(m.cooks).toBe(1);
    expect(m.cookT).toBe(Math.round(AR.muCookS * HZ));
    const v = m as unknown as { vent: () => void };
    const h = m.heat;
    for (let i = 0; i < Math.round(AR.muCookS * HZ) + 30; i++) v.vent.call(m);
    // The vent runs on while it cooks.
    const vented = (U.ventPerS * (Math.round(AR.muCookS * HZ) + 30)) / HZ;
    expect(m.heat - h).toBeCloseTo(AR.muCookPerS * AR.muCookS - vented, 3);
    expect(m.cookT).toBe(0);
  });
  it('the switch off stops both', () => {
    const a = AR as unknown as { muOn: boolean };
    a.muOn = false;
    try {
      const m = mu();
      const h = m.heat;
      m.hitBox(body, 1, 1, fy, 0, 0, HitKind.Bolt);
      expect(m.heat - h).toBeCloseTo(U.heatPerHit, 5);
      m.hitBox(turretBox(m), 2, 3, fy, 0, 0, HitKind.Beam);
      expect(m.cooks).toBe(0);
    } finally {
      a.muOn = true;
    }
  });
});
