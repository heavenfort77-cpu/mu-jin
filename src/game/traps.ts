// Dust traps (batch 19; owner decision 142): every trap is a thing that gets rid of dust, and
// falling never hurts dust (a hole leads to another room at worst). Static traps are the
// sticky-tape strips in room.hazards (the world draws and checks them). This file holds the
// moving ones, each with a pose tell on the trap itself (decisions 137, 142):
// - Vent (after the owner's timed fire-trap reference, WARNING -> FIRE -> SAFE GAP): a floor
//   grille that cycles: rest (safe), warning (its louvres rattle and fibres lift at its
//   edges), suction (a column of air pulls dust in), then rest again.
// - Tape snap (after the owner's Bone Trap reference): a curled strip of tape lying flat; when
//   the dustball comes near, its edge lifts and quivers, then it snaps up in an arc and lies
//   flat again to re-arm.
// Being caught is a trap hit: true damage and a reset to safe ground, like the tape strips.

import { CONFIG } from '../config';
import { cueAt, S } from '../core/sfx';
import { Kit, type FeltArt } from './felt';
import { Cause, type Player } from './player';
import type { RoomDef } from './rooms';

const TR = CONFIG.traps;
const HZ = CONFIG.loop.stepHz;

export const TrapKind = { Vent: 0, Snap: 1, Spark: 2 } as const;
export const TrapState = { Rest: 0, Tell: 1, Active: 2, Rearm: 3 } as const;

function steps(s: number): number {
  return Math.round(s * HZ);
}

export class Traps {
  // Per trap in the room (room.traps holds x, kind pairs): state, steps in it.
  readonly state = new Uint8Array(TR.maxPerRoom);
  readonly t = new Int32Array(TR.maxPerRoom);
  // Kind per trap, copied on spawn so a state change can pick its sound.
  private readonly kinds = new Uint8Array(TR.maxPerRoom);
  private readonly xs = new Float32Array(TR.maxPerRoom);
  count = 0;
  catches = 0;
  minTellSeen = 1e9;
  private readonly ventRest = steps(TR.ventRestS);
  private readonly ventTell = steps(TR.ventTellS);
  private readonly ventSuck = steps(TR.ventSuckS);
  private readonly snapTell = steps(TR.snapTellS);
  private readonly snapActive = steps(TR.snapActiveS);
  private readonly snapRearm = steps(TR.snapRearmS);
  private readonly sparkRest = steps(TR.sparkRestS);
  private readonly sparkTell = steps(TR.sparkTellS);
  private readonly sparkOn = steps(TR.sparkOnS);

  // Room entry: vents start at rest, staggered; snaps armed.
  spawn(room: RoomDef): void {
    this.count = room.traps.length / 2;
    for (let i = 0; i < this.count; i++) {
      this.state[i] = TrapState.Rest;
      this.t[i] = i * TR.staggerSteps;
      this.kinds[i] = room.traps[i * 2 + 1]!;
      this.xs[i] = room.traps[i * 2]!;
    }
  }

  // @hot
  anyTell(): boolean {
    for (let i = 0; i < this.count; i++) if (this.state[i] === TrapState.Tell) return true;
    return false;
  }

  step(room: RoomDef, p: Player): void {
    const tr = room.traps;
    for (let i = 0; i < this.count; i++) {
      this.t[i] = this.t[i]! + 1;
      const x = tr[i * 2]!;
      const k = tr[i * 2 + 1];
      if (k === TrapKind.Vent) this.stepVent(i, x, room, p);
      else if (k === TrapKind.Spark) this.stepSpark(i, x, room, p);
      else this.stepSnap(i, x, room, p);
    }
  }

