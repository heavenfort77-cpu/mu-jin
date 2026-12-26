// The ending (batch 17; GDD 2, decision 6): Mu overheats; its bin spills the family into a
// sunbeam; the player gives one input, "stay in the light"; then the Giant's footsteps, and
// a broom (amor fati). Then the ending screen: clear time, deaths, the Needle-only and skip
// badges (decision 100); Continue returns to the hub with the world open (decision 77).
// Box prototype; the narrator lines are the script's proposals (ending.*).

import { CONFIG, str, type StringKey } from '../config';
import { VS } from '../core/viewSize';
import { A, type Input } from '../core/input';
import { S, type SfxSink } from '../core/sfx';
import { BROOM_PAD, EndCell, KIN_CELL, type FeltArt } from './felt';
import type { Player } from './player';
import type { RoomDef } from './rooms';

const N = CONFIG.ending;
const HZ = CONFIG.loop.stepHz;
const FAMILY = 3;
const FE = CONFIG.felt.ending;
// Batch 93: who stands where, left to right (Ma, the Kid between them, Pa).
const KIN = [EndCell.Ma, EndCell.Kid, EndCell.Pa] as const;
const KIN_SY = [FE.ma.sy, FE.kid.sy, FE.pa.sy] as const;

export const EndState = { Off: 0, Spill: 1, Prompt: 2, Light: 3, Steps: 4, Broom: 5, Fade: 6, Screen: 7 } as const;

function steps(s: number): number {
  return Math.round(s * HZ);
}

export class Ending {
  state: number = EndState.Off;
  t = 0;
  sunX = 0;
  // He stands (or jumps) in the sunbeam: the one input is asked for only here.
  inBeam = false;
  // Family members: x, y, and where they fly from.
  readonly famX = new Float32Array(FAMILY);
  readonly famY = new Float32Array(FAMILY);
  private fromX = 0;
  private fromY = 0;
  broomX = 0;
  thuds = 0;
  // Steps since the ending began (never reset; drives the motes).
  clock = 0;
  // A narrator line to say (the world hands it on and clears it), or null.
  line: StringKey | null = null;
  // The ending screen's lines, built once when it opens (no strings per frame).
  private stat1 = '';
  private stat2 = '';
  private badges = '';
  private readonly spillSteps = steps(N.spillS);
  private readonly lightSteps = steps(N.lightS);
  private readonly stepGap = steps(N.stepGapS);
  private readonly broomSteps = steps(N.broomS);
  private readonly broomHalf = Math.round(steps(N.broomS) / 2);
  private readonly fadeSteps = steps(N.fadeS);

  active(): boolean {
    return this.state !== EndState.Off;
  }

  // The player gives no other input once he has chosen to stay in the light.
  locksPlayer(): boolean {
    return this.state >= EndState.Light;
  }

  begin(room: RoomDef, muX: number): void {
    this.state = EndState.Spill;
    this.t = 0;
    this.clock = 0;
    this.thuds = 0;
    this.sunX = this.sunAt(room);
    this.fromX = muX;
    this.fromY = room.floorY - CONFIG.coldOpen.muH;
    this.famX.fill(muX);
    this.famY.fill(this.fromY);
    this.line = 'n.end.overheat';
  }

  private sunAt(room: RoomDef): number {
    return room.muGateX + (room.w - room.muGateX) * N.sunAt;
  }

  // Mu is beaten and the ending not yet seen: the family already stands in the sunbeam and
  // waits for the one input (Continue, coming back into the room, a respawn).
  wait(room: RoomDef): void {
    this.go(EndState.Prompt);
    this.line = null;
    this.inBeam = false;
    this.thuds = 0;
    this.sunX = this.sunAt(room);
    for (let i = 0; i < FAMILY; i++) {
      this.famX[i] = this.sunX + (i - 1) * N.familyGapPx;
      this.famY[i] = room.floorY;
    }
  }

  // Outside its room the ending does not run.
  stop(): void {
    this.go(EndState.Off);
    this.line = null;
  }

