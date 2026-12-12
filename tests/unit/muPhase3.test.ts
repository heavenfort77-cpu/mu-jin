import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { MuMove } from '../../src/game/muFight';
import { NL } from '../../src/game/narration';
import { R7 } from '../../src/game/rooms';

const P = CONFIG.player;
const GATE = R7.muGateX;
import { World } from '../../src/game/world';

// Batch 30: Mu's phase 3, Max Suction (GDD 9: the Compress phase, T1).
const U = CONFIG.mu;
const C = CONFIG.coldOpen;
const HZ = CONFIG.loop.stepHz;

function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}
function inFight(compress = true) {
  const w = new World();
  w.gains.fill(0);
  w.gear.setMask(0);
  w.gains[Gain.Cling] = 1;
  if (compress) w.gains[Gain.Compress] = 1;
  w.applyGains();
  w.applyLoadout();
  w.enterAtNest(R7.id);
  const lines: string[] = [];
  w.onMuLine = (k) => lines.push(k);
  const inp = new Input();
  for (let i = 0; i < 400 && !w.mu.on; i++) step(w, inp, [], 1);
  return { w, inp, lines };
}
// Phase 3 reached, Mu idle at mid-arena facing the dustball, the next move a Max Suction.
function atSuction(w: World, inp: Input, gapPx: number) {
  const mu = w.mu;
  mu.heat = U.heatPerPhase * 2 - 0.1;
  const b = new Float32Array([mu.x - 10, R7.floorY - C.muH + 20, 20, 8]);
  mu.state = MuMove.Idle;
  mu.hitBox(b, 5001, 1, R7.floorY);
  expect(mu.phase).toBe(3);
  mu.x = (R7.muGateX + R7.w) / 2;
  mu.px = mu.x;
  mu.moves = 0;
  mu.state = MuMove.Idle;
  mu.t = 0;
  w.player.x = mu.x + C.muW / 2 + gapPx;
  w.player.vx = 0;
  for (let i = 0; i < HZ * 2 && mu.state !== MuMove.SuckTell; i++) step(w, inp);
  expect(mu.state).toBe(MuMove.SuckTell);
  expect(mu.dir).toBe(1);
}

// Records the canvas calls of a draw (styles set, rect and arc corners, path points).
function recCtx() {
  const rec = { styles: [] as string[], xs: [] as number[], ys: [] as number[], lines: 0 };
  const pt = (x: number, y: number) => { rec.xs.push(x); rec.ys.push(y); };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(t, k) {
      if (k === 'fillRect') return (x: number, y: number, w: number, h: number) => { pt(x, y); pt(x + w, y + h); };
      if (k === 'arc') return (x: number, y: number, r: number) => { pt(x - r, y - r); pt(x + r, y + r); };
      if (k === 'moveTo' || k === 'lineTo') return (x: number, y: number) => { rec.lines++; pt(x, y); };
      if (k in t) return t[k as string];
      return () => undefined;
    },
    set(t, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') rec.styles.push(String(v));
      t[k as string] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, rec };
}

