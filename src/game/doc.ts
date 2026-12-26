// The documentary layer (batch 22; decision 140; the owner approved the sample 2026-12-12):
// letterbox bars while the narrator speaks, a location stamp on each room entry, a chapter
// card on a room's first visit (play waits under it), and a field-guide species card with a
// 1 mm scale bar the first time a creature is seen. Seen flags are saved (save key doc).

import { CONFIG, STRINGS, type StringKey } from '../config';
import { VS } from '../core/viewSize';

const D = CONFIG.doc;
const HZ = CONFIG.loop.stepHz;
const VH = CONFIG.view.height;

// Batch 94: kinds 7-10 (T2/T3 creatures) are saved in a second field (seen2, save key doc2),
// because the first field's bits 8 and up are the chapters (by room id): kind 8 there would be
// the hub's chapter. Old saves have no doc2, so the new kinds load as unseen.
export const Species = { Mite: 0, Hairball: 1, Elite: 2, Matriarch: 3, Mu: 4, Larva: 5, Warden: 6, Fish: 7, Flea: 8, Roach: 9, Prism: 10 } as const;
const SPECIES = 11;
// Kinds below this keep their bit in seen; from it on, bit (kind - SEEN2_FROM) in seen2.
const SEEN2_FROM = 7;
// Chapter bits sit above the species bits, by room id.
const CHAP_BIT = 8;

function keys(prefix: string, n: number): (StringKey | null)[] {
  const out: (StringKey | null)[] = [];
  for (let i = 0; i < n; i++) {
    const k = prefix + i;
    out.push(k in STRINGS ? (k as StringKey) : null);
  }
  return out;
}
const STAMP = keys('doc.stamp.', 12);
const CH_NUM = keys('doc.chap.num.', 12);
const CH_TITLE = keys('doc.chap.title.', 12);
const CH_SUB = keys('doc.chap.sub.', 12);
const C_TITLE = keys('doc.card.title.', SPECIES);
const C_LATIN = keys('doc.card.latin.', SPECIES);
const C_A = keys('doc.card.a.', SPECIES);
const C_B = keys('doc.card.b.', SPECIES);

export class Doc {
  // Saved: species seen (bits 0-6) and chapters shown (bit 8 + room id) in seen (key doc);
  // species 7-10 in seen2 (key doc2, bit kind - 7).
  seen = 0;
  seen2 = 0;
  // Set by main each step: the narrator is speaking.
  speaking = false;
  // Set by main each step: Mu's caption is up in the top bar. The stamp waits for it.
  muSpeaking = false;
  // Set by the world: a gear card is up. The two cards share the top of the picture, so the
  // species card holds its time and shows after it.
  cardWait = false;
  // Main turns the layer on in the browser; headless runs leave it off (no chapter pauses).
  on = false;
  // Letterbox 0..1, and steps left to hold it after a line.
  boxK = 0;
  // Batch 137: the bars' height, logical px; main raises it on small screens so two caption
  // lines fit inside the bottom bar (CONFIG.doc.bar at least).
  barPx: number = D.bar;
  private holdT = 0;
  private stampT = -1;
  private stampRoom = 0;
  private lastRoom = -1;
  chapT = -1;
  private chapRoom = 0;
  cardT = -1;
  cardKind = 0;
  // Where the card's creature is (room px), updated by the world while the card shows.
  cardX = 0;
  cardY = 0;
  // Batch 146 (owner 2026-12-18): a creature that reaches up near the card (Mu's turret) gives
  // a keep-out span, room px (x0..x1, top y); the card then sits on the side clear of it and
  // draws no pointer line across the body. keepOn false: none (small creatures).
  keepOn = false;
  keepX0 = 0;
  keepX1 = 0;
  keepY = 0;
  // The side the card sits on (false: CONFIG.doc.card.x; true: CONFIG.doc.cardLeftX).
  cardLeft = false;
  cards = 0;
  chapters = 0;
  // Called when seen changes, so main can save it.
  onSeen: (() => void) | null = null;
  private readonly box = new Float32Array(4);
  private readonly stampSteps = Math.round(D.stampS * HZ);
  private readonly chapSteps = Math.round(D.chapterS * HZ);
  private readonly cardSteps = Math.round(D.cardS * HZ);
  private readonly holdSteps = Math.round(D.barHoldS * HZ);
  private readonly easeK = 1 / Math.max(1, D.barEaseS * HZ);

  // Save flags in and out (keys doc and doc2; a missing key is 0, as in a save from before batch 94).
  load(f: Readonly<Record<string, number>>): void {
    this.seen = f['doc'] ?? 0;
    this.seen2 = f['doc2'] ?? 0;
  }
  store(f: Record<string, number>): void {
    f['doc'] = this.seen;
    f['doc2'] = this.seen2;
  }

