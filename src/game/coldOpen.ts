// Cold open (GDD 2, decisions 105-107, 116-122): about 60 s in the hub. The family rests
// under the radiator; Mu rolls in, scans, tags the dustball and dashes at it twice, the
// second time where the player's dodges taught it to aim; then it swallows the family and
// leaves. Playable but cannot be lost. The narrator frames it; the imu line closes it.
// BOX-AND-SHAPE PROTOTYPE (studio rule 1): shapes only, art after the owner approves the beats.

import { CONFIG } from '../config';
import { Camera } from '../core/camera';
import { A, type Input } from '../core/input';
import { S, silentSfx, type SfxSink } from '../core/sfx';
import { Speaker, type SpeechQueue } from '../core/speech';
import { HeatMap } from './heatMap';

export const Phase = {
  Rest: 0,
  Enter: 1,
  Scan: 2,
  Tell: 3,
  Dash: 4,
  Learn: 5,
  Swallow: 6,
  Leave: 7,
  After: 8,
  Imu: 9,
  Done: 10,
} as const;
export type PhaseId = (typeof Phase)[keyof typeof Phase];

const C = CONFIG.coldOpen;
const FAMILY = 3;

export class ColdOpen {
  readonly roomW = CONFIG.view.width * C.roomScreensX;
  readonly roomH = CONFIG.view.height;
  readonly floorY = CONFIG.view.height - C.floorPx;
  readonly cam = new Camera(CONFIG.view.width, CONFIG.view.height, CONFIG.camera);
  readonly heat = new HeatMap(this.roomW, C.heatBinPx);
  phase: PhaseId = Phase.Rest;
  t = 0;
  total = 0;
  // Dustball (centre x, bottom y).
  x = 330;
  y = 0;
  px = 330;
  py = 0;
  vx = 0;
  vy = 0;
  onGround = true;
  stun = 0;
  bumps = 0;
  dodges = 0;
  facing = 1;
  // Mu (centre x).
  muX = 0;
  muPX = 0;
  muDir = -1;
  dashIndex = 0;
  target = 0;
  firstTarget = 0;
  learnedTarget = 0;
  // Family members' x and y and swallowed flags.
  readonly famX = new Float32Array(FAMILY);
  readonly famY = new Float32Array(FAMILY);
  readonly famPX = new Float32Array(FAMILY);
  readonly famPY = new Float32Array(FAMILY);
  swallowed = 0;
  onDone: (() => void) | null = null;
  private readonly speech: SpeechQueue;
  private readonly sfx: SfxSink;
  private saidHome = false;
  private overMu = false;

  constructor(speech: SpeechQueue, sfx: SfxSink = silentSfx) {
    this.speech = speech;
    this.sfx = sfx;
    this.cam.setRoom(this.roomW, this.roomH);
    this.reset();
  }

  reset(): void {
    this.phase = Phase.Rest;
    this.t = 0;
    this.total = 0;
    this.x = 330;
    this.px = this.x;
    this.y = this.floorY;
    this.py = this.y;
    this.vx = 0;
    this.vy = 0;
    this.stun = 0;
    this.bumps = 0;
    this.dodges = 0;
    this.muX = this.roomW + C.muW;
    this.muPX = this.muX;
    this.dashIndex = 0;
    this.swallowed = 0;
    this.saidHome = false;
    this.heat.reset();
    for (let i = 0; i < FAMILY; i++) {
      this.famX[i] = 170 + i * 38;
      this.famY[i] = this.floorY;
    }
    this.famPX.set(this.famX);
    this.famPY.set(this.famY);
    this.cam.snap(this.x, this.y - 40);
  }

  // Continue and replays skip the cold open (decision 106).
  skip(): void {
    this.reset();
    this.swallowed = FAMILY;
    this.phase = Phase.Done;
  }

