import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { PState } from '../../src/game/player';
import { HUB, R1 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { trapMove } from './trapGuard';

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

describe('core loop: death and nest', () => {
  it('death respawns at the hub nest with full health and no Dust', () => {
    const { w, inp } = make(R1, 400);
    w.player.wisps = 2;
    w.player.dust = 50;
    for (let i = 0; i < 1200 && w.player.deaths === 0; i++) run(w, inp, 1, [], 1);
    expect(w.player.deaths).toBe(1);
    run(w, inp, w.player.deathSteps + 40);
    expect(w.room.id).toBe(HUB.id);
    expect(w.player.x).toBe(HUB.nestX);
    expect(w.player.wisps).toBe(P.maxWisps);
    expect(w.player.dust).toBe(0);
  });

  it('resting at the nest refills health and calls the save', () => {
    const { w, inp } = make(HUB, HUB.nestX + 10);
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
  it('reaches the nest outside the Elite gate, and every hop was told', () => {
    const { w, inp } = make(R1, 40);
    let t = 0;
    let lastSlash = -99;
    for (t = 0; t < 60 * 120 && w.player.x < R1.nestX; t++) {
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
      // Dust traps (batch 19): wait out a vent, spring a tape snap from outside its reach.
      if (p.onGround && mx > 0.5) mx = trapMove(w, mx);
      step(w, inp, held, mx);
    }
    const p = w.player;
    if (p.x < R1.nestX) console.log('stuck', p.x, p.y, p.vx, p.vy, p.onGround, p.state, p.healT, p.wisps, p.dust, w.mites.pool.count, w.mites.pool.active.slice(0, w.mites.pool.count).map((m) => Math.round(m.x) + ':' + Math.round(m.y)).join(' '));
    expect(p.deaths, 'deaths').toBe(0);
    expect(p.hazardHits, 'hazard hits').toBe(0);
    // Batch 9: the run ends at the nest outside the Elite's gate (the arena has its own tests).
    expect(p.x, 'reached x').toBeGreaterThanOrEqual(R1.nestX);
    expect(w.arena.fights, 'fight not started').toBe(0);
    expect(w.kills, 'kills').toBeGreaterThan(0);
    expect(p.drifts, 'drifts').toBeGreaterThan(0);
    expect(w.mites.hops, 'hops').toBeGreaterThan(0);
    expect(w.mites.minTellSeen / CONFIG.loop.stepHz, 'shortest tell s').toBeGreaterThanOrEqual(0.4);
    expect(w.mites.pool.misses + w.motes.misses + w.flecks.misses + w.hairballs.pool.misses + w.hairballs.strands.misses, 'pool misses').toBe(0);
    expect(w.hairballs.minTellSeen / CONFIG.loop.stepHz, 'shortest hairball tell s').toBeGreaterThanOrEqual(0.4);
    console.log('hairball: rolls', w.hairballs.rolls, 'spits', w.hairballs.spits, 'snares', p.snares, 'unravelled', w.hairballKills);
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

describe('the Remnant (batch 8, GDD 4)', () => {
  const RM = CONFIG.remnant;
  function dieInR1(dust: number) {
    const { w, inp } = make(R1, 400);
    w.player.wisps = 2;
    w.player.dust = dust;
    for (let i = 0; i < 1200 && w.player.deaths === 0; i++) run(w, inp, 1, [], 1);
    run(w, inp, w.player.deathSteps + 40);
    return { w, inp };
  }
  function goTo(w: World, inp: Input, x: number) {
    for (let i = 0; i < 2000 && Math.abs(w.player.x - x) > 4; i++) run(w, inp, 1, [], w.player.x < x ? 1 : -1);
  }

  it('death leaves it on safe ground in that room with the carried Dust; the gauge cracks to 64', () => {
    let saves = 0;
    const { w } = dieInR1(50);
    expect(w.remnantRoom).toBe(R1.id);
    expect(w.remnantDust).toBe(50);
    expect(w.player.dust).toBe(0);
    expect(w.player.dustCap).toBe(RM.crackCap);
    const h = R1.hazards;
    for (let i = 0; i < h.length; i += 4) expect(w.remnantX < h[i]! || w.remnantX > h[i]! + h[i + 2]!).toBe(true);
    w.onRemnant = () => saves++;
    for (let i = 0; i < 40; i++) w.player.addMote();
    expect(w.player.dust).toBe(RM.crackCap);
    expect(saves).toBe(0);
  });

  it('one needle hit breaks it: the Dust comes back and the gauge is mended', () => {
    const { w, inp } = dieInR1(50);
    let saves = 0;
    w.onRemnant = () => saves++;
    w.enter(R1, w.remnantX - 30);
    w.player.facing = 1;
    run(w, inp, 2);
    run(w, inp, 1, [A.Slash]);
    run(w, inp, 6);
    expect(w.remnantRoom).toBe(-1);
    expect(w.remnantBreaks).toBe(1);
    expect(w.player.dustCap).toBe(P.dustMax);
    expect(w.player.dust).toBeGreaterThanOrEqual(50);
    expect(saves).toBe(1);
  });

  it('dying again first loses the old Dust: the new Remnant holds only what was carried', () => {
    const { w } = dieInR1(50);
    w.enter(R1, 400);
    const inp = new Input();
    w.player.wisps = 2;
    w.player.dust = 12;
    for (let i = 0; i < 1200 && w.player.deaths === 1; i++) run(w, inp, 1, [], 1);
    expect(w.player.deaths).toBe(2);
    expect(w.remnantDust).toBe(12);
    expect(w.player.dustCap).toBe(RM.crackCap);
  });

  it('resting at a nest lets Mu sweep it (Dust lost, gauge mended); respawning does not', () => {
    const { w, inp } = dieInR1(50);
    expect(w.room.id).toBe(HUB.id);
    expect(w.remnantRoom).toBe(R1.id);
    let swept = 0;
    w.onSweep = () => swept++;
    goTo(w, inp, HUB.nestX);
    run(w, inp, 1, [A.Up]);
    expect(swept).toBe(1);
    expect(w.remnantRoom).toBe(-1);
    expect(w.remnantSweeps).toBe(1);
    expect(w.player.dustCap).toBe(P.dustMax);
    expect(w.player.dust).toBe(0);
  });

  it('Continue restores a saved Remnant with the cracked gauge', () => {
    const w = new World();
    w.enterAtNest();
    w.setRemnant(R1.id, 900, R1.floorY, 40);
    expect(w.player.dustCap).toBe(RM.crackCap);
    w.enter(R1, 860);
    const inp = new Input();
    w.player.facing = 1;
    run(w, inp, 1, [A.Slash]);
    run(w, inp, 6);
    expect(w.remnantRoom).toBe(-1);
    expect(w.player.dust).toBe(40);
  });

  it('die-and-recover: a bot walks back from the nest and breaks it', () => {
    const { w, inp } = dieInR1(40);
    const rx = w.remnantX;
    for (let i = 0; i < 4000 && w.room.id !== R1.id; i++) run(w, inp, 1, [], 1);
    expect(w.room.id).toBe(R1.id);
    w.mites.pool.releaseAll();
    goTo(w, inp, rx - 30);
    w.player.facing = 1;
    run(w, inp, 1, [A.Slash]);
    run(w, inp, 6);
    expect(w.remnantBreaks).toBe(1);
    expect(w.player.dust).toBeGreaterThanOrEqual(40);
  });
});

describe('the Tangled Hairball (batch 8b, GDD 8)', () => {
  const B = CONFIG.hairball;
  function withBall(px: number, bx = 2300) {
    const { w, inp } = make(R1, px);
    w.mites.pool.releaseAll();
    const o = w.hairballs.pool.active[0]!;
    o.x = bx;
    o.px = bx;
    return { w, inp, o };
  }

  it('needle hits never move it; 6 unravel it for 6 motes and Dust', () => {
    const { w, inp, o } = withBall(2200, 2300);
    const x0 = o.x;
    let hits = 0;
    // Hit stop (batch 11) freezes the world a few steps per hit, so allow more steps.
    for (let i = 0; i < 1200 && w.hairballKills === 0; i++) {
      const held: number[] = [];
      if (i % 24 === 0) held.push(A.Slash);
      const hp = o.hp;
      step(w, inp, held, w.player.x < o.x - 60 ? 1 : 0);
      // Count landed swings by health drops (a flash holds still during hit stop).
      if (o.alive && o.hp < hp) {
        hits++;
        if (o.state !== 2) expect(Math.abs(o.x - x0) < 1 || o.state !== 0).toBe(true);
      }
    }
    expect(w.hairballKills).toBe(1);
    // Taps chain combos (batch 10): every third swing is a finisher worth 2 hits.
    expect(hits).toBeGreaterThanOrEqual(Math.ceil((B.hp - 1) / 2));
    expect(hits).toBeLessThanOrEqual(B.hp - 1);
    expect(w.motes.count).toBe(B.motes);
  });

  it('a roll has a tell of at least 0.4 s, stops at a brick bed or wall, then it is dizzy', () => {
    const { w, inp, o } = withBall(2450, 2150);
    const seen: number[] = [];
    for (let i = 0; i < 400; i++) {
      step(w, inp, [], 0);
      if (seen[seen.length - 1] !== o.state) seen.push(o.state);
      if (o.state === 3) break;
    }
    expect(seen).toContain(1);
    expect(seen).toContain(2);
    expect(o.state).toBe(3);
    expect(w.hairballs.minTellSeen / CONFIG.loop.stepHz).toBeGreaterThanOrEqual(0.4);
    expect(o.x + B.r).toBeLessThanOrEqual(2600 + 0.01);
  });

  it('jumping over a roll takes no hit', () => {
    const { w, inp, o } = withBall(2400, 2230);
    let jumped = false;
    for (let i = 0; i < 300 && o.state !== 3; i++) {
      const held: number[] = [];
      if (o.state === 2 && Math.abs(o.x - w.player.x) < 110 && w.player.onGround && !jumped) {
        held.push(A.Jump);
        jumped = true;
      } else if (!w.player.onGround && w.player.vy < 0) held.push(A.Jump);
      step(w, inp, held, 0);
    }
    expect(jumped).toBe(true);
    expect(w.player.hurts).toBe(0);
  });

  it('a strand slows, never stops; any slash cuts the snare', () => {
    const { w, inp, o } = withBall(2550, 2250);
    for (let i = 0; i < 400 && w.player.snares === 0; i++) step(w, inp, [], 0);
    expect(w.hairballs.spits).toBeGreaterThanOrEqual(1);
    expect(w.player.snares).toBe(1);
    o.x = 1950;
    o.px = 1950;
    step(w, inp, [], 1);
    expect(w.player.vx).toBeCloseTo(P.runSpeed * B.snareSlow, 5);
    expect(w.player.vx).toBeGreaterThan(0);
    step(w, inp, [A.Slash], 1);
    expect(w.player.snareT).toBe(0);
    step(w, inp, [], 1);
    expect(w.player.vx).toBeCloseTo(P.runSpeed, 5);
  });
});

describe('the Hairball Elite arena (batch 9, decisions 91-93)', () => {
  const E = CONFIG.elite;
  const AR = CONFIG.eliteArena;
  const GATE = R1.arenaX;
  function inArena() {
    const w = new World();
    w.enter(R1, R1.nestX);
    const inp = new Input();
    w.mites.pool.releaseAll();
    run(w, inp, 2);
    for (let i = 0; i < 200 && !w.arena.fightOn; i++) step(w, inp, [], 1);
    return { w, inp };
  }
  function elite(w: World) {
    return w.arena.elite!;
  }

  // Needle bot: keeps its distance, jumps and drifts over rolls, backs off from a Burst,
  // slashes a dizzy Elite, heals when low and safe. Returns steps taken.
  function fight(w: World, inp: Input, maxS = 240, bold = false) {
    let t = 0;
    let lastSlash = -99;
    for (t = 0; t < 60 * maxS && w.arena.fightOn && w.player.deaths === 0; t++) {
      const p = w.player;
      const e = elite(w);
      const dx = e.x - p.x;
      const ad = Math.abs(dx);
      const held: number[] = [];
      let mx = 0;
      const toward = dx > 0 ? 1 : -1;
      // The bold bot also presses in between moves (rest and walk), not only when dizzy.
      const opening = e.state === 3 || (e.state === 5 && ad < 140) || (bold && (e.state === 5 || e.state === 0));
      if (opening) {
        mx = ad > e.r + 30 ? toward : 0;
        if (ad < e.r + 60 && t - lastSlash > 20) {
          held.push(A.Slash);
          lastSlash = t;
        }
      } else if (e.state === 2 && Math.sign(-dx) === e.dir) {
        if (p.onGround && ad < 150) held.push(A.Jump);
      } else if (e.state === 2) {
        // Rolling away: chase it to reach the dizzy window.
        mx = toward;
      } else if (e.state === 6 || ad < 170) {
        mx = -toward;
        if (p.x < GATE + 80 || p.x > R1.w - 60) mx = toward;
      } else if (e.state === 4) {
        mx = p.x > (GATE + R1.w) / 2 ? -1 : 1;
      }
      if (!p.onGround && (p.vy < 0 || e.state === 2)) held.push(A.Jump);
      if (p.wisps <= 8 && p.dust >= P.healCost && (e.state === 3 || ad > 300) && p.onGround) {
        held.length = 0;
        held.push(A.Heal);
        mx = 0;
      }
      step(w, inp, held, mx);
    }
    return t;
  }

  it('walking in shuts the gate behind him and wakes the Elite; the gate holds', () => {
    const { w, inp } = inArena();
    expect(w.arena.fightOn).toBe(true);
    expect(elite(w).awake).toBe(true);
    for (let i = 0; i < 240; i++) step(w, inp, [], -1);
    expect(w.player.x).toBeGreaterThanOrEqual(GATE + AR.gateW);
  });

  it('a Needle bot beats it with every tell at least 0.4 s; the Lens drops and is picked up', () => {
    const { w, inp } = inArena();
    const gains: string[] = [];
    w.arena.onGain = (k) => gains.push(k);
    const t = fight(w, inp);
    const p = w.player;
    console.log('elite fight: s', (t / 60).toFixed(1), 'rolls', w.hairballs.rolls, 'spits', w.hairballs.spits, 'bursts', w.hairballs.bursts,
      'hurts', p.hurts, 'heals', p.heals, 'snares', p.snares, 'wisps', p.wisps, 'deaths', p.deaths);
    expect(p.deaths, 'deaths').toBe(0);
    expect(w.arena.eliteDone).toBe(true);
    expect(w.arena.fightOn).toBe(false);
    expect(w.hairballs.minTellSeen / CONFIG.loop.stepHz, 'shortest tell s').toBeGreaterThanOrEqual(0.4);
    expect(w.hairballs.rolls).toBeGreaterThan(0);
    expect(w.hairballs.spits).toBeGreaterThan(0);
    expect(w.hairballs.bursts).toBeGreaterThan(0);
    expect(w.motes.count, 'bosses shed no motes').toBe(0);
    expect(w.hairballs.pool.misses + w.hairballs.strands.misses + w.hairballs.darts.misses, 'pool misses').toBe(0);
    expect(w.room.solids[R1.gateSolid * 4]).toBeLessThan(0);
    const lx = w.arena.lensX;
    expect(lx).toBeGreaterThan(GATE);
    for (let i = 0; i < 600 && !w.arena.lensOwned; i++) step(w, inp, [], w.player.x < lx ? 1 : -1);
    expect(w.arena.lensOwned).toBe(true);
    expect(w.arena.cardKey).toBe('card.lens');
    expect(gains).toEqual(['eliteDone', 'lens']);
  });

  it('a bold Needle bot (hits between moves) also wins, faster', () => {
    const { w, inp } = inArena();
    const t = fight(w, inp, 240, true);
    const p = w.player;
    console.log('elite fight bold: s', (t / 60).toFixed(1), 'hurts', p.hurts, 'heals', p.heals, 'wisps', p.wisps, 'deaths', p.deaths);
    expect(p.deaths, 'deaths').toBe(0);
    expect(w.arena.eliteDone).toBe(true);
  });

    it('it shrinks and speeds up as it unravels, capped at 1.3x, and never moves when hit', () => {
    const { w } = inArena();
    const e = elite(w);
    const x0 = e.x;
    for (let i = 0; i < E.hp - 1; i++) w.hairballs.hit(e);
    expect(e.x).toBe(x0);
    expect(e.r).toBeCloseTo(E.r * (E.unravelMinK + (1 - E.unravelMinK) / E.hp), 5);
    expect(e.speedK).toBeLessThanOrEqual(E.speedMaxK);
    expect(e.speedK).toBeGreaterThan(1);
  });

  it('a Burst sheds a ring of 8 darts; one costs a chip hit', () => {
    const { w, inp } = inArena();
    const e = elite(w);
    e.x = w.player.x + 150;
    e.px = e.x;
    let hurt = false;
    for (let i = 0; i < 600 && w.hairballs.bursts === 0; i++) step(w, inp, [], 0);
    expect(w.hairballs.bursts).toBe(1);
    expect(w.hairballs.darts.count).toBeLessThanOrEqual(E.burstDarts);
    const w0 = w.player.wisps;
    for (let i = 0; i < 120 && !hurt; i++) {
      step(w, inp, [], 0);
      hurt = w.player.wisps < w0;
    }
    expect(hurt).toBe(true);
    expect(w0 - w.player.wisps).toBeGreaterThanOrEqual(E.dartWisps);
  });

  it('cutting cable B mid-fight is the bypass: the gate opens, the Elite stays, no Lens', () => {
    const { w, inp } = inArena();
    const gains: string[] = [];
    w.arena.onGain = (k) => gains.push(k);
    w.player.place(R1.cableX - 30, R1.floorY);
    w.player.facing = 1;
    w.player.iframes = 9999;
    for (let i = 0; i < 40 && !w.arena.cableCut; i++) {
      step(w, inp, i % 2 === 0 ? [A.Up, A.Slash] : [], 0);
      step(w, inp, [A.Jump], 0);
    }
    expect(w.arena.cableCut).toBe(true);
    expect(w.arena.fightOn).toBe(false);
    expect(w.arena.bypasses).toBe(1);
    expect(w.arena.elite).not.toBeNull();
    expect(w.arena.lensOwned).toBe(false);
    expect(gains).toEqual(['cableB']);
  });

  it('a death in the arena leaves the Remnant outside the gate; respawn at the nest rested at', () => {
    const w = new World();
    w.enter(R1, R1.nestX);
    const inp = new Input();
    w.mites.pool.releaseAll();
    run(w, inp, 2);
    run(w, inp, 1, [A.Up]);
    expect(w.nestRoom.id).toBe(R1.id);
    w.player.stand();
    for (let i = 0; i < 200 && !w.arena.fightOn; i++) step(w, inp, [], 1);
    w.player.wisps = 1;
    for (let i = 0; i < 3000 && w.player.deaths === 0; i++) step(w, inp, [], 1);
    expect(w.player.deaths).toBe(1);
    expect(w.remnantX).toBe(GATE - AR.remnantOutPx);
    run(w, inp, w.player.deathSteps + 40);
    expect(w.room.id).toBe(R1.id);
    expect(w.player.x).toBe(R1.nestX);
    expect(w.arena.fightOn).toBe(false);
    expect(w.room.solids[R1.gateSolid * 4]).toBeLessThan(0);
    expect(elite(w).hp).toBe(E.hp);
  });

  it('Continue after the win: no Elite, the Lens waits if not picked up, the hub plug hangs loose', () => {
    const w = new World();
    w.arena.setProgress(true, true, false);
    w.enterAtNest(R1.id);
    expect(w.room.id).toBe(R1.id);
    expect(w.arena.elite).toBeNull();
    expect(w.arena.lensX).toBe(R1.eliteX);
    expect(w.hairballs.pool.count).toBe(R1.hairballs.length);
  });
});

describe('the Lens (batch 9b, GDD 6)', () => {
  const L = CONFIG.lens;
  function withLens(room = R1, x = 400) {
    const w = new World();
    w.arena.setProgress(true, true, false);
    w.enter(R1, R1.eliteX - 60);
    const inp = new Input();
    const weapons: number[] = [];
    w.onWeapon = (k) => weapons.push(k);
    for (let i = 0; i < 120 && !w.arena.lensOwned; i++) step(w, inp, [], 1);
    w.enter(room, x);
    w.mites.pool.releaseAll();
    return { w, inp, weapons };
  }

  it('picking it up equips it with full pips and shows the Lens card', () => {
    const { w, weapons } = withLens();
    expect(w.arena.lensOwned).toBe(true);
    expect(w.player.weapon).toBe(1);
    expect(w.player.pips).toBe(L.startPips);
    expect(weapons).toEqual([1]);
    expect(w.arena.cardKey).toBe('card.lens');
  });

  it('a Lens slash fires a bolt that hits a mite out of needle reach, for 4 Dust', () => {
    const { w, inp } = withLens(R1, 300);
    const m = w.mites.pool.acquire()!;
    m.x = 450;
    m.y = R1.floorY;
    m.hp = CONFIG.mite.hp;
    m.state = 3;
    m.onGround = true;
    w.player.facing = 1;
    w.player.dust = 0;
    step(w, inp, [A.Slash], 0);
    for (let i = 0; i < 30 && w.boltHits === 0; i++) step(w, inp, [], 0);
    expect(w.boltHits).toBe(1);
    expect(w.player.dust).toBe(L.dustPerHit);
  });

  it('the backflip shot spends a pip, hops back and fires a big bolt; no pips, no shot', () => {
    const { w, inp } = withLens(R1, 300);
    w.player.facing = 1;
    const x0 = w.player.x;
    step(w, inp, [A.Ability], 0);
    expect(w.player.pips).toBe(L.startPips - 1);
    expect(w.bolts.count).toBe(1);
    expect(w.bolts.active[0]!.big).toBe(1);
    run(w, inp, 10);
    expect(w.player.x).toBeLessThan(x0 - 20);
    run(w, inp, 60);
    w.player.pips = 0;
    const shots = w.player.shots;
    step(w, inp, [A.Ability], 0);
    expect(w.player.shots).toBe(shots);
  });

  it('a sunbeam charges pips to 3 and drains Dust; without the Lens it only drains', () => {
    const { w, inp } = withLens(R1, 800);
    w.player.pips = 0;
    w.player.dust = 40;
    run(w, inp, 60 * 4);
    expect(w.player.pips).toBe(L.pipsMax);
    expect(w.player.dust).toBeLessThanOrEqual(40 - 3);
    const w2 = new World();
    w2.enter(R1, 800);
    w2.mites.pool.releaseAll();
    w2.player.dust = 40;
    run(w2, new Input(), 60 * 2);
    expect(w2.player.pips).toBe(0);
    expect(w2.player.dust).toBeLessThan(40);
  });

  it('at a nest, Ability swaps Needle and Lens and the choice is reported for the save', () => {
    const { w, inp, weapons } = withLens(HUB, HUB.nestX);
    run(w, inp, 2);
    run(w, inp, 1, [A.Up]);
    run(w, inp, 2);
    run(w, inp, 1, [A.Ability]);
    expect(w.player.weapon).toBe(0);
    expect(w.arena.cardKey).toBe('card.needle');
    run(w, inp, 2);
    run(w, inp, 1, [A.Ability]);
    expect(w.player.weapon).toBe(1);
    expect(weapons).toEqual([1, 0, 1]);
  });

  it('a bolt breaks the Remnant; bolts stop at solids', () => {
    const { w, inp } = withLens(R1, 860);
    w.setRemnant(R1.id, 1000 - 60, R1.floorY, 20);
    w.player.facing = 1;
    step(w, inp, [A.Slash], 0);
    run(w, inp, 30);
    expect(w.remnantBreaks).toBe(1);
    w.player.place(1240, R1.floorY);
    w.player.facing = -1;
    step(w, inp, [A.Slash], 0);
    // The block's right edge is 40 px away (5 steps at 9 px); a bolt lives 27 steps.
    run(w, inp, 8);
    expect(w.bolts.count).toBe(0);
  });
});

describe('the attack button: combo and heavy (batch 10)', () => {
  const K = CONFIG.combo;
  // A pack mite with lots of health as a dummy: it stands still in front of him.
  function dummy(w: World, x: number, hp = 99) {
    w.mites.pool.releaseAll();
    const m = w.mites.pool.acquire()!;
    m.x = x;
    m.y = R1.floorY;
    m.hp = hp;
    m.state = 3;
    m.onGround = true;
    return m;
  }

  it('taps in a row chain three swings; the third is a finisher worth 2 hits', () => {
    const { w, inp } = make(R1, 300);
    w.player.facing = 1;
    // I-frames: a hit would cancel the combo, and the dummy can hop.
    w.player.iframes = 9999;
    const m = dummy(w, 340);
    const hp0 = m.hp;
    for (let s = 0; s < 3; s++) {
      step(w, inp, [A.Slash], 0);
      run(w, inp, w.player.slashCool + 2);
      m.x = 340;
      m.state = 3;
      // A landed side slash pushes him back (recoil): keep the distance fixed.
      w.player.x = 300;
      w.player.px = 300;
    }
    expect(w.player.finishers).toBe(1);
    expect(hp0 - m.hp).toBe(1 + 1 + K.finisherHits);
  });

  it('mashing faster than the cooldown is buffered: every press lands, three make a finisher', () => {
    const { w, inp } = make(R1, 300);
    w.mites.pool.releaseAll();
    // Taps every 20 steps, just inside the 22-step cooldown: unbuffered, every other tap
    // would be lost (3 swings in 100 steps); buffered, each fires when the cooldown ends.
    for (let i = 0; i < 100; i++) step(w, inp, i % 20 === 0 ? [A.Slash] : [], 0);
    expect(w.player.slashId).toBeGreaterThanOrEqual(4);
    expect(w.player.finishers).toBeGreaterThanOrEqual(1);
  });

    it('a pause longer than the window starts the combo again', () => {
    const { w, inp } = make(R1, 300);
    for (let s = 0; s < 3; s++) {
      step(w, inp, [A.Slash], 0);
      run(w, inp, w.player.slashCool + w.player.comboWindowSteps + 5);
    }
    expect(w.player.finishers).toBe(0);
    expect(w.player.comboStep).toBe(1);
  });

  it('holding charges the heavy; letting go swings it for 3 hits with the longest reach', () => {
    const { w, inp } = make(R1, 300);
    w.player.facing = 1;
    const m = dummy(w, 300 + CONFIG.player.slashReach + K.heavyReachPx - 4);
    const hp0 = m.hp;
    for (let i = 0; i < w.player.chargeSteps + 2; i++) step(w, inp, [A.Slash], 0);
    expect(w.player.charged).toBe(true);
    m.x = 300 + CONFIG.player.slashReach + K.heavyReachPx - 4;
    step(w, inp, [], 0);
    run(w, inp, 4);
    expect(w.player.heavies).toBe(1);
    expect(hp0 - m.hp).toBe(K.heavyHits);
  });

  it('charging slows him; a quick tap does not; a hit cancels the charge', () => {
    const { w, inp } = make(R1, 300);
    w.mites.pool.releaseAll();
    step(w, inp, [A.Slash], 1);
    step(w, inp, [], 1);
    expect(w.player.vx).toBeCloseTo(CONFIG.player.runSpeed, 5);
    run(w, inp, 30);
    for (let i = 0; i < 20; i++) step(w, inp, [A.Slash], 1);
    expect(w.player.vx).toBeCloseTo(CONFIG.player.runSpeed * K.chargeSlow, 5);
    w.player.hurt(2, 0);
    expect(w.player.chargeT).toBe(0);
    expect(w.player.charged).toBe(false);
  });

  it('with the Lens, a charged release fires the big bolt without spending a pip', () => {
    const { w, inp } = make(R1, 300);
    w.player.weapon = 1;
    w.player.pips = 2;
    for (let i = 0; i < w.player.chargeSteps + 2; i++) step(w, inp, [A.Slash], 0);
    run(w, inp, 1);
    expect(w.player.heavies).toBe(1);
    expect(w.player.pips).toBe(2);
    let big = 0;
    for (let i = 0; i < w.bolts.count; i++) big += w.bolts.active[i]!.big;
    expect(big).toBe(1);
  });
});

describe('attack feel (batch 11)', () => {
  const J = CONFIG.juice;
  function dummyAt(w: World, x: number) {
    w.mites.pool.releaseAll();
    const m = w.mites.pool.acquire()!;
    m.x = x;
    m.y = R1.floorY;
    m.hp = 99;
    m.state = 3;
    m.onGround = true;
    return m;
  }
  // A canvas stand-in: every method is a no-op that counts fills.
  function fakeCtx() {
    const count = { fill: 0 };
    const ctx = new Proxy({} as Record<string, unknown>, {
      get(t, k) {
        if (k === 'fill') return () => count.fill++;
        if (k in t) return t[k as string];
        return () => undefined;
      },
      set(t, k, v) {
        t[k as string] = v;
        return true;
      },
    });
    return { ctx: ctx as unknown as CanvasRenderingContext2D, count };
  }

  it('a landed hit holds the world still: 3 steps, finisher 5, heavy 8', () => {
    const { w, inp } = make(R1, 300);
    w.player.facing = 1;
    w.player.iframes = 9999;
    dummyAt(w, 340);
    step(w, inp, [A.Slash], 0);
    expect(w.hitStop).toBe(J.hitStopSteps[1]);
    const x = w.player.x;
    for (let i = 0; i < J.hitStopSteps[1]!; i++) step(w, inp, [], 1);
    expect(w.player.x).toBe(x);
    step(w, inp, [], 1);
    // Moving again once the stop ends (the slash recoil can outweigh running).
    expect(w.player.x).not.toBe(x);
    const h = make(R1, 300);
    h.w.player.facing = 1;
    h.w.player.iframes = 9999;
    dummyAt(h.w, 300 + CONFIG.player.slashReach + CONFIG.combo.heavyReachPx - 4);
    for (let i = 0; i < h.w.player.chargeSteps + 2; i++) step(h.w, h.inp, [A.Slash], 0);
    step(h.w, h.inp, [], 0);
    expect(h.w.hitStop).toBe(J.hitStopSteps[3]);
  });

  it('only big swings shake, and the shake fades; reduce-flash turns it off', () => {
    const { w, inp } = make(R1, 300);
    w.player.facing = 1;
    w.player.iframes = 9999;
    const m = dummyAt(w, 340);
    step(w, inp, [A.Slash], 0);
    expect(w.shakeAmp).toBe(0);
    for (let s = 0; s < 2; s++) {
      run(w, inp, w.player.slashCool + 10);
      m.x = 340;
      m.state = 3;
      w.player.x = 300;
      w.player.px = 300;
      step(w, inp, [A.Slash], 0);
    }
    expect(w.player.finishers).toBe(1);
    expect(w.shakeAmp).toBe(J.shakePx[2]);
    run(w, inp, Math.round(J.shakeS * 60) + J.hitStopSteps[2]! + 2);
    expect(w.shakeAmp).toBe(0);
    expect(w.shakeX).toBe(0);
    const q = make(R1, 300);
    q.w.reduceMotion = true;
    q.w.player.facing = 1;
    q.w.player.iframes = 9999;
    dummyAt(q.w, 340);
    for (let i = 0; i < q.w.player.chargeSteps + 2; i++) step(q.w, q.inp, [A.Slash], 0);
    step(q.w, q.inp, [], 0);
    expect(q.w.player.heavies).toBe(1);
    expect(q.w.shakeAmp).toBe(0);
  });

  it('a hit leaves an impact burst that expires', () => {
    const { w, inp } = make(R1, 300);
    w.player.facing = 1;
    w.player.iframes = 9999;
    dummyAt(w, 340);
    step(w, inp, [A.Slash], 0);
    expect(w.bursts.count).toBe(1);
    run(w, inp, Math.round(J.burstS * 60) + 2);
    expect(w.bursts.count).toBe(0);
  });

  it('draws the smear, the poses, bursts and recoil without errors (fake canvas)', () => {
    const { w, inp } = make(R1, 300);
    const { ctx, count } = fakeCtx();
    w.player.facing = 1;
    w.player.iframes = 9999;
    dummyAt(w, 340);
    w.draw(ctx, 1, 1, false);
    const base = count.fill;
    count.fill = 0;
    step(w, inp, [A.Slash], 0);
    w.draw(ctx, 1, 1, false);
    expect(count.fill).toBeGreaterThan(base);
    for (let i = 0; i < 25; i++) {
      step(w, inp, [A.Slash], 0);
      w.draw(ctx, 0.5, 1, true);
    }
    expect(w.player.chargeT).toBeGreaterThan(w.player.holdSteps);
  });
});

