import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { PState } from '../../src/game/player';
import { HUB, R1 } from '../../src/game/rooms';
import { World } from '../../src/game/world';

const P = CONFIG.player;
const FLOOR = R1.floorY;

function make(room = R1, x = 40) {
  const w = new World();
  w.enter(room, x);
  const inp = new Input();
  return { w, inp };
}

// One step with the given held actions; presses are true only on the first step held.
function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}

function run(w: World, inp: Input, n: number, held: number[] = [], moveX = 0) {
  for (let i = 0; i < n; i++) step(w, inp, held, moveX);
}

describe('core loop: heal', () => {
  it('a full channel spends 32 Dust for one tuft', () => {
    const { w, inp } = make();
    w.mites.pool.releaseAll();
    w.player.wisps = 8;
    w.player.dust = 32;
    run(w, inp, 2);
    run(w, inp, w.player.healSteps, [A.Heal]);
    expect(w.player.wisps).toBe(12);
    expect(w.player.dust).toBe(0);
    expect(w.player.heals).toBe(1);
  });

  it('a hit cancels the heal at no cost', () => {
    const { w, inp } = make();
    w.mites.pool.releaseAll();
    w.player.wisps = 8;
    w.player.dust = 32;
    run(w, inp, 2);
    run(w, inp, 30, [A.Heal]);
    expect(w.player.healT).toBe(30);
    w.player.hurt(2, w.player.x + 10);
    expect(w.player.healT).toBe(0);
    expect(w.player.dust).toBe(32);
    expect(w.player.wisps).toBe(6);
  });

  it('letting go early costs nothing', () => {
    const { w, inp } = make();
    w.mites.pool.releaseAll();
    w.player.wisps = 8;
    w.player.dust = 40;
    run(w, inp, 2);
    run(w, inp, 40, [A.Heal]);
    run(w, inp, 5);
    expect(w.player.dust).toBe(40);
    expect(w.player.wisps).toBe(8);
  });
});

describe('core loop: movement', () => {
  it('a tapped jump is lower than a held one', () => {
    const peak = (holdSteps: number) => {
      const { w, inp } = make();
      w.mites.pool.releaseAll();
      run(w, inp, 2);
      let top = w.player.y;
      for (let i = 0; i < 80; i++) {
        step(w, inp, i < holdSteps ? [A.Jump] : []);
        top = Math.min(top, w.player.y);
      }
      return FLOOR - top;
    };
    const tap = peak(2);
    const full = peak(60);
    expect(full).toBeGreaterThan(80);
    expect(tap).toBeLessThan(full * 0.5);
  });

  it('walks out of the hub into R1 and back', () => {
    const { w, inp } = make(HUB, HUB.w - 60);
    run(w, inp, 80, [], 1);
    expect(w.room.id).toBe(R1.id);
    run(w, inp, 60, [], -1);
    expect(w.room.id).toBe(HUB.id);
  });
});

