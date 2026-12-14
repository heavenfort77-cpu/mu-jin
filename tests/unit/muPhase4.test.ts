import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { MuMove } from '../../src/game/muFight';
import { R7 } from '../../src/game/rooms';
import { Build, EXPERT, inMuFight, muFight3, step } from './bots';

// Batch 45: Mu phase 4, Purge Overdrive / Spot Clean (GDD 9; Draft Dash owned).
const U = CONFIG.mu;
const HZ = CONFIG.loop.stepHz;

// Straight into a Spot Clean: last phase, Mu idle, the move counter one short of a Spot.
function spotNow(dash = true) {
  const f = inMuFight(true, -1, dash);
  const mu = f.w.mu;
  mu.toPhase(mu.phases);
  mu.moves = U.spotEvery + 1;
  (mu as unknown as { sinceDock: number }).sinceDock = 0;
  mu.state = MuMove.Idle;
  mu.t = 0;
  return f;
}

describe('Mu phase 4: Spot Clean (batch 45)', () => {
  it('Draft Dash adds the last phase; without it the fight is as before', () => {
    const a = inMuFight(true, -1, true).w.mu;
    expect([a.phases, a.suckPhase, a.spotPhase]).toEqual([4, 3, 4]);
    const b = inMuFight(true).w.mu;
    expect([b.phases, b.suckPhase, b.spotPhase]).toEqual([3, 3, 99]);
  });

  it('the tell and each ring\'s flare are on its body for at least 0.4 s; three rings, then Idle', () => {
    const { w, inp } = spotNow();
    w.player.iframes = 1e9;
    let seenTell = 0;
    for (let i = 0; i < HZ * 8 && !(w.mu.state === MuMove.Idle && w.mu.rings === 3); i++) {
      if (w.mu.state === MuMove.SpotTell) seenTell++;
      step(w, inp, [], 0);
    }
    expect(w.mu.spots).toBe(1);
    expect(w.mu.rings).toBe(U.spotWaves);
    expect(seenTell).toBeGreaterThanOrEqual(Math.round(0.4 * HZ));
    expect(w.mu.minTellSeen).toBeGreaterThanOrEqual(Math.round(0.4 * HZ));
    expect(U.spotFlareS).toBeLessThan(U.spotGapS);
  });

  it('a ring hits him standing and jumping; a Draft Dash into it carries him through', () => {
    const r: number[] = [];
    for (const how of ['stand', 'jump', 'dash']) {
      const { w, inp } = spotNow();
      const p = w.player;
      // Batch 115: 235 px off Mu's side, as before (the giant's side is muW / 2 out).
      p.x = w.mu.x - CONFIG.coldOpen.muW / 2 - 235;
      p.wisps = 40;
      const w0 = p.wisps;
      let ring = 0;
      for (let i = 0; i < HZ * 4 && w.mu.rings < 2; i++) {
        const fx = w.mu.ringX[0]!;
        const d = fx === fx ? fx - p.x : 1e9;
        const keys: number[] = [];
        let mx = 0;
        if (how !== 'stand' && ring === 0 && d < 80 && p.onGround) {
          keys.push(A.Jump);
          ring = 1;
        } else if (how === 'jump' && ring === 1 && p.vy < 0) keys.push(A.Jump);
        else if (how === 'dash' && ring === 1) ring = 2;
        else if (how === 'dash' && ring === 2 && d < 46) {
          keys.push(A.Jump);
          mx = 1;
          ring = 3;
        }
        if (ring === 3) mx = 1;
        step(w, inp, keys, mx);
      }
      r.push(w0 - p.wisps);
    }
    expect(r[0]).toBe(U.spotWisps);
    expect(r[1]).toBe(U.spotWisps);
    expect(r[2]).toBe(0);
  });

  it('the spinning top hurts only when his feet are on it, not when he jumps over or beside it (batch 46)', () => {
    const { w } = spotNow();
    const mu = w.mu;
    const p = w.player;
    const top = R7.floorY - CONFIG.coldOpen.muH;
    mu.state = MuMove.Spot;
    p.x = mu.x;
    p.y = top - 40;
    expect(mu.contact(p, R7.floorY)).toBe(0);
    p.x = mu.x + CONFIG.coldOpen.muW / 2 + 4;
    p.y = top - 10;
    expect(mu.contact(p, R7.floorY)).toBe(0);
    p.x = mu.x;
    p.y = top;
    expect(mu.contact(p, R7.floorY)).toBe(U.spotWisps);
    mu.state = MuMove.Idle;
    expect(mu.contact(p, R7.floorY)).toBe(0);
  });

  it('from phase 4 a dock pause sends a Roach Sentinel beside the dock, at most two alive; none before; gone when Mu overheats (batch 51)', () => {
    const dock = (f: ReturnType<typeof inMuFight>) => {
      const mu = f.w.mu;
      mu.state = MuMove.Dock;
      mu.t = 0;
      f.w.player.iframes = 1e9;
      step(f.w, f.inp, [], 0);
    };
    const sw = U as unknown as { roachOn: boolean };
    const was = sw.roachOn;
    sw.roachOn = true;
    try {
      const early = inMuFight(true, -1, true);
      early.w.mu.toPhase(3);
      dock(early);
      expect(early.w.roaches.pool.count).toBe(0);
      const f = spotNow();
      for (let k = 0; k < 3; k++) dock(f);
      expect(f.w.roaches.pool.count).toBe(U.roachMax);
      expect(f.w.mu.sentinels).toBe(U.roachMax);
      expect(f.lines).toContain('mu.sentinel');
      (f.w.mu as unknown as { addHeat(h: number): void }).addHeat(1e6);
      step(f.w, f.inp, [], 0);
      expect(f.w.mu.overheated).toBe(true);
      expect(f.w.roaches.pool.count).toBe(0);
    } finally {
      sw.roachOn = was;
    }
  });

  it('switched off (until the owner decides), no sentinel comes (batch 51)', () => {
    expect(U.roachOn).toBe(false);
    const f = spotNow();
    f.w.mu.state = MuMove.Dock;
    f.w.mu.t = 0;
    step(f.w, f.inp, [], 0);
    expect(f.w.roaches.pool.count).toBe(0);
  });

  // Batch 46: win rates over several starts are in t2sweep.test.ts (one run per skill, as
  // here first, flipped with small changes). This keeps the ring check: the expert from the
  // standard start dashes through every ring.
  it('the expert bot (jump, then dash into each ring) beats the four-phase fight from the standard start without a ring hit', () => {
    // Batch 53: the bot change (Mu's dash seen `react` steps late) flipped the Needle-only run
    // (a chaotic fight); the Knight build (9 rings, all dashed through) carries the check.
    const { w, inp } = inMuFight(true, Build.Knight, true);
    const t = muFight3(w, inp, 900, { react: EXPERT.react, heal: true });
    const line = `expert ${(t / HZ).toFixed(1)}s spots ${w.mu.spots} rings ${w.mu.rings} ringHits ${w.mu.ringHits} deaths ${w.player.deaths} won ${w.mu.overheated}`;
    console.log('MU4 ' + line);
    expect(w.mu.overheated, line).toBe(true);
    expect(w.mu.rings, line).toBeGreaterThan(0);
    expect(w.mu.ringHits, line).toBe(0);
  });
});
