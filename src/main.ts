// Boot and wiring. States: tap card → loading card (calibration under the card) → play.
// Nothing runs while paused, hidden or in portrait (rules 26-27, decision 48).

import { CONFIG, str, type StringKey } from './config';
import { TestArena, type SceneName } from './arena/testArena';
import { PerfBot, PerfFight } from './game/perfBot';
import { ColdOpen } from './game/coldOpen';
import { COMPRESS_TEST, GATE_OPEN_X, ROGUE_TEST, DASH_TEST, MAGE_TEST, FLEA_TEST, ROACH_TEST, HUB, RoomId, ROOMS } from './game/rooms';
import { Gain, GAIN_KEYS } from './game/gains';
import { World } from './game/world';
import { Weapon } from './game/player';
import { Audio } from './core/audio';
import { BrowserVoice } from './core/browserVoice';
import { FetchAudioPack } from './core/audioPack';
import { ClipVoice } from './core/clipVoice';
import { cueFor, cuesForRoom, Music, type MusicState } from './core/music';
import { MUSIC_LOOPS } from './script/musicLoops';
import NARRATOR_KEYS from '../clips/narrator/index.json';
import { HINT_FONT } from './game/hints';
import { FeltArt } from './game/felt';
import { humFor, setCueSink, Sfx, silentSfx } from './core/sfx';
import { A, Input } from './core/input';
import { FixedLoop } from './core/loop';
import { PerfMeter, perfRequested } from './core/perf';
import { SaveStore, decodeCode, defaultStorage, putHandover, takeHandover, reduceFlashOn } from './core/save';
import { Speaker, SpeechQueue, type SpeakerId } from './core/speech';
import { Ui, type BestiaryEntry } from './core/ui';
import { BESTIARY_ORDER, cardText, drawSpecimen, dustLengthPx, lengthPx, metCount, metFromBits, metFromFlags, mmText, trackPx } from './game/bestiary';
import { Intro } from './core/intro';
import { isButton, isTextField, setFlag } from './core/dom';
import { View, type Rung } from './core/view';
import './style.css';

// 'gpu' (batch 69d): the GPU rehearsal under the loading card, after 'warm'.
type Phase = 'tap' | 'calibrate' | 'warm' | 'gpu' | 'play';

const params = new URLSearchParams(location.search);
const root = document.getElementById('app') as HTMLElement;
const canvas = document.createElement('canvas');
canvas.className = 'game';
root.appendChild(canvas);

// CONFIG drives the CSS: colours and touch sizes live only in CONFIG (rule 6).
const cssVars: [string, string][] = [
  ['--letterbox', CONFIG.view.letterboxColour],
  ['--perf-pass', CONFIG.colours.perfPass],
  ['--perf-fail', CONFIG.colours.perfFail],
  ['--error-text', CONFIG.colours.errorText],
  ['--error-back', CONFIG.colours.errorBack],
  ['--stick-ring', CONFIG.colours.stickRing],
  ['--stick-lit', CONFIG.colours.stickDownLit],
  ['--stick-r', CONFIG.input.stickRadiusPx + 'px'],
  ['--jump', CONFIG.input.jumpButtonPx + 'px'],
  ['--btn', CONFIG.input.buttonPx + 'px'],
  ['--d-gap', CONFIG.input.diamondGapPx + 'px'],
  ['--d-margin', CONFIG.input.diamondMarginPx + 'px'],
  ['--min-target', CONFIG.input.minTargetPx + 'px'],
];
for (const [k, v] of cssVars) document.documentElement.style.setProperty(k, v);

const view = new View(canvas);
const input = new Input();
const audio = new Audio();
// Dev link to R4's boss set (batch 20, box prototype): #warden, ?room=r4 or a build made with
// VITE_WARDEN=1 starts in R4 with the T0 gains and never touches the real save (no storage).
const sandboxWarden = location.hash.includes('warden') || params.get('room') === 'r4' || import.meta.env.VITE_WARDEN === '1';
// Compress test room (batch 24, dev): starts there with Compress owned; no save.
const sandboxCompress = location.hash.includes('compress') || params.get('room') === 'compress';
// Rogue test room (batch 27, dev): the Safety Pin in hand, the Cloak and trinkets to pick up; no save.
const sandboxRogue = location.hash.includes('rogue') || params.get('room') === 'rogue';
// Batch 38: the Draft Dash test room (dev).
const sandboxDash = location.hash.includes('dash') || params.get('room') === 'dash';
// Batch 42: the Mage test room (dev).
const sandboxMage = location.hash.includes('mage') || params.get('room') === 'mage';
// Batch 47: the Static Flea test room (dev).
const sandboxFlea = location.hash.includes('flea') || params.get('room') === 'flea';
// Batch 48: the Roach Sentinel test room (dev).
const sandboxRoach = location.hash.includes('roach') || params.get('room') === 'roach';
// Mu phase 3 (batch 30, dev): #mu3 starts at R7's nest with every T1 gain (Compress
// included), so the fight has three phases; no save.
const sandboxMu3 = location.hash.includes('mu3') || params.get('room') === 'mu3';
// Batch 45 (dev): #mu4 is #mu3 plus Draft Dash, so the fight has four phases.
const sandboxMu4 = location.hash.includes('mu4') || params.get('room') === 'mu4';
const save = new SaveStore(sandboxWarden || sandboxCompress || sandboxRogue || sandboxMu3 || sandboxMu4 || sandboxDash || sandboxMage || sandboxFlea || sandboxRoach ? null : defaultStorage());
const perf = new PerfMeter();
const perfOn = perfRequested(location.search, location.hash);
const loop = new FixedLoop(CONFIG.loop.stepHz, CONFIG.loop.maxDeltaS, CONFIG.loop.drawCapFps, CONFIG.loop.drawSlotToleranceMs);
const arena = new TestArena();
// Perf scene bot (batch 31, dev): drives the real fights for the perf gate.
const perfBot = new PerfBot();
// Perf control (batch 31, dev): the frame clears only, while play and sound go on, so the
// gate compares drawing on and off at the same moment (CI run 83: the runner's own frame
// rate swung 0.52-1.0 over 5 minutes on a blank page).
let perfDrawOff = false;

