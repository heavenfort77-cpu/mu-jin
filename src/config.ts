// 無塵 Mu-jin: the one CONFIG block.
// Every speed, colour, timing and player-facing string lives here.
// Owner decisions are noted beside the value they set, with their date.

export const CONFIG = {
  bestiary: {
    // Up and Down scroll the open list by this many px per press (and per key repeat).
    keyScrollPx: 80,
    // Batch 142 (owner 2026-12-15): the Bestiary button on the title screen. Off hides it.
    on: true,
    // An entry's picture, CSS px wide and high.
    picW: 132,
    picH: 96,
    // The creature fills at most this share of the picture.
    fill: 0.8,
    // The line its feet stand on, as a share of the picture's height.
    floorK: 0.86,
    // Small creatures are drawn at most this many times their size in play.
    maxZoom: 2.5,
    // Batch 143 (owner 2026-12-15, "add a size bar to the bestiary"): under each met entry, a
    // bar for the creature's longest side and one for the dustball's, on one scale for every
    // entry (the largest creature fills the track). Off hides the bars.
    sizeBar: true,
    // The bars' height, CSS px.
    sizeBarH: 6,
    // A bar is never drawn thinner than this, CSS px.
    sizeBarMinPx: 2,
    // The empty track behind a bar.
    sizeTrackCol: 'rgba(240,220,191,0.14)',
    // The creature's bar.
    sizeCreatureCol: 'rgba(226,173,126,0.95)',
    // The dustball's bar.
    sizeYouCol: 'rgba(244,236,223,0.75)',
  },
  view: {
    // Logical width of the game view in px (GDD 13: desktop master 960x540).
    width: 960,
    // Logical height of the game view in px.
    height: 540,
    // Batch 141 (owner 2026-12-15, "fill the whole screen"): on a touch screen in landscape
    // the view may widen up to this many logical px to fill the screen's width (rooms are at
    // least 1920 wide). Past it the view is centred with black at the sides.
    touchMaxWidth: 1800,
    // Pixel-ratio valve steps, highest first (owner decision 40, 2026-12-09).
    pixelRatioSteps: [1.5, 1.25, 1.0] as const,
    // Short side of the screen in CSS px below which the phone hair tier is used (decision 39).
    phoneHairTierMaxShortSidePx: 500,
    // Background colour behind the letterboxed view.
    letterboxColour: '#0b0a09',
  },

  loop: {
    // Logic step rate in Hz (GDD 13: fixed 60 Hz steps).
    stepHz: 60,
    // Largest frame delta fed to the loop, in seconds (studio rule 27).
    maxDeltaS: 0.05,
    // Draw cap in fps on 120 Hz screens (owner decision 42, 2026-12-09).
    drawCapFps: 60,
    // A frame may arrive this many ms early and still count as a draw slot.
    drawSlotToleranceMs: 4,
  },

  tier: {
    // Own-work budget per frame in ms (owner decision 46, 2026-12-09).
    budgetMs: 10,
    // Frames measured under the boot card to pick the rung and pixel ratio.
    calibrateFrames: 90,
    // Frames skipped before measuring, so first-use costs are not counted.
    calibrateWarmupFrames: 20,
  },

  perf: {
    // Samples kept in the perf meter's ring (10 s at 60 fps).
    ringSize: 600,
    // Gate: p95 own work in ms must be at or under this (decision 46).
    p95MaxMs: 10,
    // Gate: no frame's own work over this many ms (decision 46).
    worstMaxMs: 25,
    // Gate: heap growth allowed over a soak, in MB, before memory counts as not flat.
    heapGrowthMaxMb: 2,
    // How often the perf line text refreshes, in ms.
    lineRefreshMs: 500,
    // Frames over this many ms are logged with what happened just before.
    longFrameLogMs: 100,
    // Batch 54: frames over this many ms are also logged (console, read by the perf run) with
    // the event marks of the 200 ms before; the count above (long=) stays at longFrameLogMs.
    logFrameMs: 25,
    // Batch 57: draw the world and the cold open once under the loading card (first-draw
    // cost, 156.6 ms in CI run 103, moved off the first frame of play). Off = as before.
    warmDraw: true,
    // Batch 69d (runs 119-122): the first play of each fight in a page waited 0.3-1.2 s on the
    // GPU building its shader pipelines (Skia Graphite createGraphicsPipeline, SkSL to WGSL);
    // round 2 of the same fights: 12-48 ms. Under the loading card a throwaway World plays
    // each perf fight set with the perf bot, silent, drawn on the game canvas, then every
    // room; the card then waits for the GPU to settle. Off = as before. URL warmgpu=0 = off.
    warmGpu: true,
    // Perf ladder 6 (2026-12-15): a room's backdrop is baked again on every entry, one image per
    // screen, and an image is only sent to the graphics chip the first time it is drawn, which
    // for the screens beyond the first is when the camera reaches them, in play. On = each
    // screen is drawn once (1 px) right after it is baked, under the fade or card. URL prime=0 = off.
    // Result (CI run 173, the control shard with this off): 28 first draws of a room screen in
    // play cost 0.1-2.6 ms each, none over 10 ms. The idea was wrong, so this stays OFF.
    primeChunks: false,
    // Game seconds each fight set is rehearsed (run 122: the Warden's late pipelines first
    // came about 17 s into the fight, Mu's about 9-10 s in).
    warmGpuFightS: 20,
    // Game seconds each room is rehearsed (no bot: its enemies act, the dustball stands).
    warmGpuRoomS: 2,
    // Where the dustball stands in a room with no nest (room px from the left).
    warmGpuRoomX: 120,
    // Logic steps run per frame of the rehearsal.
    warmGpuStepsPerFrame: 60,
    // Logic steps between two rehearsal draws.
    warmGpuDrawEvery: 10,
    // The card then waits for this many drawn frames in a row...
    warmGpuSettleFrames: 10,
    // ...each this many ms or less after the one before (the GPU has caught up)...
    warmGpuSettleMs: 25,
    // ...capped: rehearsal and settle together end after this many seconds (a slow phone
    // GPU still reaches play; what was not rehearsed then compiles in play, as before).
    warmGpuCapS: 8,
  },

  camera: {
    // Follow smoothing per step, 0..1 (Hollow Knight style follow, decision 47).
    followLerp: 0.12,
    // Look-ahead distance in px toward the facing / moving side.
    lookAheadPx: 90,
    // How fast the look-ahead turns around, 0..1 per step.
    lookAheadLerp: 0.05,
    // Vertical offset so the player sits a little below centre, in px.
    verticalBiasPx: 40,
    // Largest room size in screens per axis (decision 47).
    maxRoomScreens: 4,
  },

  input: {
    // Floating stick radius in CSS px.
    stickRadiusPx: 56,
    // Stick dead zone as a fraction of the radius.
    stickDeadZone: 0.18,
    // Down counts only past this angle below horizontal, in degrees (decision 49).
    downMinAngleDeg: 60,
    // Down counts only past this fraction of the radius (decision 49).
    downMinRadius: 0.5,
    // Smallest touch target in CSS px (studio rule: 44 px).
    minTargetPx: 44,
    // Jump button diameter in CSS px (biggest, at the bottom of the diamond; decision 50).
    jumpButtonPx: 84,
    // Other diamond buttons' diameter in CSS px.
    buttonPx: 64,
    // Gap between diamond buttons in CSS px.
    diamondGapPx: 10,
    // Margin of the diamond from the screen's right and bottom edges, in CSS px.
    diamondMarginPx: 24,
    // Smallest margin of the diamond from the screen's edges, CSS px: on a short screen
    // the diamond shrinks (never below the 44 px target) to keep it top and bottom.
    bandMarginPx: 8,
    // Batch 141: the buttons now sit on top of the picture, so the diamond is at most this
    // share of the screen's height (buttons never below the 44 px target). 0.5 gives 50 px
    // buttons and a 65 px Jump on a 360 px high phone.
    diamondMaxScreenK: 0.5,
    // Hold time in s before Slash becomes the signature (GDD 3).
    slashHoldS: 0.35,
  },

  save: {
    // Browser storage key for the one save slot (decision 74).
    storageKey: 'mujin.save.v1',
    // Current save format version; older saves are upgraded, never wiped (decision 77).
    version: 1,
    // Prefix on save codes so a pasted code is recognisable.
    codePrefix: 'MUJIN1:',
    // Marks a save code left in window.name for the page's next load (loading a code reloads
    // the page; window.name outlives that even where storage is blocked).
    handoverPrefix: 'mujin.load|',
  },

  speech: {
    // Narrator lines start at most this often, start to start, s. Was 15 (decision 119); the
    // owner, 2026-12-12 (decision 144): "refer to documentary, they almost never stop
    // comment". Lines run about 4-6 s, so this leaves short pauses between them.
    narratorMinGapS: 6,
    // A waiting narrator line is dropped after this many seconds (decision 120).
    narratorStaleS: 6,
    // A waiting Mu line is dropped after this many seconds. 12 (was 4): Mu now waits for the
    // narrator's line to end (decision 148), and the longest lines run about 9 s.
    muStaleS: 12,
    // Queue capacity per speaker.
    queueSize: 8,
    // Fallback seconds per word when the browser has no speech, for caption timing.
    captionSecondsPerWord: 0.38,
    // Shortest caption time in s.
    captionMinS: 1.6,
    // Mu's voice rate (browser speech).
    muRate: 1.05,
    // Mu's voice pitch.
    muPitch: 0.6,
    // Narrator's voice rate: slower, documentary deadpan (decision 117).
    narratorRate: 0.88,
    // Narrator's voice pitch.
    narratorPitch: 0.95,
    // Seconds a caption stays after a recorded clip ends.
    clipTailS: 0.4,
    // Batch 60 (owner, 2026-12-13, decision 153: no audio inside the page): narrator clips are
    // files beside index.html (narrator/KEY.mp3). Clip keys starting with this are fetched and
    // decoded under the loading card, before the cold open.
    // Batch 151: also decoded at the start and kept: a shout must sound at once.
    clipShoutPrefix: 'n.shout.',
    clipBootPrefix: 'n.open.',
    // After the boot clips, the rest are fetched one at a time in the background, this many
    // ms apart, and kept as compressed bytes (about 4 MB) until their line comes up.
    clipTrickleGapMs: 40,
  },

  audio: {
    // Master gain at full intensity.
    masterGain: 0.8,
    // Voice bus gain (recorded narrator clips).
    voiceGain: 0.9,
    // Sound-effect bus gain.
    sfxGain: 0.7,
    // Voices that can sound at once (fixed pool of gain nodes, round robin).
    sfxVoices: 8,
    // Shortest gap in s before the same sound may start again (a swarm of tells, batch 25).
    sfxMinGapS: 0.05,
    // Longer gaps for sounds a swarm repeats (the den's mites tell several times a second).
    sfxGapS: { tellSmall: 0.25, popKill: 0.1, hitThud: 0.06, moteTick: 0.03, hairWhirr: 0.12 } as Readonly<Record<string, number>>,
    // Batch 34: a rolling hairball's whirr repeats this often, s.
    rollWhirrS: 0.25,
    // Batch 90 (proposals): footsteps on (a soft patter while walking on the ground), one
    // every stepEveryS; a landing plays the felt land at a fall speed of landMinVy px/step or more.
    stepsOn: true,
    stepEveryS: 0.3,
    landMinVy: 4,
    // Enemy and trap sounds play at full level within this many px of the dustball.
    cueFullPx: 480,
    // ...and fade to silence at this distance (one screen; batch 25).
    cueRangePx: 960,
    // Mu's motor hum when Mu is right beside the dustball (0..1).
    humNear: 0.5,
    // Hum when Mu is offstage, through the walls (GDD 9).
    humFar: 0.06,
    // Distance in px at which the hum has fallen to humFar.
    humRangePx: 900,
    // Hum changes smaller than this are not written to the audio graph.
    humStep: 0.02,
    // Time constant in s for hum level changes.
    humGlideS: 0.25,
    // Most real seconds the loading card waits for sounds and clips before play starts.
    warmCapS: 3,
    // Batch 32: sound-bank build time per frame, ms: under the loading card, and in play
    // when the card's cap ran out first (before, the bank then never finished: silence).
    sfxWarmBudgetMs: 12,
    sfxPlayBudgetMs: 4,
    // Batch 112: samples of one preset rendered per build step (a slice, not a whole preset).
    sfxSliceSamples: 2048,
  },

  // Clump Compress (batch 24; GDD 7: the Mothball Warden's gain). Down + Ability: a pellet on
  // the ground, a slam in the air. Numbers are studio proposals.
  // Draft Dash (T2, GDD 7; batch 38, all values proposals): press Jump again in the air to
  // dash straight along; holding Jump after it drifts as before.
  dash: {
    // Off: no dash even when owned.
    on: true,
    // Rush speed, px per step, and its length, s (about 165 px).
    speed: 11,
    dashS: 0.25,
    // Untouchable for this long at its start, s.
    iframeS: 0.08,
    // One dash per airtime; landing and wall-cling give it back. A melee hit in the air does
    // too (GDD 7 proposal).
    resetOnHit: true,
  },
  compress: {
    // Compress works at all once owned (switch for unapproved changes).
    on: true,
    // Pellet terrain box height, px (normal 26): fits a crack 16-25 px tall.
    pelletH: 14,
    // Pellet run speed, share of normal.
    pelletSpeed: 0.6,
    // Slam fall speed, px per step (normal fastest fall 12).
    slamVy: 16,
    // Needle-hits the slam's landing deals, counted as a heavy blow (breaks guards).
    slamHits: 2,
    // Slam hit box at the feet: width, height above the feet, depth below, px.
    slamWide: 130,
    slamTall: 34,
    slamBelow: 6,
    // Pellet drawing: width and height scale of the dustball.
    drawSx: 0.8,
    drawSy: 0.5,
    // Cobweb drawing: colour and the spacing of its threads, px.
    colWeb: 'rgba(225,225,215,0.75)',
    webStepPx: 12,
  },

  // Music (decision 146, batch 23b): the owner's Gemini score as loops (scripts/music).
  // Cue keys: theme, home, thicket, tangle (thicket in danger), den, boss, mu, ending,
  // underbed, sting. Room order: Hub, R1, R3, R7, R4 (RoomId). Mapping: studio proposals.
  music: {
    // Music plays at all. Shipped as files music/KEY.mp3 beside index.html (decision 147,
    // owner, 2026-12-12: separate files in the itch zip, not inside the page).
    on: true,
    // Music bus gain: the loops are at -18 LUFS, so 0.4 sits about 8 dB under the narrator.
    gain: 0.4,
    // Share of the music gain kept while the narrator speaks (0.5 is about -6 dB).
    duckGain: 0.5,
    // Time constant in s of the duck going down when a line starts.
    duckAttackS: 0.08,
    // Time constant in s of the music coming back after a line.
    duckReleaseS: 0.6,
    // Crossfade in s between two cues (slow: the thicket pair has different tempos).
    crossfadeS: 2.5,
    // Fade out in s when the game asks for silence (R7 before the fight).
    fadeOutS: 1.5,
    // Short ramp in s that clears a slot still fading before a new cue starts on it.
    clearS: 0.03,
    // Decoded cues kept at once (about 11 MB per 60 s loop; the sting is tiny).
    cacheMax: 4,
    // Cues decoded right after the audio unlock.
    bootCues: ['theme', 'home', 'sting'] as readonly string[],
    // Cues that pick up where they left off when they come back (rooms, not fights).
    resume: ['home', 'thicket', 'tangle', 'den', 'underbed', 'shelf', 'desk', 'cables', 'sill', 'toybox', 'bin'] as readonly string[],
    // (R8, batch 28: the Laundry Pile reuses 'home', the warm room cue, as a proposal.)
    // Each room's cue ('' = silence: R7 waits with Mu's hum until the fight).
    // Batch 92 (owner's Gemini tracks, 2026-12-14): R5 shelf, R6 desk, R9 cables, R10 sill,
    // R11 toybox, R12 bin (were the den, thicket, underbed, home, tangle, underbed stand-ins).
    roomCues: ['home', 'thicket', 'den', '', 'underbed', 'home', 'shelf', 'desk', 'cables', 'sill', 'toybox', 'bin'] as readonly string[],
    // A room's cue while danger lasts ('' = no change).
    dangerCues: ['', 'tangle', '', '', '', 'tangle', '', 'tangle', 'tangle', '', 'tangle', 'tangle'] as readonly string[],
    // Seconds danger lasts after the last attack tell on screen.
    dangerHoldS: 8,
    // Cues decoded when a room is entered.
    preloadByRoom: [['home'], ['thicket', 'tangle', 'boss'], ['den', 'boss'], ['mu', 'ending'], ['underbed', 'boss'], ['home', 'tangle'], ['shelf'], ['desk', 'tangle', 'prism'], ['cables', 'tangle'], ['sill'], ['toybox', 'tangle'], ['bin', 'tangle']] as readonly (readonly string[])[],
    // Cold open, ending, Mu fight, Warden fight, hairball fights (Elite and Matriarch).
    coldOpenCue: 'theme',
    endingCue: 'ending',
    muCue: 'mu',
    wardenCue: 'boss',
    bossCue: 'boss',
    // Batch 92: the Sunbeam Prism fight's own cue (was the hairball fights' boss cue).
    prismCue: 'prism',
    // The wonder sting's key, and its gain on the music bus; it plays on a chapter card.
    stingCue: 'sting',
    stingGain: 1.0,
  },

  // Sound presets (GDD 12): felt for the dust, clean digital for Mu. Tonal sweeps only.
  // Layer: wave, f0 -> f1 Hz, dur s, gain, delay s, attack s, vibrato Hz and cents.
  // Every gameplay-critical sound has a 1-4 kHz layer (laptop speakers).
  sfx: {
    // Dustball footstep patter: soft low tap plus a faint brush tick.
    feltStep: { peak: 0.25, layers: [{ wave: 'sine', f0: 520, f1: 380, dur: 0.04, gain: 1 }, { wave: 'tri', f0: 1600, f1: 1300, dur: 0.02, gain: 0.3 }] },
    // Jump: a rising puff.
    feltJump: { peak: 0.35, layers: [{ wave: 'sine', f0: 260, f1: 520, dur: 0.11, gain: 1, attack: 0.012 }, { wave: 'tri', f0: 1400, f1: 2000, dur: 0.06, gain: 0.35 }] },
    // Land: a falling puff with a soft tick.
    feltLand: { peak: 0.3, layers: [{ wave: 'sine', f0: 240, f1: 120, dur: 0.09, gain: 1 }, { wave: 'tri', f0: 1500, f1: 1100, dur: 0.03, gain: 0.35 }] },
    // Needle slash: a brushed whisk (gameplay-critical).
    feltSlash: { peak: 0.45, layers: [{ wave: 'tri', f0: 2600, f1: 1300, dur: 0.08, gain: 1, attack: 0.004 }, { wave: 'sine', f0: 700, f1: 450, dur: 0.08, gain: 0.7 }] },
    // Hurt: a falling squeak (gameplay-critical).
    feltHurt: { peak: 0.5, layers: [{ wave: 'tri', f0: 900, f1: 300, dur: 0.18, gain: 1 }, { wave: 'sine', f0: 2200, f1: 1400, dur: 0.09, gain: 0.6 }] },
    // Shoved by Mu without damage (cold open).
    feltPuff: { peak: 0.35, layers: [{ wave: 'sine', f0: 330, f1: 200, dur: 0.12, gain: 1 }, { wave: 'tri', f0: 1800, f1: 1500, dur: 0.04, gain: 0.35 }] },
    // Heal (Focus Condense): a warm rising swell.
    feltHeal: { peak: 0.35, layers: [{ wave: 'sine', f0: 392, f1: 784, dur: 0.35, gain: 1, attack: 0.08, vibHz: 5, vibCents: 15 }, { wave: 'tri', f0: 1568, f1: 2350, dur: 0.3, gain: 0.3, delay: 0.05, attack: 0.06 }] },
    // Chirp, content (the family at rest): two small upward glides.
    chirpHappy: { peak: 0.3, layers: [{ wave: 'sine', f0: 1400, f1: 1900, dur: 0.09, gain: 1, attack: 0.015, vibHz: 9, vibCents: 40 }, { wave: 'sine', f0: 1500, f1: 2100, dur: 0.11, gain: 0.9, delay: 0.12, attack: 0.015, vibHz: 9, vibCents: 40 }] },
    // Chirp, sad (after the imu line): two slow downward glides.
    chirpSad: { peak: 0.28, layers: [{ wave: 'sine', f0: 1500, f1: 1000, dur: 0.26, gain: 1, attack: 0.03, vibHz: 6, vibCents: 50 }, { wave: 'sine', f0: 1300, f1: 900, dur: 0.3, gain: 0.8, delay: 0.32, attack: 0.03, vibHz: 6, vibCents: 50 }] },
    // Chirp at the nest.
    chirpNest: { peak: 0.28, layers: [{ wave: 'sine', f0: 1200, f1: 1600, dur: 0.12, gain: 1, attack: 0.02 }, { wave: 'sine', f0: 1600, f1: 1400, dur: 0.16, gain: 0.8, delay: 0.15, attack: 0.02 }] },
    // Chirp after a heal.
    chirpHeal: { peak: 0.25, layers: [{ wave: 'sine', f0: 1300, f1: 1800, dur: 0.14, gain: 1, attack: 0.02, vibHz: 8, vibCents: 30 }] },
    // Mu status beep: a clean band-limited square.
    muBeep: { peak: 0.3, layers: [{ wave: 'sq', f0: 1760, f1: 1760, dur: 0.06, gain: 1, attack: 0.002 }] },
    // Mu's LiDAR turret spin-up: a servo whine with a wobble.
    muServo: { peak: 0.3, layers: [{ wave: 'tri', f0: 500, f1: 1300, dur: 0.4, gain: 1, attack: 0.03, vibHz: 6, vibCents: 30 }, { wave: 'sine', f0: 2500, f1: 2900, dur: 0.3, gain: 0.25, attack: 0.05 }] },
    // Mu dash: motor surge (gameplay-critical).
    muDash: { peak: 0.5, layers: [{ wave: 'saw', f0: 140, f1: 520, dur: 0.45, gain: 1, attack: 0.02 }, { wave: 'tri', f0: 1200, f1: 3000, dur: 0.4, gain: 0.45, attack: 0.02 }] },
    // Mu bumps a wall or the dustball (gameplay-critical).
    muBump: { peak: 0.5, layers: [{ wave: 'sine', f0: 180, f1: 60, dur: 0.12, gain: 1, attack: 0.002 }, { wave: 'tri', f0: 2400, f1: 1800, dur: 0.04, gain: 1, attack: 0.001 }] },
    // Mu swallows: suction falling with a flutter.
    muSwallow: { peak: 0.45, layers: [{ wave: 'saw', f0: 900, f1: 120, dur: 0.7, gain: 1, attack: 0.03, vibHz: 18, vibCents: 80 }, { wave: 'sine', f0: 2200, f1: 600, dur: 0.6, gain: 0.4, attack: 0.03 }] },
    // Mu motor hum, 2 s loop: 110 Hz stack plus a faint whine (whole cycles: 220 and 2420).
    muHum: { peak: 0.5, loop: true, layers: [{ wave: 'saw', f0: 110, f1: 110, dur: 2, gain: 1 }, { wave: 'sine', f0: 1210, f1: 1210, dur: 2, gain: 0.08, vibHz: 4, vibCents: 6 }] },
    // Mode chimes play on the audio clock at the start of each Mu line (decision 35).
    // Bell partials 1, 2, 2.76. Starting cleaning: E6 then A6.
    chimeStart: { peak: 0.4, layers: [{ wave: 'sine', f0: 1318.5, f1: 1318.5, dur: 0.25, gain: 1, attack: 0.002 }, { wave: 'sine', f0: 2637, f1: 2637, dur: 0.12, gain: 0.3, attack: 0.002 }, { wave: 'sine', f0: 1760, f1: 1760, dur: 0.35, gain: 1, delay: 0.12, attack: 0.002 }, { wave: 'sine', f0: 3520, f1: 3520, dur: 0.15, gain: 0.3, delay: 0.12, attack: 0.002 }] },
    // Debris detected (the tell chime): two sharp C7 pips.
    chimeDetect: { peak: 0.5, layers: [{ wave: 'sq', f0: 2093, f1: 2093, dur: 0.07, gain: 1, attack: 0.002 }, { wave: 'sq', f0: 2093, f1: 2093, dur: 0.07, gain: 1, delay: 0.11, attack: 0.002 }] },
    // Pattern updated: C6, E6, G6 rising.
    chimeLearn: { peak: 0.4, layers: [{ wave: 'sine', f0: 1046.5, f1: 1046.5, dur: 0.18, gain: 1, attack: 0.002 }, { wave: 'sine', f0: 1318.5, f1: 1318.5, dur: 0.18, gain: 1, delay: 0.09, attack: 0.002 }, { wave: 'sine', f0: 1568, f1: 1568, dur: 0.3, gain: 1, delay: 0.18, attack: 0.002 }, { wave: 'sine', f0: 4327.7, f1: 4327.7, dur: 0.1, gain: 0.15, delay: 0.18, attack: 0.002 }] },
    // Debris collected: G6 down to C6 with a long tail.
    chimeCollect: { peak: 0.4, layers: [{ wave: 'sine', f0: 1568, f1: 1568, dur: 0.2, gain: 1, attack: 0.002 }, { wave: 'sine', f0: 1046.5, f1: 1046.5, dur: 0.6, gain: 1, delay: 0.14, attack: 0.002 }, { wave: 'sine', f0: 2888.3, f1: 2888.3, dur: 0.25, gain: 0.25, delay: 0.14, attack: 0.002 }] },
    // Returning to dock: A6, E6, A5 falling.
    chimeDock: { peak: 0.4, layers: [{ wave: 'sine', f0: 1760, f1: 1760, dur: 0.16, gain: 1, attack: 0.002 }, { wave: 'sine', f0: 1318.5, f1: 1318.5, dur: 0.16, gain: 1, delay: 0.1, attack: 0.002 }, { wave: 'sine', f0: 880, f1: 880, dur: 0.4, gain: 1, delay: 0.2, attack: 0.002 }, { wave: 'sine', f0: 1760, f1: 1760, dur: 0.2, gain: 0.3, delay: 0.2, attack: 0.002 }] },
    // ---- Batch 25: enemies, bosses, traps and Compress (studio proposals; tonal only). ----
    // Needle lands on felt or hair: a soft thump with a tick (gameplay-critical).
    hitThud: { peak: 0.45, layers: [{ wave: 'sine', f0: 300, f1: 110, dur: 0.09, gain: 1, attack: 0.002 }, { wave: 'tri', f0: 2200, f1: 1600, dur: 0.035, gain: 0.6, attack: 0.001 }] },
    // A mite or hairball comes apart: a small pop and a falling sigh.
    popKill: { peak: 0.4, layers: [{ wave: 'sine', f0: 600, f1: 1400, dur: 0.06, gain: 1, attack: 0.002 }, { wave: 'sine', f0: 1800, f1: 900, dur: 0.12, gain: 0.8, delay: 0.04 }, { wave: 'tri', f0: 2600, f1: 2000, dur: 0.05, gain: 0.4, delay: 0.04 }] },
    // Small enemy's tell (mite hop, hairball roll or spit, larva lunge, tape): a rising rustle (gameplay-critical).
    tellSmall: { peak: 0.35, layers: [{ wave: 'tri', f0: 700, f1: 1500, dur: 0.16, gain: 1, attack: 0.04, vibHz: 14, vibCents: 60 }, { wave: 'sine', f0: 1600, f1: 2400, dur: 0.12, gain: 0.5, attack: 0.03 }] },
    // Boss tell (Elite, Matriarch, Warden): a deep wind-up with a rising whistle (gameplay-critical).
    tellBig: { peak: 0.45, layers: [{ wave: 'saw', f0: 110, f1: 220, dur: 0.4, gain: 1, attack: 0.15 }, { wave: 'tri', f0: 1200, f1: 2400, dur: 0.35, gain: 0.5, attack: 0.12, vibHz: 7, vibCents: 40 }] },
    // Hairball roll starts: a bristly whirr.
    hairRoll: { peak: 0.35, layers: [{ wave: 'tri', f0: 180, f1: 260, dur: 0.35, gain: 1, attack: 0.03, vibHz: 22, vibCents: 120 }, { wave: 'tri', f0: 1400, f1: 1100, dur: 0.3, gain: 0.3, attack: 0.03, vibHz: 22, vibCents: 80 }] },
    // Snare strands spat (gameplay-critical).
    spitThwip: { peak: 0.4, layers: [{ wave: 'tri', f0: 1800, f1: 600, dur: 0.12, gain: 1, attack: 0.003 }, { wave: 'sine', f0: 400, f1: 250, dur: 0.1, gain: 0.6 }] },
    // Elite's dart burst: three quick whips (gameplay-critical).
    burstFan: { peak: 0.45, layers: [{ wave: 'tri', f0: 2600, f1: 1200, dur: 0.08, gain: 1, attack: 0.002 }, { wave: 'tri', f0: 2400, f1: 1100, dur: 0.08, gain: 0.9, delay: 0.04, attack: 0.002 }, { wave: 'tri', f0: 2200, f1: 1000, dur: 0.08, gain: 0.8, delay: 0.08, attack: 0.002 }, { wave: 'sine', f0: 500, f1: 200, dur: 0.15, gain: 0.7 }] },
    // Mu revs before a dash, flick or edge brush: motor spin-up (gameplay-critical).
    muDashTell: { peak: 0.45, layers: [{ wave: 'saw', f0: 90, f1: 240, dur: 0.5, gain: 1, attack: 0.3 }, { wave: 'tri', f0: 900, f1: 2200, dur: 0.45, gain: 0.5, attack: 0.3 }] },
    // Mu's side brush flicks grit or sweeps the wall (gameplay-critical).
    muBrush: { peak: 0.45, layers: [{ wave: 'tri', f0: 2000, f1: 900, dur: 0.18, gain: 1, attack: 0.004, vibHz: 30, vibCents: 150 }, { wave: 'sine', f0: 300, f1: 150, dur: 0.15, gain: 0.7 }] },
    // Needle on Mu's shell: a metal clank, bell partials 1 and 2.76 (gameplay-critical).
    muClank: { peak: 0.45, layers: [{ wave: 'sine', f0: 1250, f1: 1250, dur: 0.25, gain: 1, attack: 0.001 }, { wave: 'sine', f0: 3450, f1: 3450, dur: 0.12, gain: 0.4, attack: 0.001 }, { wave: 'sine', f0: 160, f1: 90, dur: 0.1, gain: 0.8, attack: 0.001 }] },
    // A heavy landing: the Warden's slat slam, the Compress air slam (gameplay-critical).
    slamImpact: { peak: 0.5, layers: [{ wave: 'sine', f0: 160, f1: 45, dur: 0.3, gain: 1, attack: 0.002 }, { wave: 'tri', f0: 1400, f1: 700, dur: 0.08, gain: 0.7, attack: 0.001 }] },
    // Compress air slam starts: a falling whistle.
    slamDive: { peak: 0.35, layers: [{ wave: 'tri', f0: 1600, f1: 500, dur: 0.2, gain: 1, attack: 0.02 }, { wave: 'sine', f0: 500, f1: 250, dur: 0.2, gain: 0.6, attack: 0.02 }] },
    // Folding into a pellet: a squish down.
    compressFold: { peak: 0.3, layers: [{ wave: 'sine', f0: 700, f1: 300, dur: 0.1, gain: 1, attack: 0.004 }, { wave: 'tri', f0: 1900, f1: 1300, dur: 0.05, gain: 0.4 }] },
    // Unfolding: the squish in reverse.
    compressUnfold: { peak: 0.3, layers: [{ wave: 'sine', f0: 300, f1: 700, dur: 0.1, gain: 1, attack: 0.01 }, { wave: 'tri', f0: 1300, f1: 1900, dur: 0.05, gain: 0.4, delay: 0.04 }] },
    // A cobweb tears: four quick plucks.
    webTear: { peak: 0.35, layers: [{ wave: 'tri', f0: 2400, f1: 1500, dur: 0.05, gain: 1, attack: 0.001 }, { wave: 'tri', f0: 2300, f1: 1400, dur: 0.05, gain: 0.8, delay: 0.03, attack: 0.001 }, { wave: 'tri', f0: 2200, f1: 1300, dur: 0.05, gain: 0.6, delay: 0.06, attack: 0.001 }, { wave: 'tri', f0: 2100, f1: 1200, dur: 0.06, gain: 0.45, delay: 0.09, attack: 0.001 }] },
    // Tape strip snaps shut (gameplay-critical).
    tapeSnap: { peak: 0.45, layers: [{ wave: 'sq', f0: 2400, f1: 900, dur: 0.06, gain: 1, attack: 0.001 }, { wave: 'sine', f0: 220, f1: 80, dur: 0.12, gain: 0.8, attack: 0.001 }] },
    // Vent draws breath before it pulls: a rising tonal draft (gameplay-critical).
    ventGust: { peak: 0.35, layers: [{ wave: 'tri', f0: 300, f1: 900, dur: 0.6, gain: 1, attack: 0.2, vibHz: 9, vibCents: 90 }, { wave: 'sine', f0: 1200, f1: 2000, dur: 0.5, gain: 0.35, attack: 0.2 }] },
    // A larva crawls back in: two tiny squeaks.
    larvaSqueak: { peak: 0.25, layers: [{ wave: 'sine', f0: 1800, f1: 2600, dur: 0.07, gain: 1, attack: 0.01 }, { wave: 'sine', f0: 2000, f1: 2900, dur: 0.07, gain: 0.9, delay: 0.08, attack: 0.01 }] },
    // A boss unravels or Mu overheats: a long falling sigh.
    // Batch 30: Max Suction's rising whine (gameplay-critical: 1-4 kHz layer) and the clog's choke.
    muSuck: { peak: 0.45, layers: [{ wave: 'saw', f0: 120, f1: 300, dur: 2.2, gain: 1, attack: 0.15, vibHz: 9, vibCents: 20 }, { wave: 'sine', f0: 1500, f1: 3600, dur: 2.2, gain: 0.35, attack: 0.2 }] },
    muClog: { peak: 0.5, layers: [{ wave: 'saw', f0: 260, f1: 70, dur: 0.5, gain: 1, attack: 0.005, vibHz: 18, vibCents: 80 }, { wave: 'tri', f0: 2600, f1: 1200, dur: 0.12, gain: 0.6, attack: 0.002 }] },
    // Batch 34 (studio proposals): the sounds that had none.
    // Mote picked up: a tiny bright tick (was the footstep).
    moteTick: { peak: 0.22, layers: [{ wave: 'sine', f0: 2200, f1: 2600, dur: 0.05, gain: 1 }, { wave: 'tri', f0: 1100, f1: 1300, dur: 0.04, gain: 0.3 }] },
    // A pellet squeezing into a crack: a tight rising squeak.
    crackSqueeze: { peak: 0.3, layers: [{ wave: 'tri', f0: 600, f1: 1500, dur: 0.22, gain: 1, attack: 0.03, vibHz: 18, vibCents: 70 }, { wave: 'sine', f0: 2400, f1: 3000, dur: 0.12, gain: 0.35, delay: 0.08 }] },
    // A moth larva winding up its lunge: a rising chitter (with the small tell).
    larvaWind: { peak: 0.3, layers: [{ wave: 'tri', f0: 900, f1: 1500, dur: 0.3, gain: 1, attack: 0.05, vibHz: 30, vibCents: 90 }, { wave: 'sine', f0: 2600, f1: 3200, dur: 0.2, gain: 0.3, delay: 0.1 }] },
    // A rolling hairball, repeated every CONFIG.audio.rollWhirrS while it rolls.
    hairWhirr: { peak: 0.25, layers: [{ wave: 'tri', f0: 200, f1: 240, dur: 0.22, gain: 1, attack: 0.02, vibHz: 24, vibCents: 110 }, { wave: 'tri', f0: 1300, f1: 1200, dur: 0.18, gain: 0.5, attack: 0.02, vibHz: 24, vibCents: 70 }] },
    // Step-through (Safety Pin): a quick falling rush.
    stepRush: { peak: 0.32, layers: [{ wave: 'saw', f0: 900, f1: 260, dur: 0.16, gain: 0.6, attack: 0.01 }, { wave: 'tri', f0: 2800, f1: 1600, dur: 0.12, gain: 0.5 }] },
    // One Pin Flurry stab: a short bright jab.
    flurryStab: { peak: 0.3, layers: [{ wave: 'tri', f0: 1900, f1: 1300, dur: 0.06, gain: 1 }, { wave: 'sine', f0: 520, f1: 380, dur: 0.05, gain: 0.5 }] },
    // Draft Dash (batch 38): a short rising gust.
    airDash: { peak: 0.32, layers: [{ wave: 'saw', f0: 300, f1: 700, dur: 0.18, gain: 0.5, attack: 0.01 }, { wave: 'tri', f0: 1600, f1: 2600, dur: 0.14, gain: 0.5 }] },
    // Silverfish lunge (batch 39): a fast silvery swish (gameplay-critical).
    fishLunge: { peak: 0.32, layers: [{ wave: 'tri', f0: 2400, f1: 900, dur: 0.2, gain: 1, attack: 0.01 }, { wave: 'sine', f0: 500, f1: 300, dur: 0.15, gain: 0.4 }] },
    // Prism light striking (batch 41): a bright rising chord (gameplay-critical).
    prismBeam: { peak: 0.35, layers: [{ wave: 'sine', f0: 1320, f1: 1760, dur: 0.3, gain: 1, attack: 0.02 }, { wave: 'tri', f0: 2640, f1: 3520, dur: 0.22, gain: 0.4, attack: 0.02 }] },
    // Batch 42: the Mage's blink (a quick rising zip) and Chain arc (a crackle), proposals.
    blinkZip: { peak: 0.3, layers: [{ wave: 'sine', f0: 700, f1: 2100, dur: 0.12, gain: 1 }, { wave: 'tri', f0: 2800, f1: 3400, dur: 0.08, gain: 0.4 }] },
    arcCrackle: { peak: 0.4, layers: [{ wave: 'sq', f0: 1900, f1: 1500, dur: 0.18, gain: 0.6, vibHz: 40, vibCents: 300 }, { wave: 'saw', f0: 220, f1: 180, dur: 0.2, gain: 0.5 }] },
    // Batch 44: the Focus beam (a bright sustained tone) and the Goggles' ward (a glassy tick).
    focusBeam: { peak: 0.35, layers: [{ wave: 'sine', f0: 1760, f1: 1760, dur: 0.25, gain: 1, attack: 0.02 }, { wave: 'tri', f0: 880, f1: 660, dur: 0.25, gain: 0.5 }] },
    wardTick: { peak: 0.25, layers: [{ wave: 'sine', f0: 3000, f1: 2600, dur: 0.06, gain: 1 }, { wave: 'tri', f0: 1500, f1: 1400, dur: 0.05, gain: 0.4 }] },
    // Batch 48 (proposal): the Roach Sentinel's slam, a low thud with a 1-4 kHz gust hiss.
    roachSlam: { peak: 0.45, layers: [{ wave: 'sine', f0: 140, f1: 60, dur: 0.22, gain: 1, attack: 0.005 }, { wave: 'saw', f0: 1200, f1: 2800, dur: 0.3, gain: 0.35, attack: 0.04 }] },
    bossDown: { peak: 0.4, layers: [{ wave: 'tri', f0: 880, f1: 220, dur: 0.9, gain: 1, attack: 0.02, vibHz: 5, vibCents: 30 }, { wave: 'sine', f0: 1760, f1: 440, dur: 0.7, gain: 0.3, attack: 0.02 }] },
    // Batch 90 (proposals, the sound audit's gaps). A flea's spark orb bouncing on the floor:
    // a bright blip (gameplay-critical: where the orb is).
    orbBounce: { peak: 0.3, layers: [{ wave: 'sq', f0: 2300, f1: 1800, dur: 0.035, gain: 0.6 }, { wave: 'sine', f0: 640, f1: 520, dur: 0.05, gain: 0.6 }] },
    // A Roach Sentinel's shell turning a hit from the front: a hard chitin click (was the felt
    // puff, the same as a dust puff; gameplay-critical: the hit did not land).
    shellTick: { peak: 0.4, layers: [{ wave: 'tri', f0: 3200, f1: 2600, dur: 0.03, gain: 1, attack: 0.002 }, { wave: 'sq', f0: 1800, f1: 1500, dur: 0.02, gain: 0.35 }, { wave: 'sine', f0: 420, f1: 300, dur: 0.05, gain: 0.5 }] },
    // The Sunbeam Prism hit: a glass clink, two bell partials (was the felt thud).
    glassClink: { peak: 0.35, layers: [{ wave: 'sine', f0: 2400, f1: 2380, dur: 0.22, gain: 1, attack: 0.002 }, { wave: 'sine', f0: 3150, f1: 3120, dur: 0.16, gain: 0.5, attack: 0.002 }, { wave: 'tri', f0: 600, f1: 500, dur: 0.05, gain: 0.4 }] },
    // The Prism shattering (with the boss-down tone): falling glass, four clinks in a row.
    glassShatter: { peak: 0.4, layers: [{ wave: 'sine', f0: 3000, f1: 2900, dur: 0.12, gain: 1, attack: 0.002 }, { wave: 'sine', f0: 2400, f1: 2350, dur: 0.12, gain: 0.8, delay: 0.05 }, { wave: 'sine', f0: 3600, f1: 3500, dur: 0.1, gain: 0.7, delay: 0.11 }, { wave: 'sine', f0: 2000, f1: 1950, dur: 0.14, gain: 0.6, delay: 0.18 }, { wave: 'tri', f0: 320, f1: 120, dur: 0.3, gain: 0.5 }] },
    // Static Cling catching a wall: a short fibre snag.
    clingCatch: { peak: 0.25, layers: [{ wave: 'tri', f0: 2000, f1: 1600, dur: 0.03, gain: 0.7 }, { wave: 'sine', f0: 500, f1: 420, dur: 0.05, gain: 0.6 }] },
    // A sunbeam's heat taking a Dust: a small sizzle tick (gameplay-critical: Dust lost).
    heatSizzle: { peak: 0.3, layers: [{ wave: 'tri', f0: 3400, f1: 3000, dur: 0.06, gain: 0.8, vibHz: 30, vibCents: 80 }, { wave: 'sine', f0: 1200, f1: 1100, dur: 0.05, gain: 0.4 }] },
  },

  colours: {
    // Error screen text colour.
    errorText: '#ffd9cf',
    // Error screen backdrop.
    errorBack: 'rgba(20,8,6,0.92)',
    // Perf line PASS colour.
    perfPass: '#9be29b',
    // Perf line FAIL colour.
    perfFail: '#ff8a7a',
    // Test arena background (harness only, not game art).
    arenaBack: '#2a2420',
    // Test arena floor boxes.
    arenaFloor: '#5a4a3e',
    // Test arena far-layer dots.
    arenaFarDot: 'rgba(255,255,255,0.04)',
    // Test arena grid lines.
    arenaGrid: 'rgba(255,255,255,0.06)',
    // Test arena player box.
    arenaPlayer: '#e8dccb',
    // Test arena pooled particles.
    arenaParticle: '#f5c77a',
    // Stick ring colour.
    stickRing: 'rgba(255,255,255,0.35)',
    // Stick ring bottom edge when Down is on (decision 49).
    stickDownLit: 'rgba(255,214,140,0.95)',
  },

  coldOpen: {
    // Room width in screens for the hub prototype (the full 4-screen hub comes later).
    roomScreensX: 2,
    // Stage width in screens: the dustball, the camera and Mu's dashes stay on the family's
    // screen, so the family is always in view (owner 2026-12-12: "most would miss it if they
    // don't follow Mu").
    stageScreensX: 1,
    // Dustball start x, px: beside the family (who sit in the hub's nest at 202-258).
    // Batch 102: 290 -> 300 so the felt hero (radius ~19) clears Pa (~21).
    dustStartX: 300,
    // Batch 115: the giant Mu keeps at least this much of its front on the one-screen stage
    // (the turret over its front third stays in view), px.
    muOnscreenPx: 400,
    // Floor height from the bottom of the room, in px.
    floorPx: 60,
    // Dustball run speed, px per step.
    runSpeed: 3.6,
    // Gravity, px per step squared.
    gravity: 0.55,
    // Jump velocity, px per step.
    jumpVel: -10,
    // Dustball radius, px (box prototype).
    dustR: 14,
    // Family members' radius, px.
    familyR: 10,
    // The dustball's felt sprite health level in the cold open (20 = full, as the world starts).
    dustWisps: 20,
    // Space between family members in the lint nest, px (they sit centred on it).
    // Batch 102: 23 -> 28 for the wider felt family (Ma, Kid, Pa huddle, slight overlap).
    familySpacePx: 28,
    // Mu body width, px. Batch 115 (owner 2026-12-14: "mu is giant ... david vs goliath"): the approved style test's
    // option A at its MU_SCALE 2 size, scaled to 1,100 wide (1.571 px per style-test unit).
    muW: 1100,
    // Mu turret half-width and height, px, and its centre's offset toward the front, px (the
    // style test's LiDAR turret sits over the front third).
    turretHalfW: 71,
    turretH: 60,
    turretOffPx: 243,
    // Front lens: radius and inset from the body's front edge, px.
    lensR: 16,
    lensInsetPx: 63,
    // Wheels: inset of each wheel's centre from the body's end, px.
    wheelInsetPx: 251,
    // Side brush arm (raised before a flick or an edge clean): inset from the front, root
    // height, full length and tuft width, px.
    brushInsetPx: 79,
    brushRootPx: 16,
    brushPx: 66,
    brushTuftPx: 22,
    // Batch 115: the flexible bumper's lip, a step one jump high at each end: its top above the
    // floor and how far it stands out from the body, px. A dustball on it rides with Mu.
    lipH: 69,
    lipW: 36,
    // Overheated body colour (the fight's end).
    colMuHot: '#d9c2b8',
    // Wheel spoke marks (two per wheel, show the rev), px square.
    spokePx: 4,
    // Lens glint cross line thickness, px.
    glintPx: 2,
    // Mu body height (lid to floor), px. Batch 115: the approved Mu at size (was 52, jumped
    // over); now about 4 dustballs tall: its dash is met in the air (CONFIG.mu.rideOn).
    muH: 250,
    // Mu drive speed when entering and leaving, px per step.
    muDriveSpeed: 3,
    // Mu sweep dash speed, px per step.
    muDashSpeed: 11,
    // Tell before each sweep dash, s (fairness rule: at least 0.4 s; GDD 9).
    dashTellS: 0.9,
    // LiDAR scan time (on the turret) before Mu picks its dash target, s.
    scanS: 1.6,
    // Knockback when Mu bumps the dustball, px per step (cannot lose: no damage, decision 106).
    bumpVel: 9,
    // When Mu is only driving (not dashing), a bump tosses the dustball back over it:
    // horizontal speed away from Mu's travel, px per step (stops a stun-lock, 2026-12-12).
    tossVx: 5,
    // Toss launch speed upward, px per step (must clear muH: apex v^2 / 2g, 263 px).
    tossVy: -17,
    // Heat-map bin width for Mu's learning, px.
    heatBinPx: 48,
    // Seconds of play before Mu rolls in.
    muArriveS: 13,
    // Batch 137 (owner 22:21 "no explanation on jump", line approved): the jump lesson
    // n.open.jump this many s into the rest, once the home line is over, if he has not jumped.
    // An n.open. key, so its clip is decoded at boot with the cold open's other lines.
    jumpLineS: 7.5,
    // Pause after each beat before the next, s.
    beatGapS: 1.2,
    // Quiet after the predator line ends before the imu line, s. The two closing lines are
    // one scripted beat, so the 15 s narrator gap does not apply between them (2026-12-12:
    // the gap left 10.7 s of silence and the owner took the predator line for the end).
    imuPauseS: 1.2,
    // Suction time while the family is pulled in, s.
    suckS: 2.2,
    // Fade-in at the start, s.
    fadeInS: 1.5,
    // Hint plates (decision 149): gap above the dustball, and the step between two plates, px.
    hintGapPx: 14,
    hintStepPx: 30,
    // Colours (box prototype, not final art).
    colBack: '#2b211b',
    colWarm: 'rgba(255,190,110,0.16)',
    colFloor: '#4a3a2e',
    colRadiator: '#6f6a64',
    colDust: '#d9cbb6',
    colFamily: '#bfae96',
    colMu: '#eef0f2',
    colMuTurret: '#c9ced4',
    // Red scan slit on the turret face. Owner, 2026-12-12 (decision 138): it stays, a robot
    // with a light is reasonable; it never reaches the floor (decision 137).
    colScan: '#ff3b30',
    // Wheels, the front lens and the lens glint (the tell's closing flash).
    colWheel: '#2b2f34',
    colLens: '#3a4048',
    // Owner, 2026-12-12 (decision 139): "robot tell can be red light". The front lens glows
    // red through a dash tell (on Mu's body only, never on the floor).
    colLensTell: '#ff3b30',
    colGlint: '#ffffff',
    colDoor: '#191410',
    colPlug: '#d8d2c8',
    colCord: '#8a7f72',
    // How far cable B's plug on Mu's door hangs down once the cable is cut, px.
    plugDropPx: 26,
    // Fade-in colour.
    colFade: '#000000',
  },

  // Batch 6: the core loop as a box prototype (studio rule 1). Values marked (proposal) are
  // tunable; GDD 4 values are owner decisions.
  player: {
    // Run speed, px per step (same as the cold open).
    runSpeed: 3.6,
    // Gravity, px per step squared.
    gravity: 0.55,
    // Jump velocity, px per step (apex about 90 px).
    jumpVel: -10,
    // Rising speed kept when Jump is let go early (short hop), px per step.
    jumpCutVel: -3,
    // Fastest fall, px per step.
    maxFall: 12,
    // Jump still allowed this long after walking off a ledge, s.
    coyoteS: 0.1,
    // A Jump pressed this long before landing still fires, s.
    jumpBufferS: 0.1,
    // Terrain box half-width, px.
    bodyHalfW: 12,
    // Terrain box height, px.
    bodyH: 26,
    // Every room's ceiling (playtest 2026-12-26): his head never goes above this y, px. 0 is the
    // picture's top, where the boss gates and walls start, so nothing can be passed over. Not
    // lower: the hub's duct grille and last warm-air column need the space under the bars.
    roofY: 0,
    // Core hurtbox radius, px (the core is the hitbox, GDD 4).
    coreR: 9,
    // Drawn fluff radius at full health, px (the outline keeps its size, GDD 4).
    drawR: 14,
    // Health in wisps: 5 tufts of 4 (GDD 4).
    maxWisps: 20,
    // Wisps per tuft (GDD 4).
    wispsPerTuft: 4,
    // Needle hit window after the press, s (proposal).
    slashActiveS: 0.1,
    // Time from one slash to the next, s (proposal).
    slashCooldownS: 0.36,
    // Side slash reach in front of the core, px (proposal).
    slashReach: 50,
    // Side slash height, px.
    slashThick: 36,
    // Up and down slash length, px.
    slashVReach: 52,
    // Up and down slash width, px.
    slashVWide: 42,
    // Push-back on the dustball when a side slash connects, px per step.
    recoilVel: 4,
    // Push-back time, s.
    recoilS: 0.1,
    // Drift (decision 130, owner 2026-12-12; replaces the down-slash bounce, cut by decision 129): fall
    // speed while Jump is held in the air, px per step. A full jump then carries about 400 px.
    driftFall: 0.8,
    // Batch 152 (owner 2026-12-23, from the jam comments: "all expected dust to float fly
    // more"): holding Jump past the top of a jump carries him up a little longer, then he sinks
    // slower than before. Switch (off: the jam build's drift); the gentle climb, px per step,
    // and how long it lasts, s, once per airtime; the slower sinking, px per step.
    floatOn: false,
    floatRise: 0.9,
    floatRiseS: 0.6,
    floatFall: 0.4,
    // Drawn fluff grows by this factor while drifting.
    driftPuff: 1.25,
    // Static Cling (batch 13, GDD 7; from the Matriarch): sliding speed down a wall while
    // touching it in the air, px per step (proposal).
    wallSlide: 1.6,
    // Wall-jump: speed up, px per step (proposal; a single wall gains about 60 px a jump).
    wallJumpVy: -9,
    // Wall-jump: speed away from the wall, px per step.
    wallJumpVx: 5,
    // Wall-jump: steps the push away holds before steering returns.
    wallJumpLockS: 0.13,
    // Warm air (the radiator's updraft, decision 95): rising speed while drifting in it,
    // px per step (proposal).
    updraftRise: 1.8,
    // Invulnerable time after a hit, s (proposal).
    iframesS: 1.0,
    // Knockback when hit, px per step: sideways, then up.
    hurtVx: 5,
    hurtVy: -6,
    // Controls locked after a hit, s.
    hurtStunS: 0.18,
    // Dust Gauge size (GDD 4: 96, three heals).
    dustMax: 96,
    // Dust spent per heal (GDD 4).
    healCost: 32,
    // Wisps restored per heal: one tuft (GDD 4).
    healWisps: 4,
    // Heal channel at 0 armor, s (GDD 4; +0.125 s per 25 armor arrives with armor).
    healS: 1.0,
    // Dust per needle hit on an enemy (GDD 4: melee 8).
    dustPerHit: 8,
    // Dust per mote picked up (GDD 4).
    dustPerMote: 2,
    // Hazard cost in wisps, true damage (GDD 4).
    hazardWisps: 4,
    // Hold and fade before the hazard reset to safe ground, s.
    hazardResetS: 0.45,
    // Safe ground must be at least this far from a hazard's edge, px.
    safeMarginPx: 40,
    // Hold after death before the nest respawn, s.
    deathS: 1.4,
  },

  mite: {
    // Body half-width, px.
    halfW: 11,
    // Body height, px.
    h: 14,
    // Needle hits to kill (proposal).
    hp: 2,
    // Wander speed, px per step.
    walkSpeed: 0.8,
    // Notices the dustball within this distance, px across and up/down.
    noticeX: 300,
    noticeY: 140,
    // Crouch tell before each hop, s (fairness: at least 0.4 s).
    tellS: 0.45,
    // Hop speed toward the dustball, px per step.
    hopVx: 4.2,
    // Hop launch speed, px per step.
    hopVy: -7.5,
    // Rest after landing before the next tell, s.
    restS: 0.6,
    // Contact damage, wisps (chip, GDD 4).
    contactWisps: 2,
    // Knockback when slashed, px per step.
    knockVx: 6,
    // Stagger after a slash (cancels the tell), s.
    staggerS: 0.25,
    // Motes dropped on death.
    motes: 2,
    // Pool size: mites alive at once.
    pool: 24,
  },

  // Batch 41: the Sunbeam Prism (GDD 8, T2 boss in R6). Values are proposals.
  prism: {
    // Hits to shatter it (needle hits; 30 let the expert bot win in 26 s); phase 2 at this
    // share left.
    hp: 60,
    phase2At: 0.5,
    // Phase 2 speed factor (capped at 1.4x, fairness rule).
    speedK2: 1.25,
    // Where it stands across the arena (0 left gate, 1 right wall), body width and height, px.
    atK: 0.62,
    // Batch 115 (owner 2026-12-14, boss scale by real size against the dust): about 190 tall (was 56 x 90).
    w: 118,
    h: 190,
    // The fight starts this many px past the gate.
    startInPx: 120,
    // Rest between moves (its light dims; the punish window), s.
    restS: 1.4,
    // Sweep: tell (tilts toward him), s; hot spot speed px per step, width and drawn height.
    sweepTellS: 0.6,
    sweepSpeed: 7,
    // Batch 115: hot spot and beams widened with the glass (studio proposal).
    spotW: 70,
    spotH: 10,
    // Split: tell (rises on its base), s; beams (phase 1, phase 2), apart px, width px, on s.
    splitTellS: 0.7,
    splitBeams: 3,
    splitBeams2: 5,
    splitGapPx: 150,
    beamW: 56,
    splitOnS: 0.5,
    // Light hits for a standard hit, wisps.
    lightWisps: 4,
    // Batch 132 air rule (owner 2026-12-14 11:25, proposal values): the Sweep's hot spot heats
    // the air above it, lifting a drifting dustball (off: no lift).
    airOn: true,
    // The warm air reaches this far past the spot's edge, px.
    airPx: 30,
    // He rises until his core is this far above the floor, px.
    airTopPx: 170,
    // A Remnant from a death in the fight waits this far outside the gate, px.
    remnantOutPx: 80,
    // Tell pose: top lean and base rise, px; one crack line per this many hits.
    tellLeanPx: 30,
    tellRisePx: 21,
    crackEvery: 3,
    colBody: '#cfe3ee',
    colGlint: '#ffffff',
    colCrack: '#6f8796',
    colShard: '#9fb6c4',
    colLight: '#fff2b8',
    lightAlpha: 0.75,
  },

  // Batch 39: the Silverfish (GDD 8, T2 dasher). Values are proposals.
  silverfish: {
    // Body half-width and height, px.
    halfW: 16,
    h: 8,
    // Needle hits to kill.
    hp: 3,
    walkSpeed: 0.9,
    // Notices him ahead of its head within this many px across, level within this many px.
    noticeX: 320,
    levelY: 24,
    // The tell (flattens, draws its tail back), s (fairness: at least 0.4 s).
    tellS: 0.5,
    // The lunge: px per step for this long, s (about 220 px).
    lungeSpeed: 11,
    lungeS: 0.33,
    // Rest after a lunge (its head is open to hits then), s.
    restS: 0.9,
    // Contact damage, wisps: in a lunge (standard) and otherwise (chip).
    lungeWisps: 4,
    contactWisps: 2,
    knockVx: 5,
    staggerS: 0.25,
    motes: 3,
    pool: 12,
    // Tell pose: body height and width factors, and the tail drawn back, px.
    tellSy: 0.6,
    tellSx: 1.15,
    tellBackPx: 5,
  },

  // Batch 47 (T3): the Static Flea (GDD 8, ranged). Values are proposals.
  flea: {
    // Body half-width and height, px; needle hits to kill.
    halfW: 8,
    h: 10,
    hp: 2,
    // Notices him within this many px across and up or down.
    noticeX: 360,
    noticeY: 160,
    // Closer than this it hops back before shooting: px, hop speed across and up, gravity.
    keepPx: 130,
    hopVx: 3,
    hopVy: -5,
    grav: 0.4,
    // The tell (crouches, its legs glow), s (fairness: at least 0.4 s); rest after a shot, s.
    tellS: 0.5,
    restS: 1.4,
    staggerS: 0.25,
    knockVx: 4,
    // Touching it: a chip hit, wisps; Dust motes it drops.
    contactWisps: 2,
    motes: 2,
    pool: 10,
    // The orb: speed across, px per step (its distance times orbAimK, between orbSpeed and
    // orbSpeedMax), launch speed up, gravity, bounce kept, bounces before it fades, life s,
    // radius px, wisps (a projectile hit; the Goggles' ward takes one).
    orbSpeed: 2.5,
    orbSpeedMax: 5,
    orbAimK: 0.012,
    orbVy: -5,
    orbGrav: 0.25,
    orbBounceK: 0.7,
    orbBounces: 3,
    orbLifeS: 3.5,
    orbR: 6,
    orbWisps: 3,
    orbPool: 12,
    // Tell pose: body height factor; colours.
    tellSy: 0.6,
    colFlea: '#5d4f6e',
    colGlow: '#9fd8ff',
    colOrb: '#cfefff',
  },

  // Batch 48 (T3): the Roach Sentinel (GDD 8, armoured). Values are proposals.
  roach: {
    // Body half-width and height, px; needle hits to kill. Batch 115 (owner 2026-12-14, boss
    // scale by real size against the dust): about 95 long (was 44 x 18); its height is the
    // baked shell's at that length (tests/unit/bossArt.test.ts).
    halfW: 47,
    h: 56,
    hp: 6,
    walkSpeed: 0.6,
    // Notices him ahead within this many px, level within levelY; behind within behindX it
    // turns slowly (turnS) to face him: the window on its back.
    noticeX: 300,
    levelY: 70,
    behindX: 220,
    turnS: 0.6,
    // The tell (rears up, wings spread), s (fairness: at least 0.4 s); the slam's length, s,
    // and the steps of it the strike lands in.
    tellS: 0.7,
    slamS: 0.45,
    strikeSteps: 6,
    // The strike: reach past its face, px, and above its reared height; wisps (standard).
    slamPx: 86,
    slamUpPx: 22,
    slamWisps: 4,
    // The gust: reach past its face and height above the floor, px; shove, px per step
    // (times his knock factor). A pellet is not shoved.
    gustPx: 320,
    gustH: 160,
    gustPush: 5,
    // Batch 132 air rule (owner 2026-12-14 11:25): the gust lifts a drifting dustball up to
    // gustH instead of shoving it along (off: shoved as before).
    airOn: true,
    // Rest after a slam (its front is open then), s.
    restS: 1.0,
    contactWisps: 2,
    knockVx: 3,
    staggerS: 0.25,
    motes: 4,
    pool: 6,
    // Tell pose: reared height factor, wings out each side, px; colours.
    tellSy: 1.5,
    wingPx: 30,
    colRoach: '#4b3527',
    colShell: '#2d1f17',
    colWing: '#8a6a4c',
    colGust: '#ddd6c8',
  },

  // Batch 8b: the Tangled Hairball (GDD 8, T0 bruiser). Values are proposals.
  hairball: {
    // Ball radius, px (the body box is 2r wide and 2r tall).
    r: 22,
    // Needle hits to unravel it.
    hp: 6,
    // Slow roll while wandering, px per step.
    walkSpeed: 0.6,
    // Notices the dustball within this distance, px across and up/down.
    noticeX: 380,
    noticeY: 160,
    // Shiver before a roll, s (fairness: at least 0.4 s).
    rollTellS: 0.6,
    // Roll speed, px per step (a jump clears the ball: apex about 90 px vs 44 px tall).
    rollSpeed: 6.5,
    // Longest roll, s; it also stops at walls, brick beds and room edges.
    rollMaxS: 1.4,
    // Dizzy after a roll, s: the punish or heal window.
    dizzyS: 0.9,
    // Rear-back before a snare spit, s (fairness: at least 0.4 s).
    spitTellS: 0.5,
    // Spits only when the dustball is at least this far, px; closer, it rolls.
    spitMinX: 200,
    // Time between spits, s.
    spitCoolS: 2.2,
    // Strand launch speed upward, px per step; the across speed is aimed at the dustball.
    strandVy: -6.5,
    // Strand radius for hits, px.
    strandR: 7,
    // Strand launch height above the floor, as a multiple of the ball's radius.
    strandLaunchK: 1.6,
    // Batch 116 (no permanent safe spot): a dustball this far above a ball's top counts as up
    // high (spat at, whatever the distance); a high spit's arc peaks this far above him, px.
    highPx: 20,
    strandApexPx: 50,
    // Batch 116 (proposal): a boss strand that snares a dustball on a platform tugs him off
    // toward the boss: switch, throw speed across and up, px per step (no damage).
    tugOn: true,
    tugVx: 5,
    tugVy: -4,
    // Snare: run speed factor and how long it lasts, s; any slash cuts it (never a full stop).
    snareSlow: 0.5,
    snareS: 1.5,
    // Pause between moves, s.
    restS: 0.5,
    // Contact damage while rolling, wisps (standard), and otherwise (chip).
    rollWisps: 4,
    contactWisps: 2,
    // Motes dropped when it unravels.
    motes: 6,
    // Strands per spit and their spread across, px per step between neighbours.
    spitFan: 1,
    spitFanVx: 0,
    // Shake (the Matriarch only): off for the plain Hairball.
    shakeOn: false,
    shakeTellS: 0.8,
    shakeMites: 0,
    // Self-tangle after a long roll (the Matriarch only): roll this long, s, then tangled, s.
    longRollS: 99,
    tangleS: 0,
    // Share of health left where phase 2 begins (1 = from the start).
    phase2At: 1,
    // Burst (Elite only): off for the plain Hairball.
    burstOn: false,
    burstTellS: 0.8,
    burstDarts: 0,
    dartSpeed: 0,
    dartWisps: 0,
    // Unravelling: smallest size as a share of r, and top speed factor at the last hit.
    unravelMinK: 1,
    speedMaxK: 1,
    // Pool sizes: hairballs alive at once, strands and darts in flight.
    pool: 4,
    strandPool: 16,
    dartPool: 32,
    // Steps the ball flashes after a needle hit.
    flashSteps: 4,
    // Snare marks on the dustball: half-height of the crossed strands and line width, px.
    snareCrossPx: 6,
    snareLineW: 2,
    // Colours (box prototype, not final art).
    col: '#8d7a68',
    // Body flash at the end of a tell only (decision 137: the pose carries the tell).
    colTellFlash: '#c79f73',
    colDizzy: '#a9988a',
    colStrand: '#e8dcc6',
    colSnare: 'rgba(232,220,198,0.8)',
  },

  // Batch 9: the Hairball Elite (GDD 8, decisions 91-93), a bigger Tangled Hairball at R1's
  // deep end guarding cable B; beaten, it gives the Lens. Same keys as hairball (per-kind
  // table); strand, snare and drawing values are shared from hairball. Values are proposals.
  // Batch 115 (studio proposal, owner can overrule): a giant hairball's roll pushes a bow
  // wave of air ahead of it. A dustball drifting in it (Jump held in the air) rises over the
  // ball, as dust does; it is how the dust clears a roll taller than a jump.
  bow: {
    on: true,
    // Only balls taller than this ride a bow wave, px (a jump clears about 90).
    minH: 80,
    // The wave reaches this far ahead of the ball's front, px.
    aheadPx: 260,
    // Rising speed while riding it, px per step.
    rise: 7,
    // He rises until this far above the ball's top, px.
    clearPx: 34,
  },

  elite: {
    // Ball radius at full size, px. Batch 115 (owner 2026-12-14, boss scale by real size against the dust): r 55 (was 34); too tall to jump, so its roll is
    // ridden over on its bow wave (CONFIG.bow).
    r: 55,
    // Needle hits to unravel it (target fight about 60-90 s for a player; the unit bots dodge
    // perfectly: 22 hits took the cautious bot about a minute, the bold one less).
    hp: 22,
    // It waits until the gate closes; then it shuffles slowly, px per step.
    walkSpeed: 0.4,
    // Notices across the whole arena, px.
    noticeX: 900,
    // Batch 116: the whole arena's height (a platform is in sight).
    noticeY: 480,
    // Shiver before a roll, s (fairness: at least 0.4 s).
    rollTellS: 0.7,
    // Roll speed, px per step, and longest roll, s.
    rollSpeed: 7,
    rollMaxS: 1.6,
    // Dizzy after a roll, s: the punish or heal window.
    dizzyS: 1.2,
    // Rear-back before a spit, s; spits when at least this far, px; time between spits, s.
    spitTellS: 0.6,
    spitMinX: 240,
    spitCoolS: 2.0,
    // Pause between moves, s.
    restS: 0.7,
    // Contact damage while rolling and otherwise, wisps.
    rollWisps: 4,
    contactWisps: 2,
    // Bosses shed no motes (GDD 4).
    motes: 0,
    // Three strands per spit, spread across, px per step.
    spitFan: 3,
    spitFanVx: 1.4,
    // No Shake or self-tangle (the Matriarch's).
    shakeOn: false,
    shakeTellS: 0.8,
    shakeMites: 0,
    longRollS: 99,
    tangleS: 0,
    phase2At: 1,
    // Burst: it puffs up (tell, s), then sheds a ring of hair darts (count, speed px per
    // step, chip damage in wisps). Used when the dustball is close.
    burstOn: true,
    burstTellS: 0.8,
    burstDarts: 8,
    dartSpeed: 4.5,
    dartWisps: 2,
    // Unravels to 0.7 of its size and speeds up to 1.3x (cap 1.4x, studio rule).
    unravelMinK: 0.7,
    speedMaxK: 1.3,
    // Hair dart radius for hits and drawing, px; dart life, s.
    dartR: 5,
    dartLifeS: 2.5,
    // Ring offset so the darts fan around the horizontal, radians (one dart grazes low).
    dartOffset: 0.3927,
    // Colours (box prototype, not final art).
    col: '#5e4d42',
    // Body flash at the end of a tell only.
    colTellFlash: '#b98a5c',
    colDizzy: '#8a7a6e',
    colDart: '#e8dcc6',
  },

  // Decision 137 (owner, 2026-12-12): enemy tells are poses on the enemy's body, as in
  // similar games; never a coloured mark of the zone a move will hit. Each tell snaps into a
  // wind-up pose, holds it, and ends with one short body flash. Lengths stay in each enemy's
  // table (all at least 0.4 s). Pose values are studio proposals.
  tells: {
    // Time to snap into the wind-up pose, s (then held until the move).
    easeS: 0.1,
    // Closing body flash, s: one per tell, well under 3 flashes a second.
    flashS: 0.1,
    // Dust Mite crouch: width factor.
    miteSx: 1.35,
    // Dust Mite crouch: height factor.
    miteSy: 0.5,
    // Dust Mite backs off from the dustball while crouching, px.
    miteBackPx: 5,
    // Hairball before a roll: shiver each way, px.
    rollShakePx: 2,
    // Hairball before a roll: leans back from the dustball, px.
    rollBackPx: 7,
    // Hairball before a roll: width factor (squashed, coiled).
    rollSx: 1.12,
    // Hairball before a roll: height factor.
    rollSy: 0.88,
    // Hairball before a spit: rears up, px.
    spitRisePx: 8,
    // Hairball before a spit: rears back from the dustball, px.
    spitBackPx: 5,
    // Hairball before a spit: width factor (drawn in).
    spitSx: 0.86,
    // Hairball before a spit: height factor (stretched tall).
    spitSy: 1.18,
    // Elite before a Burst: puff size as a share of r.
    burstPuffK: 0.2,
    // Matriarch before a Shake: width and height factors, shiver each way px.
    shakeSx: 0.85,
    shakeSy: 1.2,
    shakeShiverPx: 4,
    // Mothball Warden before a Slat Slam: rears up tall and narrow, leans back, px.
    slamSx: 0.84,
    slamSy: 1.22,
    slamBackPx: 6,
    // Mu before a dash: rocks back from its target, px (drawn only; the body stays solid).
    muBackPx: 6,
    // Mu before a dash: nose lift, radians (the front rises on its rear wheel).
    muLiftRad: 0.07,
    // Mu's wheels: radius, px (batch 115: the style test's drive wheel at size).
    muWheelR: 35,
    // Mu's wheels revving through a tell: top spin, radians per step.
    muRevRad: 0.9,
    // Mu's turret scan slit: sweeps per second while scanning.
    muScanHz: 1,
    // Mu's turret scan slit: width, px.
    muSlitW: 16,
  },

  // Batch 14: the Tangled Matriarch (GDD 8, decisions 66-72), R3's guardian. Same keys as
  // hairball (per-kind table); strand, snare and drawing values are shared from hairball.
  // About 2 minutes, 2 phases: from half unravelled she adds the Shake. Values are proposals.
  matriarch: {
    // Ball radius at full size, px. Batch 115 (owner 2026-12-14, boss scale by real size against the dust): r 78 (was 40); ridden over on the bow wave.
    r: 78,
    // Needle hits to unravel her (bots: cautious 59.9 s, bold 67.8 s, batch 14).
    hp: 50,
    walkSpeed: 0.5,
    noticeX: 900,
    // Batch 116: the whole arena's height (a platform is in sight).
    noticeY: 480,
    // Roll: tell, s (at least 0.4 s), speed px per step, longest roll s.
    rollTellS: 0.7,
    rollSpeed: 6.5,
    rollMaxS: 2.0,
    // Dizzy after a short roll (stopped by a wall early), s.
    dizzyS: 0.9,
    // Snare spit: tell s, at least this far px, time between spits s.
    spitTellS: 0.6,
    spitMinX: 260,
    spitCoolS: 2.4,
    restS: 0.7,
    rollWisps: 4,
    contactWisps: 2,
    // Bosses shed no motes (GDD 4); the Shake's mites are the fight's mote source.
    motes: 0,
    spitFan: 3,
    spitFanVx: 1.2,
    // Shake (phase 2, up close, alternating with the Roll): tell s, mites dropped.
    shakeOn: true,
    shakeTellS: 0.8,
    shakeMites: 3,
    // Self-tangle: a roll this long, s, leaves her tangled this long, s (heal or punish).
    longRollS: 1.5,
    tangleS: 2.0,
    // Phase 2 from half unravelled (decision 70).
    phase2At: 0.5,
    // No Burst.
    burstOn: false,
    burstTellS: 0.8,
    burstDarts: 0,
    dartSpeed: 0,
    dartWisps: 0,
    // Smaller and faster as she unravels: to 0.65 of her size and 1.35x (cap 1.4x).
    unravelMinK: 0.65,
    speedMaxK: 1.35,
    // Colours (box prototype).
    col: '#6a5446',
    colTellFlash: '#c9956a',
    colDizzy: '#8f7d70',
  },

  // Batch 16: the Mu fight in R7 (GDD 9, decisions 52-60, 114). Heat, not health: hits add
  // Heat; it vents slowly but never below the phase reached; full Heat overheats Mu. One
  // phase per ability owned plus one (T0: 2; 1 after the skip). Values are proposals.
  mu: {
    // Heat per needle-hit on the body; the turret counts double (decision 58). With venting
    // 0.25/s the Needle bot overheats Mu in 155 s (batch 16; at 1.5 the bot died once).
    heatPerHit: 1.2,
    turretK: 2,
    // Batch 124 (owner 2026-12-14 15:09, option B): the turret counts turretK only while Mu sits
    // at its dock (the dock pause, n.mu.hint.dock: "Its crown most of all"); otherwise it counts
    // as the body. Off: the turret always counts turretK. Owner 15:25, on the batch 124 numbers:
    // "expert so better is fine" (the deck stays faster than the floor for experts).
    turretDockOnly: true,
    // Heat per phase (the full bar is this times the phases), and venting, per s.
    // Batch 118b (owner 2026-12-14 12:58: "a 5 min boss fight is too long", lower for all): 50,
    // the Mix wins four phases in 142 s (90 gave 295 s; 56 cost the Archer bot two deaths).
    heatPerPhase: 50,
    ventPerS: 0.25,
    // A swallowed mite vents this much (decision 60; the phase floor holds).
    miteVent: 6,
    // Opening: the run-memory line, then this long before the first move, s.
    introS: 2.5,
    // Pause between moves, s.
    restS: 0.7,
    // Sweep dash: tell s (phase 2 shorter, both at least 0.4 s), speed px per step, then
    // a stop where it lands (the punish window) s.
    dashTellS: 0.9,
    dashTellS2: 0.7,
    dashSpeed: 11,
    bumpS: 1.0,
    // Side-brush flick: tell s, grit bits, their spread, chip damage.
    flickTellS: 0.6,
    gritCount: 3,
    // Batch 116: the flick's arc peaks this far above the higher of brush and target, px.
    gritApexPx: 60,
    gritSpread: 1.2,
    gritWisps: 2,
    gritR: 5,
    gritPool: 12,
    // Edge Clean (phase 2): drive to the wall, tell s, then the brush runs up the wall at the
    // learned cling height for edgeS; its band around that height, px; brush reach from the
    // wall, px.
    edgeTellS: 0.8,
    edgeS: 1.0,
    edgeBandUp: 60,
    edgeBandDown: 30,
    edgeReachPx: 60,
    // Every third move in phase 2 is an Edge Clean (once a cling height is learned).
    edgeEvery: 3,
    // Drive speed (dock, edge, intro), px per step.
    driveSpeed: 3.5,
    // Dock pause (decision 59): about every 27 s; it stays at least 1.5 s (2.0 s).
    dockEveryS: 27,
    dockStayS: 2.0,
    // Contact: only the dash hurts (4w, it has a tell); otherwise Mu's body shoves him aside
    // without damage (no tell, so no hit: fairness rule). Standing on its top is safe.
    dashWisps: 4,
    // Batch 121 (owner 2026-12-14 14:09: "both", the heavy-dash cue): while cords feed a heavy
    // dash (cordHeavyAt or more uncut) its tell and the dash crackle with sparks along Mu's
    // front bumper (the floor spark trap's frames): the shield will not hold. Approved by the
    // owner 2026-12-14 14:17 (sample mu_surge_play.png, tools/art/surge). Switch.
    surgeOn: true,
    // Spark flicker, frames per second (two frames).
    surgeHz: 12,
    // Spark centres along the bumper, px in from its front tip (each spark 36 px wide).
    surgeXs: [20, 92, 164, 236],
    // The sparks' band on the bumper: its top above the floor, and its height, px.
    surgeTopPx: 72,
    surgeH: 40,
    // Batch 115 (studio proposal, owner can overrule): a dustball in the air in front of a
    // dashing Mu is carried on the air it pushes, then rides its bumper lip, instead of being
    // hit (dust is not swept from the air). On the floor in front of it he is hit as before.
    rideOn: true,
    // Batch 116 (owner 2026-12-14: "outlast"): Mu heats itself by working. A dash aimed at the
    // dustball that never touches him adds missHeat; a missed flick adds missHeat x flickMissK
    // (a back-off dash adds none). Switch; values are proposals tuned by bots.
    outlastOn: true,
    missHeat: 3,
    flickMissK: 0.5,
    // Batch 116d (outlast, every aimed move): an Edge brush or a Max Suction that ends without
    // touching him strains the motor too, by missHeat x this (it worked and caught nothing).
    // 0 switches it off.
    strainMoveK: 1,
    // Batch 116: how far Mu backs off from a dustball pinned at a lane end before dashing back,
    // px (proposal).
    backOffPx: 420,
    // Batch 115, R7 at three screens: the table leg is the arena's right wall (Mu docks against
    // it; a wall-jump climb to its rail); its width, px; the height of the rail and the hanging
    // cables above the floor, px; the lid's rounded end radius (not standable), px.
    legPx: 80,
    highPx: 320,
    cornerPx: 94,
    // Batch 32 (studio fix, owner may veto): the dash hurts only ahead of Mu's centre in the
    // way it drives; a dustball at its back as it drives off is not hit (its tell points
    // away). false brings back the old whole-body hit.
    dashFrontOnly: true,
    // Suction (decision 130): while dashing it pulls a drifting dustball in front of it,
    // px per step, within this range, px; letting go of Jump escapes.
    suckPx: 1.4,
    suckRangePx: 180,
    // Learning: heat-map bin px; cling-height bin px; weight of a dodge over the dash.
    binPx: 48,
    clingBinPx: 24,
    dodgeWeight: 30,
    // "Recalculating." when a dash ends this far from the dustball, px (it was fooled).
    fooledPx: 220,
    // Mites wander in (decision 60): one every this long, s, while fewer than mitesMax.
    miteEveryS: 9,
    mitesMax: 3,
    // Phase 3, Max Suction (batch 30; GDD 9: the Compress phase, T1). Proposals.
    // Switch for the whole move (unapproved features wait switched off).
    suckOn: true,
    // Tell s (on its body: it plants, the intake opens, the lens goes red, the whine rises).
    suckTellS: 0.8,
    // The pull lasts this long, s; it ends early once it gulps him.
    suckS: 2.2,
    // In phase 3 every third move (the one after an Edge Clean's turn) is a Max Suction.
    suckEvery: 3,
    // Pull in front of the intake, px per step: suckNearPull within suckNearPx (above the
    // run speed 3.6, so running alone loses there), falling to suckFarPull at suckRangePx3.
    // Behind Mu, on its top, or folded into a pellet: no pull (the Compress counter).
    suckNearPx: 150,
    suckNearPull: 4.3,
    suckFarPull: 1.2,
    suckRangePx3: 520,
    // Reaching the intake: this far from its front face, px; a standard hit, then a stop.
    intakePx: 26,
    suckWisps: 4,
    // A Compress slam landing on Mu's top during the tell or the pull clogs it: this much
    // Heat (about 7 needle-hits), and it stalls this long, s (a punish window).
    clogHeat: 9,
    clogS: 1.6,
    // Phase 4, Purge Overdrive / Spot Clean (batch 45; GDD 9: the Draft Dash phase, T2).
    // Proposals. Mu stops, lifts its side brushes and spins its turret up (the tell), then
    // spins in place and its brushes throw rings of grit that run out along the floor both
    // ways, too tall to jump: a Draft Dash through a ring (its untouchable start) or a cling
    // high on a wall is the answer. Switch for the whole move.
    spotOn: true,
    // Tell, s (on its body: brushes up, turret slit spinning, lens red).
    spotTellS: 0.8,
    // Rings per Spot Clean, and the time between them, s.
    spotWaves: 3,
    spotGapS: 1.0,
    // Before each later ring the brushes flare up again for this long, s (its own tell).
    spotFlareS: 0.5,
    // A ring's speed, px per step; its full height above the floor and thickness, px.
    spotSpeed: 5,
    spotH: 150,
    spotThick: 20,
    // His feet within this of Mu's top count as on it (the spinning top hurts), px.
    spotTopPx: 4,
    // Batch 51 (T3; GDD 9 "Roach Sentinels join in T3"; proposal): from phase 4 each dock
    // pause sends a Roach Sentinel out beside the dock, at most roachMax alive; gone when Mu
    // overheats. Off until the owner decides: bot wins of the four-phase fight (90 single
    // attempts) fall from 47 with none to 30 with one and 28 with two (batch 51).
    roachOn: false,
    roachMax: 2,
    // Batch 53, Mu's power cords (owner, 2026-12-13: "i want full game"; the four-room rush
    // "should be a difficulty barely doable so that people play full game"). Modelled on
    // Breath of the Wild, where each freed Divine Beast takes 1/8 of Calamity Ganon's health
    // and the unfreed ones' bosses join the fight. Four cords (R4, R6, R9, R12) feed Mu's
    // dock; each one cut weakens Mu. All four cut = the full-game fight, the values above
    // unchanged. Proposals, tuned by the rush sweep (tests/unit/rush.test.ts).
    // Switch: the cords scale Mu (false: no cords, as before batch 53).
    cordsOn: true,
    // Mu runs all four modes whatever he owns (false: one per ability owned plus one, GDD 9).
    // Off: with all four and no Compress or Draft Dash, bots won 1 of 90 attempts even with
    // every cord cut (batch 53 probe), so the rush's Mu keeps the modes he can answer.
    allModes: false,
    // Heat per phase grows by this fraction of heatPerPhase per uncut cord (none cut = 2x).
    cordHeatK: 0.5,
    // Each uncut cord adds this to the time between dock pauses (the heal windows), s.
    cordDockS: 4,
    // Each uncut cord speeds Mu up by this fraction: its dash and drive, its rests and its
    // tells (none cut = 1.4x, the fairness cap). Tells never drop under cordTellMinS, s.
    cordPaceK: 0.1,
    cordTellMinS: 0.4,
    // With at least this many cords uncut, Mu's dash and edge brush are heavy hits (8 wisps,
    // GDD 4's heavy class) and its grit standard (4).
    cordHeavyAt: 3,
    // Each uncut cord takes this fraction off the Dust he gains in the fight (Mu's intake at
    // full power swallows the dust knocked loose): none cut = 0x before the floor below.
    cordDustK: 0.25,
    // Batch 120b (owner 2026-12-14 13:17, option A: the rush barely doable): the Dust he gains
    // never drops under this fraction, so the rush leaves a few heals. Rush sweep (180 fights):
    // 0.02 won 1, 0.03-0.045 won 6 (3.3%), 0.05 won 60 (the Lens bot fits one more heal and
    // wins 54 of 60: a cliff, so 0.03 keeps a margin). The full game (all cut) is 1x.
    cordDustMin: 0.03,
    // R12's cord uncut: Roach Sentinels come out of the dock on each dock pause (roachOn:
    // from phase 4, for all).
    cordRoach: true,
    // ... from this phase, at most this many alive at once.
    cordRoachPhase: 1,
    cordRoachMax: 3,
    // A ring is grit: a projectile hit (the Goggles' ward takes one), this many wisps.
    spotWisps: 3,
    // In phase 4 every fourth move (moves 2, 6, 10...) is a Spot Clean.
    spotEvery: 4,
    // Batch 129/130: seconds on Mu's deck without a break before its next move is a Spot Clean
    // that throws him off, in any phase; 0 is off. Owner 2026-12-14 16:30: every Way but
    // Needle-only within 3 min, Needle-only any length; 10 s picked (searched plans: the rest
    // 88-150 s; at 20 s the Archer novice 176 s). Hint n.mu.hint.buck (owner 16:46 "ok").
    deckBuckS: 10,
    // The turret slit spins this many times faster than its scan in a Spot Clean.
    spotSpinK: 4,
    colSpot: '#c9c2b4',
    // Intake mouth on the body's front (w, h px), its glow, the air streaks drawn while it
    // pulls (the attack itself, not a marker), and the felt plug colour.
    intakeW: 60,
    intakeH: 24,
    colIntake: '#2a2a30',
    colIntakeGlow: '#ff3b30',
    colAir: 'rgba(235,240,255,0.55)',
    colPlug: '#b9a48c',
    // Overheat: it stops, then the ending starts after this long, s.
    overheatS: 3.0,
    // Heat bar (screen space).
    barW: 320,
    barH: 10,
    // Playtest 2026-12-26: y was 22, under Mu's own caption in the letterbox bar; now where the
    // other bosses' bar is (CONFIG.world.bossBarY), wholly under the letterbox bar.
    barY: 44,
    colHeat: '#ff6a3a',
    colHeatBack: 'rgba(255,255,255,0.15)',
    colHeatFloor: '#fff2d8',
    colGrit: '#cdbfae',
    colBrushHit: 'rgba(255,255,255,0.0)',
  },

  // Batch 19: dust traps (owner decision 142: every trap gets rid of dust; falling never
  // hurts dust). Values are proposals; every tell is at least 0.4 s and on the trap itself.
  traps: {
    // Batch 137 (owner 2026-12-14 22:21: traps "almost at the edge of drift"): each floor
    // hazard and gap over a hazard can be cleared by a drift jump launched anywhere in a
    // window at least this wide, px (tests/unit/crossings.test.ts; studio target).
    driftWindowPx: 150,
    // ... or this share of a launch surface shorter than that (a narrow toy block).
    driftWindowShare: 0.6,
    maxPerRoom: 8,
    // Vents start this many steps apart in a room.
    staggerSteps: 50,
    // Safe ground stays this far from a trap's centre, px.
    safeMarginPx: 70,
    // Vent: rest (the safe gap) s, warning s, suction s; grille half-width, height px.
    ventRestS: 2.0,
    ventTellS: 0.8,
    ventSuckS: 1.0,
    ventHalfW: 30,
    ventH: 10,
    ventSlots: 6,
    ventSlotGap: 9,
    // Suction: column height above the grille, reach beyond its edges, sideways pull and
    // downward pull per step, px; within catch height over the grille he is taken.
    ventColumnPx: 200,
    // Batch 137 (owner playtest 22:21, crossings.test): 50 left a 22 px run-up between R1's
    // hanging fibre wall and the pull; 20 with the vent at 930 lets 90 of 92 px launch over it.
    ventPullReachPx: 20,
    ventPullPx: 1.6,
    ventPullDownPx: 1.2,
    ventCatchPx: 30,
    // Tape snap: notices him within this far and this high, px; tell s; snap s; lies
    // flat s; half-width and reach up while it snaps, px.
    snapNoticePx: 110,
    snapNoticeUpPx: 120,
    snapTellS: 0.5,
    snapActiveS: 0.3,
    snapRearmS: 1.5,
    snapHalfW: 34,
    snapReachUpPx: 60,
    colVent: '#5a5f66',
    colVentSlot: '#1b1d20',
    colFibre: '#b3bcc0',
    colAir: 'rgba(220,230,240,0.35)',
    // Batch 150 (post-jam, players read the vent's air as lift): a vent pulls in, never lifts.
    // In the tell and while it pulls, its grille glows this red; its streaks are this cold
    // blue-grey and fall into the grille, narrowing as they go.
    colVentWarn: 'rgba(225,62,40,0.6)',
    colSuck: 'rgba(160,182,210,0.85)',
    // How far above the grille the fibres start in the tell, px.
    ventFibreTopPx: 18,
    colTape: 'rgba(235,228,205,0.85)',
    colTapeShine: 'rgba(255,255,255,0.9)',
    // Batch 43 (proposals): static sparks from a frayed wire end (R9): rest s, tell s (its tip
    // glows and quivers), sparking s; half-width and reach up while it sparks, px.
    sparkRestS: 1.6,
    sparkTellS: 0.6,
    sparkOnS: 0.5,
    sparkHalfW: 26,
    // Batch 137: 60 left a 105 px drift window over R9's sparks; 45 gives 180 px.
    sparkReachUpPx: 45,
    colWire: '#b8733f',
    colSparkTell: '#ffd27a',
    colSpark: '#bfe8ff',
    // Sticky-tape strips (the static traps in room.hazards): body, glossy edge, stuck specks.
    colStrip: 'rgba(232,224,198,0.80)',
    colStripEdge: '#fffaf0',
    colStripSpeck: '#5f6466',
  },

  // Batch 18: the rest of T0 (GDD 7). Proposals.
  progress: {
    // A Dust cache bursts into this many motes (a heal's worth: 32 Dust), drawn radius px.
    cacheMotes: 16,
    cacheR: 13,
    colCache: '#f2dfb8',
    // Stuck hints (decision 101): after this long with no gain, offstage Mu points to an
    // uncut cable, s (again after the same time).
    stuckS: 180,
    // The mid-game glimpse (decision 110): after the first cable, Mu passes behind the
    // hub's far wall gap: length s, its height in the gap, px, and drawn scale.
    glimpseS: 4.0,
    glimpseY: 150,
    glimpseK: 0.45,
    colGap: '#0e0a08',
  },

  // Batch 17: the ending (GDD 2). Timings and sizes are proposals.
  ending: {
    // The family arcs out of Mu's bin into the sunbeam, s; arc height px; spacing px.
    spillS: 2.0,
    arcPx: 90,
    familyGapPx: 26,
    // The sunbeam: share of the arena from the gate, and half-width px.
    sunAt: 0.55,
    sunHalfW: 70,
    // In the light before the footsteps, s.
    lightS: 4.0,
    // The Giant's footsteps: count, gap s, shake px and steps.
    thuds: 3,
    stepGapS: 0.8,
    thudShakePx: 7,
    thudShakeSteps: 12,
    // The broom: sweep time s, head size px, handle width px.
    broomS: 2.4,
    broomW: 260,
    broomH: 120,
    handleW: 18,
    fadeS: 1.5,
    // The ending screen waits this long before Continue works, s.
    screenMinS: 1.5,
    promptY: 96,
    promptFont: '600 18px system-ui, sans-serif',
    titleFont: '600 34px system-ui, sans-serif',
    colSun: 'rgba(255,214,150,0.22)',
    colBroom: '#7a5a38',
    colHandle: '#5c4329',
    colPrompt: '#f4ecdf',
    colScreen: '#0b0908',
  },

  // The habit Mu names when its fight starts (decision 114): thresholds over the run.
  muHabit: {
    wallJumps: 20,
    drifts: 40,
  },

  // Batch 15: the Knight kit and the Static meter (GDD 4-6). Owner numbers: armor 25 per
  // piece, DR = A/(A+100) capped 60%, rounded to the nearest wisp, minimum 1; heal channel
  // +0.125 s per 25 armor; 4 pockets, a trinket takes 2. The rest are proposals.
  knight: {
    // Thimble Shield bash: needle-hits per bash, reach change from the Needle's, px, extra
    // thickness, px, time between bashes, s. One bash, no combo chain.
    bashHits: 2,
    bashReachPx: -14,
    bashThickPx: 14,
    bashCoolS: 0.5,
    // Shield charge (Ability): length s, speed px per step, needle-hits on contact, time
    // between charges s. While charging, strands and darts from the front are blocked.
    chargeS: 0.25,
    chargeVx: 8,
    chargeHits: 2,
    chargeCoolS: 0.9,
    // Batch 117a (owner 2026-12-14: each Way heats Mu its own way; the Knight anchors): a shield
    // charge facing Mu that meets its dash front blocks it (no hit; the dash stops in a Bump)
    // and one facing its intake braces against Max Suction (no gulp; the suction ends). Each
    // adds a Heat burst, and Mu recoils away from him (no free hits at its face: stopped in
    // place, it gave a 50 s win) and does not rest. Switch; values are proposals tuned by bots.
    muBlockOn: true,
    // How far Mu recoils from a block or a brace, px (it backs off at dash speed, no rest).
    muRecoilPx: 320,
    // The block's shock ends his charge and throws him back at this many times hurtVx, with
    // hurtVy (0: he holds his ground).
    muBlockKnock: 2,
    // The shell rings after a block or a brace: no charge for this long, s (the next dash is
    // jumped; blocking every dash shortened Mu's cycle and won the fight in about 2 minutes).
    muBlockCoolS: 3,
    // Heat per blocked dash (bots, Knight 3 phases: 6 won in 50 s; 2 with the cooldown below
    // gives 202-215 s, against 254 s jumping every dash). Batch 118 (decision 24, pure within
    // 1.25x of the best mix): 6 with a 3 s cooldown; at Heat per phase 50 four phases
    // 148-169 s against the Mix 142 s.
    muBlockHeat: 6,
    // Heat per braced Max Suction.
    muBraceHeat: 6,
    // Batch 120b (owner 2026-12-14 13:17, option A): false = a cord-fed heavy dash (cordHeavyAt
    // or more cords uncut) goes through the shield; he jumps it like every build. Blocking it
    // had won 58 of 60 rush fights. The brace and the full game's block are unchanged.
    muBlockHeavy: false,
    // Armor per Knight piece (the Shell, each Knight trinket) and the DR cap.
    armorPer: 25,
    drCap: 0.6,
    // Heal channel added per 25 armor, s.
    healPer25S: 0.125,
    // Knight 2-piece bonus: knockback and suction factor.
    twoPieceKnock: 0.5,
    // Pockets (T0), and pockets a trinket takes.
    pockets: 4,
    pocketsPer: 2,
    // Items lying in the world: pickup reach and drawn size, px.
    pickPx: 26,
    itemR: 8,
    colShell: '#c9ced3',
    colTrinket: '#d8cfbd',
    colItemRim: '#6f777e',
    // The nest loadout panel (Down while resting).
    panelX: 330,
    panelY: 120,
    panelW: 300,
    rowH: 30,
    panelFont: '16px sans-serif',
    colPanel: 'rgba(16,12,10,0.88)',
    colPanelText: '#efe6d8',
    colPanelDim: '#8d8276',
    colPanelCursor: 'rgba(232,201,154,0.25)',
  },

  // Batch 28: cracks only a Compress pellet squeezes through (GDD 7). Proposals.
  crack: {
    // Slit height at floor level, px (the pellet is CONFIG.compress.pelletH tall).
    h: 18,
    // Slit width, px.
    w: 44,
    // The slit drawn in the wall or baseboard.
    col: '#0b0806',
  },

  // Batch 27: the Safety Pin Rogue (GDD 6). Every value is a studio proposal.
  // Batch 44: the Lens Archer's T2 pieces (GDD 6). Values and trinket effects are proposals.
  archer: {
    // Goggles: sunbeam drain factor (halved); Foil Wrapper halves it again.
    gogglesDrainK: 0.5,
    foilDrainK: 0.5,
    // Glow-star Sticker (proposal; the GDD's "a pip kept after a rest" did nothing, rests keep
    // pips): out of sunlight a pip regrows every this many s, up to this many.
    glowS: 8,
    glowMax: 1,
    // Archer 2-piece: pips charge this much faster in sunlight.
    twoPieceK: 2,
    // Focus beam (all 5 pieces): Ability held this long with a pip spends it: a piercing beam
    // this long and tall, this many needle-hits on everything it crosses.
    beamHoldS: 0.3,
    beamPx: 360,
    beamH: 18,
    beamHits: 3,
    beamShowS: 0.15,
    colBeam: '#fff4c2',
    // Batch 117c (owner 2026-12-14: each Way heats Mu its own way; the Archer overheats the
    // motor): with all 5 Archer pieces each Lens bolt that hits Mu adds muBoltHits extra
    // needle-hits of Heat (a little, from range), and a Focus beam across Mu's turret cooks it: muCookPerS Heat a second for
    // muCookS (a new beam restarts it). Switch; values are proposals tuned by bots.
    muOn: true,
    // Batch 118 (decision 24): 0.3; four phases 158-159 s against the Mix 142 s (0.1: 216 s).
    muBoltHits: 0.3,
    muCookS: 4,
    muCookPerS: 1.5,
    // While cooking, a hot band glows round the turret's foot (owner approved 2026-12-14 14:21), px.
    muCookBandPx: 6,
    colCook: 'rgba(255,150,90,0.75)',
  },
  // Batch 42: the Static Mage (GDD 6, T2). Values and trinket effects are proposals.
  mage: {
    // Copper Wire: the Needle's combo, plus a short spark forward on each swing (a projectile
    // hit, GDD 6): speed px per step, life s (about 150 px).
    sparkSpeed: 10,
    sparkLifeS: 0.25,
    // Ability = vertical blink: px straight up (never into a solid), wait s, i-frames s.
    blinkPx: 110,
    blinkCoolS: 0.6,
    blinkIframeS: 0.1,
    // Rubber Band: the blink goes this much further.
    rubberK: 1.4,
    // Static fill factors: Capacitor Battery; Mage 2-piece (GDD 6: twice as fast).
    batteryK: 1.5,
    twoPieceK: 2,
    // Balloon Scrap: drift falls at this share of its speed.
    balloonFallK: 0.7,
    // Chain arc (all 5 pieces): Ability held this long with a full Static meter; up to this
    // many targets within this many px of him; needle-hits on each. Spends the meter.
    arcHoldS: 0.3,
    arcTargets: 4,
    arcRangePx: 220,
    arcHits: 2,
    // The Robe's barrier soaks a hit; i-frames after it soaks, s.
    barrierIframeS: 0.4,
    // Box prototype colours: the barrier ring, the Wire where it lies.
    colBarrier: '#9fd7ff',
    colWire: '#c8743a',
    // Batch 117d (owner 2026-12-14: each Way heats Mu its own way; the Mage short-circuits
    // it): a chain arc on Mu stalls it (whatever it was doing stops in a rest, a punish window;
    // its scan slit goes dark; look owner approved 2026-12-14 14:21) for muStallS, at most once per muStallCoolS, and chokes its
    // vent for muVentStopS. Not while it docks. Switch; values are proposals tuned by bots.
    // Owner 2026-12-14 15:28: the Mage's deck fight at 64-70 s for every skill is "fine" (kept).
    muOn: true,
    muStallS: 0.8,
    muStallCoolS: 5,
    muVentStopS: 2,
  },
  rogue: {
    // Batch 117b (owner 2026-12-14: each Way heats Mu its own way; the Rogue backstabs the
    // filter): the grille end of Mu's body (its rear quarter, with the approved art's vent
    // grille) is the target. A back hit (the Rogue's crit) counts only there, and it chokes the
    // vent: no venting for muVentStopS. Switch (off: any hit behind its middle is a back hit,
    // as before).
    muGrilleOn: true,
    // The grille end's width at the body's rear, px (it takes in the painted grille, 251 to
    // 377 px behind Mu's middle).
    muGrillePx: 320,
    // No venting for this long after a grille hit, s.
    muVentStopS: 3,
    // Extra needle-hits per grille hit, on top of the crit (proposal 0: tuned by bots).
    muGrilleHits: 0,
    // While choked the approved art's vent grille glows (owner approved 2026-12-14 14:21): its 6
    // slats in bakeMuBody's units (700 wide from the front end at x 10, lid top y 98).
    muGrilleDrawOn: true,
    muVentU: [520, 146, 80, 5, 10, 6],
    colGrilleChoked: 'rgba(255,150,90,0.75)',
    // Safety Pin stab: reach added to each Needle swing, px (a thin, long stab).
    stabReachPx: 14,
    // Safety Pin stab: thickness added to each Needle swing, px (negative is thinner).
    stabThickPx: -6,
    // Safety Pin stab: factor on the Needle's time between swings (faster).
    stabCoolK: 0.75,
    // Step-through (Ability): how long it lasts, s; he cannot be hit for that long.
    stepS: 0.15,
    // Step-through speed, px per step (about 81 px in all, through any body).
    stepVx: 9,
    // Time between step-throughs, s.
    stepCoolS: 0.8,
    // Turn round at the end of a step-through, to face the back just passed.
    stepTurn: true,
    // Watch Gear: factor on the step-through's time between uses.
    watchCoolK: 0.5,
    // Pin Flurry (all 5 Rogue pieces): Ability held this long from the press, s.
    flurryHoldS: 0.3,
    // Pin Flurry: stabs in one flurry.
    flurryStabs: 5,
    // Pin Flurry: time between its stabs, s.
    flurryGapS: 0.08,
    // Pin Flurry: needle-hits per stab.
    flurryHits: 1,
    // Pin Flurry: reach added to each stab beyond the Pin's, px.
    flurryReachPx: 20,
    // Pin Flurry: time before the next flurry, s.
    flurryCoolS: 2,
    // Tissue Cloak: every Nth enemy hit misses him.
    evadeEvery: 4,
    // Tissue Cloak: i-frames after a missed hit, s (so one strike is not counted twice).
    evadeIframeS: 0.3,
    // Rogue 2-piece: needle-hits added to a melee hit on a back turned to him.
    critHits: 1,
    // Pencil Shaving: needle-hits added on top of a crit.
    shavingCritHits: 1,
    // Dryer Sheet: factor on how long a snare slows him.
    dryerSnareK: 0.5,
    // Pockets once the Warden crumbles (GDD 6: 6 in T1).
    pocketsT1: 6,
    // Where the Safety Pin lies on a return to R4 if it was left there: px past the arena's start.
    pinInPx: 300,
    // Items on the ground and the HUD icon (box prototype colours).
    colPin: '#c8ccd2',
    // Tissue Cloak on the ground.
    colCloak: '#f1ede4',
    // Rogue trinkets on the ground.
    colTrinket: '#e2c79d',
  },

  // Batch 15: the Static meter (GDD 5). Proposals.
  stat: {
    // Fills from carpet friction (running on a carpet room's floor) and wall slides, per
    // step; never heals (decision 19).
    max: 100,
    carpetPerStep: 0.12,
    slidePerStep: 0.5,
    // The wall-jump pounce: a slash within this long after a wall-jump spends cost and
    // adds a needle-hit.
    pounceS: 0.35,
    pounceCost: 33,
    pounceHits: 1,
    // HUD bar.
    barX: 22,
    barY: 72,
    barW: 150,
    barH: 6,
    colBar: '#fff3a8',
    colBarBack: 'rgba(255,255,255,0.15)',
  },

  // Batch 14: the Matriarch's arena in R3 and what she leaves. Values are proposals.
  den: {
    // The fight starts this far past the gate, px.
    startInPx: 60,
    // Where the Remnant waits outside the gate, px before it.
    remnantOutPx: 90,
    // Shake: spacing of the dropped mites, px.
    shakeSpreadPx: 34,
    // The Thimble Shield on the floor: pickup reach, drawn size, px.
    pickPx: 28,
    shieldR: 11,
    colShield: '#c9ced3',
    colShieldRim: '#6f777e',
    colGate: '#2a1f19',
  },

  // Batch 22: Macro Felt in the game (style approved 2026-12-05; documentary sample approved
  // 2026-12-12). Values ported unchanged from tools/art/doc-sample.mjs unless marked.
  felt: {
    seed: 20261205,
    // Sprites are baked at this many backing pixels per game pixel (the pixel ratio cap).
    artScale: 1.5,
    // The approved dustball's sizes, sprite units.
    coreR: 15,
    fluffR: 31,
    // Drawn so the felt core matches the hit core (player.coreR 9 / coreR 15; decision 25:
    // the core is the hitbox). The approved sample drew it at 1.0 (studio change, the owner
    // can overrule).
    dustK: 0.6,
    strokesMin: 70,
    strokesMax: 200,
    strokeAlpha: 0.9,
    frontShare: 0.2,
    edgeShare: 0.78,
    innerAlpha: 0.4,
    curl: 0.9,
    skew: 1.1,
    feltAlpha: 1.0,
    feltLitAlpha: 0.35,
    // Every hair at least 1 px wide on screen (GDD 11).
    minHairPx: 1,
    // The one warm light: from the upper left, radians.
    lightAngle: -2.36,
    dust: { core: '#3e4244', deep: '#5f6466', mid: '#7a8082', light: '#b3bcc0', rim: '#f0dcbf', felt: '#6c7173' },
    eye: '#050506',
    glint: '#ffffff',
    // The approved Dust Mite, sprite units; its cell; drawn so its body matches the hit box
    // (mite.halfW 11 / rx 15; studio change like dustK).
    mite: { core: '#3b2e28', deep: '#5a473d', mid: '#7a6252', light: '#b8997f', rim: '#f0dcbf', leg: '#2a201b', rx: 15, ry: 10, cellW: 64, cellH: 40 },
    miteK: 0.73,
    // The tell's closing flash over the mite sprite: colour and strength.
    miteFlash: '#ffffff',
    miteFlashAlpha: 0.55,
    // Carpet rooms' backdrop.
    carpet: { dark: '#4a2a27', base: '#7a4a43', mid: '#9a5d54', light: '#cba092' },
    wallTop: '#120c0b',
    wallBottom: '#2a1c19',
    farFibre: 'rgba(62,41,37,0.8)',
    fg: '#140b0a',
    ropeDim: 0.4,
    beamRgb: '255,214,160',
    beamAlpha: 0.30,
    // Sunbeams lean in from the upper left over their gameplay column, px (proposal).
    beamLeanPx: 140,
    // Solids in felt rooms (proposal: the box platforms take the carpet's dark tones).
    solid: '#2e1b18',
    solidTop: '#9a5d54',
    // Batch 62 (owner, 2026-12-13, decision 153: "add in graphics"): R6 Desktop Canyon, the
    // desk at dust scale. On since batch 65: the owner's "ok continue" (2026-12-13 17:54) after
    // the sample was sent, read as approval (decision 154).
    deskArtOn: true,
    // Batch 71 (owner 2026-12-14: "do up all graphics and audio"): R7 Baseboard Altar, Mu's room,
    // the Spotless Void. Off = the box prototype.
    altar: {
      on: true,
      // Wall above the baseboard, top and bottom.
      wallTop: '#0f0c0b',
      wallBottom: '#1d1714',
      // Batch 115: R7's fixed solids by index (f floor, g gate, d Mu's deck, l its lips, c the
      // hanging cables, L the table leg, r its rail).
      kinds: 'fgdllcccLr',
      // The table leg (turned wood, a metal glide at its foot) and its rail: [shadow, body, lit].
      wood: ['#3a2618', '#6b4a30', '#a07a56'],
      glide: ['#5c6268', '#a9b0b6', '#e8ecef'],
      // The hanging cables: white charger cord [shadow, body, lit].
      hang: ['#7e848a', '#d6d9dc', '#ffffff'],
      // Hanging cable thickness and how far each rises past its platform, px.
      hangPx: 14,
      hangRisePx: 90,
      // The baseboard's height above the floor, px, and its painted face (in shadow, so the
      // dustball's light fluff and white Mu both read against it).
      boardPx: 250,
      board: '#3a322c',
      boardDark: '#241e1a',
      // Paint grain strokes per screen and their tones.
      grainLines: 90,
      grainLight: 'rgba(120,104,88,0.18)',
      grainDark: 'rgba(10,8,6,0.35)',
      // The moulding along the top: bead height px, tones, the lit edge line.
      mouldPx: 14,
      mould: '#5a4e43',
      mouldLight: '#8a7966',
      mouldEdge: '#c9b79c',
      // The window's warm light from the room's left end and the machine's cold at the right.
      warmRgb: '226,173,126',
      warmAlpha: 0.16,
      coldRgb: '150,180,200',
      coldAlpha: 0.10,
      // Bumper scuffs on the paint, per screen (right half of the room only).
      scuffs: 10,
      scuff: 'rgba(12,10,9,0.55)',
      // The Spotless Void: tile tone, its hard reflection of the board, grout, tile size px,
      // grout lean, the front-edge shine.
      tile: '#b9bfc4',
      tileRefl: '#2a2622',
      reflPx: 10,
      grout: 'rgba(90,98,106,0.6)',
      tilePx: 120,
      tileRowPx: 24,
      tileLean: 0.6,
      tileShine: '#f4f6f8',
      // The wall outlet above the dock (the altar): distance of its centre from the room's
      // right end, size, gap above the moulding, blur px; tones; the two cords.
      outletFromRightPx: 300,
      outletW: 210,
      outletH: 250,
      outletAbovePx: 40,
      outletBlurPx: 3,
      outlet: '#4a4339',
      outletShade: 'rgba(0,0,0,0.25)',
      socket: '#1b1714',
      plug: '#2c2a28',
      cord: '#151515',
      cordPx: 9,
      // The tile toward the front edge (lighter, nearer the lens).
      tileFront: '#cfd4d8',
      // Mu's dock: size px and tones; the charge light.
      dockW: 70,
      dockH: 64,
      dock: '#1c1f23',
      dockEdge: '#4a5058',
      contact: '#c9a24a',
      led: '#5cff8a',
      // Out-of-focus foreground band at the bottom edge, px and colour.
      fgPx: 26,
      fg: '#0a0909',
    },
    // Batch 74: R8 Laundry Pile, worn clothes at dust scale. Off = the box prototype.
    laundry: {
      on: true,
      wallTop: '#0c0a0c',
      wallBottom: '#1c1618',
      // Giant drape colours (muted denim, shirt, sock, grey tee).
      cloths: ['#2b3546', '#4a4038', '#5a2a2a', '#3c3b3e', '#2e3a33'],
      // Solids: f floor, w cobweb lid, c jeans cuff over the tunnel, h hem, k knitted wall.
      kinds: 'fffwchhhk',
      // Batch 114 (owner: "redraw ... R8 ... mu is giant compared to them", 2026-12-14): the
      // clothes as near giants, their tops off screen.
      near: {
        // Drape fold spacing px (each fold 1.1-1.6 of it wide).
        foldStep: 230,
        // Cloth threads: spacing px and darkness 0-1.
        threadPx: 6,
        threadAlpha: 0.2,
        // A seam across the drapes: y; stitch length px; stitch colour (orange jeans thread).
        seamY: 150,
        stitchLen: 26,
        stitch: '#c8843a',
        // Shirt buttons: x in the room, y, radius px, [shadow, body, lit].
        buttons: [1180, 2700],
        buttonY: 260,
        buttonR: 120,
        button: ['#2e2a26', '#5a544a', '#7e776a'],
        // Veil over the drapes 0-1 (keeps the lane behind the dustball dark enough).
        veil: 0.45,
        // Terry loops: spacing, radius and line width px.
        loopStep: 22,
        loopR: 11,
        loopW: 3,
        // The jeans cuff's denim [shadow, body, lit].
        denim: ['#141c2c', '#2a3a58', '#4a6088'],
        // The sweater: [base, stitch left, stitch right]; one knit stitch w and h px; ribbing px.
        knit: ['#1e1416', '#43292b', '#563436'],
        knitW: 44,
        knitH: 34,
        ribPx: 40,
      },
      // Window glow over the pile: x in the room, colour, strength.
      glowX: 200,
      glowRgb: '226,173,126',
      glowAlpha: 0.18,
      // The towel floor: base, loop tones, loops per screen, lit edge; the open pit.
      towel: '#5b5148',
      towelLight: '#8a7d70',
      towelDark: '#3c342d',
      towelEdge: '#a89886',
      pit: '#070506',
      // A hem's drape below it, px.
      drapePx: 26,
      // Hem cloth, cycled per solid: [shadow, body, lit lip].
      folds: [['#1f2a3a', '#33455e', '#6a83a3'], ['#3a302a', '#5a4a3e', '#9a8470'], ['#3a1c1c', '#5a2c2c', '#a45a50'], ['#2b2b2e', '#48484d', '#8a8a92']],
      fg: '#070606',
    },
    // Batches 85-89: small pieces in felt, one atlas under the loading card. Off = the box
    // prototypes (discs, flat strips).
    bits: {
      on: true,
      // The soft glow under an item lying in the world: rgb and strength.
      glowRgb: '255,236,190',
      glowAlpha: 0.45,
      // Item colours: bottle-cap side and top, lit metal; button [body, rim, holes]; penny
      // [body, rim, lit]; paperclip steel; tissue [paper, folds]; shaving wood and paint;
      // watch gear [brass, hub, lit]; dryer sheet and its fold; wool sock [body, ribs, toe];
      // battery [body, band]; balloon [rubber, shine, knot]; rubber band; bead thread, bead and
      // its deep; spoon [chrome, shine]; glow-star sticker and its glow rgb; foil [base, lit, dark].
      capSide: '#8a8f96',
      capTop: '#b23a2e',
      metalLit: '#f4f6f8',
      button: ['#c8b08a', '#8a7454', '#3a2e20'],
      copper: ['#b0683a', '#7a4424', '#f0b080'],
      steel: '#c8d0d8',
      tissue: ['#f2f0ea', '#b8b4aa'],
      wood: '#d8b07a',
      paint: '#e0b020',
      brass: ['#b08a3a', '#8a6a2a', '#f0d080'],
      sheet: 'rgba(236,240,248,0.92)',
      sheetFold: '#c8ccd6',
      wool: ['#8a8a90', '#6a6a70', '#a83a3a'],
      battery: ['#3a3c44', '#c8a030'],
      balloon: ['#c43a3a', '#f08a7a', '#8a2222'],
      rubber: '#b08a5a',
      thread: '#a89a84',
      bead: '#9ad8f0',
      beadDeep: '#2a6a8a',
      chrome: ['#c8d0d8', '#ffffff'],
      star: '#d8f0a0',
      starRgb: '200,255,160',
      foil: ['#a8b0b8', '#e8eef4', '#6a7078'],
      // A Dust cache: [core, deep, mid, light, rim] like the dustball's felt, and its thread.
      cache: ['#6a6458', '#8a8474', '#c8bca4', '#f2dfb8', '#fff4dc'],
      cacheThread: '#b03a30',
      // The Remnant: its cold glow rgb and the ghost dustball's strength 0-1.
      remnantRgb: '170,200,255',
      remnantAlpha: 0.6,
      // Lens bolts and flea orbs: glow rgb.
      boltRgb: '200,236,255',
      orbRgb: '159,216,255',
      // Hit puff fibres.
      fibre: 'rgba(240,230,210,0.85)',
      // Sticky tape [deep, body, lit edge] over the pale backlight; dust stuck in it.
      tape: ['rgba(200,176,120,0.85)', 'rgba(236,222,180,0.85)', '#fffaf0'],
      speck: '#5f6466',
      // Mu's wheel: [tyre, tread, hub, spokes, hub shine].
      wheel: ['#202328', '#3e434a', '#d8dce0', '#8a9098', '#ffffff'],
    },
    // Batches 80-84: the remaining creatures in felt, one atlas under the loading card. Off =
    // the box prototypes. Looks are [core, deep, mid, light, rim] like the approved mite.
    critters: {
      on: true,
      // Strength of a baked flash tint (tell flash, hurt), 0-1.
      flashK: 0.7,
      // Silverfish: silver scales; the armoured head plate.
      fish: ['#3c444e', '#56606c', '#8d97a3', '#c6ced8', '#eef2f6'],
      fishHead: '#3e4752',
      // Static Flea: glossy purple-brown; the tell's glowing legs, its glow rgb.
      flea: ['#2a2232', '#3e3348', '#5d4f6e', '#8a7a9c', '#d4c8e0'],
      fleaGlow: '#9fd8ff',
      fleaGlowRgb: '159,216,255',
      // Roach Sentinel: glossy brown; the front shield and its rim; wings [membrane, veins].
      roach: ['#24170f', '#3a271b', '#4b3527', '#8a6648', '#e0c8a8'],
      roachShield: '#1e140d',
      roachShieldRim: '#6a5038',
      roachWing: ['rgba(176,136,90,0.7)', 'rgba(90,60,34,0.8)'],
      // Mothball Warden: chalky camphor; eye hollows and their glint; the vapour off him.
      warden: ['#8d9186', '#aab0a4', '#d0d4ca', '#e8ebe2', '#ffffff'],
      wardenEye: '#2a2e2c',
      wardenEyeGlint: '#bfe8ff',
      vapour: 'rgba(220,228,224,0.3)',
      // The bed slat he slams (the strike itself): wood and its edge.
      slat: '#6a4a30',
      slatEdge: '#3a2818',
      // Moth larvae: [core, deep, mid, light, rim] (the body takes the role's tint), the head
      // capsule, the curled body.
      larva: ['#6a6052', '#8a8174', '#d6ccb8', '#efe6d4', '#fff8ea'],
      larvaHead: '#4a3424',
      larvaCurled: '#b0a694',
      // Sunbeam Prism: glass [left, middle, right], the back face, the spectral band (colours,
      // strength), the lit edge and outline.
      prism: {
        glass: ['#9fc0d2', '#dcecf4', '#b4ccd8'],
        backFace: 'rgba(80,110,130,0.35)',
        spectrum: ['#ff6a6a', '#ffb04a', '#ffe86a', '#7ae07a', '#6ab0ff', '#a67aff'],
        spectrumAlpha: 0.6,
        edge: '#ffffff',
        rim: '#6f8796',
      },
    },
    // Batches 75-79: kinds strings name each of a room's solids in order (f floor, then the
    // room's own letters); the unit test checks each has one letter per solid.
    // Batch 75: R5 Bookshelf Peak, inside a bookcase. Off = the box prototype.
    shelf: {
      on: true,
      // Solids: f floor, b card slip jutting from a seam, u ruler on its edge, s ruler lying
      // flat, w card slip under the window (batch 114: the books are near giants now).
      kinds: 'fbbuusw',
      // Batch 114 (owner: "redraw R5 ... mu is giant compared to them", 2026-12-14): giant
      // standing spines behind the lane, feet on the shelf board, tops off screen.
      near: {
        // Seam x in the room between giant books (the room is 1920 wide); the card slips jut
        // from 460 and 680, the shaft is 1050, doors at 85 (R1) and 1245 (R6), window 1660.
        seams: [-200, 85, 460, 680, 1050, 1245, 1660, 2100],
        // Width px of the gap at each seam (the window gap shows the glass).
        gaps: [10, 70, 12, 12, 40, 70, 210, 10],
        // Index of the seam that is the window gap.
        windowSeam: 6,
        // Cloth per spine [shadow, body, lit], cycled.
        cloth: [['#1c0e0c', '#3e1e19', '#6a3a30'], ['#0c1420', '#1c2e44', '#3a5470'], ['#11180c', '#26341c', '#46603a'], ['#1e180c', '#40341c', '#6a5a36'], ['#160e18', '#30223a', '#54405e']],
        // Cloth threads at dust scale: spacing px and darkness 0-1.
        weavePx: 5,
        weaveAlpha: 0.22,
        // Gilt band near each spine's foot: px above the shelf and height px; its colour.
        bandUp: 150,
        bandH: 24,
        // The band's height differs book to book by up to this many px.
        bandJitter: 40,
        gilt: '#8a7040',
        giltDark: 'rgba(40,28,12,0.6)',
        // A fragment of a giant stamped letter above the band: stem width px, alpha.
        letterW: 26,
        letterAlpha: 0.55,
        // Veil over the spines 0-1 (keeps the lane behind the dustball dark enough).
        veil: 0.38,
        // Ruler tick spacing px (one millimetre at dust scale) and ink.
        tickPx: 12,
        tickInk: 'rgba(24,18,10,0.85)',
      },
      // Card slips [shadow, body, lit] and the ply line.
      card: ['#8a7e66', '#d8ccae', '#f6eed8'],
      cardPly: 'rgba(110,96,72,0.55)',
      // Rulers [shadow, body, lit] (wood).
      ruler: ['#6a4a2a', '#b08650', '#e8c890'],
      // The back panel (seen in the gaps between the giant books): top and bottom tone.
      wallTop: '#0c0907',
      wallBottom: '#1a130e',
      // The window's cool light, high on the far side: x in the room, y, radius, colour, strength.
      glowX: 1660,
      glowY: 40,
      glowR: 620,
      glowRgb: '186,204,226',
      glowAlpha: 0.24,
      // The window's glass in the gap between the books: sky top and low.
      windowTop: '#9fb4c8',
      windowLow: '#d8d2c0',
      // Out-of-focus garden through the glass; the window frame's mullion and bar px, bar y.
      windowFar: 'rgba(80,96,88,0.45)',
      mullionPx: 22,
      barY: 150,
      // The bottom shelf board: wood, grain, lit edge, grey fuzz; the open pit.
      board: '#4a3424',
      grain: 'rgba(30,20,12,0.6)',
      boardEdge: '#a07a52',
      fuzz: 'rgba(150,150,150,0.35)',
      pit: '#060403',
      // The card slip under the window, lit cool [shadow, body, lit]; also the window bar.
      ledge: ['#5a5650', '#b8b2a6', '#f4f0e4'],
      fg: '#050403',
    },
    // Batch 76: R9 Cable Nest, behind the desk. Off = the box prototype.
    cable: {
      on: true,
      // Solids: f floor, c cable.
      kinds: 'fccccc',
      wallTop: '#05060a',
      wallBottom: '#0e1016',
      // Far cables hanging in loops: colours, blur px, veil 0-1.
      far: ['#1a1b20', '#26282e', '#3a3c42', '#58564f'],
      farBlurPx: 7,
      dimFar: 0.35,
      // The far power strip: one per stripEveryPx, its body, LED colour and glow rgb.
      stripEveryPx: 1400,
      strip: '#2a2c30',
      led: '#ff6a4a',
      ledRgb: '255,106,74',
      // Far blue glints in the gloom: chance per 110 px slot, colour, radius px, strength.
      sparkChance: 0.35,
      sparkRgb: '120,170,255',
      glintPx: 9,
      glintAlpha: 0.45,
      // The drooping ends of the cables he stands on: strength 0-1.
      droopAlpha: 0.45,
      // The floor under the desk: base, fuzz, cold lit edge; the open pit.
      floor: '#18181c',
      fuzz: 'rgba(120,124,134,0.28)',
      floorEdge: '#4a5a78',
      pit: '#030305',
      // Cables he stands on, cycled per solid: [shadow, body, lit]; twist-tie colour.
      cables: [['#08080a', '#26272c', '#7a7f8c'], ['#6a6862', '#c8c4ba', '#f4f2ea'], ['#141418', '#3a3c44', '#9aa2b4']],
      tie: '#2f6a3a',
      fg: '#020203',
    },
    // Batch 77: R10 Window Sill, the bright edge of the world. Off = the box prototype.
    sill: {
      on: true,
      // Solids: f floor, c curtain, w window frame, s sill.
      kinds: 'fcws',
      // Sky through the glass, top and low.
      skyTop: '#c4d4e2',
      skyLow: '#efe2c8',
      // Far trees, the roof line, blur px.
      trees: ['#a8b8a0', '#98ae94', '#b4c0a4'],
      roof: '#b8aa98',
      farBlurPx: 9,
      // Glass streaks; mullion paint colour.
      streak: 'rgba(255,255,255,0.12)',
      mullion: '#e8e2d4',
      // Sunbeams: colour, strength, lean px, motes per beam, floor pool radius px.
      beamRgb: '255,236,196',
      beamAlpha: 0.3,
      leanPx: 160,
      motes: 50,
      poolPx: 140,
      // The far corner's shade: where it starts (room x), its strength, and at the wall.
      shadeFromX: 1500,
      shade: 0.55,
      shadeEnd: 0.9,
      // The painted sill: paint, hairline cracks, chips, lit edge; the open pit.
      paint: '#dcd4c2',
      crack: 'rgba(120,110,92,0.55)',
      chip: '#9c8e74',
      paintEdge: '#fffaee',
      pit: '#1a1612',
      // The curtain and its tassel cord: [fold dark, fold light, lit].
      curtain: ['#5e6a4e', '#8a9874', '#c4cfae'],
      // Window frame and sill: painted wood [shadow, body, lit].
      frame: ['#a8a294', '#e4ded0', '#ffffff'],
      fg: '#2a241c',
      // Batch 115 ("dust is macro", owner 2026-12-14): the window as a near giant.
      near: {
        // Mullion width px (several dustballs) and spacing px (at most one per screen).
        mullionW: 230,
        mullionPx: 1400,
        // Brush strokes per mullion, paint drip length px.
        strokes: 26,
        dripPx: 90,
        // Water spots on the glass: per screen, radius min and spread px.
        spots: 9,
        spotR: 18,
        spotSpread: 60,
        // The curtain drop behind: width px, fold width px, weave spacing px.
        dropW: 520,
        foldPx: 150,
        weavePx: 7,
        // Braided cords (the tassel cord and the blind cord): twist spacing px.
        twistPx: 16,
        blindCord: ['#8a8476', '#c8c2b2', '#f0ebe0'],
      },
    },
    // Batch 78: R11 Toy Box, inside the lid. Off = the box prototype.
    toy: {
      on: true,
      // Solids: f floor, b crayon stub lying, s yo-yo string hanging, t crayon stub standing.
      kinds: 'fbbbst',
      wallTop: '#0e0906',
      wallBottom: '#22170f',
      // Plywood seam colour and spacing px.
      ply: '#0a0604',
      plyPx: 320,
      // Giant toys: ball gores (two colours and white), tyre rubber, doll skin, eye white, iris, glint.
      ball: ['#7a2a22', '#c4a040'],
      ballWhite: '#b8b0a0',
      wheel: '#2a201c',
      face: '#c8a890',
      eyeWhite: '#d8d0c8',
      eye: '#1a2a3a',
      eyeGlint: '#e8f0f8',
      // Batch 114 (owner: "redraw ... R11 ... mu is giant compared to them", 2026-12-14): the
      // toys as near giants, their tops off screen.
      near: {
        // One giant toy per this many px of room (ball, tyre, eye in turn); blur px.
        toyStep: 640,
        blurPx: 3,
        // Beach ball radius px (its centre far above).
        ballR: 900,
        // Toy tyre width and tread lug spacing px.
        tyreW: 260,
        lugPx: 70,
        // Doll's eye: centre y, radius px, lash width and length px.
        eyeY: 170,
        eyeR: 110,
        lashW: 10,
        lashLen: 110,
        // Veil over the toys 0-1 (keeps the lane behind the dustball dark enough).
        veil: 0.5,
        // The keyhole's radius px (wide as two dustballs).
        keyholeR: 60,
        // Paint drips on the floor, px.
        dripPx: 22,
        // The crayon wrapper's printed band px.
        bandPx: 12,
        // The wrapper's zigzag print, px per tooth.
        zigPx: 16,
      },
      // The keyhole's beam: room x, length px, colour, strength.
      keyholeX: 120,
      beamLenPx: 700,
      beamRgb: '255,214,150',
      beamAlpha: 0.32,
      // The box floor: plywood, grain, paint flecks, lit edge; the open pit.
      floor: '#3a2a1c',
      floorGrain: 'rgba(20,12,6,0.5)',
      flecks: ['#8a3a2c', '#2e4a7a', '#b08a2e', '#3a6a3e'],
      floorEdge: '#8a6a48',
      pit: '#050302',
      // Crayon wax, cycled: [shadow, body, lit]; the paper wrapper.
      blocks: [['#4a1c14', '#8a3a2c', '#c8705a'], ['#18283e', '#2e4a7a', '#6a8ac0'], ['#5a4414', '#b08a2e', '#e8c470'], ['#1c3a1e', '#3a6a3e', '#78a87a']],
      wrapper: '#d8ccb0',
      // The yo-yo string: [twist shadow, body, lit].
      string: ['#5a4a38', '#a8946e', '#e0cca2'],
      fg: '#040302',
    },
    // Batch 79: R12 Wastebasket, inside the bin. Off = the box prototype.
    // Batch 106 (owner 2026-12-14: "settle all box shape"): the hub in felt, baked per screen
    // under the loading card: warm wallpaper and skirting, the cast-iron radiator and its glow,
    // floorboards with lint, the tabletop and its leg, Mu's dock bay, the fixed cords. The plugs
    // and power cords that move when cut draw from the kit each frame. Off = the box backdrop.
    hub: {
      on: true,
      // Solids: f floor, r radiator (drawn by the art), t tabletop, P the plug (live), l table leg, w wall.
      kinds: 'frtPtlw',
      wallTop: '#231a15',
      wallBottom: '#3a2b21',
      // Wallpaper stripes: colour, spacing px.
      stripe: 'rgba(255,214,170,0.035)',
      stripePx: 46,
      // Skirting board: height px, wood (dark, mid, lit).
      skirtPx: 40,
      skirt: ['#1d140f', '#3b2a1f', '#6e5240'],
      // Shade over the wall's lowest 140 px (the dustball's backdrop), alpha.
      lowShade: 0.55,
      // The radiator's warm glow (r,g,b), alpha, radius px; cast iron paint (dark, mid, lit).
      glowRgb: '255,180,110',
      glowAlpha: 0.28,
      glowR: 330,
      iron: ['#4f4943', '#948b80', '#d8cfc2'],
      // Batch 113 (owner 2026-12-14: "scale is wrong", the dust read giant beside a whole
      // radiator): the radiator as the approved near giant (Macro Felt ROOM_NEAR): columns,
      // gap px, column tops (off screen), upper header pipe y, pipe height, paint drip size,
      // foot width, valve wheel radius.
      near: { count: 2, gap: 30, topY: -60, upperPipeY: 36, pipeH: 36, drip: 4.5, footW: 44, valveR: 46 },
      valve: '#8a3a2a',
      // Floorboards: plank width px, wood (dark, mid, lit), seam colour, lint tufts per screen.
      plankPx: 150,
      board: ['#3a2c22', '#5b4434', '#7d5f47'],
      seam: 'rgba(12,8,6,0.75)',
      lint: 34,
      // The tabletop and leg: varnished wood (dark, mid, lit).
      table: ['#3b2618', '#6e4a30', '#a77a52'],
      // Mu's dock bay: frame metal (dark, mid, lit), standby light (r,g,b).
      dock: ['#24272b', '#5a6068', '#a7aeb6'],
      dockLedRgb: '255,170,80',
      // The hub's plug heads (kit cell): plastic (dark, mid, lit).
      plugHead: ['#8d8579', '#cfc7ba', '#f3eee6'],
    },
    bin: {
      on: true,
      // Solids: f floor, p paper ball, c paper column, l cardboard ledge, h hanging letter.
      kinds: 'fppclh',
      wallTop: '#0e1014',
      wallBottom: '#16181c',
      // The rim's light from above: colour, strength, depth px.
      rimRgb: '220,226,236',
      rimAlpha: 0.3,
      rimPx: 220,
      // The wire mesh: colour, cell px.
      mesh: 'rgba(60,66,76,0.8)',
      meshPx: 64,
      // Thrown-away things: far paper, peel, pencil, apple core; blur px, veil 0-1.
      paperFar: '#6a6c70',
      peel: '#5e5226',
      peelStem: '#2a2210',
      pencil: '#8a6a2a',
      core: '#7a6a4a',
      farBlurPx: 8,
      dimFar: 0.45,
      // The paper bed: paper, creases, lit edge; the open pit.
      paper: '#b2ada0',
      crease: 'rgba(90,86,78,0.55)',
      paperEdge: '#e8e4da',
      pit: '#050507',
      // Crumpled balls and the column: [shade, mid, lit], the darkest facet, ruled line.
      ball: ['#8a867c', '#c4c0b4', '#e8e4d8'],
      ballShade: '#6a665e',
      rule: 'rgba(90,120,170,0.55)',
      // Cardboard ledge: [shadow, body, lit].
      card: ['#5a4028', '#8a6a44', '#c09a6a'],
      // The hanging letter: paper [edge, centre], margin, ink, ruled line spacing px.
      letter: ['#a8a498', '#d4d0c4'],
      margin: 'rgba(180,70,70,0.6)',
      ink: 'rgba(40,50,90,0.55)',
      rulePx: 22,
      fg: '#030304',
      // Batch 115 ("dust is macro", owner 2026-12-14): thrown-away things as near giants.
      near: {
        // One giant per this many px of room (peel, pencil, crumpled sheet in turn).
        step: 620,
        // Peel: freckle count, radius px; its fibre strings.
        freckles: 14,
        freckleR: 9,
        fibres: 7,
        // Pencil shaft: width px (its ends off screen), facet count, tilt radians.
        pencilW: 300,
        pencilTilt: -0.35,
        // Crumpled sheet: facet size px, ruled line spacing px at his scale.
        facetPx: 150,
        rulePx: 44,
        // Paper ridges underfoot (the low solids): crease spacing px.
        creasePx: 26,
      },
    },
    // Batch 73: R4 Under-Bed Abyss, darkness under the bed. Off = the box prototype.
    abyss: {
      on: true,
      wallTop: '#040306',
      wallBottom: '#0f0b0a',
      // The bed's underside far above: box-spring cloth (its sag line y), slats (height, width,
      // spacing), blur px.
      cloth: '#1a1414',
      clothY: 70,
      slatFar: '#241a14',
      slatY: 110,
      slatW: 90,
      slatGapPx: 420,
      farBlurPx: 5,
      // Lost things out of focus: a sock heap, a coin on edge.
      sock: '#22201f',
      coin: '#3a3022',
      // Veil over the far layer, 0-1.
      dimFar: 0.35,
      // Cracks of light: colour, strength, lean px, motes per crack, floor pool radius px.
      lightRgb: '255,214,160',
      lightAlpha: 0.32,
      leanPx: 90,
      motes: 26,
      poolPx: 130,
      // Floorboards: wood, seams, board width px, grain strokes per screen, lit front edge.
      board: '#2c2018',
      boardSeam: '#120c09',
      boardPx: 150,
      grain: 'rgba(90,66,48,0.35)',
      grainLines: 70,
      boardEdge: '#5a4636',
      // Grey dust on the boards: tone and count per screen.
      fuzz: 'rgba(110,112,112,0.35)',
      fuzzN: 40,
      // The open pit under the cobweb.
      pit: '#050404',
      // Bed-slat stubs (the room's platforms): fill and lit top.
      slat: '#3a2a1e',
      slatTop: '#8a6a4c',
      fg: '#060505',
    },
    desk: {
      // Wall behind the desk and the one warm window light (upper left).
      wallTop: '#1a1210',
      wallBottom: '#2e211c',
      windowRgb: '226,173,126',
      // Window glow strength at its centre, 0-1.
      windowAlpha: 0.35,
      // Far giants (book spines, a cup), out of focus: colours, blur px where the browser has it.
      giants: ['#3a2a22', '#40302a', '#2f2b28', '#4a3428', '#35302c'],
      giantBlurPx: 6,
      // The fallen pencil lying behind the canyons, dimmed.
      pencil: '#8a6a32',
      pencilDark: '#5a4422',
      // Darkening over the pencil toward the lane, 0-1, so it stays under 3:1 of his fluff.
      backDim: 0.65,
      // Shaft strength at the desk line, share of beamAlpha (the carpet uses 0.45).
      beamFloorK: 0.1,
      // The pool of light on the desk top under a heat patch.
      poolAlpha: 0.75,
      // Desk wood: the lit top edge, the face, the far side; grain strokes per screen.
      woodTop: '#a0744f',
      wood: '#7d583e',
      woodDark: '#4a3222',
      grain: 'rgba(40,24,14,0.45)',
      grainLines: 140,
      // The lit top band of the desk, px.
      edgePx: 6,
      // Canyon walls and floors (a miss only drops him, decision 142).
      gap: '#140d0a',
      // A raised plank (the ruler across the flat) and its tick marks.
      ruler: '#b8a27a',
      rulerTick: '#4a3a26',
      // Heat patches (sunbeams on the desk): the glare on the lacquer.
      glare: 'rgba(255,236,200,0.55)',
      // Motes floating in the light shafts, per screen.
      motes: 40,
      // Out-of-focus foreground at the bottom edge.
      fg: '#0e0907',
    },
    // Batch 102 (2026-12-14): the cold open's family (the ending's warm felt Ma, Kid, Pa) and
    // dustball (the hero sprite) in felt. Off = the circle prototype. Mu follows felt.mu.on.
    coldOpenOn: true,
    // Batches 97+: the last box shapes in felt, one atlas (felt.kit) under the loading card,
    // one switch per piece (off = the box prototype). Values are studio proposals.
    kit: {
      // Batch 97: the Safety Pin and the Copper Wire where they lie on the floor.
      pinOn: true,
      wireOn: true,
      // Steel (dark, mid, lit) and copper (dark, mid, lit).
      steel: ['#5d636b', '#b9bec6', '#f4f6f8'],
      copper: ['#6e3a1c', '#c8743a', '#f2b27a'],
      // Batch 98: the Robe's barrier as a halo of charged wool round his core.
      ringOn: true,
      // Wool (deep, mid, lit) in the barrier's blue; strokes baked; glow (r,g,b) and alpha.
      ringWool: ['#5d9ccc', '#9fd7ff', '#effaff'],
      ringStrokes: 90,
      ringGlowRgb: '159,215,255',
      ringGlowAlpha: 0.22,
      // Batch 99: cobwebs as silk sheets (stretched over each web's box, overhang px above and
      // below for the sag), silk colour (r,g,b), silk alpha, caught dust specks.
      webOn: true,
      webOverhangPx: 3,
      silkRgb: '232,230,220',
      silkAlpha: 0.7,
      webSpecks: 7,
      // Batch 100: the trap pieces at rest (spark wire ends, vent grilles, snap tape); tells
      // keep their offsets and the attacks keep their drawn arcs. Insulation (dark, lit),
      // vent metal (dark, mid, lit), tape (r,g,b) and alpha.
      trapOn: true,
      insulation: ['#26282c', '#575c63'],
      ventMetal: ['#33373c', '#6a7078', '#a9b0b8'],
      tapeRgb: '238,230,204',
      tapeAlpha: 0.88,
      // Batch 101: the hub's duct grille at the ceiling (warm air rises through it): a dark
      // throat with a faint warm glow, three bars lit from below.
      grilleOn: true,
      grilleGlowRgb: '255,170,110',
      grilleGlowAlpha: 0.28,
      // Batch 104: room features in felt, one switch each. Doorways: a burrow mouth inset by
      // doorInsetPx for its frayed rim (fibre count, felt dark/mid/lit), a warm floor light
      // (r,g,b) and alpha at its foot. The Up arrow over an open door is unchanged.
      doorOn: true,
      doorInsetPx: 4,
      doorFibres: 260,
      // Share of the upper-left fibres that catch the light.
      doorLitShare: 0.3,
      doorFelt: ['#2a1f19', '#5a4636', '#a08468'],
      doorGlowRgb: '255,190,130',
      doorGlowAlpha: 0.16,
      // Cable A and Mu's power cords: a felt-wrapped jacket (dark, mid, lit), a twist every
      // cableTwistPx; cut cables keep their lengths (CONFIG.features) with frayed copper ends.
      cableOn: true,
      cableJacket: ['#4a423a', '#8a7f72', '#c4b8a6'],
      cableTwistPx: 5,
      // The hub's shortcut plug: moulded plastic (dark, mid, lit) and brass prongs (dark, mid, lit).
      plugOn: true,
      plugBody: ['#7d7266', '#b8ac9c', '#ece4d6'],
      brass: ['#7a5a22', '#c9a24a', '#f3dc92'],
      // Batch 105: the HUD weapon icons in felt and metal (Needle, Lens, Thimble Shield, Safety
      // Pin, Copper Wire); the Lens pips are unchanged. A dark felt patch (r,g,b) and alpha
      // behind each, a dark edge colour, the lens glass (r,g,b).
      iconsOn: true,
      iconPatchRgb: '14,10,8',
      iconPatchAlpha: 0.55,
      iconEdge: 'rgba(0,0,0,0.85)',
      lensRgb: '190,225,250',
      // Lens glass alpha at the centre and the rim.
      lensAlpha: [0.85, 0.45],
      // Batch 107: platforms as felt slabs (World.drawRoom), one switch. Styles, each [shadow,
      // body, mid, lit lip]: carpet pile (R1, R3 and other carpet rooms), the under-bed slat
      // (R4), the desk's wood (R6). Tiles 256 x 128, edges shaded; Mu's top (collision only) is
      // no longer drawn over his sprite.
      slabOn: true,
      pile: ['#1c0f0c', '#2e1b18', '#5a3530', '#9a5d54'],
      slat: ['#22180f', '#3a2a1e', '#5e4632', '#8a6a4c'],
      wood: ['#24170e', '#4a321f', '#6e4a2f', '#a07650'],
      // Batch 107: the lint nest in felt (lit when he rests): fibres per bowl, lint (dark, mid,
      // light), the hollow, and the rest glow (r,g,b).
      nestOn: true,
      nestFibres: 340,
      nestLint: ['#6e6258', '#a99c8c', '#e2d6c4'],
      nestHollow: '#3a3028',
      nestGlowRgb: '255,210,150',
      // Batch 108: the HUD in felt (health tufts, Dust gauge, Static meter, Heat bar): same
      // places, sizes and readings. Felt of the bars, thread, the fill's shade, torn felt (the
      // Remnant's crack), the tuft's shade, the Heat bar's thread.
      hudOn: true,
      hudFelt: '#2a211c',
      hudThread: '#d9c7a6',
      hudFillShade: '#7a5a34',
      hudTorn: '#140d0a',
      hudTuftShade: '#a8987f',
      hudHeatThread: '#e7a07c',
      // Batch 109: fight gates (R1 arena, Den, Warden, Mu, Prism) as a curtain of matted lint
      // drawn wherever the room's gate solid is shut; the Lens and Thimble on the floor; cable B.
      // Lint (core, mid, lit), strands baked.
      gateOn: true,
      gateLint: ['#1e1714', '#4a3e36', '#8c7d6e'],
      gateStrands: 420,
      pickOn: true,
      // Batch 110: attack and effect shapes in felt and light, each in the old shape's rect
      // (tells, timings and hit boxes unchanged). The Prism's light (r,g,b).
      fxOn: true,
      fxLightRgb: '255,242,184',
      // The warm-air shimmer's wisps, alpha (the old bands were 0.10).
      shimmerAlpha: 0.22,
      // A soft glow under a thing lying on the floor (r,g,b), alpha.
      glowRgb: '255,226,170',
      glowAlpha: 0.35,
    },
    // Batch 93: the ending in felt (sunbeam shaft, motes, floor pool, the family, the broom).
    // One atlas under the loading card. Off = the box prototype. Values are studio proposals.
    ending: {
      on: true,
      // The family's warm felt (the hero's strokes and light, a warmer palette).
      kin: { core: '#4b3a2c', deep: '#6d5440', mid: '#8e7156', light: '#d6b88f', rim: '#ffe2b4', felt: '#7c6350' },
      // Each member: draw scale x, y of the hero's sprite units; eye gap, eye rx, ry (sprite
      // units); stroke seed offset. Ma: tall with a top curl. Pa: wide, heavy brow. Kid: small, big eyes.
      ma: { sx: 0.56, sy: 0.62, eyeGap: 5.5, eyeRx: 2.8, eyeRy: 2.2, seed: 101 },
      pa: { sx: 0.68, sy: 0.52, eyeGap: 7.5, eyeRx: 2.6, eyeRy: 3.0, seed: 202 },
      kid: { sx: 0.4, sy: 0.4, eyeGap: 6, eyeRx: 4.2, eyeRy: 5.0, seed: 303 },
      // Eye and lid colours.
      eye: '#0a0706',
      lid: '#5a4434',
      // The sunbeam shaft: core colour (r,g,b), core alpha, edge softness (share of half-width),
      // ray streaks across it, and the baked tile height (stretched to the floor), px.
      sunRgb: '255,218,160',
      sunAlpha: 0.3,
      sunSoft: 0.45,
      rays: 9,
      shaftTileH: 128,
      // The floor pool: half-width share of the beam, height px, alpha.
      poolK: 1.5,
      poolH: 22,
      poolAlpha: 0.6,
      // Motes drifting in the beam: count, radius px, rise speed px/s, sway px.
      motes: 14,
      moteR: 1.6,
      moteRise: 9,
      moteSway: 6,
      // The broom: straw colours (dark, mid, light), straws baked, binding band colour, handle
      // wood (dark, lit), drawn over the old box sizes (CONFIG.ending.broomW, broomH, handleW).
      straw: ['#7a5a2e', '#a8823f', '#d9b56a'],
      straws: 260,
      band: '#7d2a1e',
      wood: ['#4a3322', '#8a6440'],
    },
    // Batch 72: Mu as approved 2026-12-05 (option A: sterile white, red scan on the turret
    // only), baked into the game's body box. Off = the box prototype.
    mu: {
      on: true,
      // Sprite padding around the body box, px (batch 115: room for the bumper lips).
      padPx: 40,
      body: '#e9ecef',
      shade: '#aeb5bc',
      top: '#f6f7f8',
      seam: '#737b84',
      bumper: '#2b2f34',
      glass: 'rgba(30,36,44,0.82)',
      glassGlint: 'rgba(255,255,255,0.45)',
      lensDark: '#05070a',
      spec: '#ffffff',
      // The band round the turret where the scan slit runs.
      turretBand: '#2b2f34',
      cornerPx: 14,
      // The dust-bin window's glow (measured mean #bc6f3e, core brighter) and its strength.
      inner: '#ff8a3a',
      innerAlpha: 0.75,
      // The family inside the window: dustball scale.
      familyK: 0.2,
      // Batch 103 (2026-12-14): the window shows the warm family (Ma, Kid, Pa, the ending's
      // felt) instead of three grey hero dustballs. Off = the approved 2026-12-05 look.
      binKinOn: true,
      // Their feet line in the window, share of its height from the top.
      kinFloorK: 0.8,
      // Batch 115: their size in the bin window against the hero's (Mu at size).
      binKinK: 1.9,
      // Playtest fix (window): the part of the body baked again with the bin window empty, for
      // when the family is out: x, y, w, h in bakeMuBody's units (round the window and its rim).
      binU: [136, 130, 148, 86],
      // Gap between the two empty windows (at rest, overheated) in the sprite, sprite px.
      binGapPx: 4,
      // Overheated: tint strength of colMuHot over the body.
      hotAlpha: 0.55,
    },
    // Felt hairballs (batch 22 sample; batch 70 puts them in the game, owner 2026-12-14: "do up
    // all graphics and audio"). Off = the old flat ellipses.
    hairArtOn: true,
    hair: {
      // Atlas cell size per kind, as a multiple of the body diameter (room for crown, thimble).
      cellK: 1.6,
      // Tint strength baked into each look: rest, tell flash, hurt flash, dizzy.
      tintK: [0, 0.55, 0.6, 0.35],
      ball: { core: '#3a2a22', deep: '#5b4334', mid: '#8a6a52', light: '#c4a586', rim: '#f0dcbf' },
      elite: { core: '#2a1710', deep: '#4f2a1c', mid: '#7c4430', light: '#b77a5a', rim: '#f0c9a8' },
      matriarch: { core: '#4a4644', deep: '#76716c', mid: '#a39d96', light: '#d9d3cb', rim: '#fff2df' },
      thimble: '#c9ced3',
      thimbleDark: '#6f777e',
      strands: 150,
      loose: 12,
      // Batch 115: drawn size per kind (hairball, Elite, Matriarch) so the felt body matches the
      // hit circle (measured by tests/unit/bossArt.test.ts: the bosses' felt body was about
      // 1.3x r). The plain hairball is left as it was (not in the boss rescale).
      bodyK: [1, 0.77, 0.76],
    },
    // The documentary finish (screen space).
    vignette: 0.55,
    grain: 0.05,
  },

  // The documentary layer (decision 140, sample approved 2026-12-12). Fonts fall back to the
  // phone's serif and sans.
  doc: {
    // Letterbox bars, px; they ease in while the narrator speaks and hold through short
    // pauses, so near-continuous narration (decision 144) does not make them flicker.
    bar: 40,
    barEaseS: 0.6,
    barHoldS: 2.5,
    barCol: '#000000',
    // Location stamp on every room entry, top centre (clear of the health tufts at top
    // left): seconds shown, fade, y, font, colour.
    stampS: 4,
    stampFadeS: 0.8,
    stampY: 26,
    stampFont: '600 12px "Liberation Sans", Arial, sans-serif',
    stampCol: 'rgba(244,236,223,0.85)',
    // Playtest 2026-12-26: on a phone's small picture the stamp came out 7.7 px. There: baseline
    // y, font, and the goal line's plate behind it (CONFIG.world.colHudPlate): top, height, side
    // padding, width per letter (no measureText per frame), and its least left edge, px (right
    // of the weapon icon, for narrow touch screens).
    stampYTouch: 26,
    stampFontTouch: '600 19px "Liberation Sans", Arial, sans-serif',
    stampPlateY: 8,
    stampPlateH: 24,
    stampPlatePadPx: 8,
    stampPlateCharPx: 11.6,
    hudLeftPx: 210,
    // Chapter card on a room's first visit (play waits under it), s.
    chapterS: 2.6,
    chapterFadeS: 0.5,
    chapBack: '#0b0908',
    chapGlow: 'rgba(226,173,126,0.14)',
    chapNum: '600 13px "Liberation Sans", Arial, sans-serif',
    chapTitle: 'italic 40px "Liberation Serif", Georgia, serif',
    chapSub: '15px "Liberation Serif", Georgia, serif',
    chapDim: 'rgba(244,236,223,0.7)',
    chapRule: 'rgba(240,220,191,0.75)',
    chapText: '#f4ecdf',
    // Field-guide species card on a creature's first sighting: s, box, fonts, colours, and
    // the 1 mm scale bar under the creature (px long).
    cardS: 5,
    cardSeePx: 380,
    // Playtest 2026-12-26: y was 56; the goal line's plate on phones reaches down to 66.
    // Owner approved the new place 2026-12-26.
    card: { x: 660, y: 70, w: 268, h: 112 },
    // Batch 146 (owner 2026-12-18, phone shots: the card covered Mu): the card's other side,
    // x px (right of the health tufts and Dust bar), used when the creature's keep-out span
    // (Mu's turret) is under the right side; the gap kept around that span, px.
    cardLeftX: 200,
    cardKeepGapPx: 16,
    // Batch 142: 0.62 let Mu's dock show through the card's text in the Mu fight; 0.86 reads.
    cardBack: 'rgba(14,10,8,0.86)',
    cardFrame: 'rgba(240,220,191,0.55)',
    cardTitle: '600 15px "Liberation Sans", Arial, sans-serif',
    cardLatin: 'italic 14px "Liberation Serif", Georgia, serif',
    cardNote: '13px "Liberation Serif", Georgia, serif',
    cardText: '#f4ecdf',
    cardDim: 'rgba(244,236,223,0.85)',
    scalePx: 80,
    // Batch 138: the scale bar and label need this much under the creature's feet, px; with
    // less above the bottom letterbox bar they hang under the card, this far below it.
    scaleUnderPx: 46,
    scaleCardGapPx: 14,
    // Batch 146: the "1 mm" label's depth under a hung scale bar, px (part of the card's footprint).
    scaleLabelPx: 22,
  },

  // Batch 21: the narrator through play (decisions 116-122, 140, 141; script locked by the owner
  // 2026-12-12). Triggers live in src/game/narration.ts. Values are proposals.
  narration: {
    // An event's line waits this long for a free moment (the 15 s gap, a tell, Mu), s.
    pendingS: 8,
    // Tutorial lines (decision 150) repeat at most this often until the move is done, s.
    tutRepeatS: 25,
    // Batch 115: in the Mu fight, a blind-spot hint (see, fall, dock in turn) every this many
    // s while the turret has not been hit; the ride hint after the first dash hit (proposals).
    muHintS: 40,
    // Batch 145 (owner 2026-12-18 "move 'above its crown' earlier, to the first time Mu gets
    // close"): the crown hint (n.mu.hint.see) plays the first time the gap between him and
    // Mu's body is under this many game px, instead of at muHintS. The fall hint keeps 2 x muHintS.
    muCloseHintPx: 160,
    // Documentary sequences (decision 146): a mite or hairball within its see distance starts
    // one (setup), within its close distance raises it (tension), its kill pays it off;
    // sunbeams: in the light, seqSunTenseS inside, leaving. Close sits just outside where the
    // enemy notices him and starts its tell (mite 300, hairball 380), so tension comes before
    // the peak. A sequence with nothing in sight for seqLoseS ends; after a payoff that
    // sequence rests seqCoolS. Proposals.
    seqMiteSeePx: 560,
    seqMiteClosePx: 360,
    seqHairSeePx: 640,
    seqHairClosePx: 440,
    // Batch 95: the silverfish, flea and roach sequences, see and close px (close just outside
    // where each notices him: noticeX 320, 360, 300). Proposals.
    seqFishSeePx: 560,
    seqFishClosePx: 380,
    seqFleaSeePx: 600,
    seqFleaClosePx: 420,
    seqRoachSeePx: 560,
    seqRoachClosePx: 360,
    seqSunTenseS: 2.5,
    // A setup or tension line waits while its condition holds; a payoff waits this long, s:
    // two line slots (lines start at most every 6 s), so one tutorial line can go first.
    seqPayStaleS: 13,
    seqLoseS: 8,
    seqCoolS: 45,
    // Batch 37 (proposals): a boss-fight sequence sets up after this long in the fight, s;
    // its tension (and the heal sequence's setup) when he is down to this many wisps.
    seqBossSetupS: 10,
    seqLowWisps: 8,
    // The heal sequence's tension: still low, not healing, this long after its setup, s.
    seqHealTenseS: 3,
    // The Remnant sequence: sets up when his Remnant is within this many px in his room,
    // tension within this many px.
    seqRemnantSeePx: 520,
    seqRemnantClosePx: 220,
    // Steps between proximity scans (0.1 s at 60 Hz).
    seqScanSteps: 6,
    // The drift tutorial line once he has been falling this long without drifting, s. A
    // tapped jump falls for about 0.12 s (7 steps at 60 Hz), so 0.1 catches it.
    tutFallS: 0.1,
    // At most one astonished line in this many (tone brief; never two in a row).
    astEvery: 4,
    // Deadpan death lines repeat at most this often, s.
    deathRepeatS: 120,
    // Batch 131 (owner 2026-12-14 16:18): the fourth-wall lines n.death.wall.1-4 on (false:
    // the repeat death line as before).
    fourthWall: true,
    // Deaths without a new gain at which the next fourth-wall line takes the repeat death
    // line's place, one per entry, each once per save (owner 16:18: 3, 5, 7, 9).
    fourthWallAt: [3, 5, 7, 9],
    // Mu's door counts as seen this close to the hub's right end, px.
    hubDoorPx: 600,
    // Batch 149: the plain six-lines line plays at Mu's door on the hub's upper floor (his
    // feet within this of that floor), px.
    muLinesFloorPx: 10,
    // Batch 151: a trap's first-sight line plays when he is within this of the trap, px.
    trapSeePx: 520,
    // The first mites count as met this close, px.
    mitesNearPx: 260,
    // The Remnant counts as found this close, px.
    remnantNearPx: 160,
    // A cut cable counts as seen again (a later visit) this close, px.
    cableSeenPx: 400,
    // A landing counts for the astonished landing after a fall this tall, px.
    landFallPx: 150,
    // Batch 29 (proposals): a jump from the ground that lands this far below where it left,
    // after this much sideways travel, is the missed jump (aside.missjump); a crack counts as
    // seen this close with Compress owned and no crack used yet, px.
    missJumpDropPx: 120,
    missJumpRunPx: 60,
    crackSeenPx: 220,
    // Wall-jumps in a row for the astonished climb, each within this many s of the last.
    climbJumps: 3,
    climbChainS: 1.2,
    // Asides: a drift this long, a stay in a sunbeam this long, no input this long, s.
    driftS: 2.5,
    sunS: 4,
    idleS: 20,
    // A heal whose channel is longer than this counts as slow (armor), s.
    slowHealS: 1.05,
    // Fill lines (decision 144): after this much quiet with nothing waiting, a line from the
    // pool that fits the moment, s.
    fillQuietS: 1.5,
    // Every this many fills, try the weapon or wall pool (when it applies), then the
    // astonished pool (budget permitting).
    gearEvery: 4,
    astFillEvery: 6,
    // Context thresholds: a hit within this many s; low health at or under these wisps;
    // a hairball or mites this close, px; still for this many s; running for this many s.
    hitS: 3,
    lowWisps: 8,
    hairballNearPx: 320,
    mitesFightPx: 200,
    stillS: 4,
    runS: 2,
  },

  // Batch 20: R4's boss set (decision 143), box prototype. The Mothball Warden and three moth
  // larvae, each with one targeting rule after Pac-Man's ghosts, no map and no memory; together
  // they act as a team. One tile = the dustball's width. Every value is a studio proposal.
  warden: {
    // One tile, px (the dustball's width): the rules below count in tiles.
    tilePx: 24,
    // The fight starts this far past the gate, px.
    startInPx: 60,
    // Where the Remnant waits outside the gate, px before it.
    remnantOutPx: 90,
    // Targets stay this far inside the arena's ends, px (also the corners).
    // Batch 115: wider than the Warden's half width, so he never stands in a wall.
    marginPx: 100,
    // Mode clock, s: a short scatter as the fight opens, then chase and scatter in turn.
    // Scatter is the team's rest window (heal or punish); no new strike starts in it.
    openScatterS: 2.0,
    chaseS: 7.0,
    scatterS: 3.0,
    // A member reverses at most this often while moving, s (mode switches reverse at once,
    // as the ghosts do: the whole team turning round is the scatter's tell).
    turnMinS: 0.35,
    // Closer than this to its target a member stops, px.
    deadPx: 6,
    // Only one strike is ever live, with at least this gap before and after it, s. A member
    // starts its wind-up only when its strike will fit; wind-ups never pause (fixed tells).
    gapS: 0.6,
    // Warden (the boss, rule: targets his x directly, the only true chaser).
    // Needle hits to crumble it (bots: about 2 min, batch 20).
    wardenHp: 220,
    wardenSpeed: 1.5,
    // At or under this share of its health the Warden speeds up and never scatters (the
    // video's few-dots-left rule); speed factor capped at 1.4x (GDD 6).
    elroyAtK: 0.35,
    elroyK: 1.4,
    // Drawn body at full health, px; it shrinks to minScaleK as it crumbles (no health bar).
    // Batch 115 (owner 2026-12-14, boss scale by real size against the dust): about 230 tall (was 56 x 74).
    wardenW: 174,
    wardenH: 230,
    minScaleK: 0.6,
    // Slat Slam: starts when he is within reachPx of the dustball and faces him.
    slamReachPx: 200,
    // Wind-up, s (pose: rears up tall and back; at least 0.4 s).
    slamWindupS: 0.6,
    // The bed slat crashes down in front of him: a column from the ceiling to the floor,
    // from nearPx to farPx in front, live for liveS. Dodge sideways or walk through him.
    // Batch 115: the slat is a real slat's width (about 2.4 dustballs), so a dustball in the
    // middle of it walks out in 21 steps of the 36-step wind-up.
    slamNearPx: 40,
    slamFarPx: 190,
    slamLiveS: 0.2,
    // Stands still after a slam, s (a window to punish); then cooldown before the next, s.
    slamRecoverS: 0.7,
    slamCooldownS: 1.6,
    // Heavy hit, wisps (GDD 4).
    slamWisps: 8,
    // Batch 132 air rule (owner 2026-12-14 11:25, proposal values): the slat's crash blows air
    // out from where it lands, lifting a drifting dustball (off: no lift).
    airOn: true,
    // The air reaches this far from the slat's middle either side, px.
    airPx: 240,
    // It blows this long from the crash, s (the live strike and most of the recovery).
    airS: 0.8,
    // He rises until his core is this far above the floor, px.
    airTopPx: 210,
    // Larvae (minions): hits to curl up, time curled before crawling back from its corner, s.
    larvaHp: 3,
    larvaDownS: 6.0,
    larvaMotes: 2,
    // Larva speeds, px per step: ambusher, flanker, shy one.
    ambushSpeed: 2.0,
    flankSpeed: 2.0,
    shySpeed: 1.8,
    // Ambusher (rule: targets 4 tiles ahead of where he faces).
    ambushTiles: 4,
    // Flanker (rule: the point 2 tiles ahead of him, then the Warden-to-that-point vector
    // doubled; so it lands on the far side of him from the Warden).
    flankTiles: 2,
    // Shy one (rule: chases only while 8 or more tiles away, otherwise heads to its corner).
    shyTiles: 8,
    // Drawn body and hit box, px.
    larvaW: 30,
    larvaH: 14,
    // Lunge: starts when he is on the floor within reachPx in front of it.
    lungeReachPx: 120,
    // ...and only when nothing overhangs him lower than this, px: under a bed-slat stub a
    // jump bumps its head and drops back into the lunge (found by the expert bot, batch 20).
    lungeHeadroomPx: 125,
    // Wind-up, s (pose: crouches low and wide, backs off; at least 0.4 s).
    lungeWindupS: 0.45,
    // Lunge along the floor: distance px over liveS. Jump it.
    lungePx: 130,
    lungeLiveS: 0.3,
    lungeRecoverS: 0.5,
    lungeCooldownS: 1.4,
    // Standard hit, wisps.
    lungeWisps: 4,
    // Box prototype colours: Warden camphor, larvae pale (each its own tint so the four read
    // as distinct members), curled larva, the closing flash, the gate.
    colWarden: '#d9dcd2',
    colWardenEdge: '#8d9186',
    colAmbush: '#e8d6d0',
    colFlank: '#d3e2e4',
    colShy: '#eadcc2',
    colLarvaEdge: '#8a8174',
    colCurled: '#9b9183',
    colFlash: '#ffffff',
    colGate: '#2a1f19',
  },

  // Batch 13: the T0 loop's room features (GDD 7). Values are proposals.
  // Batch 55 (owner, 2026-12-13: "not to let them reach mu in 4 room easily"): Mu's dock door
  // needs the full game; one hard skip stays for runners (decision 151). Proposals.
  skip: {
    // Mu's door and the crack into R7 also need all four power cords cut.
    cordDoor: true,
    // The radiator's warm air breaks into a chain of thin columns (replaces decision 95's one
    // tall column): drift up one, let go of left or right inside the next. Columns, width,
    // height, how far each one's bottom overlaps the one below's top, px; centres alternate
    // between x0 and x0 + dx.
    cols: 7,
    colW: 12,
    colH: 75,
    overlap: 12,
    x0: 380,
    dx: 70,
    // The duct grille in the ceiling over the last column: touching it in the air goes to
    // R7, beside its main door. Half width and height, px.
    ventHalfW: 20,
    ventH: 40,
  },

  features: {
    // Cable A: drawn width and hit half-width, px.
    cableHalfW: 6,
    // Cut cable A: share of its length left hanging from the ceiling, and the stub on the
    // floor, px.
    cutTopK: 0.55,
    cutStubPx: 18,
    // Warm air shimmer: bands per column and how fast they rise, px per step.
    airBands: 6,
    airRisePx: 1.2,
    // The Up arrow over a door the dustball stands in: size and gap above the door, px.
    arrowPx: 8,
    arrowGapPx: 10,
    colCable: '#8a7f72',
    colWarmAir: 'rgba(255,200,140,0.10)',
    // Batch 55: the duct grille over the warm-air chain.
    colVent: '#2a2420',
    colDoorway: '#120d0a',
    colArrow: 'rgba(255,248,236,0.85)',
    colPlug: '#a99c8c',
  },

  // Batch 9: the arena, cable B and the Lens at R1's deep end. Values are proposals.
  eliteArena: {
    // Gate thickness, px; it spans floor to ceiling while the fight is on.
    gateW: 24,
    // The fight starts once the dustball is this far past the gate, px.
    startInPx: 60,
    // A Remnant from a death in the arena waits this far outside the gate, px (GDD 4).
    remnantOutPx: 90,
    // Cable B plug: half-size and height of its centre above the floor, px.
    plugHalf: 9,
    plugY: 70,
    // The Lens lying where the Elite unravelled: pick-up radius and drawn radius, px.
    lensPickPx: 26,
    lensR: 9,
    // Height of the Lens's centre above the floor, px, and its glint bob, px and cycles per s.
    lensY: 14,
    lensBobPx: 3,
    lensBobHz: 0.7,
    // Lens rim line width, px; cable cord width, px.
    lensRimW: 2,
    cordW: 3,
    // Gear card: time on screen after a pick-up and its fade-out, s; font; baseline y, px.
    cardS: 3,
    cardFadeS: 0.5,
    cardFont: '600 22px system-ui, sans-serif',
    // Batch 147: the weapon card's second line (where to change weapon), smaller, under it.
    cardSubFont: '15px system-ui, sans-serif',
    cardSubGapPx: 26,
    // Playtest 2026-12-26: 15 px came out 9.6 px on a phone's small picture. There: font, and
    // the plate's width per letter for it, px.
    cardSubFontTouch: '19px system-ui, sans-serif',
    cardPlateSubCharPxTouch: 10.2,
    cardY: 110,
    // Playtest 2026-12-26: the text was lost over bright rooms: the goal line's plate behind it
    // (CONFIG.world.colHudPlate): top, height, more height with a second line, side padding,
    // width per letter of the first and second lines (no measureText per frame), px.
    cardPlateY: 88,
    cardPlateH: 30,
    cardPlateSubH: 26,
    cardPlatePadPx: 12,
    cardPlateCharPx: 12,
    cardPlateSubCharPx: 8,
    // Colours (box prototype, not final art).
    colGate: '#2a2220',
    colCord: '#8a7f72',
    colPlug: '#d8d2c8',
    colLens: 'rgba(200,235,255,0.95)',
    colLensRim: '#7fb6d8',
    colCard: '#f4ecdf',
  },

  // Batch 10: the attack button (owner, 2026-12-12: "hold to have a heavy attack, tap in a
  // row to have combo"). Numbers are proposals.
  combo: {
    // A tap within this long after a swing's cooldown ends chains the next swing, s.
    windowS: 0.45,
    // A tap this close to the end of the cooldown is kept and fires when it ends, s
    // (mashed taps are not lost).
    bufferS: 0.15,
    // Swings in a combo; the last is the finisher.
    steps: 3,
    // Finisher: needle-hits it deals, extra reach and thickness, px, and its cooldown, s.
    finisherHits: 2,
    finisherReachPx: 16,
    finisherThickPx: 10,
    finisherCoolS: 0.5,
    // Heavy attack: hold this long after the press to charge it, s; release to swing.
    chargeS: 0.5,
    // Heavy: needle-hits it deals, extra reach and thickness, px, and its cooldown, s.
    heavyHits: 3,
    heavyReachPx: 30,
    heavyThickPx: 16,
    heavyCoolS: 0.6,
    // Heavy swing hit window, s (a normal swing's is CONFIG.player.slashActiveS).
    heavyActiveS: 0.14,
    // Run speed factor while charging.
    chargeSlow: 0.5,
    // Slash arc line width per needle-hit of the swing, px.
    arcWPerHit: 2,
    // A hold longer than this, s, counts as charging: it slows him and shows the ring (a tap
    // does neither).
    chargeShowS: 0.15,
    // Charge ring: gap outside the fluff, px; line width charging and charged, px.
    ringGapPx: 10,
    ringW: 1.5,
    ringWReady: 3,
    colCharge: 'rgba(255,248,236,0.45)',
    colChargeReady: 'rgba(255,236,170,0.95)',
  },

  // Batch 11: attack feel, from the owner's reference videos (2026-12-12: Sakurai's attack
  // breakdown, lukasirzl's attack animation tips, mardt's impact frames, the recoil fix,
  // InboundShovel's combo timer). Each part has an on/off switch. Numbers are proposals.
  juice: {
    // Hit stop: the world freezes this many steps when a hit lands, by needle-hits dealt
    // (index 1 normal, 2 finisher, 3 heavy); a bolt hit and the dustball getting hurt.
    hitStopOn: true,
    hitStopSteps: [0, 3, 5, 8] as readonly number[],
    hitStopBolt: 2,
    hitStopHurt: 4,
    // Screen shake: start size, px, by needle-hits dealt (normal swings do not shake), and
    // when the dustball is hurt; it fades over shakeS, s. Off with the reduce-flash setting.
    shakeOn: true,
    shakePx: [0, 0, 3, 6] as readonly number[],
    shakeHurtPx: 2,
    shakeS: 0.2,
    // Shake wobble speed, radians per step, and the up-down speed as a share of it.
    shakeFreq: 1.9,
    shakeFreqYK: 1.3,
    // Smear: a filled crescent over the swing, held after the hit window (follow-through), s.
    smearOn: true,
    smearHoldS: 0.08,
    // Inner edge of the crescent as a share of the reach; alpha at its strongest.
    smearInnerK: 0.55,
    smearAlpha: 0.85,
    // Second layer (finisher, heavy): its size over the first and its alpha share.
    smearLayerGrow: 0.18,
    smearLayerAlpha: 0.45,
    // How far the crescent's outer and inner curves bend toward the swing's start, as a
    // share of its half-width.
    smearBend: 0.3,
    smearBendIn: 0.15,
    // Dustball poses: stretch toward the swing while it is active (along x, across), and
    // squash while charging the heavy (along x, along y), as factors on the fluff radius.
    poseOn: true,
    swingStretch: 1.25,
    swingThin: 0.85,
    chargeWide: 1.15,
    chargeLow: 0.85,
    // Impact burst: a star of lines where a hit lands: lines, length, px; life, s.
    burstOn: true,
    burstLines: 6,
    burstLenPx: 14,
    burstS: 0.12,
    burstPool: 8,
    burstW: 2,
    // Gap at the burst's centre as a share of the line length.
    burstGapK: 0.5,
    // Target recoil (drawn only): strike, snap back, overshoot, settle. Steps since the hit
    // where each phase ends, and the width and height factors in each phase.
    recoilOn: true,
    recoilEnds: [2, 4, 7] as readonly number[],
    recoilSx: [1.25, 0.88, 1.06] as readonly number[],
    recoilSy: [0.8, 1.12, 0.95] as readonly number[],
    colBurst: 'rgba(255,250,235,0.95)',
    colSmear: 'rgba(255,248,236,1)',
  },

  // Playtest 2026-12-26: what "Less flashing and shaking" tones down (world.reduceMotion).
  // Screen shake, the ending's thuds, the 30 Hz spark frames and the hurt tint are switched
  // off; the values here replace the bright or blinking parts. Tells keep their pose and light.
  calm: {
    // The swing's pale crescent and the hit burst: share of their normal strength.
    smearK: 0.45,
    burstK: 0.45,
    // The Prism's light (75% normally): still plain to see where it burns.
    prismLightAlpha: 0.45,
    // The Lens's focus beam strip (solid normally).
    beamAlpha: 0.45,
    // The dustball while it cannot be hurt: steady see-through, not blinking.
    iframeAlpha: 0.55,
    // The vent's red grille in its tell: steady, then full once it pulls.
    ventTellAlpha: 0.75,
  },

  // Batch 9b: the Lens, the Lens Archer's weapon (GDD 6, decisions 8, 11, 20). The attack
  // and the shot numbers are proposals; pips and sunbeams follow GDD 6 and 8.
  lens: {
    // Slash with the Lens fires a light bolt: speed, px per step; life, s (range about 240 px).
    boltSpeed: 9,
    boltLifeS: 0.45,
    // Bolt hit radius and the backflip shot's big bolt radius, px.
    boltR: 5,
    bigR: 9,
    // Needle-hit equivalents per bolt: the big bolt counts as two.
    bigHits: 2,
    // Dust per bolt hit (GDD 4: projectile hits 4).
    dustPerHit: 4,
    // Time between shots, s.
    coolS: 0.4,
    // Light pips: most held, and how many the Lens holds when picked up.
    pipsMax: 3,
    startPips: 3,
    // Standing in a sunbeam: one pip per this many s, and Dust drained per s (GDD 8 proposal).
    pipChargeS: 1.0,
    sunDrainPerS: 1,
    // Backflip shot (Ability, spends a pip): hop back speed, launch speed, px per step;
    // dodge window, s.
    flipVx: 5,
    flipVy: -8,
    flipIframesS: 0.3,
    // Bolt pool size.
    boltPool: 8,
    // HUD gear icon: centre x, y and radius, px; pip dot radius and spacing, px.
    iconX: 196,
    iconY: 40,
    iconR: 12,
    pipR: 3.5,
    pipGap: 10,
    // Icon line width, px.
    iconLineW: 2,
    // Colours (box prototype, not final art).
    colBolt: 'rgba(225,245,255,0.95)',
    colSun: 'rgba(255,222,150,0.16)',
    colIcon: '#cfe6f5',
    colNeedle: '#e8dcc6',
    colPip: '#ffe9a8',
    colPipEmpty: 'rgba(255,233,168,0.25)',
  },

  // Batch 8: the Remnant (GDD 4, decisions 27, 75, 111). Values are proposals.
  remnant: {
    // Gauge cap while a Remnant is unbroken (GDD 4: cracked to 64).
    crackCap: 64,
    // Break radius around the Remnant's centre for a needle hit, px.
    hitR: 18,
    // Drawn radius, px.
    drawR: 15,
    // Bob height, px, and bob speed, cycles per second.
    bobPx: 4,
    bobHz: 0.5,
    // Height of the Remnant's centre above the ground where it waits, px.
    floatPx: 26,
    // Bright core size as a share of the drawn radius.
    coreK: 0.35,
    // Gauge crack mark: line width, px, and its points as x, y offsets from the crack's top, px.
    crackLineW: 1.5,
    crackPath: [-2, -3, 3, 4, -1, 8, 2, 13] as readonly number[],
    // Colours (box prototype, not final art).
    colRemnant: 'rgba(150,160,190,0.55)',
    colRemnantCore: 'rgba(205,212,235,0.9)',
    // Gauge part locked by the crack.
    colCrack: 'rgba(25,18,14,0.85)',
    colCrackLine: '#c9b79c',
  },

  // Arrival grace (playtest 2026-12-26: a player still reading the screen was hit 0.9 s after
  // a door and 1.9 s after a respawn). After any room entry, respawn, Continue or rest at
  // a nest the room's creatures do not notice or hurt him until he acts. Bosses, traps and
  // tape are unchanged. Owner approved 2026-12-26.
  arrive: {
    // The whole rule on or off.
    on: true,
    // It holds at least this long even when he moves at once, s; his own attack ends it
    // sooner. The shortest creature tell (0.45 s) then follows, so no hit before 0.95 s.
    minS: 0.5,
    // An idle player is left alone this long, s. In reach of a lint nest there is no limit.
    idleS: 8,
    // Meanwhile a wandering creature turns back this far from him, edge to centre, px, so
    // none stands on him when it ends.
    keepPx: 60,
  },

  world: {
    // Mote pool size.
    motePool: 48,
    // Mote pick-up radius around the core, px.
    motePickupPx: 26,
    // Motes fade out after, s.
    moteLifeS: 14,
    // Hit fleck pool size.
    fleckPool: 64,
    // Flecks per needle hit.
    flecksPerHit: 5,
    // Room change fade, each way, s.
    roomFadeS: 0.25,
    // Rest reach from the lint nest's centre, px (decision 133: the rest, save and respawn
    // spot is a lint nest, not a bench).
    nestReachPx: 40,
    // Batch 141 (owner 2026-12-15, "I see neither save point nor continue button"): within
    // this far of a lint nest its name plate shows ("Lint nest"; in reach, "Rest and save").
    nestSeePx: 320,
    // Batch 141: the name plate's height above the floor, px.
    nestPlateY: 70,
    // Batch 144 (owner 2026-12-18, laptop check): plates that follow the dust start above the
    // nest's name plate when the two would overlap: horizontal distance under which they are
    // treated as touching: the widest nest plate half (76) plus the widest follow plate half (179), game px.
    nestPlateClearPx: 260,
    // Batch 141: how long the "Saved" notice stays after a rest, s.
    savedNoticeS: 2.5,
    // Lint nest size: half-width and half-height of its bowl, px.
    nestRx: 40,
    nestRy: 10,
    // Height of the bowl's centre above the floor, px.
    nestBowlY: 7,
    // Rim tufts: radius, inset from the bowl's ends, height above the floor, px.
    nestTuftR: 7,
    nestTuftIn: 8,
    nestTuftY: 12,
    // The hollow he curls up in: height above the floor, px, and its size as a share of the bowl.
    nestHollowY: 11,
    nestHollowKx: 0.62,
    nestHollowKy: 0.4,
    // A button glyph shows when the dustball is within this distance of its spot, px.
    glyphRangePx: 260,
    // Box prototype colours (not final art).
    colBack: '#2b211b',
    colCarpetBack: '#231c24',
    colSolid: '#4a3a2e',
    colSolidTop: '#6a5646',
    colSpikeLight: 'rgba(255,236,200,0.55)',
    colSpike: '#141010',
    // Lint nest fluff, its hollow, and the warm fluff while resting in it.
    colNest: '#a99c8c',
    colNestHollow: '#4e4238',
    colNestLit: '#e8c99a',
    colDust: '#d9cbb6',
    colDustCore: '#f4ecdf',
    colSlash: 'rgba(255,248,236,0.9)',
    // Slash arc line width, px.
    slashArcW: 3,
    colMite: '#6d4d44',
    // Batch 39: the Silverfish (box prototype) and its armoured head.
    colFish: '#a9b2bd',
    colFishHead: '#5c6673',
    // Mite body flash at the end of its crouch only (decision 137).
    colMiteFlash: '#ff9a5a',
    colMote: '#f2dfb8',
    colFleck: '#fff2d8',
    colHeal: 'rgba(255,214,150,0.8)',
    colHudTuft: '#efe3cf',
    colHudEmpty: 'rgba(239,227,207,0.18)',
    colHudDust: '#d8b98a',
    colHudFrame: 'rgba(255,255,255,0.35)',
    colGlyph: 'rgba(255,244,226,0.95)',
    // Control hint plates (decision 149): plate colour, font size px, padding px, and the
    // width allowed per character (no text measuring per frame).
    colHintPlate: 'rgba(14,11,9,0.72)',
    hintFontPx: 17,
    hintPadPx: 8,
    // Batch 135: the first glyph that follows the dustball sits this far above him, px; each
    // more one this much higher (a plate is hintFontPx + hintPadPx tall).
    glyphFollowPx: 58,
    glyphStackPx: 29,
    // Batch 149 (owner 2026-12-19: "give hint of where"): a door's name plate sits this far
    // above the door's top, px.
    doorPlateGapPx: 30,
    // Batch 149: a door plate keeps at least this far from the room's ends, px.
    doorPlateEdgePx: 12,
    // Batch 150 (owner 2026-12-23: "line to be cut label when close"): an uncut power line
    // shows its plate when he is within this, px.
    lineLabelPx: 220,
    // Batch 150 (post-jam: players could not tell when air lifts a drift): air that lifts a
    // drift (a big roll's bow wave, the Warden's slat crash, the Prism's hot spot, a Roach's
    // gust) is drawn as pale streaks rising, only while it lifts. Switch, colour, streaks per
    // zone, rise speed px per step, streak height and width px.
    liftAirOn: true,
    colLiftAir: 'rgba(255,240,214,0.6)',
    liftStreaks: 10,
    liftRisePx: 3,
    liftStreakH: 22,
    liftStreakW: 3,
    // Batch 150 (owner 2026-12-23: a boss shows it is dying, "similar to health bar"): the
    // boss's health as a bar at the top centre, under the room name (Mu keeps the Heat bar). Switch, width,
    // height, top, the name's baseline under it, px; font and colours.
    bossBarOn: true,
    bossBarW: 320,
    bossBarH: 10,
    // Playtest 2026-12-26: y was 32 (name 57), across the letterbox bar's edge; the whole bar and
    // its name are now under it (CONFIG.doc.bar).
    bossBarY: 44,
    bossNameY: 69,
    bossNameFont: '600 12px "Liberation Sans", Arial, sans-serif',
    colBossBack: 'rgba(20,14,10,0.75)',
    colBossFill: '#e9dcc4',
    colBossName: 'rgba(244,236,223,0.9)',
    // Batch 151 (owner 2026-12-23: in a boss fight, when he loses life fast, the narrator
    // shouts 0.5 s before the attack arrives, to prompt a dodge). Switch; the lead, s; the
    // health lost (wisps, 4 a tuft) with no more than this many seconds between hits that
    // starts the help; how long the help lasts after the last such hit, s; the shortest time
    // between shouts, s; how long the big word stays, s; its size and height over him, px;
    // colours.
    shoutOn: true,
    // The owner asked for 0.5; measured with a bot that obeys: at 0.5 a 0.35 s reaction is
    // always too late for a roll or Mu's dash, at 0.65 it clears them.
    shoutLeadS: 0.65,
    // Move! warns this early (the whole tell: walking out takes longer than a jump), and only
    // while he stands in the strike or this near it, px.
    shoutMoveLeadS: 0.7,
    // Playtest 2026-12-26: the Warden's Move! starts before its 0.6 s wind-up, s: a slow player
    // in the middle of the slat's column needs this long to walk out.
    shoutSlamLeadS: 0.9,
    shoutClearPx: 4,
    // Playtest 2026-12-26: a Jump! with an arrow to one side (Elite, Matriarch) warns this early, s:
    // over a ball that would stop under him; out from under a block first (a longer way).
    shoutSideLeadS: 0.9,
    shoutBlockLeadS: 1.3,
    // The slow reaction the arrow's side reckons with, s (as the shout test's bot); an attack
    // nearer than this is not shouted.
    shoutReactS: 0.35,
    // A boss ball stopping this near him, px past touching, counts as landing on it.
    shoutLandPx: 12,
    shoutLossWisps: 8,
    shoutLossGapS: 8,
    shoutHelpS: 20,
    shoutGapS: 1.2,
    shoutShowS: 0.6,
    shoutFont: '800 34px system-ui, sans-serif',
    shoutUpPx: 96,
    colShout: '#ffd23f',
    colShoutEdge: 'rgba(20,10,4,0.9)',
    // Batch 150 (owner 2026-12-23: "goal line on screen"): the current goal under the room
    // name, out of boss fights. Switch, baseline px, font, colour.
    // Playtest 2026-12-26: the line sat across the letterbox bar's edge. It now hangs on its own
    // dark plate wholly under the bar (CONFIG.doc.bar; Mu's captions use the bar itself).
    goalLineOn: true,
    goalLineY: 54,
    goalLineFont: '500 13px "Liberation Sans", Arial, sans-serif',
    colGoalLine: 'rgba(244,236,223,0.7)',
    // The plate: colour (dark enough for 4.5:1 even over white), top, height, height on touch,
    // side padding, and its width per letter as a share of the font size (as drawPlate: no
    // measureText per frame), px.
    colGoalPlate: 'rgba(14,11,9,0.8)',
    // The same plate behind the gear card, and on phones behind the room stamp and the boss bar.
    colHudPlate: 'rgba(14,11,9,0.82)',
    goalPlateY: 42,
    goalPlateH: 16,
    goalPlateHTouch: 24,
    goalPlatePadPx: 8,
    goalPlateCharPx: 6,
    goalPlateCharPxTouch: 9.2,
    // Batch 151: the same two texts on touch screens (the picture is drawn at about two
    // thirds size there, so desktop sizes came out near 7 px).
    goalLineFontTouch: '600 19px "Liberation Sans", Arial, sans-serif',
    goalLineYTouch: 61,
    // Playtest 2026-12-26: 16 px came out 10.3 px on a phone. There the name now stands left of
    // the bar, both on a plate in the goal line's place (it never shows in a boss fight): name font and
    // baseline, bar top, the name's width per letter, and the gap between name and bar, px.
    bossNameFontTouch: '600 19px "Liberation Sans", Arial, sans-serif',
    bossNameYTouch: 61,
    bossBarYTouch: 49,
    bossNameCharPxTouch: 11,
    bossNameGapPxTouch: 6,
    hintCharPx: 10,
    colFade: '#000000',
  },

  // Batch 137 (owner 22:21 "the captions block sight", chose "fit to bar, bar grows"):
  // caption size and place, from the game view's size on screen (main.ts layoutCaptions).
  captions: {
    // Font size: this share of the view's height on screen, within min and max, CSS px.
    fontK: 0.024,
    minFontPx: 12,
    maxFontPx: 19,
    // Line height as a share of the font size, and the lines a bar must hold.
    lineK: 1.2,
    lines: 2,
    // Padding inside the caption box and the margin between it and the bar's edges, CSS px.
    padPx: 2,
    marginPx: 3,
    // Top of the notice line ("Saved", "Saving is off"), px in the 540 px high view: under the
    // room stamp, the goal line and a boss's name (playtest 2026-12-26: it covered the stamp).
    noticeY: 72,
  },

  // Batch 134 (owner 2026-12-14 21:40 "add in a logo at the start of a stylish V in tune
  // with the game theme and a splashart menu"): src/core/intro.ts. Values are proposals.
  intro: {
    // Feature switch: the logo and splash before "Tap to begin" (off: the plain card).
    on: true,
    // The V logo before the splash (off: straight to the splash).
    logoOn: true,
    // Logo length, s (a tap or Enter skips it).
    logoS: 3.4,
    // Fade in and out of the logo, and the splash's fade in, s.
    fadeS: 0.5,
    // The V's arms draw in from the top over this long, s.
    drawS: 1.2,
    // The dustball drops into the V's crook at this time, s, taking dropS.
    dropAt: 1.3,
    dropS: 0.7,
    // V height as a share of the screen's short side.
    vSize: 0.46,
    // Half the V's top width, share of its height.
    vSpread: 0.4,
    // Top width of the thick (left) and thin (right) arms, share of the V's height.
    vThick: 0.15,
    vThin: 0.06,
    // Fibres per arm.
    vFibres: 900,
    // Warm glow behind the V (alpha at its centre).
    vGlow: 0.22,
    // The dustball's radius, share of the V's height, and how far above the point it sits.
    vDustK: 0.075,
    vDustUp: 0.2,
    // Backing pixels per CSS pixel, at most (rule 31: pixel ratio max 1.25).
    maxPixelRatio: 1.25,
    // Random seed for fibres, grain and motes.
    seed: 20261214,
    // Dust motes in the beam (fixed pool).
    motes: 48,
    // Logo: the motes' beam moved right by this share of the width (round the V's glow).
    logoMoteX: 0.3,
    // Splash: the carpet's top edge, share of the screen height.
    floorK: 0.76,
    // Splash: the sunbeam's left and right edge at the top, and its lean to the floor, share of the width.
    beamX0: 0.04,
    beamX1: 0.27,
    beamLean: 0.17,
    // Splash: sunbeam strength at the top.
    beamAlpha: 0.32,
    // Splash: Mu's front edge (share of the width) and top (share of the height).
    muX: 0.58,
    muTop: 0.3,
    // Splash: Mu's body, top to bottom, its bumper band, lidar turret and side brush.
    muTopCol: '#f4f2ec',
    muMidCol: '#dcd9d1',
    muLowCol: '#9d9a93',
    muBandCol: '#26262a',
    muTurretCol: '#d7d4cc',
    muBrushCol: '#2e2b29',
    // Splash: Mu's eye colour (the intake glow) and its pulse, per second.
    eyeCol: '#ff3b30',
    eyeHz: 0.4,
    // Splash: the dustball's radius (share of the height) and where it stands (share of the width).
    dustK: 0.058,
    dustX: 0.28,
    // Splash: carpet fibres and grain dots.
    fibres: 2600,
    grain: 2200,
    // Splash: vignette strength at the corners.
    vignette: 0.6,
    // Splash: title position and size (share of the screen) and colour.
    titleX: 0.06,
    titleY: 0.24,
    titleK: 0.16,
    titleCol: '#f4ecdf',
    // Splash: the name under the hanzi.
    titleLatin: 'MU-JIN',
    // Splash: fonts for the hanzi and the name.
    hanFont: '"Noto Serif CJK SC", "Noto Serif SC", "Songti SC", "SimSun", serif',
    latinFont: '"Liberation Serif", Georgia, serif',
  },

  arena: {
    // Harness only: run speed in px per step.
    runSpeed: 4.2,
    // Harness only: gravity in px per step squared.
    gravity: 0.55,
    // Harness only: jump velocity in px per step.
    jumpVel: -10.5,
    // Harness only: pooled particle count.
    particlePool: 512,
    // Harness only: pooled box count for the stress scene.
    boxPool: 256,
    // Harness only: room width in screens (2x2 = the 4-screen maximum, decision 47).
    roomScreensX: 2,
    // Harness only: room height in screens.
    roomScreensY: 2,
  },
} as const;