// The batch 16 fight bot plus Max Suction: in front of a suction tell or pull it folds into
// a pellet when close and runs when far, and unfolds once the pull ends.
function fight3(w: World, inp: Input, maxS = 900) {
  let t = 0;
  let last = -99;
  for (t = 0; t < HZ * maxS && w.mu.on && w.player.deaths === 0; t++) {
    const p = w.player;
    const mu = w.mu;
    const dx = mu.x - p.x;
    const ad = Math.abs(dx);
    const toward = dx > 0 ? 1 : -1;
    const held: number[] = [];
    let mx = 0;
    const sucking = mu.state === MuMove.SuckTell || mu.state === MuMove.Suck;
    const inFront = (p.x - mu.x) * mu.dir > 0;
    const open = mu.state === MuMove.Bump || mu.state === MuMove.Dock || mu.state === MuMove.Idle || mu.state === MuMove.Intro || mu.state === MuMove.Clog;
    let mite = -1;
    const ms = w.mites.pool.active;
    for (let i = 0; i < w.mites.pool.count; i++) if (Math.abs(ms[i]!.x - p.x) < 60) mite = i;
    if (sucking && inFront) {
      if (p.compressed) held.push(A.Down);
      else if (ad < C.muW / 2 + 230 && p.onGround) held.push(A.Down, A.Ability);
      else mx = -toward;
    } else if (p.compressed) {
      if (t % 2 === 0) held.push(A.Jump);
    } else if (mu.state === MuMove.Dash && Math.sign(-dx) === mu.dir && ad < 230) {
      if (p.onGround) held.push(A.Jump);
    } else if (mite >= 0 && t - last > 20) {
      p.facing = ms[mite]!.x > p.x ? 1 : -1;
      held.push(A.Slash);
      last = t;
    } else if (open && !(mu.state === MuMove.Idle && ad < C.muW / 2 + 60)) {
      if (ad > C.muW / 2 + 30) mx = toward;
      else if (t - last > 20) {
        p.facing = toward;
        held.push(A.Slash);
        last = t;
      }
    } else if (ad < C.muW / 2 + 140) {
      mx = -toward;
      if (p.x < GATE + 70 || p.x > R7.w - 40) mx = toward;
    }
    if (!p.compressed && !p.onGround && p.vy < 0) held.push(A.Jump);
    if (!sucking && p.wisps <= 10 && p.dust >= P.healCost && p.onGround && (mu.state === MuMove.Dock || ad > 320)) {
      held.length = 0;
      held.push(A.Heal);
      mx = 0;
    }
    step(w, inp, held, mx);
  }
  return t;
}

