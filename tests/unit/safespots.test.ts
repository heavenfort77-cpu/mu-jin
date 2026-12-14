// Batch 116 (owner 2026-12-14: "platform cannot be permanent safe spot"; "minimise exploit of
// loop hole"): the exploit hunter's first sweep, after the Walk Monster idea (cover every
// spot, not one route). For each big-boss arena and phase, a camper stands still on every
// standable spot of every surface in the arena; the boss must hit it within LIMIT_S of game
// time. A spot that is never hit is a loophole. Batch 132: all 0 (with a hopping camper and
// Mu's deck and lips), so it is a check now (about 4 s); SAFESPOT_LOG=<file> writes the lines.
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { liveSolid } from '../../src/game/felt';
import { Gain } from '../../src/game/gains';
import { R1, R3, R4, R6, R6_ARENA_X, R7, type RoomDef } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { inMuFight, inR4, step, walkIn } from './bots';

const HZ = CONFIG.loop.stepHz;
const P = CONFIG.player;
// A camper must be hit within this long (proposal), s of game time.
const LIMIT_S = 45;
// Spot spacing along each surface, px (about one dustball).
const STEP_PX = 24;

type Fight = { w: World; inp: Input; on: () => boolean };
type Arena = { name: string; make: () => Fight; left: number; right: number; room: RoomDef; phase?: (w: World) => void };

function elite(): Fight {
  const w = new World();
  w.gains.fill(0);
  w.enter(R1, R1.nestX);
  w.mites.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 900 && !w.arena.fightOn; i++) step(w, inp, [], 1);
  return { w, inp, on: () => w.arena.fightOn };
}
function matriarch(): Fight {
  const w = new World();
  w.gains.fill(0);
  w.enter(R3, R3.nestX);
  w.mites.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 400 && !w.den.fightOn; i++) step(w, inp, [], 1);
  return { w, inp, on: () => w.den.fightOn };
}
function warden(): Fight {
  const { w, inp } = inR4();
  walkIn(w, inp);
  return { w, inp, on: () => w.warden.fightOn };
}
function prism(): Fight {
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.Cling] = 1;
  w.gains[Gain.WardenDone] = 1;
  w.applyGains();
  w.enter(R6, R6_ARENA_X - 100);
  w.fish.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 300 && !w.prism.fightOn; i++) step(w, inp, [], 1);
  return { w, inp, on: () => w.prism.fightOn };
}
function mu(): Fight {
  const { w, inp } = inMuFight(true, -1, true);
  return { w, inp, on: () => w.mu.on };
}

// Standable spots: the top of every fixed solid inside the arena, where the dustball's body
// fits clear of every other solid.
function spots(room: RoomDef, left: number, right: number): [number, number][] {
  const s = room.solids;
  const out: [number, number][] = [];
  const hw = P.bodyHalfW;
  const clear = (x: number, y: number, self: number) => {
    for (let k = 0; k < s.length; k += 4) {
      if (k === self || s[k]! < -9999) continue;
      if (x + hw > s[k]! && x - hw < s[k]! + s[k + 2]! && y > s[k + 1]! && y - 26 < s[k + 1]! + s[k + 3]!) return false;
    }
    return true;
  };
  for (let k = 0; k < s.length; k += 4) {
    if (liveSolid(room, k / 4) || s[k]! < -9999) continue;
    const top = s[k + 1]!;
    const a = Math.max(left, s[k]!) + hw + 1;
    const b = Math.min(right, s[k]! + s[k + 2]!) - hw - 1;
    for (let x = a; x <= b; x += STEP_PX) if (clear(x, top, k)) out.push([x, top]);
  }
  return out;
}

// Seconds until the camper at (x, y) is first hit or forced off the spot (tugged, shoved,
// carried more than MOVED_PX: a spot he cannot keep is not safe), or Infinity.
// Batch 132: jump: the camper hops in place (a jump each time he lands; his feet may leave
// the spot upward). deck: (x, y) is an offset from Mu's middle and its deck or lip height,
// and the spot moves with Mu (being carried is keeping it; leaving Mu is not).
const MOVED_PX = 30;
const CO = CONFIG.coldOpen;
function camp(a: Arena, x: number, y: number, jump = false, deck = false): number {
  const f = a.make();
  if (!f.on()) return -1;
  if (a.phase) a.phase(f.w);
  const p = f.w.player;
  const mu = f.w.mu;
  p.place(deck ? mu.x + x : x, y);
  p.iframes = 0;
  const h = p.hurts;
  let up = 0;
  for (let t = 0; t < LIMIT_S * HZ; t++) {
    const hop = jump && p.onGround && up === 0;
    up = hop ? 1 : p.onGround ? 0 : up;
    step(f.w, f.inp, hop ? [A.Jump] : [], 0);
    if (p.hurts > h || p.deaths > 0) return t / HZ;
    const sx = deck ? mu.x + x : x;
    const off = jump ? p.y - y > MOVED_PX : Math.abs(p.y - y) > MOVED_PX;
    if (Math.abs(p.x - sx) > MOVED_PX || off) return t / HZ;
    if (!f.on()) return -2;
  }
  return Infinity;
}