// Every player-facing string. A missing key fails a unit test.
export const STRINGS = {
  'boot.tap': 'Tap to begin',
  'boot.continue': 'Tap to continue',
  // Batch 144: the same prompts for mouse and keyboard (laptops and desktops).
  'boot.tapDesk': 'Click or press Enter to begin',
  'boot.continueDesk': 'Click or press Enter to continue',
  'boot.newGame': 'New game',
  'boot.newGameSure': 'Tap again to erase your save',
  // The same question when the first press was a mouse click or a key.
  'boot.newGameSureDesk': 'Press again to erase your save',
  'best.button': 'Bestiary',
  'best.title': 'Bestiary',
  'best.met': 'met',
  'best.of': 'of',
  'best.unknownName': '? ? ?',
  'best.unknown': 'Not met yet.',
  'best.close': 'Close',
  'best.size': 'Size',
  'best.you': 'You',
  'best.mm': 'mm',
  'save.saved': 'Saved at the lint nest.',
  'boot.loading': 'Loading…',
  'boot.turnPhone': 'Turn your phone sideways',
  'save.failed': 'Saving is off in this browser. Use the save code in the pause menu.',
  'save.codeBad': 'That save code does not work.',
  'save.codeLoaded': 'Save code loaded.',
  'save.copied': 'Save code copied.',
  'save.copyManual': 'The browser did not allow the copy. The code is selected: copy it from the box.',
  'save.codeSure': 'This replaces your present run.',
  'pause.title': 'Paused',
  'pause.button': 'Pause',
  'pause.buttonMark': 'II',
  'pause.resume': 'Resume',
  'pause.copyCode': 'Copy save code',
  'pause.loadCode': 'Load save code',
  'pause.loadCodeSure': 'Press again to load it',
  'pause.voice': 'Voice',
  'pause.sound': 'Sound',
  'pause.music': 'Music',
  'pause.calm': 'Less flashing and shaking',
  'pause.on': 'on',
  'pause.off': 'off',
  'error.title': 'Something broke. The game keeps running; reload if it stays stuck.',
  'n.open.home': 'Beneath the great iron ridge, a family of dust settles in for the night. Nothing is happening. It is perfect.',
  'n.open.predator': 'The apex predator of the plains. It does not hunt. It simply tidies.',
  'n.end.overheat': 'The great machine falters. Heat, at last, where there was only cold order.',
  'n.end.light': 'The family, together in the light. For a moment, nothing is happening. It is perfect.',
  'n.end.broom': 'Footsteps. A giant. A broom. And the dust, as always, says yes.',
  // Narrator through play (batch 21; script locked by the owner 2026-12-12; triggers in
  // src/game/narration.ts). Lines are the script's words, unchanged.
  'n.hub.first': 'The young dust is alone now. The ridge is still warm. That will have to do.',
  'n.hub.door': 'High on the cliff, the predator keeps its den. Two vines feed the den. Interesting.',
  'n.hub.later': 'Home again. The warmth remains. The family does not.',
  'n.r1.first': 'The plains. A dense thicket of fibre, where only the brave or the small may pass.',
  'n.r1.sun': 'A shaft of light. Precious, golden, and slowly cooking anything that lingers.',
  'n.r1.mites': 'Mites. They graze, they wander, they are delicious to no one. Yet here they are.',
  'n.r3.first': 'The Tangled Den. Few enter. Fewer leave with all their fluff.',
  'n.cable.one': 'One vine severed. Somewhere on the cliff, something notices.',
  'n.cable.two': 'The second vine falls. The den on the cliff is open. So, regrettably, is its door.',
  'n.r7.first': 'The predator at home. Everything here has been cleaned. Nothing here has been forgiven.',
  'n.elite.intro': 'A bull hairball, in its prime. It has been rolling here for weeks. It will not stop now.',
  'n.elite.down': 'The great tangle comes undone. In its wake, a lens. Nature rewards the persistent.',
  'n.elite.bypass': 'He took the vine and left the beast intact. Rude. Effective.',
  'n.mat.intro': 'The matriarch of the den. She has seen a hundred young dust. She is unimpressed.',
  'n.mat.phase2': 'Unravelling now, she grows smaller. And, alarmingly, quicker.',
  'n.mat.down': 'She lays down her thimble. A test, it seems, and passed. The walls are open to him now.',
  'n.walljump': 'He clings. He leaps. The cliffs, once a wall, are now merely a suggestion.',
  'n.glimpse': 'There. Behind the far wall. Do not move. Something is taking notes.',
  'n.nest.first': 'A resting place. The young dust gathers himself, one fibre at a time.',
  'n.nest.sweep': 'While he slept, the predator passed. What he left behind is now part of the machine.',
  'n.death.first': 'And so the dust is scattered. Fortunately, dust is famously good at coming back.',
  'n.death.repeat': 'Scattered again. The population remains stable at one.',
  // Batch 131: the fourth wall (owner 16:18 approved these four).
  'n.death.wall.1': 'Perhaps we could follow a different subject. There is a very promising crumb under the bed.',
  'n.death.wall.2': 'A note to the editor: we have filmed this death several times. Could we cut to the spiders?',
  'n.death.wall.3': 'I asked the crew about changing subjects. Apparently the dust has a contract.',
  'n.death.wall.4': 'We could film the vacuum instead. The vacuum, at least, finishes what it starts.',
  // Batch 133: the three ride hints (owner 2026-12-14 21:40 "you can do the 4"); each 'it' names its thing.
  'n.ride.warden': 'When the slat falls, the air must go somewhere. Dust that keeps its drift goes with the air.',
  'n.ride.prism': 'Where the light lands, the desk warms, and warm air climbs. So does dust that holds its drift.',
  'n.ride.roach': 'The roach beats its wings to drive intruders off. Drifting dust is not driven, but lifted.',
  'n.remnant.near': 'His own leavings, still warm. In the wild, nothing is wasted. Except, occasionally, this.',
  'n.remnant.broken': 'Reclaimed. A rare moment of thrift on the plains.',
  'n.remnant.lost': 'Gone. The plains keep what the plains are given.',
  'n.aside.drift': 'He floats. Not flying, exactly. More a refusal to land.',
  // Tutorial lines (decision 150, owner, 2026-12-12: "narrator should make comment to be
  // tutorial on how to attack and float"). Proposals. They name the buttons: Slash, Jump.
  'n.tut.slash': 'To survive here, the young dust must strike. Slash, and the needle flicks out.',
  'n.tut.combo': 'Slash, slash, slash. Three in a row, and the third lands hardest.',
  'n.tut.heavy': 'Now hold Slash. He gathers himself, and the blow comes down heavy.',
  'n.tut.drift': 'Jump, and keep holding Jump. Dust does not fall like a stone. It drifts.',
  // Batch 137 (owner 2026-12-14 22:21, approved): the cold open's jump lesson.
  'n.open.jump': 'Even the smallest dust can leave the ground. A tap of Jump, and he is airborne.',
  // Batch 29: tutorial lines for the T1 moves (decision 150 extended). Proposals.
  'n.tut.compress': 'Down, and Ability. He packs himself into a pellet, small enough for the smallest cracks.',
  'n.tut.step': 'With the pin in hand, press Ability. He darts straight through whatever stands in front.',
  'n.tut.flurry': 'Wearing the whole set, hold Ability. The pin strikes five times, quick as a sneeze.',
  // Documentary sequences (decision 146): setup, tension, payoff tied to play; field notes
  // with a joke as the sting. Three variants per step. Proposals.
  'n.seq.mite.setup.1': 'A mite, grazing alone at the edge of the thicket. It has no idea it is being watched.',
  'n.seq.mite.setup.2': 'Ahead, a mite feeds on nothing in particular. It does this all day, very well.',
  'n.seq.mite.setup.3': "A lone mite. Small, slow, and blissfully unaware of the young dust's intentions.",
  'n.seq.mite.tense.1': 'He edges closer. The mite keeps grazing. Patience, here, is everything.',
  'n.seq.mite.tense.2': 'Closer now. One strike will do it. One strike is also all he gets.',
  'n.seq.mite.tense.3': 'He has seen the mite. The mite has not seen him. Not yet.',
  'n.seq.mite.pay.1': 'The strike lands. The mite is gone. On the plains, this is called dinner.',
  'n.seq.mite.pay.2': 'And that is that. The thicket provides, if you ask it sharply.',
  'n.seq.mite.pay.3': 'Gone, in a puff of motes. Somewhere, a smaller mite is quietly relieved.',
  'n.seq.hairball.setup.1': 'A hairball, resting where it stopped rolling. It may roll again. It usually does.',
  'n.seq.hairball.setup.2': 'Ahead, a tangle of old hair, idle for now. Hairballs are mostly idle. Mostly.',
  'n.seq.hairball.setup.3': 'A hairball blocks the path. It did not choose this. It did not choose anything.',
  'n.seq.hairball.tense.1': 'He approaches. The tangle stirs. Hair, it turns out, can hold a grudge.',
  'n.seq.hairball.tense.2': 'Too close to ignore now. The tangle gathers itself to roll.',
  'n.seq.hairball.tense.3': 'Closer. Every strand of the hairball is paying attention.',
  'n.seq.hairball.pay.1': 'The hairball comes apart, strand by strand. Even a tangle has its limits.',
  'n.seq.hairball.pay.2': 'Unravelled. Where there was a hairball, now there is merely hair.',
  'n.seq.hairball.pay.3': 'The tangle is undone. The path is his. For now.',
  'n.seq.sun.setup.1': 'A shaft of sunlight. Warm, golden, and quietly dangerous.',
  'n.seq.sun.setup.2': 'He steps into the light. Every dust on the plains is drawn to it. Few stay long.',
  'n.seq.sun.setup.3': 'Sunlight. It feeds the lens, and it starves the dust.',
  'n.seq.sun.tense.1': 'The light is draining him, mote by mote. He lingers anyway.',
  'n.seq.sun.tense.2': 'Warmth, and the slow cost of warmth. He is thinner than he was.',
  'n.seq.sun.tense.3': 'Still in the beam. Dust does not burn. It simply leaves.',
  'n.seq.sun.pay.1': 'Back into the shade, a little lighter. The sun always takes its fee.',
  'n.seq.sun.pay.2': 'Out of the light at last. He paid for that warmth. They always do.',
  'n.seq.sun.pay.3': 'Shade again. Whatever he came for, he hopes it was worth it.',
  // Batch 37 (proposals): sequences for the boss fights (beast: Elite, Matriarch, Warden;
  // machine: Mu), the heal and the Remnant (decision 146).
  // Batch 95: sequences for the silverfish, flea, roach and Prism (proposals, decision 146).
  'n.seq.fish.setup.1': 'A silverfish, flat against the grain. It was old when the house was new.',
  'n.seq.fish.setup.2': 'Ahead, a flicker of silver. The oldest thing in the room, and it moves as though it knows.',
  'n.seq.fish.setup.3': 'A silverfish patrols the flat. It eats paper, glue and, given the chance, ambitions.',
  'n.seq.fish.tense.1': 'He closes in. Strike the silverfish in the face and the blow glances off. The sides are softer.',
  'n.seq.fish.tense.2': 'Closer. The silverfish turns to face him. That is, unfortunately, its best side.',
  'n.seq.fish.tense.3': 'The silverfish has noticed him. It has been noticing things for three hundred million years.',
  'n.seq.fish.pay.1': 'The silverfish is gone. Three hundred million years, undone by a ball of fluff.',
  'n.seq.fish.pay.2': 'A flash of silver, then none. Even the ancient run out of luck.',
  'n.seq.fish.pay.3': 'Down goes the silverfish. The bookshelf will have to find a new historian.',
  'n.seq.flea.setup.1': 'A static flea crouches in the dry air. Every hair on its legs is storing something unpleasant.',
  'n.seq.flea.setup.2': 'Fleas, here. Small, charged, and unwilling to discuss it.',
  'n.seq.flea.setup.3': 'Ahead, a static flea. It hunts by spark, which is quicker than hunting by chase.',
  'n.seq.flea.tense.1': 'He moves in. The flea tenses. Its orb comes back off the walls. Twice, if lucky.',
  'n.seq.flea.tense.2': 'Close now. The flea is charging. So, in a manner of speaking, is he.',
  'n.seq.flea.tense.3': 'The flea has seen him. A flea does not run. It simply goes somewhere else, very quickly.',
  'n.seq.flea.pay.1': 'The flea discharges one last time, into nothing. The air is calmer for it.',
  'n.seq.flea.pay.2': 'Grounded, at last. It was always going to end this way, for something so small and so charged.',
  'n.seq.flea.pay.3': 'And the crackling stops. Somewhere in the toy box, a bear relaxes.',
  'n.seq.roach.setup.1': 'A roach stands guard over the rubbish. No one asked it to. It would not have listened.',
  'n.seq.roach.setup.2': 'The sentinel. Armour at the front, appetite at the back, and very little in between.',
  'n.seq.roach.setup.3': 'A roach in the bin. It has outlived three bins, and expects to outlive this one.',
  'n.seq.roach.tense.1': 'He circles. The roach turns with him. Its face is armoured. Its back is not.',
  'n.seq.roach.tense.2': 'Wings lifting. A roach that spreads its wings is not about to fly. It is making a point.',
  'n.seq.roach.tense.3': 'Close enough to smell the roach now. That is closer than anyone would choose.',
  'n.seq.roach.pay.1': 'The sentinel falls. The rubbish is, for the first time in years, unguarded.',
  'n.seq.roach.pay.2': 'The roach is down, at last, on its back. Roaches hate that more than anything.',
  'n.seq.roach.pay.3': 'The roach is beaten. It will be furious about this, briefly.',
  'n.seq.prism.setup.1': 'The shard does not fight so much as aim. The sun does the rest.',
  'n.seq.prism.setup.2': 'Watch the light, not the glass. The glass only decides where the light goes.',
  'n.seq.prism.setup.3': 'Pure light, guarding a desk. It has never been touched. It means to keep it that way.',
  'n.seq.prism.tense.1': 'He is thinning in the glare. In sunlight, dust does not burn. It simply becomes less.',
  'n.seq.prism.tense.2': 'Frayed, and lit up like a target. Which, to be fair, he is.',
  'n.seq.prism.tense.3': 'Low now. The shard turns, patient as noon.',
  'n.seq.prism.pay.1': 'He gathers himself in the shadow of a pen cap. Shade, on this desk, is a fortune.',
  'n.seq.prism.pay.2': 'Mended, in the glare. The shard will have to try harder. It is not used to trying.',
  'n.seq.prism.pay.3': 'Whole again. The light is cruel, but it is not quick. He is.',
  'n.seq.beast.setup.1': 'The two size each other up. Most fights are decided before they begin. Not this one.',
  'n.seq.beast.setup.2': 'Watch the larger one. It does not hurry. Large things on the plains rarely need to.',
  'n.seq.beast.setup.3': 'A contest of weight against will. Weight has won every contest so far recorded.',
  'n.seq.beast.tense.1': 'He is fraying now. A dust this thin would normally retreat. He does not appear to know that.',
  'n.seq.beast.tense.2': 'Strands are thinning. One more blow and the plains will have one less resident.',
  'n.seq.beast.tense.3': 'Wounded, and cornered by something many times his size. The textbook response is to give up.',
  'n.seq.beast.pay.1': 'He gathers himself mid-fight. Reckless. Effective. Mostly reckless.',
  'n.seq.beast.pay.2': 'Mended, in the middle of the storm. Few species attempt this. Fewer survive the attempt.',
  'n.seq.beast.pay.3': 'Whole again, or near enough. The larger one notices. It does not like it.',
  'n.seq.machine.setup.1': 'The predator works the floor in straight lines. It has no hunger. Only a schedule.',
  'n.seq.machine.setup.2': 'Every pass is a lesson, and the machine takes notes. He, for his part, is taking a beating.',
  'n.seq.machine.setup.3': 'No breath, no blink, no hurry. The perfect hunter, if hunting were a chore.',
  'n.seq.machine.tense.1': 'He is coming apart. The machine registers this the way it registers everything: as debris.',
  'n.seq.machine.tense.2': 'Fraying badly now. One more pass and he joins his family in the bin.',
  'n.seq.machine.tense.3': 'Thin as a cobweb, and the intake is still turning. This is the part the family saw.',
  'n.seq.machine.pay.1': 'He pulls himself together, under the very nose of the machine. It will log that, too.',
  'n.seq.machine.pay.2': 'Mended. The machine does not understand defiance. It files it under noise.',
  'n.seq.machine.pay.3': 'Whole again. The predator hums on, unaware it has just been out-stubborned by lint.',
  'n.seq.heal.setup.1': 'Worn thin, but carrying a pocketful of dust. The plains have taught him one trick.',
  'n.seq.heal.setup.2': 'Battered, but not broke. He has gathered enough to spend on himself.',
  'n.seq.heal.setup.3': 'He is fraying at the edges. Fortunately, he has been saving.',
  'n.seq.heal.tense.1': 'Still frayed, still gathering nothing. The plains do not reward hesitation.',
  'n.seq.heal.tense.2': 'He hesitates. Every second spent thin is a second something larger might notice.',
  'n.seq.heal.tense.3': 'Running on almost nothing. The dust he carries will not spend itself.',
  'n.seq.heal.pay.1': 'And he is fuller. Not quite new, but no longer quite so see-through.',
  'n.seq.heal.pay.2': 'Done. The dust settles, which, for him, is the point.',
  'n.seq.heal.pay.3': 'Restored. Nature rarely gives second chances. He has simply made one.',
  'n.seq.remnant.setup.1': 'There, where he fell: what he left behind. His own dust, waiting.',
  'n.seq.remnant.setup.2': 'Up ahead, a familiar smudge. He has been here before. Briefly.',
  'n.seq.remnant.setup.3': 'A small grey patch on the plains. To anyone else, nothing. To him, savings.',
  'n.seq.remnant.tense.1': 'Closer now. Few creatures return to the place they last failed. He has no choice.',
  'n.seq.remnant.tense.2': 'He approaches his own leavings with something like caution. It did not end well here.',
  'n.seq.remnant.tense.3': 'The remnant waits. So, possibly, does whatever put it there.',
  'n.seq.remnant.pay.1': 'Reclaimed. He is reunited with himself, which is more than most can say.',
  'n.seq.remnant.pay.2': 'His dust, back where it belongs. Thrift, on the plains, is a survival trait.',
  'n.seq.remnant.pay.3': 'Every mote recovered. Waste not, as no one on the plains has ever said.',
  'n.aside.heal': 'He gathers himself slowly. In the wild, patience is a weapon. So is not getting hit.',
  'n.aside.healcut': 'Interrupted mid-gathering. The plains are not known for their manners.',
  'n.aside.idle': 'The young dust pauses to reflect. The predator, notably, does not.',
  'n.aside.sun': 'He basks. The light is lovely. The light is also eating him.',
  'n.aside.needle': 'Still armed with nothing but a needle. Remarkable. Possibly foolish. Mostly remarkable.',
  'n.skip': 'He has skipped the matriarch entirely. Biologists will be writing about this for minutes.',
  'n.mu.intro': "The predator's den. The machine has learned his habits. He has learned nothing. A fair fight.",
  'n.mu.phase2': 'The predator hugs the walls now, hunting where he likes to cling. It was always listening.',
  'n.mu.baited': 'He taught the machine a lie, and the machine believed him. Even the apex predator can be wrong.',
  'n.mu.dock': 'The predator retreats to drink. Even gods must recharge.',
  'n.r4.first': 'Under the bed, where the light gives up. The dust here have stopped expecting it.',
  // Batch 29: R8 and the missed-jump aside (locked 2026-12-12, session 8); the Warden, the
  // cracks and the Rogue gear (proposals; cloak.first is astonished).
  'n.r8.first': 'The laundry mountains. Soft, warm, and liable to be moved without notice.',
  'n.aside.missjump': 'A bold leap. A short one. The plains have seen worse. Not recently.',
  'n.warden.intro': 'The warden of the dark, and its pale brood. Undisturbed for years. Until now.',
  'n.warden.down': 'The old warden crumbles, and leaves him two gifts: a pin, and the knack of being small.',
  'n.pin.got': 'A safety pin. Sharper than the needle, and somehow much less safe.',
  'n.crack.seen': 'A crack, low in the wall. Folded small enough, he could roll right through it.',
  'n.crack.first': 'He folds himself small and slips through the wall. Walls, it turns out, are negotiable.',
  'n.step.first': 'He passes clean through the larva. Neither of them is entirely sure what happened.',
  'n.cloak.first': 'The blow meets the tissue, and the tissue is not there. Tissue does this. Astonishing.',
  'n.flurry.first': 'Five quick stabs, from behind. Not sporting. Extremely effective.',
  // Batch 30: Mu's phase 3 (Max Suction) and the first clog. Proposals.
  'n.mu.phase3': 'The machine stops chasing and simply breathes in. The whole plain leans toward it.',
  'n.mu.clog': "He packs himself small and plugs the predator's throat. The machine, for once, has to stop and think.",
  // Batch 61 (owner, 2026-12-13, decision 153: "place in the narration line"): T2 and T3
  // lines. The six room first-visit lines are the owner's, locked 2026-12-12; the rest are
  // proposals in the locked tone until the owner locks or cuts them.
  'n.r5.first': 'The bookshelf. A climb of great heights and greater dust.',
  'n.r6.first': 'The desktop canyon. Bright, hot and dangerously organised.',
  'n.r9.first': 'The cable nest. Tangled, buzzing, and humming a song no one asked for.',
  'n.r10.first': 'The window sill. The edge of the known world, and it is very sunny.',
  'n.r11.first': 'The toy box. A graveyard of giants, each bigger than a life.',
  'n.r12.first': 'The bin. Where things go when they are finished. He is not finished.',
  'n.prism.intro': 'A shard of captured sun keeps the desktop. It does not move. It does not need to.',
  'n.prism.phase2': 'Cracked, the shard splits its light three ways. Wounded things are rarely this generous.',
  'n.prism.down': 'The shard shatters. In the glitter, a copper wire, and the trick of riding the draft.',
  'n.fish.first': 'A silverfish. Ancient, flat and fast. It has outlived empires, and means to outlive him.',
  'n.flea.first': 'Static fleas. They gather the dry air in their legs, and give it back, sharply.',
  'n.roach.first': 'A roach in full armour. Strike its face and it will not notice. Its back is another matter.',
  'n.death.bug': 'Brought down by a bug. A bug ten times his size, admittedly. Even so. Astonishing.',
  'n.cord.locked': 'The door holds. Deeper roots still feed the den, somewhere out in the far country.',
  'n.cord.one': 'A root severed, far from the cliff. The den grows weaker. The predator will not say so.',
  'n.cord.all': 'The last root is cut. The predator runs on what it has left. So, frankly, does he.',
  'n.tut.dash': 'In the air, press Jump again. He catches the draft and darts sideways.',
  'n.tut.blink': 'With the copper wire in hand, press Ability. He crackles, and is suddenly higher.',
  'n.tut.chain': 'Wearing the whole set, with Static full, hold Ability. The spark leaps from foe to foe.',
  'n.robe.first': 'The blow meets the wool, and the wool simply eats it. Wool does this. Astonishing.',
  'n.tut.flip': 'With light stored in the lens, press Ability. He flips backward and fires as he goes.',
  'n.tut.beam': 'Wearing the whole set, with light stored, hold Ability. The lens pours it all out at once.',
  'n.ward.first': 'A spark meets the goggles, and is ignored. He has never looked more like a scientist.',
  'n.skip.duct': 'He rides the warm air straight into the predator\'s den. The front door would have been rude.',
  'n.mu.phase4': 'The hunter spins, and grit flies out in rings. Between rings, for an instant, there is a gap.',
  // Batch 115 (owner 2026-12-14: "if need have platform and narrator to hint how dust attack
  // Mu"): field notes on the giant's blind spots and on riding its dash. Proposals: the owner
  // reads them before they are locked and voiced (browser voice until then).
  'n.mu.hint.see': 'The machine reads the floor in red light. Above its own crown, it sees nothing.',
  'n.mu.hint.fall': 'Dust that falls from above settles where no brush can reach. On the machine itself, for instance.',
  'n.mu.hint.dock': 'When the machine returns to feed, it holds very still. Its crown most of all.',
  // Batch 124 (owner 2026-12-14 15:09: every new skill or tell is taught or hinted by the
  // narrator): once, at the first turret hit during a dock pause. Proposal (browser voice).
  // Batch 125 (owner 2026-12-14 15:18 "do it": lines for the batch 124 teach gaps).
  // Proposals (browser voice until approved and voiced).
  'n.mu.hint.flick': 'The archerfish spits at prey that holds still. When the side brush rises, grit is coming: keep moving.',
  'n.tut.charge': 'With the thimble in hand, press Ability. He charges, shell first, into whatever stands there.',
  'n.tut.slam': 'In the air, Down and Ability. A pellet drops like a stone, and lands like one.',
  'n.tut.static': 'Carpet and wall slides charge his fluff. Slash just after a wall-jump, and the static bites.',
  'n.mu.prey.crown': 'A lion lowers its guard to feed. Struck at the dock, the machine\'s crown takes twice the heat.',
  // Batch 130 (owner 2026-12-14 16:46 "ok"): the deck buck's hint, and why Needle-only is slow.
  'n.mu.hint.buck': 'The buffalo tolerates the oxpecker, briefly. Linger on the machine\'s back, and the machine throws him off.',
  'n.mu.hint.needle': 'Ants fell beetles by biting for hours. With one needle and nothing else, so will he.',
  // Batch 116 (owner 2026-12-14: "narrator to drop hint like documentary on how prey defeat
  // predator"): outlast field notes (proposals).
  'n.mu.prey.outlast': 'Prey rarely wins by force. It wins by making the hunter spend itself, lunge after lunge.',
  // Batch 145 (owner 2026-12-18, "say the win rule early"): the plain rule, right after the intro.
  'n.mu.rule': 'Every strike, and every lunge the machine misses, heats the machine. At full heat, the machine stops.',
  // Batch 148 (owner 2026-12-18: say how to change weapon, documentary style): the second weapon.
  'n.weapon.swap': 'A second weapon. Out here, dust change weapons only at a lint nest, while resting. Tradition.',
  // Batch 149 (owner 2026-12-19: say plainly what opens Mu's door, and where): at the door,
  // while it is still shut.
  'n.mu.lines': 'The machine feeds on six lines. Vines: Tangled Den, Carpet Thicket. Roots: bed, desk, cable nest, wastebasket.',
  // Batch 150 (owner 2026-12-23: keep the radiator climb hard, the narrator vague): the first
  // ride in the radiator's warm air.
  // Batch 151 (owner 2026-12-23: the traps as the dust sees them), at first sight; each says
  // the trap's own warning.
  'n.see.vent': 'To a dust, the floor vent is a cave. When the cave glows red, the cave inhales.',
  'n.see.snap': 'To a dust, tape is a sleeping beast. When the tape lifts and quivers, the beast wakes.',
  'n.see.spark': 'To a dust, a frayed wire is a dragon. When the copper tip glows, the dragon spits lightning.',
  // Batch 151: the boss-fight shouts (Jump where a jump clears the attack, Move where the
  // attack fills the air from floor to ceiling).
  'n.shout.jump': 'Jump!',
  'n.shout.move': 'Move!',
  'n.hub.radiator': 'The radiator breathes warm air upward. Most dust falls out of the climb. A rare few never do.',
  'n.mu.prey.warm': 'Every lunge that closes on empty air costs the hunter. This one is running warm.',
  // Batch 117d (the Mage's Way): played once, at the first stall. (owner 2026-12-14 14:21 approved; 14:27 "go" on the rewrite so every "it" is clear).
  'n.mu.prey.shock': 'The torpedo ray cannot outswim a shark. The ray need not. One touch, and the hunter stops.',
  // Batch 117c (the Archer's Way): played once, when the turret first cooks. (owner 2026-12-14 14:21 approved; 14:27 "go" on the rewrite so every "it" is clear).
  'n.mu.prey.sting': 'Honeybees cannot sting a hornet to death. They swarm the hornet, and cook the hunter with body heat.',
  // Batch 117b (the Rogue's Way): played once, at the first choked vent. (owner 2026-12-14 14:21 approved; 14:27 "go" on the rewrite so every "it" is clear).
  'n.mu.prey.flank': 'A hunter guards the jaws, not the back. The small ones learn where the hunter breathes.',
  // Batch 117a (the Knight's Way): played once, at the first shield block or brace. (owner 2026-12-14 14:21 approved; 14:27 "go" on the rewrite so every "it" is clear).
  'n.mu.prey.brace': 'The beetle cannot outrun the shrew. The beetle digs in, shell first, and the shrew breaks a tooth.',
  // Batch 121 (owner 2026-12-14 14:09; approved 14:17, voiced Edwin take K): once, when a
  // shield charge first fails against a cord-fed heavy dash. Reworded 14:27 ("it" made clear; 18-word cap), re-voiced.
  'n.mu.prey.surge': 'A shell stops teeth, not the current behind. While cords feed the hunter, even the beetle jumps.',
  'n.mu.hint.ride': 'Dust on the floor is swept away. Dust in the air is pushed along, onto the bumper.',
  'n.ast.land': 'He lands. On the floor. Where the floor was. Astonishing.',
  'n.ast.door': 'He presses upward, and a passage opens. As it always has. Remarkable.',
  'n.ast.cable': 'The cable is cut. And it stays cut. Nature rarely offers such certainty.',
  'n.ast.climb': 'He climbs the wall by jumping at it. Repeatedly. Science has no explanation.',
  'n.ast.heal': 'He gathers himself, and is more himself. Somehow, this works.',
  'n.ast.nest': 'He lies down in the nest. The nest holds. Truly, a marvel of the plains.',
  'n.ast.mite': 'The mite is struck, and the mite is gone. Cause, and then effect. Breathtaking.',
  'n.ast.shortcut': 'A hole in the floor. He falls through it. Downward. Of course. Incredible.',
  'n.death.mite': 'Undone. By a mite. A mite. The plains have never seen anything like it.',
  'n.death.hairball': 'Flattened by a rolling ball of hair. As balls of hair have always rolled. Astonishing.',
  'n.death.tape': 'He has landed on the tape. The tape was sticky. It is still sticky. Remarkable.',
  'n.hit.tape': 'The sticky fields hold on. Exactly as tape does. Even so, a gasp.',
  'n.hit.vent': 'The vent breathes in, and so, briefly, does he. Astonishing.',
  'n.hit.snap': 'The tape leapt. Tape does not leap. And yet.',
  'n.death.sun': 'Drained in the light, where it is warmest. Nature has a sense of humour.',
  // Documentary layer (batch 22). The R1 stamp, chapter I and the Dust Mite card are from the
  // approved sample; the rest are proposals.
  'doc.stamp.0': 'BENEATH THE IRON RIDGE  ·  HOME',
  'doc.stamp.1': 'THE CARPET THICKET  ·  NINE CENTIMETRES FROM THE IRON RIDGE',
  'doc.stamp.2': 'THE TANGLED DEN  ·  BENEATH THE THICKET',
  'doc.stamp.3': 'THE BASEBOARD ALTAR  ·  THE PREDATOR\'S DEN',
  'doc.stamp.4': 'UNDER THE GREAT CANOPY  ·  NO LIGHT TO SPEAK OF',
  'doc.stamp.5': 'THE LAUNDRY PILE  ·  SOFT COUNTRY, LOW CEILINGS',
  // Batch 40 (proposals): R5 and R6.
  'doc.stamp.6': 'BOOKSHELF PEAK  ·  THE LONG CLIMB',
  'doc.stamp.7': 'THE DESKTOP CANYON  ·  BRIGHT, HOT, ORGANISED',
  'doc.stamp.8': 'THE CABLE NEST  ·  BEHIND THE DESK, HUMMING',
  'doc.stamp.9': 'THE WINDOW SILL  ·  THE EDGE OF THE KNOWN WORLD',
  'doc.stamp.10': 'THE TOY BOX  ·  WHERE PLAY WENT TO SLEEP',
  'doc.stamp.11': 'THE WASTEBASKET  ·  THINGS THROWN AWAY',
  'doc.chap.num.1': 'CHAPTER  I',
  'doc.chap.title.1': 'The Carpet Thicket',
  'doc.chap.sub.1': 'In which the dust goes looking for its family.',
  'doc.chap.num.2': 'CHAPTER  II',
  'doc.chap.title.2': 'The Tangled Den',
  'doc.chap.sub.2': 'In which the dust meets someone older.',
  'doc.chap.num.3': 'CHAPTER  III',
  'doc.chap.title.3': 'The Baseboard Altar',
  'doc.chap.sub.3': 'In which the dust goes home, in a sense.',
  'doc.chap.num.4': 'CHAPTER  IV',
  'doc.chap.title.4': 'Under the Great Canopy',
  'doc.chap.sub.4': 'In which it is very dark, and somebody is waiting.',
  'doc.chap.num.5': 'CHAPTER  V',
  'doc.chap.title.5': 'The Laundry Pile',
  'doc.chap.sub.5': 'In which there is a great deal of fabric, and very little room.',
  // Batch 40 (proposals).
  'doc.chap.num.6': 'CHAPTER  VI',
  'doc.chap.title.6': 'Bookshelf Peak',
  'doc.chap.sub.6': 'In which the dust climbs higher than any dust should.',
  'doc.chap.num.7': 'CHAPTER  VII',
  'doc.chap.title.7': 'The Desktop Canyon',
  'doc.chap.sub.7': 'In which the dust crosses a very tidy desert.',
  'doc.chap.num.8': 'CHAPTER  VIII',
  'doc.chap.title.8': 'The Cable Nest',
  'doc.chap.sub.8': 'In which the dust learns why the wires hum.',
  'doc.chap.num.9': 'CHAPTER  IX',
  'doc.chap.title.9': 'The Window Sill',
  'doc.chap.sub.9': 'In which the dust looks out, and the world looks very large.',
  'doc.chap.num.10': 'CHAPTER  X',
  'doc.chap.title.10': 'The Toy Box',
  'doc.chap.sub.10': 'In which the dust finds a kingdom nobody plays in any more.',
  'doc.chap.num.11': 'CHAPTER  XI',
  'doc.chap.title.11': 'The Wastebasket',
  'doc.chap.sub.11': 'In which the dust meets everything else that was not wanted.',
  'doc.scale': '1 mm',
  'doc.card.title.0': 'DUST MITE',
  'doc.card.latin.0': 'Acarus pulvereus',
  'doc.card.a.0': 'Habitat: everywhere you have not looked.',
  'doc.card.b.0': 'Temperament: committed.',
  'doc.card.title.1': 'TANGLED HAIRBALL',
  'doc.card.latin.1': 'Trichobolus volvens',
  'doc.card.a.1': 'Habitat: wherever it stopped rolling.',
  'doc.card.b.1': 'Temperament: momentum.',
  'doc.card.title.2': 'BULL HAIRBALL',
  'doc.card.latin.2': 'Trichobolus maximus',
  'doc.card.a.2': 'Habitat: the far east of the plains.',
  'doc.card.b.2': 'Temperament: unbothered.',
  'doc.card.title.3': 'THE MATRIARCH',
  'doc.card.latin.3': 'Trichobolus matrona',
  'doc.card.a.3': 'Habitat: the den, permanently.',
  'doc.card.b.3': 'Temperament: unimpressed.',
  'doc.card.title.4': 'THE PREDATOR',
  'doc.card.latin.4': 'Machina munda',
  'doc.card.a.4': 'Habitat: everywhere, eventually.',
  'doc.card.b.4': 'Temperament: tidy.',
  'doc.card.title.5': 'MOTH LARVA',
  'doc.card.latin.5': 'Tineola juvenis',
  'doc.card.a.5': 'Habitat: under the great canopy.',
  'doc.card.b.5': 'Temperament: hungry.',
  'doc.card.title.6': 'THE ANCIENT ONE',
  'doc.card.latin.6': 'Naphthalenus custos',
  'doc.card.a.6': 'Habitat: the dark, and nowhere else.',
  'doc.card.b.6': 'Temperament: preserved.',
  // Batch 94: cards 7-10, proposals in the narrator's voice (the owner can lock or change them).
  'doc.card.title.7': 'SILVERFISH',
  'doc.card.latin.7': 'Lepisma perpetua',
  'doc.card.a.7': 'Habitat: behind books, since before books.',
  'doc.card.b.7': 'Temperament: in no hurry to die.',
  'doc.card.title.8': 'STATIC FLEA',
  'doc.card.latin.8': 'Pulex fulminans',
  'doc.card.a.8': 'Habitat: the dry air, wherever it crackles.',
  'doc.card.b.8': 'Temperament: charged.',
  'doc.card.title.9': 'ROACH SENTINEL',
  'doc.card.latin.9': 'Blatta custos',
  'doc.card.a.9': 'Habitat: the bottom of the bin. By choice.',
  'doc.card.b.9': 'Temperament: armoured at the front.',
  'doc.card.title.10': 'THE SUNBEAM PRISM',
  'doc.card.latin.10': 'Lux fracta',
  'doc.card.a.10': 'Habitat: the desk, every afternoon.',
  'doc.card.b.10': 'Temperament: brilliant, and aware of it.',
  // Narrator fill lines (batch 21, decision 144: documentaries almost never stop talking):
  // proposals by context, played when no event line waits. Keys n.f.<context>.<n>.
  'n.f.hub.1': 'The iron ridge hums with a warmth that asks nothing. The young dust takes it anyway.',
  'n.f.hub.2': 'Every home on the plains is temporary. This one has simply been temporary for longer.',
  'n.f.hub.3': 'Here, the family once slept in a heap. The heap is smaller now. It is him.',
  'n.f.hub.4': 'Above, the great pillar rises into the dark. Nothing on the plains has ever climbed it. Yet.',
  'n.f.hub.5': 'The air is still. In this part of the world, stillness is the closest thing to safety.',
  'n.f.hub.6': 'He passes the old nest. Dust does not mourn, they say. Dust says a great many things.',
  'n.f.hub.7': 'A draft stirs the fibres. Far off, the predator is cleaning something that was fine.',
  'n.f.hub.8': 'The ridge ticks as it cools. The dust have always taken this as a kind of conversation.',
  'n.f.r1.1': 'The plains stretch on. To us, a few steps. To him, a migration.',
  'n.f.r1.2': 'Fibre upon fibre, the thicket grows denser, and the young dust grows more determined.',
  'n.f.r1.3': 'Mites feed here at dusk, and at dawn, and frankly whenever they like.',
  'n.f.r1.4': 'The plains were combed flat once, in an age of giants. They have since recovered.',
  'n.f.r1.5': 'Somewhere in this thicket, a crumb has lain undisturbed for a season. It is legendary.',
  'n.f.r1.6': 'He moves through the fibres with the confidence of something that has not yet been stepped on.',
  'n.f.r1.7': 'The thicket hides much. Mostly more thicket.',
  'n.f.r1.8': 'Every fibre here is a tree to him, and he has stopped apologising to them.',
  'n.f.r1.9': 'Far to the east, the tangles grow larger. Nature, as ever, saves the worst for last.',
  'n.f.r1.10': 'The light comes and goes on the plains. The dust come and go with it.',
  'n.f.r1.11': 'A loop of frayed fibre. To a dust this size, it is architecture.',
  'n.f.r1.12': 'Silence on the plains. Then, more silence. It is a very well-kept place.',
  'n.f.r3.1': 'The den smells of old hair and older grudges.',
  'n.f.r3.2': 'Here, every strand belongs to someone. Usually someone larger.',
  'n.f.r3.3': 'Tangles gather where the light is soft and the floor is forgotten.',
  'n.f.r3.4': 'He goes deeper into the den. Few dust choose this. Fewer choose it twice.',
  'n.f.r3.5': 'The walls of the den rise sheer. Only something with static in its soul could climb them.',
  'n.f.r3.6': 'Hair, everywhere. Some of it, alarmingly, is moving.',
  'n.f.r3.7': 'In the den, patience is everything. The matriarch has a great deal of it.',
  'n.f.r3.8': 'A shaft of light reaches the den floor. Even here, the sun keeps its appointments.',
  'n.f.r7.1': 'Not a speck remains. The predator has made a desert and called it clean.',
  'n.f.r7.2': 'The floor gleams. It has the shine of something that has never been loved.',
  'n.f.r7.3': 'Here, everything is in order. It is the most frightening place on the plains.',
  'n.f.r7.4': 'The dock hums. The predator drinks here, and dreams, perhaps, of nothing at all.',
  'n.f.r7.5': 'He is the only dust for miles. The predator has seen to that.',
  'n.f.r7.6': 'Every surface here has been visited, measured and forgotten.',
  'n.f.r4.1': 'Darkness, and the long patience of things that have stopped waiting for light.',
  'n.f.r4.2': 'The great canopy hangs overhead. Beneath it, the forgotten build their quiet kingdom.',
  'n.f.r4.3': 'Moths were here once. Their children remain, and they have opinions.',
  'n.f.r4.4': 'Here the dust grows grey and slow. A cautionary tale, if he were listening.',
  'n.f.r4.5': 'A crack of light. The dust down here gather round it like a fire.',
  'n.f.r4.6': 'The ancient one of the dark smells sharp and clean. It does not like visitors.',
  'n.f.run.1': 'He runs. Dust is not built for running. Dust does it anyway.',
  'n.f.run.2': 'Speed, for a dust, is mostly a matter of not being somewhere else.',
  'n.f.run.3': 'Onward. The plains do not cross themselves.',
  'n.f.run.4': 'A brisk pace. The fibres part, reluctantly.',
  'n.f.run.5': 'He hurries. Somewhere, perhaps, the family can tell.',
  'n.f.air.1': 'Up he goes, and down he comes, as dust has done since the first sneeze.',
  'n.f.air.2': 'He drifts, as dust prefers, taking the long way down.',
  'n.f.air.3': 'A leap. Small, by any measure. Enormous, by his.',
  'n.f.air.4': 'Airborne. Briefly. Gloriously. Then, as ever, floor.',
  'n.f.air.5': 'He hangs in the air a moment, considering his options. Gravity has only one.',
  'n.f.air.6': 'The drift. An ancient technique, mostly involving not trying very hard.',
  'n.f.still.1': 'He waits. The plains wait with him. Neither is in any hurry.',
  'n.f.still.2': 'A moment of stillness. The fluff settles. So, for once, does he.',
  'n.f.still.3': 'Nothing happens. On the plains, this is considered a good day.',
  'n.f.mites.1': 'The mites swarm, as mites do, without a plan and without needing one.',
  'n.f.mites.2': 'A needle against a mite. The oldest story on the plains.',
  'n.f.mites.3': 'He fights. Not well, perhaps. But in the right direction.',
  'n.f.mites.4': 'Each strike scatters a little dust. Some of it, conveniently, his to keep.',
  'n.f.mites.5': 'The mites do not hate him. They simply cannot think of anything better to do.',
  'n.f.mites.6': 'Another mite. The plains are generous like that.',
  'n.f.hairball.1': 'A hairball. Mostly hair. The rest is best not discussed.',
  'n.f.hairball.2': 'The hairball rolls, because that is what it is. One cannot blame it. One can avoid it.',
  'n.f.hairball.3': 'The tangle gathers itself. It has done this before. So, increasingly, has he.',
  'n.f.hairball.4': 'Hairballs are slow to anger and quick to roll. A poor combination for everyone.',
  'n.f.low.1': 'He is thinner now. Wisps drift from him like thoughts he cannot keep.',
  'n.f.low.2': 'Much of him is elsewhere now. What remains is the stubborn part.',
  'n.f.low.3': 'A little less dust than before. A little more resolve.',
  'n.f.low.4': 'Fraying. On the plains, fraying is how the story usually ends. Usually.',
  'n.f.heal.1': 'He draws the loose motes back in. Dust is, above all, a collector.',
  'n.f.heal.2': 'Gathering. A quiet art. Interruptions are frowned upon.',
  'n.f.heal.3': 'Fibre by fibre, he becomes more of himself again.',
  'n.f.rest.1': 'The nest is warm and smells faintly of family.',
  'n.f.rest.2': 'He rests. Somewhere, the predator does not.',
  'n.f.rest.3': 'A pause in the nest. The plains will still be there. That is rather the problem.',
  'n.f.hit.1': 'Struck. He loses a little of himself, and keeps the rest out of spite.',
  'n.f.hit.2': 'A setback. Dust is used to those. Dust is mostly made of them.',
  'n.f.hit.3': 'That will leave a mark. On dust, everything does.',
  'n.f.hit.4': 'He is knocked aside, as dust often is. He returns, as dust always does.',
  'n.f.rich.1': 'He gathers the motes. One dust\'s debris is another dust\'s dinner.',
  'n.f.rich.2': 'His gauge is full. He is, for the moment, a very wealthy dust.',
  'n.f.shield.1': 'The thimble. Once a guardian\'s helm, now his wall against the world.',
  'n.f.shield.2': 'He hides behind the thimble. Courage, here, is mostly metal.',
  'n.f.lens.1': 'He carries a lens and a little borrowed sunlight. Ambitious, for dust.',
  'n.f.lens.2': 'Light gathered, light released. The lens remembers the sun so he does not have to.',
  'n.f.cling.1': 'He clings to the cliff by sheer static. And grudge. Mostly static.',
  'n.f.cling.2': 'Charged with static, he crackles faintly. The plains find this unsettling.',
  'n.f.mu.1': 'The predator circles. It is learning. He, to his credit, is also learning.',
  'n.f.mu.2': 'The machine remembers where he stood. He makes a point of standing elsewhere.',
  'n.f.mu.3': 'Heat builds in the machine. Somewhere inside it, something is not happy.',
  'n.f.mu.4': 'Cold order against a warm little mess. An old contest, this.',
  'n.f.mu.5': 'The predator has swept a thousand of his kind. It has not swept this one. Yet.',
  'n.f.mu.6': 'He strikes the great white shell. The predator registers this. Quietly, it seethes.',
  'n.f.mu.7': 'The machine adjusts. So does the dust. Only one of them is enjoying it.',
  'n.f.mu.8': 'Somewhere inside, behind the little window, the family is watching.',
  'n.f.boss.1': 'Size, on the plains, is usually the end of the argument. Usually.',
  'n.f.boss.2': 'He circles. The great tangle circles back. A dance, of sorts. A rough one.',
  'n.f.boss.3': 'Strands fly. Some of them, encouragingly, are not his.',
  'n.f.boss.4': 'Every blow unravels a little more of the beast. It does not seem to mind. Yet.',
  'n.f.warden.1': 'The larvae move as one, though none of them knows the others are there.',
  'n.f.warden.2': 'One hunts him. The others merely happen to be wherever he runs.',
  'n.f.warden.3': 'The pale ones scatter to the corners. Even a hunt needs a rest.',
  'n.f.warden.4': 'The ancient one lifts a slat with the slowness of something that has never missed. It has.',
  // Batch 29: R8's pool and the Safety Pin's (gear) pool. Proposals.
  'n.f.r8.1': 'The laundry mountains shift in their sleep. Every fold a valley, every valley a gamble.',
  'n.f.r8.2': 'A sock lies in the pit, alone. Its partner left long ago. It does not speak of it.',
  'n.f.r8.3': 'The air smells of flowers that never grew here. These mountains are not what they seem.',
  'n.f.r8.4': 'These peaks were not here last season. The giants move whole mountains, and never say why.',
  'n.f.r8.5': 'Deep in the folds, lint gathers in quiet colonies. Distant cousins. They do not visit.',
  'n.f.r8.6': 'A soft peak looms overhead. Soft things, on the plains, are not always kind.',
  'n.f.pin.1': 'The pin was made to hold things together. He uses it for the opposite.',
  'n.f.pin.2': 'He strikes from behind now. The plains have a word for this. It is not a kind one.',
  // Batch 61: field notes for the T2 and T3 rooms (proposals).
  'n.f.r5.1': 'The shelves are layered like old weather. Each stratum, a story no dust will ever finish.',
  'n.f.r5.2': 'Up here the air is dry and smells of paper. The dust find it inspiring, briefly.',
  'n.f.r6.1': 'On the desktop, the sun pools in patches. To stand in one is to be warmly taken apart.',
  'n.f.r6.2': 'The canyons were carved by giants putting things down and never picking them up.',
  'n.f.r9.1': 'The vines tick and crackle. Every dust here learns early not to sit on anything that hums.',
  'n.f.r9.2': 'In the cable nest, the light is blue and brief. It arrives in sparks.',
  'n.f.r10.1': 'At the world\'s edge, light pours in by the acre. A dust could live here forever, briefly.',
  'n.f.r10.2': 'Beyond the glass lies another world. The dust have no word for it, and no plans to visit.',
  'n.f.r11.1': 'The fallen giants stare without blinking. They have been staring since the playing stopped.',
  'n.f.r11.2': 'Everything here is brightly painted, and nothing has moved in years. A kingdom, perfectly kept.',
  'n.f.r12.1': 'Crumpled letters underfoot. Somewhere in here is an apology that was never sent.',
  'n.f.r12.2': 'In the bin, everything has already been thrown away. Which makes it, in a sense, safe.',
  // Batch 95: four more fill lines per T2/T3 room (proposals, decision 146).
  'n.f.r5.3': 'The climb is measured in spines. He has scaled four novels and a dictionary, and read none.',
  'n.f.r5.4': 'Silverfish graze the bindings here. They have eaten more literature than most critics.',
  'n.f.r5.5': 'From the upper shelves, the carpet plains look small. Nothing has looked small to him before.',
  'n.f.r5.6': 'Dust settles thickest on the books nobody opens. Up here, he is among family.',
  'n.f.r6.3': 'A paperclip, abandoned mid-task. The giants leave everything mid-task.',
  'n.f.r6.4': 'The canyon walls are stationery. Somewhere, a giant is looking for this pen. He will not find it.',
  'n.f.r6.5': 'In the afternoon heat, the silverfish keep to the shade. They were doing this before there were desks.',
  'n.f.r6.6': 'One wrong drift, and down he goes. Dust do not die of falling. They just land, disappointed.',
  'n.f.r9.3': 'The cables run everywhere and lead nowhere he can see. Like most infrastructure.',
  'n.f.r9.4': 'A frayed end spits blue. The nest is alive, in the least comforting sense.',
  'n.f.r9.5': 'Static gathers here. His fluff stands on end, which, for a dust, is most of him.',
  'n.f.r9.6': 'Somewhere in these vines, a charger has been warm for three years. No one remembers what it charges.',
  'n.f.r10.3': 'Flies lie belly up along the sunny sill. It is the most peaceful cemetery in the house.',
  'n.f.r10.4': 'Light does not come here in patches. It comes in floods. Even the shade has to queue.',
  'n.f.r10.5': 'A draft slips under the frame. To a dust, weather. To the giants, a cheap window.',
  'n.f.r10.6': 'From here he can see the whole room. The room, as usual, does not look back.',
  'n.f.r11.3': 'A plastic knight lies face down, sword still raised. He lost to nobody in particular.',
  'n.f.r11.4': 'Static fleas nest in a forgotten bear. The bear has not objected to anything in years.',
  'n.f.r11.5': 'The batteries died here long ago. The toys did not notice. Toys rarely do.',
  'n.f.r11.6': 'Each block bears a letter. In the right order, they would spell something. They never are.',
  'n.f.r12.3': 'Pencil shavings, a receipt, half a biscuit. The bin keeps a careful record of the giants\' worst days.',
  'n.f.r12.4': 'The roaches here have survived everything the giants threw at them. Mostly, the giants threw this.',
  'n.f.r12.5': 'A crumpled letter, abandoned after one word. The bin is full of first words.',
  'n.f.r12.6': 'Nothing here is wanted. He walks through it like a lord.',
  'n.f.ast.1': 'He walks. One side, then the other. Somehow it carries him forward. Extraordinary.',
  'n.f.ast.2': 'He turns around. Now he faces the other way. Astonishing.',
  'n.f.ast.3': 'The floor is still there. It was there before. It is there again. Remarkable.',
  'n.f.ast.4': 'He is still dust. After all of this. Still dust. Incredible.',
  'end.prompt': '↑ Stay in the light',
  'end.promptTouch': 'Stick up: Stay in the light',
  'end.walk': 'Walk into the light',
  'end.title': '無塵',
  'end.time': 'Clear time',
  'end.deaths': 'Deaths',
  'end.needleOnly': 'Needle only',
  'end.skip': 'The long way skipped',
  'end.continue': 'Space to continue',
  'end.continueTouch': 'Tap Jump to continue',
  'n.open.imu': 'The dust have a word for this. Imu. It means: I miss you.',
  'mu.start': 'Starting cleaning.',
  'mu.detected': 'Debris detected.',
  'mu.pattern': 'Pattern updated.',
  'mu.collected': 'Debris collected.',
  'mu.dock': 'Returning to dock.',
  'mu.lowbat': 'Low battery. Returning to dock.',
  'mu.edge': 'Edge clean.',
  // Batch 30 (proposals): phase 3 and the clog.
  'mu.maxSuction': 'Max suction.',
  // Batch 45 (proposal): phase 4.
  'mu.spot': 'Spot clean. Purge overdrive.',
  // Batch 51 (proposal): a sentinel sent out.
  'mu.sentinel': 'Deploying sentinels.',
  'mu.clog': 'Obstruction detected. Clearing intake.',
  'mu.recalc': 'Recalculating.',
  'mu.overheat': 'Warning. Motor temperature critical.',
  'mu.habitWall': 'Subject logged. Wall cling frequency: high.',
  'mu.habitDrift': 'Subject logged. Airborne drift: frequent.',
  'mu.habitLens': 'Subject logged. Carries a lens.',
  'mu.habitShield': 'Subject logged. Carries a thimble.',
  'mu.habitPin': 'Subject logged. Carries a pin. Approaches from behind.',
  'mu.habitNeedle': 'Subject logged. Armed: one needle.',
  'mu.hintA': 'Foreign matter detected: den entrance.',
  'mu.hintB': 'Foreign matter detected: carpet, far east.',
  'mu.glimpse': 'Debris pattern logged: carpet route.',
  // The mouse works too (batch 150: left Slash, right Ability), so key hints name both.
  'glyph.slash': 'J or click  Slash',
  'glyph.slashTouch': 'Tap Slash',
  // Gear card on picking up the Lens, and on swapping at a nest (decision 8: item + class).
  'card.lens': 'Lens · Archer',
  'card.shield': 'Thimble Shield · Knight',
  'card.shell': 'Bottle-cap Shell · Knight armor',
  'card.button': 'Shirt Button · Knight trinket',
  'card.penny': 'Dropped Penny · Knight trinket',
  'card.paperclip': 'Paperclip · Knight trinket',
  'card.pin': 'Safety Pin · Rogue · K or right-click steps through',
  'card.pinTouch': 'Safety Pin · Rogue · Ability steps through',
  'card.cloak': 'Tissue Cloak · Rogue armor · every 4th hit misses',
  'card.shaving': 'Pencil Shaving · Rogue trinket · sharper crits',
  'card.watch': 'Watch Gear · Rogue trinket · quicker step-through',
  'card.dryer': 'Dryer Sheet · Rogue trinket · snares slip off',
  // Batch 42 (proposals): the Static Mage.
  'card.wire': 'Copper Wire · Mage · K or right-click blinks up',
  'card.wireTouch': 'Copper Wire · Mage · Ability blinks up',
  'card.robe': 'Wool-sock Robe · Mage armor · a barrier soaks one hit',
  'card.battery': 'Capacitor Battery · Mage trinket · Static fills faster',
  'card.balloon': 'Balloon Scrap · Mage trinket · drift falls slower',
  'card.rubber': 'Rubber Band · Mage trinket · blink goes further',
  // Batch 44 (proposals): the Lens Archer.
  'card.goggles': 'Glass-bead Goggles · Archer armor · the first shot in a room misses you',
  'card.spoon': 'Chrome Spoon · Archer trinket · bolts bounce once',
  'card.glowstar': 'Glow-star Sticker · Archer trinket · a pip glows back in the dark',
  'card.foil': 'Foil Wrapper · Archer trinket · the sun drains less',
  'card.pockets': 'Pockets · 6',
  'gear.title': 'Loadout',
  'gear.weapon': 'Weapon',
  'gear.needle': 'Needle',
  'gear.lens': 'Lens',
  'gear.shield': 'Thimble Shield',
  'gear.shell': 'Bottle-cap Shell',
  'gear.button': 'Shirt Button',
  'gear.penny': 'Dropped Penny',
  'gear.paperclip': 'Paperclip',
  'gear.pin': 'Safety Pin',
  'gear.cloak': 'Tissue Cloak',
  'gear.shaving': 'Pencil Shaving',
  'gear.watch': 'Watch Gear',
  'gear.dryer': 'Dryer Sheet',
  'gear.wire': 'Copper Wire',
  'gear.robe': 'Wool-sock Robe',
  'gear.battery': 'Capacitor Battery',
  'gear.balloon': 'Balloon Scrap',
  'gear.rubber': 'Rubber Band',
  'gear.goggles': 'Glass-bead Goggles',
  'gear.spoon': 'Chrome Spoon',
  'gear.glowstar': 'Glow-star Sticker',
  'gear.foil': 'Foil Wrapper',
  'gear.on': 'on',
  'gear.off': 'off',
  'gear.pockets': 'Pockets',
  'gear.armor': 'Armor',
  // Batch 148 (owner: Esc exits a full-page game in the browser, so it is not advertised).
  'gear.help': '↑↓ choose · Space toggle · J/click close',
  'gear.helpTouch': 'Stick choose · Jump toggle · Slash close',
  'glyph.loadout': '↓ Loadout',
  // Batch 147 (owner 2026-12-18: "how to change weapon? was it even stated?"): resting with a
  // second weapon owned.
  'card.swapHint': 'Change weapon while resting at a lint nest',
  'glyph.swap': 'K or right-click  Swap weapon',
  'glyph.swapTouch': 'Ability: swap weapon',
  'glyph.wall': 'Space against a wall',
  'glyph.wallTouch': 'Jump against a wall',
  'glyph.loadoutTouch': 'Stick down: Loadout',
  'card.cling': 'Static Cling · jump off walls',
  'card.compress': 'Clump Compress · Down + K or right-click',
  'card.compressTouch': 'Clump Compress · Down + Ability',
  // Batch 41 (proposal).
  'card.dash': 'Draft Dash · Space again in the air',
  'card.dashTouch': 'Draft Dash · Jump again in the air',
  'card.needle': 'Needle',
  // First-use glyph for the heavy attack (batch 10).
  'glyph.heavy': 'Hold J or left click',
  'glyph.heavyTouch': 'Hold Slash',
  // First-use glyph for the Lens's backflip shot.
  'glyph.shot': 'K or right-click',
  'glyph.shotTouch': 'Ability',
  // Decision 149: move and jump hints in the cold open, until first used.
  'hint.move': 'A / D  Move',
  'hint.moveTouch': 'Drag left side  Move',
  'hint.jump': 'Space  Jump',
  'hint.jumpTouch': 'Tap Jump',
  // Compress (batch 24): shown in the Compress test room until first used.
  'glyph.compress': 'S + K or right-click  Compress',
  'glyph.compressTouch': 'Stick down + Ability  Compress',
  'glyph.slam': 'In the air: S + K or right-click  Slam',
  'glyph.slamTouch': 'In the air: stick down + Ability  Slam',
  'glyph.drift': 'Hold Space in the air',
  'glyph.driftTouch': 'Hold Jump in the air',
  'glyph.heal': 'Hold L',
  'glyph.healTouch': 'Hold Heal',
  'glyph.rest': '↑ Rest',
  'glyph.restTouch': 'Stick ↑ Rest',
  'glyph.nest': 'Lint nest',
  'glyph.nestRest': '↑ Rest and save',
  'glyph.nestRestTouch': 'Stick ↑ Rest and save',
  // Batch 149: door plates (the room a door leads to; a shut crack; Mu's door's count).
  'door.hub': 'The bedroom floor',
  'door.crack': 'Crack · ',
  'door.crackShut': 'A crack: too narrow without Clump Compress',
  'door.muA': "Mu's door · ",
  'door.muB': ' of 6 power lines cut · Pause shows where',
  // Batch 149: the pause menu's list of Mu's six power lines, with where each one is.
  'goal.title': "Mu's door: power lines cut ",
  'goal.of': ' of 6',
  'goal.done': '✓ ',
  'goal.todo': '○ ',
  'goal.den': 'Vine · The Tangled Den, near its left end.',
  'goal.thicket': 'Vine · The Carpet Thicket, at its far right end, past the big hairball.',
  'goal.canopy': "Root · Under the Great Canopy: the middle door on the hub's upper floor (wall-jump up the table leg; Static Cling comes from the Tangled Den's Matriarch). Past the Mothball Warden.",
  'goal.desk': "Root · The Desktop Canyon, past the Sunbeam Prism. Reach it through Bookshelf Peak, a door high up at the Carpet Thicket's left end.",
  'goal.nest': 'Root · The Cable Nest: the door near the start of the Desktop Canyon.',
  'goal.waste': "Root · The Wastebasket: a crack at the far right of the Cable Nest. Squeeze in with Clump Compress (the Mothball Warden's).",
  // Batch 150: the goal line under the room name.
  'goal.lineA': "Goal: cut Mu's power lines · ",
  'goal.lineB': ' of 6 cut · Pause shows where',
  'goal.open': "Goal: Mu's door is open, at the right end of the hub's upper floor",
  // Mu beaten, the ending not seen yet: the family waits in Mu's room.
  'goal.family': "Goal: go back to your family, in the light past Mu's door",
  // Batch 150: an uncut power line's plate when he is near it.
  'glyph.line': 'Power line · J or click to cut',
  'glyph.lineTouch': 'Power line · Slash to cut',
  // Batch 150: the boss bar's names.
  'boss.elite': 'The Hairball Elite',
  'boss.matriarch': 'The Tangled Matriarch',
  'boss.warden': 'The Mothball Warden',
  'boss.prism': 'The Sunbeam Prism',
  'test.mu': 'Pattern updated.',
  'test.narrator': 'Here we observe the dust, at rest.',
} as const;

export type StringKey = keyof typeof STRINGS;

export function str(key: StringKey): string {
  return STRINGS[key];
}
