// Cold open (GDD 2, decisions 105-107, 116-122): about 60 s in the hub. The family rests
// under the radiator; Mu rolls in, scans with its turret, winds up on its own body (decision
// 137) and dashes at the dustball twice, the second time where the player's dodges taught it
// to aim; then it swallows the family and
// leaves. Playable but cannot be lost. The narrator frames it; the imu line closes it.
// Batch 102: the family and the dustball in felt (CONFIG.felt.coldOpenOn); Mu is the approved sprite.

import { CONFIG, str } from '../config';
import { VS } from '../core/viewSize';
import { Camera } from '../core/camera';
import { A, type Input } from '../core/input';
import { S, silentSfx, type SfxSink } from '../core/sfx';
import { Speaker, type SpeechQueue } from '../core/speech';
import { HeatMap } from './heatMap';
import { drawPlate, HINT_FONT } from './hints';
import { drawHubBack, drawHubLive, drawNest } from './hubArt';
import { HUB } from './rooms';
import { drawMuBody, MuLook } from './muArt';
import { EndCell, KIN_CELL, type FeltArt } from './felt';
import { newPose, P_DX, P_FLASH, P_LIFT, restPose, TellKind, tellPose } from './tells';

const T = CONFIG.tells;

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
// Batch 102: the family in warm felt (the ending's sprites), in nest order.
const KIN = [EndCell.Ma, EndCell.Kid, EndCell.Pa] as const;
const FE = CONFIG.felt.ending;
const KIN_SY = [FE.ma.sy, FE.kid.sy, FE.pa.sy] as const;

export class ColdOpen {
  readonly roomW = CONFIG.view.width * C.roomScreensX;
  // The playable stage: the family's screen (see CONFIG.coldOpen.stageScreensX).
  readonly stageW = CONFIG.view.width * C.stageScreensX;
  readonly roomH = CONFIG.view.height;
  readonly floorY = CONFIG.view.height - C.floorPx;
  readonly cam = new Camera(CONFIG.view.width, CONFIG.view.height, CONFIG.camera);
  readonly heat = new HeatMap(this.stageW, C.heatBinPx);
  phase: PhaseId = Phase.Rest;
  t = 0;
  total = 0;
  // Dustball (centre x, bottom y).
  x: number = C.dustStartX;
  y = 0;
  px: number = C.dustStartX;
  py = 0;
  vx = 0;
  vy = 0;
  onGround = true;
  // Decision 149: the move and jump hints show until each is first used.
  moved = false;
  jumped = false;
  stun = 0;
  bumps = 0;
  dodges = 0;
  facing = 1;
  // Mu (centre x).
  muX = 0;
  muPX = 0;
  muDir = -1;
  // Mu's wheel angle, radians (they rev through a tell).
  wheelA = 0;
  dashIndex = 0;
  target = 0;
  // Batch 115: carried on the air in front of this dash (one dodge per dash).
  carried = false;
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
  // Batch 137: the jump lesson, once, if he has not jumped by CONFIG.coldOpen.jumpLineS.
  private saidJump = false;
  private overMu = false;
  private readonly muPose = newPose();
  private readonly look = new MuLook();

  // Batch 141: the stage's right edge is the view's right edge. On a touch screen the view is
  // wider than the design stage, and Mu must still wait, stop and leave past what is seen.
  private stageR(): number {
    return this.cam.viewW > this.stageW ? this.cam.viewW : this.stageW;
  }

  // Batch 141: the view's width changed (load, resize).
  setViewW(w: number): void {
    const off = this.muX >= this.stageR() + C.muW;
    this.cam.setViewW(w);
    this.cam.setRoom(this.stageW, this.roomH);
    this.cam.setViewW(w);
    if (off) this.muX = this.stageR() + C.muW;
  }

  constructor(speech: SpeechQueue, sfx: SfxSink = silentSfx) {
    this.speech = speech;
    this.sfx = sfx;
    this.cam.setRoom(this.stageW, this.roomH);
    this.reset();
  }

