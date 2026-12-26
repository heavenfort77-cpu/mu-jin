// The Hairball Elite's arena at R1's deep end (batch 9; GDD 7-8, decisions 91-93, 103).
// Walking in closes the gate behind the dustball and wakes the Elite. Beating it opens the
// gate and leaves the Lens on the floor. Cable B hangs on the back wall: one slash cuts it.
// Cutting it while the Elite stands is the expert bypass: the gate opens, the Lens stays
// with the Elite. A death inside resets the fight; the Remnant waits outside the gate.

import { CONFIG, str, STRINGS, type StringKey } from '../config';
import { VS } from '../core/viewSize';
import { Kit, type FeltArt } from './felt';
import { cue, S } from '../core/sfx';
import { Kind, type Hairball, type Hairballs } from './hairballs';
import { GATE_OPEN_X, type RoomDef } from './rooms';

const AR = CONFIG.eliteArena;
const HZ = CONFIG.loop.stepHz;

export class Arena {
  // Permanent gains (saved by main through onGain).
  eliteDone = false;
  cableCut = false;
  lensOwned = false;
  // The fight is on: the gate is shut and the Elite awake.
  fightOn = false;
  // Where the Lens lies, or -1.
  lensX = -1;
  elite: Hairball | null = null;
  fights = 0;
  bypasses = 0;
  // Gear card on screen: its string key and steps left.
  cardKey: StringKey | null = null;
  // Batch 147: the card's touch wording (button names), when the key has one; else cardKey.
  cardKeyTouch: StringKey | null = null;
  // Batch 147: a smaller second line under the card (a new weapon: where to change weapon).
  cardSub: StringKey | null = null;
  cardT = 0;
  onGain: ((key: string) => void) | null = null;
  // Set by the bypass: the fight does not restart until the room is entered again.
  private bypassedVisit = false;
  private bobT = 0;
  private readonly cardSteps = Math.round(AR.cardS * HZ);
  private readonly cardFadeSteps = Math.round(AR.cardFadeS * HZ);

  // Continue: restore the saved gains.
  setProgress(eliteDone: boolean, cableCut: boolean, lensOwned: boolean): void {
    this.eliteDone = eliteDone;
    this.cableCut = cableCut;
    this.lensOwned = lensOwned;
  }

  // Room entry and a nest rest: gate open, the Elite back at full size if not beaten.
  spawn(room: RoomDef, hb: Hairballs): void {
    this.fightOn = false;
    this.bypassedVisit = false;
    this.elite = null;
    this.lensX = -1;
    if (room.arenaX < 0) return;
    this.setGate(room, false);
    if (!this.eliteDone) this.elite = hb.spawn(Kind.Elite, room.eliteX, room.floorY);
    else if (!this.lensOwned) this.lensX = room.eliteX;
  }

  // @hot
  // The gear card's time, every world step: while he rested (a weapon change at a nest) it stood
  // still, and what waits for the card would have waited until he stood up.
  stepCard(): void {
    if (this.cardT > 0) this.cardT--;
  }

  step(room: RoomDef, hb: Hairballs, px: number, py: number): void {
    this.bobT++;
    if (room.arenaX < 0) return;
    if (!this.fightOn && !this.bypassedVisit && this.elite !== null && px > room.arenaX + AR.startInPx) {
      this.fightOn = true;
      this.fights++;
      this.setGate(room, true);
      hb.wake(this.elite);
    }
    if (this.lensX >= 0 && Math.abs(px - this.lensX) < AR.lensPickPx && Math.abs(py - room.floorY) < AR.lensPickPx) {
      this.lensX = -1;
      this.lensOwned = true;
      this.showCard('card.lens', 'card.swapHint');
      this.gain('lens');
    }
  }

  // A needle slash box (x, y, w, h): true if it cut cable B.
  slash(room: RoomDef, b: Float32Array): boolean {
    if (room.cableX < 0 || this.cableCut) return false;
    const cx = room.cableX;
    const cy = room.floorY - AR.plugY;
    if (cx + AR.plugHalf < b[0]! || cx - AR.plugHalf > b[0]! + b[2]!) return false;
    if (cy + AR.plugHalf < b[1]! || cy - AR.plugHalf > b[1]! + b[3]!) return false;
    this.cableCut = true;
    this.gain('cableB');
    if (this.fightOn) {
      this.bypasses++;
      this.bypassedVisit = true;
      this.fightOn = false;
      this.setGate(room, false);
    }
    return true;
  }

  // A hairball unravelled at x: if it was the Elite, the gate opens and the Lens drops.
  unravelled(room: RoomDef, b: Hairball, x: number): void {
    if (b !== this.elite) return;
    cue(S.bossDown);
    this.elite = null;
    this.eliteDone = true;
    this.fightOn = false;
    this.setGate(room, false);
    this.lensX = x;
    this.gain('eliteDone');
  }