let phase: Phase = 'tap';
// Batch 134: the logo and splash while phase is 'tap' (null once play begins).
let intro: Intro | null = null;
let warmStart = 0;
let warmWaitMs = 0;
// Batch 32: the sound bank is fully built (checked each frame until true).
let sfxBuilt = false;
// 'game' runs the cold open and hub; 'arena' is the harness (?scene=reference|stress|arena).
const sceneParam = params.get('scene');
let mode: 'game' | 'arena' = sceneParam === 'reference' || sceneParam === 'stress' || sceneParam === 'arena' ? 'arena' : 'game';
let menuOpen = false;
let hidden = document.hidden;
// True from a save code's load until the page reloads: nothing runs any more.
let leaving = false;
// True when this page started from a handed-over save code, until play says so.
let codeLoaded = false;
let gameTime = 0;
let rafTicks = 0;
let calibFrames = 0;
let calibRounds = 0;
let lastPerfLine = 0;
let rotateBlock = false;
let throwOnce = false;
// Batch 140: world.roomChanges at the last soft-save flush.
let flushRoomChanges = 0;
// Batch 142 (read by tests): pictures drawn the last time the bestiary opened.
let bestiaryDrawn = 0;
// The browser asks for less motion: "Less flashing and shaking" starts on until the player chooses.
const systemCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ui = new Ui(root, {
  resume: () => setMenu(false),
  toggleVoice: () => {
    save.data.settings.voice = !save.data.settings.voice;
    speech.voiceOn = save.data.settings.voice && !save.data.settings.mute;
    if (!speech.voiceOn) speech.stopAll();
    save.write();
    return save.data.settings.voice;
  },
  toggleSound: () => {
    save.data.settings.mute = !save.data.settings.mute;
    applySettings();
    save.write();
    return !save.data.settings.mute;
  },
  toggleMusic: () => {
    save.data.settings.music = !save.data.settings.music;
    applySettings();
    save.write();
    return save.data.settings.music;
  },
  toggleCalm: () => {
    const s = save.data.settings;
    s.reduceFlash = !reduceFlashOn(s, systemCalm);
    s.flashChosen = true;
    applySettings();
    save.write();
    return s.reduceFlash;
  },
  code: () => {
    // The present run: waiting soft changes are in save.data already; play time and deaths
    // are only put there by a world save.
    if (inWorld) saveWorld();
    return save.code();
  },
  checkCode: (c) => decodeCode(c) !== null,
  // A loaded code starts from a fresh page, so nothing of the old run can be left in the
  // world, speech, music or menus: Continue then runs as after any reload. The code goes over
  // in window.name as well as in storage, because storage may be blocked. This page's run is
  // stopped first (leaving), so it cannot write its stats into the loaded save.
  loadCode: (c) => {
    if (!save.loadCode(c)) return;
    leaving = true;
    speech.stopAll();
    ui.showPause(false);
    ui.showCard(str('boot.loading'), false);
    syncPause();
    putHandover(window, save.code());
    location.reload();
  },
  newGame: () => {
    save.clear();
    tapCard();
  },
  openBestiary: () => openBestiary(),
});
// Batch 60 (decision 153): narrator clips are files beside the page, narrator/KEY.mp3.
const voice = new ClipVoice(audio, new BrowserVoice(), new FetchAudioPack('narrator', NARRATOR_KEYS), NARRATOR_KEYS);
const speech = new SpeechQueue(voice, ui);
const sfx = new Sfx(audio);
setCueSink(sfx);
// Dev switch for perf ladders: ?music=0 never loads music.
const musicParam = params.get('music');
const musicFiles = new FetchAudioPack('music', Object.keys(MUSIC_LOOPS));
const music = new Music(audio, musicFiles, MUSIC_LOOPS);
// Mutated each step (no allocation): what the music director reads.
const musicState: MusicState = { coldOpen: false, ending: false, muFight: false, bossFight: false, wardenFight: false, prismFight: false, room: -1, danger: false };
let dangerUntil = -1;
let musicRoom = -1;
let musicChapters = 0;
speech.onLineStart = (sp, key) => {
  if (sp === Speaker.Mu) sfx.chimeFor(key);
};
const coldOpen = new ColdOpen(speech, sfx);
// After the imu line the world takes over in the same room and spot (batch 6).
const world = new World(sfx);
let inWorld = false;
// Batch 149: the pause menu's goal rows, refilled when the menu opens.
const goalBuf: string[] = [];
coldOpen.onDone = () => {
  save.data.flags['coldOpenDone'] = 1;
  save.write();
  world.enterFromColdOpen(coldOpen.x, coldOpen.y, coldOpen.cam.x, coldOpen.cam.y);
  inWorld = true;
};
// Every world save also carries the run's stats for the ending screen (decision 100).
function saveWorld(): boolean {
  save.data.flags['playS'] = Math.round(world.playSteps / CONFIG.loop.stepHz);
  save.data.flags['deaths'] = world.deathsTotal;
  save.data.flags['other'] = world.usedOther ? 1 : 0;
  // The same three as they stood when Mu fell: the ending may be seen in a later session.
  if (world.winSteps >= 0) {
    save.data.flags['winS'] = Math.round(world.winSteps / CONFIG.loop.stepHz);
    save.data.flags['winDeaths'] = world.winDeaths;
    save.data.flags['winOther'] = world.winOther ? 1 : 0;
  }
  return save.write();
}
// The Remnant is saved at once (decision 75); -1 means none.
world.onRemnant = () => {
  save.data.flags['remnantRoom'] = world.remnantRoom;
  save.data.flags['remnantX'] = world.remnantX;
  save.data.flags['remnantY'] = world.remnantY;
  save.data.flags['remnantDust'] = world.remnantDust;
  saveWorld();
};
world.onSweep = () => {
  speech.say(Speaker.Mu, 'mu.collected', gameTime);
};
// Permanent gains are saved at once (decision 73): eliteDone, cableB, lens.
world.arena.onGain = (key) => {
  save.data.flags[key] = 1;
  saveWorld();
};
world.onGain = (key) => {
  save.data.flags[key] = 1;
  saveWorld();
};
world.doc.onSeen = () => {
  world.doc.store(save.data.flags);
  // Batch 140: soft, like the narrator's firsts (called from the world step).
  save.soft();
};
world.onMuLine = (key) => {
  speech.say(Speaker.Mu, key, gameTime);
};
world.onLoadout = () => {
  save.data.flags['weapon'] = world.player.weapon;
  save.data.flags['worn'] = world.gear.mask();
  saveWorld();
};
world.onWeapon = (w) => {
  save.data.flags['weapon'] = w;
  saveWorld();
};
world.onRest = (roomId) => {
  // Stored key kept from before the lint nest (decision 133) so older saves still load.
  save.data.flags['benchRoom'] = roomId;
  // Batch 141: the player is told the rest saved (or, with storage blocked, is not told so).
  if (saveWorld()) ui.showNotice(str('save.saved'), gameTime, CONFIG.world.savedNoticeS);
};

// Batch 151: the boss-fight shout, straight past the queue.
world.onShout = (key) => {
  speech.shout(key, gameTime);
};

world.onNarrate = (key) => {
  // The ending's lines are one scripted sequence: exempt from the gap (decision 128). Lines
  // from play only come when the queue can start one at once, so the waiver changes nothing.
  speech.waiveNarratorGap();
  speech.say(Speaker.Narrator, key, gameTime);
  // Firsts already said stay said across sessions (five masks; written only when they change).
  const m0 = world.narration.mask(0);
  const m1 = world.narration.mask(1);
  const m2 = world.narration.mask(2);
  const m3 = world.narration.mask(3);
  const m4 = world.narration.mask(4);
  const f = save.data.flags;
  if (m0 !== f['nar0'] || m1 !== f['nar1'] || m2 !== (f['nar2'] ?? 0) || m3 !== (f['nar3'] ?? 0) || m4 !== (f['nar4'] ?? 0)) {
    f['nar0'] = m0;
    f['nar1'] = m1;
    f['nar2'] = m2;
    f['nar3'] = m3;
    f['nar4'] = m4;
    // Batch 140: a soft change. This runs inside the world step (often mid-fight) and a
    // storage write is synchronous; it goes out with the next save or flush.
    save.soft();
  }
};

// The main pointer at load: a finger (phone, tablet), or a mouse or touchpad. A laptop with a
// touchscreen has a touchpad as its main pointer, so it starts with keys and mouse; one that can
// be touched and reports no hovering fine pointer counts as a touch device. The picture's layout
// keeps this guess; the touch buttons and the hints then follow the input used (Input.touchUi).
const touch =
  window.matchMedia('(pointer: coarse)').matches ||
  ('ontouchstart' in window && !window.matchMedia('(hover: hover) and (pointer: fine)').matches);
input.attach(root, touch);

const tierParam = params.get('tier');
if (tierParam === 'desktop' || tierParam === 'phone') view.lock(tierParam as Rung, Number(params.get('pr') ?? '1.5'));
view.touch = touch;
view.fit();
layoutControls();
layoutCaptions();

if (!save.boot() && !sandboxWarden && !sandboxCompress && !sandboxRogue && !sandboxMu3 && !sandboxMu4 && !sandboxDash && !sandboxMage && !sandboxFlea && !sandboxRoach) ui.showNotice(str('save.failed'), 0, 8);
// The code that the page before this one loaded (see the loadCode action above).
codeLoaded = save.loadCode(takeHandover(window));
applySettings();

// Every setting of the save, put into effect with its label: at boot, after a switch in the
// pause menu and after a save code. Cold; nothing of it is read per frame but world.reduceMotion.
function applySettings(): void {
  const s = save.data.settings;
  audio.setMuted(s.mute);
  music.setOn(s.music);
  // The browser's own voice does not pass through the game's mixer: no sound means no voice.
  speech.voiceOn = s.voice && !s.mute;
  if (s.mute) speech.hush();
  const calm = reduceFlashOn(s, systemCalm);
  world.setReduceMotion(calm);
  ui.setVoiceLabel(s.voice);
  ui.setSoundLabel(!s.mute);
  ui.setMusicLabel(s.music);
  ui.setCalmLabel(calm);
}

// Batch 54: event marks for the long-frame log (codes read in tests/e2e/perf.spec.ts):
// 1 a sentinel spawned, 2 Mu changed move, 3 a mite came, 4 a sound played, 5 a speech line
// started, 6 a fleck burst, 7 a narrator clip file arrived (batch 63). Counters kept as
// numbers (no allocation per step).
const MK_ROACH = 1;
const MK_MU = 2;
const MK_MITE = 3;
const MK_SFX = 4;
const MK_SPEECH = 5;
const MK_CLIP = 7;
let mkClips = 0;
let mkRoaches = 0;
let mkMuState = -1;
let mkMites = 0;
let mkSfx = 0;
let mkSpeech = -1;
function markEvents(now: number): void {
  const rc = world.roaches.pool.count;
  if (rc > mkRoaches) perf.mark(MK_ROACH, now);
  mkRoaches = rc;
  const ms = world.mu.state;
  if (ms !== mkMuState) perf.mark(MK_MU * 100 + ms, now);
  mkMuState = ms;
  const mc = world.mites.pool.count;
  if (mc > mkMites) perf.mark(MK_MITE, now);
  mkMites = mc;
  if (sfx.played > mkSfx) perf.mark(MK_SFX, now);
  mkSfx = sfx.played;
  const sp = speech.current;
  if (sp !== mkSpeech && sp !== -1) perf.mark(MK_SPEECH, now);
  mkSpeech = sp;
  if (voice.fetched > mkClips) perf.mark(MK_CLIP, now);
  mkClips = voice.fetched;
}

// Batch 56 (measurement): where a frame's own work went. Reset at the frame's start, added
// to in step() and draw(), printed only in the long-frame log line.
let ftSteps = 0;
let ftStepMs = 0;
let ftWorldMs = 0;
let ftSoundMs = 0;
// Perf ladder 4 (measurement): the "sound" span split into the speech queue and the music
// director (the rest of it is the UI tick).
let ftSpeechMs = 0;
let ftMusicMs = 0;
// Batch 63 (measurement, run 111: step 44.1 ms with world 0.1 and sound 0.0): the bot and
// input latch before the world, and the work after it (marks, hum, tells).
let ftBotMs = 0;
let ftPostMs = 0;
let ftDrawMs = 0;
// World frames drawn since the page loaded (1 = the first world draw).
let worldDraws = 0;
// Batch 57: heap at the frame's start (a drop by its end = a garbage collection inside it).
let ftHeap0 = 0;
function heapNow(): number {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m === undefined ? 0 : m.usedJSHeapSize;
}

