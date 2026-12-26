// The Mu fight in R7 (batch 16; GDD 9, decisions 52-60, 114, 130, 137-139). Box prototype.
// Mu learns within the attempt: a heat map of where the dustball stands and dodges aims its
// Sweep dash, and the heights where he clings aim its Edge Clean. Nothing draws the map; its
// aim and voice show the learning (decision 52), and its memory resets every attempt (53).
// Heat, not health (54): hits add Heat, the turret double (58); Heat vents slowly, never
// below the phase reached (55). Phases: Sweep Mode (dash, side-brush flick) and, with
// wall-jump owned, Edge Clean (59); after the expert skip only the first (95). Dock pauses
// about every 27 s (59). Mites wander in; one Mu swallows vents Heat (60). Every move has a
// pose tell of at least 0.4 s on Mu's body plus its chime (decisions 35, 137-139).
// Batch 30: with Compress owned, a third phase, Max Suction (GDD 9): Mu plants and pulls
// everything in front of its intake; a pellet is too dense to pull, and a Compress slam on
// its top clogs it (Heat and a stall).

import { CONFIG, type StringKey } from '../config';
import { VS } from '../core/viewSize';
import { Pool, type Pooled } from '../core/pool';
import { cue, S } from '../core/sfx';
import { HeatMap } from './heatMap';
import { drawMuBody, MuLook } from './muArt';
import { Kit, type FeltArt } from './felt';
import { type Mite, type Mites } from './mites';
import type { Player } from './player';
import { GATE_OPEN_X, MU_DECK_W, type RoomDef } from './rooms';
import { newPose, P_DX, P_FLASH, P_LIFT, restPose, TellKind, tellPose } from './tells';

const U = CONFIG.mu;
const C = CONFIG.coldOpen;
const P = CONFIG.player;
const HZ = CONFIG.loop.stepHz;

// Batch 115 (Mu as the true Goliath): Mu's lane, from the gate to the table leg at the far
// end, its centre's range (the bumper lips touch the gate and the leg at the ends).
export function laneMin(room: RoomDef): number {
  return room.muGateX + CONFIG.eliteArena.gateW + C.lipW + C.muW / 2;
}
export function laneMax(room: RoomDef): number {
  return room.w - U.legPx - C.lipW - C.muW / 2;
}

// What landed a hit on Mu (batch 117c).
export const HitKind = { Strike: 0, Bolt: 1, Beam: 2, Arc: 3 } as const;

export const MuMove = {
  Off: 0,
  Intro: 1,
  Idle: 2,
  DashTell: 3,
  Dash: 4,
  Bump: 5,
  FlickTell: 6,
  EdgeDrive: 7,
  EdgeTell: 8,
  Edge: 9,
  Dock: 10,
  Overheat: 11,
  SuckTell: 12,
  Suck: 13,
  Clog: 14,
  SpotTell: 15,
  Spot: 16,
} as const;

function steps(s: number): number {
  return Math.round(s * HZ);
}

// A bit of grit flicked by the side brush: flies in an arc (chip damage).
export class Grit implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
}
function resetGrit(g: Grit): void {
  g.x = 0;
  g.y = 0;
  g.px = 0;
  g.py = 0;
  g.vx = 0;
  g.vy = 0;
}

export class MuFight {
  on = false;
  state: number = MuMove.Off;
  t = 0;
  x = 0;
  px = 0;
  dir = -1;
  // Hits from behind with the Rogue 2-piece (batch 27, tests).
  crits = 0;
  target = 0;
  heat = 0;
  phases = 2;
  phase = 1;
  // The phase Max Suction starts in (99: not in this fight).
  suckPhase = 99;
  // Batch 45: the phase Spot Clean starts in (99: not in this fight); Spot Cleans started,
  // rings thrown, ring hits; the rings' fronts (x, NaN when gone; left then right per ring).
  spotPhase = 99;
  spots = 0;
  // Batch 129 (prototype, CONFIG.mu.deckBuckS): steps the dustball has stood on the deck
  // without a break, and the Spot Cleans that threw him off for it.
  deckT = 0;
  // Batch 132: the current Spot Clean was a buck (it sweeps the lips too).
  spotBuck = false;
  deckBucks = 0;
  // Batch 116 (outlast): this dash is a back-off; the current dash or flick touched him; a
  // flick's grit is still in the air; Heat from missed moves (a count for tests and bots).
  backing = false;
  moveHit = false;
  private flickLive = false;
  strainHeat = 0;
  // Batch 116: dashes away from a dustball pinned at a lane end.
  backOffs = 0;
  rings = 0;
  ringHits = 0;
  readonly ringX = new Float32Array(U.spotWaves * 2);
  // Batch 51: Roach Sentinels sent out (the world spawns them on a dock pause in phase 4).
  sentinels = 0;
  // Batch 53: power cords still uncut this fight (0-4); Heat per phase scales with them.
  uncut = 0;
  heatPer: number = U.heatPerPhase;
  pace = 1;
  // Batch 53: the fight's Dust gain factor (the world hands it to the player while Mu is on).
  dustK = 1;
  // Batch 53: the dash and edge brush's wisps, and the grit's (heavier with cords uncut).
  dashW: number = U.dashWisps;
  gritW: number = U.gritWisps;
  private dashTell1Steps = steps(U.dashTellS);
  private dashTell2Steps = steps(U.dashTellS2);
  overheated = false;
  // Steps since the last dock pause; moves started (for the Edge Clean turn).
  sinceDock = 0;
  moves = 0;
  // Edge Clean: which wall (-1 left, 1 right) and the brush's height (feet y it aims at).
  edgeSide = 1;
  edgeY = 0;
  wheelA = 0;
  // Learning (reset each attempt): floor positions and cling heights per wall side.
  readonly xMap: HeatMap;
  readonly yMapL: HeatMap;
  readonly yMapR: HeatMap;
  readonly grit = new Pool<Grit>(U.gritPool, () => new Grit(), resetGrit);
  // Counters (tests, the narrator later).
  dashes = 0;
  flicks = 0;
  edges = 0;
  docks = 0;
  swallowed = 0;
  fooled = 0;
  // Batch 30: Max Suctions started, gulps (he reached the intake), clogs, steps a pellet sat
  // in the pull unmoved.
  sucks = 0;
  gulps = 0;
  clogs = 0;
  // Batch 117a: dashes blocked and suctions braced by a shield charge.
  shieldBlocks = 0;
  // Batch 121: shield charges a cord-fed heavy dash went through (the prey line's cue).
  shieldBreaks = 0;
  // Batch 117d: stalls by a chain arc; steps until the next stall can land; stalled now.
  stalls = 0;
  stallCoolT = 0;
  stalled = false;
  // Batch 117c: turret cooks started by a Focus beam; steps left cooking.
  cooks = 0;
  cookT = 0;
  // Batch 117b: grille hits; steps left with the vent choked.
  grilleHits = 0;
  ventStopT = 0;
  // Batch 117a: the current dash is a recoil from a block (it ends without a rest).
  private recoil = false;
  pelletHeld = 0;
  learnedAims = 0;
  bodyHits = 0;
  turretHits = 0;
  // Batch 124: turret hits while docked (they count turretK), and true while Mu sits at its dock.
  dockTurretHits = 0;
  atDock = false;
  minTellSeen = 1e9;

