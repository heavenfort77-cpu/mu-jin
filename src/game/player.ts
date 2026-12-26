// The dustball's kit for the core-loop prototype (batch 6, GDD 3-4): run, jump with short
// hops, coyote time and buffer; the Needle's side, up and down slashes; the Drift (decision 130); health in
// wisps with i-frames; Dust and the held heal; hazard resets to safe ground; death.
// Position: x is the centre, y the feet. Speeds are px per 60 Hz step.

import { CONFIG } from '../config';
import { A, type Input } from '../core/input';
import { S, silentSfx, type SfxSink } from '../core/sfx';
import { armorDamage } from './gear';
import { Traps } from './traps';
import type { RoomDef } from './rooms';

const P = CONFIG.player;
const HZ = CONFIG.loop.stepHz;

// Slam (batch 24): the Compress ground slam's hit at the feet on landing.
export const SlashDir = { None: 0, Side: 1, Up: 2, Down: 3, Slam: 4 } as const;
export const Weapon = { Needle: 0, Lens: 1, Shield: 2, Pin: 3, Wire: 4 } as const;
export type SlashDirT = (typeof SlashDir)[keyof typeof SlashDir];

export const PState = { Play: 0, Hazard: 1, Dead: 2, Rest: 3 } as const;
// What last hurt him (set by the world and traps before a hit; the narrator reads it on a
// death: minions and traps astonish it, bosses and Mu do not, decision 141).
// Bug (batch 61): a silverfish, roach or flea body (was Mite), so the narrator names them apart.
export const Cause = { None: 0, Mite: 1, Hairball: 2, Boss: 3, Mu: 4, Tape: 5, Vent: 6, Snap: 7, Spark: 8, Bug: 9 } as const;
export type PStateT = (typeof PState)[keyof typeof PState];

// Seconds to whole steps.
function steps(s: number): number {
  return Math.round(s * HZ);
}