perf.onLongFrame = (ms, codes, times, now) => {
  const recent: string[] = [];
  for (let i = 0; i < codes.length; i++) if (now - (times[i] ?? 0) < 200 && (codes[i] ?? 0) > 0) recent.push(String(codes[i]));
  console.warn(
    '[long-frame] ' + ms.toFixed(1) + 'ms after marks ' + recent.join(',') +
      ' | steps=' + ftSteps + ' step=' + ftStepMs.toFixed(1) + 'ms (bot=' + ftBotMs.toFixed(1) + ' world=' + ftWorldMs.toFixed(1) + ' post=' + ftPostMs.toFixed(1) + ' sound=' + ftSoundMs.toFixed(1) + ' [speech=' + ftSpeechMs.toFixed(1) + ' music=' + ftMusicMs.toFixed(1) + ' wall=' + Date.now() + ']' +
      ' rest=' + (ftStepMs - ftBotMs - ftWorldMs - ftPostMs - ftSoundMs).toFixed(1) + ') draw=' + ftDrawMs.toFixed(1) + 'ms worldDraws=' + worldDraws +
      ' clips=' + voice.fetched + '/' + NARRATOR_KEYS.length + ' clipsDecoded=' + voice.decoded +
      ' parts=' + Array.from(world.secMs, (x) => x.toFixed(1)).join('/') + ' drawParts=' + Array.from(world.drawMs, (x) => x.toFixed(1)).join('/') + ' heap=' + ((heapNow() - ftHeap0) / 1024).toFixed(0) + 'kB',
  );
};

function blocked(): boolean {
  return menuOpen || hidden || rotateBlock || leaving;
}

function syncPause(): void {
  const b = blocked();
  if (b === loop.paused) return;
  loop.paused = b;
  if (b) {
    input.releaseAll();
    audio.suspend();
    speech.pause();
  } else {
    input.clearPresses();
    loop.resetClock();
    audio.resume();
    speech.resume();
  }
}

function setMenu(on: boolean): void {
  if (phase !== 'play') return;
  menuOpen = on;
  if (!on) ui.closeBestiary();
  // Batch 149: the pause menu lists Mu's six power lines and where they are, once play is in
  // the rooms and until Mu is beaten.
  if (on) {
    const show = inWorld && world.gains[Gain.MuDone] === 0;
    const done = show ? world.goalRows(goalBuf) : 0;
    ui.setGoal(show ? goalBuf : null, done);
  }
  ui.showPause(on);
  syncPause();
  // Batch 140: soft save changes go out while the simulation is stopped.
  if (on) save.flush();
}

function checkOrientation(): void {
  rotateBlock = touch && view.portrait;
  if (phase === 'play' || phase === 'calibrate' || phase === 'warm' || phase === 'gpu') ui.showCard(rotateBlock ? str('boot.turnPhone') : phase === 'play' ? null : str('boot.loading'), false);
  syncPause();
}

function rebake(): void {
  arena.bakeAll(view.backingScale);
  // Macro Felt sprites and the documentary finish, once, under the loading card (batch 22).
  if (world.art === null) {
    world.doc.on = true;
    world.art = new FeltArt(arena.bake);
    world.art.bakeSprites();
    // Batch 106: the hub bakes now too, so the cold open shows it in felt.
    world.art.startRoom(world.room);
    bakeRoomNow();
  }
}

// The current room's felt backdrop, all at once, before play shows (no bake mid-play).
function bakeRoomNow(w: World = world): void {
  if (w.art === null) return;
  for (let i = 0; i < 8 && !w.art.bakeStep(w.room); i++);
  primeRoomNow(w);
}

// Perf ladder 6: sends a freshly baked room's screens to the graphics chip at once (see
// CONFIG.perf.primeChunks). Cold: once per room entry, under the fade or a card.
const primeOn = CONFIG.perf.primeChunks && params.get('prime') !== '0';
let primeSink: OffscreenCanvasRenderingContext2D | null = null;
function primeRoomNow(w: World = world): void {
  if (!primeOn || w.art === null || !w.art.needsPrime) return;
  view.ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (w.art.primeRoom(view.ctx) === 0) return;
  // Using the game canvas as an image source makes it send what it has recorded (as rhFlush).
  if (primeSink === null && typeof OffscreenCanvas !== 'undefined') primeSink = new OffscreenCanvas(1, 1).getContext('2d');
  if (primeSink !== null) {
    primeSink.clearRect(0, 0, 1, 1);
    primeSink.drawImage(view.canvas, 0, 0, 1, 1);
  }
}

// Perf ladder 6 (measurement, perf runs only): logs a frame in which a room screen was drawn
// for the first time since its bake, with that frame's draw time.
let firstDrawsSeen = 0;
function logFirstDraw(ms: number): void {
  const a = world.art;
  if (a === null) return;
  console.log('[chunk-first] room=' + world.room.id + ' new=' + (a.firstDraws - firstDrawsSeen) + ' draw=' + ms.toFixed(1) + 'ms primed=' + a.primed + ' worldDraws=' + worldDraws);
  firstDrawsSeen = a.firstDraws;
}

function startCalibration(): void {
  phase = 'calibrate';
  ui.showCard(str('boot.loading'), false);
  rebake();
  arena.setScene('stress');
  perf.resetSoak();
  calibFrames = 0;
  calibRounds = 0;
  loop.paused = false;
  loop.resetClock();
}

function startPlay(): void {
  phase = 'play';
  ui.showCard(null, false);
  speech.stopAll();
  if (mode === 'arena') {
    arena.setScene(sceneParam === 'reference' || sceneParam === 'stress' ? (sceneParam as SceneName) : 'play');
    if (params.get('bot') === '1') arena.bot = true;
  } else if (sandboxCompress) {
    enterCompressTest();
  } else if (sandboxRogue) {
    enterRogueTest();
  } else if (sandboxDash) {
    enterDashTest();
  } else if (sandboxMage) {
    enterMageTest();
  } else if (sandboxFlea) {
    enterFleaTest();
  } else if (sandboxRoach) {
    enterRoachTest();
  } else if (sandboxMu3 || sandboxMu4) {
    enterMu3(sandboxMu4);
  } else if (sandboxWarden) {
    enterWardenSet();
  } else if (save.data.flags['coldOpenDone'] === 1) {
    coldOpen.skip();
    const f = save.data.flags;
    world.arena.setProgress(f['eliteDone'] === 1, f['cableB'] === 1, f['lens'] === 1);
    for (let i = 0; i < GAIN_KEYS.length; i++) world.gains[i] = f[GAIN_KEYS[i]!] === 1 ? 1 : 0;
    world.applyGains();
    world.narration.load(f['nar0'] ?? 0, f['nar1'] ?? 0, f['nar2'] ?? 0, f['nar3'] ?? 0, f['nar4'] ?? 0);
    world.doc.load(f);
    world.enterAtNest(f['benchRoom'] ?? 0);
    bakeRoomNow();
    world.gear.setMask(f['worn'] ?? 0);
    world.playSteps = (f['playS'] ?? 0) * CONFIG.loop.stepHz;
    world.deathsTotal = f['deaths'] ?? 0;
    world.usedOther = f['other'] === 1;
    // A save won before these were kept: the stats of its last save are the nearest.
    if (world.gains[Gain.MuDone] === 1) {
      world.winSteps = (f['winS'] ?? f['playS'] ?? 0) * CONFIG.loop.stepHz;
      world.winDeaths = f['winDeaths'] ?? f['deaths'] ?? 0;
      world.winOther = (f['winOther'] ?? f['other']) === 1;
    }
    const wpn = f['weapon'] ?? 0;
    world.player.weapon = world.owns(wpn) ? wpn : 0;
    world.applyLoadout();
    const rr = save.data.flags['remnantRoom'];
    if (rr !== undefined && rr >= 0) {
      world.setRemnant(rr, save.data.flags['remnantX'] ?? 0, save.data.flags['remnantY'] ?? 0, save.data.flags['remnantDust'] ?? 0);
    }
    inWorld = true;
  } else {
    coldOpen.reset();
    inWorld = false;
  }
  // With storage blocked the "Saving is off" notice from boot is the one to keep.
  if (codeLoaded && save.available) ui.showNotice(str('save.codeLoaded'), gameTime, CONFIG.world.savedNoticeS);
  codeLoaded = false;
  perf.resetSoak();
  checkOrientation();
}

// The Compress test room with Compress owned (dev; also a test hook).
// #mu3 (batch 30): R7's nest with every T1 gain, so the Mu fight has three phases.
// cords (batch 53): the full-game fight has all four of Mu's power cords cut.
function enterMu3(dash = false, cords = true, w: World = world): void {
  if (w === world) coldOpen.skip();
  // Start from no gains or gear: perfFight re-enters these sets in turn (batch 31; a
  // WardenDone left from #mu3 kept the Warden crumbled, CI run 81).
  w.gains.fill(0);
  w.gear.setMask(0);
  w.arena.setProgress(true, true, true);
  for (const g of [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone, Gain.Compress, Gain.WardenDone, Gain.Pin]) w.gains[g] = 1;
  if (dash) w.gains[Gain.Dash] = 1;
  if (cords) for (const g of [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12]) w.gains[g] = 1;
  w.applyGains();
  w.player.weapon = 0;
  w.applyLoadout();
  w.enterAtNest(RoomId.R7);
  bakeRoomNow(w);
  if (w === world) inWorld = true;
}