  // @hot
  // True while a move's tell is on its body (the narrator stays quiet, decision 119).
  anyTell(): boolean {
    const s = this.state;
    return this.on && (s === MuMove.DashTell || s === MuMove.FlickTell || s === MuMove.EdgeTell || s === MuMove.SuckTell || s === MuMove.SpotTell || this.spotFlare());
  }

  // Batch 121: the heavy dash's sparks (0 none, else the frame 1 or 2): a cord-fed dash's tell
  // and the dash itself, never a light one.
  surgeFrame(): number {
    const s = this.state;
    if (!U.surgeOn || !this.on || this.dashW <= U.dashWisps || (s !== MuMove.DashTell && s !== MuMove.Dash)) return 0;
    return 1 + (Math.floor((this.t / HZ) * U.surgeHz) & 1);
  }

  // In a Spot Clean, the brushes flare before each later ring (that ring's tell).
  spotFlare(): boolean {
    if (this.state !== MuMove.Spot || this.ringsThrown >= U.spotWaves) return false;
    return this.spotGapSteps - (this.t % this.spotGapSteps) <= this.spotFlareSteps;
  }
  // @hot-end
  attempts = 0;
  // A Mu line to say (the world hands it to the speech queue and clears it), or null.
  line: StringKey | null = null;
  private hitBy = 0;
  private overDash = false;
  private gulp = false;
  private miteT = 0;
  private readonly pose = newPose();
  private readonly look = new MuLook();
  private readonly introSteps = steps(U.introS);
  private restSteps = steps(U.restS);
  private readonly bumpSteps = steps(U.bumpS);
  private flickSteps = steps(U.flickTellS);
  private edgeTellSteps = steps(U.edgeTellS);
  private readonly edgeSteps = steps(U.edgeS);
  private dockEvery = steps(U.dockEveryS);
  private readonly dockStay = steps(U.dockStayS);
  private readonly miteEvery = steps(U.miteEveryS);
  private readonly overheatSteps = steps(U.overheatS);
  private readonly suckTellSteps = steps(U.suckTellS);
  private readonly spotTellSteps = steps(U.spotTellS);
  private readonly spotGapSteps = steps(U.spotGapS);
  private readonly spotFlareSteps = steps(U.spotFlareS);
  private ringsThrown = 0;
  private readonly suckSteps = steps(U.suckS);
  private readonly clogSteps = steps(U.clogS);

  constructor(roomW: number, roomH: number) {
    this.xMap = new HeatMap(roomW, U.binPx);
    this.yMapL = new HeatMap(roomH, U.clingBinPx);
    this.yMapR = new HeatMap(roomH, U.clingBinPx);
  }

  heatMax(): number {
    return this.heatPer * this.phases;
  }

  // The phase floor: Heat never vents below the line of the phase reached (decision 55).
  floor(): number {
    return (this.phase - 1) * this.heatPer;
  }

  // Batch 151: steps until Mu's dash reaches x px (in its tell or dashing at x), or -1.
  dashIn(x: number): number {
    if (!this.on || (this.state !== MuMove.DashTell && this.state !== MuMove.Dash)) return -1;
    if (Math.sign(x - this.x) !== this.dir) return -1;
    const travel = Math.max(0, Math.abs(x - this.x) - C.muW / 2) / (U.dashSpeed * this.pace);
    return this.state === MuMove.DashTell ? Math.max(0, this.dashTellSteps() - this.t) + travel : travel;
  }

  // Playtest 2026-12-26: under a bumper lip (feet h px over the floor) a jump only bumps his head.
  underLip(x: number, h: number): boolean {
    return h < C.lipH && Math.abs(x - this.x) - C.muW / 2 < C.lipW + P.bodyHalfW;
  }

  dashTellSteps(): number {
    return this.phase >= 2 ? this.dashTell2Steps : this.dashTell1Steps;
  }

  // Batch 53: Mu's pace with `uncut` cords (1 with all cut): faster moves and rests, shorter
  // tells, never under cordTellMinS.
  private setPace(uncut: number): void {
    const k = 1 + U.cordPaceK * uncut;
    const tell = (s: number): number => Math.max(steps(U.cordTellMinS), steps(s / k));
    this.pace = k;
    this.dustK = Math.max(U.cordDustMin, 1 - U.cordDustK * uncut);
    const heavy = uncut >= U.cordHeavyAt;
    this.dashW = heavy ? U.dashWisps * 2 : U.dashWisps;
    this.gritW = heavy ? U.gritWisps * 2 : U.gritWisps;
    this.restSteps = steps(U.restS / k);
    this.flickSteps = tell(U.flickTellS);
    this.edgeTellSteps = tell(U.edgeTellS);
    this.dashTell1Steps = tell(U.dashTellS);
    this.dashTell2Steps = tell(U.dashTellS2);
  }

  // Room entry, a nest rest, a death: Mu back at its dock, gate open, memory wiped (53).
  // suckPhase: the phase Max Suction joins (99 none). uncut: power cords still uncut (batch
  // 53): each adds cordHeatK to the Heat per phase and cordDockS between dock pauses.
  reset(room: RoomDef, phases: number, suckPhase = 99, spotPhase = 99, uncut = 0): void {
    this.uncut = uncut;
    this.deckT = 0;
    this.deckBucks = 0;
    this.spotBuck = false;
    this.heatPer = U.heatPerPhase * (1 + U.cordHeatK * uncut);
    this.dockEvery = steps(U.dockEveryS + U.cordDockS * uncut);
    this.setPace(uncut);
    this.on = false;
    this.state = MuMove.Off;
    this.t = 0;
    this.atDock = false;
    this.heat = 0;
    this.phase = 1;
    this.phases = phases;
    this.suckPhase = U.suckOn ? suckPhase : 99;
    this.spotPhase = U.spotOn ? spotPhase : 99;
    this.sentinels = 0;
    this.ringX.fill(NaN);
    this.ringsThrown = 0;
    this.gulp = false;
    this.overheated = false;
    this.sinceDock = 0;
    this.moves = 0;
    this.miteT = 0;
    this.line = null;
    this.xMap.reset();
    this.yMapL.reset();
    this.yMapR.reset();
    this.grit.releaseAll();
    if (room.muGateX < 0) return;
    this.x = room.dockX;
    this.px = this.x;
    this.dir = -1;
    room.solids[room.gateSolid * 4] = GATE_OPEN_X;
    this.placeTop(room);
  }

  // After reset(): Mu already beaten (the ending still to be seen): it stands dead at its dock,
  // overheated as at the win, with no body, deck or gate in the way.
  switchOff(room: RoomDef): void {
    this.overheated = true;
    this.state = MuMove.Overheat;
    this.placeTop(room);
  }

