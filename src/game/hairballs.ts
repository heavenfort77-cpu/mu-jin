// Tangled Hairballs (GDD 8, T0 bruiser) and the Hairball Elite (decision 93), box prototype.
// A ball of hair that wanders, then either shivers and rolls at the dustball like a boulder,
// or rears back and spits sticky strands that slow him for a moment. The Elite also puffs up
// and sheds a ring of hair darts (Burst) when he is close, and shrinks and speeds up as it
// unravels. High knockback resistance: needle hits never move or stagger either kind. After
// a roll it is dizzy: the punish window. Per-kind numbers live in CONFIG tables; fixed pools
// (rule 26).

import { CONFIG } from '../config';
import { Pool, type Pooled } from '../core/pool';
import { cueAt, S } from '../core/sfx';
import type { RoomDef } from './rooms';

const B = CONFIG.hairball;
const E = CONFIG.elite;
const MA = CONFIG.matriarch;
const HZ = CONFIG.loop.stepHz;
// Batch 34: a rolling ball whirrs again every this many steps.
const WHIRR = Math.max(1, Math.round(CONFIG.audio.rollWhirrS * HZ));

export const BState = { Walk: 0, RollTell: 1, Roll: 2, Dizzy: 3, SpitTell: 4, Rest: 5, BurstTell: 6, ShakeTell: 7 } as const;
export const Kind = { Hairball: 0, Elite: 1, Matriarch: 2 } as const;

// The numbers each kind owns (the Elite's table has the same keys as the Hairball's).
interface KindDef {
  r: number;
  hp: number;
  walkSpeed: number;
  noticeX: number;
  noticeY: number;
  rollTellS: number;
  rollSpeed: number;
  rollMaxS: number;
  dizzyS: number;
  spitTellS: number;
  spitMinX: number;
  spitCoolS: number;
  restS: number;
  rollWisps: number;
  contactWisps: number;
  motes: number;
  spitFan: number;
  spitFanVx: number;
  shakeOn: boolean;
  shakeTellS: number;
  shakeMites: number;
  longRollS: number;
  tangleS: number;
  phase2At: number;
  burstOn: boolean;
  burstTellS: number;
  burstDarts: number;
  dartSpeed: number;
  dartWisps: number;
  unravelMinK: number;
  speedMaxK: number;
}
export const KINDS: readonly KindDef[] = [B, E, MA];

// Step counts per kind, worked out once.
class KindSteps {
  readonly rollTell: number;
  readonly spitTell: number;
  readonly burstTell: number;
  readonly rollMax: number;
  readonly dizzy: number;
  readonly rest: number;
  readonly spitCool: number;
  readonly shakeTell: number;
  readonly longRoll: number;
  readonly tangle: number;
  constructor(k: KindDef) {
    this.shakeTell = Math.round(k.shakeTellS * HZ);
    this.longRoll = Math.round(k.longRollS * HZ);
    this.tangle = Math.round(k.tangleS * HZ);
    this.rollTell = Math.round(k.rollTellS * HZ);
    this.spitTell = Math.round(k.spitTellS * HZ);
    this.burstTell = Math.round(k.burstTellS * HZ);
    this.rollMax = Math.round(k.rollMaxS * HZ);
    this.dizzy = Math.round(k.dizzyS * HZ);
    this.rest = Math.round(k.restS * HZ);
    this.spitCool = Math.round(k.spitCoolS * HZ);
  }
}
const STEPS: readonly KindSteps[] = [new KindSteps(B), new KindSteps(E), new KindSteps(MA)];

export class Hairball implements Pooled {
  alive = false;
  activeIndex = -1;
  kind = 0;
  x = 0;
  y = 0;
  px = 0;
  dir = 1;
  hp = 0;
  // Radius now (the Elite shrinks as it unravels) and speed factor now.
  r = 0;
  speedK = 1;
  state = 0;
  t = 0;
  spitCool = 0;
  // False until woken (the Elite waits for the gate); plain Hairballs start awake.
  awake = true;
  // The last move started, so the Elite alternates Burst and Roll up close.
  lastMove = 0;
  hitBy = 0;
  // Steps since the last needle hit, for the hit flash.
  flash = 99;
  // How long the current dizzy lasts, steps (longer after the Matriarch's long roll).
  dizzyFor = 0;
}