  // A room entry: the stamp on a new room; the chapter card on a first visit.
  enter(roomId: number): void {
    if (!this.on || roomId === this.lastRoom) return;
    this.lastRoom = roomId;
    // A room outside the table (the dev test rooms, ids 101 and up) has no stamp or chapter.
    if ((STAMP[roomId] ?? null) !== null) {
      this.stampT = 0;
      this.stampRoom = roomId;
    }
    const bit = 1 << (CHAP_BIT + roomId);
    if ((CH_TITLE[roomId] ?? null) !== null && (this.seen & bit) === 0) {
      this.seen |= bit;
      this.chapT = 0;
      this.chapRoom = roomId;
      this.chapters++;
      if (this.onSeen !== null) this.onSeen();
    }
  }

  // @hot
  // Play waits while the chapter card is up.
  blocking(): boolean {
    return this.chapT >= 0;
  }

  // Whether a species card has been shown (kind 0-10).
  saw(kind: number): boolean {
    return kind < SEEN2_FROM ? (this.seen & (1 << kind)) !== 0 : (this.seen2 & (1 << (kind - SEEN2_FROM))) !== 0;
  }

  // A creature in view (kind, room px): its card the first time.
  // Batch 146: kx0, kx1, ky (room px) give the creature's keep-out span when kx1 > kx0.
  sight(kind: number, x: number, y: number, kx0 = 0, kx1 = 0, ky = 0): void {
    if (!this.on) return;
    if (this.cardT >= 0 && this.cardKind === kind) {
      this.cardX = x;
      this.cardY = y;
      this.setKeep(kx0, kx1, ky);
      return;
    }
    if (this.saw(kind) || this.cardT >= 0 || this.chapT >= 0 || this.cardWait) return;
    if (kind < SEEN2_FROM) this.seen |= 1 << kind;
    else this.seen2 |= 1 << (kind - SEEN2_FROM);
    this.cardT = 0;
    this.cardKind = kind;
    this.cardX = x;
    this.cardY = y;
    this.setKeep(kx0, kx1, ky);
    this.cardLeft = false;
    this.cards++;
    if (this.onSeen !== null) this.onSeen();
  }

  private setKeep(kx0: number, kx1: number, ky: number): void {
    this.keepOn = kx1 > kx0;
    this.keepX0 = kx0;
    this.keepX1 = kx1;
    this.keepY = ky;
  }

  // Batch 146: the card's whole footprint this frame (box, the scale bar hung under it, its
  // label), screen px, into out [x, y, w, h]; picks the side clear of the keep-out span (it
  // moves only when its side is covered and the other is clear). Returns whether the scale
  // bar hangs under the card (no room under the creature's feet).
  cardBox(camX: number, camY: number, out: Float32Array): boolean {
    const c = D.card;
    const hang = this.keepOn || this.cardY - camY + D.scaleUnderPx > VH - this.barPx;
    const h = hang ? c.h + D.scaleCardGapPx + D.scaleLabelPx : c.h;
    if (this.keepOn) {
      const k0 = this.keepX0 - camX - D.cardKeepGapPx;
      const k1 = this.keepX1 - camX + D.cardKeepGapPx;
      const ky = this.keepY - camY - D.cardKeepGapPx;
      const here = this.cardLeft ? D.cardLeftX : c.x;
      const there = this.cardLeft ? c.x : D.cardLeftX;
      const hereClear = c.y + h <= ky || here + c.w <= k0 || here >= k1;
      const thereClear = c.y + h <= ky || there + c.w <= k0 || there >= k1;
      if (!hereClear && thereClear) this.cardLeft = !this.cardLeft;
    }
    out[0] = this.cardLeft ? D.cardLeftX : c.x;
    out[1] = c.y;
    out[2] = c.w;
    out[3] = h;
    return hang;
  }

  step(): void {
    if (this.speaking) this.holdT = this.holdSteps;
    else if (this.holdT > 0) this.holdT--;
    const target = this.holdT > 0 ? 1 : 0;
    this.boxK += target > this.boxK ? Math.min(this.easeK, target - this.boxK) : -Math.min(this.easeK, this.boxK - target);
    if (this.stampT >= 0 && !this.muSpeaking && ++this.stampT >= this.stampSteps) this.stampT = -1;
    if (this.chapT >= 0 && ++this.chapT >= this.chapSteps) this.chapT = -1;
    if (this.cardT >= 0 && this.chapT < 0 && !this.cardWait && ++this.cardT >= this.cardSteps) this.cardT = -1;
  }