export class Player {
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
  facing = 1;
  onGround = false;
  state: PStateT = PState.Play;
  stateT = 0;
  wisps: number = P.maxWisps;
  dust: number = 0;
  // Gauge cap: P.dustMax, or the crack cap while a Remnant is unbroken (GDD 4).
  dustCap: number = P.dustMax;
  // Attack button (batch 10): combo step of the last swing (0 none), steps left to chain the
  // next, hold-charge steps and whether the heavy is ready; the current swing's needle-hits
  // and its extra reach and thickness.
  comboStep = 0;
  comboT = 0;
  chargeT = 0;
  charged = false;
  swingHits = 1;
  swingReach = 0;
  swingThick = 0;
  finishers = 0;
  heavies = 0;
  // Steps since the last swing started (smear and pose), and whether it was a heavy.
  swingAge = 99;
  swingHeavy = false;
  // A buffered tap: steps it stays queued.
  slashBuf = 0;
  // Weapon: 0 Needle, 1 Lens (batch 9b). Light pips for the backflip shot.
  weapon = 0;
  pips = 0;
  // A shot to fire this step: 0 none, 1 bolt, 2 big bolt (backflip shot); the world fires it.
  shotPending = 0;
  shotDir: SlashDirT = SlashDir.None;
  shots = 0;
  flips = 0;
  // Backflip steps left and its direction.
  flipT = 0;
  flipDir = 0;
  // Snare steps left: run speed is slowed, never stopped; any slash cuts it (decision 68).
  snareT = 0;
  snares = 0;
  iframes = 0;
  stun = 0;
  recoil = 0;
  recoilDir = 0;
  // Slash: direction, steps left in the hit window, cooldown, id per press.
  slashDir: SlashDirT = SlashDir.None;
  slashFacing = 1;
  slashActive = 0;
  slashCool = 0;
  slashId = 0;
  // Heal channel steps so far; 0 when not healing.
  healT = 0;
  // Safe ground for hazard resets.
  safeX = 0;
  safeY = 0;
  // Counters for tests and the narrator later.
  heals = 0;
  // Drift: true while floating; drifts counts floats started.
  drifting = false;
  // Batch 115: in a giant roll's bow wave this step (the world sets it); steps ridden.
  bowLift = false;
  // Batch 152: steps of this airtime's float spent climbing, and whether it is climbing now.
  floatT = 0;
  private floating = false;
  bowRides = 0;
  // Batch 116: times a boss strand tugged him off a platform.
  tugs = 0;
  // Draft Dash (batch 38): owned; steps of rush left; spent this airtime; its direction; uses.
  airDash = false;
  airDashT = 0;
  airDashSpent = false;
  airDashDir = 1;
  airDashes = 0;
  // Batch 42, the Static Mage: Robe worn and its barrier up; Static fill factor; Balloon
  // Scrap; blink reach factor; all 5 pieces; blink wait; uses; a Chain arc waiting for the
  // world to resolve; barrier soaks.
  robe = false;
  barrierUp = false;
  staticK = 1;
  balloon = false;
  blinkK = 1;
  mageFull = false;
  blinkCool = 0;
  blinks = 0;
  arcs = 0;
  arcPending = false;
  barrierSoaks = 0;
  private arcHoldT = 0;
  // Batch 44, the Lens Archer: Goggles worn and the room's ward still up (the world raises it
  // on each room entry); all 5 pieces; Spoon, Glow-star; sunbeam drain and pip charge factors;
  // a Focus beam waiting for the world; uses.
  ward = false;
  wardUp = false;
  archerFull = false;
  spoon = false;
  glowstar = false;
  drainK = 1;
  pipK = 1;
  beamPending = false;
  beams = 0;
  wards = 0;
  private beamHoldT = 0;
  // Batch 123: the Ability hold in progress began as a press Compress did not use (a fold or
  // an unfold is not the start of a Focus beam, a backflip or a chain arc).
  private abilityOwn = false;
  drifts = 0;
  // Static Cling (batch 13): owned; the wall side touched this step (-1, 0, 1); clinging
  // (sliding down it); push-away steps left after a wall-jump and its direction.
  cling = false;
  // Clump Compress (batch 24, GDD 7: the Warden's gain): owned; a pellet now; slamming down.
  // The terrain box height follows: P.bodyH, or CONFIG.compress.pelletH as a pellet.
  compress = false;
  compressed = false;
  slamming = false;
  bodyH: number = P.bodyH;
  // The solid index landed on this step (-1 none), and a slam that landed this step.
  landSolid = -1;
  slamLanded = false;
  compresses = 0;
  slams = 0;
  wallSide = 0;
  clinging = false;
  // Batch 53: Dust gained is scaled by this (Mu's uncut cords swallow it; 1 elsewhere).
  dustK = 1;
  wallJumpT = 0;
  wallJumpDir = 0;
  wallJumps = 0;
  // Steps spent rising in warm air (tests).
  updraftSteps = 0;
  // Knight kit (batch 15): armor worn (DR, GDD 4), knockback factor (Knight 2-piece), shield
  // charge steps left, charge cooldown, counters.
  armor = 0;
  knockK = 1;
  dashT = 0;
  dashCool = 0;
  charges = 0;
  bashes = 0;
  // Static (GDD 5): fills from carpet and wall slides, never heals; the wall-jump pounce
  // spends it. sinceWallJump: steps since the last wall-jump.
  static = 0;
  sinceWallJump = 999;
  // Rogue kit (batch 27, GDD 6): step-through steps left, its direction and cooldown; Ability
  // held steps since the press (Pin Flurry); flurry stabs left, steps to the next, cooldown;
  // set by the world from the loadout: all 5 pieces worn, the Cloak's every-Nth miss (0 off),
  // extra needle-hits on a back (0 without the 2-piece), Watch Gear, Dryer Sheet.
  stepT = 0;
  stepDir = 1;
  stepCool = 0;
  stepThroughs = 0;
  abilityHoldT = 0;
  flurryLeft = 0;
  flurryGap = 0;
  flurryCool = 0;
  flurries = 0;
  rogueFull = false;
  evadeEvery = 0;
  evadeCount = 0;
  evades = 0;
  critBonus = 0;
  watchGear = false;
  dryer = false;
  pounces = 0;
  hurts = 0;
  hazardHits = 0;
  cause: number = Cause.None;
  deaths = 0;
  // First uses, for the one-time glyphs (decision 108): slash, drift, heal, rest.
  // First uses: 0 slash, 1 drift, 2 heal, 3 rest, 4 backflip shot, 5 heavy attack.
  // 6 compress, 7 slam (batch 24).
  readonly used = new Uint8Array(8);
  private coyote = 0;
  private buffer = 0;
  private rising = false;
  private readonly sfx: SfxSink;
  // Batch 90: steps since the last footstep, and the footstep spacing in steps.
  private stepTick = 0;
  private readonly stepEvery = Math.max(1, Math.round(CONFIG.audio.stepEveryS * CONFIG.loop.stepHz));
  readonly slashActiveSteps = steps(P.slashActiveS);
  readonly slashCoolSteps = steps(P.slashCooldownS);
  readonly comboWindowSteps = steps(CONFIG.combo.windowS);
  readonly slashBufSteps = steps(CONFIG.combo.bufferS);
  readonly finisherCoolSteps = steps(CONFIG.combo.finisherCoolS);
  readonly chargeSteps = steps(CONFIG.combo.chargeS);
  // Held longer than a tap: only then does charging slow him and show the ring.
  readonly holdSteps = steps(CONFIG.combo.chargeShowS);
  readonly heavyCoolSteps = steps(CONFIG.combo.heavyCoolS);
  readonly heavyActiveSteps = steps(CONFIG.combo.heavyActiveS);
  readonly lensCoolSteps = steps(CONFIG.lens.coolS);
  readonly flipSteps = steps(CONFIG.lens.flipIframesS);
  readonly wallJumpLockSteps = steps(P.wallJumpLockS);
  readonly bashCoolSteps = steps(CONFIG.knight.bashCoolS);
  readonly dashSteps = steps(CONFIG.knight.chargeS);
  readonly dashCoolSteps = steps(CONFIG.knight.chargeCoolS);
  readonly pounceSteps = steps(CONFIG.stat.pounceS);
  readonly stepSteps = steps(CONFIG.rogue.stepS);
  readonly stepCoolSteps = steps(CONFIG.rogue.stepCoolS);
  readonly stepCoolWatchSteps = steps(CONFIG.rogue.stepCoolS * CONFIG.rogue.watchCoolK);
  readonly stabCoolSteps = steps(P.slashCooldownS * CONFIG.rogue.stabCoolK);
  readonly flurryHoldSteps = steps(CONFIG.rogue.flurryHoldS);
  readonly flurryGapSteps = steps(CONFIG.rogue.flurryGapS);
  readonly flurryCoolSteps = steps(CONFIG.rogue.flurryCoolS);
  readonly evadeIframeSteps = steps(CONFIG.rogue.evadeIframeS);
  // Heal channel, steps: 1.0 s + 0.125 s per 25 armor (GDD 4); set with the armor.
  healSteps = steps(P.healS);
  readonly iframeSteps = steps(P.iframesS);
  readonly hazardSteps = steps(P.hazardResetS);
  readonly deathSteps = steps(P.deathS);
  private readonly coyoteSteps = steps(P.coyoteS);
  private readonly airDashSteps = steps(CONFIG.dash.dashS);
  private readonly blinkCoolSteps = steps(CONFIG.mage.blinkCoolS);
  private readonly blinkIframes = steps(CONFIG.mage.blinkIframeS);
  private readonly arcHoldSteps = steps(CONFIG.mage.arcHoldS);
  private readonly barrierIframes = steps(CONFIG.mage.barrierIframeS);
  private readonly beamHoldSteps = steps(CONFIG.archer.beamHoldS);
  private readonly airDashIframes = steps(CONFIG.dash.iframeS);
  private readonly bufferSteps = steps(P.jumpBufferS);
  private readonly stunSteps = steps(P.hurtStunS);
  private readonly recoilSteps = steps(P.recoilS);

  constructor(sfx: SfxSink = silentSfx) {
    this.sfx = sfx;
  }

  place(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.safeX = x;
    this.safeY = y;
    this.wallJumpT = 0;
    this.clinging = false;
    this.abilityOwn = false;
    this.dashT = 0;
    this.airDashT = 0;
    this.airDashSpent = false;
    this.stepT = 0;
    this.flurryLeft = 0;
    this.abilityHoldT = 0;
    this.slashActive = 0;
    this.slashDir = SlashDir.None;
    this.healT = 0;
    this.stun = 0;
    this.recoil = 0;
    this.coyote = 0;
    this.buffer = 0;
    this.rising = false;
    this.drifting = false;
    this.compressed = false;
    this.slamming = false;
    this.bodyH = P.bodyH;
    this.landSolid = -1;
    this.slamLanded = false;
  }

