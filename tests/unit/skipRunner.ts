import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { HUB, RoomId, skipColBottom, skipColX } from '../../src/game/rooms';
import { World } from '../../src/game/world';

// Batch 55: the warm-air skip played as a runner would. A planner finds, for each hop from
// column i to i+1, the press timings that work (wait `s` steps at the top of column i, hold
// toward column i+1 for `k` steps, let go). A runner then plays the best plan with human
// timing error: each press and each release lands a Gaussian number of steps early or late
// (sd sigma); after a release, if he is not inside the next column, one correction tap comes
// `react` steps later (a player sees the miss and nudges back).
const SK = CONFIG.skip;
const HZ = CONFIG.loop.stepHz;

export interface Hop {
  s: number;
  k: number;
}

export function skipWorld(): { w: World; inp: Input } {
  const w = new World();
  w.gains.fill(0);
  w.gains[Gain.CableA] = 1;
  w.gains[Gain.MatriarchDone] = 1;
  w.applyGains();
  w.enter(HUB, skipColX(0));
  w.mites.pool.releaseAll();
  return { w, inp: new Input() };
}

// Steps played by the chain (the routes add them to their walk time).
export let skipSteps = 0;
function stepW(w: World, inp: Input, held: number[], moveX: number): void {
  skipSteps++;
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}

function inCol(w: World, i: number): boolean {
  const p = w.player;
  const top = skipColBottom(i) - SK.colH;
  return Math.abs(p.x - skipColX(i)) < SK.colW / 2 && p.y > top && p.y < skipColBottom(i);
}

// Rise in column i until bobbing at its top (or fail). Returns false on landing.
function riseTo(w: World, inp: Input, i: number): boolean {
  const top = skipColBottom(i) - SK.colH;
  for (let t = 0; t < HZ * 8; t++) {
    if (w.room.id !== RoomId.Hub) return true;
    if (w.player.onGround && t > 2) return false;
    stepW(w, inp, [A.Jump], 0);
    if (w.player.y < top + 3) return true;
  }
  return false;
}

// One hop from the top of column i toward column i+1. Returns true once rising inside i+1.
function hop(w: World, inp: Input, i: number, s: number, k: number, react: number, rnd: (() => number) | null): boolean {
  const dir = skipColX(i + 1) > skipColX(i) ? 1 : -1;
  for (let t = 0; t < s; t++) stepW(w, inp, [A.Jump], 0);
  for (let t = 0; t < k; t++) stepW(w, inp, [A.Jump], dir);
  let tapped = rnd === null;
  for (let t = 0; t < HZ * 3; t++) {
    if (w.room.id !== RoomId.Hub) return true;
    if (w.player.onGround) return false;
    if (inCol(w, i + 1) && w.player.vy < 0) return true;
    let mx = 0;
    if (!tapped && t === react) {
      // The correction: one tap toward the column's centre, if outside it.
      const off = skipColX(i + 1) - w.player.x;
      if (Math.abs(off) >= SK.colW / 2) mx = off > 0 ? 1 : -1;
      tapped = true;
    }
    stepW(w, inp, [A.Jump], mx);
  }
  return false;
}

// Plays the chain with the given plan. rnd null: exact; else timing error with sd sigma.
export function playSkip(plan: Hop[], sigma: number, react: number, rnd: (() => number) | null): { ok: boolean; hops: number } {
  const { w, inp } = skipWorld();
  return runChain(w, inp, plan, sigma, react, rnd);
}

// The chain on a given world, from standing in the hub under the first column.
export function runChain(w: World, inp: Input, plan: Hop[], sigma: number, react: number, rnd: (() => number) | null): { ok: boolean; hops: number } {
  stepW(w, inp, [], 0);
  stepW(w, inp, [A.Jump], 0);
  if (!riseTo(w, inp, 0)) return { ok: false, hops: 0 };
  for (let i = 0; i < SK.cols - 1; i++) {
    if (plan[i] === undefined) return { ok: false, hops: i };
    const e1 = rnd === null ? 0 : Math.round(gauss(rnd) * sigma);
    const e2 = rnd === null ? 0 : Math.round(gauss(rnd) * sigma);
    const s = Math.max(0, plan[i]!.s + e1);
    const k = Math.max(1, plan[i]!.k + e2);
    if (!hop(w, inp, i, s, k, react, rnd)) return { ok: false, hops: i };
    if (!riseTo(w, inp, i + 1)) return { ok: w.room.id === RoomId.R7, hops: i + 1 };
  }
  // Up the last column into the grille.
  for (let t = 0; t < HZ * 6 && w.room.id === RoomId.Hub && !w.player.onGround; t++) stepW(w, inp, [A.Jump], 0);
  for (let t = 0; t < HZ && w.room.id === RoomId.Hub; t++) stepW(w, inp, [], 0);
  return { ok: w.room.id === RoomId.R7, hops: SK.cols - 1 };
}

// The planner: for each hop, every (s, k) tried from the plan so far; the (s, k) with the most
// working neighbours (+-1 step each way) is chosen, as a runner settles on the safest timing.
// Returns the plan and, per hop, how many of the 9 neighbouring timings work.
export function planSkip(): { plan: Hop[]; margin: number[]; windows: number[] } {
  const plan: Hop[] = [];
  const margin: number[] = [];
  const windows: number[] = [];
  for (let i = 0; i < SK.cols - 1; i++) {
    const ok = new Map<string, boolean>();
    const S = 12;
    const K = 40;
    for (let s = 0; s < S; s++) {
      for (let k = 1; k < K; k++) {
        const r = playSkip([...plan, { s, k }], 0, 0, null);
        ok.set(`${s},${k}`, r.hops > i || r.ok);
      }
    }
    let best: Hop = { s: 0, k: 1 };
    let bestN = -1;
    let n = 0;
    for (let s = 0; s < S; s++) {
      for (let k = 1; k < K; k++) {
        if (!ok.get(`${s},${k}`)) continue;
        n++;
        let c = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (ok.get(`${s + a},${k + b}`)) c++;
        if (c > bestN) {
          bestN = c;
          best = { s, k };
        }
      }
    }
    plan.push(best);
    margin.push(bestN);
    windows.push(n);
    if (bestN < 0) break;
  }
  return { plan, margin, windows };
}

export function gauss(r: () => number): number {
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
