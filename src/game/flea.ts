// Static Flea (GDD 8, T3 ranged; batch 47), box prototype. It sits; when the dustball comes
// within its notice it turns to him; too close, it hops back first. Then it crouches and
// its legs glow (the tell, at least 0.4 s, a pose on its body), and it fires a spark orb in
// an arc toward him that bounces along the floor a few times. Slashing or a bolt pops an
// orb; the flea itself is soft (two needle hits). Fixed pools (rule 26).

import { CONFIG } from '../config';
import { Pool, type Pooled } from '../core/pool';
import { cueAt, S } from '../core/sfx';
import type { RoomDef } from './rooms';

const F = CONFIG.flea;
const HZ = CONFIG.loop.stepHz;

export const LState = { Idle: 0, Back: 1, Tell: 2, Rest: 3, Stagger: 4 } as const;

export class Flea implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
  dir = 1;
  hp = 0;
  state = 0;
  t = 0;
  hitBy = 0;
  onGround = true;
}
function resetFlea(f: Flea): void {
  f.x = 0;
  f.y = 0;
  f.px = 0;
  f.py = 0;
  f.vx = 0;
  f.vy = 0;
  f.dir = 1;
  f.hp = 0;
  f.state = LState.Idle;
  f.t = 0;
  f.hitBy = 0;
  f.onGround = true;
}

// A spark orb: flies in an arc, bounces on floors, turns at walls, fades after its life.
export class Orb implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
  bounces = 0;
  life = 0;
}
function resetOrb(o: Orb): void {
  o.x = 0;
  o.y = 0;
  o.px = 0;
  o.py = 0;
  o.vx = 0;
  o.vy = 0;
  o.bounces = 0;
  o.life = 0;
}

export class Fleas {
  readonly pool = new Pool<Flea>(F.pool, () => new Flea(), resetFlea);
  readonly orbs = new Pool<Orb>(F.orbPool, () => new Orb(), resetOrb);
  readonly tellSteps = Math.round(F.tellS * HZ);
  private readonly restSteps = Math.round(F.restS * HZ);
  private readonly staggerSteps = Math.round(F.staggerS * HZ);
  private readonly orbLifeSteps = Math.round(F.orbLifeS * HZ);
  // Shortest tell before a shot since reset, steps; shots; orbs popped.
  minTellSeen = 1e9;
  shots = 0;
  popped = 0;

  spawnRoom(room: RoomDef): void {
    this.pool.releaseAll();
    this.orbs.releaseAll();
    const xs = room.fleas;
    if (xs === undefined) return;
    for (let i = 0; i < xs.length; i += 2) {
      const f = this.pool.acquire();
      if (f === null) return;
      f.x = xs[i]!;
      f.y = xs[i + 1]!;
      f.px = f.x;
      f.py = f.y;
      f.hp = F.hp;
      f.t = (i / 2) * 13;
    }
  }

