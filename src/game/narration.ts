// The narrator through play (batch 21; decisions 116-122, 140, 141; the owner locked the
// script on 2026-12-12). Each step it watches the world for the script's triggers: room
// first visits, deaths, bosses, gains and asides. A trigger waits up to pendingS for a moment
// the speech queue can start a narrator line at once (the 15 s gap, no tell, Mu first);
// then the line goes out and, for a first, is marked said for good (saved). Astonished lines
// (wonder at the expected, and at losses to minions and traps) are at most one in astEvery
// and never two in a row; deaths to bosses and Mu stay deadpan. Lines are in STRINGS.

import { CONFIG, STRINGS, type StringKey } from '../config';
import { Gain } from './gains';
import { Way } from './gear';
import { Cause, PState, Weapon } from './player';
import { HUB_UPPER_Y, isCrack, RoomId } from './rooms';
import { Kind } from './hairballs';
import type { World } from './world';
import { MuMove } from './muFight';

const N = CONFIG.narration;
const HZ = CONFIG.loop.stepHz;

interface NLine {
  key: StringKey;
  // Astonished register (counts against the budget).
  ast: boolean;
  // 0: said once per save. Otherwise it may repeat after this many seconds.
  every: number;
}

function line(key: StringKey, ast = false, every = 0): NLine {
  return { key, ast, every };
}

// Index = priority: when several wait, the lowest index goes first. Never reorder saved
// lines' indices without a save upgrade (the said flags are stored by index).
export const NL = {
  DeathSun: 0, DeathMite: 1, DeathHairball: 2, DeathTape: 3, DeathFirst: 4, DeathRepeat: 5,
  MatDown: 6, EliteDown: 7, EliteBypass: 8, MatIntro: 9, EliteIntro: 10, MuIntro: 11, MatPhase2: 12,
  MuPhase2: 13, MuBaited: 14, MuDock: 15, Skip: 16, CableTwo: 17, CableOne: 18, Glimpse: 19,
  NestSweep: 20, RemnantLost: 21, RemnantBroken: 22, RemnantNear: 23, HubFirst: 24, R1First: 25,
  R3First: 26, R7First: 27, R4First: 28, HubLater: 29, HubDoor: 30, R1Mites: 31, R1Sun: 32,
  WallJump: 33, NestFirst: 34, HitTape: 35, HitVent: 36, HitSnap: 37, AstMite: 38, AstHeal: 39,
  AstDoor: 40, AstShortcut: 41, AstClimb: 42, AstNest: 43, AstCable: 44, AstLand: 45,
  AsideHealCut: 46, AsideNeedle: 47, AsideDrift: 48, AsideHeal: 49, AsideSun: 50, AsideIdle: 51,
  TutSlash: 52, TutCombo: 53, TutHeavy: 54, TutDrift: 55,
  // Batch 29: R8, the Warden, the cracks, the Rogue gear, the missed jump, the T1 tutorials.
  R8First: 56, WardenIntro: 57, WardenDown: 58, PinGot: 59, CrackSeen: 60, CrackFirst: 61,
  StepFirst: 62, CloakFirst: 63, FlurryFirst: 64, AsideMissJump: 65, TutCompress: 66,
  TutStep: 67, TutFlurry: 68,
  // Batch 30: Mu's phase 3 and the first clog.
  MuPhase3: 69, MuClog: 70,
  // Batch 61 (decision 153): T2 and T3 rooms, the Prism, the new bugs, the cords, the T2/T3
  // moves' tutorials, the warm-air skip, Mu's phase 4.
  R5First: 71, R6First: 72, R9First: 73, R10First: 74, R11First: 75, R12First: 76,
  PrismIntro: 77, PrismPhase2: 78, PrismDown: 79, FishFirst: 80, FleaFirst: 81, RoachFirst: 82,
  DeathBug: 83, CordLocked: 84, CordOne: 85, CordAll: 86, TutDash: 87, TutBlink: 88,
  TutChain: 89, RobeFirst: 90, TutFlip: 91, TutBeam: 92, WardFirst: 93, SkipDuct: 94,
  MuPhase4: 95,
  // Batch 115: the Goliath fight's hints (the giant's blind spots; riding its dash).
  MuHintSee: 96, MuHintFall: 97, MuHintDock: 98, MuHintRide: 99,
  // Batch 116: outlast, how prey wears a hunter down.
  MuPreyOutlast: 100, MuPreyWarm: 101,
  // Batch 117a: the Knight's Way.
  MuPreyBrace: 102,
  // Batch 117b: the Rogue's Way.
  MuPreyFlank: 103,
  // Batch 117c: the Archer's Way.
  MuPreySting: 104,
  // Batch 117d: the Mage's Way.
  MuPreyShock: 105,
  // Batch 121: a shield charge that a cord-fed heavy dash went through.
  MuPreySurge: 106,
  // Batch 124: the first turret hit during a dock pause (the turret counts double then).
  MuPreyCrown: 107,
  // Batch 125: the teach gaps (Mu's flick tell; shield charge, pellet slam, Static).
  MuHintFlick: 108, TutCharge: 109, TutSlam: 110, TutStatic: 111,
  // Batch 130: the deck buck's hint; why Needle-only is slow (phase 2, no Way pieces).
  MuHintBuck: 112, MuHintNeedle: 113,
  // Batch 131: the fourth wall, in place of the repeat death line (in this order, once each).
  Wall1: 114, Wall2: 115, Wall3: 116, Wall4: 117,
  // Batch 133 (owner 2026-12-14 21:40 "you can do the 4"): the first ride on each boss's air.
  RideWarden: 118, RidePrism: 119, RideRoach: 120,
  // Batch 145: the Mu fight's plain win rule, marked with the intro.
  MuRule: 121,
  // Batch 148: a second weapon owned: where and when weapons change.
  WeaponSwap: 122,
  // Batch 149: at Mu's shut door: the six lines and where, plainly.
  MuLines: 123,
  // Batch 150: the first ride in the radiator's warm air (vague, by the owner's choice).
  HubRadiator: 124,
  // Batch 151: each trap at first sight, as the dust sees it (in TrapKind's order).
  SeeVent: 125,
  SeeSnap: 126,
  SeeSpark: 127,
} as const;

