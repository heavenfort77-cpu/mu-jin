import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { EndState } from '../../src/game/ending';
import { Gain } from '../../src/game/gains';
import { BState, type Hairball } from '../../src/game/hairballs';
import { MuMove } from '../../src/game/muFight';
import { HUB, HUB_UPPER_Y, R1, R3, R7, RoomId } from '../../src/game/rooms';
import { World } from '../../src/game/world';
import { RepeatGate, S, setCueSink, SFX_NAMES, silentSfx } from '../../src/core/sfx';
import { trapMove } from './trapGuard';

// Batch 18: the whole T0 route, walked (no teleports): hub → R1 (Elite, Lens, cable B) →
// burrow → R3 (cable A, Matriarch, Thimble Shield, wall-jump) → climb to the hub's upper
// floor → Mu's door → R7 (Mu) → the ending → back in the hub. The bot cannot be hurt
// (fights' fairness is tested on its own); this proves the route connects and every gate
// opens in order.
const HZ = CONFIG.loop.stepHz;
const C = CONFIG.coldOpen;

let w: World;
let inp: Input;
let t = 0;
function step(held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.player.iframes = 1e9;
  w.step(inp);
  t++;
}
function idle(n: number) {
  for (let i = 0; i < n; i++) step();
}
// Walk toward x on the current floor, jumping and drifting over anything in the way and
// slashing now and then; returns when within 6 px or the room changes.
function walkTo(x: number, max = HZ * 60) {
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
    const mv = Math.abs(p.x - x) < 8 ? 0 : dir;
    step(keys, p.onGround && !keys.includes(A.Jump) ? trapMove(w, mv) : mv);
  }
}
// A solid, a brick bed or a gap ahead within 70 px.
function blocked(dir: number): boolean {
  const p = w.player;
  const r = w.room;
  const ahead = p.x + dir * 70;
  for (let i = 0; i < r.hazards.length; i += 4) if (ahead > r.hazards[i]! - 30 && ahead < r.hazards[i]! + r.hazards[i + 2]!) return true;
  for (let i = 0; i < r.solids.length; i += 4) {
    const top = r.solids[i + 1]!;
    if (top >= p.y - 1 || top + r.solids[i + 3]! <= p.y - 26) continue;
    if (ahead > r.solids[i]! && ahead < r.solids[i]! + r.solids[i + 2]!) return true;
  }
  return false;
}
function door() {
  step([A.Up]);
  idle(60);
}
// Jump, then slash at the top of the jump (plugs hang above a standing swing).
function slashAt(dir: number) {
  w.player.facing = dir;
  for (let i = 0; i < 14; i++) step([A.Jump], 0);
  w.player.facing = dir;
  step([A.Jump, A.Slash], 0);
  idle(40);
}
// Single-wall climb on `side` until standing at or above topY.
function climb(side: number, topY: number) {
  let held = false;
  for (let i = 0; i < HZ * 30; i++) {
    const p = w.player;
    if (p.onGround && p.y <= topY + 0.5 && i > 5) return;
    const keys: number[] = [];
    if ((p.onGround || p.clinging) && !held) keys.push(A.Jump);
    else if (p.vy < 0 && held) keys.push(A.Jump);
    held = keys.includes(A.Jump);
    step(keys, side);
  }
}
// A hairball boss: jump its rolls, slash it when it stops, keep away otherwise.
function hairBoss(boss: () => Hairball | null, on: () => boolean, left: number, right: number) {
  let last = -99;
  for (let i = 0; i < HZ * 400 && on(); i++) {
    const e = boss();
    if (e === null) break;
    const p = w.player;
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

describe('T0 end to end (batch 18)', () => {
  it('a walked route through every T0 room reaches the ending and back to the hub', () => {
    // Batch 25: every enemy, boss and trap the route meets is heard (through the same repeat
    // gate the player uses, on game time).
    const heard = new Uint32Array(SFX_NAMES.length);
    const gate = new RepeatGate();
    setCueSink({ play: (id) => { if (gate.allow(id, t / HZ)) heard[id]!++; } });
    w = new World();
    inp = new Input();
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
    // Mu's door, both cables cut.
    walkTo(HUB.w - 145);
    door();
    expect(w.room.id).toBe(RoomId.R7);
    // Mu: jump its dashes, hit it while it stops, until it overheats.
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
      if (mu.state === MuMove.Dash && Math.sign(-dx) === mu.dir && ad < 230) {
        if (p.onGround) held.push(A.Jump);
      } else if (mu.state === MuMove.Bump || mu.state === MuMove.Dock) {
        if (ad > C.muW / 2 + 30) mx = toward;
        else if (i - last > 20) {
          p.facing = toward;
          held.push(A.Slash);
          last = i;
        }
      } else if (ad < C.muW / 2 + 140) {
        mx = -toward;
        if (p.x < R7.muGateX + 70 || p.x > R7.w - 40) mx = toward;
      }
      if (!p.onGround && p.vy < 0) held.push(A.Jump);
      step(held, mx);
    }
    expect(w.mu.overheated).toBe(true);
    // The winning hit holds the world still for its hit stop; the win is saved after it.
    idle(20);
    expect(w.gains[Gain.MuDone]).toBe(1);
    // The ending: into the light, the one input, then the screen and back to the hub.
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
    setCueSink(silentSfx);
    for (const k of ['hitThud', 'popKill', 'tellSmall', 'tellBig', 'hairRoll', 'spitThwip', 'burstFan', 'muDashTell', 'muDash', 'muBrush', 'muClank', 'tapeSnap', 'ventGust'] as const) expect(heard[S[k]], k).toBeGreaterThan(0);
    // The Elite, the Matriarch and Mu each go down with the sigh.
    expect(heard[S.bossDown]).toBe(3);
    // The small tell never repeats faster than its gap allows.
    expect(heard[S.tellSmall]! / (t / HZ)).toBeLessThanOrEqual(1 / CONFIG.audio.sfxGapS.tellSmall!);
    console.log('T0 walked route (bot cannot be hurt): s', (t / HZ).toFixed(1), 'deaths', w.deathsTotal, 'doors', w.doorsUsed);
  });
});
