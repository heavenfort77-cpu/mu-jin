// T0 room layouts, box prototype (shapes only). Batch 6 laid out the hub and R1; batch 13
// adds the T0 loop (GDD 7): doors walked into with Up, the hub's upper floor and Mu's
// door, the radiator's warm air (the expert drift skip), the one-way shortcut plug, R1's
// canopy and its burrow to R3, and the Tangled Den. Every T0 room is one screen tall
// (stated, not asked). Rects are x, y, w, h in room px. y grows downward.

import { CONFIG } from '../config';
import type { StringKey } from '../config';
import { Gain } from './gains';

export const RoomId = { Hub: 0, R1: 1, R3: 2, R7: 3, R4: 4, R8: 5, R5: 6, R6: 7, R9: 8, R10: 9, R11: 10, R12: 11 } as const;
export type RoomIdT = (typeof RoomId)[keyof typeof RoomId];

export interface Glyph {
  x: number;
  y: number;
  key: StringKey;
  touchKey: StringKey;
  // Which first use hides it: 0 slash, 1 drift, 2 heal, 3 rest.
  use: number;
}

export interface RoomDef {
  id: RoomIdT;
  w: number;
  h: number;
  floorY: number;
  // Flat x, y, w, h groups.
  solids: Float32Array;
  hazards: Float32Array;
  // Mite start x positions (they stand on the floor).
  mites: Float32Array;
  // Batch 39: Silverfish spawn x on the floor (T2 rooms; absent elsewhere).
  silverfish?: Float32Array;
  // Batch 47: Static Fleas, (x, y) pairs (each sits on the solid top at y).
  fleas?: Float32Array;
  // Batch 48: Roach Sentinels' start x on the floor.
  roaches?: Float32Array;
  // Batch 55: a duct grille entered by touching it in the air: x, y, w, h, target room,
  // target x, target feet y (hub only: the skip to Mu).
  vent?: Float32Array;
  // Batch 53: one of Mu's power cords, hanging from the ceiling to y at x (a slash cuts it),
  // and the gain that records the cut. Absent: no cord.
  cordX?: number;
  cordY?: number;
  cordGain?: number;
  // Tangled Hairballs' start x on the floor (batch 8b).
  hairballs: Float32Array;
  // Sunbeams as x, width pairs (floor to ceiling): drain Dust, charge the Lens's pips.
  sunbeams: Float32Array;
  // Lint nest centre x, or -1: rest, save and respawn spot (decision 133).
  nestX: number;
  // Room through the left and right edges, or -1.
  exitL: number;
  exitR: number;
  glyphs: Glyph[];
  // Hub only: draw the radiator, Mu's door and plugs.
  hubArt: boolean;
  // The Hairball Elite's arena (batch 9): gate x (-1 none), the gate's index in solids
  // (its x is moved away while open), the Elite's start x and cable B's x.
  arenaX: number;
  gateSolid: number;
  eliteX: number;
  cableX: number;
  // Doors, 8 floats each: x, y, w, h, target room, target x, target feet y, lock
  // (DOOR_OPEN; DOOR_CABLES needs both cables cut; DOOR_UNBUILT not walkable yet;
  // DOOR_CRACK a crack only a Compress pellet squeezes into, entered without Up;
  // DOOR_CRACK_CABLES the same, also needing both cables cut).
  doors: Float32Array;
  // Warm air, x, y, w, h groups: a drift inside rises (decision 95).
  updrafts: Float32Array;
  // Leading solids the room's own art draws (the world skips them).
  artSolids: number;
  // Cobwebs (batch 24): indices into solids that a Compress slam landing on them breaks.
  // Broken webs stay broken until the room is entered again.
  webs: Int16Array;
  // The one-way shortcut plug: its index in solids (-1 none) and the gain that opens it.
  plugSolid: number;
  plugGain: number;
  // The plug's x as laid out (rooms are shared objects: a new run closes it again).
  plugX: number;
  // Cable A at the Den's mouth (x on the floor it hangs to, and that floor's y), or -1.
  cableAX: number;
  cableAY: number;
  // The Matriarch's arena (batch 14): gate x (-1 none) and her start x.
  denX: number;
  bossX: number;
  // Carpet floor: running on it charges Static (GDD 5).
  carpet: boolean;
  // Items lying here, 3 floats each: x, feet y, gain id (Knight pieces, batch 15).
  items: Float32Array;
  // Dust caches on optional detours (decision 94), 3 floats each: x, feet y, gain id.
  caches: Float32Array;
  // Moving dust traps (batch 19, decision 142), 2 floats each: x on the floor, kind
  // (traps.ts: 0 vent, 1 tape snap). Static traps (sticky-tape strips) are the hazards.
  traps: Float32Array;
  // The Mu fight (batch 16): gate x (-1 none), Mu's top platform index in solids, dock x.
  muGateX: number;
  muTopSolid: number;
  dockX: number;
  // R4's boss set (batch 20): gate x (-1 none); its index in solids is gateSolid.
  wardenX: number;
  // Batch 41: the Sunbeam Prism's gate x (R6; absent elsewhere), the arena's far wall (index
  // in solids, opened when it shatters) and that wall's shut x (solids are moved in play).
  prismX?: number;
  prismExitSolid?: number;
  prismExitX?: number;
}

export const DOOR_OPEN = 0;
export const DOOR_CABLES = 1;
export const DOOR_UNBUILT = 2;
// Batch 28: cracks (GDD 7: Compress shrinks through cracks; T1 adds the crack route into R7).
export const DOOR_CRACK = 3;
export const DOOR_CRACK_CABLES = 4;

export function isCrack(lock: number): boolean {
  return lock === DOOR_CRACK || lock === DOOR_CRACK_CABLES;
}

