// HARNESS ONLY, not game content: a box-and-shape arena that drives the framework
// (loop, input, camera, pools, bakes, perf). No rooms, enemies or bosses (batch 1 scope).
// Scenes: 'play' (move and jump), 'reference' (empty arena, idle) and 'stress'
// (every pool full, bot playing): the perf runs compare stress against reference.

import { CONFIG } from '../config';
import { BakeCache, type Ctx2D } from '../core/bake';
import { Camera } from '../core/camera';
import { A, type Input } from '../core/input';
import { Pool, type Pooled } from '../core/pool';

export type SceneName = 'play' | 'reference' | 'stress';

interface Mover extends Pooled {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PW = 28;
const PH = 28;

function makeMover(): Mover {
  return { alive: false, activeIndex: -1, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, life: 0 };
}

function resetMover(m: Mover): void {
  m.x = -9999;
  m.y = -9999;
  m.px = m.x;
  m.py = m.y;
  m.vx = 0;
  m.vy = 0;
  m.life = 0;
}

export class TestArena {
  readonly roomW: number;
  readonly roomH: number;
  readonly cam: Camera;
  readonly particles = new Pool<Mover>(CONFIG.arena.particlePool, makeMover, resetMover);
  readonly boxes = new Pool<Mover>(CONFIG.arena.boxPool, makeMover, resetMover);
  readonly bake = new BakeCache();
  scene: SceneName = 'play';
  bot = false;
  x = 120;
  y = 0;
  px = 120;
  py = 0;
  vx = 0;
  vy = 0;
  onGround = false;
  facing = 1;
  steps = 0;
  drawCalls = 0;
  private seed = 12345;
  private readonly solids: Rect[];
  private readonly chunkIds: string[] = [];
  private readonly chunkCols: number;
  private readonly chunkRows: number;

  constructor() {
    const V = CONFIG.view;
    this.chunkCols = CONFIG.arena.roomScreensX;
    this.chunkRows = CONFIG.arena.roomScreensY;
    this.roomW = V.width * this.chunkCols;
    this.roomH = V.height * this.chunkRows;
    this.cam = new Camera(V.width, V.height, CONFIG.camera);
    this.cam.setRoom(this.roomW, this.roomH);
    const W = this.roomW;
    const H = this.roomH;
    this.solids = [
      { x: 0, y: H - 40, w: W, h: 40 },
      { x: 0, y: 0, w: 20, h: H },
      { x: W - 20, y: 0, w: 20, h: H },
      { x: 260, y: H - 170, w: 220, h: 22 },
      { x: 620, y: H - 300, w: 220, h: 22 },
      { x: 980, y: H - 430, w: 260, h: 22 },
      { x: 1380, y: H - 560, w: 240, h: 22 },
      { x: 1000, y: H - 690, w: 200, h: 22 },
      { x: 560, y: H - 800, w: 260, h: 22 },
    ];
    this.y = H - 40 - PH;
    this.py = this.y;
    for (let r = 0; r < this.chunkRows; r++) for (let c = 0; c < this.chunkCols; c++) this.chunkIds.push('arena.' + c + '.' + r);
  }

  // Cold: under a card. Bakes the far layer (low res, decision 47) and one chunk per screen.
  bakeAll(scale: number): void {
    const V = CONFIG.view;
    const farScale = scale * 0.5;
    this.bake.add('arena.far', V.width * farScale * 1.5, V.height * farScale * 1.5, (ctx, w, h) => {
      ctx.fillStyle = CONFIG.colours.arenaBack;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = CONFIG.colours.arenaFarDot;
      for (let i = 0; i < 40; i++) ctx.fillRect((i * 97) % w, (i * 53) % h, 18 * farScale, 18 * farScale);
    });
    for (let r = 0; r < this.chunkRows; r++) {
      for (let c = 0; c < this.chunkCols; c++) {
        const ox = c * V.width;
        const oy = r * V.height;
        this.bake.add('arena.' + c + '.' + r, V.width * scale, V.height * scale, (ctx, w, h) => this.bakeChunk(ctx, w, h, ox, oy, scale));
      }
    }
  }

  private bakeChunk(ctx: Ctx2D, w: number, h: number, ox: number, oy: number, scale: number): void {
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
    ctx.fillStyle = CONFIG.colours.arenaFloor;
    for (const s of this.solids) ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.fillStyle = CONFIG.colours.arenaGrid;
    for (let gx = 0; gx < this.roomW; gx += 120) ctx.fillRect(gx, 0, 1, this.roomH);
  }

  setScene(s: SceneName): void {
    this.scene = s;
    this.particles.releaseAll();
    this.boxes.releaseAll();
    this.bot = s === 'stress';
    this.x = 120;
    this.y = this.roomH - 40 - PH;
    this.vx = 0;
    this.vy = 0;
    this.px = this.x;
    this.py = this.y;
    this.cam.snap(this.x, this.y);
  }

  // @hot
  private rnd(): number {
    this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0;
    return (this.seed >>> 8) / 16777216;
  }

  // Bot presses go in before input.latch().
  driveBot(input: Input): void {
    if (!this.bot) return;
    const t = this.steps % 360;
    input.keyHeld[A.Right] = t < 180 ? 1 : 0;
    input.keyHeld[A.Left] = t >= 180 ? 1 : 0;
    if (this.steps % 45 === 0) input.queued[A.Jump] = 1;
  }

