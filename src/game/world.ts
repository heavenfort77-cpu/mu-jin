// The world after the cold open (batch 6, box prototype): the hub and an R1 stand-in, the
// dustball's kit, Dust Mites, motes, toy-brick beds, the nest and death. It proves the
// core loop: slash for Dust, heal with it, drift over the bricks, die and come back.

import { CONFIG, str, STRINGS, type StringKey } from '../config';
import { VS } from '../core/viewSize';
import { drawPlate, HINT_FONT } from './hints';
import { Camera } from '../core/camera';
import { A, type Input } from '../core/input';
import { Pool, type Pooled } from '../core/pool';
import { cueSfx, S, setListener, type SfxSink } from '../core/sfx';
import { drawHubBack, drawHubLive, drawNest } from './hubArt';
import { drawMuBody, MuLook } from './muArt';
import { Arena } from './arena';
import { BState, Hairballs, type Hairball, Kind, KINDS, type Strand } from './hairballs';
import { Mites, MState, type Mite } from './mites';
import { FState, Silverfish } from './silverfish';
import { Fleas, LState } from './flea';
import { Roaches, RState } from './roach';
import { Cause, Player, PState, SlashDir, Weapon } from './player';
import { Den } from './den';
import { Warden, WState } from './warden';
import { PMove, Prism } from './prism';
import { Narration } from './narration';
import { bakesSolids, Bit as BitCell, Crit, deskArt, FeltArt, Kit, liveSolid, slabFor, solidTones } from './felt';
import { Doc, Species } from './doc';
import { Gain, GAIN_KEYS } from './gains';
import { Gear, ITEM_BALLOON, ITEM_BATTERY, ITEM_CARDS, ITEM_CLOAK, ITEM_DRYER, ITEM_FOIL, ITEM_GLOWSTAR, ITEM_GOGGLES, ITEM_ROBE, ITEM_RUBBER, ITEM_SHAVING, ITEM_SPOON, ITEM_WATCH, itemOfGain, Way } from './gear';
import { EndState, Ending } from './ending';
import { HitKind, MuFight, MuMove } from './muFight';
import { Traps } from './traps';
import { doorAt, doorOpen, drawFeatures, hitCableA, hitCord, hitPlug } from './roomFeatures';
import { DOOR_CABLES, DOOR_CRACK_CABLES, GATE_OPEN_X, HUB, isCrack, R7, RoomId, ROOMS, type RoomDef } from './rooms';
import { newPose, P_DX, P_DY, P_FLASH, P_SX, P_SY, restPose, TellKind, tellPose } from './tells';

const W = CONFIG.world;
// Batch 149: the pause menu's rows for Mu's six power lines, in goalRows' bit order.
const GOAL_KEYS: readonly StringKey[] = ['goal.den', 'goal.thicket', 'goal.canopy', 'goal.desk', 'goal.nest', 'goal.waste'];
// A broken cobweb's solid is moved this far down (restored on the next room entry).
const WEB_GONE = 100000;
// Where creatures look for him during the arrival grace: outside every notice distance.
const UNSEEN_X = -100000;

function restoreWebs(room: RoomDef): void {
  const s = room.solids;
  const wb = room.webs;
  for (let i = 0; i < wb.length; i++) if (s[wb[i]! * 4 + 1]! >= WEB_GONE / 2) s[wb[i]! * 4 + 1]! -= WEB_GONE;
}
const P = CONFIG.player;
const M = CONFIG.mite;
const SF = CONFIG.silverfish;
const FL = CONFIG.flea;
const RO = CONFIG.roach;
const U_MU = CONFIG.mu;
const RM = CONFIG.remnant;
const B = CONFIG.hairball;
const E = CONFIG.elite;
const MA = CONFIG.matriarch;
const L = CONFIG.lens;
const J = CONFIG.juice;
const CALM = CONFIG.calm;
const HZ = CONFIG.loop.stepHz;
// Weapons in the swap cycle (Needle, Lens, Thimble Shield, Safety Pin).
const WEAPONS = 5;

class Bit implements Pooled {
  alive = false;
  activeIndex = -1;
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  vx = 0;
  vy = 0;
  life = 0;
  // Bolts only: 1 for the backflip shot's big bolt; 1 once it has bounced (Chrome Spoon).
  big = 0;
  bounced = 0;
}

function resetBit(b: Bit): void {
  b.big = 0;
  b.bounced = 0;
  b.x = 0;
  b.y = 0;
  b.px = 0;
  b.py = 0;
  b.vx = 0;
  b.vy = 0;
  b.life = 0;
}

export class World {
  readonly player: Player;
  readonly mites = new Mites();
  // Batch 39: Silverfish (T2).
  readonly fish = new Silverfish();
  // Batch 47: Static Fleas and their spark orbs (T3).
  readonly fleas = new Fleas();
  // Batch 48: Roach Sentinels (T3).
  readonly roaches = new Roaches();
  readonly hairballs = new Hairballs();
  readonly arena = new Arena();
  readonly den = new Den();
  readonly warden = new Warden();
  // Batch 41: the Sunbeam Prism (R6).
  readonly prism = new Prism();
  // Batch 42: where the Copper Wire lies (-1 none); the spark's life, steps.
  wireX = -1;
  private readonly sparkLife = Math.round(CONFIG.mage.sparkLifeS * CONFIG.loop.stepHz);
  private readonly arcBox = new Float32Array(4);
  // Hit ids for Chain arcs (high, never a slash id).
  private arcIds = 1 << 24;
  // The narrator through play (batch 21); main sets narrateOk from the speech queue each step.
  readonly narration = new Narration();
  // Batch 133: rides on boss air, by source (1 Warden, 2 Prism, 3 Roach; 0 unused), for the
  // narrator's ride hints. airSrc is the source inBossAir found this step.
  readonly bossRides = new Uint16Array(4);
  private airSrc = 0;
  narrateOk = false;
  // Main sets this while an attack tell is on screen: no fill or sequence build-up then
  // (decision 146, quiet at the peak).
  narrateQuiet = false;
  // Macro Felt art (batch 22): set by main in the browser; null draws the box prototype.
  art: FeltArt | null = null;
  readonly doc = new Doc();
  private readonly shape = new Float32Array(3);
  wardenWins = 0;
  readonly gear = new Gear();
  readonly traps = new Traps();
  readonly mu = new MuFight(R7.w, R7.h);
  readonly ending = new Ending();
  // A narrator line to speak (the ending's), handed to main.
  // Batch 151: a boss-fight shout, to be spoken at once.
  onShout: ((key: StringKey) => void) | null = null;
  onNarrate: ((key: StringKey) => void) | null = null;
  // Run stats for the ending screen (saved by main): steps played, deaths, any weapon but
  // the Needle used.
  // Batch 57 (measurement): ms spent per part of step(), added up by the caller's frame and
  // zeroed by it: 0 before play, 1 player, 2 enemies, 3 room fights, 4 Mu, 5 hits, 6 room
  // things and pickups, 7 narration, 8 effects and camera. Read only by the long-frame log.
  readonly secMs = new Float64Array(9);
  // Batch 58a (measurement): ms per part of draw(): 0 the room and everything in it, 1 the
  // finish layer, 2 the documentary layer (stamp, cards), 3 HUD, gear, Mu's bar, chapter card.
  readonly drawMs = new Float64Array(4);
  playSteps = 0;
  deathsTotal = 0;
  usedOther = false;
  private endingBegun = false;
  // The run's stats at the moment Mu overheated (-1: not known), for the ending screen; saved
  // by main, so play between the win and the ending does not change them.
  winSteps = -1;
  winDeaths = 0;
  winOther = false;
  // Steps since the last gain (stuck hints) and the glimpse's steps left (-1 none).
  stuckT = 0;
  hints = 0;
  glimpseT = -1;
  cachesTaken = 0;
  private readonly stuckSteps = Math.round(CONFIG.progress.stuckS * HZ);
  private readonly glimpseSteps = Math.round(CONFIG.progress.glimpseS * HZ);
  // A Mu line to speak (main hands it to the speech queue).
  onMuLine: ((key: StringKey) => void) | null = null;
  // Called when the weapon or the worn gear changes, so main can save them.
  onLoadout: (() => void) | null = null;
  itemsTaken = 0;
  blocks = 0;
  // Attack feel (batch 11): hit-stop steps left, shake size and age, its offset this step,
  // impact bursts (life = steps left), and the reduce-flash setting (no shake).
  hitStop = 0;
  hitStops = 0;
  shakeAmp = 0;
  shakeX = 0;
  shakeY = 0;
  reduceMotion = false;
  readonly bursts = new Pool<Bit>(J.burstPool, () => new Bit(), resetBit);
  private shakeT = 0;
  private seenHurts = 0;
  private readonly shakeSteps = Math.round(J.shakeS * HZ);
  private readonly burstSteps = Math.round(J.burstS * HZ);
  private readonly smearHold = Math.round(J.smearHoldS * HZ);
  private readonly fx = new Float32Array(2);
  // Tell pose, reused every draw (decision 137).
  private readonly pose = newPose();
  // Lens bolts in flight (batch 9b): life is steps left; vx, vy speed; big = backflip shot.
  readonly bolts = new Pool<Bit>(L.boltPool, () => new Bit(), resetBit);
  boltHits = 0;
  // Called when the weapon changes (pick-up or nest swap), so main can save it.
  onWeapon: ((weapon: number) => void) | null = null;
  private lensKnown = false;
  // Hit id per bolt step (mites and hairballs keep the last id that hit them).
  private boltId = 1 << 20;
  private sunSteps = 0;
  private drainSteps = 0;
  private readonly pipSteps = Math.round(L.pipChargeS * HZ);
  private readonly glowEvery = Math.round(CONFIG.archer.glowS * HZ);
  private glowSteps = 0;
  // Batch 44: the Focus beam's box and how long it still shows, steps.
  private readonly beamBox = new Float32Array(4);
  beamShowT = 0;
  private beamX = 0;
  private beamY = 0;
  private readonly drainEvery = Math.round(HZ / L.sunDrainPerS);
  private readonly boltLife = Math.round(L.boltLifeS * HZ);
  // The room of the last nest rested at: respawn and Continue go there (GDD 4).
  nestRoom: RoomDef = HUB;
  readonly motes = new Pool<Bit>(W.motePool, () => new Bit(), resetBit);
  readonly flecks = new Pool<Bit>(W.fleckPool, () => new Bit(), resetBit);
  readonly cam = new Camera(CONFIG.view.width, CONFIG.view.height, CONFIG.camera);
  room: RoomDef = HUB;
  kills = 0;
  // Cobwebs broken by a Compress slam (batch 24), all visits.
  webBreaks = 0;
  motesTaken = 0;
  rests = 0;
  roomChanges = 0;
  // Batch 141 (read by tests): the nest plate drawn last frame: 0 none, 1 its name, 2 "Rest and save".
  nestPlate = 0;
  // Room change fade: steps into the current fade, or -1 when none.
  fadeT = -1;
  // Batch 111: Mu's look in the hub glimpse (made once).
  private readonly glimpseLook = new MuLook();
  // Steps the fade held at black for a felt room to finish baking (batch 111).
  fadeHolds = 0;
  onRest: ((roomId: number) => void) | null = null;
  // The Remnant (GDD 4): room id (-1 none), where it waits (ground x, y) and its Dust.
  remnantRoom = -1;
  remnantX = 0;
  remnantY = 0;
  remnantDust = 0;
  remnantBreaks = 0;
  remnantSweeps = 0;
  // Unbroken Remnants lost to a second death (the narrator notices).
  remnantLost = 0;
  // Called when the Remnant appears, breaks or is swept, so main can save it (decision 75).
  onRemnant: (() => void) | null = null;
  // Called when Mu sweeps the Remnant on a nest rest, so main can voice it (decision 111).
  onSweep: (() => void) | null = null;
  hairballKills = 0;
  // Batch 95: kills per T2/T3 kind (the narrator's sequences pay off on these).
  fishKills = 0;
  fleaKills = 0;
  roachKills = 0;
  strandsCut = 0;
  // Permanent gains beyond the Elite's (gains.ts); main saves each through onGain.
  readonly gains = new Uint8Array(GAIN_KEYS.length);
  onGain: ((key: string) => void) | null = null;
  // Batch 131: new gains this session (the narrator counts deaths between them).
  gainsGot = 0;
  // The door the dustball stands in (index into room.doors, or -1) and doors used.
  nearDoor = -1;
  // Batch 149: the door he stands at for its name plate (cracks too, compressed or not), -1 none.
  labelDoor = -1;
  // Batch 149: each door's plate text for the room they were built for (built on first need).
  private readonly doorNames: string[] = [];
  private doorNamesRoom = -1;
  // Batch 149: Mu's door plate, rebuilt only when the count of cut lines changes.
  private muDoorText = '';
  private muDoorCut = -1;
  doorsUsed = 0;
  // Batch 55: times he went through the duct grille (the skip to Mu).
  ventsUsed = 0;
  // Cracks squeezed through (batch 28, tests); a shut crack beeped this visit.
  cracksUsed = 0;
  private crackBeeped = false;
  // The Safety Pin on the arena floor after the Warden crumbles (batch 27), or -1.
  pinX = -1;
  // Melee hits that landed on a back with the Rogue 2-piece on (tests).
  crits = 0;
  private readonly snareSteps = Math.round(B.snareS * HZ);
  private seenDeaths = 0;
  private bobT = 0;
  private pendingRoom: RoomDef = HUB;
  private pendingX = 0;
  private pendingY = 0;
  private pendingRespawn = false;
  private readonly fadeSteps = Math.round(W.roomFadeS * HZ);
  // Arrival grace (CONFIG.arrive): steps since he came in, or -1 once it is over; whether he
  // has acted since; and whether it began with a rest.
  arriveT = -1;
  private arriveActed = false;
  private arriveRest = false;
  private readonly arriveMin = Math.round(CONFIG.arrive.minS * HZ);
  private readonly arriveIdle = Math.round(CONFIG.arrive.idleS * HZ);
  private readonly moteLife = Math.round(W.moteLifeS * HZ);
  private readonly box = new Float32Array(4);
  private readonly sfx: SfxSink;
  private seed = 12345;

  constructor(sfx: SfxSink = cueSfx) {
    this.sfx = sfx;
    this.player = new Player(sfx);
  }

  // Enter a room at x on its floor (no fade): boot, Continue, tests.
  enter(room: RoomDef, x: number, y: number = room.floorY): void {
    this.room = room;
    // Batch 44: the Goggles' ward comes back up in each room.
    this.player.wardUp = this.player.ward;
    restoreWebs(room);
    this.cam.setRoom(room.w, room.h);
    this.mites.spawnRoom(room);
    this.fish.spawnRoom(room);
    this.fleas.spawnRoom(room);
    this.roaches.spawnRoom(room);
    this.hairballs.spawnRoom(room);
    this.arena.spawn(room, this.hairballs);
    this.den.spawn(room, this.hairballs);
    this.warden.spawn(room);
    this.prism.spawn(room);
    // A Prism shattered with the Wire not yet taken: it still lies where it fell (batch 42).
    this.wireX = room.prismX !== undefined && this.gains[Gain.PrismDone] === 1 && this.gains[Gain.Wire] === 0 ? this.prism.x : -1;
    this.pinX = room.wardenX >= 0 && this.gains[Gain.WardenDone] === 1 && this.gains[Gain.Pin] === 0 ? room.wardenX + CONFIG.rogue.pinInPx : -1;
    this.mu.reset(room, this.muPhases(), this.muSuckPhase(), this.muSpotPhase(), this.cordsUncut());
    this.settleEnding();
    this.player.dustK = 1;
    this.traps.spawn(room);
    this.motes.releaseAll();
    this.flecks.releaseAll();
    this.bolts.releaseAll();
    this.lensKnown = this.arena.lensOwned;
    this.player.place(x, y);
    this.cam.snap(x, y - 40);
    if (this.art !== null) this.art.startRoom(room);
    this.doc.enter(room.id);
    this.fadeT = -1;
    this.arriveT = -1;
    this.nearDoor = -1;
    this.resetShout();
    // Batch 149: a door index from the room just left must not name a door of this one.
    this.labelDoor = -1;
    this.standY = room.floorY;
  }

  // Mu is beaten and the ending not yet seen.
  private endingWaits(): boolean {
    return this.gains[Gain.MuDone] === 1 && this.gains[Gain.EndingSeen] === 0;
  }

  // Playtest fix (window): the family is out of Mu's bin from the spill on, and for good.
  private familyFreed(): boolean {
    return this.gains[Gain.MuDone] === 1 && (this.endingBegun || this.gains[Gain.EndingSeen] === 1);
  }

  // On entering a room: in Mu's, a won but unseen ending waits in the light with Mu switched
  // off; in every other room, and in every other case, no ending runs.
  private settleEnding(): void {
    this.endingBegun = this.room.muGateX >= 0 && this.endingWaits();
    if (this.endingBegun) {
      this.mu.switchOff(this.room);
      this.ending.wait(this.room);
    } else this.ending.stop();
  }

  // Set a permanent gain once, apply it, and save it (decision 73).
  gain(id: number): void {
    if (this.gains[id] === 1) return;
    this.gains[id] = 1;
    this.gainsGot++;
    this.stuckT = 0;
    this.applyGains();
    if (this.onGain !== null) this.onGain(GAIN_KEYS[id]!);
  }

  // Apply the gains to the player and the rooms (also after Continue restores them).
  applyGains(): void {
    this.player.cling = this.gains[Gain.Cling] === 1;
    this.player.compress = this.gains[Gain.Compress] === 1;
    this.player.airDash = this.gains[Gain.Dash] === 1;
    this.warden.done = this.gains[Gain.WardenDone] === 1;
    this.prism.done = this.gains[Gain.PrismDone] === 1;
    // Pockets reach 6 in T1 (GDD 6), once the Warden crumbles (studio assumption).
    this.gear.pockets = this.gains[Gain.WardenDone] === 1 ? CONFIG.rogue.pocketsT1 : CONFIG.knight.pockets;
    this.den.setProgress(this.gains[Gain.MatriarchDone] === 1, this.gains[Gain.Shield] === 1);
    this.syncPlugs();
  }

  // The plugs live in the shared room data (ROOMS): set them from this world's gains.
  // Batch 69d: main calls this after the GPU rehearsal's own World has opened them.
  syncPlugs(): void {
    for (let r = 0; r < ROOMS.length; r++) {
      const room = ROOMS[r]!;
      if (room.plugSolid < 0) continue;
      room.solids[room.plugSolid * 4] = this.gains[room.plugGain] === 1 ? GATE_OPEN_X : room.plugX;
    }
  }

  // Continue: at the nest last rested at (room id from the save; the hub if unknown).
  enterAtNest(roomId: number = HUB.id): void {
    const r = ROOMS[roomId];
    this.nestRoom = r !== undefined && r.nestX >= 0 ? r : HUB;
    this.enter(this.nestRoom, this.nestRoom.nestX);
    this.startArrive();
  }

  // Hand-off from the cold open: same room, same spot, no fade.
  // The view starts where the cold open's camera was, then eases to the player: no jump.
  enterFromColdOpen(x: number, y: number, camX: number, camY: number): void {
    this.enter(HUB, x);
    // Out of any solid the cold open does not have (the radiator's body): back on the floor.
    this.player.y = this.inSolid(x, y - 1) ? HUB.floorY : y;
    this.player.py = this.player.y;
    this.cam.x = camX;
    this.cam.prevX = camX;
    this.cam.y = camY;
    this.cam.prevY = camY;
  }

  // @hot
  step(input: Input): void {
    const sec = this.secMs;
    let t = performance.now();
    let u = t;
    setListener(this.player.x);
    this.doc.cardWait = this.arena.cardT > 0;
    this.doc.step();
    // A room's felt backdrop bakes one screen per step: under the fade, or (dev jumps) at once.
    if (this.art !== null && !this.art.roomReady(this.room)) this.art.bakeStep(this.room);
    if (this.fadeT >= 0) {
      this.stepFade();
      return;
    }
    if (this.doc.blocking()) return;
    const p = this.player;
    u = performance.now();
    sec[0]! += u - t;
    t = u;
    this.playSteps++;
    this.arena.stepCard();
    this.stepShake();
    this.stepBursts();
    if (this.ending.active()) {
      this.stepEnding(input);
      if (this.ending.locksPlayer()) return;
    }
    // Hit stop: the world holds still for a few steps after a hit lands (batch 11).
    if (this.hitStop > 0) {
      this.hitStop--;
      this.hitStops++;
      return;
    }
    if (p.state === PState.Rest) this.restInput(input);
    this.airSrc = 0;
    p.bowLift = this.inBow() || this.inBossAir();
    if (p.onGround) this.standY = p.y;
    const rides = p.bowRides;
    p.step(input, this.room);
    if (this.airSrc > 0 && p.bowRides > rides) this.bossRides[this.airSrc]!++;
    if (W.shoutOn) this.stepShout();
    if (p.slamLanded && p.landSolid >= 0) this.slamWeb(p.landSolid);
    if (p.state === PState.Hazard && p.stateT >= p.hazardSteps) p.finishHazard();
    if (p.state === PState.Dead && p.stateT >= p.deathSteps) this.startFade(this.nestRoom, this.nestRoom.nestX, true);
    u = performance.now();
    sec[1]! += u - t;
    t = u;
    if (this.arriveT >= 0) this.stepArrive(input);
    // During the arrival grace the creatures look for him far outside the room.
    const seenX = this.arriveT >= 0 ? UNSEEN_X : p.x;
    this.mites.step(this.room, seenX, p.y);
    this.fish.step(this.room, seenX, p.y);
    this.fleas.step(this.room, seenX, p.y);
    this.roaches.step(this.room, seenX, p.y);
    this.stepGusts();
    this.hairballs.step(this.room, seenX, p.y);
    this.shakeMites();
    u = performance.now();
    sec[2]! += u - t;
    t = u;
    if (p.state === PState.Play) {
      this.arena.step(this.room, this.hairballs, p.x, p.y);
      if (this.arena.lensOwned && !this.lensKnown) this.pickLens();
      this.den.step(this.room, this.hairballs, p.x, p.y);
      this.warden.step(this.room, p);
      this.prism.step(this.room, p.x);
      u = performance.now();
      sec[3]! += u - t;
      t = u;
      this.stepMu();
      u = performance.now();
      sec[4]! += u - t;
      t = u;
      this.fireShot();
      this.stepSun();
      this.slashHits();
      if (this.arriveT < 0) this.contacts();
      this.strandHits();
      this.dartHits();
      this.wardenStrikes();
      this.prismLight();
      this.sightings();
      this.hazards();
      u = performance.now();
      sec[5]! += u - t;
      t = u;
      this.traps.step(this.room, p);
      this.nest(input);
      this.doors(input);
      this.items();
      this.caches();
      this.progress();
      this.exits();
      this.denGains();
      this.wardenGains();
      this.prismGains();
      this.pinPick();
      this.wirePick();
      this.chainArc();
      this.focusBeam();
      if (this.beamShowT > 0) this.beamShowT--;
      u = performance.now();
      sec[6]! += u - t;
      t = u;
    }
    if (p.hurts !== this.seenHurts) {
      this.seenHurts = p.hurts;
      this.impact(J.hitStopHurt, J.shakeHurtPx);
    }
    if (p.deaths !== this.seenDeaths) {
      this.seenDeaths = p.deaths;
      this.deathsTotal++;
      this.leaveRemnant();
    }
    this.narrate(input);
    u = performance.now();
    sec[7]! += u - t;
    t = u;
    this.bobT++;
    this.stepMotes();
    this.stepFlecks();
    this.stepBolts();
    this.cam.follow(p.x, p.y - 40, p.vx === 0 ? 0 : p.facing);
    sec[8]! += performance.now() - t;
  }