export const LINES: readonly NLine[] = [
  line('n.death.sun', true),
  line('n.death.mite', true),
  line('n.death.hairball', true),
  line('n.death.tape', true),
  line('n.death.first'),
  line('n.death.repeat', false, N.deathRepeatS),
  line('n.mat.down'),
  line('n.elite.down'),
  line('n.elite.bypass'),
  line('n.mat.intro'),
  line('n.elite.intro'),
  line('n.mu.intro'),
  line('n.mat.phase2'),
  line('n.mu.phase2'),
  line('n.mu.baited'),
  line('n.mu.dock'),
  line('n.skip'),
  line('n.cable.two'),
  line('n.cable.one'),
  line('n.glimpse'),
  line('n.nest.sweep'),
  line('n.remnant.lost'),
  line('n.remnant.broken'),
  line('n.remnant.near'),
  line('n.hub.first'),
  line('n.r1.first'),
  line('n.r3.first'),
  line('n.r7.first'),
  line('n.r4.first'),
  line('n.hub.later'),
  line('n.hub.door'),
  line('n.r1.mites'),
  line('n.r1.sun'),
  line('n.walljump'),
  line('n.nest.first'),
  line('n.hit.tape', true),
  line('n.hit.vent', true),
  line('n.hit.snap', true),
  line('n.ast.mite', true),
  line('n.ast.heal', true),
  line('n.ast.door', true),
  line('n.ast.shortcut', true),
  line('n.ast.climb', true),
  line('n.ast.nest', true),
  line('n.ast.cable', true),
  line('n.ast.land', true),
  line('n.aside.healcut'),
  line('n.aside.needle'),
  line('n.aside.drift'),
  line('n.aside.heal'),
  line('n.aside.sun'),
  line('n.aside.idle'),
  line('n.tut.slash', false, N.tutRepeatS),
  line('n.tut.combo', false, N.tutRepeatS),
  line('n.tut.heavy', false, N.tutRepeatS),
  line('n.tut.drift', false, N.tutRepeatS),
  line('n.r8.first'),
  line('n.warden.intro'),
  line('n.warden.down'),
  line('n.pin.got'),
  line('n.crack.seen'),
  line('n.crack.first'),
  line('n.step.first'),
  line('n.cloak.first', true),
  line('n.flurry.first'),
  line('n.aside.missjump'),
  line('n.tut.compress', false, N.tutRepeatS),
  line('n.tut.step', false, N.tutRepeatS),
  line('n.tut.flurry', false, N.tutRepeatS),
  line('n.mu.phase3'),
  line('n.mu.clog'),
  line('n.r5.first'),
  line('n.r6.first'),
  line('n.r9.first'),
  line('n.r10.first'),
  line('n.r11.first'),
  line('n.r12.first'),
  line('n.prism.intro'),
  line('n.prism.phase2'),
  line('n.prism.down'),
  line('n.fish.first'),
  line('n.flea.first'),
  line('n.roach.first'),
  line('n.death.bug', true),
  line('n.cord.locked'),
  line('n.cord.one'),
  line('n.cord.all'),
  line('n.tut.dash', false, N.tutRepeatS),
  line('n.tut.blink', false, N.tutRepeatS),
  line('n.tut.chain', false, N.tutRepeatS),
  line('n.robe.first', true),
  line('n.tut.flip', false, N.tutRepeatS),
  line('n.tut.beam', false, N.tutRepeatS),
  line('n.ward.first'),
  line('n.skip.duct'),
  line('n.mu.phase4'),
  line('n.mu.hint.see'),
  line('n.mu.hint.fall'),
  line('n.mu.hint.dock'),
  line('n.mu.hint.ride'),
  line('n.mu.prey.outlast'),
  line('n.mu.prey.warm'),
  line('n.mu.prey.brace'),
  line('n.mu.prey.flank'),
  line('n.mu.prey.sting'),
  line('n.mu.prey.shock'),
  line('n.mu.prey.surge'),
  line('n.mu.prey.crown'),
  line('n.mu.hint.flick'),
  line('n.tut.charge', false, N.tutRepeatS),
  line('n.tut.slam', false, N.tutRepeatS),
  line('n.tut.static', false, N.tutRepeatS),
  line('n.mu.hint.buck'),
  line('n.mu.hint.needle'),
  line('n.death.wall.1'),
  line('n.death.wall.2'),
  line('n.death.wall.3'),
  line('n.death.wall.4'),
  line('n.ride.warden'),
  line('n.ride.prism'),
  line('n.ride.roach'),
  line('n.mu.rule'),
  line('n.weapon.swap'),
  line('n.mu.lines'),
  line('n.hub.radiator'),
  line('n.see.vent'),
  line('n.see.snap'),
  line('n.see.spark'),
];

// Documentary sequences (decision 146): setup, tension, payoff, tied to play. Three variants
// per step, used in turn. Index: SEQ_MITE, SEQ_HAIR, SEQ_SUN; step 0 setup, 1 tension, 2 payoff.
// Batch 37: boss fights (beast: Elite, Matriarch, Warden; machine: Mu), the heal, the Remnant.
// Batch 95: the silverfish, flea, roach and the Prism's own fight (the Prism left beast).
export const SEQ_NAMES = ['mite', 'hairball', 'sun', 'beast', 'machine', 'heal', 'remnant', 'fish', 'flea', 'roach', 'prism'] as const;
const SEQ_MITE = 0;
const SEQ_HAIR = 1;
const SEQ_SUN = 2;
const SEQ_BEAST = 3;
const SEQ_MACHINE = 4;
const SEQ_HEAL = 5;
const SEQ_REMNANT = 6;
const SEQ_FISH = 7;
const SEQ_FLEA = 8;
const SEQ_ROACH = 9;
const SEQ_PRISM = 10;
const STEP_NAMES = ['setup', 'tense', 'pay'] as const;
export const SEQ_LINES: readonly (readonly (readonly StringKey[])[])[] = SEQ_NAMES.map((s) =>
  STEP_NAMES.map((st) => [1, 2, 3].map((i) => `n.seq.${s}.${st}.${i}` as StringKey)),
);

// Pick order (decision 150): deaths, bosses, cables and a room's first-visit line set the
// scene first; then the tutorial lines, ahead of every other remark; then the rest by index.
const TUT: readonly number[] = [
  NL.TutSlash, NL.TutCombo, NL.TutHeavy, NL.TutDrift, NL.TutCompress, NL.TutStep, NL.TutFlurry,
  NL.TutDash, NL.TutBlink, NL.TutChain, NL.TutFlip, NL.TutBeam,
  NL.TutCharge, NL.TutSlam, NL.TutStatic,
  // Batch 151: the traps at first sight, after every how-to line.
  NL.SeeVent, NL.SeeSnap, NL.SeeSpark,
];
// Scene-setting lines added after the first block (batch 29) go with it.
// Batch 61: a bug death goes with the other deaths, first (one death marks one line).
// Batch 131: a fourth-wall line takes the repeat death line's place, so it goes with the
// deaths, ahead of the Remnant and room lines.
const SCENE: readonly number[] = [
  NL.DeathBug,
  NL.Wall1, NL.Wall2, NL.Wall3, NL.Wall4,
  ...LINES.map((_, i) => i).filter((i) => i <= NL.R4First),
  NL.R8First, NL.WardenIntro, NL.WardenDown, NL.PinGot, NL.WeaponSwap, NL.MuPhase3,
  NL.R5First, NL.R6First, NL.R9First, NL.R10First, NL.R11First, NL.R12First, NL.PrismIntro,
  NL.PrismPhase2, NL.PrismDown, NL.CordLocked, NL.MuLines, NL.HubRadiator, NL.CordOne, NL.CordAll, NL.SkipDuct,
  NL.MuPhase4,
];
// Sequence lines (decision 146) come between: after the tutorial, before other remarks.
const ORDER: readonly number[] = [
  ...SCENE,
  ...TUT,
  ...LINES.map((_, i) => i).filter((i) => !SCENE.includes(i) && !TUT.includes(i)),
];
const ORDER_SPLIT = SCENE.length + TUT.length;

// Fill pools (decision 144: a documentary narrator almost never stops). Built once from the
// STRINGS keys n.f.<context>.<n>; each context is one pool.
export const Ctx = {
  Hub: 0, R1: 1, R3: 2, R7: 3, R4: 4, Run: 5, Air: 6, Still: 7, Mites: 8, Hairball: 9, Low: 10,
  Heal: 11, Rest: 12, Hit: 13, Rich: 14, Shield: 15, Lens: 16, Cling: 17, Mu: 18, Boss: 19,
  Warden: 20, Ast: 21, R8: 22, Pin: 23, R5: 24, R6: 25, R9: 26, R10: 27, R11: 28, R12: 29,
} as const;
const CTX_NAMES = [
  'hub', 'r1', 'r3', 'r7', 'r4', 'run', 'air', 'still', 'mites', 'hairball', 'low', 'heal', 'rest', 'hit', 'rich', 'shield',
  'lens', 'cling', 'mu', 'boss', 'warden', 'ast', 'r8', 'pin', 'r5', 'r6', 'r9', 'r10', 'r11', 'r12',
];
export const POOLS: readonly (readonly StringKey[])[] = CTX_NAMES.map((c) => {
  const out: StringKey[] = [];
  for (let i = 1; ; i++) {
    const k = `n.f.${c}.${i}`;
    if (!(k in STRINGS)) break;
    out.push(k as StringKey);
  }
  return out;
});

