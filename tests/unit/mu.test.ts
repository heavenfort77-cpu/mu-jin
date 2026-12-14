import { describe, expect, it } from 'vitest';
import { S } from '../../src/core/sfx';
import { recordSfx } from './sfxRec';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { laneMax, MuMove } from '../../src/game/muFight';
import { R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
// Batch 115: R7's right wall is the table leg (CONFIG.mu.legPx), not the room's end.
const R7_RIGHT = R7.w - CONFIG.mu.legPx;

// Batch 16: the Mu fight (GDD 9, decisions 52-60, 114, 130).
const U = CONFIG.mu;
const C = CONFIG.coldOpen;
const P = CONFIG.player;
const HZ = CONFIG.loop.stepHz;
const GATE = R7.muGateX;

function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}
// Batch 53: all four power cords cut, so these tests keep the base fight (the cords' scaling
// is tested in rush.test.ts).
function inFight(cling = true) {
  const w = new World();
  w.gains.fill(0);
  w.gear.setMask(0);
  if (cling) w.gains[Gain.Cling] = 1;
  for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
  w.applyGains();
  w.applyLoadout();
  w.enterAtNest(R7.id);
  const lines: string[] = [];
  w.onMuLine = (k) => lines.push(k);
  const inp = new Input();
  for (let i = 0; i < 400 && !w.mu.on; i++) step(w, inp, [], 1);
  return { w, inp, lines };
}

// Mu-fight bot: keeps away; jumps a dash coming at it (lets go of Jump at the top, so it is
// not sucked in); runs in and slashes Mu's body while it is stopped (bump, dock) or slow;
// heals when low while Mu docks or is far; slashes mites in reach; stays on the floor.
function fight(w: World, inp: Input, maxS = 600, cling = false) {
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
    const open = mu.state === MuMove.Bump || mu.state === MuMove.Dock || mu.state === MuMove.Idle || mu.state === MuMove.Intro;
    let mite = -1;
    const ms = w.mites.pool.active;
    for (let i = 0; i < w.mites.pool.count; i++) if (Math.abs(ms[i]!.x - p.x) < 60) mite = i;
    if (mu.state === MuMove.Dash && Math.sign(-dx) === mu.dir && ad < 230) {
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
      if (p.x < GATE + 70 || p.x > R7_RIGHT - 40) mx = toward;
    }
    if (!p.onGround && p.vy < 0) held.push(A.Jump);
    if (p.wisps <= 10 && p.dust >= P.healCost && p.onGround && (mu.state === MuMove.Dock || ad > 320)) {
      held.length = 0;
      held.push(A.Heal);
      mx = 0;
    }
    if (cling && mu.state === MuMove.Idle && t % 600 < 2 && p.onGround) {
      held.length = 0;
    }
    step(w, inp, held, mx);
  }
  return t;
}