  step(input: Input): void {
    this.steps++;
    this.px = this.x;
    this.py = this.y;
    if (this.scene !== 'reference') {
      this.vx = input.moveX * CONFIG.arena.runSpeed;
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
      if (input.pressed[A.Jump] && this.onGround) {
        this.vy = CONFIG.arena.jumpVel;
        this.burst(this.x + PW / 2, this.y + PH, 8);
      }
    } else {
      this.vx = 0;
    }
    this.vy += CONFIG.arena.gravity;
    this.moveX(this.vx);
    const wasGround = this.onGround;
    this.moveY(this.vy);
    if (this.onGround && !wasGround) this.burst(this.x + PW / 2, this.y + PH, 6);
    this.cam.follow(this.x + PW / 2, this.y + PH / 2, this.vx === 0 ? 0 : this.facing);
    if (this.scene === 'stress') this.fillStress();
    this.stepMovers();
  }

  private fillStress(): void {
    while (this.boxes.count < this.boxes.capacity) {
      const b = this.boxes.acquire();
      if (b === null) break;
      b.x = 40 + this.rnd() * (this.roomW - 80);
      b.y = 40 + this.rnd() * (this.roomH - 120);
      b.vx = (this.rnd() - 0.5) * 6;
      b.vy = (this.rnd() - 0.5) * 6;
      b.px = b.x;
      b.py = b.y;
      b.life = 1e9;
    }
    let n = 24;
    while (n-- > 0) {
      const p = this.particles.acquire();
      if (p === null) break;
      this.initParticle(p, this.x + PW / 2, this.y + PH / 2);
    }
  }

  private burst(x: number, y: number, n: number): void {
    while (n-- > 0) {
      const p = this.particles.acquire();
      if (p === null) return;
      this.initParticle(p, x, y);
    }
  }

  private initParticle(p: Mover, x: number, y: number): void {
    p.x = x;
    p.y = y;
    p.px = x;
    p.py = y;
    p.vx = (this.rnd() - 0.5) * 5;
    p.vy = -this.rnd() * 4;
    p.life = 30 + this.rnd() * 30;
  }

  private stepMovers(): void {
    const P = this.particles;
    for (let i = P.count - 1; i >= 0; i--) {
      const p = P.active[i]!;
      p.px = p.x;
      p.py = p.y;
      p.vy += 0.15;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 1;
      if (p.life <= 0) P.release(p);
    }
    const B = this.boxes;
    for (let i = B.count - 1; i >= 0; i--) {
      const b = B.active[i]!;
      b.px = b.x;
      b.py = b.y;
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < 20 || b.x > this.roomW - 36) b.vx = -b.vx;
      if (b.y < 0 || b.y > this.roomH - 56) b.vy = -b.vy;
    }
  }

  private moveX(dx: number): void {
    this.x += dx;
    for (let i = 0; i < this.solids.length; i++) {
      const s = this.solids[i]!;
      if (this.x < s.x + s.w && this.x + PW > s.x && this.y < s.y + s.h && this.y + PH > s.y) {
        this.x = dx > 0 ? s.x - PW : s.x + s.w;
      }
    }
  }

  private moveY(dy: number): void {
    this.y += dy;
    this.onGround = false;
    for (let i = 0; i < this.solids.length; i++) {
      const s = this.solids[i]!;
      if (this.x < s.x + s.w && this.x + PW > s.x && this.y < s.y + s.h && this.y + PH > s.y) {
        if (dy > 0) {
          this.y = s.y - PH;
          this.onGround = true;
        } else {
          this.y = s.y + s.h;
        }
        this.vy = 0;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, alpha: number, scale: number): void {
    const V = CONFIG.view;
    let calls = 0;
    const cx = Math.round(this.cam.viewX(alpha) * scale) / scale;
    const cy = Math.round(this.cam.viewY(alpha) * scale) / scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const far = this.bake.get('arena.far');
    if (far !== null) {
      ctx.drawImage(far, -cx * 0.25 % (V.width * 0.5), -cy * 0.25 % (V.height * 0.5), V.width * 1.5, V.height * 1.5);
      calls++;
    }
    const c0 = Math.floor(cx / V.width);
    const r0 = Math.floor(cy / V.height);
    for (let r = r0; r <= r0 + 1 && r < this.chunkRows; r++) {
      for (let c = c0; c <= c0 + 1 && c < this.chunkCols; c++) {
        const ch = this.bake.get(this.chunkIds[r * this.chunkCols + c]!);
        if (ch === null) continue;
        ctx.drawImage(ch, c * V.width - cx, r * V.height - cy, V.width, V.height);
        calls++;
      }
    }
    ctx.fillStyle = CONFIG.colours.arenaParticle;
    const B = this.boxes;
    for (let i = 0; i < B.count; i++) {
      const b = B.active[i]!;
      ctx.fillRect(b.px + (b.x - b.px) * alpha - cx, b.py + (b.y - b.py) * alpha - cy, 16, 16);
      calls++;
    }
    const P = this.particles;
    for (let i = 0; i < P.count; i++) {
      const p = P.active[i]!;
      ctx.fillRect(p.px + (p.x - p.px) * alpha - cx, p.py + (p.y - p.py) * alpha - cy, 4, 4);
      calls++;
    }
    ctx.fillStyle = CONFIG.colours.arenaPlayer;
    ctx.fillRect(this.px + (this.x - this.px) * alpha - cx, this.py + (this.y - this.py) * alpha - cy, PW, PH);
    calls++;
    this.drawCalls = calls;
  }
  // @hot-end
}
