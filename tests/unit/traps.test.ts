import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { Input } from '../../src/core/input';
import { TrapKind, TrapState } from '../../src/game/traps';
import { R1, R3 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 19 (decision 142): every trap gets rid of dust; falling never hurts dust.
const TR = CONFIG.traps;
const HZ = CONFIG.loop.stepHz;
const VENT = R1.traps[0]!;
const SNAP = R1.traps[2]!;

// Enters at a safe spot, then puts him at x (safe ground stays where he entered, as when
// he walks in from a door or a nest).
function make(x: number, y = R1.floorY) {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enter(R1, 600, R1.floorY);
  w.player.x = x;
  w.player.px = x;
  w.player.y = y;
  w.player.py = y;
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  return { w, inp: new Input() };
}
const idle = (w: World, inp: Input, n: number) => { for (let i = 0; i < n; i++) w.step(inp); };

describe('dust traps (batch 19, decision 142)', () => {
  it('R1 holds a vent and a tape snap; R3 a tape snap', () => {
    expect(R1.traps[1]).toBe(TrapKind.Vent);
    expect(R1.traps[3]).toBe(TrapKind.Snap);
    expect(R3.traps[1]).toBe(TrapKind.Snap);
  });

  it('the vent cycles rest, a warning of at least 0.4 s, suction; standing on it at rest is safe', () => {
    const { w, inp } = make(VENT);
    const seen: number[] = [];
    let last = -1;
    for (let i = 0; i < HZ * 3 && w.traps.state[0] !== TrapState.Active; i++) {
      w.step(inp);
      if (w.traps.state[0] !== last) seen.push(w.traps.state[0]!);
      last = w.traps.state[0]!;
    }
    expect(seen).toEqual([TrapState.Rest, TrapState.Tell, TrapState.Active].slice(seen[0] === TrapState.Rest ? 0 : 1));
    expect(w.traps.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
    // Stood on through rest and warning: never caught until the suction.
    idle(w, inp, 30);
    expect(w.player.hazardHits).toBe(1);
    expect(w.traps.catches).toBe(1);
  });

  it('suction pulls a dustball beside the grille in; out of reach it is safe', () => {
    // Batch 137: inside the pull (ventPullReachPx is 20 now, was 50).
    const near = make(VENT + TR.ventHalfW + TR.ventPullReachPx / 2);
    const far = make(VENT + TR.ventHalfW + TR.ventPullReachPx + 60);
    for (const m of [near, far]) {
      for (let i = 0; i < HZ * 4 && m.w.traps.state[0] !== TrapState.Active; i++) m.w.step(m.inp);
      idle(m.w, m.inp, Math.round(TR.ventSuckS * HZ));
    }
    expect(near.w.player.hazardHits).toBe(1);
    expect(far.w.player.hazardHits).toBe(0);
    // The reset never lands on a trap.
    expect(Math.abs(near.w.player.safeX - VENT)).toBeGreaterThanOrEqual(TR.safeMarginPx);
  });

  it('the tape snap springs when he comes near: caught on it, safe a step back, safe while it re-arms', () => {
    const on = make(SNAP);
    idle(on.w, on.inp, Math.round((TR.snapTellS + 0.1) * HZ));
    expect(on.w.player.hazardHits).toBe(1);
    const back = make(SNAP - TR.snapHalfW - 40);
    idle(back.w, back.inp, Math.round((TR.snapTellS + TR.snapActiveS + 0.1) * HZ));
    expect(back.w.traps.state[1]).toBe(TrapState.Rearm);
    expect(back.w.player.hazardHits).toBe(0);
    back.w.player.x = SNAP;
    back.w.player.px = SNAP;
    idle(back.w, back.inp, 10);
    expect(back.w.player.hazardHits).toBe(0);
    expect(back.w.traps.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
  });

  it('falling never hurts dust: a drop from the top of the room costs nothing', () => {
    const { w, inp } = make(300, 30);
    w.player.onGround = false;
    const wisps = w.player.wisps;
    idle(w, inp, HZ * 2);
    expect(w.player.onGround).toBe(true);
    expect(w.player.wisps).toBe(wisps);
    expect(w.player.hazardHits).toBe(0);
  });
});
