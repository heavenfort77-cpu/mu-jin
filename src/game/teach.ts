import type { StringKey } from '../config';

// Batch 124 (owner 2026-12-14 15:09): every skill and every tell is taught or hinted by the
// narrator, like a documentary. One entry per Mu tell (MuMove names) and per player skill
// (Player method names); the value is the narrator line or lines that teach or hint it.
// tests/unit/teach.test.ts fails when a new Mu move or player skill has no entry here.
export const TEACH: Readonly<Record<string, readonly StringKey[]>> = {
  // Mu's tells and windows.
  'mu.DashTell': ['n.mu.hint.ride'],
  'mu.EdgeTell': ['n.mu.phase2'],
  'mu.SuckTell': ['n.mu.phase3'],
  // Batch 130: the deck buck (a Spot Clean in any phase) has its own hint.
  'mu.SpotTell': ['n.mu.phase4', 'n.mu.hint.buck'],
  'mu.Dock': ['n.mu.dock', 'n.mu.hint.dock', 'n.mu.prey.crown'],
  'mu.Clog': ['n.mu.clog'],
  'mu.FlickTell': ['n.mu.hint.flick'],
  // Batch 133: riding a boss's air (the air rule, batch 132).
  'air.warden': ['n.ride.warden'],
  'air.prism': ['n.ride.prism'],
  'air.roach': ['n.ride.roach'],
  // Player skills.
  'player.startSlash': ['n.tut.slash', 'n.tut.combo'],
  'player.stepCharge': ['n.tut.heavy'],
  'player.stepDrift': ['n.tut.drift'],
  'player.stepJump': ['n.tut.dash', 'n.open.jump'],
  'player.stepCling': ['n.walljump'],
  'player.stepCompress': ['n.tut.compress'],
  'player.stepThrough': ['n.tut.step'],
  'player.stepStep': ['n.tut.step'],
  'player.stepFlurry': ['n.tut.flurry'],
  'player.blink': ['n.tut.blink'],
  'player.stepArc': ['n.tut.chain'],
  'player.backflip': ['n.tut.flip'],
  'player.stepBeam': ['n.tut.beam'],

  'player.stepHeal': ['n.seq.heal.setup.1'],
  'player.shieldCharge': ['n.tut.charge'],
  'player.slamLand': ['n.tut.slam'],
  'player.stepStatic': ['n.tut.static'],
};

// Known gaps from the batch 124 audit: no narrator line teaches these yet. Each needs an
// owner-approved line; the test fails once a gap gets an entry above and stays listed here.
// Batch 125: all four got lines; the list stays for the next gap found.
export const TEACH_GAPS: readonly string[] = [];

// Player methods that are not skills: plumbing called by the skills above, and the warm-air
// updraft (a place in the world, not a button; n.skip.duct and the room lines show it).
export const NOT_SKILLS: readonly string[] = [
  'unfold', 'touchWall', 'inUpdraft', 'swing', 'fireBolt', 'die', 'moveX', 'moveY', 'markSafe',
];

// Mu moves that are not tells or windows (the move itself follows its tell, or no player
// action answers it).
export const NOT_TELLS: readonly string[] = [
  'Off', 'Intro', 'Idle', 'Dash', 'Bump', 'EdgeDrive', 'Edge', 'Overheat', 'Suck', 'Spot',
];