  // Walking past the gate starts the fight: the gate shuts and Mu names a habit (114).
  start(room: RoomDef, habit: StringKey): void {
    this.on = true;
    this.attempts++;
    room.solids[room.gateSolid * 4] = room.muGateX;
    this.go(MuMove.Intro);
    this.line = habit;
  }

  // @hot
  step(room: RoomDef, p: Player, mites: Mites): void {
    this.px = this.x;
    if (room.muGateX < 0 || !this.on) return;
    this.t++;
    this.sinceDock++;
    this.learn(p, room.floorY);
    // Batch 132: standing on a lip counts too (the sweep found a lip camper never hit).
    const onDeck = p.onGround && Math.abs(p.y - (room.floorY - C.muH)) < 1 && Math.abs(p.x - this.x) < C.muW / 2;
    this.deckT = onDeck || this.onLip(p, room.floorY) ? this.deckT + 1 : 0;
    this.vent();
    this.stepMove(room, p);
    this.stepGrit(room);
    this.stepRings(room);
    this.swallow(mites);
    this.spawnMites(room, mites);
    if (this.state === MuMove.Dash) this.suck(p);
    else if (this.state === MuMove.Suck) this.vortex(p, room.floorY);
    this.wheelA += (this.x - this.px) / CONFIG.tells.muWheelR;
    if (this.state === MuMove.DashTell) this.wheelA += CONFIG.tells.muRevRad * Math.min(1, this.t / this.dashTellSteps());
    this.placeTop(room);
  }

  private stepMove(room: RoomDef, p: Player): void {
    const s = this.state;
    if (s === MuMove.Intro || s === MuMove.Idle) {
      if (this.t >= (s === MuMove.Intro ? this.introSteps : this.restSteps)) this.choose(room, p);
    } else if (s === MuMove.DashTell) {
      if (this.t >= this.dashTellSteps()) this.endTell(MuMove.Dash);
    } else if (s === MuMove.Dash) {
      if (this.drive(this.target, U.dashSpeed * this.pace)) {
        if (Math.abs(p.x - this.x) > U.fooledPx) {
          this.fooled++;
          this.line = 'mu.recalc';
        }
        // Batch 116 (owner 2026-12-14, outlast): a dash aimed at him that never touched him
        // strains the motor. A back-off dash aims at nothing and adds none.
        if (U.outlastOn && !this.backing && !this.moveHit) this.strain(U.missHeat);
        // Batch 120d: a strain that overheats it ends the move there (the next state used to
        // replace Overheat, so Mu fought on marked overheated and overheated again).
        if (this.overheated) return;
        // Batch 117a: a recoil from a shield block shakes it off with no rest (the block trades
        // the punish window of a rest for its Heat burst; with a rest, blocks won in 80 s).
        if (this.recoil) {
          this.recoil = false;
          this.go(MuMove.Idle);
        } else this.go(MuMove.Bump);
      }
    } else if (s === MuMove.Bump) {
      if (this.t >= this.bumpSteps) this.go(MuMove.Idle);
    } else if (s === MuMove.FlickTell) {
      if (this.t >= this.flickSteps) {
        this.endTell(MuMove.Idle);
        this.flick(p, room.floorY);
      }
    } else if (s === MuMove.EdgeDrive) {
      const wallX = this.edgeSide > 0 ? laneMax(room) : laneMin(room);
      if (this.drive(wallX, U.driveSpeed * this.pace)) this.go(MuMove.EdgeTell);
    } else if (s === MuMove.EdgeTell) {
      if (this.t >= this.edgeTellSteps) this.endTell(MuMove.Edge);
    } else if (s === MuMove.Edge) {
      if (this.t >= this.edgeSteps) {
        // Batch 116d (outlast): a brush up the wall that never touched him strains the motor.
        if (U.outlastOn && !this.moveHit) this.strain(U.missHeat * U.strainMoveK);
        if (this.overheated) return;
        this.go(MuMove.Idle);
      }
    } else if (s === MuMove.Dock) {
      if (this.drive(room.dockX, U.driveSpeed * this.pace)) {
        this.atDock = true;
        if (this.t >= this.dockStay) {
          this.sinceDock = 0;
          this.go(MuMove.Idle);
        }
      } else this.t = 0;
    } else if (s === MuMove.SuckTell) {
      if (this.t >= this.suckTellSteps) this.endTell(MuMove.Suck);
    } else if (s === MuMove.Suck) {
      if (this.gulp) {
        this.gulp = false;
        this.gulps++;
        this.go(MuMove.Bump);
      } else if (this.t >= this.suckSteps) {
        // Batch 116d (outlast): full suction that caught nothing strains the motor.
        if (U.outlastOn) this.strain(U.missHeat * U.strainMoveK);
        if (this.overheated) return;
        this.go(MuMove.Bump);
      }
    } else if (s === MuMove.SpotTell) {
      if (this.t >= this.spotTellSteps) this.endTell(MuMove.Spot);
    } else if (s === MuMove.Spot) {
      if (this.ringsThrown < U.spotWaves && this.t % this.spotGapSteps === 0) this.throwRing();
      else if (this.ringsThrown >= U.spotWaves && this.t >= this.spotGapSteps * U.spotWaves) this.go(MuMove.Idle);
    } else if (s === MuMove.Clog) {
      if (this.t >= this.clogSteps) this.go(MuMove.Idle);
    } else if (s === MuMove.Overheat) {
      if (this.t >= this.overheatSteps) {
        this.on = false;
        room.solids[room.gateSolid * 4] = GATE_OPEN_X;
      }
    }
  }