// Batch 132: Mu's own surfaces: its deck every STEP_PX and the middle of each lip, as
// offsets from its middle (the deck and lips are live solids, so spots() skips them).
function muSpots(room: RoomDef): [number, number][] {
  const out: [number, number][] = [];
  const hw = P.bodyHalfW;
  const half = CO.muW / 2 - hw - 1;
  for (let x = -half; x <= half; x += STEP_PX) out.push([x, room.floorY - CO.muH]);
  const lip = CO.muW / 2 + CO.lipW / 2;
  out.push([-lip, room.floorY - CO.lipH], [lip, room.floorY - CO.lipH]);
  return out;
}

const muPhase = (n: number) => (w: World) => {
  w.mu.toPhase(n);
};
const ARENAS: Arena[] = [
  { name: 'Elite', make: elite, left: R1.arenaX + CONFIG.eliteArena.gateW, right: R1.w, room: R1 },
  { name: 'Matriarch p1', make: matriarch, left: R3.denX + CONFIG.eliteArena.gateW, right: R3.w, room: R3 },
  { name: 'Matriarch p2', make: matriarch, left: R3.denX + CONFIG.eliteArena.gateW, right: R3.w, room: R3, phase: (w) => { w.den.boss!.hp = Math.floor(CONFIG.matriarch.hp * CONFIG.matriarch.phase2At) - 1; } },
  { name: 'Warden', make: warden, left: R4.wardenX + CONFIG.eliteArena.gateW, right: R4.w, room: R4 },
  { name: 'Prism', make: prism, left: R6_ARENA_X, right: R6.prismExitX ?? R6.w, room: R6 },
  { name: 'Mu p1', make: mu, left: R7.muGateX + CONFIG.eliteArena.gateW, right: R7.w - CONFIG.mu.legPx, room: R7 },
  { name: 'Mu p2', make: mu, left: R7.muGateX + CONFIG.eliteArena.gateW, right: R7.w - CONFIG.mu.legPx, room: R7, phase: muPhase(2) },
  { name: 'Mu p3', make: mu, left: R7.muGateX + CONFIG.eliteArena.gateW, right: R7.w - CONFIG.mu.legPx, room: R7, phase: muPhase(3) },
  { name: 'Mu p4', make: mu, left: R7.muGateX + CONFIG.eliteArena.gateW, right: R7.w - CONFIG.mu.legPx, room: R7, phase: muPhase(4) },
];

describe('exploit hunter: no permanent safe spot (batches 116, 132)', () => {
  for (const a of ARENAS) {
    it(a.name, () => {
      const list = spots(a.room, a.left, a.right);
      const deck = a.name.startsWith('Mu') ? muSpots(a.room) : [];
      // Batch 132: every spot with a standing and a hopping camper; Mu's deck and lips too.
      const runs: [string, [number, number][], boolean, boolean][] = [
        ['stand', list, false, false], ['hop', list, true, false],
        ['deck stand', deck, false, true], ['deck hop', deck, true, true],
      ];
      let total = 0;
      for (const [mode, l, jump, onMu] of runs) {
        if (l.length === 0) continue;
        const safe: string[] = [];
        let worst = 0;
        for (const [x, y] of l) {
          const t = camp(a, x, y, jump, onMu);
          if (t === Infinity) safe.push(`${x.toFixed(0)},${(a.room.floorY - y).toFixed(0)}up`);
          else if (t > worst) worst = t;
        }
        total += safe.length;
        const line = `SAFESPOT ${a.name} ${mode}: ${l.length} spots, ${safe.length} never hit in ${LIMIT_S} s; slowest hit ${worst.toFixed(1)} s${safe.length ? ' | safe: ' + safe.join(' ') : ''}`;
        console.log(line);
        if (process.env.SAFESPOT_LOG) appendFileSync(process.env.SAFESPOT_LOG, line + '\n');
      }
      expect(list.length).toBeGreaterThan(0);
      expect(total).toBe(0);
    }, 600000);
  }
});
