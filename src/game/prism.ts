// The Sunbeam Prism (GDD 8, T2 boss in R6; batch 41), box prototype. A glass prism on the desk.
// Its light is the attack itself (GDD 8): the Sweep's hot spot runs along the floor away from
// it; the Split strikes beams where he stood. Every move's wind-up is a pose on its own body
// (decision 137): it tilts its top toward him for a Sweep, rises on its base for a Split,
// then one short glint. No health bar: it cracks as it is hit (GDD 8). Beaten, it shatters;
// the world gives Draft Dash (and, from batch 42, lays down the Copper Wire). Values are
// proposals in CONFIG.prism.

import { CONFIG } from '../config';
import { cue, cueAt, S } from '../core/sfx';
import { Crit, Kit, type FeltArt } from './felt';
import { GATE_OPEN_X, type RoomDef } from './rooms';

const C = CONFIG.prism;
const HZ = CONFIG.loop.stepHz;
const steps = (s: number) => Math.round(s * HZ);

export const PMove = { Idle: 0, SweepTell: 1, Sweep: 2, SplitTell: 3, Split: 4, Down: 5 } as const;

export class Prism {
  fightOn = false;
  done = false;
  wonNow = false;
  state = 0;
  t = 0;
  x = 0;
  hp: number = C.hp;
  // The Sweep's hot spot (x, direction, passes left) and the Split's beam centres.
  spotX = 0;
  spotDir = 1;
  spotPasses = 0;
  readonly beams = new Float32Array(C.splitBeams2);
  beamN = 0;
  hitBy = -1;
  moves = 0;
  fights = 0;
  // Shortest wind-up before any light struck since spawn, steps (fairness: at least 0.4 s).
  minTellSeen = 1e9;
  private left = 0;
  private right = 0;
  private floorY = 0;
  private gateSolid = -1;
  private exitSolid = -1;
  private aimX = 0;

  spawn(room: RoomDef): void {
    this.fightOn = false;
    this.gateSolid = -1;
    this.exitSolid = -1;
    const px = room.prismX;
    if (px === undefined || px < 0) return;
    this.gateSolid = room.gateSolid;
    this.exitSolid = room.prismExitSolid ?? -1;
    this.floorY = room.floorY;
    this.left = px + CONFIG.eliteArena.gateW;
    // The far wall's shut x comes from the room's definition: a win moves the solid itself,
    // and a new run in the same page must find the arena whole (batch 41 premortem).
    this.right = this.exitSolid >= 0 ? (room.prismExitX ?? room.w) : room.w;
    room.solids[this.gateSolid * 4] = GATE_OPEN_X;
    if (this.exitSolid >= 0) room.solids[this.exitSolid * 4] = this.done ? GATE_OPEN_X : this.right;
    this.x = this.left + (this.right - this.left) * C.atK;
    this.hp = C.hp;
    this.state = this.done ? PMove.Down : PMove.Idle;
    this.t = 0;
    this.hitBy = -1;
    this.beamN = 0;
  }

  // Phase 2 at half cracked: every move faster (capped at 1.4x), more light.
  phase2(): boolean {
    return this.hp <= C.hp * C.phase2At;
  }
  // Batch 151: steps until the sweep's hot spot reaches x px (in its tell, or sweeping at x),
  // or -1.
  sweepIn(x: number): number {
    if (!this.fightOn) return -1;
    const v = C.sweepSpeed * this.k();
    if (this.state === PMove.SweepTell) return Math.max(0, steps(C.sweepTellS / this.k()) - this.t) + Math.max(0, Math.abs(x - this.x) - C.spotW / 2) / v;
    if (this.state !== PMove.Sweep || Math.sign(x - this.spotX) !== this.spotDir) return -1;
    return Math.max(0, Math.abs(x - this.spotX) - C.spotW / 2) / v;
  }

