// Roach Sentinel (GDD 8, T3 armoured; batch 48), box prototype. It patrols the floor and
// sees ahead. Its shell turns every hit from the front except while it rests after a slam;
// its back is always open, and it turns slowly to face him behind it (that turn is the
// window). Ahead and near: it rears up and spreads its wings (the tell, at least 0.4 s, a
// pose on its body), then slams: a hit right in front, and a gust that shoves him away along
// the floor and the air above it, toward whatever lies behind him. A pellet (Compress) is too
// heavy to shove. Fixed pool (rule 26).

import { CONFIG } from '../config';
import { Pool, type Pooled } from '../core/pool';
import { cueAt, S } from '../core/sfx';
import type { RoomDef } from './rooms';

const R = CONFIG.roach;
const HZ = CONFIG.loop.stepHz;

export const RState = { Walk: 0, Turn: 1, Tell: 2, Slam: 3, Rest: 4, Stagger: 5 } as const;

export class Roach implements Pooled {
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
function resetRoach(r: Roach): void {
  r.x = 0;
  r.y = 0;
  r.px = 0;
  r.py = 0;
  r.vx = 0;
  r.dir = 1;
  r.hp = 0;
  r.state = RState.Walk;
  r.t = 0;
  r.hitBy = 0;
}

export class Roaches {
  readonly pool = new Pool<Roach>(R.pool, () => new Roach(), resetRoach);
  readonly tellSteps = Math.round(R.tellS * HZ);
  readonly slamSteps = Math.round(R.slamS * HZ);
  private readonly turnSteps = Math.round(R.turnS * HZ);
  private readonly restSteps = Math.round(R.restS * HZ);
  private readonly staggerSteps = Math.round(R.staggerS * HZ);
  // Shortest tell before a slam since reset, steps; slams; front hits turned; gust steps
  // that moved him.
  minTellSeen = 1e9;
  slams = 0;
  glanced = 0;
  gusted = 0;

  spawnRoom(room: RoomDef): void {
    this.pool.releaseAll();
    const xs = room.roaches;
    if (xs === undefined) return;
    for (let i = 0; i < xs.length; i++) this.spawnAt(xs[i]!, room.floorY, i % 2 === 0 ? -1 : 1);
  }

  // One more at x on the floor (the Mu fight's helpers, batch 51); null when the pool is full.
  spawnAt(x: number, floorY: number, dir: number): Roach | null {
    const r = this.pool.acquire();
    if (r === null) return null;
    r.x = x;
    r.y = floorY;
    r.px = x;
    r.py = floorY;
    r.hp = R.hp;
    r.dir = dir;
    return r;
  }

  // @hot
  anyTell(): boolean {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) if (a[i]!.state === RState.Tell) return true;
    return false;
  }

  step(room: RoomDef, tx: number, ty: number): void {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) this.stepOne(a[i]!, room, tx, ty);
  }

  private stepOne(r: Roach, room: RoomDef, tx: number, ty: number): void {
    r.px = r.x;
    r.py = r.y;
    r.t++;
    const dx = tx - r.x;
    const level = Math.abs(ty - r.y) < R.levelY;
    const ahead = dx * r.dir > 0;
    if (r.state === RState.Walk) {
      r.vx = r.dir * R.walkSpeed;
      if (level && ahead && Math.abs(dx) < R.noticeX && r.t > 10) this.go(r, RState.Tell);
      else if (level && !ahead && Math.abs(dx) < R.behindX) this.go(r, RState.Turn);
    } else if (r.state === RState.Turn) {
      r.vx = 0;
      if (r.t >= this.turnSteps) {
        r.dir = -r.dir;
        this.go(r, RState.Walk);
      }
    } else if (r.state === RState.Tell) {
      r.vx = 0;
      if (r.t >= this.tellSteps) {
        if (r.t < this.minTellSeen) this.minTellSeen = r.t;
        this.slams++;
        this.go(r, RState.Slam);
      }
    } else if (r.state === RState.Slam) {
      r.vx = 0;
      if (r.t >= this.slamSteps) this.go(r, RState.Rest);
    } else if (r.state === RState.Rest) {
      r.vx = 0;
      if (r.t >= this.restSteps) this.go(r, RState.Walk);
    } else {
      r.vx *= 0.8;
      if (r.t >= this.staggerSteps) this.go(r, RState.Rest);
    }
    this.move(r, room);
  }

  private go(r: Roach, s: number): void {
    r.state = s;
    r.t = 0;
    if (s === RState.Tell) cueAt(S.tellBig, r.x);
    else if (s === RState.Slam) cueAt(S.roachSlam, r.x);
  }

  // A hit from x: from the front, unless it rests after a slam or staggers, the shell turns
  // it (false, counted). True when it lands.
  lands(r: Roach, fromX: number): boolean {
    const front = (fromX - r.x) * r.dir > 0;
    if (front && r.state !== RState.Rest && r.state !== RState.Stagger) {
      this.glanced++;
      return false;
    }
    return true;
  }

  // One landed hit: true when it dies.
  hurt(r: Roach, fromX: number): boolean {
    r.hp--;
    if (r.hp <= 0) {
      this.pool.release(r);
      return true;
    }
    r.vx = (r.x < fromX ? -1 : 1) * R.knockVx;
    this.go(r, RState.Stagger);
    return false;
  }

  // In a slam: wisps if his core is in the strike right in front (0 none).
  slamHit(r: Roach, px: number, cy: number, coreR: number): number {
    if (r.state !== RState.Slam || r.t > R.strikeSteps) return 0;
    const d = (px - r.x) * r.dir;
    if (d < 0 || d > R.halfW + R.slamPx + coreR) return 0;
    if (cy + coreR < r.y - R.h * R.tellSy - R.slamUpPx || cy - coreR > r.y) return 0;
    return R.slamWisps;
  }

  // In a slam: the shove for a body at (px, py), px per step along its facing (0 none).
  gustAt(r: Roach, px: number, py: number): number {
    if (r.state !== RState.Slam) return 0;
    const d = (px - r.x) * r.dir;
    if (d < 0 || d > R.halfW + R.gustPx) return 0;
    if (py < r.y - R.gustH || py > r.y + 1) return 0;
    return r.dir * R.gustPush;
  }

  // Walks the floor only: turns at walls, room edges and floor ends.
  private move(r: Roach, room: RoomDef): void {
    const nx = r.x + r.vx;
    const edge = nx + Math.sign(r.vx) * R.halfW;
    if (r.vx !== 0 && (!this.floorAt(edge, r.y, room) || this.wallAt(nx, r.y, room))) {
      r.vx = 0;
      if (r.state === RState.Walk) r.dir = -r.dir;
      return;
    }
    r.x = nx;
  }

  private floorAt(x: number, y: number, room: RoomDef): boolean {
    if (x < R.halfW || x > room.w - R.halfW) return false;
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) if (x >= s[i]! && x <= s[i]! + s[i + 2]! && Math.abs(y - s[i + 1]!) < 2) return true;
    return false;
  }

  private wallAt(x: number, y: number, room: RoomDef): boolean {
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      if (y <= s[i + 1]! + 0.5 || y - R.h >= s[i + 1]! + s[i + 3]!) continue;
      if (x + R.halfW > s[i]! && x - R.halfW < s[i]! + s[i + 2]!) return true;
    }
    return false;
  }
  // @hot-end
}