function resetBall(b: Hairball): void {
  b.kind = 0;
  b.x = 0;
  b.y = 0;
  b.px = 0;
  b.dir = 1;
  b.hp = 0;
  b.r = 0;
  b.speedK = 1;
  b.state = BState.Walk;
  b.t = 0;
  b.spitCool = 0;
  b.awake = true;
  b.lastMove = 0;
  b.hitBy = 0;
  b.flash = 99;
  b.dizzyFor = 0;
}

// A flying bit of hair: a snare strand (falls) or a Burst dart (flies straight).
export class Strand implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
  life = 0;
}

function resetStrand(s: Strand): void {
  s.x = 0;
  s.y = 0;
  s.px = 0;
  s.py = 0;
  s.vx = 0;
  s.vy = 0;
  s.life = 0;
}

export class Hairballs {
  readonly pool = new Pool<Hairball>(B.pool, () => new Hairball(), resetBall);
  readonly strands = new Pool<Strand>(B.strandPool, () => new Strand(), resetStrand);
  readonly darts = new Pool<Strand>(B.dartPool, () => new Strand(), resetStrand);
  private readonly dartLife = Math.round(E.dartLifeS * HZ);
  // Shortest tell before any roll, spit or burst since reset, steps (fairness: at least 0.4 s).
  minTellSeen = 1e9;
  rolls = 0;
  spits = 0;
  bursts = 0;
  shakes = 0;
  tangles = 0;
  // Mites a Shake dropped this step, and where (the world spawns them).
  shakeDrop = 0;
  shakeX = 0;

  spawnRoom(room: RoomDef): void {
    this.pool.releaseAll();
    this.strands.releaseAll();
    this.darts.releaseAll();
    const xs = room.hairballs;
    for (let i = 0; i < xs.length; i++) this.spawn(Kind.Hairball, xs[i]!, room.floorY);
  }

  // One ball of a kind on the floor at x; null if the pool is full (counted in pool.misses).
  spawn(kind: number, x: number, floorY: number): Hairball | null {
    const b = this.pool.acquire();
    if (b === null) return null;
    const k = KINDS[kind]!;
    b.kind = kind;
    b.x = x;
    b.px = x;
    b.y = floorY;
    b.hp = k.hp;
    b.r = k.r;
    b.dir = -1;
    b.awake = kind === Kind.Hairball;
    return b;
  }