  // Core centre y (the hitbox).
  coreY(): number {
    return this.y - this.bodyH / 2;
  }

  healing(): boolean {
    return this.healT > 0;
  }

  // @hot
  step(input: Input, room: RoomDef): void {
    this.px = this.x;
    this.py = this.y;
    this.stateT++;
    if (this.iframes > 0) this.iframes--;
    if (this.slashCool > 0) this.slashCool--;
    if (this.slashActive > 0) this.slashActive--;
    if (this.comboT > 0) this.comboT--;
    if (this.dashCool > 0) this.dashCool--;
    if (this.stepCool > 0) this.stepCool--;
    if (this.flurryCool > 0) this.flurryCool--;
    if (this.blinkCool > 0) this.blinkCool--;
    if (this.sinceWallJump < 999) this.sinceWallJump++;
    if (this.swingAge < 99) this.swingAge++;
    if (this.state !== PState.Play) {
      this.vx = 0;
      this.vy = 0;
      return;
    }
    if (this.stun > 0) this.stun--;
    if (this.snareT > 0) this.snareT--;
    this.stepHeal(input);
    const free = this.stun === 0 && this.healT === 0;
    this.slamLanded = false;
    if (free) {
      this.vx = input.moveX * P.runSpeed * (this.snareT > 0 ? CONFIG.hairball.snareSlow : 1) * (this.chargeT > this.holdSteps ? CONFIG.combo.chargeSlow : 1) * (this.compressed ? CONFIG.compress.pelletSpeed : 1);
      if (input.moveX !== 0) this.facing = input.moveX > 0 ? 1 : -1;
    } else if (this.healT > 0) {
      this.vx = 0;
    }
    if (this.recoil > 0) {
      this.recoil--;
      this.vx += this.recoilDir * P.recoilVel;
    }
    // Backflip: the hop back overrides running for its short window.
    if (this.flipT > 0) {
      this.flipT--;
      this.vx = this.flipDir * CONFIG.lens.flipVx;
    }
    if (this.wallJumpT > 0) {
      this.wallJumpT--;
      this.vx = this.wallJumpDir * P.wallJumpVx;
    }
    if (this.dashT > 0) {
      this.dashT--;
      this.vx = this.slashFacing * CONFIG.knight.chargeVx;
    }
    this.stepStep();
    this.stepCling(input, free, room);
    this.stepJump(input, free);
    if (input.pressed[A.Slash] && (this.slashCool > 0 || !free)) this.slashBuf = this.slashBufSteps;
    const tap = input.pressed[A.Slash] === 1 || this.slashBuf > 0;
    if (this.slashBuf > 0) this.slashBuf--;
    if (free && tap && this.slashCool === 0) {
      this.slashBuf = 0;
      this.startSlash(input);
    }
    this.stepCharge(input, free);
    // Down + Ability is Compress once owned; a pellet's Ability (or Jump) unfolds it.
    const compressIn = this.stepCompress(input, free, room);
    if (input.pressed[A.Ability]) this.abilityOwn = !compressIn;
    else if (input.held[A.Ability] === 0) this.abilityOwn = false;
    // With all 5 Archer pieces the backflip waits for a short release (stepBeam), so a hold
    // can become the Focus beam.
    if (!compressIn && free && input.pressed[A.Ability] && this.weapon === Weapon.Lens && !this.archerFull && this.pips > 0 && this.slashCool === 0) this.backflip();
    if (!compressIn && free && input.pressed[A.Ability] && this.weapon === Weapon.Shield && this.dashCool === 0 && this.slashCool === 0) this.shieldCharge();
    if (!compressIn && free && input.pressed[A.Ability] && this.weapon === Weapon.Pin && this.stepCool === 0) this.stepThrough();
    if (!compressIn && free && input.pressed[A.Ability] && this.weapon === Weapon.Wire && this.blinkCool === 0) this.blink(room);
    this.stepFlurry(input, free);
    this.stepArc(input, free);
    this.stepBeam(input, free);
    this.vy += P.gravity;
    if (this.vy > P.maxFall) this.vy = P.maxFall;
    if (this.slamming) {
      this.vx = 0;
      this.vy = CONFIG.compress.slamVy;
    }
    if (this.stepT > 0 && this.vy > 0) this.vy = 0;
    this.stepDrift(input, free, room);
    if (this.airDashT > 0) {
      this.airDashT--;
      this.vx = this.airDashDir * CONFIG.dash.speed;
      this.vy = 0;
      this.drifting = false;
    }
    if (this.clinging && this.vy > P.wallSlide) this.vy = P.wallSlide;
    const wasGround = this.onGround;
    const fallV = this.vy;
    this.moveX(this.vx, room);
    this.moveY(this.vy, room);
    // Batch 90: the felt land on touching down, and footsteps while walking (CONFIG.audio).
    if (this.onGround && !wasGround && !this.slamming && fallV >= CONFIG.audio.landMinVy) this.sfx.play(S.feltLand);
    if (CONFIG.audio.stepsOn && this.onGround && this.vx !== 0 && !this.compressed) {
      if (++this.stepTick >= this.stepEvery) {
        this.stepTick = 0;
        this.sfx.play(S.feltStep);
      }
    } else this.stepTick = 0;
    if (this.slamming && this.onGround) this.slamLand();
    if (this.onGround) this.markSafe(room);
    this.stepStatic(room);
  }

  // Static fills from carpet friction (running on a carpet room's floor) and wall slides.
  private stepStatic(room: RoomDef): void {
    const ST = CONFIG.stat;
    if (!this.cling) return;
    let add = 0;
    if (this.onGround && this.vx !== 0 && room.carpet) add = ST.carpetPerStep;
    else if (this.clinging) add = ST.slidePerStep;
    this.static = Math.min(ST.max, this.static + add * this.staticK);
    // The Robe (batch 42): a full meter recharges a spent barrier, and is spent doing it.
    if (this.robe && !this.barrierUp && this.static >= ST.max) {
      this.barrierUp = true;
      this.static = 0;
    }
  }

