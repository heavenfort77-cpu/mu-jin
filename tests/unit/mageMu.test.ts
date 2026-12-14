import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { HitKind, MuFight, MuMove } from '../../src/game/muFight';

// Batch 117d (owner 2026-12-14: each Way heats Mu its own way; the Mage short-circuits it): a
// chain arc chokes the vent and, once per muStallCoolS, stalls Mu in a short rest.
const MG = CONFIG.mage;
const HZ = CONFIG.loop.stepHz;
const fy = 460;
const box = Float32Array.of(898, fy - 20, 4, 4);

function mu(state: number) {
  const m = new MuFight(1920, 540);
  m.on = true;
  m.x = 900;
  m.dir = -1;
  m.heat = 10;
  m.state = state;
  m.t = 5;
  return m;
}
const vent = (m: MuFight) => (m as unknown as { vent: () => void }).vent.call(m);

describe('the Mage against Mu (batch 117d)', () => {
  it('an arc mid-dash stalls it in a rest of muStallS and chokes the vent', () => {
    const m = mu(MuMove.Dash);
    m.hitBox(box, 1, MG.arcHits, fy, 0, 0, HitKind.Arc);
    expect(m.stalls).toBe(1);
    expect(m.stalled).toBe(true);
    expect(m.state).toBe(MuMove.Bump);
    expect(m.ventStopT).toBe(Math.round(MG.muVentStopS * HZ));
    // The rest lasts muStallS: it is still resting one step before, idle right after.
    const steps = Math.round(MG.muStallS * HZ);
    const room = { floorY: fy } as never;
    const sm = (m as unknown as { stepMove: (r: unknown, p: unknown) => void }).stepMove;
    for (let i = 0; i < steps - 1; i++) {
      m.t++;
      sm.call(m, room, null);
    }
    expect(m.state).toBe(MuMove.Bump);
    m.t++;
    sm.call(m, room, null);
    expect(m.state).toBe(MuMove.Idle);
  });
  it('a second arc within muStallCoolS chokes the vent but does not stall; none while docked', () => {
    const m = mu(MuMove.Dash);
    m.hitBox(box, 1, MG.arcHits, fy, 0, 0, HitKind.Arc);
    m.state = MuMove.Dash;
    for (let i = 0; i < 10; i++) vent(m);
    m.hitBox(box, 2, MG.arcHits, fy, 0, 0, HitKind.Arc);
    expect(m.stalls).toBe(1);
    expect(m.state).toBe(MuMove.Dash);
    expect(m.ventStopT).toBe(Math.round(MG.muVentStopS * HZ));
    const d = mu(MuMove.Dock);
    d.hitBox(box, 1, MG.arcHits, fy, 0, 0, HitKind.Arc);
    expect(d.stalls).toBe(0);
    expect(d.state).toBe(MuMove.Dock);
  });
  it('a strike neither stalls nor chokes; the switch off stops the arc too', () => {
    const m = mu(MuMove.Dash);
    m.hitBox(box, 1, 1, fy, 0, 0, HitKind.Strike);
    expect(m.stalls).toBe(0);
    expect(m.ventStopT).toBe(0);
    const g = MG as unknown as { muOn: boolean };
    g.muOn = false;
    try {
      const n = mu(MuMove.Dash);
      n.hitBox(box, 1, MG.arcHits, fy, 0, 0, HitKind.Arc);
      expect(n.stalls).toBe(0);
      expect(n.ventStopT).toBe(0);
      expect(n.state).toBe(MuMove.Dash);
    } finally {
      g.muOn = true;
    }
  });
});