  // The player came in (a door, a room edge, a respawn or Continue) or rested: the arrival
  // grace starts.
  // A bare enter() only places him (dev jumps and tests), so it has none.
  private startArrive(): void {
    this.arriveT = CONFIG.arrive.on ? 0 : -1;
    this.arriveActed = false;
    this.arriveRest = false;
  }

  // Arrival grace: over at his first attack or a boss fight; over at his first other act once
  // the minimum has passed; over after the idle limit, unless he stands at a lint nest.
  private stepArrive(input: Input): void {
    const p = this.player;
    this.arriveT++;
    let attack = false;
    // Resting is not acting (the gear panel uses the same keys): the count starts when he stands.
    if (p.state === PState.Rest) this.arriveT = 0;
    if (p.state === PState.Play) {
      const h = input.held;
      const q = input.pressed;
      attack = h[A.Slash] !== 0 || q[A.Slash] !== 0 || h[A.Ability] !== 0 || q[A.Ability] !== 0;
      if (input.moveX !== 0 || h[A.Jump] !== 0 || q[A.Jump] !== 0 || h[A.Heal] !== 0 || q[A.Heal] !== 0) {
        // The tap that stands him up from a rest is not an act yet; still acting after the
        // minimum is.
        if (!this.arriveRest || this.arriveT > this.arriveMin) this.arriveActed = true;
      }
    }
    const nx = this.room.nestX;
    const atNest = nx >= 0 && Math.abs(p.x - nx) <= W.nestReachPx;
    const idleOver = !atNest && this.arriveT > this.arriveIdle;
    const fight = this.arena.fightOn || this.den.fightOn || this.warden.fightOn || this.prism.fightOn || this.mu.on;
    if (attack || fight || idleOver || (this.arriveActed && this.arriveT > this.arriveMin)) {
      this.arriveT = -1;
      return;
    }
    this.steerClear();
  }

  // Arrival grace: a creature walking toward him turns back CONFIG.arrive.keepPx away.
  private steerClear(): void {
    const x = this.player.x;
    const keep = CONFIG.arrive.keepPx;
    const m = this.mites.pool.active;
    for (let i = 0; i < this.mites.pool.count; i++) {
      const o = m[i]!;
      if (o.state === MState.Walk && Math.abs(x - o.x) < keep + M.halfW) o.dir = o.x < x ? -1 : 1;
    }
    const f = this.fish.pool.active;
    for (let i = 0; i < this.fish.pool.count; i++) {
      const o = f[i]!;
      if (o.state === FState.Walk && Math.abs(x - o.x) < keep + SF.halfW) o.dir = o.x < x ? -1 : 1;
    }
    const r = this.roaches.pool.active;
    for (let i = 0; i < this.roaches.pool.count; i++) {
      const o = r[i]!;
      if (o.state === RState.Walk && Math.abs(x - o.x) < keep + RO.halfW) o.dir = o.x < x ? -1 : 1;
    }
    const b = this.hairballs.pool.active;
    for (let i = 0; i < this.hairballs.pool.count; i++) {
      const o = b[i]!;
      if (o.awake && o.state === BState.Walk && Math.abs(x - o.x) < keep + o.r) o.dir = o.x < x ? -1 : 1;
    }
  }

  private stepFade(): void {
    // Batch 111: hold at full black until the new room's felt is baked (one screen per step),
    // so its box fallback never shows under the lifting fade.
    if (this.fadeT === this.fadeSteps && this.art !== null && this.art.roomPending(this.room)) {
      this.fadeHolds++;
      return;
    }
    this.fadeT++;
    if (this.fadeT === this.fadeSteps) {
      this.enter(this.pendingRoom, this.pendingX, this.pendingY);
      this.startArrive();
      this.roomChanges++;
      if (this.pendingRespawn) this.player.respawn(this.pendingX, this.pendingRoom.floorY);
      this.fadeT = this.fadeSteps;
    }
    if (this.fadeT >= this.fadeSteps * 2) this.fadeT = -1;
  }

  private startFade(room: RoomDef, x: number, respawn: boolean, y: number = room.floorY): void {
    if (this.fadeT >= 0) return;
    this.pendingRoom = room;
    this.pendingX = x;
    this.pendingY = y;
    this.pendingRespawn = respawn;
    this.fadeT = 0;
  }

  private slashHits(): void {
    const p = this.player;
    const b = this.box;
    if (!p.slashBox(b)) return;
    if (this.arena.slash(this.room, b)) {
      this.fleckBurst(this.room.cableX, this.room.floorY - CONFIG.eliteArena.plugY);
      this.sfx.play(S.feltPuff);
    }
    if (this.gains[Gain.CableA] === 0 && hitCableA(this.room, b)) {
      this.gain(Gain.CableA);
      this.fleckBurst(this.room.cableAX, this.room.cableAY - CONFIG.eliteArena.plugY);
      this.sfx.play(S.feltPuff);
    }
    const cg = this.room.cordGain;
    if (cg !== undefined && this.gains[cg] === 0 && hitCord(this.room, b)) {
      this.gain(cg);
      this.fleckBurst(this.room.cordX!, this.room.cordY! - CONFIG.eliteArena.plugY);
      this.sfx.play(S.feltPuff);
    }
    if (hitPlug(this.room, b, p.y)) {
      this.gain(this.room.plugGain);
      this.fleckBurst(b[0]! + b[2]! / 2, b[1]! + b[3]!);
      this.sfx.play(S.feltPuff);
    }
    this.boxHits(b, p.slashId, p.swingHits, false);
  }