export class Narration {
  readonly said = new Uint8Array(LINES.length);
  // Step each trigger fired at (-1 none), and when each line last went out.
  readonly pendingAt = new Float64Array(LINES.length).fill(-1);
  readonly lastAt = new Float64Array(LINES.length).fill(-1e9);
  // Lines out since the last astonished one (starts open).
  sinceAst = 99;
  linesOut = 0;
  astOut = 0;
  fillsOut = 0;
  // Fill lines used this session, per pool (a pool repeats only once all its lines are used).
  private readonly used: Uint8Array[] = POOLS.map((p) => new Uint8Array(p.length));
  private quietT = 0;
  private hitT = 1e9;
  // Sequences (decision 146): steps said so far (0 idle, 1 after setup, 2 after tension), the
  // step waiting to be said (-1 none) and since when, the rest after a payoff, when the
  // subject was last in sight, the kill count at setup, the next variant.
  readonly seqStep = new Int8Array(SEQ_NAMES.length);
  readonly seqWant = new Int8Array(SEQ_NAMES.length).fill(-1);
  private readonly seqWantAt = new Float64Array(SEQ_NAMES.length);
  private readonly seqCoolUntil = new Float64Array(SEQ_NAMES.length);
  private readonly seqSeenAt = new Float64Array(SEQ_NAMES.length);
  private readonly seqKillBase = new Int32Array(SEQ_NAMES.length);
  private readonly seqVar = new Uint8Array(SEQ_NAMES.length);
  // Batch 37: when each sequence's last line went out.
  private readonly seqSaidAt = new Float64Array(SEQ_NAMES.length);
  // Batch 37: steps each boss fight kind has run (beast, machine).
  private beastT = 0;
  private machineT = 0;
  private prismT = 0;
  seqOut = 0;
  private nearMite = 1e9;
  private nearHair = 1e9;
  private runT = 0;
  private t = 0;
  private started = false;
  private room = -1;
  private roomChanges = 0;
  private deaths = 0;
  private hazardHits = 0;
  private hurts = 0;
  private wallJumps = 0;
  private heals = 0;
  private kills = 0;
  private doors = 0;
  private cables = 0;
  private breaks = 0;
  private sweeps = 0;
  private lost = 0;
  private rests = 0;
  private twoWeapons = false;
  private eliteFight = false;
  private eliteDone = false;
  private cableB = false;
  private denFight = false;
  private denDone = false;
  private muOn = false;
  private muPhase = 1;
  // Batch 115: steps in the running Mu fight; the dustball's hit count last step.
  private muFightT = 0;
  private muHurts = 0;
  private muPhaseSeen = 0;
  private fooled = 0;
  private docks = 0;
  private skip = 0;
  private shortcut = 0;
  private glimpse = -1;
  private prevHealT = 0;
  private driftT = 0;
  private sunT = 0;
  private idleT = 0;
  private jumpChain = 0;
  private lastWallJumpT = -1e9;
  private fallTop = 0;
  private wasGround = true;
  private cableSeenArmed = false;
  // Steps falling without drifting (the drift tutorial line).
  private tutFallT = 0;
  // Batch 137: the drift lesson is offered once on the first hub step, before any fall needs it.
  private driftOffered = false;
  // Batch 29: Warden fight and crumble seen, cracks used, step-throughs, Cloak misses, flurries;
  // the last ground jump's take-off (y -1e9: none in flight).
  private wardenFight = false;
  private wardenDone = false;
  private pinGot = false;
  private cracksUsed = 0;
  private steps = 0;
  private evades = 0;
  private flurries = 0;
  private jumpY = -1e9;
  private muClogs = 0;
  private jumpX = 0;
  // Batch 61: the Prism fight and shatter seen; cords cut; airborne bugs nearest (scanned with
  // the sequence distances); Robe soaks and Goggle wards; duct rides.
  private prismFight = false;
  private prismDone = false;
  private cords = 0;
  private nearFish = 1e9;
  private nearFlea = 1e9;
  private nearRoach = 1e9;
  private soaks = 0;
  private wards = 0;
  private vents = 0;
  // Batch 131: World.gainsGot last seen, and deaths since it changed.
  private gainsGot = 0;
  noGainDeaths = 0;
  // The fourth-wall line waiting for the respawn (-1 none).
  private wallDue = -1;

  // Saved flags: five 31-bit masks (save keys nar0 to nar4; nar3 since batch 61, nar4 since
  // batch 150, when the lines passed 124).
  mask(i: number): number {
    let m = 0;
    for (let b = 0; b < 31; b++) {
      const k = i * 31 + b;
      if (k < LINES.length && this.said[k] === 1) m |= 1 << b;
    }
    return m;
  }

  load(m0: number, m1: number, m2 = 0, m3 = 0, m4 = 0): void {
    for (let k = 0; k < LINES.length; k++) {
      const m = k < 31 ? m0 : k < 62 ? m1 : k < 93 ? m2 : k < 124 ? m3 : m4;
      this.said[k] = (m >> k % 31) & 1;
    }
  }

  // @hot
  // Once per world step. inputOn: any key or touch held this step. can: the speech queue
  // would start a narrator line at once. Returns the line to say, or null.
  step(w: World, inputOn: boolean, can: boolean): StringKey | null {
    this.t++;
    if (w.ending.active() || w.fadeT >= 0) return null;
    this.watch(w, inputOn);
    if (!can) {
      this.quietT = 0;
      return null;
    }
    this.quietT++;
    const k = this.pick(0, ORDER_SPLIT);
    if (k !== null) return k;
    const s = this.seqPick();
    if (s !== null) return s;
    this.traps(w);
    const r = this.pick(0, ORDER.length);
    if (r !== null) return r;
    // Quiet at the peak (decision 146): no fill line while an attack tell is on screen.
    if (this.quietT < N.fillQuietS * HZ || w.narrateQuiet) return null;
    return this.fill(w);
  }

  // A fill line for the moment: the first context that applies and still has an unused line,
  // with the weapon, wall and astonished pools mixed in now and then; the room's pool last.
  private fill(w: World): StringKey | null {
    const p = w.player;
    const n = this.fillsOut + 1;
    let k: StringKey | null = null;
    if (n % N.astFillEvery === 0 && this.sinceAst >= N.astEvery - 1) k = this.take(Ctx.Ast);
    if (k === null && n % N.gearEvery === 0) {
      if (p.clinging) k = this.take(Ctx.Cling);
      else if (p.weapon === Weapon.Shield) k = this.take(Ctx.Shield);
      else if (p.weapon === Weapon.Lens) k = this.take(Ctx.Lens);
      else if (p.weapon === Weapon.Pin) k = this.take(Ctx.Pin);
    }
    if (k === null) k = this.take(this.moment(w));
    if (k === null) k = this.take(this.roomCtx(w.room.id), true);
    if (k === null) return null;
    this.fillsOut++;
    this.linesOut++;
    if (k.startsWith('n.f.ast.')) {
      this.sinceAst = 0;
      this.astOut++;
    } else this.sinceAst++;
    return k;
  }