describe('the Mu fight (batch 16, GDD 9)', () => {
  it('walking past the gate shuts it and Mu names a habit from the run', () => {
    const { w, lines } = inFight();
    expect(w.mu.on).toBe(true);
    expect(R7.solids[R7.gateSolid * 4]).toBe(GATE);
    expect(lines[0]).toBe('mu.habitNeedle');
    expect(w.mu.phases).toBe(2);
  });

  it('Heat: the turret counts double, it vents but never below the phase floor; phase 2 at half', () => {
    const { w } = inFight();
    const b = new Float32Array(4);
    const top = R7.floorY - C.muH;
    // Batch 115: the turret sits over Mu's front third.
    const tx = w.mu.x + w.mu.dir * C.turretOffPx;
    b.set([tx - 10, top - 10, 20, 8]);
    expect(w.mu.hitBox(b, 1001, 1, R7.floorY)).toBe(false);
    w.mu.state = MuMove.Idle;
    expect(w.mu.hitBox(b, 1001, 1, R7.floorY)).toBe(true);
    expect(w.mu.heat).toBeCloseTo(U.heatPerHit * U.turretK);
    b.set([w.mu.x - 10, top + 20, 20, 8]);
    expect(w.mu.hitBox(b, 1002, 3, R7.floorY)).toBe(true);
    expect(w.mu.heat).toBeCloseTo(U.heatPerHit * (U.turretK + 3));
    w.mu.heat = U.heatPerPhase - 0.5;
    expect(w.mu.hitBox(b, 1003, 1, R7.floorY)).toBe(true);
    expect(w.mu.phase).toBe(2);
    for (let i = 0; i < HZ * 60; i++) w.mu.step(R7, w.player, w.mites);
    expect(w.mu.heat).toBeGreaterThanOrEqual(U.heatPerPhase);
  });

  it('after the skip Mu has one phase: half the Heat overheats it', () => {
    const { w } = inFight(false);
    expect(w.gains[Gain.Skip]).toBe(1);
    expect(w.mu.phases).toBe(1);
    expect(w.mu.heatMax()).toBe(U.heatPerPhase);
  });

  it('a Needle bot overheats Mu: tells at least 0.4 s, dock pauses at least 1.5 s, mites swallowed vent Heat', () => {
    const { w, inp, lines } = inFight();
    const docks: number[] = [];
    let dockT = 0;
    const orig = w.step.bind(w);
    w.step = (i: Input) => {
      orig(i);
      if (w.mu.state === MuMove.Dock && w.mu.x === R7.dockX) dockT++;
      else if (dockT > 0) {
        docks.push(dockT / HZ);
        dockT = 0;
      }
    };
    const t = fight(w, inp);
    const mu = w.mu;
    const p = w.player;
    console.log('mu fight: s', (t / HZ).toFixed(1), 'heat', mu.heat.toFixed(1), 'phase', mu.phase, 'dashes', mu.dashes, 'flicks', mu.flicks, 'edges', mu.edges,
      'docks', mu.docks, 'swallowed', mu.swallowed, 'learned', mu.learnedAims, 'fooled', mu.fooled, 'body', mu.bodyHits, 'hurts', p.hurts, 'heals', p.heals, 'deaths', p.deaths);
    expect(p.deaths, 'deaths').toBe(0);
    expect(mu.overheated).toBe(true);
    expect(w.gains[Gain.MuDone]).toBe(1);
    expect(mu.minTellSeen / HZ).toBeGreaterThanOrEqual(0.4);
    expect(mu.docks).toBeGreaterThan(0);
    for (const d of docks) expect(d).toBeGreaterThanOrEqual(1.5);
    expect(lines).toContain('mu.overheat');
    expect(mu.grit.misses + w.mites.pool.misses).toBe(0);
  });

  it('Mu learns: a dustball that keeps to one spot draws the dash there even when it stands elsewhere', () => {
    const { w, inp, lines } = inFight();
    const mu = w.mu;
    // Stand still at x 1300 for 8 s (Mu's dashes are jumped). Batch 115: both spots inside the
    // giant Mu's lane (its centre's range starts past 1250).
    for (let i = 0; i < HZ * 8; i++) {
      const p = w.player;
      const d = mu.x - p.x;
      const jump = mu.state === MuMove.Dash && Math.sign(-d) === mu.dir && Math.abs(d) < 230 && p.onGround;
      step(w, inp, jump ? [A.Jump] : [], p.x < 1300 - 4 ? 1 : p.x > 1300 + 4 ? -1 : 0);
      p.iframes = 999;
    }
    // Then wait far away at x 2100; the next dash aims near 1300 and Mu is fooled.
    for (let i = 0; i < HZ * 12 && mu.learnedAims === 0; i++) {
      const p = w.player;
      step(w, inp, [], p.x < 2100 ? 1 : 0);
      p.iframes = 999;
    }
    expect(mu.learnedAims).toBeGreaterThan(0);
    expect(Math.abs(mu.target - 1300)).toBeLessThan(U.binPx * 2);
    expect(lines).toContain('mu.pattern');
  });

  it('Edge Clean aims the brush at the height where he clings; memory resets on a new attempt', () => {
    const { w } = inFight();
    const mu = w.mu;
    for (let i = 0; i < 200; i++) mu.yMapR.add(300, 1);
    mu.phase = 2;
    mu.moves = U.edgeEvery - 1;
    mu.state = MuMove.Idle;
    mu.t = 999;
    mu.step(R7, w.player, w.mites);
    expect(mu.state).toBe(MuMove.EdgeDrive);
    expect(Math.abs(mu.edgeY - 300)).toBeLessThanOrEqual(U.clingBinPx);
    // Batch 25: the drive, the rev-up tell and the brush sweep are each heard once.
    const heard = recordSfx();
    for (let i = 0; i < 60 * 20 && mu.state !== MuMove.Idle; i++) mu.step(R7, w.player, w.mites);
    expect([heard[S.muDashTell], heard[S.muBrush]]).toEqual([1, 1]);
    mu.reset(R7, 2);
    expect(mu.yMapR.samples + mu.xMap.samples).toBe(0);
  });
});