  // Everything a hit box (x, y, w, h) touches: the Remnant, mites, hairballs, strands. A
  // needle swing hits all of them once (id = slash id); a bolt stops at the first and deals
  // n needle-hits. True if anything was hit.
  private boxHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    if (this.remnantRoom === this.room.id) {
      const rx = this.remnantX;
      const ry = this.remnantY - RM.floatPx;
      if (rx + RM.hitR >= b[0]! && rx - RM.hitR <= b[0]! + b[2]! && ry + RM.hitR >= b[1]! && ry - RM.hitR <= b[1]! + b[3]!) {
        this.breakRemnant();
        if (bolt) return true;
      }
    }
    if (this.room.muGateX >= 0 && this.mu.hitBox(b, id, n, this.room.floorY, this.critFor(bolt), this.player.x, bolt && this.player.archerFull ? HitKind.Bolt : this.beaming ? HitKind.Beam : HitKind.Strike)) {
      this.paid(bolt, n, this.mu.x, this.room.floorY - CONFIG.coldOpen.muH, S.muClank);
      if (bolt) return true;
    }
    if (this.wardenHits(b, id, n, bolt) && bolt) return true;
    if (this.prismHits(b, id, n, bolt) && bolt) return true;
    if (this.miteHits(b, id, n, bolt) && bolt) return true;
    if (this.fishHits(b, id, n, bolt) && bolt) return true;
    if (this.fleaHits(b, id, n, bolt) && bolt) return true;
    if (this.roachHits(b, id, n, bolt) && bolt) return true;
    if (this.hairballHits(b, id, n, bolt) && bolt) return true;
    // The needle and bolts cut strands in the air.
    const st = this.hairballs.strands.active;
    for (let i = this.hairballs.strands.count - 1; i >= 0; i--) {
      const o = st[i]!;
      if (o.x + B.strandR < b[0]! || o.x - B.strandR > b[0]! + b[2]!) continue;
      if (o.y + B.strandR < b[1]! || o.y - B.strandR > b[1]! + b[3]!) continue;
      this.hairballs.strands.release(o);
      this.strandsCut++;
      if (bolt) return true;
    }
    return false;
  }

  // A landed hit pays Dust (a needle hit 8, a bolt 4, GDD 4), holds the world still for a
  // moment, shakes the view on big swings and bursts at the target (x, y).
  private paid(bolt: boolean, n: number, x: number, y: number, snd: number = S.hitThud): void {
    if (bolt) this.player.onBoltHit();
    else this.player.onSlashHit();
    this.sfx.play(snd);
    const k = n < J.hitStopSteps.length ? n : J.hitStopSteps.length - 1;
    this.impact(bolt ? J.hitStopBolt : J.hitStopSteps[k]!, bolt ? 0 : J.shakePx[k]!);
    if (!J.burstOn) return;
    const o = this.bursts.acquire();
    if (o === null) return;
    o.x = x;
    o.y = y;
    o.life = this.burstSteps;
  }

  // "Less flashing and shaking" (CONFIG.calm), at once: a shake under way ends too.
  setReduceMotion(on: boolean): void {
    this.reduceMotion = on;
    if (!on) return;
    this.shakeAmp = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  private impact(stop: number, shake: number): void {
    if (J.hitStopOn && stop > this.hitStop) this.hitStop = stop;
    if (!J.shakeOn || this.reduceMotion || shake <= this.shakeAmp) return;
    this.shakeAmp = shake;
    this.shakeT = 0;
  }

  // The view's offset this step: a wobble that fades linearly over shakeS.
  private stepShake(): void {
    if (this.shakeAmp === 0) return;
    this.shakeT++;
    const k = 1 - this.shakeT / this.shakeSteps;
    if (k <= 0) {
      this.shakeAmp = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      return;
    }
    this.shakeX = Math.sin(this.shakeT * J.shakeFreq) * this.shakeAmp * k;
    this.shakeY = Math.cos(this.shakeT * J.shakeFreq * J.shakeFreqYK) * this.shakeAmp * k;
  }

  private stepBursts(): void {
    const a = this.bursts.active;
    for (let i = this.bursts.count - 1; i >= 0; i--) {
      const o = a[i]!;
      o.life--;
      if (o.life <= 0) this.bursts.release(o);
    }
  }

  private miteHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    const a = this.mites.pool.active;
    for (let i = this.mites.pool.count - 1; i >= 0; i--) {
      const m = a[i]!;
      if (m.hitBy === id) continue;
      if (m.x + M.halfW < b[0]! || m.x - M.halfW > b[0]! + b[2]!) continue;
      if (m.y < b[1]! || m.y - M.h > b[1]! + b[3]!) continue;
      m.hitBy = id;
      const nn = this.critN(n, bolt, m.x, m.dir);
      this.fleckBurst(m.x, m.y - M.h / 2);
      this.paid(bolt, nn, m.x, m.y - M.h / 2);
      const mx = m.x;
      const my = m.y;
      for (let k = 0; k < nn; k++) {
        if (!this.mites.hit(m, this.player.x)) continue;
        this.killed(mx, my);
        break;
      }
      if (bolt) return true;
    }
    return false;
  }

  // Batch 39: a Silverfish's armoured head shrugs off hits from the front unless it is
  // resting after a lunge (a puff, no Dust); from behind they land.
  private fishHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    const a = this.fish.pool.active;
    for (let i = this.fish.pool.count - 1; i >= 0; i--) {
      const f = a[i]!;
      if (f.hitBy === id) continue;
      if (f.x + SF.halfW < b[0]! || f.x - SF.halfW > b[0]! + b[2]!) continue;
      if (f.y < b[1]! || f.y - SF.h > b[1]! + b[3]!) continue;
      f.hitBy = id;
      if (!this.fish.lands(f, this.player.x)) {
        this.sfx.play(S.feltPuff);
        if (bolt) return true;
        continue;
      }
      const nn = this.critN(n, bolt, f.x, f.dir);
      this.fleckBurst(f.x, f.y - SF.h / 2);
      this.paid(bolt, nn, f.x, f.y - SF.h / 2);
      const fx = f.x;
      const fy = f.y;
      for (let k = 0; k < nn; k++) {
        if (!this.fish.hurt(f, this.player.x)) continue;
        this.killed(fx, fy, SF.motes);
        this.fishKills++;
        break;
      }
      if (bolt) return true;
    }
    return false;
  }

  // Batch 48: a Roach Sentinel's shell turns hits from the front unless it rests after a slam
  // (a puff, no Dust); from behind they land.
  private roachHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    const a = this.roaches.pool.active;
    for (let i = this.roaches.pool.count - 1; i >= 0; i--) {
      const r = a[i]!;
      if (r.hitBy === id) continue;
      if (r.x + RO.halfW < b[0]! || r.x - RO.halfW > b[0]! + b[2]!) continue;
      if (r.y < b[1]! || r.y - RO.h > b[1]! + b[3]!) continue;
      r.hitBy = id;
      if (!this.roaches.lands(r, this.player.x)) {
        this.sfx.play(S.shellTick);
        if (bolt) return true;
        continue;
      }
      const nn = this.critN(n, bolt, r.x, r.dir);
      this.fleckBurst(r.x, r.y - RO.h / 2);
      this.paid(bolt, nn, r.x, r.y - RO.h / 2);
      const rx = r.x;
      const ry = r.y;
      for (let k = 0; k < nn; k++) {
        if (!this.roaches.hurt(r, this.player.x)) continue;
        this.killed(rx, ry, RO.motes);
        this.roachKills++;
        break;
      }
      if (bolt) return true;
    }
    return false;
  }

  // Batch 48: a slamming Roach's gust shoves him along its facing (a pellet holds), never
  // into a solid or past the room's walls.
  private stepGusts(): void {
    const p = this.player;
    if (p.compressed || p.state !== PState.Play) return;
    // Batch 132: a drifting dustball rides the gust up instead (inBossAir).
    if (CONFIG.roach.airOn && p.drifting && !p.onGround) return;
    const a = this.roaches.pool.active;
    for (let i = 0; i < this.roaches.pool.count; i++) {
      const g = this.roaches.gustAt(a[i]!, p.x, p.y);
      if (g === 0) continue;
      const nx = p.x + g * p.knockK;
      if (this.inSolid(nx, p.y - 1) || this.inSolid(nx, p.coreY())) continue;
      // Playtest fix (floor): his body's edge too, not only its middle.
      const ex = nx + Math.sign(g) * P.bodyHalfW;
      if (this.inSolid(ex, p.y - 1) || this.inSolid(ex, p.coreY())) continue;
      p.x = nx;
      p.clampToRoom(this.room);
      this.roaches.gusted++;
    }
  }

  // Batch 47: a Static Flea takes every hit (no armour); a slash or a bolt pops its orbs.
  private fleaHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    const a = this.fleas.pool.active;
    for (let i = this.fleas.pool.count - 1; i >= 0; i--) {
      const f = a[i]!;
      if (f.hitBy === id) continue;
      if (f.x + FL.halfW < b[0]! || f.x - FL.halfW > b[0]! + b[2]!) continue;
      if (f.y < b[1]! || f.y - FL.h > b[1]! + b[3]!) continue;
      f.hitBy = id;
      const nn = this.critN(n, bolt, f.x, f.dir);
      this.fleckBurst(f.x, f.y - FL.h / 2);
      this.paid(bolt, nn, f.x, f.y - FL.h / 2);
      const fx = f.x;
      const fy = f.y;
      for (let k = 0; k < nn; k++) {
        if (!this.fleas.hurt(f, this.player.x)) continue;
        this.killed(fx, fy, FL.motes);
        this.fleaKills++;
        break;
      }
      if (bolt) return true;
    }
    const o = this.fleas.orbs.active;
    for (let i = this.fleas.orbs.count - 1; i >= 0; i--) {
      const q = o[i]!;
      if (q.x + FL.orbR < b[0]! || q.x - FL.orbR > b[0]! + b[2]!) continue;
      // q.y is its bottom (where it bounces); its centre is orbR above.
      if (q.y < b[1]! || q.y - 2 * FL.orbR > b[1]! + b[3]!) continue;
      this.fleas.pop(q);
      this.sfx.play(S.wardTick);
      if (bolt) return true;
    }
    return false;
  }

  private hairballHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    const hb = this.hairballs.pool.active;
    for (let i = this.hairballs.pool.count - 1; i >= 0; i--) {
      const o = hb[i]!;
      if (o.hitBy === id) continue;
      if (o.x + o.r < b[0]! || o.x - o.r > b[0]! + b[2]!) continue;
      if (o.y < b[1]! || o.y - 2 * o.r > b[1]! + b[3]!) continue;
      o.hitBy = id;
      const nn = this.critN(n, bolt, o.x, o.dir);
      this.fleckBurst(o.x, o.y - o.r);
      this.paid(bolt, nn, o.x, o.y - o.r);
      const ox = o.x;
      const oy = o.y;
      const kind = o.kind;
      const r = o.r;
      for (let k = 0; k < nn; k++) {
        if (!this.hairballs.hit(o)) continue;
        if (kind === Kind.Elite) this.arena.unravelled(this.room, o, ox);
        else if (kind === Kind.Matriarch) this.den.unravelled(this.room, o, ox);
        else this.unravelled(ox, oy, r);
        break;
      }
      if (bolt) return true;
    }
    return false;
  }

  // The Lens's bolt or big bolt leaves from the core in the shot's direction.
  private fireShot(): void {
    const p = this.player;
    if (p.shotPending === 0) return;
    const o = this.bolts.acquire();
    const big = p.shotPending === 2;
    const spark = p.shotPending === 3;
    p.shotPending = 0;
    if (o === null) return;
    o.x = p.x;
    o.y = p.coreY();
    o.px = o.x;
    o.py = o.y;
    const up = p.shotDir === SlashDir.Up;
    const down = p.shotDir === SlashDir.Down;
    // The Copper Wire's spark (batch 42) is quicker to die out than a Lens bolt.
    const sp = spark ? CONFIG.mage.sparkSpeed : L.boltSpeed;
    o.vx = up || down ? 0 : p.slashFacing * sp;
    o.vy = up ? -sp : down ? sp : 0;
    o.life = spark ? this.sparkLife : this.boltLife;
    o.big = big ? 1 : 0;
  }

  // Bolts fly straight; a solid or the end of their life stops them; the first thing hit too.
  private stepBolts(): void {
    const a = this.bolts.active;
    const b = this.box;
    for (let i = this.bolts.count - 1; i >= 0; i--) {
      const o = a[i]!;
      o.px = o.x;
      o.py = o.y;
      o.x += o.vx;
      o.y += o.vy;
      o.life--;
      const rad = o.big === 1 ? L.bigR : L.boltR;
      b[0] = o.x - rad;
      b[1] = o.y - rad;
      b[2] = rad * 2;
      b[3] = rad * 2;
      this.boltId++;
      if (this.boxHits(b, this.boltId, o.big === 1 ? L.bigHits : 1, true)) {
        this.boltHits++;
        this.bolts.release(o);
      } else if (o.life > 0 && this.player.spoon && o.bounced === 0 && this.inSolid(o.x, o.y)) {
        // The Chrome Spoon (batch 44): a bolt glances off its first solid.
        o.bounced = 1;
        o.x = o.px;
        o.y = o.py;
        o.vx = -o.vx;
        o.vy = -o.vy;
      } else if (o.life <= 0 || this.inSolid(o.x, o.y)) this.bolts.release(o);
    }
  }

  private inSolid(x: number, y: number): boolean {
    const s = this.room.solids;
    for (let i = 0; i < s.length; i += 4) {
      if (x > s[i]! && x < s[i]! + s[i + 2]! && y > s[i + 1]! && y < s[i + 1]! + s[i + 3]!) return true;
    }
    return false;
  }

  // Standing in a sunbeam drains Dust; with the Lens it also charges pips (GDD 6, 8).
  private stepSun(): void {
    const p = this.player;
    const sb = this.room.sunbeams;
    let inSun = false;
    for (let i = 0; i < sb.length; i += 2) if (p.x > sb[i]! && p.x < sb[i]! + sb[i + 1]!) inSun = true;
    this.stepGlow(inSun);
    if (!inSun) {
      this.sunSteps = 0;
      this.drainSteps = 0;
      return;
    }
    // Batch 44: the Goggles and the Foil slow the drain; the Archer 2-piece speeds the pips.
    if (++this.drainSteps >= this.drainEvery / p.drainK) {
      this.drainSteps = 0;
      if (p.dust > 0) {
        p.dust--;
        this.sfx.play(S.heatSizzle);
      }
    }
    if (!this.arena.lensOwned || p.pips >= L.pipsMax) return;
    if (++this.sunSteps >= this.pipSteps / p.pipK) {
      this.sunSteps = 0;
      p.pips++;
    }
  }

  // Batch 44: the Glow-star Sticker regrows a pip out of sunlight, up to glowMax.
  private stepGlow(inSun: boolean): void {
    const p = this.player;
    if (!p.glowstar || inSun || !this.arena.lensOwned || p.pips >= CONFIG.archer.glowMax) {
      this.glowSteps = 0;
      return;
    }
    if (++this.glowSteps >= this.glowEvery) {
      this.glowSteps = 0;
      p.pips++;
    }
  }

  // The Lens was just picked up: it is equipped at once with full pips.
  private pickLens(): void {
    this.lensKnown = true;
    this.player.pips = L.startPips;
    this.setWeapon(Weapon.Lens);
    this.arena.showCard('card.lens', 'card.swapHint');
  }

  setWeapon(w: number): void {
    this.player.weapon = w;
    if (w !== Weapon.Needle) this.usedOther = true;
    this.arena.showCard(w === Weapon.Lens ? 'card.lens' : w === Weapon.Shield ? 'card.shield' : w === Weapon.Pin ? 'card.pin' : w === Weapon.Wire ? 'card.wire' : 'card.needle', w === Weapon.Needle ? null : 'card.swapHint');
    this.applyLoadout();
    if (this.onWeapon !== null) this.onWeapon(w);
  }


  private unravelled(x: number, y: number, r: number): void {
    this.hairballKills++;
    this.sfx.play(S.popKill);
    this.dropMotes(x, y - r, B.motes);
  }

  private killed(x: number, y: number, motes: number = M.motes): void {
    this.kills++;
    this.sfx.play(S.popKill);
    this.dropMotes(x, y, motes);
  }

  private dropMotes(x: number, y: number, n: number): void {
    for (let k = 0; k < n; k++) {
      const o = this.motes.acquire();
      if (o === null) return;
      o.x = x;
      o.y = y - 6;
      o.px = o.x;
      o.py = o.y;
      o.vx = (this.rand() - 0.5) * 5;
      o.vy = -3 - this.rand() * 3;
      o.life = this.moteLife;
    }
  }

  private contacts(): void {
    const p = this.player;
    if (p.iframes > 0) return;
    const cy = p.coreY();
    const r = P.coreR;
    const a = this.mites.pool.active;
    for (let i = 0; i < this.mites.pool.count; i++) {
      const m = a[i]!;
      if (m.state === MState.Stagger) continue;
      if (p.x + r < m.x - M.halfW || p.x - r > m.x + M.halfW) continue;
      if (cy + r < m.y - M.h || cy - r > m.y) continue;
      p.cause = Cause.Mite;
      p.hurt(M.contactWisps, m.x);
      return;
    }
    const fa = this.fish.pool.active;
    for (let i = 0; i < this.fish.pool.count; i++) {
      const f = fa[i]!;
      if (f.state === FState.Stagger) continue;
      if (p.x + r < f.x - SF.halfW || p.x - r > f.x + SF.halfW) continue;
      if (cy + r < f.y - SF.h || cy - r > f.y) continue;
      p.cause = Cause.Bug;
      p.hurt(f.state === FState.Lunge ? SF.lungeWisps : SF.contactWisps, f.x);
      return;
    }
    const ra = this.roaches.pool.active;
    for (let i = 0; i < this.roaches.pool.count; i++) {
      const o = ra[i]!;
      const sw = this.roaches.slamHit(o, p.x, cy, r);
      if (sw > 0) {
        p.cause = Cause.Bug;
        p.hurt(sw, o.x);
        return;
      }
      if (o.state === RState.Stagger) continue;
      if (p.x + r < o.x - RO.halfW || p.x - r > o.x + RO.halfW) continue;
      if (cy + r < o.y - RO.h || cy - r > o.y) continue;
      p.cause = Cause.Bug;
      p.hurt(RO.contactWisps, o.x);
      return;
    }
    const la = this.fleas.pool.active;
    for (let i = 0; i < this.fleas.pool.count; i++) {
      const f = la[i]!;
      if (f.state === LState.Stagger) continue;
      if (p.x + r < f.x - FL.halfW || p.x - r > f.x + FL.halfW) continue;
      if (cy + r < f.y - FL.h || cy - r > f.y) continue;
      p.cause = Cause.Bug;
      p.hurt(FL.contactWisps, f.x);
      return;
    }
    // A spark orb reaching his core: a projectile hit; the orb is spent either way.
    const oa = this.fleas.orbs.active;
    for (let i = this.fleas.orbs.count - 1; i >= 0; i--) {
      const o = oa[i]!;
      const dx = o.x - p.x;
      const dy = o.y - FL.orbR - cy;
      const rr = r + FL.orbR;
      if (dx * dx + dy * dy > rr * rr) continue;
      this.fleas.orbs.release(o);
      p.cause = Cause.Spark;
      if (!this.blocked(o.x - p.x)) p.shotHit(FL.orbWisps, o.x);
      return;
    }
    const hb = this.hairballs.pool.active;
    for (let i = 0; i < this.hairballs.pool.count; i++) {
      const o = hb[i]!;
      // Batch 115: the ball is round (circle vs the core) on its upper half, as drawn; a box's
      // corners grew far past the art at the bosses' new size. Batch 116: its lower half is
      // full width (the felt spreads on the floor), so a corner by a wall is not a safe spot.
      const ddx = p.x - o.x;
      const ddy = cy - (o.y - o.r);
      const rr = r + o.r;
      if (ddy < 0 ? ddx * ddx + ddy * ddy > rr * rr : Math.abs(ddx) > rr || ddy > rr) continue;
      const k = KINDS[o.kind]!;
      p.cause = o.kind === Kind.Hairball ? Cause.Hairball : Cause.Boss;
      p.hurt(o.state === BState.Roll ? k.rollWisps : k.contactWisps, o.x);
      return;
    }
  }

  // Batch 115: in front of (or over) a rolling hairball taller than a jump, below its top
  // plus the clearance: the bow wave lifts a drifting dustball (CONFIG.bow).
  private inBow(): boolean {
    const B = CONFIG.bow;
    if (!B.on) return false;
    const p = this.player;
    const cy = p.coreY();
    const hb = this.hairballs.pool.active;
    for (let i = 0; i < this.hairballs.pool.count; i++) {
      const o = hb[i]!;
      if (o.state !== BState.Roll || 2 * o.r <= B.minH) continue;
      const ahead = (p.x - o.x) * o.dir - o.r;
      if (ahead < -2 * o.r || ahead > B.aheadPx) continue;
      if (cy < o.y - 2 * o.r - B.clearPx) continue;
      return true;
    }
    return false;
  }

  // Batch 132 air rule (owner 11:25: every boss bigger than the dustball moves air): the
  // Warden's slat crash, the Prism's hot spot and a Roach's gust lift a drifting dustball
  // (the player applies it only in the air with Jump held), each under its own switch.
  private inBossAir(): boolean {
    const p = this.player;
    const cy = p.coreY();
    const fy = this.room.floorY;
    const WD = CONFIG.warden;
    if (WD.airOn && this.warden.fightOn && cy > fy - WD.airTopPx) {
      const m = this.warden.members[0]!;
      const blowing = m.state === WState.Live || (m.state === WState.Recover && m.t < WD.airS * HZ);
      if (blowing && Math.abs(p.x - (m.x + m.dir * (WD.slamNearPx + WD.slamFarPx) / 2)) < WD.airPx) {
        this.airSrc = 1;
        return true;
      }
    }
    const PR = CONFIG.prism;
    const pr = this.prism;
    if (PR.airOn && pr.fightOn && pr.state === PMove.Sweep && cy > fy - PR.airTopPx && Math.abs(p.x - pr.spotX) < PR.spotW / 2 + PR.airPx) {
      this.airSrc = 2;
      return true;
    }
    if (CONFIG.roach.airOn) {
      const a = this.roaches.pool.active;
      for (let i = 0; i < this.roaches.pool.count; i++) {
        if (this.roaches.gustAt(a[i]!, p.x, p.y) !== 0) {
          this.airSrc = 3;
          return true;
        }
      }
    }
    return false;
  }

  // A Burst dart that reaches the dustball's core: a chip hit (i-frames apply).
  private dartHits(): void {
    const p = this.player;
    const cy = p.coreY();
    const reach = P.coreR + E.dartR;
    const d = this.hairballs.darts.active;
    for (let i = this.hairballs.darts.count - 1; i >= 0; i--) {
      const o = d[i]!;
      const dx = o.x - p.x;
      const dy = o.y - cy;
      if (dx * dx + dy * dy > reach * reach) continue;
      this.hairballs.darts.release(o);
      if (this.blocked(dx)) continue;
      p.cause = Cause.Boss;
      p.shotHit(E.dartWisps, o.x);
    }
  }

  // A strand that reaches the dustball's core snares him (slow, never a stop; no damage).
  private strandHits(): void {
    const p = this.player;
    const cy = p.coreY();
    const reach = P.coreR + B.strandR;
    const st = this.hairballs.strands.active;
    for (let i = this.hairballs.strands.count - 1; i >= 0; i--) {
      const o = st[i]!;
      const dx = o.x - p.x;
      const dy = o.y - cy;
      if (dx * dx + dy * dy > reach * reach) continue;
      this.hairballs.strands.release(o);
      if (this.blocked(dx)) continue;
      p.snare(this.snareSteps);
      this.sfx.play(S.feltPuff);
      // Batch 116: a boss's strand tugs a dustball off a platform toward it (no damage).
      // Batch 132: in the air above a platform too (a hopping camper was never tugged).
      if (B.tugOn && (p.onGround ? p.y : this.standY) < this.room.floorY - 4) {
        const boss = this.bossHairX();
        if (boss === boss) p.tug(boss);
      }
    }
  }

  // Batch 132: the height of the surface he last stood on (the strand tug's platform test).
  private standY = 0;

  // Batch 116: x of the nearest awake boss hairball (Elite or Matriarch), or NaN.
  private bossHairX(): number {
    const p = this.player;
    const a = this.hairballs.pool.active;
    let best = NaN;
    for (let i = 0; i < this.hairballs.pool.count; i++) {
      const o = a[i]!;
      if (o.kind === Kind.Hairball || !o.awake) continue;
      if (best !== best || Math.abs(o.x - p.x) < Math.abs(best - p.x)) best = o.x;
    }
    return best;
  }

  // The shield charge blocks a projectile from the front (dx: its x minus his).
  private blocked(dx: number): boolean {
    const p = this.player;
    if (p.dashT === 0 || dx * p.slashFacing < 0) return false;
    this.blocks++;
    this.sfx.play(S.feltPuff);
    return true;
  }

  private hazards(): void {
    const p = this.player;
    const cy = p.coreY();
    const r = P.coreR;
    const h = this.room.hazards;
    for (let i = 0; i < h.length; i += 4) {
      if (p.x + r < h[i]! || p.x - r > h[i]! + h[i + 2]!) continue;
      if (cy + r < h[i + 1]! || cy - r > h[i + 1]! + h[i + 3]!) continue;
      p.cause = Cause.Tape;
      p.hitHazard();
      return;
    }
  }

  private nest(input: Input): void {
    const p = this.player;
    if (this.room.nestX < 0 || !p.onGround) return;
    if (Math.abs(p.x - this.room.nestX) > W.nestReachPx) return;
    if (input.pressed[A.Up] === 0) return;
    p.rest();
    this.rests++;
    if (this.remnantRoom >= 0) this.sweepRemnant();
    this.nestRoom = this.room;
    this.mites.spawnRoom(this.room);
    this.fish.spawnRoom(this.room);
    this.fleas.spawnRoom(this.room);
    this.roaches.spawnRoom(this.room);
    this.hairballs.spawnRoom(this.room);
    this.arena.spawn(this.room, this.hairballs);
    this.den.spawn(this.room, this.hairballs);
    this.warden.spawn(this.room);
    this.prism.spawn(this.room);
    // A beaten Mu stays as it is until the ending is seen: a reset would dock it, solid, in the
    // way to the light.
    if (!this.endingWaits()) this.mu.reset(this.room, this.muPhases(), this.muSuckPhase(), this.muSpotPhase(), this.cordsUncut());
    this.startArrive();
    this.arriveRest = true;
    if (this.onRest !== null) this.onRest(this.room.id);
  }

  // Death leaves the Remnant at the last safe ground (always reachable) with the carried Dust;
  // an older unbroken one is lost (GDD 4). The gauge cracks to RM.crackCap until it breaks.
  private leaveRemnant(): void {
    const p = this.player;
    if (this.remnantRoom >= 0) this.remnantLost++;
    const outE = this.arena.remnantOutside(this.room);
    const outD0 = outE >= 0 ? outE : this.den.remnantOutside(this.room);
    const outD = outD0 >= 0 ? outD0 : this.warden.remnantOutside(this.room);
    const outP = outD >= 0 ? outD : this.prism.remnantOutside(this.room);
    const out = outP >= 0 ? outP : this.mu.on ? this.room.muGateX - CONFIG.den.remnantOutPx : -1;
    this.remnantRoom = this.room.id;
    this.remnantX = out >= 0 ? out : p.safeX;
    this.remnantY = out >= 0 ? this.room.floorY : p.safeY;
    this.remnantDust = p.dust;
    p.dustCap = RM.crackCap;
    if (this.onRemnant !== null) this.onRemnant();
  }

  // One needle hit breaks it: the gauge is mended and the Dust comes back.
  private breakRemnant(): void {
    const p = this.player;
    p.dustCap = P.dustMax;
    p.dust = Math.min(P.dustMax, p.dust + this.remnantDust);
    this.fleckBurst(this.remnantX, this.remnantY - RM.floatPx);
    this.remnantRoom = -1;
    this.remnantDust = 0;
    this.remnantBreaks++;
    this.sfx.play(S.feltPuff);
    this.sfx.play(S.chirpHappy);
    if (this.onRemnant !== null) this.onRemnant();
  }

  // Resting at a nest with the Remnant unbroken: Mu's offstage pass vacuums it. The Dust is
  // lost, the gauge is mended (decision 111). Respawning is not resting.
  private sweepRemnant(): void {
    this.player.dustCap = P.dustMax;
    this.remnantRoom = -1;
    this.remnantDust = 0;
    this.remnantSweeps++;
    if (this.onSweep !== null) this.onSweep();
    if (this.onRemnant !== null) this.onRemnant();
  }

  // Continue: restore a saved Remnant (decision 75).
  setRemnant(roomId: number, x: number, y: number, dust: number): void {
    this.remnantRoom = roomId;
    this.remnantX = x;
    this.remnantY = y;
    this.remnantDust = dust;
    this.player.dustCap = roomId >= 0 ? RM.crackCap : P.dustMax;
    if (this.player.dust > this.player.dustCap) this.player.dust = this.player.dustCap;
  }

  // Phases: one per ability owned plus one (T0: 2 with wall-jump; 1 after the skip; T1:
  // Compress adds Max Suction as the last).
  // One phase per ability owned plus one (decision 28); CONFIG.mu.allModes (batch 53, off):
  // all four whatever he owns.
  private muPhases(): number {
    if (U_MU.allModes) return 4;
    return 1 + (this.gains[Gain.Cling] === 1 ? 1 : 0) + (this.gains[Gain.Compress] === 1 ? 1 : 0) + (this.gains[Gain.Dash] === 1 ? 1 : 0);
  }

  private muSuckPhase(): number {
    if (U_MU.allModes) return 3;
    return this.gains[Gain.Compress] === 1 ? 1 + (this.gains[Gain.Cling] === 1 ? 1 : 0) + 1 : 99;
  }

  // Batch 45: Draft Dash owned adds the last phase, Purge Overdrive / Spot Clean (GDD 9).
  private muSpotPhase(): number {
    if (U_MU.allModes) return 4;
    return this.gains[Gain.Dash] === 1 ? this.muPhases() : 99;
  }

  // Batch 55: Mu's door (and the crack into R7) needs all four cords (CONFIG.skip.cordDoor).
  cordsDoorOpen(): boolean {
    return !CONFIG.skip.cordDoor || this.cordsUncut() === 0;
  }

  // Batch 53: which cords are cut, a bit per cord (R4, R6, R9, R12), for the door's plugs.
  private cordsCutMask(): number {
    const g = this.gains;
    return g[Gain.CordR4]! | (g[Gain.CordR6]! << 1) | (g[Gain.CordR9]! << 2) | (g[Gain.CordR12]! << 3);
  }

  // Batch 53: Mu's power cords still uncut (0 with the switch off).
  // Batch 151 (owner 2026-12-23): the boss-fight shout. While he is losing health fast, half a
  // second before a boss's attack reaches him the narrator shouts the move that clears it.
  shouts = 0;
  shoutKey: StringKey = 'n.shout.jump';
  // Which way the shout's arrow points: -1 left, 1 right, 0 straight up (a jump on the spot).
  shoutDir = 0;
  shoutT = 0;
  private shoutWisps = -1;
  private shoutLost = 0;
  private shoutSince = 1e9;
  private shoutHelp = 0;
  private shoutWait = 0;
  private shoutArmed = true;
  // The way out now (shoutDir is the way last shouted), and how early that is shouted, steps.
  private shoutWay = 0;
  private shoutLead = 0;

  private resetShout(): void {
    this.shoutWisps = -1;
    this.shoutLost = 0;
    this.shoutSince = 1e9;
    this.shoutHelp = 0;
    this.shoutWait = 0;
    this.shoutT = 0;
    this.shoutArmed = true;
  }

  // Steps until a boss's attack reaches him, or -1; sets shoutKey to the move that clears it.
  bossThreatIn(): number {
    const x = this.player.x;
    const a = this.arena;
    const d = this.den;
    this.shoutKey = 'n.shout.jump';
    this.shoutLead = W.shoutLeadS * HZ;
    // A boss ball's roll: the Elite's, or the Matriarch's.
    const b = a.fightOn ? a.elite : d.fightOn ? d.boss : null;
    if (b !== null) {
      const n = this.bossRollIn(b);
      // Still over the ball it has rolled under: the arrow leans until he is past it.
      const over = this.shoutT > 0 && !this.player.onGround && b.state === BState.Dizzy;
      const way = n >= 0 || (this.shoutT > 0 && b.state === BState.Roll) || over ? this.rollJumpWay(b) : 0;
      this.shoutSide(way);
      return n;
    }
    if (this.mu.on) {
      this.shoutSide(0);
      return this.mu.underLip(x, this.room.floorY - this.player.y) ? -1 : this.mu.dashIn(x);
    }
    if (this.prism.fightOn) {
      const s = this.prism.splitIn();
      if (s < 0) {
        this.shoutSide(0);
        return this.prism.sweepIn(x);
      }
      this.shoutKey = 'n.shout.move';
      this.shoutLead = W.shoutMoveLeadS * HZ;
      this.shoutSide(this.prism.splitOut(x, P.bodyHalfW + W.shoutClearPx));
      return this.shoutWay === 0 ? -1 : s;
    }
    this.shoutKey = 'n.shout.move';
    this.shoutLead = W.shoutSlamLeadS * HZ;
    const n = this.warden.slamIn(this.player);
    const out = n < 0 ? 0 : this.warden.slamOut(x, P.bodyHalfW + W.shoutClearPx);
    this.shoutSide(out);
    return out === 0 ? -1 : n;
  }

  // Playtest 2026-12-26: once shouted the arrow keeps its side until he is clear (0), and the
  // word stays up for as long as it points aside.
  private shoutSide(way: number): void {
    this.shoutWay = way;
    if (this.shoutT === 0 || way === 0) this.shoutDir = way;
    else if (this.shoutDir !== 0 && this.shoutT === 1) this.shoutT = 2;
  }

  // Playtest 2026-12-26: a boss ball's roll cannot reach him up on a block, and is no warning
  // once the ball already touches him.
  private bossRollIn(b: Hairball): number {
    const p = this.player;
    if (p.onGround && p.coreY() < b.y - 2 * b.r - P.coreR) return -1;
    if (Math.abs(p.x - b.x) < b.r + P.coreR) return -1;
    return this.hairballs.rollIn(b, p.x, P.coreR);
  }

  // Playtest 2026-12-26: which way to jump a boss ball's roll. A jump on the spot (0) fails
  // where a block over his head keeps him in the ball's way, and where the ball stops under
  // him so he comes down on it; there he jumps over it, toward where it comes from (away from
  // it when he cannot come out from under the block in time). Sets how early to shout it.
  private rollJumpWay(b: Hairball): number {
    const p = this.player;
    const rr = b.r + P.coreR;
    const s = this.room.solids;
    for (let i = 0; i < s.length; i += 4) {
      const under = s[i + 1]! + s[i + 3]!;
      if (under > p.y - P.bodyH || p.x + P.bodyHalfW <= s[i]! || p.x - P.bodyHalfW >= s[i]! + s[i + 2]!) continue;
      // His core's height with his head at the block, over the ball's centre.
      if (b.y - b.r - (under + P.bodyH + p.coreY() - p.y) >= rr) continue;
      this.shoutLead = W.shoutBlockLeadS * HZ;
      const out = (b.dir < 0 ? s[i]! + s[i + 2]! - p.x : p.x - s[i]!) + P.bodyHalfW;
      const rolled = W.shoutReactS * HZ + out / P.runSpeed - this.hairballs.rollWait(b);
      const gap = Math.abs(p.x - b.x) - b.r;
      return out + Math.max(0, rolled) * KINDS[b.kind]!.rollSpeed * b.speedK < gap ? -b.dir : b.dir;
    }
    if (Math.abs(p.x - this.hairballs.rollStop(b, this.room)) < rr + W.shoutLandPx) {
      // A ball too small for a bow wave is jumped at the usual time, or he sinks back onto it.
      if (2 * b.r > CONFIG.bow.minH) this.shoutLead = W.shoutSideLeadS * HZ;
      return -b.dir;
    }
    return 0;
  }

  private stepShout(): void {
    if (this.shoutT > 0) this.shoutT--;
    if (this.shoutWait > 0) this.shoutWait--;
    if (this.shoutHelp > 0) this.shoutHelp--;
    const p = this.player;
    if (!this.mu.on && this.bossHealth() < 0) {
      if (this.shoutWisps >= 0) this.resetShout();
      return;
    }
    this.shoutSince++;
    if (this.shoutWisps > p.wisps) {
      if (this.shoutSince > W.shoutLossGapS * HZ) this.shoutLost = 0;
      this.shoutLost += this.shoutWisps - p.wisps;
      this.shoutSince = 0;
      if (this.shoutLost >= W.shoutLossWisps) this.shoutHelp = W.shoutHelpS * HZ;
    }
    this.shoutWisps = p.wisps;
    if (this.shoutHelp <= 0 || p.state !== PState.Play) return;
    const n = this.bossThreatIn();
    if (n < 0 || n > this.shoutLead) {
      this.shoutArmed = true;
      return;
    }
    // Too late for a slow player to act on: no shout.
    if (!this.shoutArmed || this.shoutWait > 0 || n < W.shoutReactS * HZ) return;
    this.shoutArmed = false;
    this.shoutDir = this.shoutWay;
    this.shoutWait = W.shoutGapS * HZ;
    this.shoutT = W.shoutShowS * HZ;
    this.shouts++;
    if (this.onShout !== null) this.onShout(this.shoutKey);
  }

  // Batch 150: whether an uncut power line (cable A, cable B or this room's cord) is within
  // CONFIG.world.lineLabelPx of him.
  nearUncutLine(): boolean {
    const r = this.room;
    const x = this.player.x;
    const L = W.lineLabelPx;
    if (r.cableAX >= 0 && this.gains[Gain.CableA] === 0 && Math.abs(x - r.cableAX) < L) return true;
    if (r.cableX >= 0 && !this.arena.cableCut && Math.abs(x - r.cableX) < L) return true;
    if (r.cordX !== undefined && r.cordGain !== undefined && this.gains[r.cordGain] === 0 && Math.abs(x - r.cordX) < L) return true;
    return false;
  }

  // Batch 150: the boss in a fight now and its health share (0..1), or -1 with none. Mu keeps
  // the Heat bar. bossName holds the boss's name key while one is on.
  bossName: StringKey = 'boss.elite';
  bossHealth(): number {
    const a = this.arena;
    if (a.fightOn && a.elite !== null && a.elite.hp > 0) {
      this.bossName = 'boss.elite';
      return a.elite.hp / KINDS[Kind.Elite]!.hp;
    }
    const d = this.den;
    if (d.fightOn && d.boss !== null && d.boss.hp > 0) {
      this.bossName = 'boss.matriarch';
      return d.boss.hp / KINDS[Kind.Matriarch]!.hp;
    }
    const wd = this.warden;
    if (wd.fightOn && wd.members[0]!.hp > 0) {
      this.bossName = 'boss.warden';
      return wd.members[0]!.hp / CONFIG.warden.wardenHp;
    }
    if (this.prism.fightOn && this.prism.hp > 0) {
      this.bossName = 'boss.prism';
      return this.prism.hp / CONFIG.prism.hp;
    }
    return -1;
  }

  // Batch 150: the goal line's text (rebuilt off the frame path when the state changes), or
  // '' when there is none (the ending seen). Mu beaten, the ending not seen: back to the family.
  private goalText = '';
  private goalKey = -2;
  goalLine(): string {
    const cut = this.linesCut();
    const key = this.endingWaits() ? -3 : this.gains[Gain.MuDone] === 1 ? -1 : cut;
    if (key !== this.goalKey) {
      this.goalKey = key;
      this.goalText = key === -3 ? str('goal.family') : key < 0 ? '' : cut < 6 ? str('goal.lineA') + cut + str('goal.lineB') : str('goal.open');
    }
    return this.goalText;
  }

  // Batch 149: Mu's six power lines cut so far (two cables, four cords).
  linesCut(): number {
    return this.gains[Gain.CableA]! + (this.arena.cableCut ? 1 : 0) + 4 - this.cordsUncut();
  }

  // Batch 149: the pause menu's list: a title with the count, then one row per line with
  // where it is. Fills out (7 strings) and returns a bit per row that is done (bit 0 = row 1).
  goalRows(out: Array<string>): number {
    const g = this.gains;
    const mask = g[Gain.CableA]! | ((this.arena.cableCut ? 1 : 0) << 1) | (g[Gain.CordR4]! << 2) | (g[Gain.CordR6]! << 3) | (g[Gain.CordR9]! << 4) | (g[Gain.CordR12]! << 5);
    out.length = 0;
    out.push(str('goal.title') + this.linesCut() + str('goal.of'));
    for (let i = 0; i < 6; i++) out.push(str((mask & (1 << i)) !== 0 ? 'goal.done' : 'goal.todo') + str(GOAL_KEYS[i]!));
    return mask;
  }

  // Batch 149: the plate text for every door of this room (off the frame path).
  private buildDoorNames(): void {
    const d = this.room.doors;
    this.doorNames.length = 0;
    for (let i = 0; i < d.length; i += 8) {
      const to = d[i + 4]!;
      const title = to === RoomId.Hub ? str('door.hub') : (STRINGS as Record<string, string>)['doc.chap.title.' + to] ?? '';
      this.doorNames.push(isCrack(d[i + 7]!) ? str('door.crack') + title : title);
    }
    this.doorNamesRoom = this.room.id;
  }

  // Batch 149: the plate for door di (an index into room.doors): the room it leads to, a shut
  // crack's warning, or Mu's shut door's count.
  doorPlate(di: number): string {
    if (this.doorNamesRoom !== this.room.id) this.buildDoorNames();
    const lock = this.room.doors[di + 7]!;
    if ((lock === DOOR_CABLES || lock === DOOR_CRACK_CABLES) && !doorOpen(this.room, di, this.gains[Gain.CableA] === 1, this.arena.cableCut, this.cordsDoorOpen())) return this.muDoorPlate();
    if (isCrack(lock) && this.gains[Gain.Compress] === 0) return str('door.crackShut');
    return this.doorNames[di / 8]!;
  }

  // Batch 149: Mu's door plate (rebuilt off the frame path when the count changes).
  private muDoorPlate(): string {
    const n = this.linesCut();
    if (n !== this.muDoorCut) {
      this.muDoorCut = n;
      this.muDoorText = str('door.muA') + n + str('door.muB');
    }
    return this.muDoorText;
  }

  cordsUncut(): number {
    if (!U_MU.cordsOn) return 0;
    const g = this.gains;
    return 4 - g[Gain.CordR4]! - g[Gain.CordR6]! - g[Gain.CordR9]! - g[Gain.CordR12]!;
  }

  // Batch 53: Roach Sentinels in the Mu fight: for everyone (roachOn), or while R12's cord
  // is uncut (cordRoach, the cords' Breath of the Wild rule).
  private muRoaches(): boolean {
    return U_MU.roachOn || (U_MU.cordsOn && U_MU.cordRoach && this.gains[Gain.CordR12] === 0);
  }

  // Sentinels alive at once: roachMax, or cordRoachMax with R12's cord uncut (batch 53).
  private roachCap(): number {
    return U_MU.roachOn ? U_MU.roachMax : U_MU.cordRoachMax;
  }

  // The phase sentinels start in: Spot Clean's (roachOn, batch 51); with R12's cord uncut,
  // CONFIG.mu.cordRoachPhase (batch 53).
  private roachPhase(): number {
    const mu = this.mu;
    if (U_MU.roachOn) return mu.spotPhase;
    return U_MU.cordRoachPhase;
  }

  // The Mu fight: starts past the gate (the skip is logged when he came without wall-jump);
  // Mu's top carries him; contact, the edge brush and grit hurt; overheating saves the win.
  private stepMu(): void {
    const room = this.room;
    if (room.muGateX < 0) return;
    const p = this.player;
    const mu = this.mu;
    if (!mu.on && !mu.overheated && this.gains[Gain.MuDone] === 0 && p.x > room.muGateX + CONFIG.den.startInPx) {
      if (this.gains[Gain.Cling] === 0) this.gain(Gain.Skip);
      mu.start(room, this.habitKey());
    }
    p.dustK = mu.on ? mu.dustK : 1;
    const CO = CONFIG.coldOpen;
    const top = room.floorY - CO.muH;
    const adx = Math.abs(p.x - mu.x);
    // Batch 115: the deck, or a bumper lip (outside the body's ends), carries him.
    const onDeck = Math.abs(p.y - top) < 1 && adx < CO.muW / 2 + P.bodyHalfW;
    const onLip = Math.abs(p.y - (room.floorY - CO.lipH)) < 1 && adx > CO.muW / 2 - P.bodyHalfW && adx < CO.muW / 2 + CO.lipW + P.bodyHalfW;
    const riding = p.onGround && (onDeck || onLip);
    const x0 = p.x;
    mu.step(room, p, this.mites);
    if (riding) p.x += mu.x - mu.px;
    // Batch 115: in the air in front of its dash, held over the front lip (carried, not hit).
    else if (mu.carrying(p, room.floorY)) p.x = mu.lipX();
    // Playtest fix (floor): the ride, the carry and the suction stop at the lane's ends (they
    // used to put him inside the shut gate or the table leg).
    if (p.x !== x0) p.x = mu.inLane(p.x, room);
    // Batch 30: a Compress slam landing on Mu's top clogs a Max Suction.
    if (p.slamLanded && riding) mu.clog();
    if (mu.line !== null) {
      if (this.onMuLine !== null) this.onMuLine(mu.line);
      mu.line = null;
    }
    // Batch 51: from phase 4 a dock pause sends a Roach Sentinel out beside the dock.
    if (mu.on && mu.phase >= this.roachPhase() && mu.state === MuMove.Dock && mu.t === 1 && this.roaches.pool.count < this.roachCap() && this.muRoaches()) {
      let side = p.x < mu.x ? -1 : 1;
      // Batch 115: on the side with room for it (the giant Mu fills most of its lane).
      const off = CONFIG.coldOpen.muW / 2 + CONFIG.coldOpen.lipW + RO.halfW + 8;
      if (mu.x + side * off + RO.halfW > room.w) side = -1;
      if (this.roaches.spawnAt(mu.x + side * off, room.floorY, side) !== null) {
        mu.sentinels++;
        if (this.onMuLine !== null) this.onMuLine('mu.sentinel');
      }
    }
    if (mu.overheated && this.roaches.pool.count > 0) this.roaches.pool.releaseAll();
    const w = mu.contact(p, room.floorY);
    p.cause = Cause.Mu;
    // Batch 117a (the Knight's Way): a shield charge facing Mu's front blocks its dash or braces
    // against its suction.
    // Batch 120b: a cord-fed heavy dash goes through the shield (CONFIG.knight.muBlockHeavy).
    const blockable = CONFIG.knight.muBlockHeavy || mu.state !== MuMove.Dash || w <= CONFIG.mu.dashWisps;
    if (w > 0 && blockable && CONFIG.knight.muBlockOn && p.weapon === Weapon.Shield && p.dashT > 0 && p.slashFacing === -mu.dir && mu.shieldBlock(room)) {
      this.blocks++;
      this.sfx.play(S.feltPuff);
      p.dashCool = Math.max(p.dashCool, Math.round(CONFIG.knight.muBlockCoolS * HZ));
      if (CONFIG.knight.muBlockKnock > 0) {
        // The shock ends his charge (the charge sets his speed while it lasts).
        p.dashT = 0;
        p.vx = (p.x < mu.x ? -1 : 1) * CONFIG.player.hurtVx * CONFIG.knight.muBlockKnock;
        p.vy = CONFIG.player.hurtVy;
        p.onGround = false;
      }
    } else if (w > 0) {
      // Batch 121: a shield charge into a heavy dash it could not stop (the prey line's cue).
      if (!blockable && p.weapon === Weapon.Shield && p.dashT > 0 && p.slashFacing === -mu.dir) mu.shieldBreaks++;
      p.hurt(w, mu.x);
      mu.noteHit();
    }
    else {
      const sx = mu.shoveX(p, room.floorY);
      // Batch 32: never past the room's walls (a shove at R7's wall pinned him in it, under
      // Mu's top). With no room on his side he is squeezed up onto its top, where nothing hurts.
      if (sx === sx && !this.inSolid(sx, p.y - 1)) {
        p.x = sx;
        p.clampToRoom(room);
        if (p.x !== sx) {
          p.y = room.floorY - CONFIG.coldOpen.muH;
          p.vy = 0;
          p.onGround = true;
        }
      }
    }
    this.lipSqueeze();
    // Batch 45: a Spot Clean ring (grit: a projectile hit).
    const rw = mu.ringAt(p, room.floorY);
    if (rw > 0 && p.iframes === 0 && p.shotHit(rw, mu.x)) mu.ringHits++;
    const g = mu.gritAt(p);
    if (g >= 0) {
      const o = mu.grit.active[g]!;
      mu.grit.release(o);
      mu.noteHit();
      if (!this.blocked(o.x - p.x)) p.shotHit(this.mu.gritW, o.x);
    }
    if (mu.overheated && this.gains[Gain.MuDone] === 0) {
      this.winSteps = this.playSteps;
      this.winDeaths = this.deathsTotal;
      this.winOther = this.usedOther;
      this.gain(Gain.MuDone);
    }
    if (mu.overheated && !mu.on && !this.endingBegun) {
      this.endingBegun = true;
      this.ending.begin(room, mu.x);
    }
  }

  // Playtest fix (floor): a bumper lip driven into him with no room for his body between it and
  // the gate or the leg squeezes him up onto the lip (as batch 32 does on the deck). It used to
  // push him sideways into the gate, whose underside then put him below the floor. With room
  // there, one caught between the lip and Mu's body comes out on the lip's outer side (its inner
  // side is the body, which shoved him back into the lip every step).
  private lipSqueeze(): void {
    const p = this.player;
    const mu = this.mu;
    const s = this.room.solids;
    const hw = P.bodyHalfW;
    for (let k = 1; k <= 2; k++) {
      const i = (this.room.muTopSolid + k) * 4;
      const l = s[i]!;
      const r = l + s[i + 2]!;
      const top = s[i + 1]!;
      if (p.x + hw <= l || p.x - hw >= r || p.y <= top || p.y - p.bodyH >= top + s[i + 3]!) continue;
      const out = k === 1 ? l - hw : r + hw;
      if (mu.inLane(out, this.room) === out) {
        if (p.x < (l + r) / 2 !== (k === 1)) p.x = out;
        continue;
      }
      p.y = top;
      p.vy = 0;
      p.onGround = true;
    }
  }

  // The ending runs over the room; once he stays in the light it holds him still. Its end
  // screen hands back to the hub's nest with the world open (decision 77).
  private stepEnding(input: Input): void {
    const e = this.ending;
    const was = e.state;
    e.step(this.room, this.player, input, this.sfx);
    if (e.line !== null) {
      if (this.onNarrate !== null) this.onNarrate(e.line);
      e.line = null;
    }
    if (was === EndState.Prompt && e.state === EndState.Light) {
      const won = this.winSteps >= 0;
      e.setStats((won ? this.winSteps : this.playSteps) / HZ, won ? this.winDeaths : this.deathsTotal, !(won ? this.winOther : this.usedOther), this.gains[Gain.Skip] === 1);
    }
    const k = this.reduceMotion ? 0 : e.shake();
    this.shakeX = k > 0 ? (this.playSteps & 1 ? k : -k) : this.shakeX;
    if (e.locksPlayer()) {
      this.player.vx = 0;
      this.cam.follow(this.player.x, this.player.y - 40, 0);
    }
    // Playtest fix (window): seen, and saved, once its screen is up: quitting there is no replay.
    if (was === EndState.Fade && e.state === EndState.Screen) this.gain(Gain.EndingSeen);
    if (was === EndState.Screen && e.state === EndState.Off) {
      this.endingBegun = false;
      this.enterAtNest(HUB.id);
    }
  }

  // The habit Mu names at the start of the fight (decision 114), from this run's play.
  private habitKey(): StringKey {
    const p = this.player;
    if (p.wallJumps >= CONFIG.muHabit.wallJumps) return 'mu.habitWall';
    if (p.drifts >= CONFIG.muHabit.drifts) return 'mu.habitDrift';
    if (p.weapon === Weapon.Lens) return 'mu.habitLens';
    if (p.weapon === Weapon.Shield) return 'mu.habitShield';
    if (p.weapon === Weapon.Pin) return 'mu.habitPin';
    return 'mu.habitNeedle';
  }

  // The Matriarch's Shake drops mites around her (the fight's mote source, decision 71).
  private shakeMites(): void {
    const n = this.hairballs.shakeDrop;
    for (let i = 0; i < n; i++) {
      const x = this.hairballs.shakeX + (i - (n - 1) / 2) * CONFIG.den.shakeSpreadPx;
      this.mites.spawnAt(x, this.room.floorY, i % 2 === 0 ? -1 : 1);
    }
  }

  // The Matriarch beaten: Static Cling at once; the Thimble Shield when picked up.
  private denGains(): void {
    if (this.den.wonNow) {
      this.den.wonNow = false;
      this.gain(Gain.MatriarchDone);
      this.gain(Gain.Cling);
      this.arena.showCard('card.cling');
    }
    if (this.den.shieldNow) {
      this.den.shieldNow = false;
      this.gain(Gain.Shield);
      this.arena.showCard('card.shield', 'card.swapHint');
    }
  }

  private narrate(input: Input): void {
    let on = input.moveX !== 0;
    for (let a = 0; a < input.held.length && !on; a++) on = input.held[a] === 1;
    const k = this.narration.step(this, on, this.narrateOk);
    if (k !== null && this.onNarrate !== null) this.onNarrate(k);
  }

  // The field guide's first sightings (batch 22): the nearest creature of each kind in view.
  private sightings(): void {
    const p = this.player;
    const d = CONFIG.doc.cardSeePx;
    const fy = this.room.floorY;
    const ms = this.mites.pool.active;
    for (let i = 0; i < this.mites.pool.count; i++) {
      if (Math.abs(ms[i]!.x - p.x) < d) {
        this.doc.sight(Species.Mite, ms[i]!.x, ms[i]!.y);
        break;
      }
    }
    const hb = this.hairballs.pool.active;
    for (let i = 0; i < this.hairballs.pool.count; i++) {
      const o = hb[i]!;
      if (Math.abs(o.x - p.x) >= d) continue;
      this.doc.sight(o.kind === Kind.Elite ? Species.Elite : o.kind === Kind.Matriarch ? Species.Matriarch : Species.Hairball, o.x, o.y);
      break;
    }
    // Batch 146: Mu's turret reaches up near the card; the card keeps clear of it.
    if (this.mu.on) {
      const tx = this.mu.x + this.mu.dir * CONFIG.coldOpen.turretOffPx;
      this.doc.sight(Species.Mu, this.mu.x, fy, tx - CONFIG.coldOpen.turretHalfW, tx + CONFIG.coldOpen.turretHalfW, fy - CONFIG.coldOpen.muH - CONFIG.coldOpen.turretH);
    }
    // Batch 94: the T2/T3 creatures, beside their first-sight narrator lines (narration.ts).
    const fa = this.fish.pool.active;
    for (let i = 0; i < this.fish.pool.count; i++) {
      if (Math.abs(fa[i]!.x - p.x) < d) {
        this.doc.sight(Species.Fish, fa[i]!.x, fa[i]!.y);
        break;
      }
    }
    const la = this.fleas.pool.active;
    for (let i = 0; i < this.fleas.pool.count; i++) {
      if (Math.abs(la[i]!.x - p.x) < d) {
        this.doc.sight(Species.Flea, la[i]!.x, la[i]!.y);
        break;
      }
    }
    const ra = this.roaches.pool.active;
    for (let i = 0; i < this.roaches.pool.count; i++) {
      if (Math.abs(ra[i]!.x - p.x) < d) {
        this.doc.sight(Species.Roach, ra[i]!.x, ra[i]!.y);
        break;
      }
    }
    if (this.prism.fightOn) this.doc.sight(Species.Prism, this.prism.x, fy);
    if (this.warden.fightOn) {
      const m = this.warden.members;
      this.doc.sight(Species.Warden, m[0]!.x, fy);
      this.doc.sight(Species.Larva, m[1]!.x, fy);
    }
  }

  // R4's boss set (batch 20): a live strike reaching the core hurts (the Thimble Shield
  // blocks it like any hit from the front).
  private wardenStrikes(): void {
    const p = this.player;
    if (!this.warden.fightOn || p.iframes > 0) return;
    const w = this.warden.strikeHit(p.x, p.coreY(), P.coreR, this.room.floorY);
    if (w === 0) return;
    const fx = this.warden.liveX();
    if (this.blocked(fx - p.x)) return;
    p.cause = Cause.Boss;
    p.hurt(w, fx);
  }

  // Rogue 2-piece (GDD 6): extra needle-hits for a melee hit on a back (0 for bolts or none).
  private critFor(bolt: boolean): number {
    return bolt ? 0 : this.player.critBonus;
  }

  // Needle-hits for a hit on a target at tx facing tdir: a back is turned to him when the
  // target faces the same way as the line from him to it.
  private critN(n: number, bolt: boolean, tx: number, tdir: number): number {
    const c = this.critFor(bolt);
    if (c === 0 || (tx - this.player.x) * tdir <= 0) return n;
    this.crits++;
    return n + c;
  }

  private wardenHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    const wd = this.warden;
    const curls = wd.curls;
    const before = wd.crits;
    if (wd.hitBox(b, id, n, this.room.floorY, this.critFor(bolt), this.player.x) === 0) return false;
    this.crits += wd.crits - before;
    const y = this.room.floorY - CONFIG.warden.larvaH;
    const x = b[0]! + b[2]! / 2;
    this.fleckBurst(x, y);
    this.paid(bolt, n, x, y);
    // A curled larva drops motes (the fight's Dust; the Warden, a boss, sheds none).
    if (wd.curls !== curls) this.dropMotes(wd.curlX, this.room.floorY, CONFIG.warden.larvaMotes);
    return true;
  }

  // The Warden crumbled: the gate opens and Clump Compress is his at once (batch 26). The
  // Safety Pin comes with the Rogue gear (batch 27).
  private wardenGains(): void {
    if (!this.warden.wonNow) return;
    this.warden.wonNow = false;
    this.wardenWins++;
    this.warden.openGate(this.room);
    this.gain(Gain.WardenDone);
    this.gain(Gain.Compress);
    this.arena.showCard('card.compress');
    // It lays down the Safety Pin where it crumbled (batch 27).
    if (this.gains[Gain.Pin] === 0) this.pinX = this.warden.members[0]!.x;
  }

  // Batch 41: the Prism's light (the Sweep's hot spot on the floor, the Split's beams).
  private prismLight(): void {
    const p = this.player;
    if (!this.prism.fightOn || p.iframes > 0) return;
    const w = this.prism.lightHit(p.x, p.coreY(), P.coreR, p.onGround);
    if (w === 0) return;
    p.cause = Cause.Boss;
    p.hurt(w, this.prism.x);
  }

  private prismHits(b: Float32Array, id: number, n: number, bolt: boolean): boolean {
    const nn = this.critN(n, bolt, this.prism.x, this.player.x > this.prism.x ? -1 : 1);
    if (this.prism.hitBox(b, id, nn) === 0) return false;
    const y = this.room.floorY - CONFIG.prism.h / 2;
    this.fleckBurst(this.prism.x, y);
    this.paid(bolt, nn, this.prism.x, y, S.glassClink);
    return true;
  }

  // Batch 41: the Prism shattered: both gates open and Draft Dash is his at once (GDD 7).
  private prismGains(): void {
    if (!this.prism.wonNow) return;
    this.prism.wonNow = false;
    this.prism.openGates(this.room);
    this.gain(Gain.PrismDone);
    this.gain(Gain.Dash);
    this.arena.showCard('card.dash');
    // It lays down the Copper Wire where it shattered (owner, 2026-12-09; batch 42).
    if (this.gains[Gain.Wire] === 0) this.wireX = this.prism.x;
  }

  // The Copper Wire picked up: owned and in hand at once, as the Pin is (batch 42).
  private wirePick(): void {
    if (this.wireX < 0) return;
    const p = this.player;
    const r = CONFIG.knight.pickPx;
    if (Math.abs(p.x - this.wireX) > r || Math.abs(p.y - this.room.floorY) > r) return;
    this.wireX = -1;
    this.gain(Gain.Wire);
    this.sfx.play(S.chirpHappy);
    this.setWeapon(Weapon.Wire);
  }

  // Focus beam (batch 44): a piercing beam straight ahead at core height, beamHits on all it
  // crosses (one new hit id, so the needle rule hits each once).
  // Batch 117c: true while the Focus beam's box is being hit-tested (Mu's turret cooks).
  private beaming = false;
  private focusBeam(): void {
    const p = this.player;
    if (!p.beamPending) return;
    p.beamPending = false;
    const AR = CONFIG.archer;
    const b = this.beamBox;
    const cy = p.coreY();
    b[0] = p.facing > 0 ? p.x : p.x - AR.beamPx;
    b[1] = cy - AR.beamH / 2;
    b[2] = AR.beamPx;
    b[3] = AR.beamH;
    this.beaming = true;
    this.boxHits(b, ++this.arcIds, AR.beamHits, false);
    this.beaming = false;
    this.beamShowT = Math.round(AR.beamShowS * HZ);
    this.beamX = b[0];
    this.beamY = b[1];
  }

  // Chain arc (batch 42): the spark jumps to the nearest enemies in range, each taking
  // arcHits needle-hits (one new hit id); Mu too (the Mage counter: short-circuits it).
  private chainArc(): void {
    const p = this.player;
    if (!p.arcPending) return;
    p.arcPending = false;
    const MG = CONFIG.mage;
    const id = ++this.arcIds;
    let left = MG.arcTargets;
    const b = this.arcBox;
    const ms = this.mites.pool.active;
    for (let i = this.mites.pool.count - 1; i >= 0 && left > 0; i--) {
      const m = ms[i]!;
      if (Math.abs(m.x - p.x) > MG.arcRangePx) continue;
      b[0] = m.x - 2; b[1] = m.y - M.h; b[2] = 4; b[3] = M.h;
      // A target counts once it carries the arc's hit id or died of it (a pooled kill is
      // reset, and the hit helpers report bolts only).
      const k0 = this.kills;
      this.miteHits(b, id, MG.arcHits, false);
      if (m.hitBy === id || this.kills !== k0) left--;
    }
    const fs = this.fish.pool.active;
    for (let i = this.fish.pool.count - 1; i >= 0 && left > 0; i--) {
      const f = fs[i]!;
      if (Math.abs(f.x - p.x) > MG.arcRangePx) continue;
      // A spark has no front: it lands on a Silverfish from any side.
      f.state = FState.Rest;
      b[0] = f.x - 2; b[1] = f.y - SF.h; b[2] = 4; b[3] = SF.h;
      const k1 = this.kills;
      this.fishHits(b, id, MG.arcHits, false);
      if (f.hitBy === id || this.kills !== k1) left--;
    }
    const hb = this.hairballs.pool.active;
    for (let i = this.hairballs.pool.count - 1; i >= 0 && left > 0; i--) {
      const o = hb[i]!;
      if (Math.abs(o.x - p.x) > MG.arcRangePx) continue;
      b[0] = o.x - 2; b[1] = o.y - o.r; b[2] = 4; b[3] = 4;
      const k2 = this.hairballKills;
      this.hairballHits(b, id, MG.arcHits, false);
      if (o.hitBy === id || this.hairballKills !== k2) left--;
    }
    if (left > 0 && this.prism.fightOn && Math.abs(this.prism.x - p.x) <= MG.arcRangePx) {
      b[0] = this.prism.x - 2; b[1] = this.room.floorY - 20; b[2] = 4; b[3] = 4;
      if (this.prismHits(b, id, MG.arcHits, false)) left--;
    }
    if (left > 0 && this.mu.on && Math.abs(this.mu.x - p.x) <= MG.arcRangePx + CONFIG.coldOpen.muW / 2) {
      b[0] = this.mu.x - 2; b[1] = this.room.floorY - 20; b[2] = 4; b[3] = 4;
      if (this.mu.hitBox(b, id, MG.arcHits, this.room.floorY, 0, p.x, HitKind.Arc)) {
        this.paid(false, MG.arcHits, this.mu.x, this.room.floorY - CONFIG.coldOpen.muH, S.muClank);
        left--;
      }
    }
  }

  // The Safety Pin picked up: owned and in hand at once, as the Lens is (batch 27).
  private pinPick(): void {
    if (this.pinX < 0) return;
    const p = this.player;
    const r = CONFIG.knight.pickPx;
    if (Math.abs(p.x - this.pinX) > r || Math.abs(p.y - this.room.floorY) > r) return;
    this.pinX = -1;
    this.gain(Gain.Pin);
    this.sfx.play(S.chirpHappy);
    this.setWeapon(Weapon.Pin);
  }

  // Doors (batch 13): standing in one and pressing Up goes through, if it is open.
  // Cracks (batch 28): a pellet in a crack goes through at once, no Up; a crack Mu's lock
  // still holds beeps once per visit. Anyone else does not see a crack as a door.
  private doors(input: Input): void {
    const p = this.player;
    // Batch 55: the duct grille, entered by touching it in the air (the skip to Mu).
    const v = this.room.vent;
    if (v !== undefined && !p.onGround && p.x > v[0]! && p.x < v[0]! + v[2]! && p.y - p.bodyH < v[1]! + v[3]!) {
      this.ventsUsed++;
      this.sfx.play(S.crackSqueeze);
      this.startFade(ROOMS[v[4]!]!, v[5]!, false, v[6]!);
      return;
    }
    this.nearDoor = p.onGround ? doorAt(this.room, p.x, p.y) : -1;
    this.labelDoor = this.nearDoor;
    if (this.nearDoor < 0) {
      this.crackBeeped = false;
      return;
    }
    const d = this.room.doors;
    const i = this.nearDoor;
    const crack = isCrack(d[i + 7]!);
    if (crack && !p.compressed) {
      this.nearDoor = -1;
      return;
    }
    if (!crack && input.pressed[A.Up] === 0) return;
    if (!doorOpen(this.room, i, this.gains[Gain.CableA] === 1, this.arena.cableCut, this.cordsDoorOpen())) {
      if (!crack || !this.crackBeeped) this.sfx.play(S.muBeep);
      this.crackBeeped = crack;
      return;
    }
    this.doorsUsed++;
    if (crack) {
      this.cracksUsed++;
      this.sfx.play(S.crackSqueeze);
    }
    const to = ROOMS[d[i + 4]!]!;
    this.startFade(to, d[i + 5]!, false, d[i + 6]!);
  }

  // At a nest: Down opens the loadout panel; Ability swaps the weapon; moving, Jump or
  // Slash stands up. In the panel: Up and Down choose, Jump toggles, Slash closes.
  private restInput(input: Input): void {
    const p = this.player;
    const g = this.gear;
    if (g.open) {
      if (input.pressed[A.Down] && g.cursor < g.rowCount - 1) g.cursor++;
      else if (input.pressed[A.Up] && g.cursor > 0) g.cursor--;
      else if (input.pressed[A.Slash]) g.open = false;
      else if (input.pressed[A.Jump]) {
        const item = g.rows[g.cursor]!;
        if (item < 0) this.setWeapon(this.nextWeapon());
        else if (g.toggle(item)) this.loadoutChanged();
        g.refresh(this.gains);
      }
      return;
    }
    if (input.pressed[A.Down]) g.openPanel(this.gains);
    else if (input.moveX !== 0 || input.pressed[A.Jump] || input.pressed[A.Slash]) p.stand();
    else if (input.pressed[A.Ability] && this.nextWeapon() !== p.weapon) this.setWeapon(this.nextWeapon());
  }

  // The next owned weapon after the one in hand: Needle, Lens, Thimble Shield, Safety Pin.
  private nextWeapon(): number {
    for (let k = 1; k <= WEAPONS; k++) {
      const w = (this.player.weapon + k) % WEAPONS;
      if (this.owns(w)) return w;
    }
    return this.player.weapon;
  }

  // A move on the Ability button is owned (decision 50): a weapon with a move, or Compress.
  // The Thimble Shield alone counts too (before batch 27 only the Lens did).
  abilityOwned(): boolean {
    return this.arena.lensOwned || this.gains[Gain.Shield] === 1 || this.gains[Gain.Pin] === 1 || this.gains[Gain.Wire] === 1 || this.player.compress;
  }

  owns(w: number): boolean {
    return w === Weapon.Needle || (w === Weapon.Lens && this.arena.lensOwned) || (w === Weapon.Shield && this.gains[Gain.Shield] === 1) || (w === Weapon.Pin && this.gains[Gain.Pin] === 1) || (w === Weapon.Wire && this.gains[Gain.Wire] === 1);
  }

  // Armor, the Cloak, the trinkets and the 2-piece bonuses follow what is worn and held
  // (GDD 4, 6). Rogue: 2 pieces crit a back; all 5 unlock the Pin Flurry.
  applyLoadout(): void {
    const g = this.gear;
    const kn = CONFIG.knight;
    const R = CONFIG.rogue;
    const pieces = g.knightPieces(this.gains, this.player.weapon === Weapon.Shield);
    this.player.setArmor(g.armor(this.gains), pieces >= 2 ? kn.twoPieceKnock : 1);
    const rogue = g.pieces(Way.Rogue, this.gains, this.player.weapon === Weapon.Pin);
    const crit = rogue >= 2 ? R.critHits + (g.wearing(ITEM_SHAVING, this.gains) ? R.shavingCritHits : 0) : 0;
    this.player.setRogue(rogue >= 5, g.wearing(ITEM_CLOAK, this.gains), crit, g.wearing(ITEM_WATCH, this.gains), g.wearing(ITEM_DRYER, this.gains));
    // Batch 42, the Static Mage: 2-piece Static x2, Capacitor Battery x1.5 (multiplied).
    const MG = CONFIG.mage;
    const mage = g.pieces(Way.Mage, this.gains, this.player.weapon === Weapon.Wire);
    const sk = (mage >= 2 ? MG.twoPieceK : 1) * (g.wearing(ITEM_BATTERY, this.gains) ? MG.batteryK : 1);
    this.player.setMage(mage >= 5, g.wearing(ITEM_ROBE, this.gains), sk, g.wearing(ITEM_BALLOON, this.gains), g.wearing(ITEM_RUBBER, this.gains));
    // Batch 44, the Lens Archer: drain factors multiply; 2-piece pips twice as fast.
    const AR = CONFIG.archer;
    const archer = g.pieces(Way.Archer, this.gains, this.player.weapon === Weapon.Lens);
    const gog = g.wearing(ITEM_GOGGLES, this.gains);
    const dk = (gog ? AR.gogglesDrainK : 1) * (g.wearing(ITEM_FOIL, this.gains) ? AR.foilDrainK : 1);
    this.player.setArcher(archer >= 5, gog, g.wearing(ITEM_SPOON, this.gains), g.wearing(ITEM_GLOWSTAR, this.gains), dk, archer >= 2 ? AR.twoPieceK : 1);
  }

  private loadoutChanged(): void {
    this.applyLoadout();
    if (this.onLoadout !== null) this.onLoadout();
  }

  // Dust caches on detours (decision 94): touched or slashed, they burst into motes.
  private caches(): void {
    const c = this.room.caches;
    const p = this.player;
    const r = CONFIG.progress.cacheR + P.bodyHalfW;
    for (let i = 0; i < c.length; i += 3) {
      const id = c[i + 2]!;
      if (this.gains[id] === 1) continue;
      if (Math.abs(p.x - c[i]!) > r || Math.abs(p.y - c[i + 1]!) > r + CONFIG.progress.cacheR) continue;
      this.gain(id);
      this.cachesTaken++;
      this.dropMotes(c[i]!, c[i + 1]! - CONFIG.progress.cacheR, CONFIG.progress.cacheMotes);
      this.sfx.play(S.feltPuff);
    }
  }

  // Stuck hints (decision 101) and the mid-game glimpse (decision 110), both offstage Mu.
  private progress(): void {
    const a = this.gains[Gain.CableA] === 1;
    const b = this.arena.cableCut;
    this.stuckT++;
    const fighting = this.arena.fightOn || this.den.fightOn || this.warden.fightOn || this.prism.fightOn || this.mu.on;
    if (this.stuckT >= this.stuckSteps && !fighting && !(a && b)) {
      this.stuckT = 0;
      this.hints++;
      if (this.onMuLine !== null) this.onMuLine(b ? 'mu.hintA' : 'mu.hintB');
    }
    if (this.glimpseT > 0) this.glimpseT--;
    if (this.room.hubArt && (a || b) && this.gains[Gain.Glimpse] === 0 && this.glimpseT < 0) {
      this.glimpseT = this.glimpseSteps;
      this.gain(Gain.Glimpse);
      if (this.onMuLine !== null) this.onMuLine('mu.glimpse');
    }
    if (this.glimpseT === 0) this.glimpseT = -1;
  }

  // Knight pieces lying in the room: walked into, taken, worn if they fit, saved.
  private items(): void {
    const it = this.room.items;
    const p = this.player;
    const r = CONFIG.knight.pickPx;
    for (let i = 0; i < it.length; i += 3) {
      const id = it[i + 2]!;
      if (this.gains[id] === 1) continue;
      if (Math.abs(p.x - it[i]!) > r || Math.abs(p.y - it[i + 1]!) > r) continue;
      this.gain(id);
      this.itemsTaken++;
      const item = itemOfGain(id);
      this.gear.autoWear(item);
      this.arena.showCard(ITEM_CARDS[item]!);
      this.sfx.play(S.chirpHappy);
      this.loadoutChanged();
    }
  }

  private exits(): void {
    const p = this.player;
    const r = this.room;
    if (r.exitL >= 0 && p.x <= 0) {
      const to = ROOMS[r.exitL]!;
      this.startFade(to, to.w - 40, false);
    } else if (r.exitR >= 0 && p.x >= r.w) {
      this.startFade(ROOMS[r.exitR]!, 40, false);
    }
  }

  private stepMotes(): void {
    const a = this.motes.active;
    const p = this.player;
    const cy = p.coreY();
    const reach = W.motePickupPx;
    const s = this.room.solids;
    for (let i = this.motes.count - 1; i >= 0; i--) {
      const o = a[i]!;
      o.px = o.x;
      o.py = o.y;
      o.life--;
      o.vy += P.gravity * 0.7;
      o.vx *= 0.97;
      o.x += o.vx;
      const oy = o.y;
      o.y += o.vy;
      for (let k = 0; k < s.length; k += 4) {
        if (o.x < s[k]! || o.x > s[k]! + s[k + 2]!) continue;
        if (oy <= s[k + 1]! && o.y > s[k + 1]!) {
          o.y = s[k + 1]!;
          o.vy = -o.vy * 0.3;
          o.vx *= 0.6;
        }
      }
      const dx = o.x - p.x;
      const dy = o.y - cy;
      if (p.state === PState.Play && dx * dx + dy * dy < reach * reach) {
        p.addMote();
        this.motesTaken++;
        this.sfx.play(S.moteTick);
        this.motes.release(o);
      } else if (o.life <= 0) {
        this.motes.release(o);
      }
    }
  }

  private fleckBurst(x: number, y: number): void {
    for (let k = 0; k < W.flecksPerHit; k++) {
      const f = this.flecks.acquire();
      if (f === null) return;
      f.x = x;
      f.y = y;
      f.px = x;
      f.py = y;
      f.vx = (this.rand() - 0.5) * 7;
      f.vy = -this.rand() * 5;
      f.life = 14 + ((this.rand() * 8) | 0);
    }
  }

  private stepFlecks(): void {
    const a = this.flecks.active;
    for (let i = this.flecks.count - 1; i >= 0; i--) {
      const f = a[i]!;
      f.px = f.x;
      f.py = f.y;
      f.x += f.vx;
      f.y += f.vy;
      f.vy += 0.35;
      f.life--;
      if (f.life <= 0) this.flecks.release(f);
    }
  }

  // Deterministic, so the unit tests and bots repeat.
  private rand(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  // Batch 141: the view's width changed (load, resize): the camera shows that much of the room.
  setViewW(w: number): void {
    this.cam.setViewW(w);
    this.cam.setRoom(this.room.w, this.room.h);
    this.cam.setViewW(w);
  }

  // touch: hints name the touch buttons (follows the input used). bigText: the larger goal line
  // and boss name for a phone's small picture (belongs to the screen, fixed at load).
  draw(ctx: CanvasRenderingContext2D, alpha: number, scale: number, touch: boolean, bigText: boolean = touch): number {
    const V = CONFIG.view;
    const room = this.room;
    const p = this.player;
    let calls = 0;
    const dsec = this.drawMs;
    let dt0 = performance.now();
    let dt1 = dt0;
    const cx = Math.round((this.cam.viewX(alpha) + this.shakeX) * scale) / scale;
    const cy = Math.round((this.cam.viewY(alpha) + this.shakeY) * scale) / scale;
    ctx.setTransform(scale, 0, 0, scale, -cx * scale, -cy * scale);
    ctx.fillStyle = room.hubArt ? CONFIG.coldOpen.colBack : W.colCarpetBack;
    ctx.fillRect(cx, cy, VS.w, V.height);
    calls++;
    const felt = this.art !== null && this.art.roomReady(room);
    // Batch 106: the felt hub replaces the box backdrop when baked (its moving plugs drawn live).
    if (room.hubArt && !felt) calls += drawHubBack(ctx, room.floorY, room.w, room.h, this.arena.cableCut, this.cordsCutMask());
    if (felt) calls += this.art!.drawRoom(ctx, room, cx);
    if (room.hubArt && felt) calls += drawHubLive(ctx, this.art!, room.floorY, room.w, this.arena.cableCut, this.cordsCutMask());
    calls += this.drawRoom(ctx, felt);
    calls += drawFeatures(ctx, room, this.bobT, this.gains[Gain.CableA] === 1, this.arena.cableCut, this.nearDoor, room.cordGain !== undefined && this.gains[room.cordGain] === 1, this.cordsDoorOpen(), this.art);
    if (W.liftAirOn) calls += this.drawLiftAir(ctx);
    calls += this.traps.draw(ctx, room, this.art, this.reduceMotion);
    calls += this.arena.draw(ctx, room, this.art);
    calls += this.den.draw(ctx, room, this.art);
    calls += this.warden.draw(ctx, room, this.art);
    calls += this.prism.draw(ctx, room, this.art, this.reduceMotion);
    calls += this.drawItems(ctx);
    calls += this.drawCaches(ctx);
    calls += this.mu.draw(ctx, room, alpha, this.art, this.reduceMotion, this.familyFreed());
    calls += this.ending.draw(ctx, room, this.art);
    // Batch 151: while a shout is up, only its big word shows over him.
    calls += this.shoutT > 0 ? this.drawShout(ctx) : this.drawGlyphs(ctx, touch);
    calls += this.drawMites(ctx, alpha);
    calls += this.drawFish(ctx, alpha);
    calls += this.drawFleas(ctx, alpha);
    calls += this.drawRoaches(ctx, alpha);
    calls += this.drawHairballs(ctx, alpha);
    calls += this.drawBits(ctx, alpha);
    calls += this.drawRemnant(ctx);
    calls += this.drawBolts(ctx, alpha);
    calls += this.drawPlayer(ctx, alpha);
    calls += this.drawBarrier(ctx, alpha);
    calls += this.drawBursts(ctx);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    dt1 = performance.now();
    dsec[0]! += dt1 - dt0;
    dt0 = dt1;
    if (this.art !== null) calls += this.art.drawFinish(ctx);
    dt1 = performance.now();
    dsec[1]! += dt1 - dt0;
    dt0 = dt1;
    this.doc.cardWait = this.arena.cardT > 0;
    calls += this.doc.draw(ctx, cx, cy, bigText);
    dt1 = performance.now();
    dsec[2]! += dt1 - dt0;
    dt0 = dt1;
    calls += this.drawHud(ctx);
    calls += this.drawGear(ctx);
    calls += this.arena.drawCard(ctx, touch, bigText);
    calls += this.gear.draw(ctx, p.weapon, touch);
    calls += this.drawStatic(ctx);
    if (room.muGateX >= 0 && !this.ending.active()) calls += this.mu.drawHud(ctx, this.art);
    // Batch 150: a boss's health bar; out of fights, the goal line.
    const bossOn = W.bossBarOn && this.bossHealth() >= 0;
    if (bossOn) calls += this.drawBossBar(ctx, bigText);
    else if (W.goalLineOn && (room.muGateX < 0 ? !this.ending.active() : this.ending.state === EndState.Prompt)) calls += this.drawGoalLine(ctx, bigText);
    calls += this.ending.drawScreen(ctx, touch);
    calls += this.doc.drawChapter(ctx);
    dsec[3]! += performance.now() - dt0;
    let fade = 0;
    if (this.fadeT >= 0) fade = this.fadeT < this.fadeSteps ? this.fadeT / this.fadeSteps : 2 - this.fadeT / this.fadeSteps;
    else if (p.state === PState.Hazard) fade = Math.min(1, p.stateT / p.hazardSteps) * 0.85;
    else if (p.state === PState.Dead) fade = Math.min(1, p.stateT / p.deathSteps);
    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = W.colFade;
      ctx.fillRect(0, 0, VS.w, V.height);
      ctx.globalAlpha = 1;
      calls++;
    }
    return calls;
  }

  private drawRoom(ctx: CanvasRenderingContext2D, felt: boolean): number {
    const room = this.room;
    let calls = 0;
    const sb = room.sunbeams;
    if (sb.length > 0 && !felt) {
      ctx.fillStyle = L.colSun;
      for (let i = 0; i < sb.length; i += 2) ctx.fillRect(sb[i]!, 0, sb[i + 1]!, room.floorY);
      calls++;
    }
    // Solids the room's own art does not draw (the hub's art draws its floor and radiator).
    const s = room.solids;
    const from = room.artSolids * 4;
    const plug = room.plugSolid * 4;
    // On a felt backdrop the floor is the baked carpet: skip solids that are the floor. On the
    // desk backdrop (batch 62 sample, switch off) the bake draws every solid but the walls
    // that start at the top (the Prism's gate and far wall).
    const fy = room.floorY;
    const top = felt && deskArt(room) ? 1 : fy;
    // Batch 74: a room whose bake draws its fixed solids keeps only the live ones here.
    const baked = felt && bakesSolids(room);
    if (felt && CONFIG.felt.kit.slabOn && this.art!.kit !== null) {
      // Batch 107: felt slabs; Mu's top is collision only (his sprite shows it).
      const id = slabFor(room);
      const mu = room.muTopSolid !== undefined ? room.muTopSolid * 4 : -1;
      for (let i = from; i < s.length; i += 4) {
        // Batch 115: Mu's deck and both lips (three solids) are drawn by its sprite.
        if (i === plug || (mu >= 0 && i >= mu && i <= mu + 8) || s[i + 1]! >= top || (baked && !liveSolid(room, i / 4)) || s[i]! < GATE_OPEN_X + 1) continue;
        // Batch 109: a shut fight gate is the lint curtain (the fights no longer draw boxes).
        if (i === room.gateSolid * 4 && CONFIG.felt.kit.gateOn) calls += this.art!.drawKitTop(ctx, Kit.Gate, s[i]!, s[i + 1]!, s[i + 3]!, s[i + 2]!);
        else calls += this.art!.drawSlab(ctx, id, s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!);
      }
    } else {
      const tones = solidTones(room);
      ctx.fillStyle = felt ? tones[0]! : W.colSolid;
      for (let i = from; i < s.length; i += 4) if (i !== plug && !(felt && s[i + 1]! >= top) && !(baked && !liveSolid(room, i / 4))) ctx.fillRect(s[i]!, s[i + 1]!, s[i + 2]!, s[i + 3]!);
      ctx.fillStyle = felt ? tones[1]! : W.colSolidTop;
      for (let i = from; i < s.length; i += 4) if (i !== plug && !(felt && s[i + 1]! >= top) && !(baked && !liveSolid(room, i / 4))) ctx.fillRect(s[i]!, s[i + 1]!, s[i + 2]!, 4);
      calls += (s.length - from) / 2;
    }
    calls += this.drawWebs(ctx, room);
    // Sticky-tape strips (decision 142: traps get rid of dust): a glossy strip on the floor
    // with dust specks stuck to it, over a pale backlight (readability gate, GDD 11).
    const h = room.hazards;
    const TR = CONFIG.traps;
    for (let i = 0; i < h.length; i += 4) {
      const x0 = h[i]!;
      const y0 = h[i + 1]!;
      const w = h[i + 2]!;
      const hh = h[i + 3]!;
      // Batch 110: the readability gate's pale light as a soft glow over the same rect.
      if (this.art !== null && this.art.kit !== null && CONFIG.felt.kit.fxOn) calls += this.art.drawKitBox(ctx, Kit.Backlight, x0 - 6, y0 - 14, w + 12, hh + 14);
      else {
        ctx.fillStyle = W.colSpikeLight;
        ctx.fillRect(x0 - 6, y0 - 14, w + 12, hh + 14);
      }
      // Batch 88: the felt tape tile end to end over the backlight (the gate's pale light stays).
      if (this.art !== null && this.art.bits !== null) {
        calls += 1 + this.art.drawTape(ctx, x0, y0 + 2, w, hh - 2);
        continue;
      }
      ctx.fillStyle = TR.colStrip;
      ctx.fillRect(x0, y0 + 2, w, hh - 2);
      ctx.fillStyle = TR.colStripEdge;
      ctx.fillRect(x0, y0 + 2, w, 2);
      ctx.fillStyle = TR.colStripSpeck;
      for (let k = 18; k < w; k += 37) ctx.fillRect(x0 + k, y0 + 7 + (k % 5), 3, 3);
      calls += 4;
    }
    if (room.nestX >= 0) {
      const lit = this.player.state === PState.Rest;
      calls += drawNest(ctx, room.nestX, room.floorY, lit, this.art);
    }
    return calls;
  }

  private drawGlyphs(ctx: CanvasRenderingContext2D, touch: boolean): number {
    const p = this.player;
    const g = this.room.glyphs;
    let calls = 0;
    let driftShown = false;
    ctx.font = HINT_FONT;
    ctx.textAlign = 'center';
    for (let i = 0; i < g.length; i++) {
      const gl = g[i]!;
      if (p.used[gl.use] === 1) continue;
      if (Math.abs(p.x - gl.x) > W.glyphRangePx) continue;
      calls += drawPlate(ctx, str(touch ? gl.touchKey : gl.key), gl.x, gl.y);
      if (gl.use === 1) driftShown = true;
    }
    // Batch 141 (owner 2026-12-15, "I see neither save point"): every lint nest wears a name
    // plate from a distance and says what it does in reach. The hub's own first-rest glyph
    // stands in its place until the first rest.
    const nx = this.room.nestX;
    this.nestPlate = 0;
    if (nx >= 0 && p.state === PState.Play && Math.abs(p.x - nx) <= W.nestSeePx && !(this.room.hubArt && p.used[3] === 0)) {
      const near = Math.abs(p.x - nx) <= W.nestReachPx;
      this.nestPlate = near ? 2 : 1;
      calls += drawPlate(ctx, str(near ? (touch ? 'glyph.nestRestTouch' : 'glyph.nestRest') : 'glyph.nest'), nx, this.room.floorY - W.nestPlateY);
    }
    // Batch 149 (owner 2026-12-19: "give hint of where"): at a door, a plate names the room it
    // leads to; a crack too narrow without Clump Compress says so; Mu's shut door counts the
    // power lines cut and points to the pause menu's list.
    const di = this.labelDoor;
    if (di >= 0 && p.state === PState.Play) {
      const d = this.room.doors;
      const text = this.doorPlate(di);
      // Kept inside the room (Mu's door sits at the hub's right edge, where the view stops).
      const hw = (text.length * W.hintCharPx) / 2 + W.hintPadPx + W.doorPlateEdgePx;
      const x = Math.min(Math.max(d[di]! + d[di + 2]! / 2, hw), this.room.w - hw);
      calls += drawPlate(ctx, text, x, d[di + 1]! - W.doorPlateGapPx);
    }
    // Batch 135: the glyphs that follow him stack upward, one plate apart, so two at once
    // (hurt with Static Cling new, say) never print over each other.
    let gy = p.y - W.glyphFollowPx;
    // Batch 144 (owner 2026-12-18): cause: the nest plate and the plates that follow him were
    // placed independently, so "Hold Space in the air" printed over "Lint nest" beside a nest.
    // The follow stack now starts one plate above the nest plate whenever the two would touch.
    if (this.nestPlate > 0) {
      const ny = this.room.floorY - W.nestPlateY;
      if (Math.abs(p.x - nx) < W.nestPlateClearPx && gy > ny - W.glyphStackPx) gy = ny - W.glyphStackPx;
    }
    // Batch 150 (owner 2026-12-23: "line to be cut label when close"): an uncut power line
    // within reach names itself and how to cut it.
    if (p.state === PState.Play && this.nearUncutLine()) {
      calls += drawPlate(ctx, str(touch ? 'glyph.lineTouch' : 'glyph.line'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    // Heavy-attack glyph: after the first full combo, until the first heavy (decision 108).
    if (p.used[5] === 0 && p.finishers > 0 && p.state === PState.Play) {
      calls += drawPlate(ctx, str(touch ? 'glyph.heavyTouch' : 'glyph.heavy'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    // Backflip-shot glyph: with the Lens in hand and a pip, until the first shot.
    if (p.used[4] === 0 && p.weapon === Weapon.Lens && p.pips > 0 && p.state === PState.Play) {
      calls += drawPlate(ctx, str(touch ? 'glyph.shotTouch' : 'glyph.shot'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    // Loadout glyph: resting at a nest with the panel closed.
    if (p.state === PState.Rest && !this.gear.open) {
      calls += drawPlate(ctx, str(touch ? 'glyph.loadoutTouch' : 'glyph.loadout'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    // Batch 147: how to change weapon, resting with a second one owned.
    if (p.state === PState.Rest && !this.gear.open && this.nextWeapon() !== p.weapon) {
      calls += drawPlate(ctx, str(touch ? 'glyph.swapTouch' : 'glyph.swap'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    // Wall-jump glyph: once Static Cling is owned, until the first wall-jump.
    if (p.cling && p.wallJumps === 0 && p.state === PState.Play && !p.onGround) {
      calls += drawPlate(ctx, str(touch ? 'glyph.wallTouch' : 'glyph.wall'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    // Batch 137 (owner playtest 22:21: "no explanation on jump and drift"): in the air, until
    // the first drift, unless the room's own drift glyph is up.
    if (p.used[1] === 0 && !p.onGround && !driftShown && p.state === PState.Play) {
      calls += drawPlate(ctx, str(touch ? 'glyph.driftTouch' : 'glyph.drift'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    // Heal glyph: once hurt with a heal's worth of Dust, until the first heal.
    if (p.used[2] === 0 && p.hurts > 0 && p.dust >= P.healCost && p.state === PState.Play) {
      calls += drawPlate(ctx, str(touch ? 'glyph.healTouch' : 'glyph.heal'), p.x, gy);
      gy -= W.glyphStackPx;
    }
    return calls;
  }

  // Batch 39: Silverfish, box prototype. The tell is a pose on its body: it flattens, widens
  // and its body draws back from him, then one short flash (decision 137).
  private drawFish(ctx: CanvasRenderingContext2D, alpha: number): number {
    const a = this.fish.pool.active;
    const n = this.fish.pool.count;
    const flashS = CONFIG.tells.flashS;
    for (let i = 0; i < n; i++) {
      const f = a[i]!;
      const x = f.px + (f.x - f.px) * alpha;
      const tell = f.state === FState.Tell;
      const sy = tell ? SF.tellSy : 1;
      const sx = tell ? SF.tellSx : 1;
      const dx = tell ? -f.dir * SF.tellBackPx : 0;
      const w = SF.halfW * 2 * sx;
      const h = SF.h * sy;
      const flash = tell && f.t >= this.fish.tellSteps - Math.round(flashS * HZ);
      // Batch 80: the felt silverfish, stretched into the same box (the tell is unchanged).
      if (this.art !== null && this.art.crit !== null) {
        this.art.drawCrit(ctx, flash ? Crit.FishFlash : Crit.Fish, x + dx, f.y, w, h, f.dir);
        continue;
      }
      ctx.fillStyle = flash ? W.colMiteFlash : W.colFish;
      ctx.fillRect(x + dx - w / 2, f.y - h, w, h);
      // The armoured head: a darker plate on its front third.
      ctx.fillStyle = W.colFishHead;
      ctx.fillRect(f.dir > 0 ? x + dx + w / 6 : x + dx - w / 2, f.y - h, w / 3, h);
    }
    return n;
  }

  // Batch 48: Roach Sentinels, box prototype. The tell is a pose on its body: it rears up and
  // its wings spread, then one short flash (decision 137). The slam's gust is the attack
  // itself: streaks along the floor ahead while it blows.
  private drawRoaches(ctx: CanvasRenderingContext2D, alpha: number): number {
    const a = this.roaches.pool.active;
    const n = this.roaches.pool.count;
    const flashS = CONFIG.tells.flashS;
    const tellSteps = this.roaches.tellSteps;
    let calls = 0;
    for (let i = 0; i < n; i++) {
      const o = a[i]!;
      const x = o.px + (o.x - o.px) * alpha;
      const tell = o.state === RState.Tell;
      const reared = tell || o.state === RState.Slam;
      const k = tell ? Math.min(1, o.t / (tellSteps * 0.6)) : reared ? 1 : 0;
      const h = RO.h * (1 + (RO.tellSy - 1) * k);
      const flash0 = tell && o.t >= tellSteps - Math.round(flashS * HZ);
      // Batch 82: the felt roach; the wings spread behind it with the same reach as the box.
      if (this.art !== null && this.art.crit !== null) {
        if (k > 0) calls += this.art.drawCrit(ctx, Crit.RoachWings, x, o.y - h * 0.5, RO.halfW * 2 + RO.wingPx * 2 * k, h * 0.5, o.dir);
        calls += this.art.drawCrit(ctx, flash0 ? Crit.RoachFlash : Crit.Roach, x, o.y, RO.halfW * 2, h, o.dir);
      } else if (k > 0) {
        ctx.fillStyle = RO.colWing;
        ctx.fillRect(x - RO.halfW - RO.wingPx * k, o.y - h, RO.halfW * 2 + RO.wingPx * 2 * k, h * 0.5);
        calls++;
      }
      if (this.art === null || this.art.crit === null) {
        ctx.fillStyle = flash0 ? W.colMiteFlash : RO.colRoach;
        ctx.fillRect(x - RO.halfW, o.y - h, RO.halfW * 2, h);
        // The shell: a darker plate over its front half.
        ctx.fillStyle = RO.colShell;
        ctx.fillRect(o.dir > 0 ? x : x - RO.halfW, o.y - h, RO.halfW, h);
        calls += 2;
      }
      if (o.state === RState.Slam && this.art !== null && this.art.kit !== null && CONFIG.felt.kit.fxOn) {
        // Batch 110: the gust as air wisps in the old streaks' rects.
        const ph = (o.t * 9) % 60;
        for (let s = 0; s < 4; s++) {
          const gx = x + o.dir * (RO.halfW + ph + s * 60);
          calls += this.art.drawKitBox(ctx, Kit.Wisp, o.dir > 0 ? gx : gx - 30, o.y - 20 - s * 22 - 1.5, 30, 6);
        }
      } else if (o.state === RState.Slam) {
        ctx.fillStyle = RO.colGust;
        const ph = (o.t * 9) % 60;
        for (let s = 0; s < 4; s++) {
          const gx = x + o.dir * (RO.halfW + ph + s * 60);
          ctx.fillRect(o.dir > 0 ? gx : gx - 30, o.y - 20 - s * 22, 30, 3);
        }
        calls++;
      }
    }
    return calls;
  }

  // Batch 47: Static Fleas, box prototype. The tell is a pose on its body: it crouches and
  // its legs glow brighter through the tell, then one short flash (decision 137). Orbs are
  // the attack itself.
  private drawFleas(ctx: CanvasRenderingContext2D, alpha: number): number {
    const a = this.fleas.pool.active;
    const n = this.fleas.pool.count;
    const flashS = CONFIG.tells.flashS;
    const tellSteps = this.fleas.tellSteps;
    for (let i = 0; i < n; i++) {
      const f = a[i]!;
      const x = f.px + (f.x - f.px) * alpha;
      const y = f.py + (f.y - f.py) * alpha;
      const tell = f.state === LState.Tell;
      const h = FL.h * (tell ? FL.tellSy : 1);
      const flash = tell && f.t >= tellSteps - Math.round(flashS * HZ);
      // Batch 81: the felt flea; its tell look has the glowing legs baked in.
      if (this.art !== null && this.art.crit !== null) {
        this.art.drawCrit(ctx, flash ? Crit.FleaFlash : tell ? Crit.FleaTell : Crit.Flea, x, y, FL.halfW * 2, h, f.dir);
        continue;
      }
      ctx.fillStyle = flash ? W.colMiteFlash : FL.colFlea;
      ctx.fillRect(x - FL.halfW, y - h, FL.halfW * 2, h);
      if (tell) {
        ctx.globalAlpha = Math.min(1, 0.3 + f.t / tellSteps);
        ctx.fillStyle = FL.colGlow;
        ctx.fillRect(x - FL.halfW - 2, y - 3, FL.halfW * 2 + 4, 3);
        ctx.globalAlpha = 1;
      }
    }
    const o = this.fleas.orbs.active;
    const m = this.fleas.orbs.count;
    if (m > 0 && this.art !== null && this.art.bits !== null) {
      // Batch 88: felt spark orbs.
      for (let i = 0; i < m; i++) {
        const q = o[i]!;
        this.art.drawBit(ctx, BitCell.Orb, q.px + (q.x - q.px) * alpha, q.py + (q.y - q.py) * alpha - FL.orbR, 1);
      }
      return n + m;
    }
    if (m > 0) {
      ctx.fillStyle = FL.colOrb;
      ctx.beginPath();
      for (let i = 0; i < m; i++) {
        const q = o[i]!;
        const qx = q.px + (q.x - q.px) * alpha;
        const qy = q.py + (q.y - q.py) * alpha;
        ctx.moveTo(qx + FL.orbR, qy - FL.orbR);
        ctx.arc(qx, qy - FL.orbR, FL.orbR, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    return n + (m > 0 ? 1 : 0);
  }

  private drawMites(ctx: CanvasRenderingContext2D, alpha: number): number {
    const a = this.mites.pool.active;
    const n = this.mites.pool.count;
    for (let i = 0; i < n; i++) {
      const m: Mite = a[i]!;
      const x = m.px + (m.x - m.px) * alpha;
      const y = m.py + (m.y - m.py) * alpha;
      // Tell: a crouch that squashes low and backs off from the dustball, then a body flash.
      const p = this.pose;
      if (m.state === MState.Tell) tellPose(TellKind.MiteHop, m.t / HZ, M.tellS, m.dir, p);
      else restPose(p);
      const f = this.recoil(m.state === MState.Stagger ? m.t : 99);
      const h = M.h * p[P_SY]! * f[1]!;
      const w = M.halfW * 2 * p[P_SX]! * f[0]!;
      if (this.art !== null && this.art.mites !== null) {
        const crouch = (1 - p[P_SY]!) / (1 - CONFIG.tells.miteSy);
        this.art.drawMite(ctx, x + p[P_DX]!, y, m.dir, crouch, f[0]!, f[1]!);
        if (p[P_FLASH]! > 0 && this.art.kit !== null && CONFIG.felt.kit.fxOn) {
          // Batch 111: the closing flash as a white bloom over the same oval.
          ctx.globalAlpha = CONFIG.felt.miteFlashAlpha;
          this.art.drawKitBox(ctx, Kit.FlashOval, x + p[P_DX]! - w / 2, y - h, w, h);
          ctx.globalAlpha = 1;
        } else if (p[P_FLASH]! > 0) {
          ctx.globalAlpha = CONFIG.felt.miteFlashAlpha;
          ctx.fillStyle = CONFIG.felt.miteFlash;
          ctx.beginPath();
          ctx.ellipse(x + p[P_DX]!, y - h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        continue;
      }
      ctx.fillStyle = p[P_FLASH]! > 0 ? W.colMiteFlash : W.colMite;
      ctx.fillRect(x + p[P_DX]! - w / 2, y - h, w, h);
    }
    return n;
  }

  private drawBits(ctx: CanvasRenderingContext2D, alpha: number): number {
    let calls = 0;
    const mo = this.motes.active;
    // Batch 111: dust motes as warm puffs and flecks as sparks, same places and sizes.
    if (this.art !== null && this.art.kit !== null && CONFIG.felt.kit.fxOn) {
      for (let i = 0; i < this.motes.count; i++) {
        const o = mo[i]!;
        calls += this.art.drawKitBox(ctx, Kit.Mote, o.px + (o.x - o.px) * alpha - 5, o.py + (o.y - o.py) * alpha - 9, 10, 10);
      }
      const fl = this.flecks.active;
      for (let i = 0; i < this.flecks.count; i++) {
        const f = fl[i]!;
        calls += this.art.drawKitBox(ctx, Kit.Fleck, f.px + (f.x - f.px) * alpha - 2, f.py + (f.y - f.py) * alpha - 2, 4, 4);
      }
      return calls;
    }
    if (this.motes.count > 0) {
      ctx.fillStyle = W.colMote;
      ctx.beginPath();
      for (let i = 0; i < this.motes.count; i++) {
        const o = mo[i]!;
        const x = o.px + (o.x - o.px) * alpha;
        const y = o.py + (o.y - o.py) * alpha;
        ctx.moveTo(x + 4, y - 4);
        ctx.arc(x, y - 4, 4, 0, Math.PI * 2);
      }
      ctx.fill();
      calls++;
    }
    const fl = this.flecks.active;
    if (this.flecks.count > 0) {
      ctx.fillStyle = W.colFleck;
      for (let i = 0; i < this.flecks.count; i++) {
        const f = fl[i]!;
        ctx.fillRect(f.px + (f.x - f.px) * alpha - 1.5, f.py + (f.y - f.py) * alpha - 1.5, 3, 3);
      }
      calls += this.flecks.count;
    }
    return calls;
  }

  private drawHairballs(ctx: CanvasRenderingContext2D, alpha: number): number {
    let calls = 0;
    const a = this.hairballs.pool.active;
    for (let i = 0; i < this.hairballs.pool.count; i++) {
      const o = a[i]!;
      const s = o.state;
      const look = o.kind === Kind.Elite ? E : o.kind === Kind.Matriarch ? MA : B;
      // Tells are poses (decision 137): shiver and lean back before a roll, rear up and back
      // before a spit, puff up before a Burst; colour only as the closing flash.
      const need = this.hairballs.tellSteps(o);
      const p = this.pose;
      const kind = s === BState.RollTell ? TellKind.Roll : s === BState.SpitTell ? TellKind.Spit : s === BState.ShakeTell ? TellKind.Shake : TellKind.Burst;
      if (need > 0) tellPose(kind, o.t / HZ, need / HZ, o.dir, p);
      else restPose(p);
      const x = o.px + (o.x - o.px) * alpha + p[P_DX]!;
      const f = this.recoil(o.flash);
      const rx = o.r * p[P_SX]! * f[0]!;
      const ry = o.r * p[P_SY]! * f[1]!;
      // Batch 70: the felt atlas (look 2 hurt, 1 tell flash, 3 dizzy, 0 rest); a roll turns it.
      if (this.art !== null && this.art.hair !== null) {
        const v = o.flash < B.flashSteps && !this.reduceMotion ? 2 : p[P_FLASH]! > 0 ? 1 : s === BState.Dizzy ? 3 : 0;
        const spin = s === BState.Roll ? x / o.r : 0;
        calls += this.art.drawHair(ctx, o.kind, v, x, o.y - ry + p[P_DY]!, rx, ry, spin);
        continue;
      }
      ctx.fillStyle = o.flash < B.flashSteps && !this.reduceMotion ? W.colDustCore : p[P_FLASH]! > 0 ? look.colTellFlash : s === BState.Dizzy ? look.colDizzy : look.col;
      ctx.beginPath();
      ctx.ellipse(x, o.y - ry + p[P_DY]!, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      calls++;
    }
    calls += this.drawFlying(ctx, alpha, this.hairballs.strands, B.colStrand, B.strandR);
    calls += this.drawFlying(ctx, alpha, this.hairballs.darts, E.colDart, E.dartR, Kit.Dart);
    return calls;
  }

  // Strands and darts: one path per pool.
  private drawFlying(ctx: CanvasRenderingContext2D, alpha: number, pool: Pool<Strand>, col: string, rad: number, id: number = Kit.Strand): number {
    if (pool.count === 0) return 0;
    const st = pool.active;
    // Batch 110: each strand or dart a little curl of hair, same size.
    if (this.art !== null && this.art.kit !== null && CONFIG.felt.kit.fxOn) {
      let n = 0;
      for (let i = 0; i < pool.count; i++) {
        const o = st[i]!;
        n += this.art.drawKitBox(ctx, id, o.px + (o.x - o.px) * alpha - rad - 1, o.py + (o.y - o.py) * alpha - rad - 1, rad * 2 + 2, rad * 2 + 2);
      }
      return n;
    }
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < pool.count; i++) {
      const o = st[i]!;
      const x = o.px + (o.x - o.px) * alpha;
      const y = o.py + (o.y - o.py) * alpha;
      ctx.moveTo(x + rad, y);
      ctx.arc(x, y, rad, 0, Math.PI * 2);
    }
    ctx.fill();
    return 1;
  }


  private drawRemnant(ctx: CanvasRenderingContext2D): number {
    if (this.remnantRoom !== this.room.id) return 0;
    const x = this.remnantX;
    const y = this.remnantY - RM.floatPx + Math.sin((this.bobT / HZ) * RM.bobHz * Math.PI * 2) * RM.bobPx;
    // Batch 87: the felt Remnant, a ghost of his own dust in a cold glow.
    if (this.art !== null && this.art.bits !== null) return this.art.drawBit(ctx, BitCell.Remnant, x, y, 1);
    ctx.fillStyle = RM.colRemnant;
    ctx.beginPath();
    ctx.arc(x, y, RM.drawR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = RM.colRemnantCore;
    ctx.beginPath();
    ctx.arc(x, y, RM.drawR * RM.coreK, 0, Math.PI * 2);
    ctx.fill();
    return 2;
  }

  private drawBolts(ctx: CanvasRenderingContext2D, alpha: number): number {
    if (this.bolts.count === 0) return 0;
    const a = this.bolts.active;
    // Batch 88: felt bolts, glowing glass beads.
    if (this.art !== null && this.art.bits !== null) {
      for (let i = 0; i < this.bolts.count; i++) {
        const o = a[i]!;
        this.art.drawBit(ctx, o.big === 1 ? BitCell.BigBolt : BitCell.Bolt, o.px + (o.x - o.px) * alpha, o.py + (o.y - o.py) * alpha, 1);
      }
      return this.bolts.count;
    }
    ctx.fillStyle = L.colBolt;
    ctx.beginPath();
    for (let i = 0; i < this.bolts.count; i++) {
      const o = a[i]!;
      const x = o.px + (o.x - o.px) * alpha;
      const y = o.py + (o.y - o.py) * alpha;
      const rad = o.big === 1 ? L.bigR : L.boltR;
      ctx.moveTo(x + rad, y);
      ctx.arc(x, y, rad, 0, Math.PI * 2);
    }
    ctx.fill();
    return 1;
  }

  // HUD gear icon once the Lens is owned: the weapon in hand and, for the Lens, its pips.
  // Knight pieces on the ground: a small domed shell or a round trinket.
  private drawItems(ctx: CanvasRenderingContext2D): number {
    const it = this.room.items;
    const K = CONFIG.knight;
    let calls = 0;
    for (let i = 0; i < it.length; i += 3) {
      const id = it[i + 2]!;
      if (this.gains[id] === 1) continue;
      const x = it[i]!;
      const y = it[i + 1]! - K.itemR - 2 + Math.sin(this.bobT * 0.08 + i) * 2;
      // Batch 85: the felt item (the real thing it is named for).
      if (this.art !== null && this.art.bits !== null) {
        const c = this.art.drawItem(ctx, id, x, y);
        if (c > 0) {
          calls += c;
          continue;
        }
      }
      const armor = id === Gain.Shell || id === Gain.Cloak;
      ctx.fillStyle = id === Gain.Shell ? K.colShell : id === Gain.Cloak ? CONFIG.rogue.colCloak : id >= Gain.Shaving ? CONFIG.rogue.colTrinket : K.colTrinket;
      ctx.strokeStyle = K.colItemRim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (armor) ctx.ellipse(x, y + 3, K.itemR * 1.3, K.itemR, 0, Math.PI, 0);
      else ctx.arc(x, y, K.itemR, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      calls += 2;
    }
    if (this.pinX >= 0) {
      const y = this.room.floorY - K.itemR - 2 + Math.sin(this.bobT * 0.08) * 2;
      // Batch 97: the felt Safety Pin where it lies (the HUD icon stays the line drawing).
      if (CONFIG.felt.kit.pinOn && this.art !== null && this.art.kit !== null) calls += this.art.drawKit(ctx, Kit.Pin, this.pinX, y, 1);
      else calls += this.drawPin(ctx, this.pinX, y);
    }
    return calls;
  }

  // The Safety Pin (box prototype): a bar with a loop at one end, on the floor or as the HUD icon.
  // Batch 42: the Robe's barrier, a thin ring round his core while it is up (box prototype);
  // the Copper Wire where it lies.
  private drawBarrier(ctx: CanvasRenderingContext2D, alpha: number): number {
    const p = this.player;
    let calls = 0;
    if (this.wireX >= 0) {
      // Batch 97: the felt Copper Wire where it lies.
      if (CONFIG.felt.kit.wireOn && this.art !== null && this.art.kit !== null) calls += this.art.drawKit(ctx, Kit.Wire, this.wireX, this.room.floorY - 7, 1);
      else {
        ctx.fillStyle = CONFIG.mage.colWire;
        ctx.fillRect(this.wireX - 14, this.room.floorY - 6, 28, 4);
        calls++;
      }
    }
    if (this.beamShowT > 0) {
      if (this.reduceMotion) ctx.globalAlpha = CALM.beamAlpha;
      ctx.fillStyle = CONFIG.archer.colBeam;
      ctx.fillRect(this.beamX, this.beamY, CONFIG.archer.beamPx, CONFIG.archer.beamH);
      ctx.globalAlpha = 1;
      calls++;
    }
    if (!p.barrierUp) return calls;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha - p.bodyH / 2;
    // Batch 98: the felt halo of charged wool.
    if (CONFIG.felt.kit.ringOn && this.art !== null && this.art.kit !== null) return calls + this.art.drawKit(ctx, Kit.Ring, x, y, 1);
    ctx.strokeStyle = CONFIG.mage.colBarrier;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, P.coreR + 7, 0, Math.PI * 2);
    ctx.stroke();
    return calls + 1;
  }

  private drawPin(ctx: CanvasRenderingContext2D, x: number, y: number): number {
    const r = CONFIG.knight.itemR;
    ctx.strokeStyle = CONFIG.rogue.colPin;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - r * 1.4, y + r * 0.6);
    ctx.lineTo(x + r * 1.2, y - r * 0.6);
    ctx.moveTo(x - r * 1.4 + r * 0.45, y + r * 0.6);
    ctx.arc(x - r * 1.4, y + r * 0.6, r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    return 1;
  }

  // Dust caches: a fluffy tuft of lint on the detour's ledge.
  private drawCaches(ctx: CanvasRenderingContext2D): number {
    const c = this.room.caches;
    const PR = CONFIG.progress;
    let calls = 0;
    ctx.fillStyle = PR.colCache;
    const bits = this.art !== null && this.art.bits !== null;
    for (let i = 0; i < c.length; i += 3) {
      if (this.gains[c[i + 2]!] === 1) continue;
      // Batch 86: the felt cache, a bundle of saved dust.
      if (bits) {
        calls += this.art!.drawBit(ctx, BitCell.Cache, c[i]!, c[i + 1]! - PR.cacheR, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(c[i]!, c[i + 1]! - PR.cacheR, PR.cacheR, 0, Math.PI * 2);
      ctx.arc(c[i]! - PR.cacheR * 0.7, c[i + 1]! - PR.cacheR * 0.6, PR.cacheR * 0.6, 0, Math.PI * 2);
      ctx.fill();
      calls++;
    }
    // The glimpse: Mu, small and far, crossing behind the gap in the hub's far wall.
    if (this.glimpseT > 0 && this.room.hubArt) calls += this.drawGlimpse(ctx);
    return calls;
  }

  private drawGlimpse(ctx: CanvasRenderingContext2D): number {
    const PR = CONFIG.progress;
    const C = CONFIG.coldOpen;
    const gx = this.room.w - 520;
    const gw = 260;
    // Batch 111: the glimpse through a torn gap: the approved Mu sprite, scaled, scanning.
    if (this.art !== null && this.art.kit !== null && CONFIG.felt.kit.fxOn) {
      const k = 1 - this.glimpseT / this.glimpseSteps;
      const mx = gx + gw + 60 - (gw + 120) * k;
      // The gap: the crack cell turned on its side (its torn edges along the top and bottom).
      ctx.save();
      ctx.translate(gx, PR.glimpseY + 10);
      ctx.rotate(-Math.PI / 2);
      let n = this.art.drawKitBox(ctx, Kit.Crack, 0, 0, 50, gw);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx + 4, PR.glimpseY - 38, gw - 8, 46);
      ctx.clip();
      ctx.translate(mx, PR.glimpseY);
      ctx.scale(PR.glimpseK, PR.glimpseK);
      const look = this.glimpseLook;
      look.face = -1;
      look.slit = true;
      look.freed = this.gains[Gain.MuDone] === 1;
      n += drawMuBody(ctx, 0, 0, look);
      ctx.restore();
      return n;
    }
    ctx.fillStyle = PR.colGap;
    ctx.fillRect(gx, PR.glimpseY - 40, gw, 50);
    const k = 1 - this.glimpseT / this.glimpseSteps;
    const mx = gx + gw + 60 - (gw + 120) * k;
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx, PR.glimpseY - 40, gw, 50);
    ctx.clip();
    ctx.fillStyle = C.colMu;
    ctx.fillRect(mx - (C.muW * PR.glimpseK) / 2, PR.glimpseY - C.muH * PR.glimpseK, C.muW * PR.glimpseK, C.muH * PR.glimpseK);
    ctx.fillStyle = C.colScan;
    ctx.fillRect(mx - 3, PR.glimpseY - C.muH * PR.glimpseK - 5, 6, 4);
    ctx.restore();
    return 3;
  }

  // Batch 108: the felt HUD: lint tufts in their sockets (a tuft shrinks as its wisps go, as the
  // box one did), the Dust gauge as a stitched felt strip whose fill and Remnant crack are
  // cropped to their widths, cross-stitches for the heal marks.
  private drawHudFelt(ctx: CanvasRenderingContext2D, art: FeltArt, tufts: number, per: number): number {
    const p = this.player;
    let calls = 0;
    for (let i = 0; i < tufts; i++) {
      const left = p.wisps - i * per;
      const k = left >= per ? 1 : left <= 0 ? 0 : left / per;
      const tx = 34 + i * 30;
      calls += art.drawKit(ctx, Kit.TuftEmpty, tx, 32, 1);
      if (k > 0) calls += art.drawKit(ctx, Kit.Tuft, tx, 32, Math.sqrt(k));
    }
    const gx = 22;
    const gy = 54;
    const gw = 150;
    calls += art.drawKitBox(ctx, Kit.GaugeBack, gx - 2, gy - 2, gw + 4, 14);
    const fw = (gw * p.dust) / P.dustMax;
    calls += art.drawKitPart(ctx, Kit.GaugeFill, 0, 0, fw, 10, gx, gy, fw, 10);
    if (p.dustCap < P.dustMax) {
      const cx = gx + (gw * p.dustCap) / P.dustMax;
      const cw = gx + gw - cx;
      calls += art.drawKitPart(ctx, Kit.GaugeCrack, cx - gx, 0, cw, 10, cx, gy, cw, 10);
      calls += art.drawKitBox(ctx, Kit.CrackEdge, cx - 4, gy - 2, 8, 14);
    }
    for (let k = 1; k < P.dustMax / P.healCost; k++) calls += art.drawKitBox(ctx, Kit.Stitch, gx + (gw * k * P.healCost) / P.dustMax - 2, gy - 2, 4, 14);
    return calls;
  }

  // Batch 150: the boss bar (screen space): the dust gauge's felt strip, cropped to the boss's
  // health, the name under it (on a phone's small picture: beside it, both on one plate).
  private drawBossBar(ctx: CanvasRenderingContext2D, touch: boolean): number {
    const k = Math.max(0, Math.min(1, this.bossHealth()));
    const w = W.bossBarW;
    let x = (VS.w - w) / 2;
    let nameX = VS.w / 2;
    const y = touch ? W.bossBarYTouch : W.bossBarY;
    const h = W.bossBarH;
    const name = str(this.bossName);
    let calls = 0;
    if (touch) {
      const nameW = name.length * W.bossNameCharPxTouch;
      const pw = nameW + W.bossNameGapPxTouch + w + W.goalPlatePadPx * 2;
      const px = Math.max((VS.w - pw) / 2, CONFIG.doc.hudLeftPx);
      nameX = px + W.goalPlatePadPx + nameW / 2;
      x = px + pw - W.goalPlatePadPx - w;
      ctx.fillStyle = W.colHudPlate;
      ctx.fillRect(px, W.goalPlateY, pw, W.goalPlateHTouch);
      calls++;
    }
    const art = this.art;
    if (CONFIG.felt.kit.hudOn && art !== null && art.kit !== null) {
      calls += art.drawKitBox(ctx, Kit.GaugeBack, x - 2, y - 2, w + 4, h + 4);
      calls += art.drawKitPart(ctx, Kit.GaugeFill, 0, 0, 150 * k, 10, x, y, w * k, h);
    } else {
      ctx.fillStyle = W.colBossBack;
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = W.colBossFill;
      ctx.fillRect(x, y, w * k, h);
      calls += 2;
    }
    ctx.font = touch ? W.bossNameFontTouch : W.bossNameFont;
    ctx.fillStyle = W.colBossName;
    ctx.textAlign = 'center';
    ctx.fillText(name, nameX, touch ? W.bossNameYTouch : W.bossNameY);
    ctx.textAlign = 'left';
    return calls + 1;
  }

  // Batch 151: the shouted word, big over him (many phones play muted).
  private drawShout(ctx: CanvasRenderingContext2D): number {
    const p = this.player;
    ctx.font = W.shoutFont;
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = W.colShoutEdge;
    ctx.strokeText(str(this.shoutKey), p.x, p.y - W.shoutUpPx);
    ctx.fillStyle = W.colShout;
    ctx.fillText(str(this.shoutKey), p.x, p.y - W.shoutUpPx);
    // The way: an arrow up for a jump (aslant when he must jump that way), left or right for
    // a move.
    const jump = this.shoutKey === 'n.shout.jump';
    const dx = this.shoutDir;
    const dy = jump ? -1 : 0;
    const ax = p.x + dx * 96;
    const ay = p.y - W.shoutUpPx - 12 + dy * 40;
    ctx.beginPath();
    ctx.moveTo(ax + dx * 18, ay + dy * 16);
    ctx.lineTo(ax - dx * 8 - dy * 15, ay - dy * 8 + dx * 15);
    ctx.lineTo(ax - dx * 8 + dy * 15, ay - dy * 8 - dx * 15);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.textAlign = 'left';
    return 2;
  }

  // Batch 150: the goal line (screen space), under the room name, on its plate below the bar.
  private drawGoalLine(ctx: CanvasRenderingContext2D, touch: boolean): number {
    const g = this.goalLine();
    if (g.length === 0) return 0;
    const w = g.length * (touch ? W.goalPlateCharPxTouch : W.goalPlateCharPx) + W.goalPlatePadPx * 2;
    ctx.fillStyle = W.colGoalPlate;
    ctx.fillRect((VS.w - w) / 2, W.goalPlateY, w, touch ? W.goalPlateHTouch : W.goalPlateH);
    ctx.font = touch ? W.goalLineFontTouch : W.goalLineFont;
    ctx.fillStyle = W.colGoalLine;
    ctx.textAlign = 'center';
    ctx.fillText(g, VS.w / 2, touch ? W.goalLineYTouch : W.goalLineY);
    ctx.textAlign = 'left';
    return 2;
  }

  // Batch 150: air that lifts a drift, drawn as pale streaks rising while it lifts (world
  // space): a big roll's bow wave, the Warden's slat crash, the Prism's hot spot, a Roach's
  // gust. The zones match inBow and inBossAir.
  private drawLiftAir(ctx: CanvasRenderingContext2D): number {
    let calls = 0;
    const fy = this.room.floorY;
    ctx.fillStyle = W.colLiftAir;
    const B = CONFIG.bow;
    if (B.on) {
      const hb = this.hairballs.pool.active;
      for (let i = 0; i < this.hairballs.pool.count; i++) {
        const o = hb[i]!;
        if (o.state !== BState.Roll || 2 * o.r <= B.minH) continue;
        const front = o.x + o.dir * o.r;
        const far = front + o.dir * B.aheadPx;
        calls += this.liftZone(ctx, Math.min(front, far), Math.max(front, far), o.y - 2 * o.r - B.clearPx, fy);
      }
    }
    const WD = CONFIG.warden;
    if (WD.airOn && this.warden.fightOn) {
      const m = this.warden.members[0]!;
      if (m.state === WState.Live || (m.state === WState.Recover && m.t < WD.airS * HZ)) {
        const cx = m.x + (m.dir * (WD.slamNearPx + WD.slamFarPx)) / 2;
        calls += this.liftZone(ctx, cx - WD.airPx, cx + WD.airPx, fy - WD.airTopPx, fy);
      }
    }
    const PR = CONFIG.prism;
    const pr = this.prism;
    if (PR.airOn && pr.fightOn && pr.state === PMove.Sweep) {
      const hw = PR.spotW / 2 + PR.airPx;
      calls += this.liftZone(ctx, pr.spotX - hw, pr.spotX + hw, fy - PR.airTopPx, fy);
    }
    const RC = CONFIG.roach;
    if (RC.airOn) {
      const a = this.roaches.pool.active;
      for (let i = 0; i < this.roaches.pool.count; i++) {
        const r = a[i]!;
        if (r.state !== RState.Slam) continue;
        const far = r.x + r.dir * (RC.halfW + RC.gustPx);
        calls += this.liftZone(ctx, Math.min(r.x, far), Math.max(r.x, far), r.y - RC.gustH, r.y);
      }
    }
    return calls;
  }

  private liftZone(ctx: CanvasRenderingContext2D, x0: number, x1: number, top: number, bottom: number): number {
    const n = W.liftStreaks;
    const span = bottom - top;
    if (span <= W.liftStreakH) return 0;
    for (let k = 0; k < n; k++) {
      const sx = x0 + ((k + 0.5) * (x1 - x0)) / n;
      const y = bottom - ((this.bobT * W.liftRisePx + k * 37) % span);
      ctx.fillRect(sx - W.liftStreakW / 2, y - W.liftStreakH, W.liftStreakW, W.liftStreakH);
    }
    return 1;
  }

  // The Static meter, from the moment Static Cling is owned (GDD 4: each HUD part appears
  // when it first matters).
  private drawStatic(ctx: CanvasRenderingContext2D): number {
    if (!this.player.cling) return 0;
    const ST = CONFIG.stat;
    // Batch 108: felt strip and fill cropped to the charge.
    if (CONFIG.felt.kit.hudOn && this.art !== null && this.art.kit !== null) {
      const fw = (ST.barW * this.player.static) / ST.max;
      return this.art.drawKitBox(ctx, Kit.StaticBack, ST.barX - 2, ST.barY - 2, ST.barW + 4, ST.barH + 4) + this.art.drawKitPart(ctx, Kit.StaticFill, 0, 0, fw, ST.barH, ST.barX, ST.barY, fw, ST.barH);
    }
    ctx.fillStyle = ST.colBarBack;
    ctx.fillRect(ST.barX, ST.barY, ST.barW, ST.barH);
    ctx.fillStyle = ST.colBar;
    ctx.fillRect(ST.barX, ST.barY, (ST.barW * this.player.static) / ST.max, ST.barH);
    return 2;
  }

  private drawGear(ctx: CanvasRenderingContext2D): number {
    const p = this.player;
    // Batch 105: felt icons from the kit (CONFIG.felt.kit.iconsOn); the Wire shows its own coil.
    if (CONFIG.felt.kit.iconsOn && this.art !== null && this.art.kit !== null) {
      const w = p.weapon;
      if (w === Weapon.Pin) return this.art.drawKit(ctx, Kit.IconPin, L.iconX, L.iconY, 1);
      if (w === Weapon.Shield) return this.art.drawKit(ctx, Kit.IconShield, L.iconX, L.iconY, 1);
      if (w === Weapon.Wire) return this.art.drawKit(ctx, Kit.IconWire, L.iconX, L.iconY, 1);
      if (!this.arena.lensOwned) return 0;
      if (w !== Weapon.Lens) return this.art.drawKit(ctx, Kit.IconNeedle, L.iconX, L.iconY, 1);
      return this.art.drawKit(ctx, Kit.IconLens, L.iconX, L.iconY, 1) + this.drawPips(ctx);
    }
    if (p.weapon === Weapon.Pin) return this.drawPin(ctx, L.iconX, L.iconY);
    if (p.weapon === Weapon.Shield) {
      ctx.fillStyle = CONFIG.knight.colShell;
      ctx.beginPath();
      ctx.arc(L.iconX, L.iconY + 4, L.iconR, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      return 1;
    }
    if (!this.arena.lensOwned) return 0;
    const lens = p.weapon === Weapon.Lens;
    ctx.strokeStyle = lens ? L.colIcon : L.colNeedle;
    ctx.lineWidth = L.iconLineW;
    ctx.beginPath();
    if (lens) ctx.arc(L.iconX, L.iconY, L.iconR, 0, Math.PI * 2);
    else {
      ctx.moveTo(L.iconX - L.iconR, L.iconY + L.iconR);
      ctx.lineTo(L.iconX + L.iconR, L.iconY - L.iconR);
    }
    ctx.stroke();
    if (!lens) return 1;
    return 1 + this.drawPips(ctx);
  }

  // The Lens's charge pips under its icon.
  private drawPips(ctx: CanvasRenderingContext2D): number {
    const p = this.player;
    // Batch 111: glowing beads, lit or empty, same places.
    if (this.art !== null && this.art.kit !== null && CONFIG.felt.kit.fxOn) {
      const d = L.pipR * 2 + 1;
      for (let k = 0; k < L.pipsMax; k++) this.art.drawKitBox(ctx, k < p.pips ? Kit.Pip : Kit.PipEmpty, L.iconX + (k - 1) * L.pipGap - d / 2, L.iconY + L.iconR + L.pipGap - d / 2, d, d);
      return L.pipsMax;
    }
    for (let k = 0; k < L.pipsMax; k++) {
      ctx.fillStyle = k < p.pips ? L.colPip : L.colPipEmpty;
      ctx.beginPath();
      ctx.arc(L.iconX + (k - 1) * L.pipGap, L.iconY + L.iconR + L.pipGap, L.pipR, 0, Math.PI * 2);
      ctx.fill();
    }
    return L.pipsMax;
  }

  // The swing's arc follows its hit box; finishers and heavies draw a thicker line.
  private drawSlash(ctx: CanvasRenderingContext2D, x: number, y: number): number {
    const p = this.player;
    const b = this.box;
    if (p.slashActive === 0 || !p.slashBox(b)) return 0;
    ctx.strokeStyle = W.colSlash;
    ctx.lineWidth = W.slashArcW + (p.swingHits - 1) * CONFIG.combo.arcWPerHit;
    ctx.beginPath();
    if (p.slashDir === SlashDir.Side) {
      const ex = p.slashFacing > 0 ? b[0]! + b[2]! : b[0]!;
      ctx.moveTo(x, b[1]!);
      ctx.quadraticCurveTo(ex, y, x, b[1]! + b[3]!);
    } else if (p.slashDir === SlashDir.Up) {
      ctx.moveTo(b[0]!, y);
      ctx.quadraticCurveTo(x, b[1]!, b[0]! + b[2]!, y);
    } else {
      ctx.moveTo(b[0]!, y);
      ctx.quadraticCurveTo(x, b[1]! + b[3]!, b[0]! + b[2]!, y);
    }
    ctx.stroke();
    return 1;
  }

  // Fluff thins as health drops; the outline keeps its size (GDD 4). Poses (batch 11): it
  // stretches toward a swing and squashes low while charging the heavy.
  // The dustball's drawn shape this step (width and height factors, y offset), as the box
  // prototype's fluff: puffed in a drift, stretched by a swing, squashed while charging.
  private fluffShape(): Float32Array {
    const p = this.player;
    const k = this.shape;
    const r = p.drifting ? P.driftPuff : 1;
    k[0] = r;
    k[1] = r;
    k[2] = 0;
    // A pellet or a slam: squashed small, feet on the floor (batch 24).
    if (p.compressed || p.slamming) {
      const C = CONFIG.compress;
      k[0] = C.drawSx;
      k[1] = C.drawSy;
      k[2] = P.drawR * (1 - C.drawSy) - (P.bodyH - p.bodyH) / 2;
      return k;
    }
    if (J.poseOn && p.slashActive > 0) {
      const side = p.slashDir === SlashDir.Side;
      k[0] = r * (side ? J.swingStretch : J.swingThin);
      k[1] = r * (side ? J.swingThin : J.swingStretch);
    } else if (J.poseOn && p.chargeT > p.holdSteps) {
      k[0] = r * J.chargeWide;
      k[1] = r * J.chargeLow;
      k[2] = P.drawR * (r - k[1]);
    }
    return k;
  }

  private drawFluff(ctx: CanvasRenderingContext2D, x: number, y: number): number {
    const p = this.player;
    const r = p.drifting ? P.drawR * P.driftPuff : P.drawR;
    let rx = r;
    let ry = r;
    let dy = 0;
    if (J.poseOn && p.slashActive > 0) {
      const side = p.slashDir === SlashDir.Side;
      rx = r * (side ? J.swingStretch : J.swingThin);
      ry = r * (side ? J.swingThin : J.swingStretch);
    } else if (J.poseOn && p.chargeT > p.holdSteps) {
      rx = r * J.chargeWide;
      ry = r * J.chargeLow;
      dy = r - ry;
    }
    ctx.globalAlpha = 0.25 + 0.6 * (p.wisps / P.maxWisps);
    ctx.fillStyle = W.colDust;
    ctx.beginPath();
    ctx.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    return 1;
  }

  // Smear (batch 11): a filled crescent over the swing's box, held a moment after the hit
  // window. Combo swing 2 bends the other way; finishers and heavies add a second, wider layer.
  private drawSmear(ctx: CanvasRenderingContext2D, x: number, y: number): number {
    const p = this.player;
    const active = p.swingHeavy ? p.heavyActiveSteps : p.slashActiveSteps;
    if (p.swingAge >= active + this.smearHold || (p.weapon !== Weapon.Needle && p.weapon !== Weapon.Pin)) return 0;
    const b = this.box;
    p.swingBox(b);
    const fade = p.swingAge < active ? 1 : 1 - (p.swingAge - active) / this.smearHold;
    const bend = p.comboStep === 2 ? -1 : 1;
    const layers = p.swingHits > 1 ? 2 : 1;
    ctx.fillStyle = J.colSmear;
    for (let l = 0; l < layers; l++) {
      const grow = 1 + l * J.smearLayerGrow;
      ctx.globalAlpha = J.smearAlpha * (this.reduceMotion ? CALM.smearK : 1) * fade * (l === 0 ? 1 : J.smearLayerAlpha);
      ctx.beginPath();
      this.crescent(ctx, x, y, b, grow, bend);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return layers;
  }

  // One crescent along the swing direction: outer curve to the box's far edge, inner curve
  // back at smearInnerK of the reach; bend tilts it toward the start of the swing. A
  // quadratic curve's peak reaches half way to its control point, so controls sit at 2x.
  private crescent(ctx: CanvasRenderingContext2D, x: number, y: number, b: Float32Array, grow: number, bend: number): void {
    const p = this.player;
    if (p.slashDir === SlashDir.Side) {
      const reach = (p.slashFacing > 0 ? b[0]! + b[2]! - x : x - b[0]!) * grow;
      const ex = x + p.slashFacing * reach * 2;
      const ix = x + p.slashFacing * reach * J.smearInnerK * 2;
      const half = (b[3]! / 2) * grow;
      const ty = y - half;
      const by = y + half;
      ctx.moveTo(x, ty);
      ctx.quadraticCurveTo(ex, y + bend * half * J.smearBend, x, by);
      ctx.quadraticCurveTo(ix, y + bend * half * J.smearBendIn, x, ty);
      return;
    }
    const up = p.slashDir === SlashDir.Up;
    const reach = (up ? y - b[1]! : b[1]! + b[3]! - y) * grow;
    const ey = up ? y - reach * 2 : y + reach * 2;
    const iy = up ? y - reach * J.smearInnerK * 2 : y + reach * J.smearInnerK * 2;
    const half = (b[2]! / 2) * grow;
    ctx.moveTo(x - half, y);
    ctx.quadraticCurveTo(x + bend * half * J.smearBend, ey, x + half, y);
    ctx.quadraticCurveTo(x + bend * half * J.smearBendIn, iy, x - half, y);
  }

  // Impact bursts: a star of short lines growing out from where a hit landed.
  private drawBursts(ctx: CanvasRenderingContext2D): number {
    if (this.bursts.count === 0) return 0;
    const a = this.bursts.active;
    // Batch 88: a felt puff behind the lines, growing and fading with the burst.
    let puffs = 0;
    const strength = this.reduceMotion ? CALM.burstK : 1;
    if (this.art !== null && this.art.bits !== null) {
      for (let i = 0; i < this.bursts.count; i++) {
        const o = a[i]!;
        const k = 1 - o.life / this.burstSteps;
        ctx.globalAlpha = (1 - k) * strength;
        puffs += this.art.drawBit(ctx, BitCell.Puff, o.x, o.y, 0.6 + k * 0.8);
      }
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = J.colBurst;
    ctx.lineWidth = J.burstW;
    ctx.beginPath();
    const step = (Math.PI * 2) / J.burstLines;
    for (let i = 0; i < this.bursts.count; i++) {
      const o = a[i]!;
      const k = 1 - o.life / this.burstSteps;
      const r0 = J.burstLenPx * k * J.burstGapK;
      const r1 = J.burstLenPx * (J.burstGapK + k);
      for (let l = 0; l < J.burstLines; l++) {
        const c = Math.cos(l * step);
        const s = Math.sin(l * step);
        ctx.moveTo(o.x + c * r0, o.y + s * r0);
        ctx.lineTo(o.x + c * r1, o.y + s * r1);
      }
    }
    ctx.globalAlpha = strength;
    ctx.stroke();
    ctx.globalAlpha = 1;
    return 1 + puffs;
  }

  // Target recoil, drawn only (batch 11): width and height factors into this.fx for t steps
  // since the hit: strike, snap back, overshoot, settle.
  private recoil(t: number): Float32Array {
    const f = this.fx;
    f[0] = 1;
    f[1] = 1;
    if (!J.recoilOn) return f;
    for (let i = 0; i < J.recoilEnds.length; i++) {
      if (t >= J.recoilEnds[i]!) continue;
      f[0] = J.recoilSx[i]!;
      f[1] = J.recoilSy[i]!;
      return f;
    }
    return f;
  }

  // Holding the attack: a ring fills while charging and brightens when the heavy is ready.
  private drawCharge(ctx: CanvasRenderingContext2D, x: number, y: number): number {
    const p = this.player;
    if (p.chargeT <= p.holdSteps) return 0;
    const K = CONFIG.combo;
    const k = Math.min(1, p.chargeT / p.chargeSteps);
    ctx.strokeStyle = p.charged ? K.colChargeReady : K.colCharge;
    ctx.lineWidth = p.charged ? K.ringWReady : K.ringW;
    ctx.beginPath();
    ctx.arc(x, y, P.drawR + K.ringGapPx, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    ctx.stroke();
    return 1;
  }

  // Snared: crossed strands over the dustball until a slash cuts them.
  private drawSnare(ctx: CanvasRenderingContext2D, x: number, y: number): number {
    const h = B.snareCrossPx;
    // Batch 110: tangled hair strands over him, same cross.
    if (this.art !== null && this.art.kit !== null && CONFIG.felt.kit.fxOn) return this.art.drawKitBox(ctx, Kit.Snare, x - P.drawR, y - h - 2, P.drawR * 2, h * 2 + 4);
    ctx.strokeStyle = B.colSnare;
    ctx.lineWidth = B.snareLineW;
    ctx.beginPath();
    ctx.moveTo(x - P.drawR, y - h);
    ctx.lineTo(x + P.drawR, y + h);
    ctx.moveTo(x - P.drawR, y + h);
    ctx.lineTo(x + P.drawR, y - h);
    ctx.stroke();
    return 1;
  }

  // A slam landing on a cobweb breaks it (batch 24); he falls on through next step.
  private slamWeb(solid: number): void {
    const wb = this.room.webs;
    for (let i = 0; i < wb.length; i++) {
      if (wb[i] !== solid) continue;
      this.room.solids[solid * 4 + 1]! += WEB_GONE;
      this.webBreaks++;
      this.sfx.play(S.webTear);
      this.impact(J.hitStopSteps[3]!, J.shakePx[3]!);
      return;
    }
  }

  // Unbroken cobwebs: threads across the web's rect (box prototype, batch 24).
  private drawWebs(ctx: CanvasRenderingContext2D, room: RoomDef): number {
    const wb = room.webs;
    if (wb.length === 0) return 0;
    const C = CONFIG.compress;
    const s = room.solids;
    // Batch 99: felt silk sheets over each web's box.
    if (CONFIG.felt.kit.webOn && this.art !== null && this.art.kit !== null) {
      const o = CONFIG.felt.kit.webOverhangPx;
      let calls = 0;
      for (let i = 0; i < wb.length; i++) {
        const k = wb[i]! * 4;
        if (s[k + 1]! >= WEB_GONE / 2) continue;
        calls += this.art.drawKitBox(ctx, Kit.Web, s[k]!, s[k + 1]! - o, s[k + 2]!, s[k + 3]! + o * 2);
      }
      return calls;
    }
    ctx.strokeStyle = C.colWeb;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < wb.length; i++) {
      const k = wb[i]! * 4;
      const x = s[k]!;
      const y = s[k + 1]!;
      const w = s[k + 2]!;
      const h = s[k + 3]!;
      if (y >= WEB_GONE / 2) continue;
      for (let d = 0; d <= w; d += C.webStepPx) {
        ctx.moveTo(x + d, y);
        ctx.lineTo(x + w - d, y + h);
      }
    }
    ctx.stroke();
    return 1;
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, alpha: number): number {
    const p = this.player;
    if (p.state === PState.Dead && p.stateT > 6) return 0;
    if (p.iframes > 0 && !this.reduceMotion && ((p.iframes / 4) | 0) % 2 === 0) return 0;
    let calls = 0;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha - p.bodyH / 2;
    if (this.art !== null && this.art.dust !== null) {
      const k = this.fluffShape();
      if (p.iframes > 0 && this.reduceMotion) ctx.globalAlpha = CALM.iframeAlpha;
      calls += this.art.drawDust(ctx, x, y + k[2]!, p.wisps, k[0]!, k[1]!);
      ctx.globalAlpha = 1;
    } else {
      calls += this.drawFluff(ctx, x, y);
      ctx.fillStyle = W.colDustCore;
      ctx.beginPath();
      ctx.arc(x, y, P.coreR, 0, Math.PI * 2);
      ctx.fill();
      calls += 2;
    }
    if (p.snareT > 0) calls += this.drawSnare(ctx, x, y);
    if (p.healT > 0) {
      ctx.strokeStyle = W.colHeal;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, P.drawR + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.healT) / p.healSteps);
      ctx.stroke();
      calls++;
    }
    calls += J.smearOn ? this.drawSmear(ctx, x, y) : this.drawSlash(ctx, x, y);
    calls += this.drawCharge(ctx, x, y);
    return calls;
  }

  // Health as 5 tufts and the Dust Gauge with its heal marks, screen space.
  private drawHud(ctx: CanvasRenderingContext2D): number {
    const p = this.player;
    const per = P.wispsPerTuft;
    const tufts = P.maxWisps / per;
    // Batch 108: the felt HUD (same places, sizes and readings) when the kit is baked.
    if (CONFIG.felt.kit.hudOn && this.art !== null && this.art.kit !== null) return this.drawHudFelt(ctx, this.art, tufts, per);
    for (let i = 0; i < tufts; i++) {
      const left = p.wisps - i * per;
      const k = left >= per ? 1 : left <= 0 ? 0 : left / per;
      const tx = 34 + i * 30;
      ctx.fillStyle = W.colHudEmpty;
      ctx.beginPath();
      ctx.arc(tx, 32, 11, 0, Math.PI * 2);
      ctx.fill();
      if (k > 0) {
        ctx.fillStyle = W.colHudTuft;
        ctx.beginPath();
        ctx.arc(tx, 32, 11 * Math.sqrt(k), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const gx = 22;
    const gy = 54;
    const gw = 150;
    ctx.fillStyle = W.colHudEmpty;
    ctx.fillRect(gx, gy, gw, 10);
    ctx.fillStyle = W.colHudDust;
    ctx.fillRect(gx, gy, (gw * p.dust) / P.dustMax, 10);
    let crack = 0;
    if (p.dustCap < P.dustMax) {
      const cx = gx + (gw * p.dustCap) / P.dustMax;
      ctx.fillStyle = RM.colCrack;
      ctx.fillRect(cx, gy, gx + gw - cx, 10);
      ctx.strokeStyle = RM.colCrackLine;
      ctx.lineWidth = RM.crackLineW;
      ctx.beginPath();
      const c = RM.crackPath;
      ctx.moveTo(cx + c[0]!, gy + c[1]!);
      for (let k = 2; k < c.length; k += 2) ctx.lineTo(cx + c[k]!, gy + c[k + 1]!);
      ctx.stroke();
      crack = 2;
    }
    ctx.fillStyle = W.colHudFrame;
    for (let k = 1; k < P.dustMax / P.healCost; k++) ctx.fillRect(gx + (gw * k * P.healCost) / P.dustMax - 1, gy - 2, 2, 14);
    return tufts * 2 + 4 + crack;
  }
  // @hot-end
}
