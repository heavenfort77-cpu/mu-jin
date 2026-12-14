import { expect } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { EndState } from '../../src/game/ending';
import { BState, type Hairball } from '../../src/game/hairballs';
import { MuMove } from '../../src/game/muFight';
import { Weapon } from '../../src/game/player';
import { DOOR_CRACK, DOOR_CRACK_CABLES, HUB, HUB_UPPER_Y, R1, R3, R4, R7, R8, RoomId, skipColX, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { AVERAGE, Monitor, wardenFight } from './bots';
import { type Hop, planSkip, runChain, skipSteps } from './skipRunner';
import { trapMove } from './trapGuard';
// Batch 115: R7's right wall is the table leg (CONFIG.mu.legPx), not the room's end.
const R7_RIGHT = R7.w - CONFIG.mu.legPx;

// Batch 32: the walking helpers of the route tests (moved unchanged from t0run.test.ts and
// r8run.test.ts). One shared walker state: the world, the input and the steps taken. The
// walker cannot be hurt (fights' fairness is tested on its own).
const HZ = CONFIG.loop.stepHz;
const CO = CONFIG.coldOpen;
export const R = { w: null as unknown as World, inp: null as unknown as Input, t: 0 };
export function newWalk(): World {
  R.w = new World();
  R.inp = new Input();
  R.t = 0;
  return R.w;
}

export function step(held: number[] = [], moveX = 0) {
  const inp = R.inp;
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  R.w.player.iframes = 1e9;
  R.w.step(inp);
  R.t++;
}
export function idle(n: number) {
  for (let i = 0; i < n; i++) step();
}
// Hang guard for the walked-route tests, in ms of real time. Every walk is already capped
// in game steps; vitest's default 5 s was a wall-clock limit on a 14-25 min walked game
// (CI run 102: the T2 route took 5151 ms on the runner and timed out; 2289 ms locally).
export const ROUTE_TEST_LIMIT_MS = 60000;

// Walk toward x on the current floor, jumping and drifting over anything in the way and
// slashing now and then; returns when within 6 px or the room changes.
export function walkTo(x: number, max = HZ * 60) {
  const w = R.w;
  const room = w.room.id;
  let held = false;
  for (let i = 0; i < max && w.room.id === room && w.fadeT < 0; i++) {
    const p = w.player;
    if (Math.abs(p.x - x) <= 6 && p.onGround) return;
    const dir = p.x < x ? 1 : -1;
    const keys: number[] = [];
    if (p.onGround && !held && blocked(dir)) keys.push(A.Jump);
    else if (!p.onGround && held) keys.push(A.Jump);
    if (i % 25 === 0 && p.onGround) keys.push(A.Slash);
    held = keys.includes(A.Jump);
    // Batch 46: stop moving at the same 6 px it counts as arrived (it stopped at 8, so a stop
    // 6-8 px short stood still for ever).
    const mv = Math.abs(p.x - x) <= 6 ? 0 : dir;
    step(keys, p.onGround && !keys.includes(A.Jump) ? trapMove(w, mv) : mv);
  }
}
// A solid, a brick bed or a gap ahead within 70 px.
function blocked(dir: number): boolean {
  const p = R.w.player;
  const r = R.w.room;
  const ahead = p.x + dir * 70;
  for (let i = 0; i < r.hazards.length; i += 4) if (ahead > r.hazards[i]! - 30 && ahead < r.hazards[i]! + r.hazards[i + 2]!) return true;
  for (let i = 0; i < r.solids.length; i += 4) {
    const top = r.solids[i + 1]!;
    if (top >= p.y - 1 || top + r.solids[i + 3]! <= p.y - 26) continue;
    if (ahead > r.solids[i]! && ahead < r.solids[i]! + r.solids[i + 2]!) return true;
  }
  return false;
}
export function door() {
  step([A.Up]);
  idle(60);
}
// Jump, then slash at the top of the jump (plugs hang above a standing swing).
export function slashAt(dir: number) {
  R.w.player.facing = dir;
  for (let i = 0; i < 14; i++) step([A.Jump], 0);
  R.w.player.facing = dir;
  step([A.Jump, A.Slash], 0);
  idle(40);
}
// Single-wall climb on `side` until standing at or above topY.
export function climb(side: number, topY: number) {
  let held = false;
  for (let i = 0; i < HZ * 30; i++) {
    const p = R.w.player;
    if (p.onGround && p.y <= topY + 0.5 && i > 5) return;
    const keys: number[] = [];
    if ((p.onGround || p.clinging) && !held) keys.push(A.Jump);
    else if (p.vy < 0 && held) keys.push(A.Jump);
    held = keys.includes(A.Jump);
    step(keys, side);
  }
}
// A hairball boss: jump its rolls, slash it when it stops, keep away otherwise.
export function hairBoss(boss: () => Hairball | null, on: () => boolean, left: number, right: number) {
  let last = -99;
  for (let i = 0; i < HZ * 400 && on(); i++) {
    const e = boss();
    if (e === null) break;
    const p = R.w.player;
    const dx = e.x - p.x;
    const ad = Math.abs(dx);
    const toward = dx > 0 ? 1 : -1;
    const held: number[] = [];
    let mx = 0;
    if (e.state === BState.Roll && Math.sign(-dx) === e.dir) {
      if (p.onGround && ad < 170) held.push(A.Jump);
    } else if (e.state === BState.Dizzy || e.state === BState.Rest || e.state === BState.Walk) {
      mx = ad > e.r + 30 ? toward : 0;
      if (ad < e.r + 60 && i - last > 20) {
        p.facing = toward;
        held.push(A.Slash);
        last = i;
      }
    } else if (ad < 180) {
      mx = -toward;
      if (p.x < left + 80 || p.x > right - 60) mx = toward;
    }
    if (!p.onGround && p.vy < 0) held.push(A.Jump);
    step(held, mx);
  }
}

// ---- Compress and cracks (batch 28) ----

export function pellet() {
  step([A.Down, A.Ability]);
  step([A.Down]);
  expect(R.w.player.compressed).toBe(true);
}
// Roll (as a pellet) or walk towards x until there, a room change, or max steps.
export function rollTo(x: number, max = HZ * 30) {
  const room = R.w.room.id;
  for (let i = 0; i < max && R.w.room.id === room; i++) {
    const p = R.w.player;
    if (Math.abs(p.x - x) <= 3) return;
    step([], p.x < x ? 1 : -1);
  }
}
export function crackOf(room: RoomDef, to: number): number {
  const d = room.doors;
  for (let i = 0; i < d.length; i += 8) if (d[i + 4] === to && (d[i + 7] === DOOR_CRACK || d[i + 7] === DOOR_CRACK_CABLES)) return i;
  return -1;
}
export function untilRoom(id: number, max = HZ * 3) {
  for (let i = 0; i < max && R.w.room.id !== id; i++) step();
  idle(40);
}

// R8 from its crack mouth: the Cloak in the pellet tunnel, the Shaving atop the folds, the
// Watch Gear under the web, the Dryer past the wall, then back through the crack to R4.
export function r8Loop() {
  const w = R.w;
  const it = R8.items;
  // Unfolded he cannot reach the Cloak: the fold stops him at the tunnel's mouth.
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  rollTo(it[0]!, HZ * 4);
  expect(w.gains[Gain.Cloak]).toBe(0);
  // As a pellet he rolls in and takes it.
  rollTo(480);
  pellet();
  rollTo(it[0]!);
  expect(w.gains[Gain.Cloak]).toBe(1);
  // Out the far side, unfold, on to the stack of folds.
  rollTo(940);
  step([A.Ability]);
  idle(5);
  expect(w.player.compressed).toBe(false);
  // Climb: each fold from the one below with a running jump.
  const s = R8.solids;
  for (const f of [5, 6, 7]) {
    const fx = s[f * 4]!;
    const fy = s[f * 4 + 1]!;
    rollTo(fx - 50);
    for (let i = 0; i < 40 && !(w.player.onGround && w.player.y === fy); i++) step(i < 18 ? [A.Jump] : [], 1);
    idle(5);
    expect(w.player.y).toBe(fy);
  }
  rollTo(it[3]!);
  expect(w.gains[Gain.Shaving]).toBe(1);
  // Down to the web: jump, slam through it, take the Watch Gear in the sock pit, climb out.
  rollTo(it[6]!);
  for (let i = 0; i < HZ && !(w.player.onGround && w.player.y === R8.floorY); i++) step();
  rollTo(it[6]!);
  for (let i = 0; i < 12; i++) step([A.Jump]);
  step([A.Down, A.Ability]);
  for (let i = 0; i < HZ * 2 && !(w.player.onGround && w.player.y > R8.floorY); i++) step();
  idle(10);
  expect(w.gains[Gain.WatchGear]).toBe(1);
  for (let i = 0; i < 30; i++) step(i < 18 ? [A.Jump] : [], 1);
  idle(20);
  expect(w.player.y).toBe(R8.floorY);
  // The fold wall: unfolded he is stopped; as a pellet he passes under.
  const wallX = s[8 * 4]!;
  rollTo(wallX + 50, HZ * 6);
  expect(w.player.x).toBeLessThan(wallX);
  pellet();
  rollTo(it[9]!);
  expect(w.gains[Gain.Dryer]).toBe(1);
  // Home: back under the wall, unfold, a running jump over the open pit, the tunnel as a
  // pellet, into the crack to R4.
  // (The tape snap past the wall may have reset him unfolded: fold again at the wall.)
  rollTo(wallX + s[8 * 4 + 2]! + 20);
  if (!w.player.compressed) pellet();
  rollTo(wallX - 30);
  step([A.Ability]);
  idle(5);
  const pitR = s[1 * 4]!;
  rollTo(pitR + 6);
  for (let i = 0; i < 90 && !(i > 5 && w.player.onGround); i++) step(i < 18 ? [A.Jump] : [], -1);
  idle(5);
  expect([w.player.y, w.player.x < s[0 * 4 + 2]!]).toEqual([R8.floorY, true]);
  rollTo(s[4 * 4]! + s[4 * 4 + 2]! + 30);
  pellet();
  rollTo(R8.doors[0]! + 10, HZ * 60);
  untilRoom(RoomId.R4);
  expect(w.room.id).toBe(RoomId.R4);
}

// ---- The T0 route's legs (batch 18), shared by the T0 and T1 route tests ----

// Hub → R1 (Elite, Lens, cable B) → burrow → R3 (cable A, Matriarch, Thimble Shield,
// wall-jump) → the climb out to the hub's upper floor.
export function t0ToUpperFloor() {
  const w = R.w;
  w.gains.fill(0);
  w.applyGains();
  w.enterAtNest(HUB.id);
  // Hub → R1.
  walkTo(HUB.w + 10);
  idle(60);
  expect(w.room.id).toBe(RoomId.R1);
  // R1 to the Elite's arena; beat it; take the Lens; cut cable B.
  walkTo(R1.arenaX + 120);
  expect(w.arena.fightOn).toBe(true);
  hairBoss(() => w.arena.elite, () => w.arena.fightOn, R1.arenaX, R1.w);
  expect(w.arena.eliteDone).toBe(true);
  walkTo(w.arena.lensX);
  expect(w.arena.lensOwned).toBe(true);
  // The Lens is in hand once picked up, and its bolts do not cut cables (batch 9b): back to
  // the nest outside the gate to swap to the Needle.
  expect(w.player.weapon).toBe(1);
  walkTo(R1.nestX);
  step([A.Up]);
  step();
  step([A.Ability]);
  step();
  expect(w.player.weapon).toBe(0);
  walkTo(R1.cableX - 40);
  slashAt(1);
  expect(w.arena.cableCut).toBe(true);
  // Back to the burrow into the Den's mouth; cut cable A.
  walkTo(2180);
  door();
  expect(w.room.id).toBe(RoomId.R3);
  walkTo(R3.cableAX - 40);
  slashAt(1);
  expect(w.gains[Gain.CableA]).toBe(1);
  // Drop into the Den, past the nest, into the Matriarch's arena; beat her.
  walkTo(R3.denX + 120);
  expect(w.den.fightOn).toBe(true);
  hairBoss(() => w.den.boss, () => w.den.fightOn, R3.denX, R3.w - 80);
  expect(w.den.done).toBe(true);
  expect(w.player.cling).toBe(true);
  walkTo(w.den.shieldX);
  expect(w.gains[Gain.Shield]).toBe(1);
  // The climb out to the hub's upper floor.
  walkTo(R3.w - 100);
  climb(1, 100);
  walkTo(R3.w - 40);
  door();
  expect(w.room.id).toBe(RoomId.Hub);
  expect(w.player.y).toBe(HUB_UPPER_Y);
}

// Mu (two phases): jump its dashes, hit it while it stops, until it overheats.
export function muT0() {
  const w = R.w;
  walkTo(R7.muGateX + 120);
  expect(w.mu.on).toBe(true);
  let last = -99;
  for (let i = 0; i < HZ * 900 && !w.mu.overheated; i++) {
    const p = w.player;
    const mu = w.mu;
    const dx = mu.x - p.x;
    const ad = Math.abs(dx);
    const toward = dx > 0 ? 1 : -1;
    const held: number[] = [];
    let mx = 0;
    // Batch 115: jump as the giant's front comes and hold Jump (carried onto its lip).
    if (mu.state === MuMove.Dash && Math.sign(-dx) === mu.dir && ad - CO.muW / 2 < 135) {
      if (p.onGround) held.push(A.Jump);
    } else if (mu.state === MuMove.Bump || mu.state === MuMove.Dock) {
      if (ad > CO.muW / 2 + 30) mx = toward;
      else if (i - last > 20) {
        p.facing = toward;
        held.push(A.Slash);
        last = i;
      }
    } else if (ad < CO.muW / 2 + 140) {
      mx = -toward;
      if (p.x < R7.muGateX + 70 || p.x > R7_RIGHT - 40) mx = toward;
    }
    if (!p.onGround && (p.vy < 0 || (mu.state === MuMove.Dash && Math.sign(-dx) === mu.dir))) held.push(A.Jump);
    step(held, mx);
  }
  expect(w.mu.overheated).toBe(true);
}

// The winning hit holds the world still for its hit stop; the win is saved after it. Then
// the ending: into the light, the one input, then the screen and back to the hub.
export function endingToHub() {
  const w = R.w;
  idle(20);
  expect(w.gains[Gain.MuDone]).toBe(1);
  for (let i = 0; i < HZ * 10 && w.ending.state !== EndState.Prompt; i++) step();
  expect(w.ending.state).toBe(EndState.Prompt);
  walkTo(w.ending.sunX);
  step([A.Up]);
  for (let i = 0; i < HZ * 30 && w.ending.state !== EndState.Screen; i++) step();
  idle(HZ * 2);
  step([A.Jump]);
  idle(60);
  expect(w.gains[Gain.EndingSeen]).toBe(1);
  expect(w.room.id).toBe(RoomId.Hub);
}

// Batch 46: the T1 rooms of the T1 and T2 routes (moved from t1run.test.ts): from the hub's
// upper floor, R4 (the crawl, the Warden, Compress, the Pin), the crack into R8 and its four
// Rogue pieces, back to R4 and up to the hub's upper floor. `lap` marks the splits.
export function t1Rooms(lap: (name: string) => void) {
  const w = R.w;
  // The hub's upper-floor door to R4.
  const d = HUB.doors;
  let k = -1;
  for (let i = 0; i < d.length; i += 8) if (d[i + 4] === RoomId.R4) k = i;
  walkTo(d[k]! + 22);
  door();
  expect(w.room.id).toBe(RoomId.R4);
  // Along the crawl to the arena; the Warden fight, the walker unhurt.
  walkTo(R4.wardenX + CONFIG.warden.startInPx + 60, HZ * 120);
  expect(w.warden.fightOn).toBe(true);
  lap('hub to Warden');
  w.player.iframes = 1e9;
  const mon = new Monitor();
  const wf = wardenFight(w, R.inp, AVERAGE, mon);
  R.t += Math.round(wf.s * HZ);
  expect(wf.won).toBe(true);
  expect(mon.fails).toEqual([]);
  expect([w.gains[Gain.WardenDone], w.gains[Gain.Compress]]).toEqual([1, 1]);
  lap('Warden fight');
  // The Pin lies where the Warden crumbled: walked into, owned and in hand.
  walkTo(w.pinX);
  expect(w.gains[Gain.Pin]).toBe(1);
  expect(w.player.weapon).toBe(Weapon.Pin);
  // Back along the crawl to the crack, a pellet into R8.
  const c = crackOf(R4, RoomId.R8);
  walkTo(R4.doors[c]! - 100, HZ * 120);
  pellet();
  rollTo(R4.doors[c]! + 60);
  untilRoom(RoomId.R8);
  expect(w.room.id).toBe(RoomId.R8);
  lap('Pin and R4 to R8');
  r8Loop();
  expect(w.gear.pocketsUsed()).toBe(CONFIG.rogue.pocketsT1);
  lap('R8 loop');
  // R4's door back to the hub's upper floor, Mu's door.
  expect(w.player.compressed).toBe(false);
  walkTo(R4.doors[0]! + 30, HZ * 120);
  door();
  expect([w.room.id, w.player.y]).toEqual([RoomId.Hub, HUB_UPPER_Y]);
}

// Batch 55: Mu's door needs all four power cords, which a T0-T2 kit cannot cut; these routes
// reach Mu by the warm-air skip (the rush walked). The walker lines up under the first column
// (a player does it by eye) and plays the planner's exact timing; tests/unit/skip.test.ts
// measures the timing a player needs.
let skipPlan: Hop[] | null = null;
export function ventToMu() {
  const w = R.w;
  walkTo(skipColX(0), HZ * 120);
  w.player.place(skipColX(0), w.room.floorY);
  if (skipPlan === null) skipPlan = planSkip().plan;
  const s0 = skipSteps;
  const r = runChain(w, R.inp, skipPlan, 0, 0, null);
  R.t += skipSteps - s0;
  expect(r.ok).toBe(true);
  for (let i = 0; i < 60 && w.fadeT >= 0; i++) step();
  expect(w.room.id).toBe(RoomId.R7);
}