// Batch 32: two faults the T1 sweep found at R7's right wall.
describe('Mu at the wall (batch 32)', () => {
  const U = CONFIG.mu;
  const half = CONFIG.coldOpen.muW / 2;
  const hw = CONFIG.player.bodyHalfW;
  it("a dash hurts only ahead of Mu's centre: driving off, its back hits nothing", () => {
    const { w } = inFight();
    const mu = w.mu;
    const p = w.player;
    mu.state = MuMove.Dash;
    mu.dir = -1;
    mu.x = R7_RIGHT - half;
    p.place(mu.x + half - 4, R7.floorY);
    expect(mu.contact(p, R7.floorY)).toBe(0);
    p.place(mu.x - half + 4, R7.floorY);
    expect(mu.contact(p, R7.floorY)).toBe(U.dashWisps);
    // Mutation: the old whole-body hit comes back with the switch off.
    const u = U as unknown as { dashFrontOnly: boolean };
    u.dashFrontOnly = false;
    try {
      p.place(mu.x + half - 4, R7.floorY);
      expect(mu.contact(p, R7.floorY)).toBe(U.dashWisps);
    } finally {
      u.dashFrontOnly = true;
    }
  });
  // Batch 115: at the giant Mu's size a dustball at the wall fits in the pocket under its
  // bumper lip (it was squeezed up onto the 52 px body's top before). Batch 116 (owner
  // 2026-12-14, no permanent safe spot): the pocket is no longer safe. Mu backs off from a
  // dustball level with it at a lane end, and its next dash sweeps the floor under its lip.
  it("Mu at the wall never shoves him past it; it backs off, and a dash sweeps the pocket under its lip", () => {
    const { w, inp } = inFight();
    const mu = w.mu;
    const p = w.player;
    mu.state = MuMove.Idle;
    mu.t = -9999;
    mu.x = laneMax(R7);
    mu.px = mu.x;
    p.place(R7_RIGHT - hw - 2, R7.floorY);
    const hurts = p.hurts;
    for (let i = 0; i < 30; i++) {
      step(w, inp, [], -1);
      expect(p.x).toBeLessThanOrEqual(R7_RIGHT - hw);
    }
    expect(p.y).toBe(R7.floorY);
    expect(p.hurts).toBe(hurts);
    // Level with Mu at the lane end, its next move is a back-off dash away from him (never a
    // flick he cannot dodge between the wall and the body).
    const backs = mu.backOffs;
    mu.t = 9999;
    for (let i = 0; i < 600 && mu.state === MuMove.Idle; i++) step(w, inp);
    expect(mu.state).toBe(MuMove.DashTell);
    expect(mu.backOffs).toBe(backs + 1);
    expect(mu.target).toBeLessThan(mu.x);
    // A dash toward the wall sweeps the pocket under its front lip.
    mu.state = MuMove.Dash;
    mu.dir = 1;
    mu.x = laneMax(R7);
    p.place(R7_RIGHT - hw - 2, R7.floorY);
    expect(mu.contact(p, R7.floorY)).toBe(mu.dashW);
    // Standing on the lip is riding it, not a hit.
    p.place(mu.x + half + 8, R7.floorY - CONFIG.coldOpen.lipH);
    expect(mu.contact(p, R7.floorY)).toBe(0);
  });
});

// Batch 116 (owner 2026-12-14, "outlast"): Mu heats itself by working. Every aimed move that
// ends without touching him strains the motor; a back-off or a move that touched him does not.
describe('Mu outlast: missed moves strain the motor (batch 116)', () => {
  function endMove(state: number, hit: boolean, backing = false) {
    const { w, inp } = inFight();
    const mu = w.mu;
    mu.x = laneMax(R7);
    mu.px = mu.x;
    mu.target = mu.x;
    w.player.place(GATE + 200, R7.floorY);
    mu.state = state;
    mu.backing = backing;
    mu.moveHit = hit;
    mu.t = 1e6;
    const s0 = mu.strainHeat;
    step(w, inp);
    return mu.strainHeat - s0;
  }
  it('a missed aimed dash, Edge brush or Max Suction strains it; a back-off or a hit does not', () => {
    expect(endMove(MuMove.Dash, false)).toBe(U.missHeat);
    expect(endMove(MuMove.Dash, false, true)).toBe(0);
    expect(endMove(MuMove.Dash, true)).toBe(0);
    expect(endMove(MuMove.Edge, false)).toBe(U.missHeat * U.strainMoveK);
    expect(endMove(MuMove.Edge, true)).toBe(0);
    expect(endMove(MuMove.Suck, false)).toBe(U.missHeat * U.strainMoveK);
    expect(U.strainMoveK).toBeGreaterThan(0);
    // Switches: strainMoveK 0 stops the Edge and Suction strain; outlastOn off stops all of it.
    const u = U as unknown as { strainMoveK: number; outlastOn: boolean };
    const k = u.strainMoveK;
    u.strainMoveK = 0;
    try {
      expect(endMove(MuMove.Edge, false)).toBe(0);
      expect(endMove(MuMove.Suck, false)).toBe(0);
      expect(endMove(MuMove.Dash, false)).toBe(U.missHeat);
    } finally {
      u.strainMoveK = k;
    }
    u.outlastOn = false;
    try {
      expect(endMove(MuMove.Dash, false)).toBe(0);
      expect(endMove(MuMove.Suck, false)).toBe(0);
    } finally {
      u.outlastOn = true;
    }
  });
});