  // Clump Compress (batch 24). On the ground Down + Ability folds him into a pellet (low
  // terrain box, slow) that fits cracks; Ability or Jump unfolds him where there is room. In
  // the air Down + Ability slams straight down; the landing hits at his feet as a heavy blow
  // (breaks cobwebs, the world checks). Returns true when the Ability press was used here.
  private stepCompress(input: Input, free: boolean, room: RoomDef): boolean {
    if (!this.compress || !CONFIG.compress.on) return false;
    const down = input.held[A.Down] === 1;
    const ability = input.pressed[A.Ability] === 1;
    if (this.compressed) {
      if (free && (ability || input.pressed[A.Jump] === 1)) this.unfold(room);
      return ability;
    }
    if (!free || !ability || !down || this.slamming) return false;
    if (this.onGround) {
      this.compressed = true;
      this.bodyH = CONFIG.compress.pelletH;
      this.compresses++;
      this.used[6] = 1;
      this.sfx.play(S.compressFold);
    } else {
      this.slamming = true;
      this.slams++;
      this.drifting = false;
      this.sfx.play(S.slamDive);
    }
    return true;
  }

  // Back to full size, if nothing solid (the room's ceiling too) is in the way above.
  private unfold(room: RoomDef): void {
    const hw = P.bodyHalfW;
    const top = this.y - P.bodyH;
    if (top < P.roofY) return;
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      if (this.x + hw <= s[i]! || this.x - hw >= s[i]! + s[i + 2]!) continue;
      if (this.y <= s[i + 1]! || top >= s[i + 1]! + s[i + 3]!) continue;
      return;
    }
    this.compressed = false;
    this.bodyH = P.bodyH;
    this.sfx.play(S.compressUnfold);
  }

  private slamLand(): void {
    const C = CONFIG.compress;
    this.slamming = false;
    this.slamLanded = true;
    this.used[7] = 1;
    this.snareT = 0;
    this.slashId++;
    this.slashFacing = this.facing;
    this.slashDir = SlashDir.Slam;
    this.swing(C.slamHits, 0, 0, this.heavyActiveSteps);
    this.sfx.play(S.slamImpact);
  }

  // Shield charge (Ability, Thimble Shield): a short rush forward that hits what it meets;
  // strands and darts from the front are blocked while it lasts (the world checks).
  private shieldCharge(): void {
    const KN = CONFIG.knight;
    this.charges++;
    this.snareT = 0;
    this.slashId++;
    this.slashFacing = this.facing;
    this.slashDir = SlashDir.Side;
    this.dashT = this.dashSteps;
    this.dashCool = this.dashCoolSteps;
    this.swing(KN.chargeHits, KN.bashReachPx, KN.bashThickPx, this.dashSteps);
    this.sfx.play(S.feltJump);
  }

  // Step-through (Ability, Safety Pin): a short straight rush through any body, untouchable
  // while it lasts; at its end he turns round to face the back he passed (CONFIG.rogue).
  private stepThrough(): void {
    this.stepThroughs++;
    this.snareT = 0;
    this.stepDir = this.facing;
    this.stepT = this.stepSteps;
    this.stepCool = this.watchGear ? this.stepCoolWatchSteps : this.stepCoolSteps;
    this.iframes = Math.max(this.iframes, this.stepSteps);
    this.abilityHoldT = 1;
    this.chargeT = 0;
    this.charged = false;
    this.sfx.play(S.stepRush);
  }

  private stepStep(): void {
    if (this.stepT === 0) return;
    this.stepT--;
    this.vx = this.stepDir * CONFIG.rogue.stepVx;
    if (this.stepT === 0 && CONFIG.rogue.stepTurn) this.facing = -this.stepDir;
  }

  // Pin Flurry (the Rogue signature, all 5 pieces): Ability still held flurryHoldS after the
  // press starts a run of quick stabs forward, one hit window each (decision 135's open input:
  // the studio's assumption is hold Ability).
  private stepFlurry(input: Input, free: boolean): void {
    if (this.abilityHoldT > 0) {
      if (input.held[A.Ability] === 1 && this.weapon === Weapon.Pin) this.abilityHoldT++;
      else this.abilityHoldT = 0;
      if (this.abilityHoldT >= this.flurryHoldSteps && this.rogueFull && this.flurryCool === 0 && free) {
        this.abilityHoldT = 0;
        this.flurryLeft = CONFIG.rogue.flurryStabs;
        this.flurryGap = 0;
        this.flurryCool = this.flurryCoolSteps;
        this.flurries++;
      }
    }
    if (this.flurryLeft === 0) return;
    if (!free) {
      this.flurryLeft = 0;
      return;
    }
    if (this.flurryGap > 0) {
      this.flurryGap--;
      return;
    }
    const R = CONFIG.rogue;
    this.flurryLeft--;
    this.flurryGap = this.flurryGapSteps;
    this.slashId++;
    this.slashFacing = this.facing;
    this.slashDir = SlashDir.Side;
    this.comboStep = 0;
    this.comboT = 0;
    this.swing(R.flurryHits, R.stabReachPx + R.flurryReachPx, R.stabThickPx, this.flurryGapSteps);
    this.slashCool = this.flurryGapSteps;
    this.sfx.play(S.flurryStab);
  }

  // Set by the world when the loadout changes (batch 27): the Rogue's pieces and trinkets.
  setRogue(full: boolean, cloak: boolean, critBonus: number, watch: boolean, dryer: boolean): void {
    this.rogueFull = full;
    this.evadeEvery = cloak ? CONFIG.rogue.evadeEvery : 0;
    this.critBonus = critBonus;
    this.watchGear = watch;
    this.dryer = dryer;
  }

  // Set by the world when the loadout changes: armor, its heal channel, knockback factor.
  setArmor(armor: number, knockK: number): void {
    this.armor = armor;
    this.knockK = knockK;
    this.healSteps = steps(P.healS + (armor / 25) * CONFIG.knight.healPer25S);
  }

  // Static Cling (batch 13): touching a wall in the air while falling slides down it; Jump
  // then springs off it, up and away. Pressing away from the wall lets go.
  private stepCling(input: Input, free: boolean, room: RoomDef): void {
    const was = this.clinging;
    this.clinging = false;
    this.wallSide = 0;
    if (!this.cling || this.onGround || !free || this.slamming) return;
    const side = this.touchWall(room);
    this.wallSide = side;
    if (side === 0 || input.moveX === -side) return;
    if (input.pressed[A.Jump]) {
      this.vy = P.wallJumpVy;
      this.wallJumpDir = -side;
      this.wallJumpT = this.wallJumpLockSteps;
      this.vx = -side * P.wallJumpVx;
      this.facing = -side;
      this.rising = true;
      this.wallJumps++;
      this.sinceWallJump = 0;
      input.pressed[A.Jump] = 0;
      this.buffer = 0;
      this.sfx.play(S.feltJump);
      return;
    }
    if (this.vy >= 0) {
      // Batch 90: the catch on the wall.
      if (!was) this.sfx.play(S.clingCatch);
      this.clinging = true;
    }
  }

  // Which side a wall touches the body on (-1 left, 1 right, 0 none): a solid's side or a
  // closed room edge, within 1 px.
  private touchWall(room: RoomDef): number {
    const hw = P.bodyHalfW;
    const top = this.y - this.bodyH;
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      const ry = s[i + 1]!;
      if (this.y <= ry || top >= ry + s[i + 3]!) continue;
      const rx = s[i]!;
      if (Math.abs(this.x + hw - rx) <= 1) return 1;
      if (Math.abs(this.x - hw - (rx + s[i + 2]!)) <= 1) return -1;
    }
    if (room.exitL < 0 && this.x - hw <= 1) return -1;
    if (room.exitR < 0 && this.x + hw >= room.w - 1) return 1;
    return 0;
  }

  // Drift (decision 130): hold Jump while falling to float down slowly, like dust. In warm
  // air (an updraft) a drift rises instead (decision 95).
  private stepDrift(input: Input, free: boolean, room: RoomDef): void {
    if (this.slamming) {
      this.drifting = false;
      return;
    }
    const inAir = free && !this.onGround && input.held[A.Jump] === 1 && !this.clinging;
    // Batch 115: a giant roll's bow wave (set by the world each step) lifts a drift.
    if (inAir && this.bowLift) {
      if (!this.drifting) this.drifts++;
      this.drifting = true;
      this.used[1] = 1;
      this.vy = Math.min(this.vy, -CONFIG.bow.rise);
      this.bowRides++;
      return;
    }
    if (inAir && this.inUpdraft(room)) {
      if (!this.drifting) this.drifts++;
      this.drifting = true;
      this.used[1] = 1;
      this.vy = -P.updraftRise;
      this.updraftSteps++;
      return;
    }
    if (this.onGround || this.clinging) this.floatT = 0;
    // While the float climbs his speed is upward, so it carries on until its time is up.
    const on = inAir && (this.vy > 0 || this.floating);
    this.floating = false;
    if (on && !this.drifting) {
      this.drifts++;
      this.used[1] = 1;
      this.sfx.play(S.feltPuff);
    }
    this.drifting = on;
    if (on && P.floatOn && this.floatT < P.floatRiseS * HZ) {
      // Batch 152: the first moments of a float still climb.
      this.floatT++;
      this.vy = -P.floatRise;
      this.floating = true;
      return;
    }
    const slow = P.floatOn ? P.floatFall : P.driftFall;
    const fall = this.balloon ? slow * CONFIG.mage.balloonFallK : slow;
    if (on && this.vy > fall) this.vy = fall;
  }

  private inUpdraft(room: RoomDef): boolean {
    const u = room.updrafts;
    for (let i = 0; i < u.length; i += 4) {
      if (this.x > u[i]! && this.x < u[i]! + u[i + 2]! && this.y > u[i + 1]! && this.y < u[i + 1]! + u[i + 3]!) return true;
    }
    return false;
  }

  private stepJump(input: Input, free: boolean): void {
    if (this.onGround || this.clinging) this.airDashSpent = false;
    if (this.onGround) this.coyote = this.coyoteSteps;
    else if (this.coyote > 0) this.coyote--;
    if (input.pressed[A.Jump]) this.buffer = this.bufferSteps;
    else if (this.buffer > 0) this.buffer--;
    // A pellet does not jump: the press unfolds it (stepCompress), and the buffer jumps after.
    if (free && !this.compressed && this.buffer > 0 && this.coyote > 0) {
      this.vy = P.jumpVel;
      this.onGround = false;
      this.coyote = 0;
      this.buffer = 0;
      this.rising = true;
      this.sfx.play(S.feltJump);
    }
    // Draft Dash (batch 38): a fresh Jump press in the air that did not jump (no coyote time,
    // not a wall-jump, which stepCling took) dashes, once per airtime (given back at the top
    // of this step on the ground or a wall).
    if (free && this.airDash && CONFIG.dash.on && !this.compressed && !this.onGround && !this.clinging && this.buffer > 0 && input.pressed[A.Jump] === 1 && !this.airDashSpent && !this.slamming) {
      this.buffer = 0;
      this.airDashSpent = true;
      this.airDashT = this.airDashSteps;
      this.airDashDir = input.moveX !== 0 ? (input.moveX > 0 ? 1 : -1) : this.facing;
      this.facing = this.airDashDir;
      this.iframes = Math.max(this.iframes, this.airDashIframes);
      this.rising = false;
      this.airDashes++;
      this.sfx.play(S.airDash);
    }
    // Short hop: letting go of Jump while rising cuts the climb.
    if (this.rising && input.held[A.Jump] === 0 && this.vy < P.jumpCutVel) this.vy = P.jumpCutVel;
    if (this.vy >= 0) this.rising = false;
  }

  // The Needle swings (a hit window); the Lens fires a bolt the same ways (batch 9b). Taps in
  // a row chain the Needle's combo; its last swing is the finisher (batch 10). Holding the
  // button after the press charges the heavy (stepCharge).
  private startSlash(input: Input): void {
    this.snareT = 0;
    this.slashId++;
    this.slashFacing = this.facing;
    this.chargeT = 1;
    this.charged = false;
    if (input.held[A.Up] === 1) this.slashDir = SlashDir.Up;
    else if (input.held[A.Down] === 1 && !this.onGround) this.slashDir = SlashDir.Down;
    else this.slashDir = SlashDir.Side;
    if (this.slashDir !== SlashDir.Down) this.used[0] = 1;
    this.sfx.play(S.feltSlash);
    if (this.weapon === Weapon.Lens) {
      this.slashCool = this.lensCoolSteps;
      this.fireBolt(1, this.slashDir);
      return;
    }
    // Wall-jump pounce (GDD 5): a slash soon after a wall-jump spends Static for a harder hit.
    const ST = CONFIG.stat;
    const pounce = this.sinceWallJump <= this.pounceSteps && this.static >= ST.pounceCost;
    if (pounce) {
      this.static -= ST.pounceCost;
      this.pounces++;
    }
    const extra = pounce ? ST.pounceHits : 0;
    if (this.weapon === Weapon.Shield) {
      // The Thimble Shield bashes: shorter, thicker, two needle-hits, no combo chain.
      const KN = CONFIG.knight;
      this.bashes++;
      this.comboStep = 0;
      this.comboT = 0;
      this.swing(KN.bashHits + extra, KN.bashReachPx, KN.bashThickPx, this.slashActiveSteps);
      this.slashCool = this.bashCoolSteps;
      return;
    }
    const chain = this.comboT > 0 && this.slashDir !== SlashDir.Down && this.comboStep < CONFIG.combo.steps;
    this.comboStep = chain ? this.comboStep + 1 : 1;
    const fin = this.comboStep === CONFIG.combo.steps;
    if (fin) this.finishers++;
    // The Safety Pin stabs (batch 27): the Needle's combo, longer, thinner and quicker.
    const pin = this.weapon === Weapon.Pin;
    const addReach = pin ? CONFIG.rogue.stabReachPx : 0;
    const addThick = pin ? CONFIG.rogue.stabThickPx : 0;
    this.swing((fin ? CONFIG.combo.finisherHits : 1) + extra, (fin ? CONFIG.combo.finisherReachPx : 0) + addReach, (fin ? CONFIG.combo.finisherThickPx : 0) + addThick, this.slashActiveSteps);
    this.slashCool = fin ? this.finisherCoolSteps : pin ? this.stabCoolSteps : this.slashCoolSteps;
    this.comboT = fin || this.slashDir === SlashDir.Down ? 0 : this.slashCool + this.comboWindowSteps;
    // The Copper Wire (batch 42): its swing also sends a short spark (a projectile hit).
    if (this.weapon === Weapon.Wire) this.fireBolt(3, this.slashDir);
  }

  // Vertical blink (Ability, Copper Wire; batch 42): straight up by blinkPx (Rubber Band
  // further), stopping under any solid or the ceiling (P.roofY); the fall is reset.
  private blink(room: RoomDef): void {
    const want = CONFIG.mage.blinkPx * this.blinkK;
    const hw = P.bodyHalfW;
    let top = Math.max(this.y - want, P.roofY + this.bodyH);
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      const rx = s[i]!;
      if (this.x + hw <= rx || this.x - hw >= rx + s[i + 2]!) continue;
      const bottom = s[i + 1]! + s[i + 3]!;
      // A solid between his head now and the blink's top stops him under it.
      if (bottom <= this.y - this.bodyH && bottom > top - this.bodyH) top = Math.max(top, bottom + this.bodyH);
    }
    if (top >= this.y) return;
    this.y = top;
    this.vy = 0;
    this.onGround = false;
    this.rising = false;
    this.blinkCool = this.blinkCoolSteps;
    this.iframes = Math.max(this.iframes, this.blinkIframes);
    this.blinks++;
    this.sfx.play(S.blinkZip);
  }

  // Chain arc (the Mage signature, all 5 pieces): Ability held arcHoldS with the Wire and a
  // full Static meter spends it; the world picks the targets (arcPending).
  private stepArc(input: Input, free: boolean): void {
    if (this.weapon !== Weapon.Wire || !this.mageFull || input.held[A.Ability] === 0 || !free || !this.abilityOwn) {
      this.arcHoldT = 0;
      return;
    }
    this.arcHoldT++;
    if (this.arcHoldT === this.arcHoldSteps && this.static >= CONFIG.stat.max) {
      this.static = 0;
      this.arcs++;
      this.arcPending = true;
      this.sfx.play(S.arcCrackle);
    }
  }

  // Focus beam (the Archer signature, all 5 pieces): Ability held beamHoldS with the Lens and
  // a pip spends it; the world casts the beam (beamPending).
  // A release before beamHoldS is the ordinary backflip shot.
  private stepBeam(input: Input, free: boolean): void {
    if (this.weapon !== Weapon.Lens || !this.archerFull || !free) {
      this.beamHoldT = 0;
      return;
    }
    if (input.held[A.Ability] === 0) {
      if (this.beamHoldT > 0 && this.beamHoldT < this.beamHoldSteps && this.pips > 0 && this.slashCool === 0) this.backflip();
      this.beamHoldT = 0;
      return;
    }
    if (!this.abilityOwn) {
      this.beamHoldT = 0;
      return;
    }
    this.beamHoldT++;
    if (this.beamHoldT === this.beamHoldSteps && this.pips > 0) {
      this.pips--;
      this.beams++;
      this.beamPending = true;
      this.sfx.play(S.focusBeam);
    }
  }

  // A projectile hit (darts, grit, sparks): the Goggles' ward ignores the first in a room.
  shotHit(wisps: number, fromX: number): boolean {
    if (this.wardUp && this.iframes === 0 && this.state === PState.Play) {
      this.wardUp = false;
      this.wards++;
      this.sfx.play(S.wardTick);
      return false;
    }
    return this.hurt(wisps, fromX);
  }

  // Set by the world when the loadout changes (batch 44): the Archer's pieces and trinkets.
  setArcher(full: boolean, goggles: boolean, spoon: boolean, glowstar: boolean, drainK: number, pipK: number): void {
    this.archerFull = full;
    if (goggles && !this.ward) this.wardUp = true;
    this.ward = goggles;
    if (!goggles) this.wardUp = false;
    this.spoon = spoon;
    this.glowstar = glowstar;
    this.drainK = drainK;
    this.pipK = pipK;
  }

  // Set by the world when the loadout changes (batch 42): the Mage's pieces and trinkets.
  setMage(full: boolean, robe: boolean, staticK: number, balloon: boolean, rubber: boolean): void {
    this.mageFull = full;
    if (robe && !this.robe) this.barrierUp = true;
    this.robe = robe;
    if (!robe) this.barrierUp = false;
    this.staticK = staticK;
    this.balloon = balloon;
    this.blinkK = rubber ? CONFIG.mage.rubberK : 1;
  }

  private swing(hits: number, reach: number, thick: number, active: number): void {
    this.swingAge = 0;
    this.swingHeavy = active === this.heavyActiveSteps;
    this.swingHits = hits;
    this.swingReach = reach;
    this.swingThick = thick;
    this.slashActive = active;
  }

  private fireBolt(kind: number, dir: SlashDirT): void {
    this.shotPending = kind;
    this.shotDir = dir;
    this.shots++;
  }

  // Hold after the press: charge; once charged, letting go swings the heavy (or, with the
  // Lens, fires the big bolt without a pip). A hit, a heal or letting go early cancels it.
  private stepCharge(input: Input, free: boolean): void {
    if (this.chargeT === 0) return;
    if (!free || this.slashDir === SlashDir.Down) {
      this.chargeT = 0;
      this.charged = false;
      return;
    }
    if (input.held[A.Slash] === 1) {
      this.chargeT++;
      if (this.chargeT >= this.chargeSteps) this.charged = true;
      return;
    }
    const ready = this.charged;
    this.chargeT = 0;
    this.charged = false;
    if (!ready) return;
    this.heavies++;
    this.used[5] = 1;
    this.slashId++;
    this.slashFacing = this.facing;
    this.comboStep = 0;
    this.comboT = 0;
    this.slashCool = this.heavyCoolSteps;
    this.sfx.play(S.feltSlash);
    if (this.weapon === Weapon.Lens) this.fireBolt(2, this.slashDir);
    else this.swing(CONFIG.combo.heavyHits, CONFIG.combo.heavyReachPx, CONFIG.combo.heavyThickPx, this.heavyActiveSteps);
  }

  // Backflip shot (Ability, Lens): spends a pip, hops back with a short dodge window and
  // fires a big bolt forward.
  private backflip(): void {
    this.pips--;
    this.flips++;
    this.used[4] = 1;
    this.snareT = 0;
    this.slashCool = this.lensCoolSteps;
    this.slashFacing = this.facing;
    this.flipT = this.flipSteps;
    this.flipDir = -this.facing;
    this.vy = CONFIG.lens.flipVy;
    this.onGround = false;
    this.rising = false;
    this.iframes = Math.max(this.iframes, this.flipSteps);
    this.chargeT = 0;
    this.charged = false;
    this.fireBolt(2, SlashDir.Side);
    this.sfx.play(S.feltJump);
  }

  // Hold Heal on the ground with a heal's worth of Dust; it finishes after the channel,
  // chains while held, and costs nothing if cancelled (GDD 4).
  private stepHeal(input: Input): void {
    const can = input.held[A.Heal] === 1 && this.onGround && this.stun === 0
      && this.dust >= P.healCost && this.wisps < P.maxWisps;
    if (!can) {
      this.healT = 0;
      return;
    }
    this.healT++;
    if (this.healT < this.healSteps) return;
    this.dust -= P.healCost;
    this.wisps = Math.min(P.maxWisps, this.wisps + P.healWisps);
    this.healT = 0;
    this.heals++;
    this.used[2] = 1;
    this.sfx.play(S.feltHeal);
    this.sfx.play(S.chirpHeal);
  }

  // Slash hitbox for this step into out[0..3] (x, y, w, h); false when no hit window.
  slashBox(out: Float32Array): boolean {
    if (this.slashActive === 0 || this.state !== PState.Play) return false;
    this.swingBox(out);
    return true;
  }

  // The current swing's box whether or not its hit window is open (the smear uses it).
  swingBox(out: Float32Array): void {
    const cy = this.coreY();
    const reach = P.slashReach + this.swingReach;
    const thick = P.slashThick + this.swingThick;
    if (this.slashDir === SlashDir.Side) {
      out[0] = this.slashFacing > 0 ? this.x : this.x - reach - P.coreR;
      out[1] = cy - thick / 2;
      out[2] = reach + P.coreR;
      out[3] = thick;
    } else if (this.slashDir === SlashDir.Up) {
      out[0] = this.x - (P.slashVWide + this.swingThick) / 2;
      out[1] = cy - P.coreR - P.slashVReach - this.swingReach;
      out[2] = P.slashVWide + this.swingThick;
      out[3] = P.slashVReach + this.swingReach + P.coreR;
    } else if (this.slashDir === SlashDir.Slam) {
      const C = CONFIG.compress;
      out[0] = this.x - C.slamWide / 2;
      out[1] = this.y - C.slamTall;
      out[2] = C.slamWide;
      out[3] = C.slamTall + C.slamBelow;
    } else {
      out[0] = this.x - P.slashVWide / 2;
      out[1] = this.y - P.coreR;
      out[2] = P.slashVWide;
      out[3] = P.slashVReach + P.coreR;
    }
  }

  // A needle hit landed: Dust, and recoil on a side slash. A down slash does not bounce
  // (decision 129).
  onSlashHit(): void {
    this.dust = Math.min(this.dustCap, this.dust + P.dustPerHit * this.dustK);
    // Draft Dash (GDD 7 proposal): a melee hit in the air gives the dash back.
    if (!this.onGround && CONFIG.dash.resetOnHit) this.airDashSpent = false;
    if (this.slashDir === SlashDir.Side) {
      this.recoil = this.recoilSteps;
      this.recoilDir = -this.slashFacing;
    }
  }

  // A snare strand hit: slowed for a moment (GDD 8).
  snare(steps: number): void {
    if (this.state !== PState.Play) return;
    this.snareT = this.dryer ? Math.round(steps * CONFIG.rogue.dryerSnareK) : steps;
    this.snares++;
  }

  // Batch 116: tugged off a platform by a boss's strand toward x: no damage, a short stun
  // and a throw toward the boss (no permanent safe spot, decision 68 kept: snares never hurt).
  tug(toX: number): void {
    if (this.state !== PState.Play) return;
    this.tugs++;
    this.stun = this.stunSteps;
    this.vx = (toX < this.x ? -1 : 1) * CONFIG.hairball.tugVx * this.knockK;
    this.vy = CONFIG.hairball.tugVy;
    this.onGround = false;
    this.rising = false;
  }

  // A Lens bolt landed: projectile Dust (GDD 4).
  onBoltHit(): void {
    this.dust = Math.min(this.dustCap, this.dust + CONFIG.lens.dustPerHit * this.dustK);
  }

  addMote(): void {
    this.dust = Math.min(this.dustCap, this.dust + P.dustPerMote * this.dustK);
  }

  // Enemy hit, in the GDD 4 resolve order: i-frames, then evasion (the Tissue Cloak: every
  // Nth hit misses), then armor.
  hurt(wisps: number, fromX: number): boolean {
    if (this.iframes > 0 || this.state !== PState.Play) return false;
    if (this.evadeEvery > 0) {
      this.evadeCount++;
      if (this.evadeCount % this.evadeEvery === 0) {
        this.evades++;
        this.iframes = this.evadeIframeSteps;
        this.sfx.play(S.feltPuff);
        return false;
      }
    }
    // The Robe's barrier soaks the hit (resolve order: i-frames, evasion, barrier; GDD 4).
    if (this.barrierUp) {
      this.barrierUp = false;
      this.barrierSoaks++;
      this.iframes = this.barrierIframes;
      this.sfx.play(S.feltPuff);
      return false;
    }
    this.flurryLeft = 0;
    this.healT = 0;
    this.chargeT = 0;
    this.charged = false;
    this.comboT = 0;
    this.hurts++;
    this.sfx.play(S.feltHurt);
    this.wisps -= armorDamage(wisps, this.armor);
    this.dashT = 0;
    if (this.wisps <= 0) {
      this.die();
      return true;
    }
    this.iframes = this.iframeSteps;
    this.stun = this.stunSteps;
    const dir = this.x < fromX ? -1 : 1;
    this.vx = dir * P.hurtVx * this.knockK;
    this.vy = P.hurtVy;
    this.onGround = false;
    this.rising = false;
    return true;
  }

  // Toy bricks and drops: true damage, then a reset to the last safe ground (GDD 4).
  hitHazard(): void {
    if (this.state !== PState.Play) return;
    this.healT = 0;
    this.hazardHits++;
    this.sfx.play(S.feltHurt);
    this.wisps -= P.hazardWisps;
    if (this.wisps <= 0) {
      this.die();
      return;
    }
    this.state = PState.Hazard;
    this.stateT = 0;
  }

  // Called by the world when the hazard hold ends.
  finishHazard(): void {
    this.place(this.safeX, this.safeY);
    this.state = PState.Play;
    this.iframes = this.iframeSteps;
  }

  private die(): void {
    this.wisps = 0;
    this.deaths++;
    this.state = PState.Dead;
    this.stateT = 0;
    this.healT = 0;
    this.slashActive = 0;
  }

  // Respawn at a nest: full health, no Dust (the Remnant holds it, batch 8).
  respawn(x: number, y: number): void {
    this.place(x, y);
    this.wisps = P.maxWisps;
    this.dust = 0;
    this.iframes = 0;
    this.snareT = 0;
    this.flipT = 0;
    this.shotPending = 0;
    this.chargeT = 0;
    this.charged = false;
    this.comboT = 0;
    this.comboStep = 0;
    this.state = PState.Play;
  }

  rest(): void {
    this.state = PState.Rest;
    this.stateT = 0;
    this.wisps = P.maxWisps;
    this.vx = 0;
    this.used[3] = 1;
    this.sfx.play(S.chirpNest);
  }

  stand(): void {
    this.state = PState.Play;
  }

  // Terrain: resolve x then y against the room's solid rects.
  private moveX(dx: number, room: RoomDef): void {
    const from = this.x;
    this.x += dx;
    const hw = P.bodyHalfW;
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      const rx = s[i]!;
      const ry = s[i + 1]!;
      const rw = s[i + 2]!;
      const rh = s[i + 3]!;
      if (this.y <= ry || this.y - this.bodyH >= ry + rh) continue;
      if (this.x + hw <= rx || this.x - hw >= rx + rw) continue;
      // Playtest fix (floor): back out on the side he came from (a fast dash past a thin gate's
      // middle came out behind it); the nearer side only when the solid itself moved onto him.
      const left = from + hw <= rx ? true : from - hw >= rx + rw ? false : this.x < rx + rw / 2;
      if (left) this.x = rx - hw;
      else this.x = rx + rw + hw;
      this.vx = 0;
    }
    this.clampToRoom(room);
  }

  // Keep the body inside the room's walls (past them only where the room has an exit).
  clampToRoom(room: RoomDef): void {
    const hw = P.bodyHalfW;
    const minX = room.exitL >= 0 ? -hw : hw;
    const maxX = room.exitR >= 0 ? room.w + hw : room.w - hw;
    if (this.x < minX) this.x = minX;
    if (this.x > maxX) this.x = maxX;
  }

  private moveY(dy: number, room: RoomDef): void {
    const oldY = this.y;
    this.y += dy;
    this.onGround = false;
    this.landSolid = -1;
    const hw = P.bodyHalfW;
    const s = room.solids;
    for (let i = 0; i < s.length; i += 4) {
      const rx = s[i]!;
      const ry = s[i + 1]!;
      const rw = s[i + 2]!;
      const rh = s[i + 3]!;
      if (this.x + hw <= rx || this.x - hw >= rx + rw) continue;
      if (this.y <= ry || this.y - this.bodyH >= ry + rh) continue;
      if (dy >= 0 && oldY <= ry + 0.01) {
        this.y = ry;
        this.vy = 0;
        this.onGround = true;
        this.landSolid = i / 4;
      } else if (dy < 0) {
        this.y = ry + rh + this.bodyH;
        this.vy = 0;
        this.rising = false;
      }
    }
    // The room's ceiling: his head stops at it, as under a solid.
    if (this.y - this.bodyH < P.roofY) {
      this.y = P.roofY + this.bodyH;
      this.vy = 0;
      this.rising = false;
    }
  }

  // Safe ground: standing, with no hazard within the margin on either side.
  private markSafe(room: RoomDef): void {
    const h = room.hazards;
    const m = P.safeMarginPx;
    for (let i = 0; i < h.length; i += 4) {
      if (this.x > h[i]! - m && this.x < h[i]! + h[i + 2]! + m && Math.abs(this.y - (h[i + 1]! + h[i + 3]!)) < 4) return;
    }
    if (this.x < P.bodyHalfW || this.x > room.w - P.bodyHalfW) return;
    if (Traps.nearTrap(room, this.x)) return;
    this.safeX = this.x;
    this.safeY = this.y;
  }
  // @hot-end
}