  // What is going on right now, most pressing first.
  private moment(w: World): number {
    const p = w.player;
    if (w.mu.on) return Ctx.Mu;
    if (w.warden.fightOn) return Ctx.Warden;
    if (w.arena.fightOn || w.den.fightOn || w.prism.fightOn) return Ctx.Boss;
    if (p.state === PState.Rest) return Ctx.Rest;
    if (p.healT > 0) return Ctx.Heal;
    if (this.hitT < N.hitS * HZ) return Ctx.Hit;
    if (p.wisps <= N.lowWisps) return Ctx.Low;
    const hb = w.hairballs.pool.active;
    for (let i = 0; i < w.hairballs.pool.count; i++) {
      if (hb[i]!.kind === Kind.Hairball && Math.abs(hb[i]!.x - p.x) < N.hairballNearPx) return Ctx.Hairball;
    }
    const ms = w.mites.pool.active;
    for (let i = 0; i < w.mites.pool.count; i++) if (Math.abs(ms[i]!.x - p.x) < N.mitesFightPx) return Ctx.Mites;
    if (p.dust >= p.dustCap) return Ctx.Rich;
    if (!p.onGround) return Ctx.Air;
    if (this.idleT >= N.stillS * HZ) return Ctx.Still;
    if (this.runT >= N.runS * HZ) return Ctx.Run;
    return this.roomCtx(w.room.id);
  }

  private roomCtx(id: number): number {
    if (id === RoomId.R1) return Ctx.R1;
    if (id === RoomId.R3) return Ctx.R3;
    if (id === RoomId.R7) return Ctx.R7;
    if (id === RoomId.R4) return Ctx.R4;
    if (id === RoomId.R8) return Ctx.R8;
    if (id === RoomId.R5) return Ctx.R5;
    if (id === RoomId.R6) return Ctx.R6;
    if (id === RoomId.R9) return Ctx.R9;
    if (id === RoomId.R10) return Ctx.R10;
    if (id === RoomId.R11) return Ctx.R11;
    if (id === RoomId.R12) return Ctx.R12;
    return Ctx.Hub;
  }

  // The next unused line of a pool, in order. A used-up pool gives nothing (the room's pool
  // speaks instead); when the room's pool itself is used up (wrap), every pool starts again.
  private take(ctx: number, wrap = false): StringKey | null {
    const pool = POOLS[ctx]!;
    const u = this.used[ctx]!;
    for (let pass = 0; pass < (wrap ? 2 : 1); pass++) {
      for (let i = 0; i < pool.length; i++) {
        if (u[i] === 1) continue;
        u[i] = 1;
        return pool[i]!;
      }
      if (wrap) for (let c = 0; c < this.used.length; c++) this.used[c]!.fill(0);
    }
    return null;
  }

  // Sequence triggers, every step; enemy distances every seqScanSteps.
  private seqWatch(w: World): void {
    const p = w.player;
    const quiet = w.narrateQuiet || p.state !== PState.Play;
    // A setup or tension line waits only while its condition holds (asked again below);
    // a payoff waits seqPayStaleS.
    for (let i = 0; i < SEQ_NAMES.length; i++) if (this.seqWant[i]! === 0 || this.seqWant[i]! === 1) this.seqWant[i] = -1;
    if (this.t % N.seqScanSteps === 0) {
      this.nearMite = 1e9;
      this.nearHair = 1e9;
      const ms = w.mites.pool.active;
      for (let i = 0; i < w.mites.pool.count; i++) this.nearMite = Math.min(this.nearMite, Math.abs(ms[i]!.x - p.x));
      const hb = w.hairballs.pool.active;
      for (let i = 0; i < w.hairballs.pool.count; i++) {
        if (hb[i]!.kind === Kind.Hairball) this.nearHair = Math.min(this.nearHair, Math.abs(hb[i]!.x - p.x));
      }
      this.nearFish = 1e9;
      this.nearFlea = 1e9;
      this.nearRoach = 1e9;
      const fa = w.fish.pool.active;
      for (let i = 0; i < w.fish.pool.count; i++) this.nearFish = Math.min(this.nearFish, Math.abs(fa[i]!.x - p.x));
      const la = w.fleas.pool.active;
      for (let i = 0; i < w.fleas.pool.count; i++) this.nearFlea = Math.min(this.nearFlea, Math.abs(la[i]!.x - p.x));
      const ra = w.roaches.pool.active;
      for (let i = 0; i < w.roaches.pool.count; i++) this.nearRoach = Math.min(this.nearRoach, Math.abs(ra[i]!.x - p.x));
    }
    this.seqNear(SEQ_MITE, this.nearMite, N.seqMiteSeePx, N.seqMiteClosePx, w.kills, quiet);
    this.seqNear(SEQ_HAIR, this.nearHair, N.seqHairSeePx, N.seqHairClosePx, w.hairballKills, quiet);
    const st = this.seqStep[SEQ_SUN]!;
    if (st === 0) {
      if (this.sunT > 0 && !quiet && this.t >= this.seqCoolUntil[SEQ_SUN]!) this.seqAsk(SEQ_SUN, 0);
    } else if (this.sunT === 0) this.seqAsk(SEQ_SUN, 2);
    else if (st === 1 && this.sunT >= N.seqSunTenseS * HZ && !quiet) this.seqAsk(SEQ_SUN, 1);
    this.seqNear(SEQ_FISH, this.nearFish, N.seqFishSeePx, N.seqFishClosePx, w.fishKills, quiet);
    this.seqNear(SEQ_FLEA, this.nearFlea, N.seqFleaSeePx, N.seqFleaClosePx, w.fleaKills, quiet);
    this.seqNear(SEQ_ROACH, this.nearRoach, N.seqRoachSeePx, N.seqRoachClosePx, w.roachKills, quiet);
    const beast = w.arena.fightOn || w.den.fightOn || w.warden.fightOn;
    const machine = w.mu.on && !w.mu.overheated;
    const prism = w.prism.fightOn;
    this.beastT = beast ? this.beastT + 1 : 0;
    this.machineT = machine ? this.machineT + 1 : 0;
    this.prismT = prism ? this.prismT + 1 : 0;
    this.seqFight(SEQ_BEAST, this.beastT, p.heals, p.wisps, quiet);
    this.seqFight(SEQ_MACHINE, this.machineT, p.heals, p.wisps, quiet);
    this.seqFight(SEQ_PRISM, this.prismT, p.heals, p.wisps, quiet);
    this.seqHeal(w, beast || machine || prism, quiet);
    this.seqRemnant(w, quiet);
  }

  // Batch 37: a boss fight. Setup once it has run seqBossSetupS, tension when he is low, the
  // payoff when he heals after that; the fight ending ends it.
  private seqFight(i: number, fightT: number, heals: number, wisps: number, quiet: boolean): void {
    const st = this.seqStep[i]!;
    if (fightT === 0) {
      if (st !== 0) this.seqEnd(i, 0);
      return;
    }
    if (st === 0) {
      if (!quiet && fightT >= N.seqBossSetupS * HZ && this.t >= this.seqCoolUntil[i]!) this.seqAsk(i, 0);
      return;
    }
    if (st === 1) {
      if (!quiet && wisps <= N.seqLowWisps) {
        this.seqKillBase[i] = heals;
        this.seqAsk(i, 1);
      }
      return;
    }
    if (heals > this.seqKillBase[i]!) this.seqAsk(i, 2);
  }

