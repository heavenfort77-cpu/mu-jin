// 無塵 Mu-jin: the one CONFIG block.
// Every speed, colour, timing and player-facing string lives here.
// Owner decisions are noted beside the value they set, with their date.

export const CONFIG = {
  view: {
    // Logical width of the game view in px (GDD 13: desktop master 960x540).
    width: 960,
    // Logical height of the game view in px.
    height: 540,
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
  },

  speech: {
    // Narrator lines at most one per this many seconds (decision 119).
    narratorMinGapS: 15,
    // A waiting narrator line is dropped after this many seconds (decision 120).
    narratorStaleS: 6,
    // A waiting Mu line is dropped after this many seconds.
    muStaleS: 4,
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
  },

  audio: {
    // Master gain at full intensity.
    masterGain: 0.8,
    // Voice bus gain (recorded narrator clips).
    voiceGain: 0.9,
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
    // Mu body width, px (prototype; MU_SCALE 2 art later).
    muW: 190,
    // Mu body height, px. Flat like a real robot vacuum (about 0.27 of its width); 52 lets a
    // jump clear a dash with about 20 px to spare (64 needed frame-perfect timing, 2026-12-12).
    muH: 52,
    // Mu drive speed when entering and leaving, px per step.
    muDriveSpeed: 3,
    // Mu sweep dash speed, px per step.
    muDashSpeed: 11,
    // Tell before each sweep dash, s (fairness rule: at least 0.4 s; GDD 9).
    dashTellS: 0.9,
    // LiDAR scan time before the tag pin locks, s.
    scanS: 1.6,
    // Knockback when Mu bumps the dustball, px per step (cannot lose: no damage, decision 106).
    bumpVel: 9,
    // When Mu is only driving (not dashing), a bump tosses the dustball back over it:
    // horizontal speed away from Mu's travel, px per step (stops a stun-lock, 2026-12-12).
    tossVx: 5,
    // Toss launch speed upward, px per step (must clear muH).
    tossVy: -11,
    // Heat-map bin width for Mu's learning, px.
    heatBinPx: 48,
    // Seconds of play before Mu rolls in.
    muArriveS: 13,
    // Pause after each beat before the next, s.
    beatGapS: 1.2,
    // Suction time while the family is pulled in, s.
    suckS: 2.2,
    // Fade-in at the start, s.
    fadeInS: 1.5,
    // Colours (box prototype, not final art).
    colBack: '#2b211b',
    colWarm: 'rgba(255,190,110,0.16)',
    colFloor: '#4a3a2e',
    colRadiator: '#6f6a64',
    colDust: '#d9cbb6',
    colFamily: '#bfae96',
    colMu: '#eef0f2',
    colMuTurret: '#c9ced4',
    colScan: 'rgba(255,40,40,0.75)',
    colPin: '#ff3b30',
    colDoor: '#191410',
    colPlug: '#d8d2c8',
    colCord: '#8a7f72',
    // Fade-in colour.
    colFade: '#000000',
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
  'boot.loading': 'Loading…',
  'boot.turnPhone': 'Turn your phone sideways',
  'save.failed': 'Saving is off in this browser. Use the save code in the pause menu.',
  'save.codeBad': 'That save code does not work.',
  'save.codeLoaded': 'Save code loaded.',
  'save.copied': 'Save code copied.',
  'pause.title': 'Paused',
  'pause.resume': 'Resume',
  'pause.copyCode': 'Copy save code',
  'pause.loadCode': 'Load save code',
  'pause.voice': 'Voice',
  'pause.on': 'on',
  'pause.off': 'off',
  'error.title': 'Something broke. The game keeps running; reload if it stays stuck.',
  'n.open.home': 'Beneath the great iron ridge, a family of dust settles in for the night. Nothing is happening. It is perfect.',
  'n.open.predator': 'The apex predator of the plains. It does not hunt. It simply tidies.',
  'n.open.imu': 'The dust have a word for this. Imu. It means: I miss you.',
  'mu.start': 'Starting cleaning.',
  'mu.detected': 'Debris detected.',
  'mu.pattern': 'Pattern updated.',
  'mu.collected': 'Debris collected.',
  'mu.dock': 'Returning to dock.',
  'test.mu': 'Pattern updated.',
  'test.narrator': 'Here we observe the dust, at rest.',
} as const;

export type StringKey = keyof typeof STRINGS;

export function str(key: StringKey): string {
  return STRINGS[key];
}