describe('core loop: needle', () => {
  it('two slashes kill a mite and pay Dust, motes add more', () => {
    const { w, inp } = make(R1, 400);
    run(w, inp, 2);
    const startDust = w.player.dust;
    let presses = 0;
    for (let i = 0; i < 600 && w.kills === 0; i++) {
      const m = w.mites.pool.active[0];
      const dx = m ? m.x - w.player.x : 0;
      const close = Math.abs(dx) < P.slashReach;
      if (close && i % 24 === 0) presses++;
      step(w, inp, close && i % 24 === 0 ? [A.Slash] : [], close ? (dx > 0 ? 0.01 : -0.01) : dx > 0 ? 1 : -1);
    }
    expect(w.kills).toBeGreaterThanOrEqual(1);
    expect(w.player.dust - startDust).toBeGreaterThanOrEqual(16);
    run(w, inp, 120);
    expect(w.motesTaken + w.motes.count).toBeGreaterThan(0);
  });

  // Decision 129 cut the down-slash bounce; decision 130 replaced it with the Drift.
  it('a down slash on toy bricks does not bounce', () => {
    const { w, inp } = make(R1, 1300);
    w.mites.pool.releaseAll();
    w.player.x = 1480;
    w.player.px = 1480;
    w.player.y = FLOOR - 150;
    w.player.py = w.player.y;
    w.player.onGround = false;
    let pressed = false;
    for (let i = 0; i < 60 && w.player.hazardHits === 0; i++) {
      const near = w.player.y > FLOOR - 70;
      step(w, inp, near && !pressed ? [A.Down, A.Slash] : [A.Down]);
      if (near) pressed = true;
    }
    expect(w.player.hazardHits).toBe(1);
  });

  // Cross a toy-brick bed from its left edge: jump, then hold or let go of Jump.
  const cross = (bed: number, hold: boolean) => {
    const { w, inp } = make(R1, R1.hazards[bed * 4]! - 30);
    w.mites.pool.releaseAll();
    run(w, inp, 2);
    const end = R1.hazards[bed * 4]! + R1.hazards[bed * 4 + 2]!;
    for (let i = 0; i < 400 && w.player.hazardHits === 0; i++) {
      const p = w.player;
      if (p.onGround && p.x > end) break;
      const jump = i === 0 || (!p.onGround && (hold || p.vy < 0));
      step(w, inp, jump ? [A.Jump] : [], 1);
    }
    return w.player;
  };

  it('a plain jump does not clear a toy-brick bed', () => {
    expect(cross(0, false).hazardHits).toBe(1);
    expect(cross(1, false).hazardHits).toBe(1);
  });

  it('holding Jump drifts across both beds with room to spare', () => {
    for (const bed of [0, 1]) {
      const p = cross(bed, true);
      expect(p.hazardHits, 'bed ' + bed).toBe(0);
      expect(p.drifts).toBe(1);
      const end = R1.hazards[bed * 4]! + R1.hazards[bed * 4 + 2]!;
      expect(p.x - end, 'landing margin bed ' + bed).toBeGreaterThan(40);
    }
  });

  it('drifting falls at the drift speed and stops when Jump is let go', () => {
    const { w, inp } = make(R1, 300);
    w.mites.pool.releaseAll();
    w.player.y = FLOOR - 300;
    w.player.onGround = false;
    run(w, inp, 20, [A.Jump]);
    expect(w.player.drifting).toBe(true);
    expect(w.player.vy).toBeCloseTo(P.driftFall, 5);
    run(w, inp, 10);
    expect(w.player.drifting).toBe(false);
    expect(w.player.vy).toBeGreaterThan(P.driftFall * 3);
  });

  it('falling on toy bricks costs 4 wisps and resets to safe ground', () => {
    const { w, inp } = make(R1, 1250);
    w.mites.pool.releaseAll();
    run(w, inp, 5);
    const safe = w.player.safeX;
    w.player.x = 1480;
    w.player.px = 1480;
    w.player.y = FLOOR - 100;
    w.player.onGround = false;
    run(w, inp, 40);
    expect(w.player.hazardHits).toBe(1);
    expect(w.player.wisps).toBe(P.maxWisps - P.hazardWisps);
    run(w, inp, w.player.hazardSteps + 2);
    expect(w.player.state).toBe(PState.Play);
    expect(w.player.x).toBe(safe);
    expect(safe < 1350 - P.safeMarginPx || safe > 1630 + P.safeMarginPx).toBe(true);
  });
});

describe('core loop: death and bench', () => {
  it('death respawns at the hub bench with full health and no Dust', () => {
    const { w, inp } = make(R1, 400);
    w.player.wisps = 2;
    w.player.dust = 50;
    for (let i = 0; i < 1200 && w.player.deaths === 0; i++) run(w, inp, 1, [], 1);
    expect(w.player.deaths).toBe(1);
    run(w, inp, w.player.deathSteps + 40);
    expect(w.room.id).toBe(HUB.id);
    expect(w.player.x).toBe(HUB.benchX);
    expect(w.player.wisps).toBe(P.maxWisps);
    expect(w.player.dust).toBe(0);
  });

  it('resting at the bench refills health and calls the save', () => {
    const { w, inp } = make(HUB, HUB.benchX + 10);
    let saved = -1;
    w.onRest = (id) => {
      saved = id;
    };
    w.player.wisps = 6;
    run(w, inp, 3);
    step(w, inp, [A.Up]);
    expect(w.player.state).toBe(PState.Rest);
    expect(w.player.wisps).toBe(P.maxWisps);
    expect(saved).toBe(HUB.id);
    run(w, inp, 2, [], 1);
    expect(w.player.state).toBe(PState.Play);
  });
});