  // Batch 37: a heal outside boss fights. Setup when he is low with Dust to spend, tension
  // when he is still low seqHealTenseS later without healing (the gathering itself is too
  // short for a line), the payoff when a heal completes; healthy again ends it.
  private seqHeal(w: World, fight: boolean, quiet: boolean): void {
    const p = w.player;
    const st = this.seqStep[SEQ_HEAL]!;
    if (fight) {
      if (st !== 0) this.seqEnd(SEQ_HEAL, 0);
      return;
    }
    if (st === 0) {
      if (!quiet && p.wisps <= N.seqLowWisps && p.dust >= CONFIG.player.healCost && p.healT === 0 && this.t >= this.seqCoolUntil[SEQ_HEAL]!) {
        this.seqKillBase[SEQ_HEAL] = p.heals;
        this.seqAsk(SEQ_HEAL, 0);
      }
      return;
    }
    if (p.heals > this.seqKillBase[SEQ_HEAL]!) this.seqAsk(SEQ_HEAL, 2);
    else if (st === 1 && !quiet && p.healT === 0 && this.t - this.seqSaidAt[SEQ_HEAL]! >= N.seqHealTenseS * HZ) this.seqAsk(SEQ_HEAL, 1);
    else if (p.wisps > N.seqLowWisps || p.dust < CONFIG.player.healCost) this.seqEnd(SEQ_HEAL, N.seqCoolS / 3);
  }

  // Batch 37: his Remnant. Setup when it is in sight in this room, tension when close, the
  // payoff when he breaks it; losing it or leaving it out of sight ends it.
  private seqRemnant(w: World, quiet: boolean): void {
    const p = w.player;
    const st = this.seqStep[SEQ_REMNANT]!;
    const here = w.remnantRoom === w.room.id;
    const d = here ? Math.abs(p.x - w.remnantX) : 1e9;
    if (st === 0) {
      if (!quiet && d <= N.seqRemnantSeePx && d > N.seqRemnantClosePx && this.t >= this.seqCoolUntil[SEQ_REMNANT]!) {
        this.seqKillBase[SEQ_REMNANT] = w.remnantBreaks;
        this.seqAsk(SEQ_REMNANT, 0);
      }
      return;
    }
    if (w.remnantBreaks > this.seqKillBase[SEQ_REMNANT]!) this.seqAsk(SEQ_REMNANT, 2);
    else if (!here || d > N.seqRemnantSeePx * 1.5) this.seqEnd(SEQ_REMNANT, N.seqCoolS / 3);
    else if (st === 1 && !quiet && d <= N.seqRemnantClosePx) this.seqAsk(SEQ_REMNANT, 1);
  }

  // A mite or hairball sequence: in sight starts it, close raises it, a kill pays it off.
  private seqNear(i: number, d: number, see: number, close: number, kills: number, quiet: boolean): void {
    if (d <= see) this.seqSeenAt[i] = this.t;
    const st = this.seqStep[i]!;
    if (st === 0) {
      if (!quiet && d <= see && d > close && this.t >= this.seqCoolUntil[i]!) {
        this.seqKillBase[i] = kills;
        this.seqAsk(i, 0);
      }
      return;
    }
    if (kills > this.seqKillBase[i]!) this.seqAsk(i, 2);
    else if (st === 1 && !quiet && d <= close) this.seqAsk(i, 1);
    else if (this.t - this.seqSeenAt[i]! > N.seqLoseS * HZ) this.seqEnd(i, N.seqCoolS / 3);
  }

  private seqAsk(i: number, step: number): void {
    if (this.seqWant[i] === step) return;
    this.seqWant[i] = step;
    this.seqWantAt[i] = this.t;
  }

  // Ends a sequence; it may start again after restS seconds.
  private seqEnd(i: number, restS: number): void {
    this.seqStep[i] = 0;
    this.seqWant[i] = -1;
    this.seqCoolUntil[i] = this.t + restS * HZ;
  }

  // The waiting sequence line, if any is still fresh.
  private seqPick(): StringKey | null {
    for (let i = 0; i < SEQ_NAMES.length; i++) {
      const step = this.seqWant[i]!;
      if (step < 0) continue;
      if (step === 2 && this.t - this.seqWantAt[i]! > N.seqPayStaleS * HZ) {
        // A missed payoff ends the sequence (another line, such as a first-kill line, had it).
        this.seqEnd(i, N.seqCoolS);
        continue;
      }
      const v = this.seqVar[i]!;
      this.seqVar[i] = (v + 1) % 3;
      this.seqWant[i] = -1;
      if (step === 2) this.seqEnd(i, N.seqCoolS);
      else this.seqStep[i] = step + 1;
      this.seqSaidAt[i] = this.t;
      this.seqOut++;
      this.linesOut++;
      this.sinceAst++;
      return SEQ_LINES[i]![step]![v]!;
    }
    return null;
  }

  private tut(i: number, want: boolean, done: boolean): void {
    if (want) this.mark(i);
    else if (done) this.pendingAt[i] = -1;
  }

  private mark(i: number): void {
    const l = LINES[i]!;
    if (l.every === 0 && this.said[i] === 1) return;
    if (l.every > 0 && this.t - this.lastAt[i]! < l.every * HZ) return;
    if (this.pendingAt[i]! < 0) this.pendingAt[i] = this.t;
  }

  // Batch 151: a trap near enough to see, before he is in it. Only while nothing else waits
  // and no sequence is under way: these lines can come later, a payoff cannot.
  private traps(w: World): void {
    for (let i = 0; i < LINES.length; i++) if (this.pendingAt[i]! >= 0) return;
    for (let i = 0; i < SEQ_NAMES.length; i++) if (this.seqStep[i]! > 0 || this.seqWant[i]! >= 0) return;
    const tr = w.room.traps;
    for (let i = 0; i < tr.length; i += 2) {
      if (Math.abs(w.player.x - tr[i]!) < N.trapSeePx) this.mark(NL.SeeVent + tr[i + 1]!);
    }
  }

  // The first waiting line among ORDER[from..to).
  private pick(from: number, to: number): StringKey | null {
    const stale = N.pendingS * HZ;
    let best = -1;
    for (let o = from; o < to; o++) {
      const i = ORDER[o]!;
      const at = this.pendingAt[i]!;
      if (at < 0) continue;
      if (this.t - at > stale) {
        this.pendingAt[i] = -1;
        continue;
      }
      if (best >= 0) continue;
      if (LINES[i]!.ast && this.sinceAst < N.astEvery - 1) continue;
      best = i;
    }
    if (best < 0) return null;
    const l = LINES[best]!;
    this.pendingAt[best] = -1;
    this.said[best] = 1;
    this.lastAt[best] = this.t;
    this.linesOut++;
    if (l.ast) {
      this.sinceAst = 0;
      this.astOut++;
    } else this.sinceAst++;
    return l.key;
  }

  private watch(w: World, inputOn: boolean): void {
    const p = w.player;
    const room = w.room;
    const id = room.id;
    if (!this.started) {
      this.started = true;
      this.sync(w);
    }
    const changed = w.roomChanges !== this.roomChanges || id !== this.room;
    if (changed) {
      if (id === RoomId.Hub && this.room >= 0 && this.room !== RoomId.Hub && this.said[NL.HubFirst] === 1) this.mark(NL.HubLater);
      if (this.room >= 0 && this.room !== id) this.cableSeenArmed = true;
      this.room = id;
      this.roomChanges = w.roomChanges;
      for (let i = 0; i < SEQ_NAMES.length; i++) this.seqEnd(i, 0);
    }
    this.seqWatch(w);
    this.rooms(w);
    this.deathsAndHits(w);
    this.bosses(w);
    this.gains(w);
    this.moves(w, inputOn);
    void p;
  }