  // Death in the arena: the Remnant waits outside the gate (GDD 4). Returns its x, or -1.
  remnantOutside(room: RoomDef): number {
    return this.fightOn ? room.arenaX - AR.remnantOutPx : -1;
  }

  showCard(key: StringKey, sub: StringKey | null = null): void {
    this.cardKey = key;
    this.cardSub = sub;
    const t = key + 'Touch';
    this.cardKeyTouch = t in STRINGS ? (t as StringKey) : key;
    this.cardT = this.cardSteps;
  }

  private gain(key: string): void {
    if (this.onGain !== null) this.onGain(key);
  }

  private setGate(room: RoomDef, shut: boolean): void {
    room.solids[room.gateSolid * 4] = shut ? room.arenaX : GATE_OPEN_X;
  }

  // World space: the gate while shut, cable B and its plug, the Lens on the floor.
  draw(ctx: CanvasRenderingContext2D, room: RoomDef, art: FeltArt | null = null): number {
    if (room.arenaX < 0) return 0;
    let calls = 0;
    const fy = room.floorY;
    const felt = art !== null && art.kit !== null && CONFIG.felt.kit.pickOn;
    if (this.fightOn && (art === null || !art.feltGate(room))) {
      ctx.fillStyle = AR.colGate;
      ctx.fillRect(room.arenaX, 0, AR.gateW, fy);
      calls++;
    }
    calls += this.drawCable(ctx, room.cableX, fy, felt ? art : null);
    if (this.lensX >= 0) {
      const y = fy - AR.lensY + Math.sin((this.bobT / HZ) * AR.lensBobHz * Math.PI * 2) * AR.lensBobPx;
      // Batch 109: the felt Lens lying in the room (same bob).
      if (felt) return calls + art.drawKit(ctx, Kit.PickLens, this.lensX, y, 1);
      ctx.fillStyle = AR.colLens;
      ctx.strokeStyle = AR.colLensRim;
      ctx.lineWidth = AR.lensRimW;
      ctx.beginPath();
      ctx.arc(this.lensX, y, AR.lensR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      calls += 2;
    }
    return calls;
  }

  // The cord hangs from the ceiling to the plug; cut, the plug lies on the floor.
  private drawCable(ctx: CanvasRenderingContext2D, x: number, fy: number, art: FeltArt | null = null): number {
    const py = this.cableCut ? fy - AR.plugHalf : fy - AR.plugY;
    const cordEnd = this.cableCut ? fy - AR.plugY * 2 : py;
    // Batch 109: the felt cord (frayed when cut) and plug head, same places.
    if (art !== null) {
      let n = art.drawKitTop(ctx, Kit.Cable, x - 3, 0, cordEnd, 6);
      if (this.cableCut) n += art.drawKitBox(ctx, Kit.FrayDown, x - 4, cordEnd - 6, 8, 10);
      return n + art.drawKitBox(ctx, Kit.PlugHead, x - AR.plugHalf, py - AR.plugHalf, AR.plugHalf * 2, AR.plugHalf * 2);
    }
    ctx.fillStyle = AR.colCord;
    ctx.fillRect(x - AR.cordW / 2, 0, AR.cordW, cordEnd);
    ctx.fillStyle = AR.colPlug;
    ctx.fillRect(x - AR.plugHalf, py - AR.plugHalf, AR.plugHalf * 2, AR.plugHalf * 2);
    return 2;
  }

  // Screen space: the gear card, centred near the top. bigText: the larger second line for a
  // phone's small picture.
  drawCard(ctx: CanvasRenderingContext2D, touch = false, bigText = touch): number {
    if (this.cardT === 0 || this.cardKey === null) return 0;
    ctx.globalAlpha = Math.min(1, this.cardT / this.cardFadeSteps);
    const text = str(touch && this.cardKeyTouch !== null ? this.cardKeyTouch : this.cardKey);
    const subW = this.cardSub !== null ? str(this.cardSub).length * (bigText ? AR.cardPlateSubCharPxTouch : AR.cardPlateSubCharPx) : 0;
    const w = Math.max(text.length * AR.cardPlateCharPx, subW) + AR.cardPlatePadPx * 2;
    ctx.fillStyle = CONFIG.world.colHudPlate;
    ctx.fillRect((VS.w - w) / 2, AR.cardPlateY, w, AR.cardPlateH + (this.cardSub !== null ? AR.cardPlateSubH : 0));
    ctx.fillStyle = AR.colCard;
    ctx.font = AR.cardFont;
    ctx.textAlign = 'center';
    ctx.fillText(text, VS.w / 2, AR.cardY);
    if (this.cardSub !== null) {
      ctx.font = bigText ? AR.cardSubFontTouch : AR.cardSubFont;
      ctx.fillText(str(this.cardSub), VS.w / 2, AR.cardY + AR.cardSubGapPx);
    }
    ctx.globalAlpha = 1;
    return 2;
  }
  // @hot-end
}