  // The next move: a dock pause when due; in phase 2 every third move an Edge Clean (once a
  // cling height is known); otherwise a Sweep dash, or a flick when he is far or above.
  private choose(room: RoomDef, p: Player): void {
    if (this.sinceDock >= this.dockEvery) {
      this.docks++;
      this.line = 'mu.lowbat';
      this.go(MuMove.Dock);
      return;
    }
    this.moves++;
    const cling = this.yMapL.samples + this.yMapR.samples > 0;
    // Batch 129 (prototype): a dustball that has stood on the deck deckBuckS gets a Spot Clean
    // (its spinning top throws him off), in any phase.
    if (U.deckBuckS > 0 && this.deckT >= U.deckBuckS * HZ) {
      this.deckBucks++;
      this.spotBuck = true;
      this.spots++;
      this.line = 'mu.spot';
      this.go(MuMove.SpotTell);
      return;
    }
    if (this.phase >= this.spotPhase && this.moves % U.spotEvery === 2) {
      this.spotBuck = false;
      this.spots++;
      this.line = 'mu.spot';
      this.go(MuMove.SpotTell);
      return;
    }
    if (this.phase >= this.suckPhase && this.moves % U.suckEvery === 1) {
      this.dir = p.x > this.x ? 1 : -1;
      this.sucks++;
      this.moveHit = false;
      this.line = 'mu.maxSuction';
      this.go(MuMove.SuckTell);
      return;
    }
    if (this.phase >= 2 && cling && this.moves % U.edgeEvery === 0) {
      this.edgeSide = this.yMapR.samples >= this.yMapL.samples ? 1 : -1;
      const m = this.edgeSide > 0 ? this.yMapR : this.yMapL;
      this.edgeY = m.hottest(room.floorY);
      this.edges++;
      this.moveHit = false;
      this.line = 'mu.edge';
      this.go(MuMove.EdgeDrive);
      return;
    }
    // Batch 115: on its deck or up on the ledges and cables counts as above.
    const far = Math.abs(p.x - this.x) - C.muW / 2 > U.suckRangePx * 2 || p.y < room.floorY - C.muH;
    if (far && this.moves % 2 === 0) {
      this.dir = p.x > this.x ? 1 : -1;
      // Batch 116d: a flick's miss is judged on its own grit, not the last move's.
      this.moveHit = false;
      this.go(MuMove.FlickTell);
      return;
    }
    this.aim(room, p);
    // Batch 116: a dash to where it already stands moves nothing. A dustball up high (a cable,
    // the rail, its own deck) gets a grit flick; one level with it at a lane end (pinned by the
    // gate or the leg, where a flick could not be dodged) sees it back off with a dash away
    // from him, so the next dash comes at him from range (rideable, and it sweeps the pocket).
    if (Math.abs(this.target - this.x) < U.binPx) {
      const side = p.x > this.x ? 1 : -1;
      if (p.y < room.floorY - C.lipH - 10) {
        this.dashes--;
        this.dir = side;
        this.moveHit = false;
        this.go(MuMove.FlickTell);
        return;
      }
      const t = this.x - side * U.backOffPx;
      const min = laneMin(room);
      const max = laneMax(room);
      this.target = t < min ? min : t > max ? max : t;
      this.dir = this.target >= this.x ? 1 : -1;
      this.backOffs++;
      this.backing = true;
    } else this.backing = false;
    this.moveHit = false;
    this.go(MuMove.DashTell);
  }

  // Sweep dash target: the learned hottest spot once it knows him, else where he stands.
  private aim(room: RoomDef, p: Player): void {
    const learned = this.xMap.hottest(p.x);
    const t = this.xMap.samples > HZ * 4 ? learned : p.x;
    if (this.xMap.samples > HZ * 4 && Math.abs(learned - p.x) > U.binPx * 2) {
      this.learnedAims++;
      this.line = 'mu.pattern';
    }
    const min = laneMin(room);
    const max = laneMax(room);
    this.target = t < min ? min : t > max ? max : t;
    this.dir = this.target >= this.x ? 1 : -1;
    this.dashes++;
  }

  private endTell(next: number): void {
    if (this.t < this.minTellSeen) this.minTellSeen = this.t;
    this.go(next);
  }

  // Grit arcs from the side brush toward the dustball (chip hits), aimed with a spread.
  // Batch 116: a ballistic arc from the brush at the floor to the dustball's core, its apex
  // U.gritApexPx above the higher of the two (it used to start muH above his feet and pass
  // a few px under the core, so a camper up high was never hit).
  private flick(p: Player, floorY: number): void {
    cue(S.muBrush);
    this.flicks++;
    this.flickLive = true;
    this.moveHit = false;
    const x0 = this.x + this.dir * (C.muW / 2);
    const y0 = floorY - C.brushRootPx;
    const ty = p.coreY();
    const g = P.gravity;
    const apex = Math.min(y0, ty) - U.gritApexPx;
    const vy = -Math.sqrt(2 * g * (y0 - apex));
    const tFlight = -vy / g + Math.sqrt((2 * (ty - apex)) / g);
    const vx = (p.x - x0) / tFlight;
    for (let i = 0; i < U.gritCount; i++) {
      const o = this.grit.acquire();
      if (o === null) return;
      o.x = x0;
      o.y = y0;
      o.px = x0;
      o.py = y0;
      o.vx = vx + (i - (U.gritCount - 1) / 2) * U.gritSpread;
      o.vy = vy;
    }
  }

  private stepGrit(room: RoomDef): void {
    // Batch 116 (outlast): a flick whose grit all came down without touching him strains too.
    if (this.flickLive && this.grit.count === 0) {
      this.flickLive = false;
      if (U.outlastOn && !this.moveHit) this.strain(U.missHeat * U.flickMissK);
    }
    const a = this.grit.active;
    for (let i = this.grit.count - 1; i >= 0; i--) {
      const o = a[i]!;
      o.px = o.x;
      o.py = o.y;
      o.vy += P.gravity;
      o.x += o.vx;
      o.y += o.vy;
      if (o.y >= room.floorY || o.x < 0 || o.x > room.w) this.grit.release(o);
    }
  }

  // Learning: where he stands, how he dodges a dash (going over Mu), where he clings.
  private learn(p: Player, floorY: number): void {
    if (p.onGround) this.xMap.add(p.x, 1);
    if (p.clinging) (p.wallSide > 0 ? this.yMapR : this.yMapL).add(p.y, 1);
    // Batch 115: riding its dash in the air or on a lip is the dodge it learns.
    const over = this.state === MuMove.Dash && (this.carrying(p, floorY) || (Math.abs(p.x - this.x) < C.muW / 2 && p.y <= floorY - C.muH + 1));
    if (over && !this.overDash) this.xMap.add(p.x, U.dodgeWeight);
    this.overDash = over;
  }

  private vent(): void {
    if (this.state === MuMove.Overheat) return;
    // Batch 117d: the stall's cooldown runs down; the stall ends with its rest.
    if (this.stallCoolT > 0) this.stallCoolT--;
    if (this.stalled && this.state !== MuMove.Bump) this.stalled = false;
    // Batch 117c: a cooking turret heats the motor.
    if (this.cookT > 0) {
      this.cookT--;
      this.addHeat(CONFIG.archer.muCookPerS / HZ);
    }
    // Batch 117b: a grille hit chokes the vent.
    if (this.ventStopT > 0) {
      this.ventStopT--;
      return;
    }
    const f = this.floor();
    this.heat -= U.ventPerS / HZ;
    if (this.heat < f) this.heat = f;
  }