  private rooms(w: World): void {
    const p = w.player;
    const id = w.room.id;
    if (id === RoomId.Hub) {
      this.mark(NL.HubFirst);
      if (p.x > w.room.w - N.hubDoorPx) this.mark(NL.HubDoor);
    } else if (id === RoomId.R1) this.mark(NL.R1First);
    else if (id === RoomId.R3) this.mark(NL.R3First);
    else if (id === RoomId.R7) this.mark(NL.R7First);
    else if (id === RoomId.R4) this.mark(NL.R4First);
    else if (id === RoomId.R8) this.mark(NL.R8First);
    else if (id === RoomId.R5) this.mark(NL.R5First);
    else if (id === RoomId.R6) this.mark(NL.R6First);
    else if (id === RoomId.R9) this.mark(NL.R9First);
    else if (id === RoomId.R10) this.mark(NL.R10First);
    else if (id === RoomId.R11) this.mark(NL.R11First);
    else if (id === RoomId.R12) this.mark(NL.R12First);
    if (this.nearFish < N.mitesNearPx) this.mark(NL.FishFirst);
    if (this.nearFlea < N.mitesNearPx) this.mark(NL.FleaFirst);
    if (this.nearRoach < N.mitesNearPx) this.mark(NL.RoachFirst);
    // Both vines cut, roots still feeding the den: at Mu's door in the hub.
    if (id === RoomId.Hub && p.x > w.room.w - N.hubDoorPx && this.cables >= 2 && !w.cordsDoorOpen()) this.mark(NL.CordLocked);
    // Batch 150: drifting up the radiator's warm air for the first time.
    if (id === RoomId.Hub && p.updraftSteps > 0) this.mark(NL.HubRadiator);
    // Batch 149: at Mu's door on the upper floor while it is shut (after the door's own line).
    if (id === RoomId.Hub && this.said[NL.HubDoor] === 1 && p.x > w.room.w - N.hubDoorPx && p.y < HUB_UPPER_Y + N.muLinesFloorPx && w.linesCut() < 6) this.mark(NL.MuLines);
    if (w.gains[Gain.Compress] === 1 && this.cracksUsed === 0 && this.said[NL.CrackSeen] === 0) {
      const d = w.room.doors;
      for (let i = 0; i < d.length; i += 8) {
        if (isCrack(d[i + 7]!) && Math.abs(d[i]! + d[i + 2]! * 0.5 - p.x) < N.crackSeenPx) {
          this.mark(NL.CrackSeen);
          break;
        }
      }
    }
    if (id === RoomId.R1) {
      const ms = w.mites.pool.active;
      for (let i = 0; i < w.mites.pool.count; i++) {
        if (Math.abs(ms[i]!.x - p.x) < N.mitesNearPx) {
          this.mark(NL.R1Mites);
          break;
        }
      }
    }
    const sun = this.inSun(w);
    this.sunT = sun ? this.sunT + 1 : 0;
    if (sun && id === RoomId.R1) this.mark(NL.R1Sun);
    if (this.sunT >= N.sunS * HZ) this.mark(NL.AsideSun);
    if (w.remnantRoom === id && Math.abs(p.x - w.remnantX) < N.remnantNearPx) this.mark(NL.RemnantNear);
    if (this.cableSeenArmed) {
      const r = w.room;
      const bSeen = w.arena.cableCut && r.cableX >= 0 && Math.abs(p.x - r.cableX) < N.cableSeenPx;
      const aSeen = w.gains[Gain.CableA] === 1 && r.cableAX >= 0 && Math.abs(p.x - r.cableAX) < N.cableSeenPx;
      if (bSeen || aSeen) this.mark(NL.AstCable);
    }
  }

  private inSun(w: World): boolean {
    const sb = w.room.sunbeams;
    const x = w.player.x;
    for (let i = 0; i < sb.length; i += 2) if (x >= sb[i]! && x <= sb[i]! + sb[i + 1]!) return true;
    return false;
  }

  // Batch 130: the needle in hand and no piece of any Way worn.
  private needleOnly(w: World): boolean {
    const p = w.player;
    if (p.weapon !== Weapon.Needle) return false;
    for (let way: number = Way.Knight; way <= Way.Archer; way++) if (w.gear.pieces(way, w.gains, false) > 0) return false;
    return true;
  }

  // Batch 131: in place of the repeat death line, the next unsaid fourth-wall line once
  // enough deaths have passed without a new gain (the lines go in order, so the said count
  // is the next one's place).
  private wallOrRepeat(): number {
    if (!N.fourthWall) return NL.DeathRepeat;
    const j = this.said[NL.Wall1]! + this.said[NL.Wall2]! + this.said[NL.Wall3]! + this.said[NL.Wall4]!;
    if (j < N.fourthWallAt.length && this.noGainDeaths >= N.fourthWallAt[j]!) return NL.Wall1 + j;
    return NL.DeathRepeat;
  }

  private deathsAndHits(w: World): void {
    const p = w.player;
    if (w.gainsGot !== this.gainsGot) {
      this.gainsGot = w.gainsGot;
      this.noGainDeaths = 0;
    }
    if (p.deaths !== this.deaths) {
      this.deaths = p.deaths;
      this.noGainDeaths++;
      const c = p.cause;
      const small = c === Cause.Mite || c === Cause.Hairball || c === Cause.Tape || c === Cause.Snap || c === Cause.Vent || c === Cause.Spark || c === Cause.Bug;
      let i = -1;
      if (small && this.sunT > 0 && this.said[NL.DeathSun] === 0) i = NL.DeathSun;
      else if (c === Cause.Mite && this.said[NL.DeathMite] === 0) i = NL.DeathMite;
      else if (c === Cause.Hairball && this.said[NL.DeathHairball] === 0) i = NL.DeathHairball;
      else if (c === Cause.Bug && this.said[NL.DeathBug] === 0) i = NL.DeathBug;
      else if ((c === Cause.Tape || c === Cause.Snap) && this.said[NL.DeathTape] === 0) i = NL.DeathTape;
      else if (c === Cause.Vent && this.said[NL.HitVent] === 0) i = NL.HitVent;
      else if (this.said[NL.DeathFirst] === 0) i = NL.DeathFirst;
      else i = this.wallOrRepeat();
      // A fourth-wall line waits for the respawn at the nest (owner plan 16:18).
      if (i >= NL.Wall1 && i <= NL.Wall4) this.wallDue = i;
      else this.mark(i);
    }
    if (this.wallDue >= 0 && p.state !== PState.Dead && w.fadeT < 0) {
      this.mark(this.wallDue);
      this.wallDue = -1;
    }
    if (p.hazardHits !== this.hazardHits) {
      this.hazardHits = p.hazardHits;
      if (p.state !== PState.Dead) {
        if (p.cause === Cause.Tape) this.mark(NL.HitTape);
        else if (p.cause === Cause.Vent) this.mark(NL.HitVent);
        else if (p.cause === Cause.Snap) this.mark(NL.HitSnap);
      }
    }
    if (p.hurts !== this.hurts) {
      if (this.prevHealT > 0) this.mark(NL.AsideHealCut);
      this.hurts = p.hurts;
      this.hitT = 0;
    } else this.hitT++;
    this.prevHealT = p.healT;
    if (w.remnantBreaks !== this.breaks) {
      this.breaks = w.remnantBreaks;
      this.mark(NL.RemnantBroken);
    }
    if (w.remnantLost !== this.lost) {
      this.lost = w.remnantLost;
      this.mark(NL.RemnantLost);
    }
    if (w.remnantSweeps !== this.sweeps) {
      this.sweeps = w.remnantSweeps;
      this.mark(NL.NestSweep);
    }
  }