// A plain bot plays R1 end to end: slash what is ahead, drift over the bricks, heal when low.
// Fairness: every mite hop had a tell of at least 0.4 s; the run must reach the deep end.
describe('core loop: bot run through R1', () => {
  it('reaches the deep end, and every hop was told', () => {
    const { w, inp } = make(R1, 40);
    let t = 0;
    let lastSlash = -99;
    for (t = 0; t < 60 * 120 && w.player.x < 3560; t++) {
      const p = w.player;
      const held: number[] = [];
      let mx = 1;
      // Nearest mite ahead within reach.
      let near = 1e9;
      const a = w.mites.pool.active;
      let below = false;
      for (let i = 0; i < w.mites.pool.count; i++) {
        const d = a[i]!.x - p.x;
        if (Math.abs(a[i]!.y - p.y) < 40 && Math.abs(d) < Math.abs(near)) near = d;
        if (a[i]!.y > p.y + 20 && Math.abs(d) < 40) below = true;
      }
      // A mite under a higher dustball: drop on it with a down slash.
      if (below && !p.onGround && t - lastSlash > 22) {
        held.push(A.Down, A.Slash);
        lastSlash = t;
      }
      if (Math.abs(near) < 70) {
        mx = near > 0 ? 0.01 : -0.01;
        if (t - lastSlash > 22) {
          held.push(A.Slash);
          lastSlash = t;
        }
      }
      if (p.wisps <= 8 && p.dust >= P.healCost && Math.abs(near) > 200) {
        held.length = 0;
        held.push(A.Heal);
        mx = 0;
      }
      // Toy-brick beds: jump at the edge, then hold Jump to drift across.
      const h = R1.hazards;
      for (let i = 0; i < h.length; i += 4) {
        if (p.onGround && p.x > h[i]! - 40 && p.x < h[i]!) held.push(A.Jump);
        if (!p.onGround && p.x > h[i]! - 60 && p.x < h[i]! + h[i + 2]! + 20) {
          held.push(A.Jump);
          mx = 1;
        }
      }
      if (p.onGround && (Math.abs(p.x - 990) < 6 || Math.abs(p.x - 1770) < 6)) held.push(A.Jump);
      if (!p.onGround && p.vy < 0) held.push(A.Jump);
      step(w, inp, held, mx);
    }
    const p = w.player;
    if (p.x < 3560) console.log('stuck', p.x, p.y, p.vx, p.vy, p.onGround, p.state, p.healT, p.wisps, p.dust, w.mites.pool.count, w.mites.pool.active.slice(0, w.mites.pool.count).map((m) => Math.round(m.x) + ':' + Math.round(m.y)).join(' '));
    expect(p.deaths, 'deaths').toBe(0);
    expect(p.hazardHits, 'hazard hits').toBe(0);
    expect(p.x, 'reached x').toBeGreaterThanOrEqual(3560);
    expect(w.kills, 'kills').toBeGreaterThan(0);
    expect(p.drifts, 'drifts').toBeGreaterThan(0);
    expect(w.mites.hops, 'hops').toBeGreaterThan(0);
    expect(w.mites.minTellSeen / CONFIG.loop.stepHz, 'shortest tell s').toBeGreaterThanOrEqual(0.4);
    expect(w.mites.pool.misses + w.motes.misses + w.flecks.misses, 'pool misses').toBe(0);
    console.log('bot R1: s', (t / 60).toFixed(1), 'kills', w.kills, 'drifts', p.drifts, 'hurts', p.hurts,
      'hazard', p.hazardHits, 'heals', p.heals, 'wisps', p.wisps, 'dust', p.dust);
  });

  it('the hand-off from the cold open keeps the view where it was, then eases to the player', () => {
    const w = new World();
    w.enterFromColdOpen(920, HUB.floorY, 0, 0);
    expect(w.cam.x).toBe(0);
    expect(w.cam.prevX).toBe(0);
    const inp = new Input();
    let last = 0;
    let maxStep = 0;
    for (let i = 0; i < 120; i++) {
      step(w, inp);
      maxStep = Math.max(maxStep, Math.abs(w.cam.x - last));
      last = w.cam.x;
    }
    expect(w.cam.x).toBeGreaterThan(100);
    // Eased, never snapped: no step bigger than one follow-lerp of the whole gap.
    expect(maxStep).toBeLessThanOrEqual(CONFIG.camera.followLerp * 460);
  });
});