  // Needle-hits n on a box (x, y, w, h) from swing id: Heat on the body, double on the
  // turret (batch 124: only while docked, CONFIG.mu.turretDockOnly). True if it landed.
  // crit: needle-hits added from behind (Rogue 2-piece; GDD 6: the Rogue backstabs the filter).
  // kind: HitKind (batch 117c: a Lens bolt or a Focus beam heats Mu its own way).
  hitBox(b: Float32Array, id: number, n: number, floorY: number, crit = 0, fromX = 0, kind: number = HitKind.Strike): boolean {
    if (!this.on || this.state === MuMove.Overheat || this.state === MuMove.Intro) return false;
    if (id === this.hitBy) return false;
    const top = floorY - C.muH;
    const tx = this.x + this.dir * C.turretOffPx - C.turretHalfW;
    const ty = top - C.turretH;
    const onTurret = b[0]! < tx + C.turretHalfW * 2 && b[0]! + b[2]! > tx && b[1]! < ty + C.turretH && b[1]! + b[3]! > ty;
    const onBody = b[0]! < this.x + C.muW / 2 && b[0]! + b[2]! > this.x - C.muW / 2 && b[1]! < floorY && b[1]! + b[3]! > top;
    if (!onTurret && !onBody) return false;
    this.hitBy = id;
    if (onTurret) this.turretHits++;
    else this.bodyHits++;
    let back = crit > 0 && (this.x - fromX) * this.dir > 0;
    // Batch 117b (the Rogue's Way): with the grille on, only a hit on the rear grille is a back
    // hit; it chokes the vent.
    const R = CONFIG.rogue;
    if (back && R.muGrilleOn) {
      const gx = this.x - this.dir * (C.muW / 2 - R.muGrillePx / 2);
      back = !onTurret && b[0]! < gx + R.muGrillePx / 2 && b[0]! + b[2]! > gx - R.muGrillePx / 2;
      if (back) {
        this.grilleHits++;
        this.ventStopT = Math.round(R.muVentStopS * HZ);
      }
    }
    if (back) this.crits++;
    let extra = back && R.muGrilleOn ? R.muGrilleHits : 0;
    // Batch 117c (the Archer's Way): a bolt adds a little; a beam across the turret cooks it.
    const AR = CONFIG.archer;
    if (AR.muOn && kind === HitKind.Bolt) extra += AR.muBoltHits;
    if (AR.muOn && kind === HitKind.Beam && onTurret) {
      this.cooks++;
      this.cookT = Math.round(AR.muCookS * HZ);
    }
    if (kind === HitKind.Arc) this.shortCircuit();
    // Batch 124: with turretDockOnly the turret counts turretK only during the dock pause.
    const crown = onTurret && (!U.turretDockOnly || this.atDock);
    if (onTurret && this.atDock) this.dockTurretHits++;
    this.addHeat(((back ? n + crit : n) + extra) * U.heatPerHit * (crown ? U.turretK : 1));
    return true;
  }

  // Batch 116: the world reports that the current dash, edge brush or grit touched him.
  noteHit(): void {
    this.moveHit = true;
  }

  // Batch 116 (outlast): Heat from the motor's own strain (a missed move).
  private strain(h: number): void {
    this.strainHeat += h;
    this.addHeat(h);
  }

  // Dev and tests: Heat to just past the start of phase n (a running fight only).
  toPhase(n: number): void {
    if (!this.on || n < 1 || n > this.phases) return;
    this.heat = Math.max(this.heat, (n - 1) * this.heatPer + 1);
    this.addHeat(0);
  }

  // Dev and tests (batch 93): full Heat now, a running fight only.
  overheatNow(): void {
    if (this.on && !this.overheated) this.addHeat(this.heatMax());
  }

  private addHeat(h: number): void {
    this.heat += h;
    while (this.phase < this.phases && this.heat >= this.phase * this.heatPer) {
      this.phase++;
      this.line = this.phase === this.spotPhase ? 'mu.spot' : this.phase === this.suckPhase ? 'mu.maxSuction' : 'mu.edge';
    }
    if (this.heat >= this.heatMax()) {
      this.heat = this.heatMax();
      this.overheated = true;
      this.line = 'mu.overheat';
      this.grit.releaseAll();
      this.ringX.fill(NaN);
      this.go(MuMove.Overheat);
    }
  }

  // Contact with the dustball's core: wisps to take (0 none). Only moves with a tell hurt:
  // the Sweep dash (ahead of its centre, CONFIG.mu.dashFrontOnly) and the edge brush are
  // standard hits; otherwise Mu's body only shoves (the world pushes him out); standing on
  // its top is safe.
  contact(p: Player, floorY: number): number {
    if (!this.on || this.state === MuMove.Overheat || this.state === MuMove.Intro) return 0;
    const cy = p.coreY();
    if (this.state === MuMove.Edge) {
      const wallX = this.edgeSide > 0 ? this.x + C.muW / 2 : this.x - C.muW / 2;
      const inX = this.edgeSide > 0 ? p.x > wallX - U.edgeReachPx : p.x < wallX + U.edgeReachPx;
      if (inX && p.y > this.edgeY - U.edgeBandUp && p.y < this.edgeY + U.edgeBandDown && p.y < floorY - C.muH) return this.dashW;
    }
    const top = floorY - C.muH;
    // Spot Clean: the spinning top throws him (only after its tell) when his feet touch it, not
    // when he jumps over or beside it (batch 46: any height above it counted).
    if (this.state === MuMove.Spot && p.y <= top + 1 && p.y >= top - U.spotTopPx && Math.abs(p.x - this.x) < C.muW / 2 + P.bodyHalfW) return U.spotWisps;
    // Batch 132: a buck's Spot Clean also sweeps the bumper lips with its spinning side
    // brushes (a lip camper was never hit in the safe-spot sweep); other Spot Cleans leave
    // the lips alone, so a short ride or climb on a lip is unchanged.
    if (this.state === MuMove.Spot && this.spotBuck && this.onLip(p, floorY)) return U.spotWisps;
    if (p.y <= top + 1) return 0;
    if (this.state === MuMove.Suck && !p.compressed && !this.onLip(p, floorY)) {
      const d = (p.x - (this.x + this.dir * (C.muW / 2))) * this.dir;
      if (d < U.intakePx && d > -C.muW / 2) {
        this.gulp = true;
        return U.suckWisps;
      }
    }
    // Batch 116 (no permanent safe spot): a dash also sweeps the floor under its front lip (the
    // pocket at a lane end, where the body's end stops 36 px short of the wall).
    const under = this.state === MuMove.Dash && (p.x - this.x) * this.dir > 0 && p.y > floorY - C.lipH;
    if (Math.abs(p.x - this.x) > C.muW / 2 + (under ? C.lipW : 0) + P.coreR) return 0;
    if (cy + P.coreR < top) return 0;
    if (this.state !== MuMove.Dash) return 0;
    if (this.carrying(p, floorY)) return 0;
    // Batch 116: standing on a bumper lip is riding it, as on the deck (no hit).
    if (this.onLip(p, floorY)) return 0;
    if (U.dashFrontOnly && (p.x - this.x) * this.dir < 0) return 0;
    return this.dashW;
  }