  private stepVent(i: number, x: number, room: RoomDef, p: Player): void {
    const s = this.state[i]!;
    const t = this.t[i]!;
    if (s === TrapState.Rest && t >= this.ventRest) this.go(i, TrapState.Tell);
    else if (s === TrapState.Tell && t >= this.ventTell) this.endTell(i, t);
    else if (s === TrapState.Active) {
      // The column pulls dust in; reaching the grille is a catch.
      const dx = p.x - x;
      const inCol = Math.abs(dx) < TR.ventHalfW + TR.ventPullReachPx && p.y > room.floorY - TR.ventColumnPx;
      if (inCol) {
        p.x -= Math.sign(dx) * TR.ventPullPx * p.knockK;
        if (p.y < room.floorY) p.y += TR.ventPullDownPx;
        if (Math.abs(dx) < TR.ventHalfW && p.y >= room.floorY - TR.ventCatchPx) this.catch(p, Cause.Vent);
      }
      if (t >= this.ventSuck) this.go(i, TrapState.Rest);
    }
  }

  private stepSnap(i: number, x: number, room: RoomDef, p: Player): void {
    const s = this.state[i]!;
    const t = this.t[i]!;
    if (s === TrapState.Rest) {
      if (Math.abs(p.x - x) < TR.snapNoticePx && p.y > room.floorY - TR.snapNoticeUpPx) this.go(i, TrapState.Tell);
    } else if (s === TrapState.Tell) {
      if (t >= this.snapTell) this.endTell(i, t);
    } else if (s === TrapState.Active) {
      if (Math.abs(p.x - x) < TR.snapHalfW && p.y > room.floorY - TR.snapReachUpPx) this.catch(p, Cause.Snap);
      if (t >= this.snapActive) this.go(i, TrapState.Rearm);
    } else if (t >= this.snapRearm) this.go(i, TrapState.Rest);
  }

  // Batch 43: a frayed wire end on the floor (R9). Timed like a vent: rest, then its tip
  // glows and quivers (the tell, on its body), then sparks arc up from it (the attack itself).
  private stepSpark(i: number, x: number, room: RoomDef, p: Player): void {
    const s = this.state[i]!;
    const t = this.t[i]!;
    if (s === TrapState.Rest && t >= this.sparkRest) this.go(i, TrapState.Tell);
    else if (s === TrapState.Tell && t >= this.sparkTell) this.endTell(i, t);
    else if (s === TrapState.Active) {
      if (Math.abs(p.x - x) < TR.sparkHalfW && p.y > room.floorY - TR.sparkReachUpPx) this.catch(p, Cause.Spark);
      if (t >= this.sparkOn) this.go(i, TrapState.Rest);
    }
  }

  private endTell(i: number, t: number): void {
    if (t < this.minTellSeen) this.minTellSeen = t;
    this.go(i, TrapState.Active);
  }

  private catch(p: Player, cause: number): void {
    if (p.state !== 0) return;
    p.cause = cause;
    this.catches++;
    p.hitHazard();
  }

  private go(i: number, s: number): void {
    this.state[i] = s;
    this.t[i] = 0;
    if (s !== TrapState.Tell && s !== TrapState.Active) return;
    const vent = this.kinds[i] === TrapKind.Vent;
    const spark = this.kinds[i] === TrapKind.Spark;
    if (s === TrapState.Tell) cueAt(vent ? S.ventGust : S.tellSmall, this.xs[i]!);
    else if (spark) cueAt(S.arcCrackle, this.xs[i]!);
    else if (!vent) cueAt(S.tapeSnap, this.xs[i]!);
  }

  // Safe ground excludes the traps' footprints (hazard resets never land on a trap).
  static nearTrap(room: RoomDef, x: number): boolean {
    const tr = room.traps;
    for (let i = 0; i < tr.length; i += 2) if (Math.abs(x - tr[i]!) < TR.safeMarginPx) return true;
    return false;
  }

