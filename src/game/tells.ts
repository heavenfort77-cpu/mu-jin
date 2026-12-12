// Enemy tells as poses on the enemy's own body (decision 137, as in Hollow Knight, Dead Cells
// and Ender Lilies): a quick snap into a wind-up pose that is held until the move (squash,
// lean or rear back away from the target, shiver, puff up), then one short body flash just
// before the move. Nothing marks the floor or the zone the move will hit. Colour is only the
// closing flash, so every tell reads in grey. Values are in CONFIG.tells.

import { CONFIG } from '../config';

const T = CONFIG.tells;

export const TellKind = { MiteHop: 0, Roll: 1, Spit: 2, Burst: 3, MuDash: 4, Shake: 5, Slam: 6 } as const;
export type TellKindId = (typeof TellKind)[keyof typeof TellKind];

// Pose slots in the output array.
export const P_SX = 0;
export const P_SY = 1;
export const P_DX = 2;
export const P_DY = 3;
export const P_FLASH = 4;
export const P_LIFT = 5;

export function newPose(): Float32Array {
  const p = new Float32Array(6);
  restPose(p);
  return p;
}

export function restPose(out: Float32Array): Float32Array {
  out[P_SX] = 1;
  out[P_SY] = 1;
  out[P_DX] = 0;
  out[P_DY] = 0;
  out[P_FLASH] = 0;
  out[P_LIFT] = 0;
  return out;
}

// @hot
// The pose t seconds into a tell lasting needS, aimed toward dir (-1 or 1). Writes into out:
// width and height factors, drawn offset (x away from the target, y up is negative), the
// closing flash (0 or 1) and a nose lift in radians (Mu only).
export function tellPose(kind: TellKindId, t: number, needS: number, dir: number, out: Float32Array): Float32Array {
  restPose(out);
  const u = t >= T.easeS ? 1 : t <= 0 ? 0 : t / T.easeS;
  // Ease out: most of the pose arrives in the first frames, so the start of a tell is sharp.
  const e = 1 - (1 - u) * (1 - u);
  const shiver = ((t * 30) | 0) % 2 === 0 ? -1 : 1;
  out[P_FLASH] = t >= needS - T.flashS ? 1 : 0;
  if (kind === TellKind.MiteHop) {
    out[P_SX] = 1 + (T.miteSx - 1) * e;
    out[P_SY] = 1 + (T.miteSy - 1) * e;
    out[P_DX] = -dir * T.miteBackPx * e;
  } else if (kind === TellKind.Roll) {
    out[P_SX] = 1 + (T.rollSx - 1) * e;
    out[P_SY] = 1 + (T.rollSy - 1) * e;
    out[P_DX] = -dir * T.rollBackPx * e + shiver * T.rollShakePx;
  } else if (kind === TellKind.Spit) {
    out[P_SX] = 1 + (T.spitSx - 1) * e;
    out[P_SY] = 1 + (T.spitSy - 1) * e;
    out[P_DX] = -dir * T.spitBackPx * e;
    out[P_DY] = -T.spitRisePx * e;
  } else if (kind === TellKind.Burst) {
    out[P_SX] = 1 + T.burstPuffK * e;
    out[P_SY] = out[P_SX]!;
  } else if (kind === TellKind.Shake) {
    // Hunches tall and narrow and shivers side to side, shaking her hair loose.
    out[P_SX] = 1 + (T.shakeSx - 1) * e;
    out[P_SY] = 1 + (T.shakeSy - 1) * e;
    out[P_DX] = shiver * T.shakeShiverPx;
  } else if (kind === TellKind.Slam) {
    // The Mothball Warden rears up tall and narrow and leans back before the slat comes down.
    out[P_SX] = 1 + (T.slamSx - 1) * e;
    out[P_SY] = 1 + (T.slamSy - 1) * e;
    out[P_DX] = -dir * T.slamBackPx * e;
  } else {
    out[P_DX] = -dir * T.muBackPx * e;
    out[P_LIFT] = T.muLiftRad * e;
  }
  return out;
}

// How far the silhouette is from rest: size change plus offset over the body's half-size.
export function poseDistance(p: Float32Array, halfPx: number): number {
  return Math.abs(p[P_SX]! - 1) + Math.abs(p[P_SY]! - 1) + (Math.abs(p[P_DX]!) + Math.abs(p[P_DY]!)) / halfPx + Math.abs(p[P_LIFT]!) * 4;
}
// @hot-end