  // Batch 115 (CONFIG.mu.rideOn): in the air in front of a dashing Mu, feet at or above its
  // bumper lip: carried on the air it pushes (the world holds him over the lip), not hit.
  carrying(p: Player, floorY: number): boolean {
    if (!U.rideOn || this.state !== MuMove.Dash || p.onGround || p.y > floorY - C.lipH + 2) return false;
    const d = (p.x - (this.x + this.dir * (C.muW / 2))) * this.dir;
    return d > -P.coreR - 2 && d < C.lipW + P.bodyHalfW + U.dashSpeed * this.pace && p.y > floorY - C.muH;
  }
  // Batch 115: standing on a bumper lip: above the intake's mouth (no Max Suction pull there).
  onLip(p: Player, floorY: number): boolean {
    const a = Math.abs(p.x - this.x);
    return p.onGround && Math.abs(p.y - (floorY - C.lipH)) < 1 && a > C.muW / 2 - P.bodyHalfW && a < C.muW / 2 + C.lipW + P.bodyHalfW;
  }
  // The x over the front lip's middle (where a carried dustball is held).
  lipX(): number {
    return this.x + this.dir * (C.muW / 2 + C.lipW / 2);
  }

  // Playtest fix (floor): x held between the shut gate and the table leg, his body clear of both.
  inLane(x: number, room: RoomDef): number {
    const min = room.muGateX + CONFIG.eliteArena.gateW + P.bodyHalfW;
    const max = room.w - U.legPx - P.bodyHalfW;
    return x < min ? min : x > max ? max : x;
  }

  // Overlapping the body from the side (not on top): the x to push him out to, or NaN.
  shoveX(p: Player, floorY: number): number {
    if (!this.on && this.state !== MuMove.Off) return NaN;
    const top = floorY - C.muH;
    if (p.y <= top + 1) return NaN;
    const half = C.muW / 2 + P.bodyHalfW;
    if (Math.abs(p.x - this.x) >= half) return NaN;
    return p.x < this.x ? this.x - half : this.x + half;
  }

  // A ring of grit leaves both of Mu's sides.
  private throwRing(): void {
    const i = this.ringsThrown++;
    if (i > 0 && this.spotFlareSteps < this.minTellSeen) this.minTellSeen = this.spotFlareSteps;
    // Batch 115: from the bumper lips' outer edges (under the lip, beside its body, is behind
    // the ring: no trap between a docked Mu and the table leg).
    this.ringX[i * 2] = this.x - C.muW / 2 - C.lipW;
    this.ringX[i * 2 + 1] = this.x + C.muW / 2 + C.lipW;
    this.rings++;
    cue(S.muBrush);
  }

  // Rings run outward until they reach the arena's gate or the far wall.
  private stepRings(room: RoomDef): void {
    const r = this.ringX;
    for (let i = 0; i < r.length; i++) {
      const x = r[i]!;
      if (x !== x) continue;
      const nx = x + (i % 2 === 0 ? -U.spotSpeed : U.spotSpeed);
      r[i] = nx < laneMin(room) - C.muW / 2 - C.lipW || nx > laneMax(room) + C.muW / 2 + C.lipW ? NaN : nx;
    }
  }

  // A ring through his body: wisps to take (0 none). The world hurts (a projectile hit).
  ringAt(p: Player, floorY: number): number {
    // His feet above the ring's top: clear (a high cling, Mu's top is its own rule).
    if (p.y <= floorY - U.spotH) return 0;
    const r = this.ringX;
    for (let i = 0; i < r.length; i++) {
      const x = r[i]!;
      if (x !== x) continue;
      const lo = i % 2 === 0 ? x - U.spotThick : x;
      if (p.x + P.bodyHalfW < lo || p.x - P.bodyHalfW > lo + U.spotThick) continue;
      return U.spotWisps;
    }
    return 0;
  }

  // Grit that reaches the core (returns the index of one, or -1); the world hurts or blocks.
  gritAt(p: Player): number {
    const cy = p.coreY();
    const r = P.coreR + U.gritR;
    const a = this.grit.active;
    for (let i = 0; i < this.grit.count; i++) {
      const dx = a[i]!.x - p.x;
      const dy = a[i]!.y - cy;
      if (dx * dx + dy * dy <= r * r) return i;
    }
    return -1;
  }

  // Suction (decision 130): a drifting dustball in front of a dashing Mu is pulled in.
  private suck(p: Player): void {
    if (!p.drifting) return;
    const front = this.x + this.dir * (C.muW / 2);
    const d = (p.x - front) * this.dir;
    if (d < 0 || d > U.suckRangePx) return;
    p.x -= this.dir * U.suckPx * p.knockK;
  }

  // Max Suction (batch 30): everything in front of the intake is pulled in, harder close
  // up; a pellet is too dense to move, and behind Mu or on its top there is no pull.
  private vortex(p: Player, floorY: number): void {
    if (p.y <= floorY - C.muH + 1 && Math.abs(p.x - this.x) < C.muW / 2 + P.bodyHalfW) return;
    if (this.onLip(p, floorY)) return;
    const d = (p.x - (this.x + this.dir * (C.muW / 2))) * this.dir;
    if (d < 0 || d > U.suckRangePx3) return;
    if (p.compressed) {
      this.pelletHeld++;
      return;
    }
    const pull = d <= U.suckNearPx ? U.suckNearPull : U.suckNearPull + ((U.suckFarPull - U.suckNearPull) * (d - U.suckNearPx)) / (U.suckRangePx3 - U.suckNearPx);
    p.x -= this.dir * pull * p.knockK;
  }

  // A Compress slam landing on its top during the suction's tell or pull: the intake clogs
  // (Heat, a stall). True if it clogged.
  clog(): boolean {
    if (!this.on || (this.state !== MuMove.SuckTell && this.state !== MuMove.Suck)) return false;
    this.clogs++;
    this.gulp = false;
    this.line = 'mu.clog';
    this.go(MuMove.Clog);
    this.addHeat(U.clogHeat);
    return true;
  }

  // Batch 117d (the Mage's Way, CONFIG.mage.muOn): a chain arc chokes the vent and, at most
  // once per muStallCoolS, stalls Mu: its move stops in a rest of muStallS (a punish window).
  private shortCircuit(): void {
    const MG = CONFIG.mage;
    if (!MG.muOn) return;
    const v = Math.round(MG.muVentStopS * HZ);
    if (this.ventStopT < v) this.ventStopT = v;
    const s = this.state;
    if (this.stallCoolT > 0 || s === MuMove.Dock || s === MuMove.Overheat || s === MuMove.Intro || s === MuMove.Off) return;
    this.stalls++;
    this.stallCoolT = Math.round(MG.muStallCoolS * HZ);
    this.gulp = false;
    this.recoil = false;
    this.backing = false;
    this.go(MuMove.Bump);
    // The rest lasts muStallS (Bump ends at bumpSteps).
    this.t = this.bumpSteps - Math.round(MG.muStallS * HZ);
    this.stalled = true;
  }

  // Batch 117a (the Knight's Way, CONFIG.knight.muBlockOn): a shield charge facing it met the
  // dash front (blocked) or the intake (braced). The motor takes a Heat burst and Mu recoils
  // away from him (a back-off dash: it hurts nothing behind it, then rests). True if it was a
  // dash or a suction.
  shieldBlock(room: RoomDef): boolean {
    const s = this.state;
    if (!this.on || (s !== MuMove.Dash && s !== MuMove.Suck)) return false;
    const KN = CONFIG.knight;
    this.shieldBlocks++;
    this.gulp = false;
    this.moveHit = true;
    const t = this.x - this.dir * KN.muRecoilPx;
    const min = laneMin(room);
    const max = laneMax(room);
    this.target = t < min ? min : t > max ? max : t;
    this.backing = true;
    this.recoil = true;
    this.go(MuMove.Dash);
    this.addHeat(s === MuMove.Dash ? KN.muBlockHeat : KN.muBraceHeat);
    return true;
  }