// Batch 54: the rush's Mu for the perf run: the T0 kit (wall-jump, Thimble Shield), no cords.
function enterRush(w: World = world): void {
  if (w === world) coldOpen.skip();
  w.gains.fill(0);
  w.gear.setMask(0);
  w.arena.setProgress(true, true, true);
  for (const g of [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone]) w.gains[g] = 1;
  w.applyGains();
  w.player.weapon = 0;
  w.applyLoadout();
  w.enterAtNest(RoomId.R7);
  bakeRoomNow(w);
  if (w === world) inWorld = true;
}

// #warden (batch 20): R4's nest with the T0 gains.
function enterWardenSet(w: World = world): void {
  if (w === world) coldOpen.skip();
  // Start from no gains or gear: perfFight re-enters these sets in turn (batch 31; a
  // WardenDone left from #mu3 kept the Warden crumbled, CI run 81).
  w.gains.fill(0);
  w.gear.setMask(0);
  w.arena.setProgress(true, true, true);
  for (const g of [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone]) w.gains[g] = 1;
  w.applyGains();
  w.player.weapon = 0;
  w.applyLoadout();
  w.enterAtNest(RoomId.R4);
  bakeRoomNow(w);
  if (w === world) inWorld = true;
}

// Batch 64 (perf): the Prism's arena in R6 with the T0 kit; the fight starts on entry.
function enterPrismSet(w: World = world): void {
  if (w === world) coldOpen.skip();
  w.gains.fill(0);
  w.gear.setMask(0);
  w.arena.setProgress(true, true, true);
  for (const g of [Gain.CableA, Gain.Cling, Gain.Shield, Gain.MatriarchDone]) w.gains[g] = 1;
  w.applyGains();
  w.player.weapon = 0;
  w.applyLoadout();
  const r6 = ROOMS[RoomId.R6]!;
  w.enter(r6, (r6.prismX ?? 0) + CONFIG.prism.startInPx + 80);
  bakeRoomNow(w);
  if (w === world) inWorld = true;
}

function enterCompressTest(): void {
  coldOpen.skip();
  world.gains[Gain.Compress] = 1;
  world.applyGains();
  mode = 'game';
  world.enter(COMPRESS_TEST, 150);
  bakeRoomNow();
  inWorld = true;
}

// The Rogue test room: Compress, the Warden beaten (6 pockets), the Safety Pin in hand (dev;
// also a test hook).
function enterRogueTest(): void {
  coldOpen.skip();
  for (const g of [Gain.Cling, Gain.Compress, Gain.WardenDone, Gain.Pin]) world.gains[g] = 1;
  world.applyGains();
  world.player.weapon = Weapon.Pin;
  world.applyLoadout();
  mode = 'game';
  world.enter(ROGUE_TEST, 260);
  world.nestRoom = ROGUE_TEST;
  bakeRoomNow();
  inWorld = true;
}

// The Draft Dash test room: wall-jump and the dash owned (dev; also a test hook).
function enterDashTest(): void {
  coldOpen.skip();
  for (const g of [Gain.Cling, Gain.Dash]) world.gains[g] = 1;
  world.applyGains();
  mode = 'game';
  world.enter(DASH_TEST, 260);
  world.nestRoom = DASH_TEST;
  bakeRoomNow();
  inWorld = true;
}

// The Mage test room: the Copper Wire in hand, wall-jump, 6 pockets (dev; also a test hook).
function enterMageTest(): void {
  coldOpen.skip();
  for (const g of [Gain.Cling, Gain.WardenDone, Gain.Wire]) world.gains[g] = 1;
  world.applyGains();
  world.player.weapon = Weapon.Wire;
  world.applyLoadout();
  mode = 'game';
  world.enter(MAGE_TEST, 260);
  world.nestRoom = MAGE_TEST;
  bakeRoomNow();
  inWorld = true;
}

// The Static Flea test room: the Needle in hand, wall-jump (dev; also a test hook).
function enterFleaTest(): void {
  coldOpen.skip();
  for (const g of [Gain.Cling, Gain.WardenDone]) world.gains[g] = 1;
  world.applyGains();
  world.player.weapon = Weapon.Needle;
  world.applyLoadout();
  mode = 'game';
  // In sight of the first flea (900), outside its hop-back range.
  world.enter(FLEA_TEST, 680);
  world.nestRoom = FLEA_TEST;
  bakeRoomNow();
  inWorld = true;
}

// The Roach Sentinel test room: the Needle in hand, wall-jump, Compress (dev; a test hook).
function enterRoachTest(): void {
  coldOpen.skip();
  for (const g of [Gain.Cling, Gain.WardenDone, Gain.Compress]) world.gains[g] = 1;
  world.applyGains();
  world.player.weapon = Weapon.Needle;
  world.applyLoadout();
  mode = 'game';
  // In sight of the first roach (1000), facing him.
  world.enter(ROACH_TEST, 760);
  world.nestRoom = ROACH_TEST;
  bakeRoomNow();
  inWorld = true;
}

function begin(): void {
  if (phase !== 'tap') return;
  if (intro !== null && intro.state === 0) return;
  // Batch 134: the splash goes; the card is the plain loading card again.
  if (intro !== null) {
    intro.close();
    intro = null;
  }
  setFlag(ui.card, 'over-splash', false);
  ui.showNewGame(false);
  ui.showBestiaryButton(false);
  ui.closeBestiary();
  ui.dropFocus();
  audio.unlock();
  voice.prepare();
  if (musicParam !== '0') music.prepare();
  if (view.locked) {
    rebake();
    startWarm();
  } else {
    startCalibration();
  }
}

// Cold: only reached through the throwOnce test hook.
function testThrow(): never {
  throwOnce = false;
  throw new Error('test error');
}

// Made once; the loop calls these every frame.
const hooks = { step: (dt: number) => step(dt), draw: (a: number) => draw(a) };

// @hot
function step(dt: number): void {
  if (loop.paused) return;
  if (throwOnce) testThrow();
  const ft0 = performance.now();
  ftSteps++;
  gameTime += dt;
  if (mode === 'arena' || phase === 'calibrate') arena.driveBot(input);
  else if (inWorld) perfBot.drive(world, input);
  input.latch(dt);
  ftBotMs += performance.now() - ft0;
  if (input.pressed[A.Pause] && phase === 'play') {
    // Batch 147: Esc (or the Pause button) first shuts the nest's loadout panel.
    if (!menuOpen && inWorld && world.gear.open) world.gear.open = false;
    else setMenu(!menuOpen);
    return;
  }
  if (mode === 'game' && phase === 'play' && inWorld) {
    world.narrateOk = speech.canNarrate(gameTime);
    world.narrateQuiet = speech.tellActive;
    // Batch 137: the bars hold either caption (narrator below, Mu above), so both bring them in.
    world.doc.speaking = speech.current !== -1;
    world.doc.muSpeaking = speech.current === Speaker.Mu;
    const ftW = performance.now();
    world.step(input);
    const ftP = performance.now();
    ftWorldMs += ftP - ftW;
    markEvents(ftP);
    // Perf ladder 6: a room that finished baking under the fade sends its screens now.
    if (world.art !== null && world.art.needsPrime) primeRoomNow();
    // Batch 140: soft save changes go out on a room change, under the fade's black.
    if (world.roomChanges !== flushRoomChanges) {
      flushRoomChanges = world.roomChanges;
      save.flush();
    }
    // The Ability button shows once a weapon gives a move (decision 50); DOM write on change only.
    if (!input.fightVisible) input.setFightVisible(true);
    const abilityOn = world.abilityOwned();
    if (abilityOn !== input.abilityVisible) input.setAbilityVisible(abilityOn);
    sfx.setHum(humFor(Math.abs(world.mu.x - world.player.x), world.mu.on));
    speech.tellActive = world.mites.anyTell() || world.fish.anyTell() || world.fleas.anyTell() || world.roaches.anyTell() || world.prism.anyTell() || world.hairballs.anyTell() || world.traps.anyTell() || world.mu.anyTell() || world.warden.anyWindup();
    speech.fightPeak = speech.tellActive && (world.mu.on || world.den.fightOn || world.arena.fightOn || world.warden.fightOn || world.prism.fightOn);
    ftPostMs += performance.now() - ftP;
  } else if (mode === 'game' && phase === 'play') {
    // Batch 146: the cold open has no use for Slash or Heal; DOM write on change only.
    if (input.fightVisible) input.setFightVisible(false);
    coldOpen.step(input, dt, gameTime);
    sfx.setHum(humFor(Math.abs(coldOpen.muX - coldOpen.x), coldOpen.muOnstage()));
  }
  else arena.step(input);
  const ftA = performance.now();
  speech.update(gameTime);
  const ftB = performance.now();
  if (mode === 'game' && phase === 'play') stepMusic();
  const ftC = performance.now();
  ui.tick(gameTime, inWorld && world.arena.cardT > 0);
  const ft1 = performance.now();
  ftSoundMs += ft1 - ftA;
  ftSpeechMs += ftB - ftA;
  ftMusicMs += ftC - ftB;
  ftStepMs += ft1 - ft0;
}

