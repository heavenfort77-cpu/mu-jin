import { describe, expect, it } from 'vitest';
import { S } from '../../src/core/sfx';
import { recordSfx } from './sfxRec';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { laneMax, MuMove } from '../../src/game/muFight';
import { R7 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { muFight3 } from './bots';
import { NL } from '../../src/game/narration';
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

describe('the Mu fight (batch 16, GDD 9)', () => {
  it('walking past the gate shuts it and Mu names a habit from the run', () => {
    const { w, lines } = inFight();
    expect(w.mu.on).toBe(true);
    expect(R7.solids[R7.gateSolid * 4]).toBe(GATE);
    expect(lines[0]).toBe('mu.habitNeedle');
    expect(w.mu.phases).toBe(2);
  });

  // Batch 124 (owner 2026-12-14, option B): the turret counts double only while docked.
  it('Heat: the turret counts double only at the dock, it vents but never below the phase floor; phase 2 at half', () => {
    expect(U.turretDockOnly).toBe(true);
    const { w } = inFight();
    const b = new Float32Array(4);
    const top = R7.floorY - C.muH;
    // Batch 115: the turret sits over Mu's front third.
    const tx = w.mu.x + w.mu.dir * C.turretOffPx;
    b.set([tx - 10, top - 10, 20, 8]);
    expect(w.mu.hitBox(b, 1001, 1, R7.floorY)).toBe(false);
    w.mu.state = MuMove.Idle;
    expect(w.mu.hitBox(b, 1001, 1, R7.floorY)).toBe(true);
    expect(w.mu.heat).toBeCloseTo(U.heatPerHit);
    expect(w.mu.dockTurretHits).toBe(0);
    w.mu.state = MuMove.Dock;
    w.mu.atDock = true;
    expect(w.mu.hitBox(b, 1004, 1, R7.floorY)).toBe(true);
    expect(w.mu.heat).toBeCloseTo(U.heatPerHit * (1 + U.turretK));
    expect(w.mu.dockTurretHits).toBe(1);
    w.mu.state = MuMove.Idle;
    w.mu.atDock = false;
    b.set([w.mu.x - 10, top + 20, 20, 8]);
    expect(w.mu.hitBox(b, 1002, 3, R7.floorY)).toBe(true);
    expect(w.mu.heat).toBeCloseTo(U.heatPerHit * (1 + U.turretK + 3));
    w.mu.heat = U.heatPerPhase - 0.5;
    expect(w.mu.hitBox(b, 1003, 1, R7.floorY)).toBe(true);
    expect(w.mu.phase).toBe(2);
    for (let i = 0; i < HZ * 60; i++) w.mu.step(R7, w.player, w.mites);
    expect(w.mu.heat).toBeGreaterThanOrEqual(U.heatPerPhase);
  });

  // Batch 145 (owner 2026-12-18): the win rule is queued with the intro; the crown hint waits
  // for his first close approach to Mu's body, not a 40 s timer.
  it('win rule with the intro; crown hint on the first close approach, never before', () => {
    const { w } = inFight();
    const n = w.narration;
    const due = (id: number) => n.pendingAt[id]! >= 0 || n.said[id] === 1;
    expect([due(NL.MuIntro), due(NL.MuRule)]).toEqual([true, true]);
    const gap = () => Math.abs(w.player.x - w.mu.x) - CONFIG.coldOpen.muW / 2;
    let firstClose = -1;
    for (let i = 0; i < HZ * 60 && !due(NL.MuHintSee); i++) {
      w.step(new Input());
      if (firstClose < 0 && gap() < CONFIG.narration.muCloseHintPx) firstClose = i;
      expect(due(NL.MuHintSee), `step ${i}, gap ${gap().toFixed(0)}`).toBe(firstClose >= 0);
    }
    expect(due(NL.MuHintSee)).toBe(true);
    expect(firstClose).toBeGreaterThanOrEqual(0);
    expect(firstClose / HZ).toBeLessThan(CONFIG.narration.muHintS);
  });

  // Batch 124: atDock is true only while Mu sits at its dock (the pause), not on the drive back.
  it('atDock: true only during the dock pause; the dock hint plays on the first arrival, the crown line on the first docked turret hit', () => {
    const { w } = inFight();
    let drivingDocked = 0;
    let docked = 0;
    let after = 0;
    for (let i = 0; i < HZ * 90 && w.mu.docks < 2; i++) {
      w.mu.step(R7, w.player, w.mites);
      const s = w.mu.state;
      if (s === MuMove.Dock && w.mu.x !== R7.dockX && w.mu.atDock) drivingDocked++;
      if (s === MuMove.Dock && w.mu.x === R7.dockX && w.mu.atDock) docked++;
      if (s !== MuMove.Dock && w.mu.atDock) after++;
    }
    expect([w.mu.docks, drivingDocked, docked > 0, after]).toEqual([2, 0, true, 0]);
    // The hint does not wait on an unhit turret (batch 115's timer did).
    const f = inFight();
    f.w.mu.turretHits = 5;
    let k = 0;
    while (!f.w.mu.atDock && k++ < HZ * 60) f.w.mu.step(R7, f.w.player, f.w.mites);
    expect(f.w.mu.atDock).toBe(true);
    const n = f.w.narration;
    f.w.step(new Input());
    expect(n.pendingAt[NL.MuHintDock]! >= 0 || n.said[NL.MuHintDock] === 1).toBe(true);
    expect(n.pendingAt[NL.MuPreyCrown]).toBeLessThan(0);
    const b = new Float32Array(4);
    const tx = f.w.mu.x + f.w.mu.dir * C.turretOffPx;
    b.set([tx - 10, R7.floorY - C.muH - 10, 20, 8]);
    expect(f.w.mu.atDock).toBe(true);
    expect(f.w.mu.hitBox(b, 2001, 1, R7.floorY)).toBe(true);
    f.w.step(new Input());
    expect(n.pendingAt[NL.MuPreyCrown]! >= 0 || n.said[NL.MuPreyCrown] === 1).toBe(true);
  });

  // Batch 120d: a missed move's strain that overheats Mu ends the move in Overheat (the dash,
  // edge and suction ends used to set their next state over it: on the T0 route Mu fought on
  // marked overheated and sighed twice). It stays in Overheat until it switches off.
  it('a missed move that overheats Mu stays overheated until it switches off', () => {
    for (const mv of [MuMove.Dash, MuMove.Edge, MuMove.Suck]) {
      const { w } = inFight();
      const mu = w.mu as unknown as Record<string, number | boolean>;
      w.mu.heat = w.mu.heatMax() - 0.01;
      mu.state = mv;
      mu.moveHit = false;
      mu.backing = false;
      mu.recoil = false;
      mu.gulp = false;
      mu.target = w.mu.x;
      mu.t = mv === MuMove.Edge ? (mu.edgeSteps as number) : mv === MuMove.Suck ? (mu.suckSteps as number) : 0;
      w.player.x = w.mu.x + 2000;
      w.mu.step(R7, w.player, w.mites);
      expect(w.mu.overheated, `move ${mv}`).toBe(true);
      expect(w.mu.state, `move ${mv}`).toBe(MuMove.Overheat);
      for (let i = 0; i < HZ * 30 && w.mu.on; i++) {
        w.mu.step(R7, w.player, w.mites);
        if (w.mu.on) expect(w.mu.state, `move ${mv} step ${i}`).toBe(MuMove.Overheat);
      }
      expect(w.mu.on, `move ${mv}`).toBe(false);
    }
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
    // Batch 119: the current fight bot (bots.ts). The batch-16 bot here jumped a dash at 230 px
    // centre to centre, inside the giant's 550 px half-width since batch 115 (29 of its 36 hits
    // were dash fronts); its only wins came from the pocket that batch 115 removed.
    const t = muFight3(w, inp, 600);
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
