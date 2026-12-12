// Room layouts for the batch-6 box prototype (studio rule 1). Shapes only; the real T0
// rooms (4 screens each, loops and detours, decision 88) are laid out after the owner
// says the loop works. Rects are x, y, w, h in room px. y grows downward.

import { CONFIG } from '../config';
import type { StringKey } from '../config';

export const RoomId = { Hub: 0, R1: 1 } as const;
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
}

const W = CONFIG.view.width;
const H = CONFIG.view.height;
const FLOOR = H - CONFIG.coldOpen.floorPx;

export const HUB: RoomDef = {
  id: RoomId.Hub,
  w: W * CONFIG.coldOpen.roomScreensX,
  h: H,
  floorY: FLOOR,
  solids: Float32Array.of(0, FLOOR, W * CONFIG.coldOpen.roomScreensX, H - FLOOR),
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
};

// R1 Carpet Thicket stand-in, 4 screens wide: two mite packs, a Hairball, two toy-brick beds
// that ask for a drift (wider than a plain jump's 130 px), a raised block and a high ledge;
// then a lint nest outside the gate of the Hairball Elite's arena, the last screen, with
// cable B on its back wall (batch 9; the third mite pack made way for the arena).
const R1W = W * 4;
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
  ),
  hazards: Float32Array.of(
    1350, FLOOR - 18, 220, 18,
    2600, FLOOR - 18, 280, 18,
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
};

export const ROOMS: readonly RoomDef[] = [HUB, R1];