  // The traps: the vent's grille (louvres rattle in the tell; the air column only while it
  // sucks, as the attack itself), and the snap's tape (edge lifts and quivers in the tell,
  // an arc while it snaps).
  // Batch 100: with the kit atlas baked (CONFIG.felt.kit.trapOn) the pieces at rest are felt;
  // the tell offsets and the attack arcs are unchanged.
  draw(ctx: CanvasRenderingContext2D, room: RoomDef, art: FeltArt | null = null, calm = false): number {
    const tr = room.traps;
    const fy = room.floorY;
    const felt = art !== null && art.kit !== null && CONFIG.felt.kit.trapOn;
    let calls = 0;
    for (let i = 0; i < this.count; i++) {
      const x = tr[i * 2]!;
      const s = this.state[i]!;
      const t = this.t[i]!;
      if (tr[i * 2 + 1] === TrapKind.Spark) {
        // The wire end: a copper stub; in the tell its tip glows and quivers; active, arcs.
        const q = s === TrapState.Tell ? ((t >> 1) & 1 ? 2 : -2) : 0;
        if (felt) {
          calls += art!.drawKitBox(ctx, Kit.SparkStub, x - TR.sparkHalfW, fy - 5, TR.sparkHalfW * 2 - 10, 5);
          calls += art!.drawKitBox(ctx, s === TrapState.Tell ? Kit.SparkTipTell : Kit.SparkTip, x + TR.sparkHalfW - 12, fy - 9 + q, 10, 6);
        } else {
          ctx.fillStyle = TR.colWire;
          ctx.fillRect(x - TR.sparkHalfW, fy - 5, TR.sparkHalfW * 2 - 10, 5);
          ctx.fillStyle = s === TrapState.Tell ? TR.colSparkTell : TR.colWire;
          ctx.fillRect(x + TR.sparkHalfW - 12, fy - 9 + q, 10, 6);
          calls += 2;
        }
        if (s === TrapState.Active && felt && CONFIG.felt.kit.fxOn) {
          // Batch 110: the glowing bolts (the old arcs, alternating by step).
          calls += art!.drawKitBox(ctx, calm || (t & 1) === 0 ? Kit.SparkA : Kit.SparkB, x - 18, fy - 6 - TR.sparkReachUpPx - 2, 36, TR.sparkReachUpPx + 4);
        } else if (s === TrapState.Active) {
          ctx.strokeStyle = TR.colSpark;
          ctx.lineWidth = 2;
          const tk = calm ? 0 : t;
          for (let b = -1; b <= 1; b++) {
            ctx.beginPath();
            ctx.moveTo(x + b * 8, fy - 6);
            for (let k = 1; k <= 4; k++) ctx.lineTo(x + b * 8 + ((k + tk + b) & 1 ? 7 : -7), fy - 6 - (k * TR.sparkReachUpPx) / 4);
            ctx.stroke();
          }
          calls += 3;
        }
        continue;
      }
      if (tr[i * 2 + 1] === TrapKind.Vent) {
        const rattle = s === TrapState.Tell ? ((t >> 1) & 1 ? 1.5 : -1.5) : 0;
        if (felt) {
          calls += art!.drawKitBox(ctx, Kit.VentFrame, x - TR.ventHalfW, fy - TR.ventH, TR.ventHalfW * 2, TR.ventH);
          calls += art!.drawKitBox(ctx, Kit.VentLouvre, x - TR.ventHalfW, fy - TR.ventH + rattle, TR.ventHalfW * 2, TR.ventH);
        } else {
          ctx.fillStyle = TR.colVent;
          ctx.fillRect(x - TR.ventHalfW, fy - TR.ventH, TR.ventHalfW * 2, TR.ventH);
          ctx.fillStyle = TR.colVentSlot;
          for (let k = 0; k < TR.ventSlots; k++) ctx.fillRect(x - TR.ventHalfW + 6 + k * TR.ventSlotGap, fy - TR.ventH + 3 + rattle, 4, TR.ventH - 6);
          calls += 2;
        }
        // Batch 150 (post-jam: players read the vent's rising air as lift): a vent only pulls
        // in. In the tell its grille glows red and loose fibres sink toward it; while it pulls,
        // the grille stays red and dark streaks fall into it, narrowing as they go. Nothing
        // rises (rising pale air means lift everywhere in the game).
        const kitFx = felt && CONFIG.felt.kit.fxOn;
        if (s !== TrapState.Rest) {
          ctx.globalAlpha = s !== TrapState.Tell ? 1 : calm ? CONFIG.calm.ventTellAlpha : 0.55 + 0.45 * ((t >> 2) & 1);
          if (kitFx) calls += art!.drawKitBox(ctx, Kit.VentWarn, x - TR.ventHalfW, fy - TR.ventH, TR.ventHalfW * 2, TR.ventH);
          else {
            ctx.fillStyle = TR.colVentWarn;
            ctx.fillRect(x - TR.ventHalfW, fy - TR.ventH, TR.ventHalfW * 2, TR.ventH);
            calls++;
          }
          ctx.globalAlpha = 1;
        }
        if (s === TrapState.Tell) {
          const k = t / this.ventTell;
          const y = fy - TR.ventH - TR.ventFibreTopPx * (1 - k);
          for (let f = -1; f <= 1; f += 2) {
            const fx = x + f * (TR.ventHalfW - 4) * (1 - 0.5 * k);
            if (kitFx) calls += art!.drawKitBox(ctx, Kit.Fibre, fx - 1, y - 8, 4, 8);
            else {
              ctx.fillStyle = TR.colFibre;
              ctx.fillRect(fx, y - 6, 2, 6);
              calls++;
            }
          }
        } else if (s === TrapState.Active && kitFx) {
          for (let b = 0; b < 4; b++) {
            const ph = ((t * 6 + b * 50) % TR.ventColumnPx) / TR.ventColumnPx;
            const y = fy - TR.ventColumnPx + ph * (TR.ventColumnPx - TR.ventH);
            const hw = (TR.ventHalfW + TR.ventPullReachPx) * (1 - 0.7 * ph);
            calls += art!.drawKitBox(ctx, Kit.SuckL, x - hw, y, hw * 0.4, 10);
            calls += art!.drawKitBox(ctx, Kit.SuckR, x + hw * 0.6, y, hw * 0.4, 10);
          }
        } else if (s === TrapState.Active) {
          ctx.strokeStyle = TR.colSuck;
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let b = 0; b < 4; b++) {
            const ph = ((t * 6 + b * 50) % TR.ventColumnPx) / TR.ventColumnPx;
            const y = fy - TR.ventColumnPx + ph * (TR.ventColumnPx - TR.ventH);
            const hw = (TR.ventHalfW + TR.ventPullReachPx) * (1 - 0.7 * ph);
            ctx.moveTo(x - hw, y);
            ctx.lineTo(x - hw * 0.6, y + 10);
            ctx.moveTo(x + hw, y);
            ctx.lineTo(x + hw * 0.6, y + 10);
          }
          ctx.stroke();
          calls++;
        }
      } else {
        ctx.fillStyle = TR.colTape;
        if (s === TrapState.Active && felt && CONFIG.felt.kit.fxOn) {
          // Batch 110: the glossy tape snapping up in the old half ring.
          calls += art!.drawKitBox(ctx, Kit.SnapArc, x - TR.snapHalfW, fy - TR.snapReachUpPx, TR.snapHalfW * 2, TR.snapReachUpPx);
          continue;
        } else if (s === TrapState.Active) {
          ctx.beginPath();
          ctx.ellipse(x, fy, TR.snapHalfW, TR.snapReachUpPx, 0, Math.PI, 0);
          ctx.lineTo(x + TR.snapHalfW - 6, fy);
          ctx.ellipse(x, fy, TR.snapHalfW - 6, TR.snapReachUpPx - 8, 0, 0, Math.PI, true);
          ctx.fill();
        } else if (felt) {
          const lift = s === TrapState.Tell ? 6 + ((t >> 1) & 1 ? 2 : 0) : 0;
          calls += art!.drawKitBox(ctx, Kit.SnapFlat, x - TR.snapHalfW, fy - 4, TR.snapHalfW * 2 - 8, 4);
          calls += art!.drawKitBox(ctx, Kit.SnapEnd, x + TR.snapHalfW - 10, fy - 4 - lift, 10, 4);
          continue;
        } else {
          const lift = s === TrapState.Tell ? 6 + ((t >> 1) & 1 ? 2 : 0) : 0;
          ctx.fillRect(x - TR.snapHalfW, fy - 4, TR.snapHalfW * 2 - 8, 4);
          ctx.fillRect(x + TR.snapHalfW - 10, fy - 4 - lift, 10, 4);
        }
        ctx.fillStyle = TR.colTapeShine;
        ctx.fillRect(x - TR.snapHalfW + 4, fy - 3, TR.snapHalfW, 1);
        calls += 2;
      }
    }
    return calls;
  }
  // @hot-end
}
