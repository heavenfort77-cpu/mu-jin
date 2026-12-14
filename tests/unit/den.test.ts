import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { BState } from '../../src/game/hairballs';
import { R3 } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { BOW_LEAD, bigRoll } from './bots';

// Batch 14: the Tangled Matriarch (GDD 8, decisions 66-72).
const P = CONFIG.player;
const MA = CONFIG.matriarch;
const HZ = CONFIG.loop.stepHz;
const GATE = R3.denX;
const WALL = R3.w - 80;

function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}
function inDen() {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enter(R3, R3.nestX);
  w.mites.pool.releaseAll();
  const inp = new Input();
  for (let i = 0; i < 400 && !w.den.fightOn; i++) step(w, inp, [], 1);
  return { w, inp };
}

// Needle bot: keeps its distance, jumps and drifts over rolls, backs off from a Shake,
// slashes her while dizzy or tangled and any mite in reach, heals when low and safe.
function fight(w: World, inp: Input, maxS = 300, bold = false) {
  let t = 0;
  let lastSlash = -99;
  for (t = 0; t < HZ * maxS && w.den.fightOn && w.player.deaths === 0; t++) {
    const p = w.player;
    const e = w.den.boss!;
    const dx = e.x - p.x;
    const ad = Math.abs(dx);
    const held: number[] = [];
    let mx = 0;
    const toward = dx > 0 ? 1 : -1;
    let mite = -1;
    const ms = w.mites.pool.active;
    for (let i = 0; i < w.mites.pool.count; i++) if (Math.abs(ms[i]!.x - p.x) < 70) mite = i;
    const opening = e.state === BState.Dizzy || (e.state === BState.Rest && ad < 150) || (bold && (e.state === BState.Rest || e.state === BState.Walk));
    // Batch 115: a roll that has passed him no longer stops him slashing mites.
    const coming = -dx * e.dir > -(e.r + 15);
    if (mite >= 0 && !(coming && (e.state === BState.Roll || e.state === BState.RollTell))) {
      p.facing = ms[mite]!.x > p.x ? 1 : -1;
      if (t - lastSlash > 20) {
        held.push(A.Slash);
        lastSlash = t;
      }
    } else if (opening && !p.onGround && ad < e.r + 20 && bigRoll(e.r)) {
      // Batch 115: above a stopped giant ball: steer off it, never land on it.
      mx = -toward;
    } else if (opening) {
      mx = ad > e.r + 30 ? toward : 0;
      if (ad < e.r + 60 && t - lastSlash > 20) {
        held.push(A.Slash);
        lastSlash = t;
      }
    } else if (e.state === BState.RollTell && Math.sign(-dx) === e.dir && bigRoll(e.r)) {
      // Batch 115: jump late in the tell and ride the bow wave over her.
      if (p.onGround && Math.round(CONFIG.matriarch.rollTellS * HZ) - e.t <= BOW_LEAD) held.push(A.Jump);
    } else if (e.state === BState.Roll && Math.sign(-dx) === e.dir) {
      if (p.onGround && ad < (bigRoll(e.r) ? e.r + 240 : 160)) held.push(A.Jump);
    } else if (e.state === BState.Roll) {
      mx = toward;
    } else if (e.state === BState.ShakeTell || ad < 180) {
      mx = -toward;
      if (p.x < GATE + 80 || p.x > WALL - 60) mx = toward;
    } else if (e.state === BState.SpitTell) {
      mx = p.x > (GATE + WALL) / 2 ? -1 : 1;
    }
    // Batch 115: hold Jump over a roll only while it is still coming at him.
    if (!p.onGround && (p.vy < 0 || (e.state === BState.Roll && (coming || !bigRoll(e.r))) || (bigRoll(e.r) && e.state === BState.RollTell && coming))) held.push(A.Jump);
    if (p.wisps <= 8 && p.dust >= P.healCost && (e.state === BState.Dizzy || ad > 320) && p.onGround && mite < 0) {
      held.length = 0;
      held.push(A.Heal);
      mx = 0;
    }
    step(w, inp, held, mx);
  }
  return t;
}