  // A dashing Mu swallows the mites it drives over; each vents Heat (floor holds).
  private swallow(mites: Mites): void {
    if (this.state !== MuMove.Dash) return;
    const a = mites.pool.active;
    for (let i = mites.pool.count - 1; i >= 0; i--) {
      const m: Mite = a[i]!;
      if (Math.abs(m.x - this.x) > C.muW / 2) continue;
      mites.pool.release(m);
      this.swallowed++;
      const f = this.floor();
      this.heat -= U.miteVent;
      if (this.heat < f) this.heat = f;
    }
  }

  private spawnMites(room: RoomDef, mites: Mites): void {
    this.miteT++;
    if (this.miteT < this.miteEvery || mites.pool.count >= U.mitesMax) return;
    this.miteT = 0;
    // Batch 115: on the side of the arena with more open floor (the giant fills its lane; the
    // pocket by the table leg is no place for a mite to drop in).
    const left = this.x > (laneMin(room) + laneMax(room)) / 2;
    mites.spawnAt(left ? laneMin(room) - C.muW / 2 - C.lipW + 40 : laneMax(room) + C.muW / 2 + C.lipW - 40, room.floorY, left ? 1 : -1);
  }

  // Moves Mu toward x; true once there.
  private drive(x: number, speed: number): boolean {
    const d = x - this.x;
    if (d === 0) return true;
    this.dir = d > 0 ? 1 : -1;
    if (Math.abs(d) <= speed) this.x = x;
    else this.x += this.dir * speed;
    return this.x === x;
  }

  private go(s: number): void {
    this.state = s;
    this.t = 0;
    this.atDock = false;
    if (s === MuMove.Spot) this.ringsThrown = 0;
    if (s === MuMove.DashTell || s === MuMove.FlickTell || s === MuMove.EdgeTell || s === MuMove.SpotTell) cue(S.muDashTell);
    else if (s === MuMove.Dash) cue(S.muDash);
    else if (s === MuMove.Edge) cue(S.muBrush);
    else if (s === MuMove.Bump) cue(S.muBump);
    else if (s === MuMove.Overheat) cue(S.bossDown);
    else if (s === MuMove.SuckTell) cue(S.muDashTell);
    else if (s === MuMove.Suck) cue(S.muSuck);
    else if (s === MuMove.Clog) cue(S.muClog);
  }

  // Mu's top deck and (batch 115) its two bumper lips are thin platforms that move with it:
  // the dustball can stand on them (the deck reaches the turret).
  private placeTop(room: RoomDef): void {
    if (room.muTopSolid < 0) return;
    const i = room.muTopSolid * 4;
    const here = this.on || this.state === MuMove.Off;
    room.solids[i] = here ? this.x - MU_DECK_W / 2 : GATE_OPEN_X;
    room.solids[i + 1] = room.floorY - C.muH;
    room.solids[i + 4] = here ? this.x - C.muW / 2 - C.lipW : GATE_OPEN_X;
    room.solids[i + 5] = room.floorY - C.lipH;
    room.solids[i + 8] = here ? this.x + C.muW / 2 : GATE_OPEN_X;
    room.solids[i + 9] = room.floorY - C.lipH;
  }

  // World space: Mu, its grit. The tell pose and the raised brush are on its body only.
  draw(ctx: CanvasRenderingContext2D, room: RoomDef, alpha: number, art: FeltArt | null = null, calm = false, freed = false): number {
    if (room.muGateX < 0) return 0;
    let calls = 0;
    if (this.on && this.state !== MuMove.Overheat && (art === null || !art.feltGate(room))) {
      ctx.fillStyle = CONFIG.den.colGate;
      ctx.fillRect(room.muGateX, 0, CONFIG.eliteArena.gateW, room.floorY);
      calls++;
    }
    const k = this.look;
    const p = this.pose;
    const s = this.state;
    const tellS = s === MuMove.DashTell ? this.dashTellSteps() : s === MuMove.FlickTell ? this.flickSteps : s === MuMove.EdgeTell ? this.edgeTellSteps : s === MuMove.SuckTell ? this.suckTellSteps : 0;
    // Spot Clean's tell is its own pose: brushes up and the turret slit spinning (no rock back).
    const spot = s === MuMove.SpotTell || s === MuMove.Spot;
    if (tellS > 0) tellPose(TellKind.MuDash, this.t / HZ, tellS / HZ, s === MuMove.EdgeTell ? this.edgeSide : this.dir, p);
    else restPose(p);
    k.face = s === MuMove.EdgeTell || s === MuMove.Edge ? this.edgeSide : this.dir;
    k.dx = p[P_DX]!;
    k.lift = s === MuMove.DashTell ? p[P_LIFT]! : 0;
    k.wheelA = this.wheelA;
    // Batch 117d: short-circuited, its scan slit goes dark.
    k.slit = this.on && s !== MuMove.Overheat && !this.stalled;
    const reach = C.turretHalfW - CONFIG.tells.muSlitW / 2;
    const scanHz = spot ? CONFIG.tells.muScanHz * U.spotSpinK : CONFIG.tells.muScanHz;
    k.slitOff = tellS > 0 ? k.face * reach : Math.sin((this.t / HZ) * Math.PI * 2 * scanHz) * reach;
    k.lensRed = tellS > 0 || spot || s === MuMove.Dash || s === MuMove.Edge || s === MuMove.Suck;
    k.intake = s === MuMove.SuckTell ? Math.min(1, this.t / (this.suckTellSteps * 0.6)) : s === MuMove.Suck || s === MuMove.Clog ? 1 : 0;
    k.intakeGlow = s === MuMove.Suck;
    k.plug = s === MuMove.Clog;
    k.glint = tellS > 0 && p[P_FLASH]! > 0;
    k.brush = s === MuMove.FlickTell || s === MuMove.EdgeTell ? Math.min(1, this.t / (tellS * 0.5)) : s === MuMove.Edge ? 1 : 0;
    if (s === MuMove.SpotTell) k.brush = Math.min(1, this.t / (this.spotTellSteps * 0.5));
    else if (s === MuMove.Spot) k.brush = this.spotFlare() ? 1 : 0.3;
    k.hot = s === MuMove.Overheat ? 1 : 0;
    k.choked = this.ventStopT > 0;
    k.cooking = this.cookT > 0;
    // Calm: the sparks stand still in one frame (the heavy dash still wears them).
    k.surge = calm ? Math.min(1, this.surgeFrame()) : this.surgeFrame();
    k.freed = freed;
    const x = this.px + (this.x - this.px) * alpha;
    calls += drawMuBody(ctx, x, room.floorY, k);
    // Batch 110: felt grit, bristle and air in the same places when the kit is baked.
    const fx = art !== null && art.kit !== null && CONFIG.felt.kit.fxOn ? art : null;
    if (s === MuMove.Edge) calls += this.drawEdgeBrush(ctx, x, room, fx);
    if (s === MuMove.Suck) calls += this.drawAir(ctx, x, room.floorY, fx);
    calls += this.drawRings(ctx, room.floorY, alpha, fx);
    if (this.grit.count > 0 && fx !== null) {
      const a = this.grit.active;
      for (let i = 0; i < this.grit.count; i++) {
        const gx = a[i]!.px + (a[i]!.x - a[i]!.px) * alpha;
        const gy = a[i]!.py + (a[i]!.y - a[i]!.py) * alpha;
        calls += fx.drawKitBox(ctx, Kit.Crumb, gx - U.gritR, gy - U.gritR, U.gritR * 2, U.gritR * 2);
      }
    } else if (this.grit.count > 0) {
      ctx.fillStyle = U.colGrit;
      ctx.beginPath();
      const a = this.grit.active;
      for (let i = 0; i < this.grit.count; i++) {
        const gx = a[i]!.px + (a[i]!.x - a[i]!.px) * alpha;
        const gy = a[i]!.py + (a[i]!.y - a[i]!.py) * alpha;
        ctx.moveTo(gx + U.gritR, gy);
        ctx.arc(gx, gy, U.gritR, 0, Math.PI * 2);
      }
      ctx.fill();
      calls++;
    }
    return calls;
  }