const W = CONFIG.view.width;
const H = CONFIG.view.height;
const FLOOR = H - CONFIG.coldOpen.floorPx;
const HUB_W = W * CONFIG.coldOpen.roomScreensX;
// The hub's upper floor (GDD 7: the Den's climb comes out here; Mu's door stands on it).
export const HUB_UPPER_Y = 230;
// Batch 55: the warm-air chain (CONFIG.skip): column i's centre x and its top and bottom y.
const SK = CONFIG.skip;
export function skipColX(i: number): number {
  return SK.x0 + (i % 2 === 1 ? SK.dx : 0);
}
export function skipColBottom(i: number): number {
  return H - CONFIG.coldOpen.floorPx - i * (SK.colH - SK.overlap);
}
function skipColumns(): Float32Array {
  const u = new Float32Array(SK.cols * 4);
  for (let i = 0; i < SK.cols; i++) {
    u[i * 4] = skipColX(i) - SK.colW / 2;
    u[i * 4 + 1] = skipColBottom(i) - SK.colH;
    u[i * 4 + 2] = SK.colW;
    u[i * 4 + 3] = SK.colH;
  }
  return u;
}
// The duct grille over the last column: x, y, w, h, then R7 and where he lands there.
function skipVent(): Float32Array {
  const x = skipColX(SK.cols - 1);
  return Float32Array.of(x - SK.ventHalfW, 0, SK.ventHalfW * 2, SK.ventH, RoomId.R7, 75, H - CONFIG.coldOpen.floorPx);
}
// The hub's door to R4 (batch 26), on the upper floor between the plug and Mu's door.
const R4_HUB_DOOR_X = 1250;
const R3_MOUTH_Y = 230;
// Cracks (batch 28): one is a slit this tall at floor level, this wide.
const CRACK_H = CONFIG.crack.h;
const CRACK_W = CONFIG.crack.w;
// The hub's crack into R7 (T1): in the baseboard under Mu's door, on the ground floor.
const HUB_CRACK_X = 1690;
// R7's crack back to the hub, in the antechamber left of the nest.
const R7_CRACK_X = 160;
// R4's crack into the Laundry Pile (GDD 7 assumption: R4 ↔ R8 by Compress), in the crawl.
const R4_CRACK_X = W + 880;
// R8's crack back into R4, at its left end.
const R8_CRACK_X = 40;