  // @hot
  step(input: Input, dt: number, now: number): void {
    this.total += dt;
    this.t += dt;
    this.px = this.x;
    this.py = this.y;
    this.muPX = this.muX;
    this.famPX.set(this.famX);
    this.famPY.set(this.famY);
    this.movePlayer(input);
    this.speech.tellActive = this.phase === Phase.Tell;
    switch (this.phase) {
      case Phase.Rest:
        if (!this.saidHome) {
          this.saidHome = true;
          this.speech.say(Speaker.Narrator, 'n.open.home', now);
          this.sfx.play(S.chirpHappy);
        }
        if (this.t >= C.muArriveS) this.go(Phase.Enter, now);
        break;
      case Phase.Enter:
        if (this.driveMu(this.roomW * 0.42, C.muDriveSpeed)) this.go(Phase.Scan, now);
        break;
      case Phase.Scan:
        this.learn(1);
        if (this.t >= C.scanS) {
          this.target = this.clampTarget(this.x);
          this.firstTarget = this.target;
          this.speech.say(Speaker.Mu, 'mu.detected', now);
          this.go(Phase.Tell, now);
        }
        break;
      case Phase.Tell:
        this.learn(1);
        if (this.t >= C.dashTellS) this.go(Phase.Dash, now);
        break;
      case Phase.Dash:
        this.learn(3);
        if (this.driveMu(this.target, C.muDashSpeed) && this.t >= C.beatGapS) {
          this.dashIndex++;
          this.go(this.dashIndex === 1 ? Phase.Learn : Phase.Swallow, now);
        }
        break;
      case Phase.Learn:
        if (this.t >= C.beatGapS) {
          this.learnedTarget = this.clampTarget(this.heat.hottest(this.x));
          this.target = this.learnedTarget;
          this.speech.say(Speaker.Mu, 'mu.pattern', now);
          this.go(Phase.Tell, now);
        }
        break;
      case Phase.Swallow:
        this.stepSwallow(now);
        break;
      case Phase.Leave:
        if (this.driveMu(this.roomW + C.muW, C.muDriveSpeed)) this.go(Phase.After, now);
        break;
      case Phase.After:
        if (this.t >= C.beatGapS && this.speech.canNarrate(now)) {
          this.speech.say(Speaker.Narrator, 'n.open.predator', now);
          this.go(Phase.Imu, now);
        }
        break;
      case Phase.Imu:
        if (this.t >= C.beatGapS * 2 && this.speech.canNarrate(now)) {
          this.speech.say(Speaker.Narrator, 'n.open.imu', now);
          this.sfx.play(S.chirpSad);
          this.go(Phase.Done, now);
        }
        break;
      default:
        break;
    }
    this.solidMu();
    this.cam.follow(this.x, this.y - 40, this.vx === 0 ? 0 : this.facing);
  }

  // Mu learns only where the player chose to be: shoved positions do not count.
  private learn(w: number): void {
    if (this.stun === 0) this.heat.add(this.x, w);
  }

  // Mu's body is solid while it stands still too: the dustball is pushed out, not stunned.
  private solidMu(): void {
    const r = C.dustR;
    if (this.stun > 0 || this.y <= this.floorY - C.muH + 1) return;
    const half = C.muW / 2 + r;
    if (Math.abs(this.x - this.muX) >= half) return;
    let nx = this.x < this.muX ? this.muX - half : this.muX + half;
    if (nx < r + 20) nx = this.muX + half;
    if (nx > this.roomW - r - 20) nx = this.muX - half;
    this.x = nx;
  }

  private go(p: PhaseId, now: number): void {
    this.phase = p;
    this.t = 0;
    if (p === Phase.Enter) this.speech.say(Speaker.Mu, 'mu.start', now);
    else if (p === Phase.Leave) this.speech.say(Speaker.Mu, 'mu.dock', now);
    else if (p === Phase.Scan) this.sfx.play(S.muServo);
    else if (p === Phase.Dash) this.sfx.play(S.muDash);
    else if (p === Phase.Swallow) this.sfx.play(S.muSwallow);
    else if (p === Phase.Done && this.onDone !== null) this.onDone();
  }

  // Dashes never reach the family's corner before the swallow beat.
  private clampTarget(x: number): number {
    const min = 300 + C.muW / 2;
    const max = this.roomW - C.muW / 2 - 20;
    return x < min ? min : x > max ? max : x;
  }

  // Moves Mu toward x; true once there.
  private driveMu(x: number, speed: number): boolean {
    const d = x - this.muX;
    if (d === 0) return true;
    this.muDir = d > 0 ? 1 : -1;
    if (Math.abs(d) <= speed) this.muX = x;
    else this.muX += this.muDir * speed;
    this.pushPlayer();
    return this.muX === x;
  }