// The score follows the game (decision 146): room, fights, danger after attack tells, the
// sting on a chapter card, ducked under the narrator. Writes the audio graph on change only.
function stepMusic(): void {
  if (speech.tellActive) dangerUntil = gameTime + CONFIG.music.dangerHoldS;
  const st = musicState;
  st.coldOpen = !inWorld;
  st.ending = inWorld && world.ending.active();
  st.muFight = inWorld && world.mu.on;
  st.bossFight = inWorld && (world.den.fightOn || world.arena.fightOn);
  st.prismFight = inWorld && world.prism.fightOn;
  st.wardenFight = inWorld && world.warden.fightOn;
  st.room = inWorld ? world.room.id : RoomId.Hub;
  st.danger = gameTime < dangerUntil;
  if (st.room !== musicRoom) {
    musicRoom = st.room;
    music.preload(cuesForRoom(st.room));
  }
  if (world.doc.chapters !== musicChapters) {
    musicChapters = world.doc.chapters;
    music.sting();
  }
  music.setCue(cueFor(st));
  music.setDuck(speech.current === Speaker.Narrator);
}

function draw(alpha: number): void {
  if (perfDrawOff) {
    view.ctx.setTransform(1, 0, 0, 1, 0, 0);
    view.ctx.clearRect(0, 0, view.canvas.width, view.canvas.height);
    perf.drawCalls = 1;
    return;
  }
  const ftD = performance.now();
  if (mode === 'game' && phase === 'play' && inWorld) {
    perf.drawCalls = world.draw(view.ctx, alpha, view.backingScale, input.touchUi, touch);
    worldDraws++;
    if (perfOn && world.art !== null && world.art.firstDraws !== firstDrawsSeen) logFirstDraw(performance.now() - ftD);
  } else if (mode === 'game' && phase === 'play') {
    perf.drawCalls = coldOpen.draw(view.ctx, alpha, view.backingScale, input.touchUi, world.art);
  } else {
    arena.draw(view.ctx, alpha, view.backingScale);
    perf.drawCalls = arena.drawCalls;
  }
  ftDrawMs += performance.now() - ftD;
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  rafTicks++;
  try {
    if (phase === 'tap') return;
    // Own work starts when this callback runs, not at the rAF timestamp (the frame's vsync
    // time): CI run 7 counted the browser's pre-callback work as ours (15.9 ms, empty scene).
    // Batch 59 (measurement): read before the timed span starts, so the heap reading cannot
    // add to a frame's own work (run 106 logged 26.7 ms and 223.6 ms frames with step and
    // draw near 0).
    if (perfOn) {
      world.secMs.fill(0);
      world.drawMs.fill(0);
      ftHeap0 = heapNow();
    }
    perf.begin(performance.now());
    ftSteps = 0;
    ftStepMs = 0;
    ftWorldMs = 0;
    ftSoundMs = 0;
    ftSpeechMs = 0;
    ftMusicMs = 0;
    ftBotMs = 0;
    ftPostMs = 0;
    ftDrawMs = 0;
    const drew = loop.frame(now, hooks);
    if (!drew) return;
    perf.end(performance.now());
    if (phase === 'calibrate') calibrate();
    else if (phase === 'warm') warm();
    else if (phase === 'gpu') rehearse();
    else {
      // Batch 32: a capped warm-up left the sound bank unbuilt for good; the rest builds
      // in play, a slice per frame, until done.
      if (!sfxBuilt) sfxBuilt = sfx.buildFor(CONFIG.audio.sfxPlayBudgetMs);
      if (perfOn && now - lastPerfLine >= CONFIG.perf.lineRefreshMs) {
        lastPerfLine = now;
        perf.sampleHeap();
        ui.setPerf(perf.line(), perf.pass());
      }
    }
  } catch (e) {
    ui.showError(e instanceof Error ? e.message : String(e));
  }
}
// @hot-end

// Under the loading card: measure the heaviest scene, step the rung or pixel ratio down
// while over budget (decisions 39-43). Bounded: at most 1 + pixel ratio steps rounds.
function calibrate(): void {
  calibFrames++;
  if (calibFrames === CONFIG.tier.calibrateWarmupFrames) perf.resetSoak();
  if (calibFrames < CONFIG.tier.calibrateWarmupFrames + CONFIG.tier.calibrateFrames) return;
  calibRounds++;
  const changed = view.applyMeasurement(perf.soakP95());
  if (changed && calibRounds <= CONFIG.view.pixelRatioSteps.length) {
    rebake();
    calibFrames = 0;
    perf.resetSoak();
    return;
  }
  startWarm();
}

// Under the loading card, after calibration so it does not skew the measurement: build
// the sound presets one per frame and wait for the narrator clips, capped (warmCapS).
function startWarm(): void {
  phase = 'warm';
  // The calibration bot holds Left or Right as key state; let go of it, or the dustball
  // walks by himself on a phone, where no key-up ever clears it (owner video, 2026-12-12).
  input.releaseAll();
  input.clearPresses();
  ui.showCard(str('boot.loading'), false);
  warmStart = performance.now();
}

function warm(): void {
  const built = sfx.buildFor(CONFIG.audio.sfxWarmBudgetMs);
  sfxBuilt = built;
  const capped = performance.now() - warmStart > CONFIG.audio.warmCapS * 1000;
  if ((built && voice.pending === 0) || capped) {
    warmWaitMs = performance.now() - warmStart;
    startRehearsal();
  }
}

// Batch 69d: the GPU rehearsal (CONFIG.perf.warmGpu). Runs 119-122 traced the first play of
// each fight in a page: the GPU process built shader pipelines for 0.3-1.2 s (round 2 of the
// same fights: 12-48 ms) and the main thread waited on it, so a long frame landed in
// whichever part of ours touched the canvas next. Here a throwaway World plays each perf
// fight set with the perf bot, then stands in every room, drawn on the game canvas under the
// card, with sounds cued to a silent sink; the card then waits for the GPU to settle. The
// game's own World is never touched; the shared room plugs are set back from its gains.
const RH_SETS = 5;
let rh: World | null = null;
// Rehearsal entry: 0-4 the fight sets (mu, mu4, rush, warden, prism), then the rooms.
let rhIdx = -1;
// Logic steps left in the current entry.
let rhLeft = 0;
let rhT0 = 0;
let rhLastT = 0;
let rhSettle = 0;
let warmGpuMs = 0;
let warmGpuSteps = 0;
let warmGpuDraws = 0;
let warmGpuEntries = 0;
let warmGpuCapped = false;
let warmGpuFlushes = 0;
// Batch 69i (measurement): ms from the rehearsal's start to its last entry (the rest of
// warmGpuMs is the settle wait), and the settle wait's longest frame interval.
let warmGpuRunMs = 0;
let warmGpuSettleMaxMs = 0;
// Batch 69h: the captions shown over the card during the settle wait (once).
let rhCaptions = false;
// Sounds the real player played during the rehearsal (must stay 0: it is silent).
let warmGpuSfx = 0;
let rhSfx0 = 0;
const warmGpuOn = CONFIG.perf.warmGpu && params.get('warmgpu') !== '0';

function startRehearsal(): void {
  phase = 'gpu';
  rhT0 = performance.now();
  rhIdx = -1;
  rhLeft = 0;
  rhLastT = 0;
  rhSettle = 0;
  if (!warmGpuOn || world.art === null) {
    warmDraw();
    startPlay();
    return;
  }
  rhSfx0 = sfx.played;
  rh = new World(silentSfx);
  rh.art = world.art;
  rh.doc.on = true;
  setCueSink(silentSfx);
}

function rehearse(): void {
  const t = performance.now();
  const capped = t - rhT0 > CONFIG.perf.warmGpuCapS * 1000;
  if (rh !== null && !capped) {
    try {
      if (rhLeft > 0 || rhNext(rh)) rhRun(rh);
      else endRehearsal();
    } catch (e) {
      // Loud for the tests (a console error fails them); the player still reaches play.
      console.error('[gpu-rehearsal] ' + (e instanceof Error ? e.message : String(e)));
      endRehearsal();
    }
    return;
  }
  if (rh !== null) {
    warmGpuCapped = true;
    endRehearsal();
  }
  if (!rhCaptions) {
    rhCaptions = true;
    ui.warmCaptions(WARM_CAPTION);
  }
  if (rhLastT > 0) {
    rhSettle = t - rhLastT <= CONFIG.perf.warmGpuSettleMs ? rhSettle + 1 : 0;
    if (t - rhLastT > warmGpuSettleMaxMs) warmGpuSettleMaxMs = t - rhLastT;
  }
  rhLastT = t;
  if (rhSettle >= CONFIG.perf.warmGpuSettleFrames || capped) {
    ui.warmCaptions(null);
    if (capped) warmGpuCapped = true;
    warmGpuMs = t - rhT0;
    warmDraw();
    startPlay();
  }
}