  // @hot
  anyTell(): boolean {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) {
      const s = a[i]!.state;
      if (s === BState.RollTell || s === BState.SpitTell || s === BState.BurstTell || s === BState.ShakeTell) return true;
    }
    return false;
  }

  step(room: RoomDef, tx: number, ty: number): void {
    this.shakeDrop = 0;
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) this.stepOne(a[i]!, room, tx, ty);
    this.stepFlying(this.strands, room, CONFIG.player.gravity);
    this.stepFlying(this.darts, room, 0);
  }

  private stepFlying(pool: Pool<Strand>, room: RoomDef, g: number): void {
    const s = pool.active;
    for (let i = pool.count - 1; i >= 0; i--) {
      const o = s[i]!;
      o.px = o.x;
      o.py = o.y;
      o.vy += g;
      o.x += o.vx;
      o.y += o.vy;
      o.life--;
      if (o.y >= room.floorY || o.y < 0 || o.x < 0 || o.x > room.w || o.life === 0) pool.release(o);
    }
  }

  private stepOne(b: Hairball, room: RoomDef, tx: number, ty: number): void {
    b.px = b.x;
    b.t++;
    b.flash++;
    if (b.spitCool > 0) b.spitCool--;
    if (!b.awake) return;
    const k = KINDS[b.kind]!;
    const st = STEPS[b.kind]!;
    const dx = tx - b.x;
    const near = Math.abs(dx) < k.noticeX && Math.abs(ty - b.y) < k.noticeY;
    if (b.state === BState.Walk) {
      if (!this.roll(b, room, k.walkSpeed)) b.dir = -b.dir;
      if (near) this.choose(b, dx, ty);
    } else if (b.state === BState.RollTell || b.state === BState.SpitTell || b.state === BState.BurstTell || b.state === BState.ShakeTell) {
      this.stepTell(b, tx, ty);
    } else if (b.state === BState.Roll) {
      if (b.t > 0 && b.t % WHIRR === 0) cueAt(S.hairWhirr, b.x);
      if (!this.roll(b, room, k.rollSpeed * b.speedK) || b.t >= st.rollMax) this.endRoll(b, st);
    } else if (b.state === BState.Dizzy) {
      if (b.t >= b.dizzyFor) this.go(b, BState.Rest);
    } else if (b.t >= st.rest) {
      if (near) this.choose(b, dx, ty);
      else this.go(b, BState.Walk);
    }
  }

  // Batch 151 (owner 2026-12-23: shout "Jump" 0.5 s before an attack lands): steps until a
  // roll (in its tell or rolling) reaches x px, or -1 when it is not rolling at x.
  rollIn(b: Hairball, x: number, reach: number): number {
    if (b.state !== BState.RollTell && b.state !== BState.Roll) return -1;
    if (Math.sign(x - b.x) !== b.dir) return -1;
    const travel = Math.max(0, Math.abs(x - b.x) - b.r - reach) / (KINDS[b.kind]!.rollSpeed * b.speedK);
    return b.state === BState.RollTell ? Math.max(0, this.tellSteps(b) - b.t) + travel : travel;
  }

  // Playtest 2026-12-26: steps left of a roll's tell (0 once it rolls).
  rollWait(b: Hairball): number {
    return b.state === BState.RollTell ? Math.max(0, this.tellSteps(b) - b.t) : 0;
  }

  // Playtest 2026-12-26: where a roll (in its tell or rolling) will stop, x px; else its x.
  rollStop(b: Hairball, room: RoomDef): number {
    const x = b.x;
    const speed = KINDS[b.kind]!.rollSpeed * b.speedK;
    const max = STEPS[b.kind]!.rollMax;
    let left = b.state === BState.RollTell ? max : b.state === BState.Roll ? max - b.t : 0;
    while (left > 0 && this.roll(b, room, speed)) left--;
    const stop = b.x;
    b.x = x;
    return stop;
  }

  // Length of the ball's current tell, steps (0 when it is not in a tell); drawing uses it
  // to time the closing flash.
  tellSteps(b: Hairball): number {
    const st = STEPS[b.kind]!;
    if (b.state === BState.RollTell) return st.rollTell;
    if (b.state === BState.SpitTell) return st.spitTell;
    if (b.state === BState.BurstTell) return st.burstTell;
    if (b.state === BState.ShakeTell) return st.shakeTell;
    return 0;
  }

  // A tell ends in its move; the tell's length is checked for fairness.
  private stepTell(b: Hairball, tx: number, ty: number): void {
    const need = this.tellSteps(b);
    if (b.t < need) return;
    if (b.t < this.minTellSeen) this.minTellSeen = b.t;
    if (b.state === BState.RollTell) {
      this.rolls++;
      this.go(b, BState.Roll);
      return;
    }
    if (b.state === BState.SpitTell) this.spit(b, tx, ty);
    else if (b.state === BState.ShakeTell) this.shake(b);
    else this.burst(b);
    this.go(b, BState.Rest);
  }

  // After a roll: dizzy, or tangled in her own hair after a long one (the Matriarch's
  // window to punish or heal, decision 71).
  private endRoll(b: Hairball, st: KindSteps): void {
    const long = b.t >= st.longRoll;
    b.dizzyFor = long ? st.tangle : st.dizzy;
    if (long) this.tangles++;
    this.go(b, BState.Dizzy);
  }

  // The Shake: she shakes Dust Mites out of her hair (the world spawns them at shakeX).
  private shake(b: Hairball): void {
    this.shakeDrop = KINDS[b.kind]!.shakeMites;
    this.shakeX = b.x;
    this.shakes++;
  }

  // Phase 2 (decision 70): from phase2At of her health left.
  phase2(b: Hairball): boolean {
    const k = KINDS[b.kind]!;
    return b.hp <= k.hp * k.phase2At;
  }

  // Far and ready: spit. Close: the Elite alternates Burst and Roll. Otherwise: roll.
  // The direction is locked when the tell starts.
  private choose(b: Hairball, dx: number, ty: number): void {
    const k = KINDS[b.kind]!;
    b.dir = dx < 0 ? -1 : 1;
    let next: number = BState.RollTell;
    const close = Math.abs(dx) < k.spitMinX;
    // Batch 116 (no permanent safe spot): a dustball up above the ball, on a platform, is
    // spat at whatever the distance (a roll cannot reach him there).
    const high = b.y - ty > 2 * b.r + B.highPx;
    if ((!close || high) && b.spitCool === 0) next = BState.SpitTell;
    else if (close && k.burstOn && b.lastMove !== BState.BurstTell) next = BState.BurstTell;
    else if (close && k.shakeOn && this.phase2(b) && b.lastMove !== BState.ShakeTell) next = BState.ShakeTell;
    b.lastMove = next;
    this.go(b, next);
  }

  // Strands aimed to reach the dustball's core where he stands (tx, feet ty) when the tell
  // ends; the Elite's fan adds neighbours a little shorter and longer.
  private spit(b: Hairball, tx: number, ty: number): void {
    cueAt(S.spitThwip, b.x);
    const k = KINDS[b.kind]!;
    b.spitCool = STEPS[b.kind]!.spitCool;
    const y0 = b.y - b.r * B.strandLaunchK;
    // Flight time from the launch height to the core's height, then the across speed.
    const g = CONFIG.player.gravity;
    const h = ty - CONFIG.player.bodyH / 2 - y0;
    const disc = B.strandVy * B.strandVy + 2 * g * h;
    // Batch 116: a target the usual arc cannot reach (up on a platform) gets a high arc whose
    // apex is B.strandApexPx over it.
    let vy: number = B.strandVy;
    let tFlight = (-B.strandVy + Math.sqrt(disc > 0 ? disc : 0)) / g;
    if (disc <= 0 || h < 0) {
      const apex = Math.min(y0, y0 + h) - B.strandApexPx;
      vy = -Math.sqrt(2 * g * (y0 - apex));
      tFlight = -vy / g + Math.sqrt((2 * (y0 + h - apex)) / g);
    }
    const vx = (tx - b.x) / tFlight;
    const mid = (k.spitFan - 1) / 2;
    for (let i = 0; i < k.spitFan; i++) {
      const o = this.strands.acquire();
      if (o === null) return;
      o.x = b.x;
      o.y = y0;
      o.px = o.x;
      o.py = o.y;
      o.vx = vx + (i - mid) * k.spitFanVx;
      o.vy = vy;
      o.life = -1;
    }
    this.spits++;
  }

  // A ring of hair darts from the ball's centre, offset so one grazes low on each side.
  private burst(b: Hairball): void {
    cueAt(S.burstFan, b.x);
    const k = KINDS[b.kind]!;
    const cy = b.y - b.r;
    const step = (Math.PI * 2) / k.burstDarts;
    for (let i = 0; i < k.burstDarts; i++) {
      const o = this.darts.acquire();
      if (o === null) return;
      const ang = E.dartOffset + i * step;
      o.x = b.x;
      o.y = cy;
      o.px = o.x;
      o.py = o.y;
      o.vx = Math.cos(ang) * k.dartSpeed;
      o.vy = Math.sin(ang) * k.dartSpeed;
      o.life = this.dartLife;
    }
    this.bursts++;
  }

  private go(b: Hairball, s: number): void {
    b.state = s;
    b.t = 0;
    const boss = b.kind !== Kind.Hairball;
    if (s === BState.BurstTell || s === BState.ShakeTell || (boss && (s === BState.RollTell || s === BState.SpitTell))) cueAt(S.tellBig, b.x);
    else if (s === BState.RollTell || s === BState.SpitTell) cueAt(S.tellSmall, b.x);
    else if (s === BState.Roll) cueAt(S.hairRoll, b.x);
  }

  // Moves along the floor; false when a wall, a brick bed or the room edge stops it.
  private roll(b: Hairball, room: RoomDef, speed: number): boolean {
    const nx = b.x + b.dir * speed;
    const lead = nx + b.dir * b.r;
    if (lead < 0 || lead > room.w) return false;
    const h = room.hazards;
    for (let i = 0; i < h.length; i += 4) {
      if (lead > h[i]! && lead < h[i]! + h[i + 2]!) return false;
    }
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      // Skip the floor it stands on (a solid whose top is at its feet, within half a pixel).
      if (s[i + 1]! >= b.y - 0.5) continue;
      if (s[i + 1]! + s[i + 3]! <= b.y - 2 * b.r) continue;
      if (lead > s[i]! && lead < s[i]! + s[i + 2]!) return false;
    }
    b.x = nx;
    return true;
  }

  // Needle hit: no knockback, no stagger (high knockback resistance). The Elite shrinks and
  // speeds up as it unravels. True when it unravels.
  hit(b: Hairball): boolean {
    const k = KINDS[b.kind]!;
    b.hp--;
    b.flash = 0;
    if (b.hp <= 0) {
      this.pool.release(b);
      return true;
    }
    const left = b.hp / k.hp;
    b.r = k.r * (k.unravelMinK + (1 - k.unravelMinK) * left);
    b.speedK = 1 + (k.speedMaxK - 1) * (1 - left);
    return false;
  }

  // The Elite wakes when the gate closes.
  wake(b: Hairball): void {
    b.awake = true;
    this.go(b, BState.Rest);
  }
  // @hot-end
}
