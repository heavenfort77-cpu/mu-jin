// The Tangled Matriarch's arena in R3 (batch 14; GDD 8, decisions 66-72). Walking in shuts
// the gate behind the dustball and wakes her. She tests him (Roll, Snare spit, and from half
// unravelled the Shake), tangles herself after a long roll, and unravels without a health
// bar. Beaten: the gate opens, she lays down the Thimble Shield and grants Static Cling, so
// the den's only way on is the climb (decision 72). A death inside resets the fight; the
// Remnant waits outside the gate.

import { CONFIG } from '../config';
import { Kit, type FeltArt } from './felt';
import { cue, S } from '../core/sfx';
import { Kind, type Hairball, type Hairballs } from './hairballs';
import { GATE_OPEN_X, type RoomDef } from './rooms';

const D = CONFIG.den;

export class Den {
  done = false;
  shieldOwned = false;
  fightOn = false;
  // Where the Thimble Shield lies, or -1.
  shieldX = -1;
  boss: Hairball | null = null;
  fights = 0;
  // Gains to report (the world turns them into saved gains and cards, then clears them).
  wonNow = false;
  shieldNow = false;

  setProgress(done: boolean, shield: boolean): void {
    this.done = done;
    this.shieldOwned = shield;
  }

  // Room entry and a nest rest: gate open, the Matriarch whole again if not beaten.
  spawn(room: RoomDef, hb: Hairballs): void {
    this.fightOn = false;
    this.boss = null;
    this.shieldX = -1;
    if (room.denX < 0) return;
    room.solids[room.gateSolid * 4] = GATE_OPEN_X;
    if (!this.done) this.boss = hb.spawn(Kind.Matriarch, room.bossX, room.floorY);
    else if (!this.shieldOwned) this.shieldX = room.bossX;
  }

  // @hot
  step(room: RoomDef, hb: Hairballs, px: number, py: number): void {
    if (room.denX < 0) return;
    if (!this.fightOn && this.boss !== null && px > room.denX + D.startInPx) {
      this.fightOn = true;
      this.fights++;
      room.solids[room.gateSolid * 4] = room.denX;
      hb.wake(this.boss);
    }
    if (this.shieldX >= 0 && Math.abs(px - this.shieldX) < D.pickPx && Math.abs(py - room.floorY) < D.pickPx) {
      this.shieldX = -1;
      this.shieldOwned = true;
      this.shieldNow = true;
    }
  }

  // A hairball unravelled at x: if it was the Matriarch, the gate opens and the shield drops.
  unravelled(room: RoomDef, b: Hairball, x: number): void {
    if (b !== this.boss) return;
    cue(S.bossDown);
    this.boss = null;
    this.done = true;
    this.wonNow = true;
    this.fightOn = false;
    room.solids[room.gateSolid * 4] = GATE_OPEN_X;
    this.shieldX = x;
  }

  remnantOutside(room: RoomDef): number {
    return this.fightOn ? room.denX - D.remnantOutPx : -1;
  }

  draw(ctx: CanvasRenderingContext2D, room: RoomDef, art: FeltArt | null = null): number {
    if (room.denX < 0) return 0;
    let calls = 0;
    if (this.fightOn && (art === null || !art.feltGate(room))) {
      ctx.fillStyle = D.colGate;
      ctx.fillRect(room.denX, 0, CONFIG.eliteArena.gateW, room.floorY);
      calls++;
    }
    if (this.shieldX >= 0) {
      const y = room.floorY - D.shieldR - 4;
      // Batch 109: the felt Thimble Shield lying on the floor.
      if (art !== null && art.kit !== null && CONFIG.felt.kit.pickOn) return calls + art.drawKit(ctx, Kit.PickShield, this.shieldX, room.floorY - 12, 1);
      ctx.fillStyle = D.colShield;
      ctx.strokeStyle = D.colShieldRim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.shieldX, y, D.shieldR, Math.PI, 0);
      ctx.lineTo(this.shieldX + D.shieldR, y + D.shieldR);
      ctx.lineTo(this.shieldX - D.shieldR, y + D.shieldR);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      calls += 2;
    }
    return calls;
  }
  // @hot-end
}