  private stepSwallow(now: number): void {
    const intake = 300;
    if (this.muX - C.muW / 2 > intake) {
      this.driveMu(intake + C.muW / 2, C.muDriveSpeed);
      this.t = 0;
      return;
    }
    const mouthX = this.muX - C.muW / 2;
    const mouthY = this.floorY - C.muH * 0.3;
    let inside = 0;
    for (let i = 0; i < FAMILY; i++) {
      const k = Math.min(1, this.t / C.suckS) * (0.08 + i * 0.02);
      this.famX[i] = this.famX[i]! + (mouthX - this.famX[i]!) * k;
      this.famY[i] = this.famY[i]! + (mouthY - this.famY[i]!) * k;
      if (Math.abs(this.famX[i]! - mouthX) < 6) inside++;
    }
    if (inside === FAMILY && this.swallowed < FAMILY) {
      this.swallowed = FAMILY;
      this.speech.say(Speaker.Mu, 'mu.collected', now);
    }
    if (this.swallowed === FAMILY && this.t >= C.suckS + C.beatGapS) this.go(Phase.Leave, now);
  }

  private movePlayer(input: Input): void {
    const r = C.dustR;
    const wasGround = this.onGround;
    if (this.stun > 0) this.stun--;
    else {
      this.vx = input.moveX * C.runSpeed;
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
      if (input.pressed[A.Jump] && this.onGround) {
        this.vy = C.jumpVel;
        this.onGround = false;
        this.sfx.play(S.feltJump);
      }
    }
    this.vy += C.gravity;
    const wasAbove = this.y <= this.floorY - C.muH + 2;
    this.x += this.vx;
    this.y += this.vy;
    if (this.x < r + 20) this.x = r + 20;
    if (this.x > this.roomW - r - 20) this.x = this.roomW - r - 20;
    this.onGround = false;
    if (this.y >= this.floorY) {
      this.y = this.floorY;
      this.vy = 0;
      this.onGround = true;
    }
    // Landing on Mu's top counts as a dodge; Mu is a platform there.
    const top = this.floorY - C.muH;
    const over = Math.abs(this.x - this.muX) < C.muW / 2 + r * 0.5;
    if (over && wasAbove && this.vy >= 0 && this.y >= top) {
      this.y = top;
      this.vy = 0;
      this.onGround = true;
      this.x += this.muX - this.muPX;
    }
    if (this.onGround && !wasGround && this.stun === 0) this.sfx.play(S.feltLand);
    // A dodge: the dustball was over Mu while it dashed.
    const isOver = over && this.y <= top;
    if (this.phase === Phase.Dash && isOver && !this.overMu) {
      this.dodges++;
      this.learn(30);
    }
    this.overMu = isOver;
  }

  // Mu bumps the dustball aside: no damage, the cold open cannot be lost (decision 106).
  // A dash shoves the dustball ahead; plain driving tosses it back over Mu, so Mu never
  // bulldozes a player across the room.
  private pushPlayer(): void {
    const r = C.dustR;
    const top = this.floorY - C.muH;
    if (this.stun > 0 || this.y <= top + 1) return;
    if (Math.abs(this.x - this.muX) >= C.muW / 2 + r) return;
    this.bumps++;
    this.stun = 18;
    this.sfx.play(S.muBump);
    this.sfx.play(S.feltPuff);
    this.onGround = false;
    if (this.phase !== Phase.Dash) {
      this.vx = -this.muDir * C.tossVx;
      this.vy = C.tossVy;
      return;
    }
    const side = this.x < this.muX ? -1 : 1;
    this.x = this.muX + side * (C.muW / 2 + r + 1);
    if (this.x < r + 20) this.x = this.muX + C.muW / 2 + r + 1;
    this.vx = side * C.bumpVel;
    this.vy = -6;
  }

  // Mu in the room (heard close) or offstage (heard through the walls, GDD 9).
  muOnstage(): boolean {
    return this.muX > -C.muW && this.muX < this.roomW + C.muW;
  }