  // The side brush running up the wall at the learned height: the attack itself (drawn
  // only while it hits, after the tell), not a marker.
  private drawEdgeBrush(ctx: CanvasRenderingContext2D, x: number, room: RoomDef, fx: FeltArt | null = null): number {
    const wallX = this.edgeSide > 0 ? x + C.muW / 2 : x - C.muW / 2;
    const k = Math.min(1, this.t / (this.edgeSteps * 0.4));
    const yTop = room.floorY - (room.floorY - (this.edgeY - U.edgeBandUp)) * k;
    const bx = this.edgeSide > 0 ? wallX - 10 : wallX + 4;
    if (fx !== null) {
      return fx.drawKitBox(ctx, Kit.BrushArm, bx, yTop, 6, room.floorY - C.muH - yTop) + fx.drawKitBox(ctx, Kit.BrushHead, this.edgeSide > 0 ? wallX - U.edgeReachPx : wallX, yTop - 1, U.edgeReachPx, 10);
    }
    ctx.fillStyle = C.colWheel;
    ctx.fillRect(bx, yTop, 6, room.floorY - C.muH - yTop);
    ctx.fillRect(this.edgeSide > 0 ? wallX - U.edgeReachPx : wallX, yTop, U.edgeReachPx, 8);
    return 2;
  }

  // The rings themselves (the attack, not a marker): a wall of grit along the floor.
  private drawRings(ctx: CanvasRenderingContext2D, floorY: number, alpha: number, fx: FeltArt | null = null): number {
    const r = this.ringX;
    let any = false;
    for (let i = 0; i < r.length; i++) {
      const x = r[i]!;
      if (x !== x) continue;
      if (fx !== null) {
        const v = i % 2 === 0 ? -U.spotSpeed : U.spotSpeed;
        const dx = x - v * (1 - alpha);
        fx.drawKitBox(ctx, Kit.GritWall, i % 2 === 0 ? dx - U.spotThick : dx, floorY - U.spotH, U.spotThick, U.spotH);
        any = true;
        continue;
      }
      if (!any) {
        ctx.fillStyle = U.colSpot;
        any = true;
      }
      const v = i % 2 === 0 ? -U.spotSpeed : U.spotSpeed;
      const dx = x - v * (1 - alpha);
      ctx.fillRect(i % 2 === 0 ? dx - U.spotThick : dx, floorY - U.spotH, U.spotThick, U.spotH);
    }
    return any ? 1 : 0;
  }

  // The pull itself while it runs: streaks of air sliding into the intake (not a marker).
  private drawAir(ctx: CanvasRenderingContext2D, x: number, floorY: number, art: FeltArt | null = null): number {
    const fx = x + this.dir * (C.muW / 2);
    const y0 = floorY - CONFIG.tells.muWheelR * 2 - U.intakeH / 2;
    const span = U.suckNearPx * 2;
    if (art !== null) {
      let n = 0;
      for (let i = 0; i < 4; i++) {
        const ph = 1 - (((this.t / HZ) * 1.6 + i * 0.25) % 1);
        const sx = fx + this.dir * span * ph;
        const sy = y0 - 30 + i * 18 - (i * 18 - 27) * (1 - ph);
        n += art.drawKitLine(ctx, Kit.Wisp, sx, sy, sx - this.dir * 24, sy + (y0 - sy) * 0.2, 5);
      }
      return n;
    }
    ctx.strokeStyle = U.colAir;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const ph = 1 - (((this.t / HZ) * 1.6 + i * 0.25) % 1);
      const sx = fx + this.dir * span * ph;
      const sy = y0 - 30 + i * 18 - (i * 18 - 27) * (1 - ph);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - this.dir * 24, sy + (y0 - sy) * 0.2);
    }
    ctx.stroke();
    return 1;
  }

  // Screen space: the Heat bar (only in this fight, GDD 4) with the phase floor marked.
  drawHud(ctx: CanvasRenderingContext2D, art: FeltArt | null = null): number {
    if (!this.on && !this.overheated) return 0;
    const w = U.barW;
    const x = (VS.w - w) / 2;
    // Batch 108: the felt Heat bar (strip, fill cropped to the heat, stitched phase floors).
    if (CONFIG.felt.kit.hudOn && art !== null && art.kit !== null) {
      const fw = (w * this.heat) / this.heatMax();
      let calls = art.drawKitBox(ctx, Kit.HeatBack, x - 2, U.barY - 2, w + 4, U.barH + 4);
      calls += art.drawKitPart(ctx, Kit.HeatFill, 0, 0, fw, U.barH, x, U.barY, fw, U.barH);
      for (let i = 1; i < this.phases; i++) calls += art.drawKitBox(ctx, Kit.HeatMark, x + (w * i) / this.phases - 2, U.barY - 3, 4, U.barH + 6);
      return calls;
    }
    ctx.fillStyle = U.colHeatBack;
    ctx.fillRect(x, U.barY, w, U.barH);
    ctx.fillStyle = U.colHeat;
    ctx.fillRect(x, U.barY, (w * this.heat) / this.heatMax(), U.barH);
    ctx.fillStyle = U.colHeatFloor;
    for (let i = 1; i < this.phases; i++) ctx.fillRect(x + (w * i) / this.phases - 1, U.barY - 3, 2, U.barH + 6);
    return 3;
  }
  // @hot-end
}
