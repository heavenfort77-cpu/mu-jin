// Dust Mites (GDD 8, T0 swarmer), box prototype: they wander, notice the dustball, crouch
// for a tell of at least 0.4 s, then hop at it. Contact costs a chip hit. Two needle hits
// kill one; it sheds motes. Fixed pool (rule 26).

import { CONFIG } from '../config';
import { Pool, type Pooled } from '../core/pool';
import { cueAt, S } from '../core/sfx';
import type { RoomDef } from './rooms';

const M = CONFIG.mite;
const HZ = CONFIG.loop.stepHz;

export const MState = { Walk: 0, Tell: 1, Hop: 2, Rest: 3, Stagger: 4 } as const;

export class Mite implements Pooled {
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
  onGround = false;
  hitBy = 0;
  // Longest tell seen before a hop, steps (fairness check).
  lastTell = 0;
}

function resetMite(m: Mite): void {
  m.x = 0;
  m.y = 0;
  m.px = 0;
  m.py = 0;
  m.vx = 0;
  m.vy = 0;
  m.dir = 1;
  m.hp = 0;
  m.state = MState.Walk;
  m.t = 0;
  m.onGround = false;
  m.hitBy = 0;
  m.lastTell = 0;
}

export class Mites {
  readonly pool = new Pool<Mite>(M.pool, () => new Mite(), resetMite);
  readonly tellSteps = Math.round(M.tellS * HZ);
  readonly restSteps = Math.round(M.restS * HZ);
  readonly staggerSteps = Math.round(M.staggerS * HZ);
  // Shortest tell before any hop since reset, steps (fairness: at least 0.4 s).
  minTellSeen = 1e9;
  hops = 0;

  spawnRoom(room: RoomDef): void {
    this.pool.releaseAll();
    const xs = room.mites;
    for (let i = 0; i < xs.length; i++) {
      const m = this.pool.acquire();
      if (m === null) return;
      m.x = xs[i]!;
      m.y = room.floorY;
      m.px = m.x;
      m.py = m.y;
      m.hp = M.hp;
      m.dir = i % 2 === 0 ? 1 : -1;
      m.onGround = true;
      m.t = i * 7;
    }
  }

  // One mite dropped at x on the floor (the Matriarch's Shake); false if the pool is full.
  // It starts resting, so it waits a moment before it can tell and hop.
  spawnAt(x: number, floorY: number, dir: number): boolean {
    const m = this.pool.acquire();
    if (m === null) return false;
    m.x = x;
    m.y = floorY;
    m.px = x;
    m.py = floorY;
    m.hp = M.hp;
    m.dir = dir;
    m.onGround = true;
    m.state = MState.Rest;
    m.t = 0;
    return true;
  }

  // @hot
  // Any mite crouching for a hop (the narrator stays quiet during tells, decision 119).
  anyTell(): boolean {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) if (a[i]!.state === MState.Tell) return true;
    return false;
  }

  step(room: RoomDef, tx: number, ty: number): void {
    const a = this.pool.active;
    for (let i = 0; i < this.pool.count; i++) this.stepOne(a[i]!, room, tx, ty);
  }

  private stepOne(m: Mite, room: RoomDef, tx: number, ty: number): void {
    m.px = m.x;
    m.py = m.y;
    m.t++;
    const near = Math.abs(tx - m.x) < M.noticeX && Math.abs(ty - m.y) < M.noticeY;
    if (m.state === MState.Walk) {
      m.vx = m.dir * M.walkSpeed;
      if (m.onGround && !this.groundAhead(m, room)) {
        m.dir = -m.dir;
        m.vx = 0;
      }
      if (near && m.onGround) this.go(m, MState.Tell);
    } else if (m.state === MState.Tell) {
      m.vx = 0;
      m.dir = tx < m.x ? -1 : 1;
      if (m.t >= this.tellSteps) {
        m.lastTell = m.t;
        if (m.t < this.minTellSeen) this.minTellSeen = m.t;
        m.vx = m.dir * M.hopVx;
        m.vy = M.hopVy;
        m.onGround = false;
        this.hops++;
        this.go(m, MState.Hop);
      }
    } else if (m.state === MState.Hop) {
      if (m.onGround && m.t > 2) this.go(m, MState.Rest);
    } else if (m.state === MState.Rest) {
      m.vx = 0;
      if (m.t >= this.restSteps) this.go(m, near ? MState.Tell : MState.Walk);
    } else {
      m.vx *= 0.85;
      if (m.t >= this.staggerSteps && m.onGround) this.go(m, MState.Walk);
    }
    m.vy += CONFIG.player.gravity;
    if (m.vy > CONFIG.player.maxFall) m.vy = CONFIG.player.maxFall;
    this.move(m, room);
  }

  private go(m: Mite, s: number): void {
    m.state = s;
    m.t = 0;
    if (s === MState.Tell) cueAt(S.tellSmall, m.x);
  }

  // Slashed: knocked back and staggered (the tell is cancelled). True when it dies.
  hit(m: Mite, fromX: number): boolean {
    m.hp--;
    if (m.hp <= 0) {
      this.pool.release(m);
      return true;
    }
    m.vx = (m.x < fromX ? -1 : 1) * M.knockVx;
    m.vy = -3;
    m.onGround = false;
    this.go(m, MState.Stagger);
    return false;
  }

  private groundAhead(m: Mite, room: RoomDef): boolean {
    const fx = m.x + m.dir * (M.halfW + 2);
    if (fx < M.halfW || fx > room.w - M.halfW) return false;
    const h = room.hazards;
    for (let i = 0; i < h.length; i += 4) {
      if (fx > h[i]! && fx < h[i]! + h[i + 2]! && m.y >= h[i + 1]!) return false;
    }
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      if (fx >= s[i]! && fx <= s[i]! + s[i + 2]! && Math.abs(m.y - s[i + 1]!) < 2) return true;
    }
    return false;
  }

  private move(m: Mite, room: RoomDef): void {
    const s = room.solids;
    m.x += m.vx;
    for (let i = 0; i < s.length; i += 4) {
      const rx = s[i]!;
      const ry = s[i + 1]!;
      const rw = s[i + 2]!;
      const rh = s[i + 3]!;
      if (m.y <= ry || m.y - M.h >= ry + rh) continue;
      if (m.x + M.halfW <= rx || m.x - M.halfW >= rx + rw) continue;
      m.x = m.x < rx + rw / 2 ? rx - M.halfW : rx + rw + M.halfW;
      m.dir = -m.dir;
      m.vx = 0;
    }
    if (m.x < M.halfW) {
      m.x = M.halfW;
      m.dir = 1;
    }
    if (m.x > room.w - M.halfW) {
      m.x = room.w - M.halfW;
      m.dir = -1;
    }
    const oldY = m.y;
    m.y += m.vy;
    m.onGround = false;
    for (let i = 0; i < s.length; i += 4) {
      const rx = s[i]!;
      const ry = s[i + 1]!;
      const rw = s[i + 2]!;
      const rh = s[i + 3]!;
      if (m.x + M.halfW <= rx || m.x - M.halfW >= rx + rw) continue;
      if (m.y <= ry || m.y - M.h >= ry + rh) continue;
      if (m.vy >= 0 && oldY <= ry + 0.01) {
        m.y = ry;
        m.vy = 0;
        m.onGround = true;
      } else if (m.vy < 0) {
        m.y = ry + rh + M.h;
        m.vy = 0;
      }
    }
  }
  // @hot-end
}