  private bosses(w: World): void {
    const a = w.arena;
    if (a.fightOn && !this.eliteFight) this.mark(NL.EliteIntro);
    this.eliteFight = a.fightOn;
    if (a.eliteDone && !this.eliteDone) this.mark(NL.EliteDown);
    this.eliteDone = a.eliteDone;
    if (a.cableCut && !this.cableB && !a.eliteDone) this.mark(NL.EliteBypass);
    this.cableB = a.cableCut;
    const d = w.den;
    if (d.fightOn && !this.denFight) this.mark(NL.MatIntro);
    this.denFight = d.fightOn;
    if (d.fightOn && d.boss !== null && w.hairballs.phase2(d.boss)) this.mark(NL.MatPhase2);
    if (d.done && !this.denDone) this.mark(NL.MatDown);
    this.denDone = d.done;
    const wd = w.warden;
    if (wd.fightOn && !this.wardenFight) this.mark(NL.WardenIntro);
    this.wardenFight = wd.fightOn;
    if (wd.done && !this.wardenDone) this.mark(NL.WardenDown);
    this.wardenDone = wd.done;
    const pr = w.prism;
    if (pr.fightOn && !this.prismFight) this.mark(NL.PrismIntro);
    this.prismFight = pr.fightOn;
    if (pr.fightOn && pr.phase2()) this.mark(NL.PrismPhase2);
    if (pr.done && !this.prismDone) this.mark(NL.PrismDown);
    this.prismDone = pr.done;
    const m = w.mu;
    if (m.on && !this.muOn) {
      this.mark(NL.MuIntro);
      // Batch 145: the win rule said plainly, queued right behind the intro.
      this.mark(NL.MuRule);
      if (!w.usedOther && w.player.weapon === 0) this.mark(NL.AsideNeedle);
    }
    this.muOn = m.on;
    if (m.on && m.phase === 2 && this.muPhase !== 2 && m.suckPhase !== 2) this.mark(NL.MuPhase2);
    if (m.on && m.phase === m.suckPhase && this.muPhase !== m.phase) this.mark(NL.MuPhase3);
    if (m.on && m.phase === m.spotPhase && this.muPhase !== m.phase) this.mark(NL.MuPhase4);
    // Batch 115: while the turret is unhit, one blind-spot hint per CONFIG.narration.muHintS;
    // the ride hint after the first dash that hits him. Each plays once (held during tells).
    // Batch 124: the dock hint plays when Mu first sits at its dock (the turret counts double
    // only then), turret hit or not; the crown line after the first docked turret hit.
    this.muFightT = m.on ? this.muFightT + 1 : 0;
    const hint = Math.floor(this.muFightT / (N.muHintS * HZ));
    // Batch 145: the crown (blind-spot) hint on his first close approach to Mu's body, not at
    // muHintS; the fall hint stays at 2 x muHintS.
    if (m.on && m.turretHits === 0 && Math.abs(w.player.x - m.x) - CONFIG.coldOpen.muW / 2 < N.muCloseHintPx) this.mark(NL.MuHintSee);
    if (m.on && m.turretHits === 0 && hint === 2 && this.muFightT % (N.muHintS * HZ) === 0) this.mark(NL.MuHintFall);
    if (m.on && m.atDock) this.mark(NL.MuHintDock);
    if (m.on && m.dockTurretHits > 0) this.mark(NL.MuPreyCrown);
    // Batch 125: after the first flick (the narrator is quiet during the tell itself).
    if (m.on && m.flicks > 0) this.mark(NL.MuHintFlick);
    // Batch 130: after the first buck off the deck; once per fight at phase 2, when he fights
    // with the needle and no Way's pieces (checked once, on the phase change).
    if (m.on && m.deckBucks > 0) this.mark(NL.MuHintBuck);
    // Batch 133: once each, after the first ride on the Warden's, Prism's or a Roach's air.
    if (w.bossRides[1]! > 0) this.mark(NL.RideWarden);
    if (w.bossRides[2]! > 0) this.mark(NL.RidePrism);
    if (w.bossRides[3]! > 0) this.mark(NL.RideRoach);
    if (!m.on) this.muPhaseSeen = 0;
    else if (m.phase >= 2 && this.muPhaseSeen < 2) {
      this.muPhaseSeen = m.phase;
      if (this.needleOnly(w)) this.mark(NL.MuHintNeedle);
    }
    if (m.on && m.state === MuMove.Dash && w.player.hurts > this.muHurts && w.player.cause === Cause.Mu) this.mark(NL.MuHintRide);
    this.muHurts = w.player.hurts;
    // Batch 116 (outlast): after three missed lunges; once the misses alone reach half a phase.
    if (m.on && m.strainHeat >= CONFIG.mu.missHeat * 3) this.mark(NL.MuPreyOutlast);
    if (m.on && m.strainHeat >= CONFIG.mu.heatPerPhase / 2) this.mark(NL.MuPreyWarm);
    if (m.on && m.shieldBlocks > 0) this.mark(NL.MuPreyBrace);
    if (m.on && m.grilleHits > 0) this.mark(NL.MuPreyFlank);
    if (m.on && m.cooks > 0) this.mark(NL.MuPreySting);
    if (m.on && m.stalls > 0) this.mark(NL.MuPreyShock);
    if (m.on && m.shieldBreaks > 0) this.mark(NL.MuPreySurge);
    if (m.clogs > this.muClogs && this.muClogs === 0) this.mark(NL.MuClog);
    this.muClogs = m.clogs;
    this.muPhase = m.phase;
    if (m.fooled !== this.fooled) {
      if (m.on) this.mark(NL.MuBaited);
      this.fooled = m.fooled;
    }
    if (m.docks !== this.docks) {
      if (m.on) this.mark(NL.MuDock);
      this.docks = m.docks;
    }
  }

  private gains(w: World): void {
    const cables = w.gains[Gain.CableA]! + (w.arena.cableCut ? 1 : 0);
    if (cables > this.cables) {
      this.mark(cables >= 2 ? NL.CableTwo : NL.CableOne);
      this.cableSeenArmed = false;
    }
    this.cables = cables;
    if (w.gains[Gain.Skip]! > this.skip) this.mark(NL.Skip);
    this.skip = w.gains[Gain.Skip]!;
    if (w.gains[Gain.Shortcut]! > this.shortcut) this.mark(NL.AstShortcut);
    this.shortcut = w.gains[Gain.Shortcut]!;
    if (w.glimpseT >= 0 && this.glimpse < 0) this.mark(NL.Glimpse);
    this.glimpse = w.glimpseT;
    if (w.kills > this.kills && this.kills === 0) this.mark(NL.AstMite);
    this.kills = w.kills;
    if (w.doorsUsed > this.doors && this.doors === 0) this.mark(NL.AstDoor);
    this.doors = w.doorsUsed;
    if (w.rests > this.rests) {
      if (this.rests === 0) this.mark(NL.NestFirst);
      else if (this.said[NL.NestFirst] === 1) this.mark(NL.AstNest);
    }
    this.rests = w.rests;
    const pin = w.gains[Gain.Pin] === 1;
    if (pin && !this.pinGot) this.mark(NL.PinGot);
    this.pinGot = pin;
    // Batch 148: the first time a second weapon is owned (the Needle is always owned).
    const two = w.arena.lensOwned || w.gains[Gain.Shield] === 1 || pin || w.gains[Gain.Wire] === 1;
    if (two && !this.twoWeapons) this.mark(NL.WeaponSwap);
    this.twoWeapons = two;
    if (w.cracksUsed > this.cracksUsed && this.cracksUsed === 0) {
      this.mark(NL.CrackFirst);
      this.pendingAt[NL.CrackSeen] = -1;
    }
    this.cracksUsed = w.cracksUsed;
    const g = w.gains;
    const cords = g[Gain.CordR4]! + g[Gain.CordR6]! + g[Gain.CordR9]! + g[Gain.CordR12]!;
    if (cords > this.cords) this.mark(cords >= 4 ? NL.CordAll : NL.CordOne);
    this.cords = cords;
    if (w.ventsUsed > this.vents && this.vents === 0) this.mark(NL.SkipDuct);
    this.vents = w.ventsUsed;
  }

