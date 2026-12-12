// Control hints (decision 149, owner, 2026-12-12: "there no tutorial"): a dark plate with
// the control and the action, readable over any backdrop. Width comes from the text length
// (no measureText per frame: it allocates).

import { CONFIG } from '../config';

const W = CONFIG.world;
// Built once (a string made per frame allocates).
export const HINT_FONT = '600 ' + W.hintFontPx + 'px system-ui, sans-serif';

// @hot
// Draws one plate centred on x with its text baseline at y; returns draw calls.
export function drawPlate(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): number {
  const w = text.length * W.hintCharPx + W.hintPadPx * 2;
  const h = W.hintFontPx + W.hintPadPx;
  ctx.fillStyle = W.colHintPlate;
  ctx.fillRect(x - w / 2, y - h + W.hintPadPx / 2, w, h);
  ctx.fillStyle = W.colGlyph;
  ctx.fillText(text, x, y);
  return 2;
}
// @hot-end