  // @hot
  step(room: RoomDef, p: Player, input: Input, sfx: SfxSink): void {
    if (this.state === EndState.Off) return;
    this.t++;
    this.clock++;
    this.inBeam = Math.abs(p.x - this.sunX) < N.sunHalfW;
    const s = this.state;
    if (s === EndState.Spill) {
      // The family arcs out of the bin into the sunbeam.
      const k = Math.min(1, this.t / this.spillSteps);
      for (let i = 0; i < FAMILY; i++) {
        const tx = this.sunX + (i - 1) * N.familyGapPx;
        this.famX[i] = this.fromX + (tx - this.fromX) * k;
        this.famY[i] = this.fromY + (room.floorY - this.fromY) * k - Math.sin(k * Math.PI) * N.arcPx;
      }
      if (this.t >= this.spillSteps) this.go(EndState.Prompt);
    } else if (s === EndState.Prompt) {
      if (this.inBeam && p.onGround && input.pressed[A.Up] === 1) {
        this.line = 'n.end.light';
        sfx.play(S.chirpHappy);
        this.go(EndState.Light);
      }
    } else if (s === EndState.Light) {
      if (this.t >= this.lightSteps) this.go(EndState.Steps);
    } else if (s === EndState.Steps) {
      if (this.t % this.stepGap === 0) {
        this.thuds++;
        sfx.play(S.muBump);
        if (this.thuds === N.thuds) {
          this.line = 'n.end.broom';
          this.broomX = room.w + N.broomW;
          this.go(EndState.Broom);
        }
      }
    } else if (s === EndState.Broom) {
      this.broomX = room.w + N.broomW - ((room.w + N.broomW * 2) * this.t) / this.broomSteps;
      if (this.t === this.broomHalf) sfx.play(S.feltPuff);
      if (this.t >= this.broomSteps) this.go(EndState.Fade);
    } else if (s === EndState.Fade) {
      if (this.t >= this.fadeSteps) this.go(EndState.Screen);
    } else if (s === EndState.Screen) {
      if (this.t > N.screenMinS * HZ && (input.pressed[A.Jump] === 1 || input.pressed[A.Slash] === 1)) this.state = EndState.Off;
    }
  }

  // The thud shake: px for this step (0 outside the footsteps).
  shake(): number {
    if (this.state !== EndState.Steps) return 0;
    const k = this.t % this.stepGap;
    return k < N.thudShakeSteps ? N.thudShakePx * (1 - k / N.thudShakeSteps) : 0;
  }

  // The ending screen's numbers, set once when it opens (called by the world).
  setStats(seconds: number, deaths: number, needleOnly: boolean, skip: boolean): void {
    const m = (seconds / 60) | 0;
    const sec = (seconds | 0) % 60;
    this.stat1 = str('end.time') + ' ' + m + ':' + (sec < 10 ? '0' : '') + sec;
    this.stat2 = str('end.deaths') + ' ' + deaths;
    this.badges = (needleOnly ? str('end.needleOnly') + '   ' : '') + (skip ? str('end.skip') : '');
  }

  private go(s: number): void {
    this.state = s;
    this.t = 0;
  }

  // World space: the sunbeam, the family, the broom; in felt when the atlas is baked
  // (batch 93, CONFIG.felt.ending.on), else the box prototype.
  draw(ctx: CanvasRenderingContext2D, room: RoomDef, art: FeltArt | null): number {
    if (this.state === EndState.Off || this.state === EndState.Screen) return 0;
    if (art !== null && art.ending !== null) return this.drawFelt(ctx, room, art);
    ctx.fillStyle = N.colSun;
    ctx.fillRect(this.sunX - N.sunHalfW, 0, N.sunHalfW * 2, room.floorY);
    ctx.fillStyle = CONFIG.coldOpen.colFamily;
    ctx.beginPath();
    const bob = this.bob();
    for (let i = 0; i < FAMILY; i++) {
      const y = this.famY[i]! - CONFIG.coldOpen.familyR + bob;
      ctx.moveTo(this.famX[i]! + CONFIG.coldOpen.familyR, y);
      ctx.arc(this.famX[i]!, y, CONFIG.coldOpen.familyR, 0, Math.PI * 2);
    }
    ctx.fill();
    let calls = 2;
    if (this.state === EndState.Broom) {
      ctx.fillStyle = N.colBroom;
      ctx.fillRect(this.broomX - N.broomW / 2, room.floorY - N.broomH, N.broomW, N.broomH);
      ctx.fillStyle = N.colHandle;
      ctx.fillRect(this.broomX - N.handleW / 2, 0, N.handleW, room.floorY - N.broomH);
      calls += 2;
    }
    return calls;
  }

