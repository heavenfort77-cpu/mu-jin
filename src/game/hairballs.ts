// Tangled Hairballs (GDD 8, T0 bruiser), box prototype. A ball of hair that wanders, then
// either shivers and rolls at the dustball like a boulder, or rears back and spits a sticky
// strand that slows him for a moment. High knockback resistance: needle hits never move or
// stagger it. After a roll it is dizzy: the punish window. Fixed pools (rule 26).

import { CONFIG } from '../config';
import { Pool, type Pooled } from '../core/pool';
import type { RoomDef } from './rooms';

const B = CONFIG.hairball;
const HZ = CONFIG.loop.stepHz;

export const BState = { Walk: 0, RollTell: 1, Roll: 2, Dizzy: 3, SpitTell: 4, Rest: 5 } as const;

export class Hairball implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  dir = 1;
  hp = 0;
  state = 0;
  t = 0;
  spitCool = 0;
  hitBy = 0;
  // Steps since the last needle hit, for the hit flash.
  flash = 99;
}

function resetBall(b: Hairball): void {
  b.x = 0;
  b.y = 0;
  b.px = 0;
  b.dir = 1;
  b.hp = 0;
  b.state = BState.Walk;
  b.t = 0;
  b.spitCool = 0;
  b.hitBy = 0;
  b.flash = 99;
}

export class Strand implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
}

function resetStrand(s: Strand): void {
  s.x = 0;
  s.y = 0;
  s.px = 0;
  s.py = 0;
  s.vx = 0;
  s.vy = 0;
}

export class Hairballs {
  readonly pool = new Pool<Hairball>(B.pool, () => new Hairball(), resetBall);
  readonly strands = new Pool<Strand>(B.strandPool, () => new Strand(), resetStrand);
  readonly rollTellSteps = Math.round(B.rollTellS * HZ);
  readonly spitTellSteps = Math.round(B.spitTellS * HZ);
  readonly rollMaxSteps = Math.round(B.rollMaxS * HZ);
  readonly dizzySteps = Math.round(B.dizzyS * HZ);
  readonly restSteps = Math.round(B.restS * HZ);
  readonly spitCoolSteps = Math.round(B.spitCoolS * HZ);
  // Shortest tell before any roll or spit since reset, steps (fairness: at least 0.4 s).
  minTellSeen = 1e9;
  rolls = 0;
  spits = 0;

  spawnRoom(room: RoomDef): void {
    this.pool.releaseAll();
    this.strands.releaseAll();
    const xs = room.hairballs;
    for (let i = 0; i < xs.length; i++) {
      const b = this.pool.acquire();
      if (b === null) return;
      b.x = xs[i]!;
      b.px = b.x;
      b.y = room.floorY;
      b.hp = B.hp;
      b.dir = -1;
    }
  }

  // @hot
  anyTell(): boolean {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) {
      const s = a[i]!.state;
      if (s === BState.RollTell || s === BState.SpitTell) return true;
    }
    return false;
  }

  step(room: RoomDef, tx: number, ty: number): void {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) this.stepOne(a[i]!, room, tx, ty);
    const s = this.strands.active;
    for (let i = this.strands.count - 1; i >= 0; i--) {
      const o = s[i]!;
      o.px = o.x;
      o.py = o.y;
      o.vy += CONFIG.player.gravity;
      o.x += o.vx;
      o.y += o.vy;
      if (o.y >= room.floorY || o.x < 0 || o.x > room.w) this.strands.release(o);
    }
  }

  private stepOne(b: Hairball, room: RoomDef, tx: number, ty: number): void {
    b.px = b.x;
    b.t++;
    b.flash++;
    if (b.spitCool > 0) b.spitCool--;
    const dx = tx - b.x;
    const near = Math.abs(dx) < B.noticeX && Math.abs(ty - b.y) < B.noticeY;
    if (b.state === BState.Walk) {
      if (!this.roll(b, room, B.walkSpeed)) b.dir = -b.dir;
      if (near) this.choose(b, dx);
    } else if (b.state === BState.RollTell || b.state === BState.SpitTell) {
      const need = b.state === BState.RollTell ? this.rollTellSteps : this.spitTellSteps;
      if (b.t >= need) {
        if (b.t < this.minTellSeen) this.minTellSeen = b.t;
        if (b.state === BState.RollTell) {
          this.rolls++;
          this.go(b, BState.Roll);
        } else {
          this.spit(b, tx, ty);
          this.go(b, BState.Rest);
        }
      }
    } else if (b.state === BState.Roll) {
      if (!this.roll(b, room, B.rollSpeed) || b.t >= this.rollMaxSteps) this.go(b, BState.Dizzy);
    } else if (b.state === BState.Dizzy) {
      if (b.t >= this.dizzySteps) this.go(b, BState.Rest);
    } else if (b.t >= this.restSteps) {
      if (near) this.choose(b, dx);
      else this.go(b, BState.Walk);
    }
  }

  // Far and ready: spit. Otherwise: roll. The direction is locked when the tell starts.
  private choose(b: Hairball, dx: number): void {
    b.dir = dx < 0 ? -1 : 1;
    if (Math.abs(dx) >= B.spitMinX && b.spitCool === 0) this.go(b, BState.SpitTell);
    else this.go(b, BState.RollTell);
  }

  // Aimed to reach the dustball's core where he stands (tx, feet ty) when the tell ends.
  private spit(b: Hairball, tx: number, ty: number): void {
    const o = this.strands.acquire();
    b.spitCool = this.spitCoolSteps;
    if (o === null) return;
    this.spits++;
    o.x = b.x;
    o.y = b.y - B.r * B.strandLaunchK;
    o.px = o.x;
    o.py = o.y;
    // Flight time to the floor from the launch height, then the across speed to land on tx.
    const g = CONFIG.player.gravity;
    const h = ty - CONFIG.player.bodyH / 2 - o.y;
    const disc = B.strandVy * B.strandVy + 2 * g * h;
    const tFlight = (-B.strandVy + Math.sqrt(disc > 0 ? disc : 0)) / g;
    o.vx = (tx - o.x) / tFlight;
    o.vy = B.strandVy;
  }

  private go(b: Hairball, s: number): void {
    b.state = s;
    b.t = 0;
  }

  // Moves along the floor; false when a wall, a brick bed or the room edge stops it.
  private roll(b: Hairball, room: RoomDef, speed: number): boolean {
    const nx = b.x + b.dir * speed;
    const lead = nx + b.dir * B.r;
    if (lead < 0 || lead > room.w) return false;
    const h = room.hazards;
    for (let i = 0; i < h.length; i += 4) {
      if (lead > h[i]! && lead < h[i]! + h[i + 2]!) return false;
    }
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      // Skip the floor it stands on (a solid whose top is at its feet, within half a pixel).
      if (s[i + 1]! >= b.y - 0.5) continue;
      if (s[i + 1]! + s[i + 3]! <= b.y - 2 * B.r) continue;
      if (lead > s[i]! && lead < s[i]! + s[i + 2]!) return false;
    }
    b.x = nx;
    return true;
  }

  // Needle hit: no knockback, no stagger (high knockback resistance). True when it unravels.
  hit(b: Hairball): boolean {
    b.hp--;
    b.flash = 0;
    if (b.hp <= 0) {
      this.pool.release(b);
      return true;
    }
    return false;
  }
  // @hot-end
}