function rhNext(w: World): boolean {
  rhIdx++;
  const rooms = CONFIG.perf.warmGpuRoomS > 0 ? ROOMS.length : 0;
  if (rhIdx >= RH_SETS + rooms) return false;
  warmGpuEntries++;
  if (rhIdx < RH_SETS) {
    if (rhIdx === 0) enterMu3(false, true, w);
    else if (rhIdx === 1) enterMu3(true, true, w);
    else if (rhIdx === 2) enterRush(w);
    else if (rhIdx === 3) {
      enterWardenSet(w);
      const r4 = ROOMS[RoomId.R4]!;
      w.player.place(r4.wardenX + CONFIG.warden.startInPx + 60, r4.floorY);
    } else enterPrismSet(w);
    perfBot.start(rhIdx === 3 ? PerfFight.Warden : rhIdx === 4 ? PerfFight.Prism : PerfFight.Mu);
    rhLeft = Math.round(CONFIG.perf.warmGpuFightS * CONFIG.loop.stepHz);
    return true;
  }
  const room = ROOMS[rhIdx - RH_SETS]!;
  perfBot.stop(input);
  w.gains.fill(0);
  w.gear.setMask(0);
  w.arena.setProgress(false, false, false);
  w.applyGains();
  w.player.weapon = 0;
  w.applyLoadout();
  w.enter(room, room.nestX >= 0 ? room.nestX : CONFIG.perf.warmGpuRoomX);
  bakeRoomNow(w);
  rhLeft = Math.round(CONFIG.perf.warmGpuRoomS * CONFIG.loop.stepHz);
  return true;
}

function rhRun(w: World): void {
  const dt = 1 / CONFIG.loop.stepHz;
  const n = Math.min(rhLeft, CONFIG.perf.warmGpuStepsPerFrame);
  for (let i = 0; i < n; i++) {
    perfBot.drive(w, input);
    input.latch(dt);
    w.step(input);
    warmGpuSteps++;
    if ((i + 1) % CONFIG.perf.warmGpuDrawEvery === 0) {
      w.draw(view.ctx, 1, view.backingScale, input.touchUi, touch);
      rhFlush();
      warmGpuDraws++;
    }
  }
  rhLeft -= n;
}

// Batch 69g: runs 125-126 still logged Mu's first-entry GPU jobs (220-355 ms, "addCommands",
// about 4 s and 8 s in, all 3 runners, none in round 2) after the rehearsal, which drew
// several world frames per animation frame on a canvas the loading card covers. Each frame's
// draw starts with a full-view fill, which lets the canvas drop the earlier draws of that frame
// unsent. Using the game canvas as an image source makes it send what it has recorded to the
// GPU; a 1 x 1 sink, cleared first so it keeps nothing, takes the copy. Under the card only.
let rhSink: OffscreenCanvasRenderingContext2D | null = null;
function rhFlush(): void {
  if (rhSink === null) {
    if (typeof OffscreenCanvas === 'undefined') return;
    rhSink = new OffscreenCanvas(1, 1).getContext('2d');
    if (rhSink === null) return;
  }
  rhSink.clearRect(0, 0, 1, 1);
  rhSink.drawImage(view.canvas, 0, 0, 1, 1);
  warmGpuFlushes++;
}

// Drop the rehearsal World and set back everything it shared with the game.
function endRehearsal(): void {
  warmGpuRunMs = performance.now() - rhT0;
  rh = null;
  rhSink = null;
  warmGpuSfx = sfx.played - rhSfx0;
  perfBot.stop(input);
  input.releaseAll();
  input.clearPresses();
  setCueSink(sfx);
  world.syncPlugs();
  rhLastT = 0;
  rhSettle = 0;
}

// Batch 57: the first world draw and the first cold-open draw happen here, under the loading
// card, not on the first frame of play (CI run 103: the first world frame's draw took
// 156.6 ms, worldDraws=1). The room's backdrop is baked first so the felt path is drawn too.
// Play's own first frame draws over this one.
let warmWorldMs = 0;
let warmColdMs = 0;
let warmTextMs = 0;
// Every font a canvas text call uses (doc.ts, hints.ts, ending.ts, gear.ts, arena.ts), and a
// line with the letters, digits and marks the game's strings use.
const WARM_FONTS: readonly string[] = [
  HINT_FONT,
  CONFIG.doc.stampFont,
  CONFIG.doc.stampFontTouch,
  CONFIG.doc.chapNum,
  CONFIG.doc.chapTitle,
  CONFIG.doc.chapSub,
  CONFIG.doc.cardTitle,
  CONFIG.doc.cardLatin,
  CONFIG.doc.cardNote,
  CONFIG.ending.promptFont,
  CONFIG.ending.titleFont,
  CONFIG.knight.panelFont,
  CONFIG.eliteArena.cardFont,
  CONFIG.eliteArena.cardSubFontTouch,
];
const WARM_TEXT = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 .,:;!?\'"()-/+%';
// Batch 69h: the caption warm-up line: the letters above plus every other mark the strings use.
const WARM_CAPTION = WARM_TEXT + ' \u00b7\u2026\u2191\u2193\u5875\u7121';
function warmDraw(): void {
  if (!CONFIG.perf.warmDraw) return;
  bakeRoomNow();
  const t0 = performance.now();
  world.draw(view.ctx, 0, view.backingScale, input.touchUi, touch);
  worldDraws++;
  const t1 = performance.now();
  coldOpen.draw(view.ctx, 0, view.backingScale, input.touchUi, world.art);
  const t2 = performance.now();
  // Batch 58: every canvas font drawn once here. The warm world draw above shows no text
  // (Hub, no stamp or card up), and run 104's first frame in Mu's room still drew for
  // 139.6 ms (worldDraws=2) while the Warden's room, entered after it, logged nothing.
  const g = view.ctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = CONFIG.doc.cardText;
  for (let i = 0; i < WARM_FONTS.length; i++) {
    g.font = WARM_FONTS[i]!;
    g.fillText(WARM_TEXT, 8, 24 + i * 4);
  }
  warmTextMs = performance.now() - t2;
  warmColdMs = t2 - t1;
  warmWorldMs = t1 - t0;
}

canvas.addEventListener('contextrestored', () => arena.bake.probeAll());

const onTap = (e: Event): void => {
  if (phase !== 'tap') return;
  // Batch 142: with the bestiary open, a key closes nothing and starts nothing.
  if (ui.bestiaryOpen) return;
  e.preventDefault();
  begin();
};
ui.card.addEventListener('pointerdown', onTap);
window.addEventListener('pointerdown', (e) => {
  ui.lastInput = e.pointerType === 'touch' ? 'touch' : 'mouse';
}, true);
window.addEventListener('keydown', () => {
  ui.lastInput = 'key';
}, true);
window.addEventListener('keydown', (e) => {
  // Batch 134: Space or Enter during the logo skips to the splash; the next one begins.
  if ((e.code === 'Space' || e.code === 'Enter') && intro !== null && intro.state === 0) {
    if (!e.repeat) intro.skip();
    return;
  }
  // A focused button takes Enter and Space itself. A held key presses nothing: it would
  // answer "erase your save?" on its own, or press Resume while Jump is still down.
  if (isButton(e.target) && (e.key === 'Enter' || e.key === ' ')) {
    if (e.repeat) e.preventDefault();
    return;
  }
  if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) onTap(e);
  if ((e.code === 'ArrowUp' || e.code === 'ArrowDown') && (phase === 'tap' || menuOpen) && !isTextField(e.target)) {
    e.preventDefault();
    ui.arrow(e.code === 'ArrowUp' ? -1 : 1, menuOpen);
    return;
  }
  // Batch 142: Escape closes the bestiary first, then the menu.
  if (ui.bestiaryOpen && !e.repeat && e.code === 'Escape') {
    ui.closeBestiary();
    return;
  }
  if (menuOpen && !e.repeat && (e.code === 'Escape' || (e.code === 'KeyP' && !isTextField(e.target)))) setMenu(false);
});

document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  if (!hidden) arena.bake.probeAll();
  syncPause();
  // Batch 140: soft save changes go out when the tab is hidden (phones often never fire pagehide).
  if (hidden) save.flush();
});
window.addEventListener('pagehide', () => {
  save.flush();
});

// Batch 148 (owner 2026-12-18, "esc in full page"): in full page (the game's or itch's
// fullscreen) the browser keeps Esc for leaving it, so the game never sees the key. Leaving
// full page (the page shrinks from the whole screen) pauses instead, so Esc still stops play.
const fullPage = (): boolean => window.innerWidth >= screen.width - 1 && window.innerHeight >= screen.height - 1;
let wasFullPage = fullPage();
let resizeTimer = 0;
window.addEventListener('resize', () => {
  const full = fullPage();
  if (wasFullPage && !full && phase === 'play' && !menuOpen) setMenu(true);
  wasFullPage = full;
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const before = view.backingScale;
    view.fit();
    layoutControls();
    layoutCaptions();
    if (view.backingScale !== before && phase !== 'tap') rebake();
    checkOrientation();
  }, 120);
});

// The button diamond at the view's scale for it (view.btnK). Batch 141: the see-through
// buttons sit on top of the picture, which fills the screen's width. Load and resize only.
function layoutControls(): void {
  const I = CONFIG.input;
  const k = view.btnK;
  const st = document.documentElement.style;
  st.setProperty('--jump', Math.round(I.jumpButtonPx * k) + 'px');
  st.setProperty('--btn', Math.round(I.buttonPx * k) + 'px');
  st.setProperty('--d-gap', Math.round(I.diamondGapPx * k) + 'px');
  st.setProperty('--d-margin', Math.round(k < 1 ? I.bandMarginPx : I.diamondMarginPx) + 'px');
  // Batch 141: both cameras show what the view shows.
  world.setViewW(view.logicalW);
  coldOpen.setViewW(view.logicalW);
}

