// The bestiary (batch 142; owner 2026-12-15: "a bestiary at title screen"; the species card
// shown in play stays, "bestiary is for those who miss it"; 08:21 "i dont need number of time
// kill. bestiary just to show after meet them"). An entry opens once its creature has been
// met: the field guide's card text and the creature drawn by the game's own sprites. It reads
// the field guide's saved "seen" bits (save keys doc and doc2), so it adds nothing to the save.
// Cold code: the title screen only.

import { CONFIG, STRINGS, type StringKey } from '../config';
import { Species } from './doc';
import { Crit, type FeltArt } from './felt';
import { Kind } from './hairballs';

const BE = CONFIG.bestiary;

// The order entries are listed in (the order a run meets them).
export const BESTIARY_ORDER: readonly number[] = [
  Species.Mite, Species.Hairball, Species.Elite, Species.Matriarch, Species.Larva, Species.Warden,
  Species.Fish, Species.Flea, Species.Roach, Species.Prism, Species.Mu,
];

// Every species met, from a save's flags, as one mask (bit = Species id): the field guide
// keeps kinds 0-6 in doc (its higher bits are chapters) and kinds 7-10 in doc2.
export function metFromBits(doc: number, doc2: number): number {
  return (doc & 0x7f) | ((doc2 & 0xf) << 7);
}
export function metFromFlags(f: Readonly<Record<string, number>>): number {
  return metFromBits(f['doc'] ?? 0, f['doc2'] ?? 0);
}

export function metCount(mask: number): number {
  let n = 0;
  for (let i = 0; i < BESTIARY_ORDER.length; i++) if ((mask & (1 << BESTIARY_ORDER[i]!)) !== 0) n++;
  return n;
}

function key(prefix: string, kind: number): string {
  const k = prefix + kind;
  return k in STRINGS ? STRINGS[k as StringKey] : '';
}
// The field guide's card text for a species: title, Latin name and its two lines.
export function cardText(kind: number): readonly [string, string, string, string] {
  return [key('doc.card.title.', kind), key('doc.card.latin.', kind), key('doc.card.a.', kind), key('doc.card.b.', kind)];
}

// A species' size in game px (width, height), for fitting it into an entry's picture.
function sizeOf(kind: number): readonly [number, number] {
  switch (kind) {
    case Species.Mite: return [CONFIG.mite.halfW * 2, CONFIG.mite.h];
    case Species.Hairball: return [CONFIG.hairball.r * 2, CONFIG.hairball.r * 2];
    case Species.Elite: return [CONFIG.elite.r * 2, CONFIG.elite.r * 2];
    case Species.Matriarch: return [CONFIG.matriarch.r * 2, CONFIG.matriarch.r * 2];
    case Species.Mu: return [CONFIG.coldOpen.muW, CONFIG.coldOpen.muH];
    case Species.Larva: return [CONFIG.warden.larvaW, CONFIG.warden.larvaH];
    case Species.Warden: return [CONFIG.warden.wardenW, CONFIG.warden.wardenH];
    case Species.Fish: return [CONFIG.silverfish.halfW * 2, CONFIG.silverfish.h];
    case Species.Flea: return [CONFIG.flea.halfW * 2, CONFIG.flea.h];
    case Species.Roach: return [CONFIG.roach.halfW * 2, CONFIG.roach.h];
    default: return [CONFIG.prism.w, CONFIG.prism.h];
  }
}

// Batch 143: sizes for the size bar. A species' longest side and the dustball's (felt fluff
// at full health, as drawn in play), game px; mm by the field guide's ruler (CONFIG.doc.scalePx).
export function lengthPx(kind: number): number {
  const s = sizeOf(kind);
  return Math.max(s[0], s[1]);
}
export function dustLengthPx(): number {
  return CONFIG.felt.fluffR * 2 * CONFIG.felt.dustK;
}
// The size bar's full track: the longest creature in the bestiary.
export function trackPx(): number {
  let m = dustLengthPx();
  for (const k of BESTIARY_ORDER) m = Math.max(m, lengthPx(k));
  return m;
}
export function mmText(px: number): string {
  return (px / CONFIG.doc.scalePx).toFixed(1) + ' ' + STRINGS['best.mm'];
}

// Draws one species into a picture of w x h canvas px, feet on the picture's floor line, as
// large as fits (never more than BE.maxZoom times its size in play). drawMu draws Mu with its
// feet at (0, 0) and its middle at x 0. Returns false if the sprites are not baked.
export function drawSpecimen(ctx: CanvasRenderingContext2D, art: FeltArt, kind: number, w: number, h: number, drawMu: (c: CanvasRenderingContext2D) => void): boolean {
  if (art.crit === null || art.hair === null || art.mites === null) return false;
  const s = sizeOf(kind);
  const k = Math.min(BE.maxZoom * (w / BE.picW), (w * BE.fill) / s[0], (h * BE.fill) / s[1]);
  const floor = h * BE.floorK;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  // Feet at the floor line; a creature taller than the room above it is centred instead.
  const fy = Math.min(floor, h / 2 + (s[1] * k) / 2);
  ctx.setTransform(k, 0, 0, k, w / 2, Math.max(fy, s[1] * k + (h - s[1] * k) / 2));
  switch (kind) {
    case Species.Mite: art.drawMite(ctx, 0, 0, 1, 0, 1, 1); break;
    case Species.Hairball: art.drawHair(ctx, Kind.Hairball, 0, 0, -s[1] / 2, s[0] / 2, s[1] / 2, 0); break;
    case Species.Elite: art.drawHair(ctx, Kind.Elite, 0, 0, -s[1] / 2, s[0] / 2, s[1] / 2, 0); break;
    case Species.Matriarch: art.drawHair(ctx, Kind.Matriarch, 0, 0, -s[1] / 2, s[0] / 2, s[1] / 2, 0); break;
    case Species.Mu: drawMu(ctx); break;
    case Species.Larva: art.drawCrit(ctx, Crit.LarvaAmbush, 0, 0, s[0], s[1], 1); break;
    case Species.Warden: art.drawCrit(ctx, Crit.Warden, 0, 0, s[0], s[1], 1); break;
    case Species.Fish: art.drawCrit(ctx, Crit.Fish, 0, 0, s[0], s[1], 1); break;
    case Species.Flea: art.drawCrit(ctx, Crit.Flea, 0, 0, s[0], s[1], 1); break;
    case Species.Roach: art.drawCrit(ctx, Crit.Roach, 0, 0, s[0], s[1], 1); break;
    default: art.drawPrism(ctx, Crit.Prism, 0, 0, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return true;
}