  private bob(): number {
    return this.state >= EndState.Light ? Math.sin(this.t * 0.1) * 2 : 0;
  }

  private drawFelt(ctx: CanvasRenderingContext2D, room: RoomDef, art: FeltArt): number {
    const fy = room.floorY;
    const sw = N.sunHalfW * 2 * (1 + FE.sunSoft);
    let calls = art.drawEnd(ctx, EndCell.Shaft, this.sunX - sw / 2, 0, sw, fy);
    const pw = N.sunHalfW * 2 * FE.poolK;
    calls += art.drawEnd(ctx, EndCell.Pool, this.sunX - pw / 2, fy - FE.poolH, pw, FE.poolH * 2);
    // Motes rise through the beam, each on its own lane and phase; they wrap at the top.
    const rise = (this.clock / HZ) * FE.moteRise;
    const d = FE.moteR * 2;
    for (let i = 0; i < FE.motes; i++) {
      const lane = ((i * 0.618034) % 1) * 2 - 1;
      const x = this.sunX + lane * N.sunHalfW * 0.85 + Math.sin(this.clock * 0.02 + i * 1.7) * FE.moteSway;
      const y = fy - ((rise + (i * fy) / FE.motes) % fy);
      calls += art.drawEnd(ctx, EndCell.Mote, x - d, y - d, d * 2, d * 2);
    }
    const bob = this.bob();
    for (let i = 0; i < FAMILY; i++) {
      const cy = this.famY[i]! - CONFIG.felt.coreR * KIN_SY[i]! + bob;
      calls += art.drawEnd(ctx, KIN[i]!, this.famX[i]! - KIN_CELL / 2, cy - KIN_CELL / 2, KIN_CELL, KIN_CELL);
    }
    if (this.state === EndState.Broom) {
      const hw = N.broomW + BROOM_PAD * 2;
      const hh = N.broomH + BROOM_PAD * 2;
      const top = fy - N.broomH - BROOM_PAD;
      calls += art.drawEnd(ctx, EndCell.Handle, this.broomX - N.handleW / 2, 0, N.handleW, top + 14);
      calls += art.drawEnd(ctx, EndCell.Broom, this.broomX - hw / 2, top, hw, hh);
    }
    return calls;
  }

  // Screen space: the prompt, and the ending screen.
  drawScreen(ctx: CanvasRenderingContext2D, touch: boolean): number {
    const V = CONFIG.view;
    if (this.state === EndState.Prompt) {
      ctx.fillStyle = N.colPrompt;
      ctx.font = N.promptFont;
      ctx.textAlign = 'center';
      ctx.fillText(str(!this.inBeam ? 'end.walk' : touch ? 'end.promptTouch' : 'end.prompt'), VS.w / 2, N.promptY);
      return 1;
    }
    if (this.state === EndState.Fade || this.state === EndState.Screen) {
      ctx.globalAlpha = this.state === EndState.Fade ? Math.min(1, this.t / this.fadeSteps) : 1;
      ctx.fillStyle = N.colScreen;
      ctx.fillRect(0, 0, VS.w, V.height);
      ctx.globalAlpha = 1;
      if (this.state === EndState.Fade) return 1;
      ctx.fillStyle = N.colPrompt;
      ctx.textAlign = 'center';
      ctx.font = N.titleFont;
      ctx.fillText(str('end.title'), VS.w / 2, V.height * 0.3);
      ctx.font = N.promptFont;
      ctx.fillText(this.stat1, VS.w / 2, V.height * 0.45);
      ctx.fillText(this.stat2, VS.w / 2, V.height * 0.52);
      ctx.fillText(this.badges, VS.w / 2, V.height * 0.62);
      ctx.fillText(str(touch ? 'end.continueTouch' : 'end.continue'), VS.w / 2, V.height * 0.8);
      return 6;
    }
    return 0;
  }
  // @hot-end
}