describe('the Tangled Matriarch (batch 14, decisions 66-72)', () => {
  it('walking in shuts the gate and wakes her; the gate holds', () => {
    const { w, inp } = inDen();
    expect(w.den.fightOn).toBe(true);
    expect(w.den.boss!.awake).toBe(true);
    for (let i = 0; i < 240; i++) step(w, inp, [], -1);
    expect(w.player.x).toBeGreaterThanOrEqual(GATE + CONFIG.eliteArena.gateW);
  });

  it('a Needle bot beats her: every tell at least 0.4 s, phase 2 Shakes, a self-tangle, then Static Cling and the Thimble Shield', () => {
    const { w, inp } = inDen();
    const keys: string[] = [];
    w.onGain = (k) => keys.push(k);
    const t = fight(w, inp);
    const p = w.player;
    const hb = w.hairballs;
    console.log('matriarch fight: s', (t / HZ).toFixed(1), 'rolls', hb.rolls, 'spits', hb.spits, 'shakes', hb.shakes, 'tangles', hb.tangles,
      'kills', w.kills, 'hurts', p.hurts, 'heals', p.heals, 'wisps', p.wisps, 'deaths', p.deaths);
    expect(p.deaths, 'deaths').toBe(0);
    expect(w.den.done).toBe(true);
    expect(hb.minTellSeen / HZ, 'shortest tell s').toBeGreaterThanOrEqual(0.4);
    expect(hb.rolls).toBeGreaterThan(0);
    expect(hb.spits).toBeGreaterThan(0);
    expect(hb.shakes, 'phase 2 Shakes').toBeGreaterThan(0);
    expect(hb.tangles, 'self-tangles').toBeGreaterThan(0);
    expect(hb.pool.misses + hb.strands.misses + w.mites.pool.misses, 'pool misses').toBe(0);
    expect(w.gains[Gain.Cling]).toBe(1);
    expect(w.player.cling).toBe(true);
    expect(w.arena.cardKey).toBe('card.cling');
    expect(R3.solids[R3.gateSolid * 4]).toBeLessThan(0);
    const sx = w.den.shieldX;
    expect(sx).toBeGreaterThan(GATE);
    for (let i = 0; i < 900 && !w.den.shieldOwned; i++) step(w, inp, [], w.player.x < sx ? 1 : -1);
    expect(w.gains[Gain.Shield]).toBe(1);
    expect(w.arena.cardKey).toBe('card.shield');
    expect(keys).toEqual(['matriarchDone', 'cling', 'shield']);
  });

  it('a bold bot also wins; she gets smaller and faster but never past 1.4x', () => {
    const { w, inp } = inDen();
    let maxK = 1;
    let minR = 999;
    const orig = w.step.bind(w);
    w.step = (i: Input) => {
      orig(i);
      const b = w.den.boss;
      if (b !== null) {
        maxK = Math.max(maxK, b.speedK);
        minR = Math.min(minR, b.r);
      }
    };
    const t = fight(w, inp, 300, true);
    console.log('matriarch fight bold: s', (t / HZ).toFixed(1), 'hurts', w.player.hurts, 'deaths', w.player.deaths);
    expect(w.player.deaths).toBe(0);
    expect(w.den.done).toBe(true);
    expect(maxK).toBeLessThanOrEqual(1.4);
    expect(minR).toBeLessThan(MA.r);
  });

  it('a death inside resets her and leaves the Remnant outside the gate', () => {
    const { w, inp } = inDen();
    // Respawn at the Den's nest, as after resting there.
    w.enterAtNest(R3.id);
    w.mites.pool.releaseAll();
    for (let i = 0; i < 400 && !w.den.fightOn; i++) step(w, inp, [], 1);
    w.den.boss!.hp = 5;
    w.player.wisps = 1;
    w.player.iframes = 0;
    w.player.hurt(4, w.player.x + 10);
    for (let i = 0; i < 400 && w.fadeT !== -1 || i < 5; i++) step(w, inp);
    for (let i = 0; i < 200; i++) step(w, inp);
    expect(w.remnantX).toBe(GATE - CONFIG.den.remnantOutPx);
    expect(w.den.fightOn).toBe(false);
    expect(w.den.boss!.hp).toBe(MA.hp);
  });
});
