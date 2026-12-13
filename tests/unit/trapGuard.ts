import { CONFIG } from '../../src/config';
import { TrapKind, TrapState } from '../../src/game/traps';
import type { World } from '../../src/game/world';

// A careful player's way past the dust traps (batch 19), shared by the bot tests: wait out a
// vent's warning and suction outside its reach; walk up to a tape snap so it springs, step back
// while it snaps, and cross while it lies flat re-arming. Batch 46: a static spark (batch 43)
// cycles on its own: cross only early in its rest, else wait outside its reach (the snap rule
// waited beside it for ever). Returns the move to use instead of mx.
const TR = { ...CONFIG.traps, aboveFloorPx: 40 };
export function trapMove(w: World, mx: number): number {
  if (mx === 0) return 0;
  const dir = mx > 0 ? 1 : -1;
  const p = w.player;
  // Batch 52: traps lie on the floor; a walker on a ledge above passes over them (the guard
  // held one on R1's cache ledge for ever, waiting on a snap below it).
  if (p.y < w.room.floorY - TR.aboveFloorPx) return mx;
  const tr = w.room.traps;
  for (let i = 0; i < w.traps.count; i++) {
    const dx = (tr[i * 2]! - p.x) * dir;
    const s = w.traps.state[i]!;
    if (tr[i * 2 + 1] === TrapKind.Vent) {
      const reach = TR.ventHalfW + TR.ventPullReachPx + 30;
      if ((s === TrapState.Tell || s === TrapState.Active) && dx > -reach && dx < reach) return dx > 0 ? (dx < reach - 20 ? -dir : 0) : dir;
      if (s === TrapState.Rest && dx > 0 && dx < reach && w.traps.t[i]! > TR.ventRestS * 60 * 0.4) return 0;
    } else if (tr[i * 2 + 1] === TrapKind.Spark) {
      const reach = TR.sparkHalfW + 40;
      const early = s === TrapState.Rest && w.traps.t[i]! < TR.sparkRestS * 60 * 0.5;
      if (!early && Math.abs(dx) < reach) return dx > 0 ? -dir : dir;
      if (!early && dx > 0 && dx < reach + 20) return 0;
    } else {
      if ((s === TrapState.Tell || s === TrapState.Active) && Math.abs(dx) < TR.snapHalfW + 40) return dx > 0 ? -dir : dir;
      if ((s === TrapState.Tell || s === TrapState.Active) && dx > 0 && dx < TR.snapNoticePx + 10) return 0;
      if (s === TrapState.Rest && dx > 0 && dx < TR.snapHalfW + 50) return 0;
    }
  }
  return mx;
}