  draw(ctx: CanvasRenderingContext2D, alpha: number, scale: number): number {
    const V = CONFIG.view;
    let calls = 0;
    const cx = Math.round(this.cam.viewX(alpha) * scale) / scale;
    const cy = Math.round(this.cam.viewY(alpha) * scale) / scale;
    ctx.setTransform(scale, 0, 0, scale, -cx * scale, -cy * scale);
    ctx.fillStyle = C.colBack;
    ctx.fillRect(cx, cy, V.width, V.height);
    ctx.fillStyle = C.colWarm;
    ctx.fillRect(40, this.floorY - 330, 380, 330);
    ctx.fillStyle = C.colRadiator;
    for (let i = 0; i < 9; i++) ctx.fillRect(70 + i * 32, this.floorY - 320, 22, 230);
    ctx.fillRect(70, this.floorY - 90, 8, 90);
    ctx.fillRect(326, this.floorY - 90, 8, 90);
    ctx.fillStyle = C.colFloor;
    ctx.fillRect(0, this.floorY, this.roomW, this.roomH - this.floorY);
    calls += 15;
    // Mu's door high on the right wall, two cable plugs with cords (decisions 89, 98).
    const dx = this.roomW - 220;
    const dy = this.floorY - 360;
    ctx.fillStyle = C.colDoor;
    ctx.fillRect(dx, dy, 150, 110);
    ctx.fillStyle = C.colCord;
    ctx.fillRect(dx - 160, dy + 30, 160, 3);
    ctx.fillRect(dx + 150, dy + 70, 60, 3);
    ctx.fillStyle = C.colPlug;
    ctx.fillRect(dx - 8, dy + 24, 16, 16);
    ctx.fillRect(dx + 142, dy + 64, 16, 16);
    calls += 5;
    const a = alpha;
    ctx.fillStyle = C.colFamily;
    for (let i = 0; i < FAMILY; i++) {
      if (this.swallowed === FAMILY && this.phase !== Phase.Swallow) break;
      const fx = this.famPX[i]! + (this.famX[i]! - this.famPX[i]!) * a;
      const fy = this.famPY[i]! + (this.famY[i]! - this.famPY[i]!) * a;
      ctx.beginPath();
      ctx.arc(fx, fy - C.familyR, C.familyR, 0, Math.PI * 2);
      ctx.fill();
      calls++;
    }
    const mx = this.muPX + (this.muX - this.muPX) * a;
    if (mx - C.muW / 2 < this.roomW) {
      const top = this.floorY - C.muH;
      ctx.fillStyle = C.colMu;
      ctx.fillRect(mx - C.muW / 2, top, C.muW, C.muH);
      ctx.fillStyle = C.colMuTurret;
      ctx.fillRect(mx - 22, top - 16, 44, 16);
      calls += 2;
      const scanning = this.phase === Phase.Scan || this.phase === Phase.Tell;
      if (scanning) {
        ctx.strokeStyle = C.colScan;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const sweep = Math.sin(this.total * 6) * 120;
        for (let i = -2; i <= 2; i++) {
          ctx.moveTo(mx, top - 10);
          ctx.lineTo(this.x + sweep + i * 50, this.floorY);
        }
        ctx.stroke();
        calls++;
      }
      if (this.phase === Phase.Tell || this.phase === Phase.Scan) {
        const tx = this.phase === Phase.Tell ? this.target : this.px + (this.x - this.px) * a;
        const blink = this.phase === Phase.Tell && ((this.t * 8) | 0) % 2 === 0;
        ctx.fillStyle = C.colPin;
        ctx.beginPath();
        ctx.moveTo(tx, this.floorY - 70);
        ctx.lineTo(tx + 9, this.floorY - 58);
        ctx.lineTo(tx, this.floorY - 46);
        ctx.lineTo(tx - 9, this.floorY - 58);
        ctx.closePath();
        if (!blink) ctx.fill();
        calls++;
      }
    }
    ctx.fillStyle = C.colDust;
    ctx.beginPath();
    ctx.arc(this.px + (this.x - this.px) * a, this.py + (this.y - this.py) * a - C.dustR, C.dustR, 0, Math.PI * 2);
    ctx.fill();
    calls++;
    if (this.total < C.fadeInS) {
      ctx.fillStyle = C.colFade;
      ctx.globalAlpha = 1 - this.total / C.fadeInS;
      ctx.fillRect(cx, cy, V.width, V.height);
      ctx.globalAlpha = 1;
      calls++;
    }
    return calls;
  }
  // @hot-end
}