  reset(): void {
    this.moved = false;
    this.jumped = false;
    this.phase = Phase.Rest;
    this.t = 0;
    this.total = 0;
    this.x = C.dustStartX;
    this.px = this.x;
    this.y = this.floorY;
    this.py = this.y;
    this.vx = 0;
    this.vy = 0;
    this.stun = 0;
    this.bumps = 0;
    this.dodges = 0;
    this.muX = this.stageR() + C.muW;
    this.muPX = this.muX;
    this.wheelA = 0;
    this.dashIndex = 0;
    this.swallowed = 0;
    this.saidHome = false;
    this.saidJump = false;
    this.heat.reset();
    for (let i = 0; i < FAMILY; i++) {
      // Curled up in the hub's lint nest (decision 133).
      this.famX[i] = HUB.nestX - C.familySpacePx + i * C.familySpacePx;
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
    // Mu's dash is the cold open's peak: no new line starts in its tell; none is cut (148).
    this.speech.fightPeak = this.speech.tellActive;
    switch (this.phase) {
      case Phase.Rest:
        if (!this.saidHome) {
          this.saidHome = true;
          this.speech.say(Speaker.Narrator, 'n.open.home', now);
          this.sfx.play(S.chirpHappy);
        } else if (!this.saidJump && !this.jumped && this.t >= C.jumpLineS && this.speech.idle()) {
          this.saidJump = true;
          this.speech.waiveNarratorGap();
          this.speech.say(Speaker.Narrator, 'n.open.jump', now);
        }
        if (this.t >= C.muArriveS) this.go(Phase.Enter, now);
        break;
      case Phase.Enter:
        // Batch 115: the giant stops with its front as far right as the screen allows.
        if (this.driveMu(this.clampTarget(this.stageR() + C.muW), C.muDriveSpeed)) this.go(Phase.Scan, now);
        break;
      case Phase.Scan:
        this.learn(1);
        if (this.t >= C.scanS) {
          this.target = this.clampTarget(this.x + C.muW / 2);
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
          this.learnedTarget = this.clampTarget(this.heat.hottest(this.x) + C.muW / 2);
          this.target = this.learnedTarget;
          this.speech.say(Speaker.Mu, 'mu.pattern', now);
          this.go(Phase.Tell, now);
        }
        break;
      case Phase.Swallow:
        this.stepSwallow(now);
        break;
      case Phase.Leave:
        if (this.driveMu(this.stageR() + C.muW, C.muDriveSpeed)) this.go(Phase.After, now);
        break;
      case Phase.After:
        if (this.t >= C.beatGapS && this.speech.canNarrate(now)) {
          this.speech.say(Speaker.Narrator, 'n.open.predator', now);
          this.go(Phase.Imu, now);
        }
        break;
      case Phase.Imu:
        // Wait for the predator line to end, then a short quiet, then the imu line.
        if (!this.speech.idle()) {
          this.t = 0;
          break;
        }
        if (this.t >= C.imuPauseS) {
          this.speech.waiveNarratorGap();
          this.speech.say(Speaker.Narrator, 'n.open.imu', now);
          this.sfx.play(S.chirpSad);
          this.go(Phase.Done, now);
        }
        break;
      default:
        break;
    }
    this.solidMu();
    // Wheels roll with Mu, and rev up in place through a tell.
    if (this.phase === Phase.Tell) this.wheelA += T.muRevRad * Math.min(1, this.t / C.dashTellS);
    else this.wheelA += (this.muX - this.muPX) / T.muWheelR;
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
    if (nx > this.stageR() - r - 20) nx = this.muX - half;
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

  // Dashes never reach the family's corner before the swallow beat. Batch 115: Mu is wider
  // than the screen; it aims its front (left end) at a spot, keeps its turret on screen and the
  // rest of its body runs off the right edge (CONFIG.coldOpen.muOnscreenPx).
  private clampTarget(x: number): number {
    const min = 300 + C.muW / 2;
    const max = this.stageR() - C.muOnscreenPx + C.muW / 2;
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
      if (input.moveX !== 0) {
        this.facing = input.moveX > 0 ? 1 : -1;
        this.moved = true;
      }
      if (input.pressed[A.Jump] && this.onGround) {
        this.jumped = true;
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
    if (this.x > this.stageR() - r - 20) this.x = this.stageR() - r - 20;
    this.onGround = false;
    if (this.y >= this.floorY) {
      this.y = this.floorY;
      this.vy = 0;
      this.onGround = true;
    }
    // Batch 115: in the air in front of a dash, carried over its front bumper lip; then the
    // lip is a platform that rides with Mu (as in the fight, CONFIG.mu.rideOn).
    const lipY = this.floorY - C.lipH;
    const lipX = this.muX + this.muDir * (C.muW / 2 + C.lipW / 2);
    const ahead = (this.x - (this.muX + this.muDir * (C.muW / 2))) * this.muDir;
    if (this.phase === Phase.Dash && !this.onGround && this.y <= lipY + 2 && ahead > -r && ahead < C.lipW + r + C.muDashSpeed) {
      this.x = lipX;
      if (!this.carried) {
        this.carried = true;
        this.dodges++;
        this.learn(30);
      }
    } else if (this.phase !== Phase.Dash) this.carried = false;
    const onLipX = Math.abs(this.x - lipX) < C.lipW / 2 + r * 0.5;
    if (onLipX && this.vy >= 0 && this.y >= lipY && this.y - this.vy <= lipY + 1) {
      this.y = lipY;
      this.vy = 0;
      this.onGround = true;
      this.x += this.muX - this.muPX;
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
    // Batch 115: in the air above the lip in a dash he is carried, not bumped.
    if (this.phase === Phase.Dash && !this.onGround && this.y <= this.floorY - C.lipH + 2) return;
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
    return this.muX > -C.muW && this.muX < this.stageR() + C.muW;
  }

  draw(ctx: CanvasRenderingContext2D, alpha: number, scale: number, touch = false, art: FeltArt | null = null): number {
    const V = CONFIG.view;
    let calls = 0;
    const cx = Math.round(this.cam.viewX(alpha) * scale) / scale;
    const cy = Math.round(this.cam.viewY(alpha) * scale) / scale;
    ctx.setTransform(scale, 0, 0, scale, -cx * scale, -cy * scale);
    ctx.fillStyle = C.colBack;
    ctx.fillRect(cx, cy, VS.w, V.height);
    // Batch 106: the felt hub (the world's own bake) when it is ready, else the box backdrop.
    if (art !== null && art.roomReady(HUB)) calls += art.drawRoom(ctx, HUB, cx) + drawHubLive(ctx, art, this.floorY, this.roomW, false);
    else calls += drawHubBack(ctx, this.floorY, this.roomW, this.roomH, false);
    calls += drawNest(ctx, HUB.nestX, this.floorY, false, art);
    const a = alpha;
    // Batch 102: felt sprites when baked and switched on (CONFIG.felt.coldOpenOn); else shapes.
    const felt = CONFIG.felt.coldOpenOn && art !== null;
    const kin = felt && art.ending !== null;
    ctx.fillStyle = C.colFamily;
    for (let i = 0; i < FAMILY; i++) {
      if (this.swallowed === FAMILY && this.phase !== Phase.Swallow) break;
      const fx = this.famPX[i]! + (this.famX[i]! - this.famPX[i]!) * a;
      const fy = this.famPY[i]! + (this.famY[i]! - this.famPY[i]!) * a;
      if (kin) {
        const ky = fy - CONFIG.felt.coreR * KIN_SY[i]!;
        calls += art.drawEnd(ctx, KIN[i]!, fx - KIN_CELL / 2, ky - KIN_CELL / 2, KIN_CELL, KIN_CELL);
        continue;
      }
      ctx.beginPath();
      ctx.arc(fx, fy - C.familyR, C.familyR, 0, Math.PI * 2);
      ctx.fill();
      calls++;
    }
    const mx = this.muPX + (this.muX - this.muPX) * a;
    if (mx - C.muW / 2 < this.roomW) calls += this.drawMu(ctx, mx);
    const dx = this.px + (this.x - this.px) * a;
    const dy = this.py + (this.y - this.py) * a;
    if (felt && art.dust !== null) {
      // The same sprite and centre the world draws (full health), so the hand-off is seamless.
      calls += art.drawDust(ctx, dx, dy - CONFIG.player.bodyH / 2, C.dustWisps, 1, 1);
    } else {
      ctx.fillStyle = C.colDust;
      ctx.beginPath();
      ctx.arc(dx, dy - C.dustR, C.dustR, 0, Math.PI * 2);
      ctx.fill();
      calls++;
    }
    // Move and jump hints above the dustball, after the fade-in, until each is used.
    if (this.total >= C.fadeInS && (!this.moved || !this.jumped)) {
      ctx.font = HINT_FONT;
      ctx.textAlign = 'center';
      const hx = this.px + (this.x - this.px) * a;
      const hy = this.py + (this.y - this.py) * a - C.dustR * 2 - C.hintGapPx;
      if (!this.moved) calls += drawPlate(ctx, str(touch ? 'hint.moveTouch' : 'hint.move'), hx, hy);
      if (!this.jumped) calls += drawPlate(ctx, str(touch ? 'hint.jumpTouch' : 'hint.jump'), hx, this.moved ? hy : hy - C.hintStepPx);
    }
    if (this.total < C.fadeInS) {
      ctx.fillStyle = C.colFade;
      ctx.globalAlpha = 1 - this.total / C.fadeInS;
      ctx.fillRect(cx, cy, VS.w, V.height);
      ctx.globalAlpha = 1;
      calls++;
    }
    return calls;
  }

  // Mu's tells are on its body only (decision 137): scanning, a red slit sweeps the turret
  // face; in a tell the slit and the front lens turn to the target, the lens glows red
  // (decision 139), Mu rocks back with its nose lifted on the rear wheel, revs its wheels,
  // and the lens glints just before the dash. Nothing is drawn on the floor or at the
  // target. The body itself is drawn by muArt.ts (shared with the fight).
  drawMu(ctx: CanvasRenderingContext2D, mx: number): number {
    const p = this.muPose;
    const k = this.look;
    const tell = this.phase === Phase.Tell;
    const face = tell ? (this.target >= this.muX ? 1 : -1) : this.muDir;
    if (tell) tellPose(TellKind.MuDash, this.t, C.dashTellS, face, p);
    else restPose(p);
    k.face = face;
    k.dx = p[P_DX]!;
    k.lift = p[P_LIFT]!;
    k.wheelA = this.wheelA;
    k.slit = this.phase === Phase.Scan || tell;
    const reach = C.turretHalfW - T.muSlitW / 2;
    k.slitOff = tell ? face * reach : Math.sin(this.total * Math.PI * 2 * T.muScanHz) * reach;
    k.lensRed = tell;
    k.glint = p[P_FLASH]! > 0;
    k.brush = 0;
    return drawMuBody(ctx, mx, this.floorY, k);
  }
  // @hot-end
}