  private moves(w: World, inputOn: boolean): void {
    const p = w.player;
    if (p.wallJumps > this.wallJumps) {
      this.mark(NL.WallJump);
      this.jumpChain = this.t - this.lastWallJumpT <= N.climbChainS * HZ ? this.jumpChain + 1 : 1;
      this.lastWallJumpT = this.t;
      if (this.jumpChain >= N.climbJumps) this.mark(NL.AstClimb);
    }
    this.wallJumps = p.wallJumps;
    if (p.heals > this.heals) {
      if (this.heals === 0) this.mark(NL.AstHeal);
      if (p.healSteps > N.slowHealS * HZ) this.mark(NL.AsideHeal);
    }
    this.heals = p.heals;
    this.driftT = p.drifting ? this.driftT + 1 : 0;
    this.runT = p.onGround && p.vx !== 0 ? this.runT + 1 : 0;
    if (this.driftT >= N.driftS * HZ) this.mark(NL.AsideDrift);
    // Tutorial (decision 150): slash in the carpet, then the three-hit combo, then the heavy;
    // the drift whenever he falls without drifting. Each repeats until the move is done.
    // A line still waiting is dropped once its move is done.
    if (p.state === PState.Play) {
      const slashed = p.used[0] === 1;
      const comboed = p.finishers > 0;
      this.tut(NL.TutSlash, !slashed && w.room.id === RoomId.R1, slashed);
      this.tut(NL.TutCombo, slashed && !comboed, comboed);
      this.tut(NL.TutHeavy, comboed && p.used[5] === 0, p.used[5] === 1);
      this.tutFallT = p.used[1] === 0 && !p.onGround && p.vy > 0 ? this.tutFallT + 1 : 0;
      // Batch 137: measured, the lesson came 0.1-5.4 s after his first landing (it waits for a
      // free voice after a fall); it is now also offered on his first hub step, before any fall.
      const offer = !this.driftOffered && w.room.id === RoomId.Hub;
      if (offer) this.driftOffered = true;
      this.tut(NL.TutDrift, offer || this.tutFallT >= N.tutFallS * HZ, p.used[1] === 1);
      // Batch 29: Compress once owned, the step-through with the Pin in hand, the flurry once
      // the whole set is worn; each until first used.
      const folded = p.used[6] === 1;
      this.tut(NL.TutCompress, w.gains[Gain.Compress] === 1 && !folded, folded);
      this.tut(NL.TutStep, p.weapon === Weapon.Pin && p.stepThroughs === 0, p.stepThroughs > 0);
      this.tut(NL.TutFlurry, p.rogueFull && p.flurries === 0, p.flurries > 0);
      // Batch 61: Draft Dash once owned; the blink with the wire in hand; the backflip with
      // light in the lens; the Chain arc and the Focus beam once each set is worn.
      this.tut(NL.TutDash, p.airDash && p.airDashes === 0, p.airDashes > 0);
      this.tut(NL.TutBlink, p.weapon === Weapon.Wire && p.blinks === 0, p.blinks > 0);
      this.tut(NL.TutChain, p.mageFull && p.arcs === 0, p.arcs > 0);
      this.tut(NL.TutFlip, p.weapon === Weapon.Lens && p.pips > 0 && p.flips === 0, p.flips > 0);
      this.tut(NL.TutBeam, p.archerFull && p.beams === 0, p.beams > 0);
      // Batch 125: the shield charge with the thimble in hand; the slam in the air once the
      // fold is known; Static once there is enough for a pounce. Each until first used.
      this.tut(NL.TutCharge, p.weapon === Weapon.Shield && p.charges === 0, p.charges > 0);
      this.tut(NL.TutSlam, folded && p.slams === 0 && !p.onGround && p.vy > 0, p.slams > 0);
      this.tut(NL.TutStatic, p.cling && p.static >= CONFIG.stat.pounceCost && p.pounces === 0, p.pounces > 0);
    }
    if (p.barrierSoaks > this.soaks && this.soaks === 0) this.mark(NL.RobeFirst);
    this.soaks = p.barrierSoaks;
    if (p.wards > this.wards && this.wards === 0) this.mark(NL.WardFirst);
    this.wards = p.wards;
    if (p.stepThroughs > this.steps && this.steps === 0) this.mark(NL.StepFirst);
    this.steps = p.stepThroughs;
    if (p.evades > this.evades && this.evades === 0) this.mark(NL.CloakFirst);
    this.evades = p.evades;
    if (p.flurries > this.flurries && this.flurries === 0) this.mark(NL.FlurryFirst);
    this.flurries = p.flurries;
    const resting = p.state === PState.Rest;
    this.idleT = inputOn || resting || p.state !== PState.Play ? 0 : this.idleT + 1;
    if (this.idleT >= N.idleS * HZ) this.mark(NL.AsideIdle);
    if (p.onGround) {
      if (!this.wasGround && p.state === PState.Play) {
        if (p.y - this.fallTop >= N.landFallPx) this.mark(NL.AstLand);
        // The missed jump: a jump from the ground that came down well below where it left.
        if (p.y - this.jumpY >= N.missJumpDropPx && Math.abs(p.x - this.jumpX) >= N.missJumpRunPx) this.mark(NL.AsideMissJump);
      }
      this.jumpY = -1e9;
      this.fallTop = p.y;
    } else {
      if (this.wasGround && p.vy < 0) {
        this.jumpY = p.y;
        this.jumpX = p.x;
      }
      if (p.y < this.fallTop) this.fallTop = p.y;
    }
    this.wasGround = p.onGround;
  }
  // @hot-end

  // Counters as they stand when narration starts (a Continue, or the cold open's hand-off),
  // so nothing earlier fires as if it just happened.
  private sync(w: World): void {
    const p = w.player;
    this.room = -1;
    this.roomChanges = w.roomChanges;
    this.deaths = p.deaths;
    this.gainsGot = w.gainsGot;
    this.hazardHits = p.hazardHits;
    this.hurts = p.hurts;
    this.wallJumps = p.wallJumps;
    this.heals = p.heals;
    this.kills = w.kills;
    this.doors = w.doorsUsed;
    this.cables = w.gains[Gain.CableA]! + (w.arena.cableCut ? 1 : 0);
    this.breaks = w.remnantBreaks;
    this.sweeps = w.remnantSweeps;
    this.lost = w.remnantLost;
    this.rests = w.rests;
    this.eliteDone = w.arena.eliteDone;
    this.cableB = w.arena.cableCut;
    this.denDone = w.den.done;
    this.skip = w.gains[Gain.Skip]!;
    this.shortcut = w.gains[Gain.Shortcut]!;
    this.fallTop = p.y;
    this.wardenFight = w.warden.fightOn;
    this.wardenDone = w.warden.done;
    this.pinGot = w.gains[Gain.Pin] === 1;
    this.twoWeapons = w.arena.lensOwned || w.gains[Gain.Shield] === 1 || this.pinGot || w.gains[Gain.Wire] === 1;
    this.cracksUsed = w.cracksUsed;
    this.steps = p.stepThroughs;
    this.evades = p.evades;
    this.flurries = p.flurries;
    this.jumpY = -1e9;
    this.muClogs = w.mu.clogs;
    this.prismFight = w.prism.fightOn;
    this.prismDone = w.prism.done;
    const g = w.gains;
    this.cords = g[Gain.CordR4]! + g[Gain.CordR6]! + g[Gain.CordR9]! + g[Gain.CordR12]!;
    this.soaks = p.barrierSoaks;
    this.wards = p.wards;
    this.vents = w.ventsUsed;
  }
}