  // Batch 151: the way out of the split's beams for a body at x px, half width hw: -1 or 1
  // (toward the nearer gap), 0 when no beam will touch it.
  // Playtest 2026-12-26: beams too close together for him to stand between (the arena's ends
  // push them together) count as one; and never out into the arena's end. Before the tell it
  // has not aimed yet: it will aim at him.
  splitOut(x: number, hw: number): number {
    const n = this.phase2() ? C.splitBeams2 : C.splitBeams;
    const reach = C.beamW / 2 + hw;
    const aim = this.state === PMove.Idle ? x : this.aimX;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < n; i++) {
      const c = Math.min(this.right - C.beamW / 2, Math.max(this.left + C.beamW / 2, aim + (i - (n - 1) / 2) * C.splitGapPx));
      if (c - reach > hi) {
        if (x <= hi) break;
        lo = c - reach;
      }
      hi = c + reach;
    }
    if (x < lo || x > hi) return 0;
    const body = CONFIG.player.bodyHalfW;
    if (hi > this.right - body) return -1;
    if (lo < this.left + body) return 1;
    if (x - lo === hi - x) return x > (this.left + this.right) / 2 ? -1 : 1;
    return x - lo < hi - x ? -1 : 1;
  }

  // Batch 151: steps until the split beams light (in their tell), or -1. Playtest 2026-12-26:
  // also in the rest before it (phase 2's faster tell alone is too short for a slow player to
  // walk out from the arena's end).
  splitIn(): number {
    if (!this.fightOn) return -1;
    const tell = steps(C.splitTellS / this.k());
    if (this.state === PMove.Idle && (this.moves + 1) % 3 === 0) return Math.max(0, steps(C.restS / this.k()) - this.t) + tell;
    if (this.state !== PMove.SplitTell) return -1;
    return Math.max(0, tell - this.t);
  }

  private k(): number {
    return this.phase2() ? C.speedK2 : 1;
  }

  // @hot
  anyTell(): boolean {
    return this.fightOn && (this.state === PMove.SweepTell || this.state === PMove.SplitTell);
  }

  step(room: RoomDef, px: number): void {
    if (room.prismX === undefined || room.prismX < 0 || this.done) return;
    if (!this.fightOn) {
      if (px <= room.prismX + C.startInPx) return;
      this.fightOn = true;
      this.fights++;
      room.solids[this.gateSolid * 4] = room.prismX;
      this.state = PMove.Idle;
      this.t = 0;
    }
    this.t++;
    const k = this.k();
    if (this.state === PMove.Idle) {
      if (this.t < steps(C.restS / k)) return;
      this.aimX = px;
      this.moves++;
      this.go(this.moves % 3 === 0 ? PMove.SplitTell : PMove.SweepTell);
    } else if (this.state === PMove.SweepTell) {
      if (this.t < steps(C.sweepTellS / k)) return;
      this.tellDone();
      this.spotDir = px >= this.x ? 1 : -1;
      this.spotX = this.x;
      this.spotPasses = this.phase2() ? 2 : 1;
      this.go(PMove.Sweep);
    } else if (this.state === PMove.Sweep) {
      this.spotX += this.spotDir * C.sweepSpeed * k;
      if (this.spotX <= this.left || this.spotX >= this.right) {
        this.spotPasses--;
        this.spotDir = -this.spotDir;
        this.spotX = Math.min(this.right, Math.max(this.left, this.spotX));
        if (this.spotPasses <= 0) this.go(PMove.Idle);
      }
    } else if (this.state === PMove.SplitTell) {
      if (this.t < steps(C.splitTellS / k)) return;
      this.tellDone();
      const n = this.phase2() ? C.splitBeams2 : C.splitBeams;
      const half = (n - 1) / 2;
      this.beamN = n;
      for (let i = 0; i < n; i++) this.beams[i] = Math.min(this.right - C.beamW / 2, Math.max(this.left + C.beamW / 2, this.aimX + (i - half) * C.splitGapPx));
      this.go(PMove.Split);
    } else if (this.state === PMove.Split) {
      if (this.t >= steps(C.splitOnS)) {
        this.beamN = 0;
        this.go(PMove.Idle);
      }
    }
  }

  private tellDone(): void {
    if (this.t < this.minTellSeen) this.minTellSeen = this.t;
  }

  private go(s: number): void {
    this.state = s;
    this.t = 0;
    if (s === PMove.SweepTell || s === PMove.SplitTell) cueAt(S.tellBig, this.x);
    else if (s === PMove.Sweep || s === PMove.Split) cueAt(S.prismBeam, this.x);
  }

  // The light that reaches him (his feet x, core y, core r): wisps (0 none).
  lightHit(x: number, cy: number, r: number, onFloor: boolean): number {
    if (!this.fightOn) return 0;
    if (this.state === PMove.Sweep) {
      // The hot spot is on the floor: in the air he is over it.
      if (onFloor && Math.abs(x - this.spotX) < C.spotW / 2 + r) return C.lightWisps;
      return 0;
    }
    if (this.state === PMove.Split) {
      for (let i = 0; i < this.beamN; i++) if (Math.abs(x - this.beams[i]!) < C.beamW / 2 + r) return C.lightWisps;
    }
    void cy;
    return 0;
  }

  // A swing or bolt on its body: needle-hits landed (0 none). It cracks; at 0 it shatters.
  hitBox(b: Float32Array, id: number, n: number): number {
    if (!this.fightOn || this.hitBy === id) return 0;
    const hw = C.w / 2;
    if (this.x + hw < b[0]! || this.x - hw > b[0]! + b[2]!) return 0;
    if (this.floorY < b[1]! || this.floorY - C.h > b[1]! + b[3]!) return 0;
    this.hitBy = id;
    this.hp -= n;
    if (this.hp <= 0) this.shatter();
    return n;
  }

  private shatter(): void {
    cue(S.bossDown);
    cue(S.glassShatter);
    this.hp = 0;
    this.done = true;
    this.fightOn = false;
    this.wonNow = true;
    this.beamN = 0;
    this.state = PMove.Down;
    this.t = 0;
  }

  openGates(room: RoomDef): void {
    if (this.gateSolid >= 0) room.solids[this.gateSolid * 4] = GATE_OPEN_X;
    if (this.exitSolid >= 0) room.solids[this.exitSolid * 4] = GATE_OPEN_X;
  }

  remnantOutside(room: RoomDef): number {
    return this.fightOn && room.prismX !== undefined ? room.prismX - C.remnantOutPx : -1;
  }

  // Box prototype. The pose: the Sweep tilts its top toward him; the Split rises on its base;
  // the last flashS of a tell glints (decision 137). Cracks grow as it is hit.
  draw(ctx: CanvasRenderingContext2D, room: RoomDef, art: FeltArt | null = null, calm = false): number {
    if (room.prismX === undefined || room.prismX < 0) return 0;
    const felt = art !== null && art.crit !== null;
    if (this.done) {
      if (felt) return art.drawCrit(ctx, Crit.PrismShards, this.x, this.floorY, C.w, (8 * C.h) / 90, 1);
      ctx.fillStyle = C.colShard;
      ctx.fillRect(this.x - C.w / 2, this.floorY - 8, C.w, 8);
      return 1;
    }
    const tellLen = this.state === PMove.SweepTell ? steps(C.sweepTellS / this.k()) : this.state === PMove.SplitTell ? steps(C.splitTellS / this.k()) : 0;
    const ease = tellLen > 0 ? Math.min(1, this.t / Math.max(1, steps(CONFIG.tells.easeS))) : 0;
    const lean = this.state === PMove.SweepTell ? ease * C.tellLeanPx * (this.aimX >= this.x ? 1 : -1) : 0;
    const rise = this.state === PMove.SplitTell ? ease * C.tellRisePx : 0;
    const glint = tellLen > 0 && this.t >= tellLen - steps(CONFIG.tells.flashS);
    const base = this.floorY - rise;
    // Batch 84: the felt Prism, leaned by the same skew as the box's apex.
    if (felt) art.drawPrism(ctx, glint ? Crit.PrismGlint : Crit.Prism, this.x, base, lean);
    else {
      ctx.fillStyle = glint ? C.colGlint : C.colBody;
      ctx.beginPath();
      ctx.moveTo(this.x - C.w / 2, base);
      ctx.lineTo(this.x + C.w / 2, base);
      ctx.lineTo(this.x + lean, base - C.h);
      ctx.closePath();
      ctx.fill();
    }
    let calls = 1;
    // Cracks: one line per crackEvery hits taken.
    const cracks = Math.floor((C.hp - this.hp) / C.crackEvery);
    ctx.strokeStyle = C.colCrack;
    ctx.lineWidth = 1;
    for (let i = 0; i < cracks; i++) {
      const fx = ((i * 37) % 100) / 100 - 0.5;
      ctx.beginPath();
      ctx.moveTo(this.x + fx * C.w * 0.6, base - 6);
      ctx.lineTo(this.x + fx * C.w * 0.2 + lean * 0.5, base - C.h * 0.7);
      ctx.stroke();
      calls++;
    }
    // The light (the attack itself): a beam from its apex to the hot spot, or the split beams.
    ctx.globalAlpha = calm ? CONFIG.calm.prismLightAlpha : C.lightAlpha;
    // Batch 110: soft light (spot, beam, columns) in the same rects.
    if (felt && CONFIG.felt.kit.fxOn && art.kit !== null) {
      if (this.state === PMove.Sweep) {
        calls += art.drawKitBox(ctx, Kit.LightSpot, this.spotX - C.spotW / 2, this.floorY - C.spotH, C.spotW, C.spotH);
        calls += art.drawKitBeam(ctx, Kit.LightWedge, this.x, base - C.h, this.spotX, this.floorY - C.spotH, C.spotW / 2);
      } else if (this.state === PMove.Split) {
        for (let i = 0; i < this.beamN; i++) calls += art.drawKitBox(ctx, Kit.LightCol, this.beams[i]! - C.beamW / 2, 0, C.beamW, this.floorY);
      }
      ctx.globalAlpha = 1;
      return calls;
    }
    ctx.fillStyle = C.colLight;
    if (this.state === PMove.Sweep) {
      ctx.fillRect(this.spotX - C.spotW / 2, this.floorY - C.spotH, C.spotW, C.spotH);
      ctx.beginPath();
      ctx.moveTo(this.x - 3, base - C.h);
      ctx.lineTo(this.x + 3, base - C.h);
      ctx.lineTo(this.spotX + C.spotW / 4, this.floorY - C.spotH);
      ctx.lineTo(this.spotX - C.spotW / 4, this.floorY - C.spotH);
      ctx.closePath();
      ctx.fill();
      calls += 2;
    } else if (this.state === PMove.Split) {
      for (let i = 0; i < this.beamN; i++) ctx.fillRect(this.beams[i]! - C.beamW / 2, 0, C.beamW, this.floorY);
      calls += this.beamN;
    }
    ctx.globalAlpha = 1;
    return calls;
  }
  // @hot-end
}