// Batch 137 (owner playtest 22:21, "the captions block sight"; chose "fit to bar, bar grows"):
// captions are sized to the game view and sit inside its letterbox bars, the narrator's in the
// bottom bar and Mu's in the top one. Batch 139: where two lines do not fit the bottom bar
// (phones), View.fit keeps a strip under the view and the caption uses bar plus strip; the bars
// keep their size (grown, they covered the floor and the dustball on it).
// Runs on load and resize only (it reads layout).
function layoutCaptions(): void {
  const C = CONFIG.captions;
  const r = canvas.getBoundingClientRect();
  if (r.height <= 0) return;
  const font = Math.max(C.minFontPx, Math.min(C.maxFontPx, Math.round(r.height * C.fontK)));
  const box = Math.ceil(font * C.lineK * C.lines + C.padPx * 2);
  const bar = CONFIG.doc.bar * (r.height / CONFIG.view.height);
  const zone = bar + view.captionStripPx;
  world.doc.barPx = CONFIG.doc.bar;
  const st = root.style;
  st.setProperty('--cap-font', font + 'px');
  st.setProperty('--cap-w', Math.round(r.width - C.marginPx * 4) + 'px');
  st.setProperty('--cap-x', Math.round(r.left + r.width / 2) + 'px');
  st.setProperty('--cap-bottom', Math.round(window.innerHeight - r.bottom - view.captionStripPx + Math.max(0, (zone - box) / 2)) + 'px');
  st.setProperty('--cap-top', Math.round(r.top + Math.max(0, (bar - box) / 2)) + 'px');
  st.setProperty('--cap-h', box + 'px');
  st.setProperty('--notice-top', Math.round(r.top + C.noticeY * (r.height / CONFIG.view.height)) + 'px');
}

// The start card names the input he uses, also when that changes while the card is up.
function startText(saved: boolean): string {
  return str(saved ? (input.touchUi ? 'boot.continue' : 'boot.continueDesk') : input.touchUi ? 'boot.tap' : 'boot.tapDesk');
}
input.onTouchUi = () => {
  if (phase === 'tap' && ui.card.classList.contains('tap')) ui.showCard(startText(mode === 'game' && save.data.flags['coldOpenDone'] === 1), true);
};

// Batch 134 (CONFIG.intro): the V logo, then the splash under a see-through "Tap to begin"
// card. The test harness scenes (?scene=) keep the plain card.
// Batch 141 (owner 2026-12-15, "I see neither save point nor continue button"): with a save
// the card says "Tap to continue" and a "New game" button shows (second tap erases the save).
function tapCard(): void {
  setFlag(ui.card, 'over-splash', CONFIG.intro.on && mode === 'game');
  const saved = mode === 'game' && save.data.flags['coldOpenDone'] === 1;
  ui.showCard(startText(saved), true);
  ui.showNewGame(saved);
  ui.showBestiaryButton(CONFIG.bestiary.on && mode === 'game');
}

// Batch 142 (owner 2026-12-15): the bestiary, over the title and (08:21 "also in the pause
// menu") over the pause menu. Every creature met shows its card text and its picture, drawn by
// the game's sprites; the rest show as not met. On the title it reads the save's field-guide
// bits and bakes the sprites if the game has not started yet (the same bake the loading card
// does), after the list is on screen; in the pause menu it reads the run's own bits.
function openBestiary(): void {
  if (ui.bestiaryOpen || !CONFIG.bestiary.on) return;
  if (phase !== 'tap' && !menuOpen) return;
  const met = phase === 'tap' ? metFromFlags(save.data.flags) : metFromBits(world.doc.seen, world.doc.seen2);
  const entries: BestiaryEntry[] = [];
  // Batch 143: every size bar on one scale, the longest creature filling the track.
  const track = trackPx();
  for (const k of BESTIARY_ORDER) entries.push({ met: (met & (1 << k)) !== 0, text: cardText(k), size: lengthPx(k) / track, sizeText: mmText(lengthPx(k)) });
  const you = { size: dustLengthPx() / track, sizeText: mmText(dustLengthPx()) };
  const B = CONFIG.bestiary;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pics = ui.openBestiary(entries, metCount(met) + ' ' + str('best.of') + ' ' + BESTIARY_ORDER.length + ' ' + str('best.met'), B.picW, B.picH, dpr, you);
  if (metCount(met) === 0) return;
  requestAnimationFrame(() => {
    if (world.art === null) rebake();
    const art = world.art;
    if (art === null) return;
    let drawn = 0;
    for (let i = 0; i < pics.length; i++) {
      const c = pics[i];
      if (c === null || c === undefined) continue;
      const g = c.getContext('2d');
      if (g === null) continue;
      if (drawSpecimen(g, art, BESTIARY_ORDER[i]!, c.width, c.height, (x) => {
        x.translate(0, -coldOpen.floorY);
        coldOpen.drawMu(x, 0);
      })) drawn++;
    }
    bestiaryDrawn = drawn;
  });
}
if (CONFIG.intro.on && mode === 'game') {
  ui.showCard(null, false);
  intro = new Intro(root, tapCard);
  // The player has seen the logo in this sitting: straight to "Tap to continue".
  if (codeLoaded) intro.skip();
} else {
  tapCard();
}
requestAnimationFrame(frame);