  // Screen space, after the world. camX, camY: the view's room offset. bigText: the larger
  // stamp for a phone's small picture. Returns draw calls.
  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, bigText = false): number {
    let calls = 0;
    if (this.boxK > 0) {
      const h = this.barPx * this.boxK;
      ctx.fillStyle = D.barCol;
      ctx.fillRect(0, 0, VS.w, h);
      ctx.fillRect(0, VH - h, VS.w, h);
      calls += 2;
    }
    if (this.stampT >= 0 && !this.muSpeaking) calls += this.drawStamp(ctx, bigText);
    if (this.cardT >= 0 && this.chapT < 0 && !this.cardWait) calls += this.drawCard(ctx, camX, camY);
    return calls;
  }

  // Over everything, the HUD included.
  drawChapter(ctx: CanvasRenderingContext2D): number {
    if (this.chapT < 0) return 0;
    const r = this.chapRoom;
    const f = D.chapterFadeS * HZ;
    const t = this.chapT;
    ctx.globalAlpha = t < f ? t / f : t > this.chapSteps - f ? (this.chapSteps - t) / f : 1;
    ctx.fillStyle = D.chapBack;
    ctx.fillRect(0, 0, VS.w, VH);
    ctx.fillStyle = D.chapGlow;
    ctx.fillRect(VS.w / 2 - 360, VH / 2 - 120, 720, 240);
    ctx.textAlign = 'center';
    ctx.fillStyle = D.chapDim;
    ctx.font = D.chapNum;
    ctx.fillText(STRINGS[CH_NUM[r]!], VS.w / 2, VH / 2 - 44);
    ctx.fillStyle = D.chapRule;
    ctx.fillRect(VS.w / 2 - 28, VH / 2 - 32, 56, 1.5);
    ctx.fillStyle = D.chapText;
    ctx.font = D.chapTitle;
    ctx.fillText(STRINGS[CH_TITLE[r]!], VS.w / 2, VH / 2 + 12);
    ctx.fillStyle = D.chapDim;
    ctx.font = D.chapSub;
    ctx.fillText(STRINGS[CH_SUB[r]!], VS.w / 2, VH / 2 + 46);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
    return 7;
  }

  private drawStamp(ctx: CanvasRenderingContext2D, bigText: boolean): number {
    const f = D.stampFadeS * HZ;
    const t = this.stampT;
    ctx.globalAlpha = t < f ? t / f : t > this.stampSteps - f ? (this.stampSteps - t) / f : 1;
    const text = STRINGS[STAMP[this.stampRoom]!];
    let x = VS.w / 2;
    if (bigText) {
      const w = text.length * D.stampPlateCharPx + D.stampPlatePadPx * 2;
      x = Math.max(x, D.hudLeftPx + w / 2);
      ctx.fillStyle = CONFIG.world.colHudPlate;
      ctx.fillRect(x - w / 2, D.stampPlateY, w, D.stampPlateH);
    }
    ctx.font = bigText ? D.stampFontTouch : D.stampFont;
    ctx.fillStyle = D.stampCol;
    ctx.textAlign = 'center';
    ctx.fillText(text, x, bigText ? D.stampYTouch : D.stampY);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
    return bigText ? 2 : 1;
  }

  private drawCard(ctx: CanvasRenderingContext2D, camX: number, camY: number): number {
    const b = this.box;
    const under = !this.cardBox(camX, camY, b);
    const c = D.card;
    const cx = b[0]!;
    const k = this.cardKind;
    const x = this.cardX - camX;
    const y = this.cardY - camY;
    ctx.fillStyle = D.cardBack;
    ctx.fillRect(cx, c.y, c.w, c.h);
    ctx.strokeStyle = D.cardFrame;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
    ctx.fillStyle = D.cardText;
    ctx.textAlign = 'left';
    ctx.font = D.cardTitle;
    ctx.fillText(STRINGS[C_TITLE[k]!], cx + 14, c.y + 26);
    ctx.font = D.cardLatin;
    ctx.fillText(STRINGS[C_LATIN[k]!], cx + 14, c.y + 46);
    ctx.font = D.cardNote;
    ctx.fillStyle = D.cardDim;
    ctx.fillText(STRINGS[C_A[k]!], cx + 14, c.y + 72);
    ctx.fillText(STRINGS[C_B[k]!], cx + 14, c.y + 92);
    // The pointer line to the creature and the scale bar under it. Batch 138 (owner playtest
    // 2026-12-14: the "1 mm" label touched the subtitle line): when the letterbox bar leaves
    // no room under the creature's feet, the scale bar hangs under the card instead, where the
    // pointer leaves it (above a big creature's body it would cover the body).
    // Batch 146: a creature with a keep-out span gets no pointer line (it would cross its body).
    const sx = under ? x : cx + D.scalePx / 2 + 14;
    const by = under ? y + 22 : c.y + c.h + D.scaleCardGapPx;
    if (!this.keepOn) {
      ctx.strokeStyle = D.cardFrame;
      ctx.beginPath();
      ctx.moveTo(cx + 60, c.y + c.h);
      ctx.lineTo(x, y - 34);
      ctx.stroke();
    }
    const s = D.scalePx / 2;
    ctx.strokeStyle = D.cardText;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx - s, by);
    ctx.lineTo(sx + s, by);
    ctx.moveTo(sx - s, by - 4);
    ctx.lineTo(sx - s, by + 4);
    ctx.moveTo(sx + s, by - 4);
    ctx.lineTo(sx + s, by + 4);
    ctx.stroke();
    ctx.font = D.stampFont;
    ctx.fillStyle = D.cardText;
    ctx.textAlign = 'center';
    ctx.fillText(STRINGS['doc.scale'], sx, by + 18);
    ctx.textAlign = 'left';
    return 12;
  }
  // @hot-end
}