  // @hot
  anyTell(): boolean {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) if (a[i]!.state === LState.Tell) return true;
    return false;
  }

  step(room: RoomDef, tx: number, ty: number): void {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) this.stepOne(a[i]!, room, tx, ty);
    this.stepOrbs(room);
  }

  private stepOne(f: Flea, room: RoomDef, tx: number, ty: number): void {
    f.px = f.x;
    f.py = f.y;
    f.t++;
    const dx = tx - f.x;
    const near = Math.abs(dx) < F.noticeX && Math.abs(ty - f.y) < F.noticeY;
    if (f.state !== LState.Stagger && f.state !== LState.Back && near) f.dir = dx > 0 ? 1 : -1;
    if (f.state === LState.Idle) {
      f.vx = 0;
      if (near && f.t > 10) {
        if (Math.abs(dx) < F.keepPx && f.onGround) {
          f.vx = -f.dir * F.hopVx;
          f.vy = F.hopVy;
          f.onGround = false;
          this.go(f, LState.Back);
        } else this.go(f, LState.Tell);
      }
    } else if (f.state === LState.Back) {
      if (f.onGround && f.t > 2) this.go(f, near ? LState.Tell : LState.Idle);
    } else if (f.state === LState.Tell) {
      f.vx = 0;
      if (f.t >= this.tellSteps) {
        if (f.t < this.minTellSeen) this.minTellSeen = f.t;
        this.fire(f, tx);
        this.go(f, LState.Rest);
      }
    } else if (f.state === LState.Rest) {
      f.vx = 0;
      if (f.t >= this.restSteps) this.go(f, LState.Idle);
    } else {
      f.vx *= 0.8;
      if (f.t >= this.staggerSteps) this.go(f, LState.Rest);
    }
    this.move(f, room);
  }

  private go(f: Flea, s: number): void {
    f.state = s;
    f.t = 0;
    if (s === LState.Tell) cueAt(S.tellSmall, f.x);
  }

  // The orb leaves its head in an arc toward x, faster the farther he is (capped).
  private fire(f: Flea, tx: number): void {
    const o = this.orbs.acquire();
    if (o === null) return;
    this.shots++;
    o.x = f.x + f.dir * F.halfW;
    o.y = f.y - F.h;
    o.px = o.x;
    o.py = o.y;
    o.vx = f.dir * Math.min(F.orbSpeedMax, Math.max(F.orbSpeed, Math.abs(tx - f.x) * F.orbAimK));
    o.vy = F.orbVy;
    o.life = this.orbLifeSteps;
    cueAt(S.arcCrackle, f.x);
  }

  private stepOrbs(room: RoomDef): void {
    const a = this.orbs.active;
    for (let i = this.orbs.count - 1; i >= 0; i--) {
      const o = a[i]!;
      o.px = o.x;
      o.py = o.y;
      o.vy += F.orbGrav;
      const nx = o.x + o.vx;
      if (this.solidAt(nx, o.y - F.orbR, room)) o.vx = -o.vx;
      else o.x = nx;
      const ny = o.y + o.vy;
      const top = o.vy > 0 ? this.floorBetween(o.x, o.y, ny, room) : NaN;
      if (top === top) {
        o.y = top;
        o.vy = -o.vy * F.orbBounceK;
        o.bounces++;
        cueAt(S.orbBounce, o.x);
      } else o.y = ny;
      if (--o.life <= 0 || o.bounces > F.orbBounces || o.y > room.h + 40) this.orbs.release(o);
    }
  }

  // An orb popped by a slash or a bolt.
  pop(o: Orb): void {
    this.popped++;
    this.orbs.release(o);
  }

  // One landed hit (fleas have no armour): true when it dies.
  hurt(f: Flea, fromX: number): boolean {
    f.hp--;
    if (f.hp <= 0) {
      this.pool.release(f);
      return true;
    }
    f.vx = (f.x < fromX ? -1 : 1) * F.knockVx;
    this.go(f, LState.Stagger);
    return false;
  }

  // Falls under gravity onto solid tops; walls and room edges stop it.
  private move(f: Flea, room: RoomDef): void {
    f.vy += F.grav;
    const nx = f.x + f.vx;
    if (nx > F.halfW && nx < room.w - F.halfW && !this.solidAt(nx + Math.sign(f.vx) * F.halfW, f.y - 1, room)) f.x = nx;
    else f.vx = 0;
    const ny = f.y + f.vy;
    const top = f.vy >= 0 ? this.floorBetween(f.x, f.y, ny, room) : NaN;
    if (top === top) {
      f.y = top;
      f.vy = 0;
      f.onGround = true;
    } else {
      f.y = ny;
      f.onGround = false;
    }
  }

  // The top of a solid crossed going down from y0 to y1 at x (NaN none).
  private floorBetween(x: number, y0: number, y1: number, room: RoomDef): number {
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      const top = s[i + 1]!;
      if (x < s[i]! || x > s[i]! + s[i + 2]!) continue;
      if (y0 <= top + 0.5 && y1 >= top) return top;
    }
    return NaN;
  }

  private solidAt(x: number, y: number, room: RoomDef): boolean {
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) if (x > s[i]! && x < s[i]! + s[i + 2]! && y > s[i + 1]! && y < s[i + 1]! + s[i + 3]!) return true;
    return false;
  }
  // @hot-end
}
