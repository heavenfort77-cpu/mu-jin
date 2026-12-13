import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A } from '../../src/core/input';
import { MuMove } from '../../src/game/muFight';
import { AVERAGE, EXPERT, inMuFight, muFight3, NOVICE, step } from './bots';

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
      p.x = w.mu.x - 330;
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

  it('the bot (jump, then dash into each ring) beats the four-phase fight at three skills; no ring hits for the expert', () => {
    const out: string[] = [];
    for (const [name, sk] of [['expert', EXPERT], ['average', AVERAGE], ['novice', NOVICE]] as const) {
      const { w, inp } = inMuFight(true, -1, true);
      const t = muFight3(w, inp, 900, { react: sk.react, heal: true });
      out.push(`${name} ${(t / HZ).toFixed(1)}s spots ${w.mu.spots} rings ${w.mu.rings} ringHits ${w.mu.ringHits} deaths ${w.player.deaths} won ${w.mu.overheated}`);
      expect(w.mu.overheated, out.at(-1)).toBe(true);
      expect(w.mu.spots).toBeGreaterThan(0);
      if (name === 'expert') expect(w.mu.ringHits, out.at(-1)).toBe(0);
    }
    console.log('MU4 ' + out.join(' | '));
  });
});