describe('Mu phase 3: Max Suction (batch 30)', () => {
  it('with Compress the fight has three phases; Max Suction joins at the last; without it, two', () => {
    const { w, lines } = inFight();
    expect(w.mu.phases).toBe(3);
    expect(w.mu.suckPhase).toBe(3);
    const b = new Float32Array([w.mu.x - 10, R7.floorY - C.muH + 20, 20, 8]);
    w.mu.state = MuMove.Idle;
    w.mu.heat = U.heatPerPhase * 2 - 0.1;
    w.mu.hitBox(b, 5002, 1, R7.floorY);
    expect(w.mu.phase).toBe(3);
    expect(w.mu.heatMax()).toBe(U.heatPerPhase * 3);
    step(w, new Input());
    expect(lines).toContain('mu.maxSuction');
    const t0 = inFight(false);
    expect(t0.w.mu.phases).toBe(2);
    expect(t0.w.mu.suckPhase).toBe(99);
  });

  it('the tell is on its body for at least 0.4 s; then an unfolded dustball in front is pulled in, hit once, and the pull stops', () => {
    const { w, inp } = inFight();
    atSuction(w, inp, 120);
    const x0 = w.player.x;
    let tellSteps = 0;
    while (w.mu.state === MuMove.SuckTell) {
      expect(w.mu.anyTell()).toBe(true);
      step(w, inp);
      tellSteps++;
    }
    expect(tellSteps / HZ).toBeGreaterThanOrEqual(0.4);
    expect(w.player.hurts).toBe(0);
    expect(w.mu.state).toBe(MuMove.Suck);
    for (let i = 0; i < HZ * U.suckS && w.mu.state === MuMove.Suck; i++) step(w, inp);
    expect(w.player.x).toBeLessThan(x0);
    expect(w.player.hurts).toBe(1);
    expect(w.mu.gulps).toBe(1);
    expect(w.mu.state).toBe(MuMove.Bump);
  });

  it('a dustball who runs during the tell gets away; one behind Mu feels nothing', () => {
    const { w, inp } = inFight();
    atSuction(w, inp, 120);
    for (let i = 0; i < HZ * (U.suckTellS + U.suckS); i++) {
      w.player.iframes = 0;
      step(w, inp, [], w.player.x < R7.w - 40 ? 1 : 0);
    }
    expect(w.player.hurts).toBe(0);
    expect(w.mu.gulps).toBe(0);
    const b = inFight();
    atSuction(b.w, b.inp, 120);
    b.w.player.x = b.w.mu.x - C.muW / 2 - 80;
    const xb = b.w.player.x;
    for (let i = 0; i < HZ * (U.suckTellS + U.suckS); i++) step(b.w, b.inp);
    expect(Math.abs(b.w.player.x - xb)).toBeLessThan(1);
    expect(b.w.player.hurts).toBe(0);
  });

  it('a pellet is too dense to pull: folded in front of the intake it stays put', () => {
    const { w, inp } = inFight();
    atSuction(w, inp, 60);
    step(w, inp, [A.Down, A.Ability]);
    expect(w.player.compressed).toBe(true);
    const x0 = w.player.x;
    for (let i = 0; i < HZ * (U.suckTellS + U.suckS); i++) step(w, inp, [A.Down]);
    expect(w.player.compressed).toBe(true);
    expect(Math.abs(w.player.x - x0)).toBeLessThan(1);
    expect(w.mu.pelletHeld).toBeGreaterThan(0);
    expect(w.player.hurts).toBe(0);
  });

  it('a Compress slam onto its top clogs it: Heat, its line, a stall, then it moves again', () => {
    const { w, inp, lines } = inFight();
    atSuction(w, inp, 120);
    const h0 = w.mu.heat;
    const p = w.player;
    p.x = w.mu.x;
    p.y = R7.floorY - C.muH - 120;
    p.vy = 0;
    p.onGround = false;
    step(w, inp, [A.Down, A.Ability]);
    for (let i = 0; i < HZ * 2 && w.mu.clogs === 0; i++) step(w, inp, [A.Down]);
    expect(w.mu.clogs).toBe(1);
    expect(w.mu.state).toBe(MuMove.Clog);
    expect(w.mu.heat - h0).toBeGreaterThanOrEqual(U.clogHeat);
    step(w, inp);
    expect(lines).toContain('mu.clog');
    // Waits on Mu's own clock (a slam's hit-stop holds the world a few steps).
    let stall = 1;
    for (let i = 0; i < HZ * U.clogS * 2 && w.mu.state === MuMove.Clog; i++) {
      step(w, inp);
      if (w.mu.state === MuMove.Clog) stall = w.mu.t;
    }
    expect(w.mu.state).not.toBe(MuMove.Clog);
    expect(stall + 1).toBe(Math.round(U.clogS * HZ));
    expect(w.player.hurts).toBe(0);
  });

  it('the narrator marks phase 3 and the first clog', () => {
    const { w, inp } = inFight();
    atSuction(w, inp, 400);
    expect(w.narration.pendingAt[NL.MuPhase3]! >= 0 || w.narration.said[NL.MuPhase3] === 1).toBe(true);
    w.mu.clogs = 1;
    step(w, inp);
    expect(w.narration.pendingAt[NL.MuClog]! >= 0 || w.narration.said[NL.MuClog] === 1).toBe(true);
  });

  it('bot: a Needle player who folds or runs from the suction overheats the three-phase Mu', () => {
    const { w, inp } = inFight();
    const t = fight3(w, inp);
    console.log(`BOT3 s=${(t / HZ).toFixed(1)} deaths=${w.player.deaths} hurts=${w.player.hurts} sucks=${w.mu.sucks} gulps=${w.mu.gulps} pellet=${w.mu.pelletHeld} heat=${w.mu.heat.toFixed(1)} phase=${w.mu.phase} minTell=${(w.mu.minTellSeen / HZ).toFixed(2)}`);
    expect(w.player.deaths).toBe(0);
    expect(w.mu.overheated).toBe(true);
    expect(w.mu.sucks).toBeGreaterThan(0);
    expect(w.mu.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
  });

  it('draw: the intake opens on its body in the tell, glows with air streaks in the pull, shows the plug when clogged', () => {
    const { w, inp } = inFight();
    atSuction(w, inp, 200);
    const mu = w.mu;
    const draw = () => {
      const { ctx, rec } = recCtx();
      mu.draw(ctx, R7, 1);
      for (const v of [...rec.xs, ...rec.ys]) expect(Number.isFinite(v)).toBe(true);
      return rec;
    };
    for (let i = 0; i < 30; i++) step(w, inp);
    expect(mu.state).toBe(MuMove.SuckTell);
    const a = draw();
    expect(a.styles).toContain(U.colIntake);
    expect(a.styles).not.toContain(U.colAir);
    while (mu.state === MuMove.SuckTell) step(w, inp);
    const b = draw();
    expect(b.styles).toContain(U.colIntakeGlow);
    expect(b.styles).toContain(U.colAir);
    expect(b.lines).toBeGreaterThan(0);
    mu.state = MuMove.Suck;
    expect(mu.clog()).toBe(true);
    expect(draw().styles).toContain(U.colPlug);
  });
});
