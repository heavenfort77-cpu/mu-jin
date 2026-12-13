// Silverfish (GDD 8, T2 dasher; batch 39), box prototype. It wanders the floor; when the
// dustball is level with it, near and ahead of its head, it flattens and draws its tail back (the tell, at least
// 0.4 s, a pose on its body), then lunges straight along the floor. Its armoured head shrugs
// off hits from the front except while it rests after a lunge; from behind it always takes
// them (GDD 8 counter: drift over the lunge, slash its back). Fixed pool (rule 26).

import { CONFIG } from '../config';
import { Pool, type Pooled } from '../core/pool';
import { cueAt, S } from '../core/sfx';
import type { RoomDef } from './rooms';

const F = CONFIG.silverfish;
const HZ = CONFIG.loop.stepHz;

export const FState = { Walk: 0, Tell: 1, Lunge: 2, Rest: 3, Stagger: 4 } as const;

export class Fish implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  dir = 1;
  hp = 0;
  state = 0;
  t = 0;
  hitBy = 0;
}

function resetFish(f: Fish): void {
  f.x = 0;
  f.y = 0;
  f.px = 0;
  f.py = 0;
  f.vx = 0;
  f.dir = 1;
  f.hp = 0;
  f.state = FState.Walk;
  f.t = 0;
  f.hitBy = 0;
}

export class Silverfish {
  readonly pool = new Pool<Fish>(F.pool, () => new Fish(), resetFish);
  readonly tellSteps = Math.round(F.tellS * HZ);
  readonly lungeSteps = Math.round(F.lungeS * HZ);
  readonly restSteps = Math.round(F.restS * HZ);
  readonly staggerSteps = Math.round(F.staggerS * HZ);
  // Shortest tell before any lunge since reset, steps; lunges; front hits shrugged off.
  minTellSeen = 1e9;
  lunges = 0;
  glanced = 0;

  spawnRoom(room: RoomDef): void {
    this.pool.releaseAll();
    const xs = room.silverfish;
    if (xs === undefined) return;
    for (let i = 0; i < xs.length; i++) {
      const f = this.pool.acquire();
      if (f === null) return;
      f.x = xs[i]!;
      f.y = room.floorY;
      f.px = f.x;
      f.py = f.y;
      f.hp = F.hp;
      f.dir = i % 2 === 0 ? -1 : 1;
      f.t = i * 11;
    }
  }

  // @hot
  anyTell(): boolean {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) if (a[i]!.state === FState.Tell) return true;
    return false;
  }

  step(room: RoomDef, tx: number, ty: number): void {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) this.stepOne(a[i]!, room, tx, ty);
  }

  private stepOne(f: Fish, room: RoomDef, tx: number, ty: number): void {
    f.px = f.x;
    f.py = f.y;
    f.t++;
    // It sees only ahead of its head (proposal): coming up behind it is the way to its back.
    const level = Math.abs(ty - f.y) < F.levelY && Math.abs(tx - f.x) < F.noticeX && (tx - f.x) * f.dir > 0;
    if (f.state === FState.Walk) {
      f.vx = f.dir * F.walkSpeed;
      if (level && f.t > 10) this.go(f, FState.Tell);
    } else if (f.state === FState.Tell) {
      f.vx = 0;
      if (f.t >= this.tellSteps) {
        if (f.t < this.minTellSeen) this.minTellSeen = f.t;
        this.lunges++;
        this.go(f, FState.Lunge);
      }
    } else if (f.state === FState.Lunge) {
      f.vx = f.dir * F.lungeSpeed;
      if (f.t >= this.lungeSteps) this.go(f, FState.Rest);
    } else if (f.state === FState.Rest) {
      f.vx = 0;
      if (f.t >= this.restSteps) this.go(f, FState.Walk);
    } else {
      f.vx *= 0.8;
      if (f.t >= this.staggerSteps) this.go(f, FState.Rest);
    }
    this.move(f, room);
  }

  private go(f: Fish, s: number): void {
    f.state = s;
    f.t = 0;
    if (s === FState.Tell) cueAt(S.tellSmall, f.x);
    else if (s === FState.Lunge) cueAt(S.fishLunge, f.x);
  }

  // A hit from x: from the front while not resting it glances off (false, counted). True
  // when it lands; `dead` reports a kill through the return of hurt().
  lands(f: Fish, fromX: number): boolean {
    const front = (fromX - f.x) * f.dir > 0;
    if (front && f.state !== FState.Rest && f.state !== FState.Stagger) {
      this.glanced++;
      return false;
    }
    return true;
  }

  // One landed hit: true when it dies.
  hurt(f: Fish, fromX: number): boolean {
    f.hp--;
    if (f.hp <= 0) {
      this.pool.release(f);
      return true;
    }
    f.vx = (f.x < fromX ? -1 : 1) * F.knockVx;
    this.go(f, FState.Stagger);
    return false;
  }

  // Walks the floor only: turns at walls, room edges and floor ends; a lunge stops at them.
  private move(f: Fish, room: RoomDef): void {
    const nx = f.x + f.vx;
    if (!this.floorAt(nx + f.dir * F.halfW, f.y, room) || this.wallAt(nx, f.y, room)) {
      f.vx = 0;
      if (f.state === FState.Walk) f.dir = -f.dir;
      else if (f.state === FState.Lunge) this.go(f, FState.Rest);
      return;
    }
    f.x = nx;
  }

  private floorAt(x: number, y: number, room: RoomDef): boolean {
    if (x < F.halfW || x > room.w - F.halfW) return false;
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) if (x >= s[i]! && x <= s[i]! + s[i + 2]! && Math.abs(y - s[i + 1]!) < 2) return true;
    return false;
  }

  private wallAt(x: number, y: number, room: RoomDef): boolean {
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      if (y <= s[i + 1]! + 0.5 || y - F.h >= s[i + 1]! + s[i + 3]!) continue;
      if (x + F.halfW > s[i]! && x - F.halfW < s[i]! + s[i + 2]!) return true;
    }
    return false;
  }
  // @hot-end
}