// Test hooks (listed in README). Read-only except the dev actions marked "dev".
const game = {
  version: CONFIG.save.version,
  state: () => ({
    phase,
    paused: loop.paused,
    menuOpen,
    rotateBlock,
    hidden,
    x: mode === 'arena' ? arena.x : inWorld ? world.player.x : coldOpen.x,
    y: mode === 'arena' ? arena.y : inWorld ? world.player.y : coldOpen.y,
    camX: mode === 'arena' ? arena.cam.x : inWorld ? world.cam.x : coldOpen.cam.x,
    camY: mode === 'arena' ? arena.cam.y : inWorld ? world.cam.y : coldOpen.cam.y,
    // Batch 141: the view's logical width now (read-only).
    viewW: view.logicalW,
    // Batch 142: the bestiary is open; pictures drawn when it last opened.
    bestiaryOpen: ui.bestiaryOpen,
    bestiaryDrawn,
    onGround: mode === 'arena' ? arena.onGround : inWorld ? world.player.onGround : coldOpen.onGround,
    scene: mode === 'arena' ? arena.scene : inWorld ? 'world' : 'game',
    world: {
      room: world.room.id,
      // Batch 141: the lint nest's plate drawn last frame (0 none, 1 name, 2 rest and save).
      nestPlate: world.nestPlate,
      nestX: world.room.nestX,
      // Batch 47: fleas alive, shots fired, orbs popped.
      fleas: world.fleas.pool.count,
      fleaShots: world.fleas.shots,
      orbsPopped: world.fleas.popped,
      // Batch 48: roaches alive, slams.
      roaches: world.roaches.pool.count,
      roachSlams: world.roaches.slams,
      wardenFight: world.warden.fightOn,
      chapterOn: world.doc.blocking(),
      // Batch 93: the ending's state, its sunbeam x, the player's x, Mu's fight, the felt atlas.
      endState: world.ending.state,
      endSunX: world.ending.sunX,
      px: world.player.x,
      muOn: world.mu.on,
      endArt: world.art !== null && world.art.ending !== null,
      wardenStrikes: world.warden.strikes,
      pstate: world.player.state,
      wisps: world.player.wisps,
      dust: world.player.dust,
      healing: world.player.healT,
      heals: world.player.heals,
      drifts: world.player.drifts,
      // Batch 150: the first slash done (mouse test).
      slashUsed: world.player.used[0],
      drifting: world.player.drifting,
      hurts: world.player.hurts,
      hazardHits: world.player.hazardHits,
      deaths: world.player.deaths,
      mites: world.mites.pool.count,
      kills: world.kills,
      motes: world.motes.count,
      motesTaken: world.motesTaken,
      rests: world.rests,
      gearOpen: world.gear.open,
      dustCap: world.player.dustCap,
      hairballs: world.hairballs.pool.count,
      nestRoom: world.nestRoom.id,
      fightOn: world.arena.fightOn,
      eliteHp: world.arena.elite !== null ? world.arena.elite.hp : 0,
      eliteDone: world.arena.eliteDone,
      cableCut: world.arena.cableCut,
      lensOwned: world.arena.lensOwned,
      lensX: world.arena.lensX,
      bursts: world.hairballs.bursts,
      weapon: world.player.weapon,
      finishers: world.player.finishers,
      hitStops: world.hitStops,
      heavies: world.player.heavies,
      charged: world.player.charged,
      pips: world.player.pips,
      shots: world.player.shots,
      flips: world.player.flips,
      boltHits: world.boltHits,
      hairballKills: world.hairballKills,
      rolls: world.hairballs.rolls,
      spits: world.hairballs.spits,
      snares: world.player.snares,
      snared: world.player.snareT > 0,
      remnantRoom: world.remnantRoom,
      remnantDust: world.remnantDust,
      remnantBreaks: world.remnantBreaks,
      remnantSweeps: world.remnantSweeps,
      fading: world.fadeT >= 0,
      minTellS: world.mites.minTellSeen / CONFIG.loop.stepHz,
      poolMisses: world.mites.pool.misses + world.motes.misses + world.flecks.misses + world.hairballs.pool.misses + world.hairballs.strands.misses + world.hairballs.darts.misses,
    },
    cold: {
      phase: coldOpen.phase,
      t: coldOpen.total,
      muX: coldOpen.muX,
      firstTarget: coldOpen.firstTarget,
      learnedTarget: coldOpen.learnedTarget,
      dodges: coldOpen.dodges,
      bumps: coldOpen.bumps,
      swallowed: coldOpen.swallowed,
      // Batch 102: the felt family and dustball can draw (switch on, sprites baked).
      felt: CONFIG.felt.coldOpenOn && world.art !== null && world.art.ending !== null && world.art.dust !== null,
      // Batch 106: the hub is baked in felt (the cold open and the world draw it).
      hubFelt: world.art !== null && world.art.roomReady(HUB),
    },
    rung: view.rung,
    pixelRatio: view.pixelRatio(),
    hairTier: view.hairTier,
    saveAvailable: save.available,
    voice: speech.voiceOn,
    masterGain: audio.master === null ? -1 : audio.master.gain.value,
    reduceMotion: world.reduceMotion,
    clipsDecoded: voice.decoded,
    clipsPlayed: voice.clipsPlayed,
    clipsFetched: voice.fetched,
    clipsFetchFailed: voice.fetchFailed,
    sfxReady: sfx.ready,
    sfxPlayed: sfx.played,
    audioCtx: audio.ctx === null ? 'none' : audio.ctx.state,
    sfxBuildMs: sfx.buildMs,
    sfxBuildMaxStepMs: sfx.buildMaxStepMs,
    warmWaitMs,
    warmWorldMs,
    warmColdMs,
    warmTextMs,
    warmGpuMs,
    warmGpuSteps,
    warmGpuDraws,
    warmGpuEntries,
    warmGpuCapped,
    warmGpuSfx,
    warmGpuFlushes,
    warmGpuRunMs,
    warmGpuSettleMaxMs,
    warmGpuCaptions: rhCaptions,
    humLevel: sfx.humLevel,
    humWrites: sfx.humWrites,
    rogue: { stepThroughs: world.player.stepThroughs, flurries: world.player.flurries, evades: world.player.evades, crits: world.crits, pockets: world.gear.pockets, worn: world.gear.mask(), pinX: world.pinX, abilityOn: input.abilityVisible },
    fight: { prismOn: world.prism.fightOn, prismHp: world.prism.hp, muOn: world.mu.on, muPhase: world.mu.phase, muPhases: world.mu.phases, muSpots: world.mu.spots, muHeat: world.mu.heat, wardenOn: world.warden.fightOn, wardenHp: world.warden.members[0]!.hp, deaths: world.player.deaths, botSteps: perfBot.steps },
    dash: { owned: world.player.airDash, dashes: world.player.airDashes, spent: world.player.airDashSpent },
    mage: { blinks: world.player.blinks, arcs: world.player.arcs, barrierUp: world.player.barrierUp, soaks: world.player.barrierSoaks, worn: world.gear.mask(), staticK: world.player.staticK },
    prism: { fightOn: world.prism.fightOn, done: world.prism.done, hp: world.prism.hp, state: world.prism.state },
    compress: { owned: world.player.compress, pellet: world.player.compressed, slamming: world.player.slamming, bodyH: world.player.bodyH, compresses: world.player.compresses, slams: world.player.slams, webBreaks: world.webBreaks },
    music: { fetches: musicFiles.fetches, fetchFailures: musicFiles.failures, on: music.available, playing: music.playing, decoded: music.decoded, held: music.decodedCount, errors: music.decodeErrors, starts: music.starts, stings: music.stings, duckWrites: music.duckWrites, evictions: music.evictions },
    caption: speech.currentKey,
    particles: arena.particles.count,
    boxes: arena.boxes.count,
    poolMisses: arena.particles.misses + arena.boxes.misses,
    bakeLayers: arena.bake.size(),
    bakeRebuilds: arena.bake.rebuilds,
    touchUi: input.touchUi,
    moveX: input.moveX,
    downHeld: input.held[A.Down] === 1,
    errorShown: ui.errorShown,
  }),
  steps: () => loop.steps,
  draws: () => loop.draws,
  rafTicks: () => rafTicks,
  gameTime: () => gameTime,
  perf: () => ({
    pass: perf.pass(),
    p95: perf.soakP95(),
    worst: perf.soakWorst,
    frames: perf.soakFrames,
    long: perf.soakLong,
    heapGrowthMb: perf.heapGrowthMb(),
    heapMb: perf.heapNowMb,
    calls: perf.drawCalls,
    fps: perf.soakFps(),
    emaFps: 1000 / perf.intervalMs,
    line: perf.line(),
  }),
  // dev: perf soak control for the perf runs.
  perfReset: () => perf.resetSoak(),
  perfSample: () => perf.sampleHeap(),
  // dev: the real heaviest scenes for the perf runs (batch 31): 'mu' = the three-phase Mu
  // fight held in phase 3, 'warden' = the Warden fight held in its late mode; a bot plays.
  // Batch 45: 'mu4' = the four-phase fight (Draft Dash owned) held in phase 4.
  // Batch 54: 'rush' = the four-room rush's Mu (T0 kit, no cords cut: pace, heavy hits,
  // Roach Sentinels from phase 1), held in its last phase.
  // Batch 64: 'prism' = the Sunbeam Prism fight in R6 (desk art), held in phase 2.
  perfFight: (kind: 'mu' | 'mu4' | 'warden' | 'rush' | 'prism') => {
    mode = 'game';
    speech.stopAll();
    if (kind === 'prism') enterPrismSet();
    else if (kind === 'rush') enterRush();
    else if (kind === 'mu' || kind === 'mu4') enterMu3(kind === 'mu4');
    else {
      enterWardenSet();
      const r4 = ROOMS[RoomId.R4]!;
      world.player.place(r4.wardenX + CONFIG.warden.startInPx + 60, r4.floorY);
    }
    perfBot.start(kind === 'warden' ? PerfFight.Warden : kind === 'prism' ? PerfFight.Prism : PerfFight.Mu);
  },
  perfBotSteps: () => perfBot.steps,
  // dev: the perf control, drawing switched off while play goes on (batch 31).
  perfDrawOff: (on: boolean) => {
    perfDrawOff = on;
  },
  // dev: scene switch for the perf runs.
  setScene: (s: SceneName) => {
    perfBot.stop(input);
    mode = 'arena';
    arena.setScene(s);
  },
  // dev: replay the cold open from the start (clears its done flag).
  replayColdOpen: () => {
    delete save.data.flags['coldOpenDone'];
    mode = 'game';
    speech.stopAll();
    coldOpen.reset();
    inWorld = false;
  },
  // dev: put the dustball in a room (0 hub, 1 R1, 2 R3) at x (and feet y, default floor).
  // dev: the Compress test room (batch 24).
  compressTest: () => enterCompressTest(),
  rogueTest: () => enterRogueTest(),
  // Batch 38: the Draft Dash test room (dev).
  dashTest: () => enterDashTest(),
  // Batch 42: the Mage test room (dev).
  mageTest: () => enterMageTest(),
  // Batch 47: the Static Flea test room (dev).
  fleaTest: () => enterFleaTest(),
  // Batch 48: the Roach Sentinel test room (dev).
  roachTest: () => enterRoachTest(),
  // Batch 45 (dev): Mu's Heat to the start of phase n (a running fight only).
  muToPhase: (n: number) => world.mu.toPhase(n),
  // Batch 93: dev and tests: overheat a running Mu fight now (the ending starts as in play).
  muOverheat: () => world.mu.overheatNow(),
  // Batch 137: the letterbox bars' height now, logical px (captions sit inside them).
  docBar: () => world.doc.barPx,
  enterRoom: (id: number, x: number, y?: number) => {
    mode = 'game';
    world.enter(ROOMS[id]!, x, y);
    inWorld = true;
  },
  // Batch 141 (read-only): the current room's width, room px.
  roomW: () => world.room.w,
  // dev: set a permanent gain by index (gains.ts), as if earned.
  setGain: (id: number) => world.gain(id),
  gains: () => Array.from(world.gains),
  // Batch 69d: every room's plug matches the game's gains (the rehearsal's World opened them).
  plugsMatchGains: () => ROOMS.every((r) => r.plugSolid < 0 || r.solids[r.plugSolid * 4] === (world.gains[r.plugGain] === 1 ? GATE_OPEN_X : r.plugX)),
  // dev: set health and Dust for the loop tests.
  setWisps: (n: number) => {
    world.player.wisps = n;
  },
  setDust: (n: number) => {
    world.player.dust = n;
  },
  // dev: remove the room's mites so one enemy can be tested alone.
  clearMites: () => world.mites.pool.releaseAll(),
  // dev: speech test lines.
  say: (sp: SpeakerId, key: StringKey) => speech.say(sp, key, gameTime),
  // dev: blank every baked layer as Android would.
  loseBakes: () => arena.bake.debugLoseAll(),
  // dev: save flag and code.
  setFlag: (k: string, v: number) => {
    save.data.flags[k] = v;
    return save.write();
  },
  flags: () => ({ ...save.data.flags }),
  // Batch 140 (read-only): storage writes done, and whether a soft change is waiting.
  saveWrites: () => save.writes,
  saveDirty: () => save.dirty,
  saveCode: () => save.code(),
  loadCode: (c: string) => save.loadCode(c),
  newGame: () => save.clear(),
  // dev: throw inside one step to prove the loop survives errors.
  throwOnce: () => {
    throwOnce = true;
  },
  // dev: show the Ability button as a weapon would.
  setAbility: (on: boolean) => input.setAbilityVisible(on),
};
export type GameHooks = typeof game;
(window as unknown as { __game: GameHooks }).__game = game;