// Hub (R2). The first screen is the cold open's stage and keeps its look: its only new
// solid is the radiator's body, which the art already draws. Screen 2 holds the T0 loop:
// a table leg to wall-jump up, the upper floor with the shortcut plug, the gap in the
// skirting to the Den's climb, and Mu's dock door (decisions 87, 89, 95, 98).
export const HUB: RoomDef = {
  id: RoomId.Hub,
  w: HUB_W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(
    0, FLOOR, HUB_W, H - FLOOR,
    70, FLOOR - 320, 290, 230,
    960, HUB_UPPER_Y, 80, 20,
    1040, HUB_UPPER_Y, 60, 20,
    1100, HUB_UPPER_Y, HUB_W - 1100, 20,
    960, HUB_UPPER_Y + 20, 20, 150,
    1900, 100, 20, HUB_UPPER_Y - 100,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(),
  hairballs: Float32Array.of(),
  sunbeams: Float32Array.of(),
  // Under the radiator, where the family slept.
  nestX: 230,
  exitL: -1,
  exitR: RoomId.R1,
  glyphs: [{ x: 230, y: FLOOR - 70, key: 'glyph.rest', touchKey: 'glyph.restTouch', use: 3 }],
  hubArt: true,
  arenaX: -1,
  gateSolid: -1,
  eliteX: -1,
  cableX: -1,
  doors: Float32Array.of(
    // Mu's dock door (the art's door at roomW - 220): open once both cables are cut.
    HUB_W - 205, HUB_UPPER_Y - 100, 120, 100, RoomId.R7, 75, FLOOR, DOOR_CABLES,
    // The gap in the skirting: the top of the Den's climb.
    1850, HUB_UPPER_Y - 80, 44, 80, RoomId.R3, 1880, 100, DOOR_OPEN,
    // Under the bed (T1, batch 26): the way into R4, on the upper floor (wall-jump).
    R4_HUB_DOOR_X, HUB_UPPER_Y - 80, 44, 80, RoomId.R4, 86, FLOOR, DOOR_OPEN,
    // The crack route into R7 (T1, batch 28): a pellet squeezes through the baseboard. It
    // keeps Mu's lock: both cables cut (studio assumption, so T0's two goals still hold).
    HUB_CRACK_X, FLOOR - CRACK_H, CRACK_W, CRACK_H, RoomId.R7, R7_CRACK_X + CRACK_W / 2, FLOOR, DOOR_CRACK_CABLES,
  ),
  // In front of the radiator: warm air rising to the ceiling; drifting in it rises. Batch 55:
  // a chain of thin columns up to the duct grille (the one skip to Mu, decision 151).
  updrafts: skipColumns(),
  vent: skipVent(),
  artSolids: 2,
  webs: Int16Array.of(),
  plugSolid: 3,
  plugGain: 1,
  plugX: 1040,
  cableAX: -1,
  cableAY: 0,
  denX: -1,
  bossX: -1,
  // The hub's upper floor, at its far end past the shortcut (a heal's worth).
  caches: Float32Array.of(975, HUB_UPPER_Y, Gain.CacheHub),
  traps: Float32Array.of(),
  muGateX: -1,
  muTopSolid: -1,
  dockX: -1,
  wardenX: -1,
  carpet: false,
  // On the radiator's top: two Knight trinkets (the hub's revisit spot, decision 86).
  items: Float32Array.of(180, FLOOR - 320, Gain.Penny, 280, FLOOR - 320, Gain.Paperclip),
};

// R1 Carpet Thicket stand-in, 4 screens wide: two mite packs, a Hairball, two sticky-tape
// strips (were toy-brick beds; decision 142: traps get rid of dust) that ask for a drift (wider than a plain jump's 130 px), a raised block and a high ledge;
// then a lint nest outside the gate of the Hairball Elite's arena, the last screen, with
// cable B on its back wall (batch 9; the third mite pack made way for the arena).
const R1W = W * 4;
// Batch 49: the toy box's lid (R1 → R11 keyhole).
export const R1_LID_X = 2480;
export const R1_LID_Y = FLOOR - 210;
const ARENA_X = 3040;
// Where the gate sits while open: far outside the room, so nothing collides with it.
export const GATE_OPEN_X = -10000;
export const R1: RoomDef = {
  id: RoomId.R1,
  w: R1W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(
    0, FLOOR, R1W, H - FLOOR,
    1000, FLOOR - 80, 200, 80,
    1780, FLOOR - 80, 120, 80,
    1960, FLOOR - 150, 220, 22,
    GATE_OPEN_X, 0, CONFIG.eliteArena.gateW, FLOOR,
    // The canopy (batch 13): a high shelf of frayed loops on a hanging fibre wall; only
    // wall-jump reaches it (the revisit spot for Knight gear, decision 86).
    560, 170, 200, 16,
    760, 170, 22, 230,
    // Batch 49: the toy box's lid edge, 60 px above the cache ledge and 300 px past its end:
    // only Draft Dash reaches it; its keyhole takes a pellet (R1 → R11, GDD 7).
    R1_LID_X, R1_LID_Y, 120, 12,
    // Batch 132 (owner 11:25: platforms in every big-boss arena, none a permanent safe spot):
    // two building-block edges in the Elite's arena, above a jump (90 px); its roll's bow
    // wave carries a drifting dustball up to them (proposal heights).
    ARENA_X + 220, FLOOR - 140, 120, 14,
    ARENA_X + 520, FLOOR - 140, 120, 14,
  ),
  hazards: Float32Array.of(
    1350, FLOOR - 18, 220, 18,
    // Batch 137 (owner playtest 22:21): 280 wide left a 95 px drift window; 200 gives 175.
    2600, FLOOR - 18, 200, 18,
  ),
  mites: Float32Array.of(
    470, 540, 610, 680,
    2240, 2320, 2400, 2480, 2540,
  ),
  // One bruiser on the open floor between the block and the second bed (proposal).
  hairballs: Float32Array.of(2050),
  // Two sunbeams (GDD 7: R1 has sunbeams): one early, one in the Elite's arena (proposal).
  sunbeams: Float32Array.of(760, 80, 3300, 80),
  nestX: 2960,
  exitL: RoomId.Hub,
  exitR: -1,
  glyphs: [
    { x: 330, y: FLOOR - 90, key: 'glyph.slash', touchKey: 'glyph.slashTouch', use: 0 },
    { x: 1290, y: FLOOR - 120, key: 'glyph.drift', touchKey: 'glyph.driftTouch', use: 1 },
  ],
  hubArt: false,
  arenaX: ARENA_X,
  gateSolid: 4,
  eliteX: 3500,
  cableX: 3790,
  doors: Float32Array.of(
    // A burrow under the frayed loops into the Den (R1 → R3, GDD 7).
    2150, FLOOR - 70, 60, 70, RoomId.R3, 90, R3_MOUTH_Y, DOOR_OPEN,
    // Batch 40: a gap behind the canopy's loops into the bookshelf (R1 → R5 by wall-jump, GDD 7).
    580, 170 - 70, 50, 70, RoomId.R5, 120, FLOOR, DOOR_OPEN,
    // Batch 49: the toy box's keyhole on the lid (a pellet squeezes in; R1 → R11).
    R1_LID_X + 60 - CRACK_W / 2, R1_LID_Y - CRACK_H, CRACK_W, CRACK_H, RoomId.R11, 120, FLOOR, DOOR_CRACK,
  ),
  updrafts: Float32Array.of(),
  artSolids: 0,
  webs: Int16Array.of(),
  plugSolid: -1,
  plugGain: -1,
  plugX: 0,
  cableAX: -1,
  cableAY: 0,
  denX: -1,
  bossX: -1,
  // On the high ledge past the block (a jump from the block; the canopy in view).
  caches: Float32Array.of(2120, FLOOR - 150, Gain.CacheR1),
  // A vent past the first sunbeam, and a tape snap under the high ledge, clear of the drift
  // landing after the first strip (proposals).
  // Batch 137: the vent 890 -> 930, so its pull clears the hanging fibre wall's run-up.
  traps: Float32Array.of(930, 0, 2110, 1),
  muGateX: -1,
  muTopSolid: -1,
  dockX: -1,
  wardenX: -1,
  carpet: true,
  // On the canopy: the Bottle-cap Shell and a trinket (R1's revisit spot, decision 86).
  items: Float32Array.of(600, 170, Gain.Shell, 720, 170, Gain.Button),
};

// R3 Tangled Den, 2 screens: the mouth (a raised shelf joined to R1, cable A on it), a
// drop into the den that only wall-jump climbs back, a mite pack, a lint nest, the
// Matriarch's arena (batch 14), and its right wall: the climb to the hub's upper floor
// (decisions 72, 87, 91). The mouth stays reachable without wall-jump, so the expert line
// cuts cable A and walks back out (decision 104).
const R3W = W * 2;
export const R3: RoomDef = {
  id: RoomId.R3,
  w: R3W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(
    0, FLOOR, R3W, H - FLOOR,
    0, R3_MOUTH_Y, 500, FLOOR - R3_MOUTH_Y,
    R3W - 80, 100, 80, FLOOR - 100,
    GATE_OPEN_X, 0, CONFIG.eliteArena.gateW, FLOOR,
    // A high shelf near the climb wall, 100 px clear of it so it never blocks the climb (a
    // wall-jump springs 40 px out; the Den's detour, decision 94).
    1600, 300, 140, 14,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(560, 610, 660),
  hairballs: Float32Array.of(),
  // GDD 7: R3 has a sunbeam (in the arena, proposal).
  sunbeams: Float32Array.of(1360, 80),
  nestX: 800,
  exitL: -1,
  exitR: -1,
  glyphs: [],
  hubArt: false,
  arenaX: -1,
  gateSolid: 3,
  eliteX: -1,
  cableX: -1,
  doors: Float32Array.of(
    // Back up the burrow to R1.
    30, R3_MOUTH_Y - 70, 60, 70, RoomId.R1, 2180, FLOOR, DOOR_OPEN,
    // Top of the climb: the gap into the hub's upper floor.
    R3W - 70, 30, 60, 70, RoomId.Hub, 1870, HUB_UPPER_Y, DOOR_OPEN,
  ),
  updrafts: Float32Array.of(),
  artSolids: 0,
  webs: Int16Array.of(),
  plugSolid: -1,
  plugGain: -1,
  plugX: 0,
  cableAX: 420,
  cableAY: R3_MOUTH_Y,
  denX: 1000,
  bossX: 1500,
  carpet: true,
  items: Float32Array.of(),
  // On a high shelf in the arena (wall-jump, after the Matriarch).
  caches: Float32Array.of(1660, 300, Gain.CacheR3),
  // A tape snap on the den floor below the drop, before the nest (proposal).
  traps: Float32Array.of(620, 1),
  muGateX: -1,
  muTopSolid: -1,
  dockX: -1,
  wardenX: -1,
};

// R7 Baseboard Altar, 2 screens: an antechamber with a lint nest (a nest outside every boss
// door), then Mu's arena behind a gate; the dock at its far end. Mu's swept floor is no
// carpet (no Static from running; GDD 8 void tiles come later).
// Batch 115 (owner 2026-12-14, Mu as the true Goliath): three screens. Mu drives between the
// gate and the table leg at the far end (CONFIG.mu.legPx).
const R7W = W * 3;
const R7_GATE_X = 640;
const R7_LEG_W = CONFIG.mu.legPx;
// The rail and cables: 320 px up (Mu's turret top is 310 up), a jump from Mu's deck.
const R7_LEDGE_Y = FLOOR - CONFIG.mu.highPx;
const R7_RAIL_W = 220;
const R7_CABLE_W = 170;
const R7_CABLE_0 = 860;
const R7_CABLE_A = 1500;
const R7_CABLE_B = 2120;
// Mu's top deck: the lid between its rounded ends (the style test's corner radius at size).
export const MU_DECK_W = CONFIG.coldOpen.muW - 2 * CONFIG.mu.cornerPx;
export const R7: RoomDef = {
  id: RoomId.R7,
  w: R7W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(
    0, FLOOR, R7W, H - FLOOR,
    GATE_OPEN_X, 0, CONFIG.eliteArena.gateW, FLOOR,
    // Mu's top deck and its two bumper lips: thin platforms that move with Mu (placed each
    // step by the fight; the deck reaches the turret).
    GATE_OPEN_X, 0, MU_DECK_W, 8,
    GATE_OPEN_X, 0, CONFIG.coldOpen.lipW, 8,
    GATE_OPEN_X, 0, CONFIG.coldOpen.lipW, 8,
    // Batch 115 (the Goliath fight): three hanging cables and the table leg (the right wall,
    // Mu docks against it) with its rail, all at a height Mu's turret passes under.
    R7_CABLE_0, R7_LEDGE_Y, R7_CABLE_W, 10,
    R7_CABLE_A, R7_LEDGE_Y, R7_CABLE_W, 10,
    R7_CABLE_B, R7_LEDGE_Y, R7_CABLE_W, 10,
    R7W - R7_LEG_W, 0, R7_LEG_W, FLOOR,
    R7W - R7_LEG_W - R7_RAIL_W, R7_LEDGE_Y, R7_RAIL_W, 12,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(),
  hairballs: Float32Array.of(),
  sunbeams: Float32Array.of(),
  nestX: 300,
  exitL: -1,
  exitR: -1,
  glyphs: [],
  hubArt: false,
  arenaX: -1,
  gateSolid: 1,
  eliteX: -1,
  cableX: -1,
  doors: Float32Array.of(
    // Back out through Mu's door to the hub's upper floor.
    40, FLOOR - 100, 70, 100, RoomId.Hub, HUB_W - 145, HUB_UPPER_Y, DOOR_OPEN,
    // The crack back to the hub's ground floor (batch 28).
    R7_CRACK_X, FLOOR - CRACK_H, CRACK_W, CRACK_H, RoomId.Hub, HUB_CRACK_X + CRACK_W / 2, FLOOR, DOOR_CRACK,
  ),
  updrafts: Float32Array.of(),
  artSolids: 0,
  webs: Int16Array.of(),
  plugSolid: -1,
  plugGain: -1,
  plugX: 0,
  cableAX: -1,
  cableAY: 0,
  denX: -1,
  bossX: -1,
  carpet: false,
  items: Float32Array.of(),
  caches: Float32Array.of(),
  traps: Float32Array.of(),
  muGateX: R7_GATE_X,
  muTopSolid: 2,
  // Docked at the far end of its lane (the bumper lip against the table leg).
  dockX: R7W - CONFIG.mu.legPx - CONFIG.coldOpen.lipW - CONFIG.coldOpen.muW / 2,
  wardenX: -1,
};

// R4 Under-Bed Abyss (T1), box prototype of the Warden's arena only (batch 20, decision
// 143): screen 1 holds the lint nest, screen 2 the arena behind a gate, with two low
// bed-slat stubs to stand on. Batch 26 makes it a room: a door on the hub's upper floor
// (reached by wall-jump, decisions 2 and 32), three screens: 1 the way in, the nest, a crack
// of light and a cobweb over a pit (a Compress secret: slam through for a Dust cache); 2 the
// dark crawl (slat stubs, mites, a hairball, a tape snap, a crack of light); 3 the arena.
// Darkness waits for its art sample (studio rule 4). Layout values are proposals.
const R4W = W * 3;
// The cobweb pit on screen 1 (batch 26): x, width, depth below the floor.
const R4_PIT_X = 700;
const R4_PIT_W = 120;
const R4_PIT_D = 50;
export const R4: RoomDef = {
  id: RoomId.R4,
  // Batch 53: Mu's power cord here (proposal: past the Warden, arena end).
  cordX: R4W - 100,
  cordY: FLOOR,
  cordGain: Gain.CordR4,
  w: R4W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(
    0, FLOOR, R4_PIT_X, H - FLOOR,
    GATE_OPEN_X, 0, CONFIG.eliteArena.gateW, FLOOR,
    2 * W + 230, FLOOR - 75, 120, 12,
    2 * W + 610, FLOOR - 75, 120, 12,
    R4_PIT_X + R4_PIT_W, FLOOR, R4W - R4_PIT_X - R4_PIT_W, H - FLOOR,
    R4_PIT_X, FLOOR + R4_PIT_D, R4_PIT_W, H - FLOOR - R4_PIT_D,
    // Solid 6: the cobweb lid over the pit, flush with the floor.
    R4_PIT_X, FLOOR, R4_PIT_W, 8,
    W + 190, FLOOR - 75, 120, 12,
    W + 640, FLOOR - 90, 120, 12,
    // Batch 132 (owner 11:25): a high slat end between the arena's two low ledges, above a
    // jump from either; the slat crash's air carries a drifting dustball up (proposal).
    2 * W + 410, FLOOR - 190, 120, 12,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(W + 140, W + 760),
  hairballs: Float32Array.of(W + 440),
  // Cracks of light (decision 20): one by the nest, one in the crawl.
  sunbeams: Float32Array.of(520, 70, W + 360, 60),
  nestX: 300,
  exitL: -1,
  exitR: -1,
  glyphs: [],
  hubArt: false,
  arenaX: -1,
  gateSolid: 1,
  eliteX: -1,
  cableX: -1,
  doors: Float32Array.of(
    // Back up to the hub's upper floor.
    20, FLOOR - 80, 44, 80, RoomId.Hub, R4_HUB_DOOR_X + 22, HUB_UPPER_Y, DOOR_OPEN,
    // A crack in the crawl into the Laundry Pile (batch 28).
    R4_CRACK_X, FLOOR - CRACK_H, CRACK_W, CRACK_H, RoomId.R8, R8_CRACK_X + CRACK_W / 2 + 60, FLOOR, DOOR_CRACK,
  ),
  updrafts: Float32Array.of(),
  artSolids: 0,
  webs: Int16Array.of(6),
  plugSolid: -1,
  plugGain: -1,
  plugX: 0,
  cableAX: -1,
  cableAY: FLOOR,
  denX: -1,
  bossX: -1,
  carpet: false,
  items: Float32Array.of(),
  caches: Float32Array.of(R4_PIT_X + R4_PIT_W / 2, FLOOR + R4_PIT_D, Gain.CacheR4),
  traps: Float32Array.of(W + 520, 1),
  muGateX: -1,
  muTopSolid: -1,
  dockX: -1,
  wardenX: 2 * W,
};

// R8 Laundry Pile (T1, batch 28; GDD 7: the Rogue set, Compress squeezes between folds),
// reached from R4's crawl by a crack. Three screens, box prototype; layout values are
// proposals. 1: the crack back to R4, a lint nest, a fold with an 18 px gap under it (a
// pellet's tunnel) holding the Tissue Cloak. 2: a stack of folds to climb (the Pencil
// Shaving on top), two mites, a hairball, and a cobweb over a sock pit (the Watch Gear:
// slam through). 3: a fold wall reaching to an 18 px gap at the floor, a tape snap past it,
// and the Dryer Sheet at the far end.
const R8W = W * 3;
const R8_TUNNEL_X = 520;
const R8_TUNNEL_W = 360;
const R8_PIT_X = 1720;
const R8_PIT_W = 110;
const R8_PIT_D = 50;
const R8_WALL_X = 2200;
const R8_WALL_W = 200;
export const R8: RoomDef = {
  id: RoomId.R8,
  w: R8W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(
    0, FLOOR, R8_PIT_X, H - FLOOR,
    R8_PIT_X + R8_PIT_W, FLOOR, R8W - R8_PIT_X - R8_PIT_W, H - FLOOR,
    R8_PIT_X, FLOOR + R8_PIT_D, R8_PIT_W, H - FLOOR - R8_PIT_D,
    // Solid 3: the cobweb lid over the sock pit, flush with the floor.
    R8_PIT_X, FLOOR, R8_PIT_W, 8,
    // The fold over the tunnel (screen 1): its underside leaves CRACK_H for a pellet.
    R8_TUNNEL_X, FLOOR - 120, R8_TUNNEL_W, 120 - CRACK_H,
    // The stack of folds (screen 2), 70 px apart (a plain jump rises about 90 px).
    1080, FLOOR - 70, 170, 14,
    1290, FLOOR - 140, 170, 14,
    1500, FLOOR - 210, 180, 14,
    // The fold wall (screen 3), ceiling to CRACK_H above the floor.
    R8_WALL_X, 0, R8_WALL_W, FLOOR - CRACK_H,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(W + 180, W + 620),
  hairballs: Float32Array.of(W + 420),
  sunbeams: Float32Array.of(),
  nestX: 300,
  exitL: -1,
  exitR: -1,
  glyphs: [],
  hubArt: false,
  arenaX: -1,
  gateSolid: -1,
  eliteX: -1,
  cableX: -1,
  doors: Float32Array.of(
    // Back through the crack into R4's crawl.
    R8_CRACK_X, FLOOR - CRACK_H, CRACK_W, CRACK_H, RoomId.R4, R4_CRACK_X + CRACK_W / 2 - 70, FLOOR, DOOR_CRACK,
  ),
  updrafts: Float32Array.of(),
  artSolids: 0,
  webs: Int16Array.of(3),
  plugSolid: -1,
  plugGain: -1,
  plugX: 0,
  cableAX: -1,
  cableAY: FLOOR,
  denX: -1,
  bossX: -1,
  carpet: false,
  items: Float32Array.of(
    R8_TUNNEL_X + R8_TUNNEL_W / 2, FLOOR, Gain.Cloak,
    1590, FLOOR - 210, Gain.Shaving,
    R8_PIT_X + R8_PIT_W / 2, FLOOR + R8_PIT_D, Gain.WatchGear,
    R8W - 120, FLOOR, Gain.Dryer,
  ),
  caches: Float32Array.of(),
  traps: Float32Array.of(R8_WALL_X + R8_WALL_W + 200, 1),
  muGateX: -1,
  muTopSolid: -1,
  dockX: -1,
  wardenX: -1,
};

// Batch 40 (T2): R5 Bookshelf Peak, 2 screens. Box prototype. In from R1's canopy at the foot
// of the shelves; book tops to climb on; a shaft between two uprights whose right face only
// a wall-jump climbs; the top shelf runs to a gap in the back panel into R6 (R5 → R6 by
// wall-jump, GDD 7). A nest at the foot. A gap high on the far side, beyond a jump and a drift, is the Draft
// Dash spot (R5 → R10, batch 44), seen from the top shelf.
const R5W = W * 2;
const R5_SHAFT_L = 980;
const R5_SHAFT_R = 1120;
export const R5_TOP_Y = 120;
export const R5_SHELF_END = 1300;
export const R5_LEDGE_X = 1600;
export const R5: RoomDef = {
  ...R8,
  id: RoomId.R5,
  w: R5W,
  solids: Float32Array.of(
    0, FLOOR, R5W, H - FLOOR,
    // Book tops, 70 px apart (a plain jump rises about 90 px).
    380, FLOOR - 70, 160, 14,
    600, FLOOR - 140, 160, 14,
    // The shaft: both uprights hang 50 px clear of the floor (he walks in under them); the
    // right one carries the top shelf, so the shaft is open above and climbed on its face.
    // Batch 46: the right one reached the floor, so a fall from the shelf's end or a missed
    // ledge left him on the floor beyond it with no way back (a soft lock).
    R5_SHAFT_L - 30, R5_TOP_Y + 40, 30, FLOOR - 50 - R5_TOP_Y - 40,
    R5_SHAFT_R, R5_TOP_Y + 14, 30, FLOOR - 50 - R5_TOP_Y - 14,
    // The top shelf, from the shaft's right upright to the back panel (ends at 1300).
    R5_SHAFT_R, R5_TOP_Y, R5_SHELF_END - R5_SHAFT_R, 14,
    // Batch 44: a window ledge floating 60 px above the shelf, 300 px past its end, far from
    // any wall (the room's closed edge is a wall to cling to): only Draft Dash reaches it.
    R5_LEDGE_X, R5_TOP_Y - 60, 120, 10,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(420, 640),
  hairballs: Float32Array.of(1500),
  silverfish: Float32Array.of(),
  sunbeams: Float32Array.of(),
  nestX: 200,
  exitL: -1,
  exitR: -1,
  doors: Float32Array.of(
    // Back to R1's canopy.
    60, FLOOR - 70, 50, 70, RoomId.R1, 605, 170, DOOR_OPEN,
    // The gap in the back panel near the top shelf's end, into the desk (R5 → R6).
    R5_SHELF_END - 80, R5_TOP_Y - 70, 50, 70, RoomId.R6, 120, FLOOR, DOOR_OPEN,
    // Batch 44: the window on the ledge, onto the sill (R5 → R10 by Draft Dash, GDD 7).
    R5_LEDGE_X + 35, R5_TOP_Y - 60 - 70, 50, 70, RoomId.R10, 120, FLOOR, DOOR_OPEN,
  ),
  webs: Int16Array.of(),
  items: Float32Array.of(),
  traps: Float32Array.of(),
};

// Batch 40 (T2): R6 Desktop Canyon, 3 screens. Box prototype. In from R5 by the back panel;
// the desk is cut by canyons between stationery, each crossable by a jump and a drift (no
// dash is needed before the Prism, GDD 7); sunlight pools on the desk drain Dust (heat
// patches, GDD 8); Silverfish patrol the flats. A nest before the Prism's arena (batch 41) at
// the far end, then the shortcut drop home (R6 → hub, one way, GDD 7).
const R6W = W * 3;
export const R6_ARENA_X = R6W - 860;
const R6_EXIT_X = R6W - 180;
export const R6: RoomDef = {
  ...R8,
  id: RoomId.R6,
  // Batch 53: Mu's power cord here (proposal: past the Prism, before the drop home).
  cordX: R6W - 150,
  cordY: FLOOR,
  cordGain: Gain.CordR6,
  w: R6W,
  solids: Float32Array.of(
    0, FLOOR, 700, H - FLOOR,
    // Canyon 1 (700-940): its floor 50 px down (a miss only drops him, decision 142).
    700, FLOOR + 50, 240, H - FLOOR - 50,
    940, FLOOR, 580, H - FLOOR,
    // Canyon 2 (1520-1780), the same; then the flat to the nest and the Prism's arena.
    1520, FLOOR + 50, 260, H - FLOOR - 50,
    1780, FLOOR, R6W - 1780, H - FLOOR,
    // A ruler laid across the flat after canyon 1, a step up.
    1100, FLOOR - 60, 300, 12,
    // Solid 6: the Prism's gate (open until the fight starts, batch 41); solid 7: the arena's
    // far wall, opened when it shatters (the shortcut home lies beyond).
    GATE_OPEN_X, 0, CONFIG.eliteArena.gateW, FLOOR,
    R6_EXIT_X, 0, 20, FLOOR,
    // Batch 132 (owner 11:25): two pencil-tray rims in the Prism's arena, above a jump; the
    // hot spot's warm air carries a drifting dustball up (proposal).
    R6_ARENA_X + 100, FLOOR - 160, 110, 12,
    R6_EXIT_X - 170, FLOOR - 160, 110, 12,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(450, 1250, 1450),
  gateSolid: 6,
  prismX: R6_ARENA_X,
  prismExitSolid: 7,
  prismExitX: R6_EXIT_X,
  // Heat patches: sunlight pools on the desk (sunbeams drain Dust, GDD 8).
  sunbeams: Float32Array.of(520, 90, 1500, 90),
  nestX: R6_ARENA_X - 160,
  exitL: -1,
  exitR: -1,
  doors: Float32Array.of(
    // Back through the back panel to R5's top shelf.
    40, FLOOR - 70, 50, 70, RoomId.R5, R5_SHELF_END - 55, R5_TOP_Y, DOOR_OPEN,
    // Batch 43: a gap behind the desk into the cable nest (R6 ↔ R9, GDD 7), before the Prism.
    990, FLOOR - 70, 50, 70, RoomId.R9, 120, FLOOR, DOOR_OPEN,
    // The shortcut drop home: off the desk's edge into the hub (one way, GDD 7).
    R6W - 100, FLOOR - 70, 60, 70, RoomId.Hub, 900, FLOOR, DOOR_OPEN,
  ),
  webs: Int16Array.of(),
  // Batch 44: the Glass-bead Goggles lie in the Prism's arena (the Archer's pieces are in the
  // Prism zone, GDD 6).
  items: Float32Array.of(R6W - 260, FLOOR, Gain.Goggles),
  traps: Float32Array.of(),
};

// Batch 43 (T2): R9 Cable Nest, behind the desk, 3 screens. Box prototype. In from R6. The floor
// is crossed by frayed wire ends that spark (static sparks, GDD 7); cables step up to a high
// cable at y 270; from there two 560 px gaps to the next high cables only Draft Dash crosses
// (a jump and a drift at the same height reach about 475 px, batch 38's chasm). The Wool-sock
// Robe waits on the first far cable, the Capacitor Battery and the Balloon Scrap on the
// second, the Rubber Band on the floor at the far end (the Mage set, GDD 7). A nest by the
// door. R9 → R12 by a Compress drop into the bin comes in T3.
const R9W = W * 3;
// Batch 50: the slot in R9's floor where the wastebasket's lip shows (R9 → R12, Compress).
export const R9_SLOT_X = R9W - 340;
// Where he drops into R12 (from high up; he falls onto the paper).
export const R12_DROP_X = 900;
export const R9_HIGH_Y = 270;
export const R9_GAPS = Float32Array.of(860, 1420, 1640, 2200);
export const R9: RoomDef = {
  ...R8,
  id: RoomId.R9,
  // Batch 53: Mu's power cord here (proposal: before the bin slot, on the way to R12).
  cordX: R9_SLOT_X - 180,
  cordY: FLOOR,
  cordGain: Gain.CordR9,
  w: R9W,
  solids: Float32Array.of(
    0, FLOOR, R9W, H - FLOOR,
    // Cables stepping up, 70 px apart.
    300, FLOOR - 70, 120, 10,
    480, FLOOR - 140, 120, 10,
    // The high cable, then the dash gaps between high cables.
    660, R9_HIGH_Y, 200, 10,
    1420, R9_HIGH_Y, 220, 10,
    2200, R9_HIGH_Y, 220, 10,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(1000, 1080),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(1700, 2500),
  sunbeams: Float32Array.of(),
  nestX: 200,
  exitL: -1,
  exitR: -1,
  doors: Float32Array.of(
    // Back to R6's flat behind the desk.
    50, FLOOR - 70, 50, 70, RoomId.R6, 1015, FLOOR, DOOR_OPEN,
    // Batch 50: the slot over the wastebasket: a pellet drops through (R9 → R12, GDD 7).
    R9_SLOT_X, FLOOR - CRACK_H, CRACK_W, CRACK_H, RoomId.R12, R12_DROP_X, 60, DOOR_CRACK,
  ),
  webs: Int16Array.of(),
  items: Float32Array.of(
    1530, R9_HIGH_Y, Gain.Robe,
    2260, R9_HIGH_Y, Gain.Battery,
    2360, R9_HIGH_Y, Gain.Balloon,
    R9W - 150, FLOOR, Gain.Rubber,
  ),
  // Static sparks on the floor (kind 2).
  traps: Float32Array.of(760, 2, 1300, 2, 1900, 2),
};

// Batch 44 (T2): R10 Window Sill, 2 screens. Box prototype. In through the window from R5's
// ledge. Bright: two wide sunbeams on the floor (the Chrome Spoon lies in the first). A
// curtain hangs from the top to 50 px off the floor; with the window frame beside it, it
// makes a chimney (as R5's shaft) up to a high sill where the Foil Wrapper lies; the
// Glow-star Sticker waits in the dark corner. A nest by the window.
const R10W = W * 2;
export const R10_SILL_Y = 140;
export const R10_CHIM_L = 900;
export const R10_CHIM_R = 1040;
export const R10: RoomDef = {
  ...R8,
  id: RoomId.R10,
  w: R10W,
  solids: Float32Array.of(
    0, FLOOR, R10W, H - FLOOR,
    // The curtain: hangs from the top to 50 px above the floor (walk under it into the chimney).
    R10_CHIM_L - 30, R10_SILL_Y + 40, 30, FLOOR - 50 - R10_SILL_Y - 40,
    // The window frame, from the sill to 50 px off the floor too (so the far half of the room
    // walks back under it); the sill runs on from its top.
    R10_CHIM_R, R10_SILL_Y + 12, 30, FLOOR - 50 - R10_SILL_Y - 12,
    R10_CHIM_R, R10_SILL_Y, 300, 12,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(600, 1500),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(1550),
  sunbeams: Float32Array.of(300, 220, 1300, 260),
  nestX: 180,
  exitL: -1,
  exitR: -1,
  doors: Float32Array.of(
    // Back out of the window onto R5's ledge.
    40, FLOOR - 70, 50, 70, RoomId.R5, R5_LEDGE_X + 60, R5_TOP_Y - 60, DOOR_OPEN,
  ),
  webs: Int16Array.of(),
  items: Float32Array.of(
    400, FLOOR, Gain.Spoon,
    R10_CHIM_R + 220, R10_SILL_Y, Gain.Foil,
    R10W - 120, FLOOR, Gain.Glowstar,
  ),
  traps: Float32Array.of(),
};

// Batch 49 (T3): R11 Toy Box, 2 screens. Box prototype. In through the keyhole on R1's toy
// box lid (Draft Dash, then Compress). Toy blocks stand on the floor between brick beds
// (hazards); a Static Flea nest sits on the blocks. The tallest block stands against the back
// wall; a toy shelf hangs 120 px in front of it, 50 px off the floor (he walks in under it):
// a wall-jump chimney (as R5's shaft) up to the block's top, where the room's Dust cache
// lies. Out by a crack at the floor's start back onto the lid. A nest inside the keyhole.
const R11W = W * 2;
export const R11_TOWER_X = W * 2 - 120;
export const R11_TOWER_Y = 200;
export const R11: RoomDef = {
  ...R8,
  id: RoomId.R11,
  w: R11W,
  solids: Float32Array.of(
    0, FLOOR, R11W, H - FLOOR,
    // Toy blocks, each a jump high (a jump rises about 90 px).
    330, FLOOR - 60, 120, 60,
    760, FLOOR - 70, 120, 70,
    1320, FLOOR - 70, 120, 70,
    // The hanging toy shelf, then the tall block against the back wall (a 120 px chimney).
    R11_TOWER_X - 140, R11_TOWER_Y + 40, 20, FLOOR - 50 - R11_TOWER_Y - 40,
    R11_TOWER_X, R11_TOWER_Y, 120, FLOOR - R11_TOWER_Y,
  ),
  // Brick beds between the blocks.
  hazards: Float32Array.of(520, FLOOR - 18, 160, 18, 1040, FLOOR - 18, 200, 18),
  mites: Float32Array.of(),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(),
  fleas: Float32Array.of(390, FLOOR - 60, 820, FLOOR - 70, 1380, FLOOR - 70, 1560, FLOOR),
  sunbeams: Float32Array.of(),
  nestX: 200,
  exitL: -1,
  exitR: -1,
  doors: Float32Array.of(
    // The crack back out onto R1's lid.
    40, FLOOR - CRACK_H, CRACK_W, CRACK_H, RoomId.R1, R1_LID_X + 20, R1_LID_Y, DOOR_CRACK,
  ),
  webs: Int16Array.of(),
  items: Float32Array.of(),
  caches: Float32Array.of(R11_TOWER_X + 60, R11_TOWER_Y, Gain.CacheR11),
  traps: Float32Array.of(),
};

// Batch 50 (T3): R12 Wastebasket, 2 screens. Box prototype. Dropped into from the slot in R9's
// floor (Compress). Crumpled paper underfoot; things thrown away. Two Roach Sentinels patrol
// the floor among mites. At the far end a heavy paper fold hangs to CRACK_H above the floor:
// the room's Dust cache lies under it, for a pellet. Out by the basket's side: a crumpled
// column hangs 50 px off the floor, 140 px from the wall, a wall-jump chimney to a ledge on
// its top, where a door leads over the rim back to R9.
const R12W = W * 2;
export const R12_LEDGE_Y = 130;
export const R12_COL_X = 140;
export const R12_FOLD_X = R12W - 300;
export const R12: RoomDef = {
  ...R8,
  id: RoomId.R12,
  // Batch 53: Mu's power cord here (proposal: between the two sentinels).
  cordX: 1400,
  cordY: FLOOR,
  cordGain: Gain.CordR12,
  w: R12W,
  solids: Float32Array.of(
    0, FLOOR, R12W, H - FLOOR,
    // Crumpled paper balls, a jump high.
    420, FLOOR - 60, 130, 60,
    1180, FLOOR - 70, 140, 70,
    // The column by the wall (hangs 50 px off the floor) and the ledge on its top.
    R12_COL_X, R12_LEDGE_Y + 12, 20, FLOOR - 50 - R12_LEDGE_Y - 12,
    R12_COL_X, R12_LEDGE_Y, 240, 12,
    // The heavy paper fold at the far end, ceiling to CRACK_H above the floor.
    R12_FOLD_X, 0, 240, FLOOR - CRACK_H,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(700, 1500),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(),
  roaches: Float32Array.of(1000, 1600),
  sunbeams: Float32Array.of(),
  nestX: 640,
  exitL: -1,
  exitR: -1,
  doors: Float32Array.of(
    // Over the rim, back to R9 beside the slot.
    R12_COL_X + 160, R12_LEDGE_Y - 70, 50, 70, RoomId.R9, R9_SLOT_X - 80, FLOOR, DOOR_OPEN,
  ),
  webs: Int16Array.of(),
  items: Float32Array.of(),
  caches: Float32Array.of(R12_FOLD_X + 120, FLOOR, Gain.CacheR12),
  traps: Float32Array.of(),
};

export const ROOMS: readonly RoomDef[] = [HUB, R1, R3, R7, R4, R8, R5, R6, R9, R10, R11, R12];

// Compress test room (batch 24, dev only: ?room=compress or #compress, never saved). Id 101 is
// outside the real rooms and has no stamp or chapter card. Left to right: a hairball to
// slam; a crack 18 px tall under a wall (only a pellet fits); a ledge with a cobweb over a
// pocket (slam through it). Box prototype.
const CT_W = W * 2;
export const COMPRESS_TEST: RoomDef = {
  id: 101 as RoomIdT,
  w: CT_W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(
    0, FLOOR, CT_W, H - FLOOR,
    600, 0, 250, FLOOR - 18,
    1000, FLOOR - 80, 200, 80,
    1200, FLOOR - 80, 160, 10,
    1360, FLOOR - 80, 400, 80,
  ),
  hazards: Float32Array.of(),
  mites: Float32Array.of(),
  hairballs: Float32Array.of(430),
  sunbeams: Float32Array.of(),
  nestX: -1,
  exitL: -1,
  exitR: -1,
  glyphs: [
    { x: 520, y: FLOOR - 60, key: 'glyph.compress', touchKey: 'glyph.compressTouch', use: 6 },
    { x: 1120, y: FLOOR - 140, key: 'glyph.slam', touchKey: 'glyph.slamTouch', use: 7 },
  ],
  hubArt: false,
  arenaX: -1,
  gateSolid: -1,
  eliteX: -1,
  cableX: -1,
  doors: Float32Array.of(),
  updrafts: Float32Array.of(),
  artSolids: 0,
  webs: Int16Array.of(3),
  plugSolid: -1,
  plugGain: -1,
  plugX: 0,
  cableAX: -1,
  cableAY: FLOOR,
  denX: -1,
  bossX: -1,
  carpet: false,
  items: Float32Array.of(),
  caches: Float32Array.of(),
  traps: Float32Array.of(),
  muGateX: -1,
  muTopSolid: -1,
  dockX: -1,
  wardenX: -1,
};

// Rogue test room (batch 27, dev only: ?room=rogue or #rogue, never saved). Id 102 is outside
// the real rooms. The Safety Pin in hand and 6 pockets; left to right: a lint nest (Up rests,
// Down opens the loadout), the Tissue Cloak and the three Rogue trinkets on the floor, two
// mites and a hairball to step through and stab in the back. The real home of the Cloak and
// trinkets is R8 (batch 28). Box prototype.
const RT_W = W * 2;
export const ROGUE_TEST: RoomDef = {
  id: 102 as RoomIdT,
  w: RT_W,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(0, FLOOR, RT_W, H - FLOOR),
  hazards: Float32Array.of(),
  mites: Float32Array.of(1050, 1350),
  hairballs: Float32Array.of(1600),
  sunbeams: Float32Array.of(),
  nestX: 160,
  exitL: -1,
  exitR: -1,
  glyphs: [],
  hubArt: false,
  arenaX: -1,
  gateSolid: -1,
  eliteX: -1,
  cableX: -1,
  doors: Float32Array.of(),
  updrafts: Float32Array.of(),
  artSolids: 0,
  webs: Int16Array.of(),
  plugSolid: -1,
  plugGain: -1,
  plugX: 0,
  cableAX: -1,
  cableAY: FLOOR,
  denX: -1,
  bossX: -1,
  carpet: false,
  items: Float32Array.of(380, FLOOR, Gain.Cloak, 480, FLOOR, Gain.Shaving, 580, FLOOR, Gain.WatchGear, 680, FLOOR, Gain.Dryer),
  caches: Float32Array.of(),
  traps: Float32Array.of(),
  muGateX: -1,
  muTopSolid: -1,
  dockX: -1,
  wardenX: -1,
};

// Draft Dash test room (batch 38, dev only: ?room=dash or #dash, never saved). Id 103 is outside
// the real rooms. A 560 px chasm (a jump and a drift fall short; a dash in the middle carries
// him over); its floor is 50 px lower, so a miss only drops him (decision 142). A lint nest
// on the left, a mite on the far side to slash in the air. Box prototype.
const DT_W = W * 2;
const DT_GAP_L = 700;
const DT_GAP_R = 1260;
export const DASH_TEST: RoomDef = {
  ...ROGUE_TEST,
  id: 103 as RoomIdT,
  w: DT_W,
  solids: Float32Array.of(0, FLOOR, DT_GAP_L, H - FLOOR, DT_GAP_L, FLOOR + 50, DT_GAP_R - DT_GAP_L, H - FLOOR - 50, DT_GAP_R, FLOOR, DT_W - DT_GAP_R, H - FLOOR),
  mites: Float32Array.of(1600),
  hairballs: Float32Array.of(),
  items: Float32Array.of(),
  nestX: 160,
};
export const DASH_GAP = Float32Array.of(DT_GAP_L, DT_GAP_R);

// Mage test room (batch 42, dev only: ?room=mage or #mage, never saved). Id 104. The Copper
// Wire in hand, wall-jump (Static) and 6 pockets; the Wool-sock Robe and the three Mage
// trinkets on the floor; mites and a Silverfish to spark and arc. Their real home is R9
// (batch 43). Box prototype.
export const MAGE_TEST: RoomDef = {
  ...ROGUE_TEST,
  id: 104 as RoomIdT,
  mites: Float32Array.of(1100, 1250, 1400),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(1650),
  items: Float32Array.of(380, FLOOR, Gain.Robe, 480, FLOOR, Gain.Battery, 580, FLOOR, Gain.Balloon, 680, FLOOR, Gain.Rubber),
};

// Batch 47: the Static Flea test room (dev #flea, id 105): three fleas on the floor, no other
// enemies or items.
export const FLEA_TEST: RoomDef = {
  ...ROGUE_TEST,
  id: 105 as RoomIdT,
  mites: Float32Array.of(),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(),
  fleas: Float32Array.of(900, FLOOR, 1300, FLOOR, 1700, FLOOR),
  items: Float32Array.of(),
};

// Batch 48: the Roach Sentinel test room (dev #roach, id 106): two roaches, and a floor of
// brick bed behind where he meets the first (the gust's danger).
export const ROACH_TEST: RoomDef = {
  ...ROGUE_TEST,
  id: 106 as RoomIdT,
  hazards: Float32Array.of(300, FLOOR - 18, 160, 18),
  mites: Float32Array.of(),
  hairballs: Float32Array.of(),
  silverfish: Float32Array.of(),
  roaches: Float32Array.of(1000, 1500),
  items: Float32Array.of(),
};
