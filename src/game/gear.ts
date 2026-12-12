// Gear beyond the weapon (batch 15, GDD 4 and 6): the Knight's Bottle-cap Shell and three
// trinkets, pockets (4 in T0, a trinket takes 2), the armor sum and its damage reduction, the
// Knight 2-piece bonus, and the nest loadout panel (Down while resting). Ownership is in the
// world's gains; what is worn is here and saved by main.

import { CONFIG, str, type StringKey } from '../config';
import { Gain } from './gains';

const K = CONFIG.knight;

// Wearable items: index into the arrays below; gain = Gain.Shell + index.
export const ITEM_COUNT = 4;
export const ITEM_SHELL = 0;
const ITEM_KEYS: readonly StringKey[] = ['gear.shell', 'gear.button', 'gear.penny', 'gear.paperclip'];
export const ITEM_CARDS: readonly StringKey[] = ['card.shell', 'card.button', 'card.penny', 'card.paperclip'];
const WEAPON_KEYS: readonly StringKey[] = ['gear.needle', 'gear.lens', 'gear.shield'];

// Damage after armor (GDD 4): DR = A/(A+100) capped, rounded to the nearest wisp, minimum 1.
export function armorDamage(wisps: number, armor: number): number {
  const dr = Math.min(K.drCap, armor / (armor + 100));
  const d = Math.round(wisps * (1 - dr));
  return d < 1 ? 1 : d;
}

export class Gear {
  // Worn flags per item (only owned items can be worn).
  readonly worn = new Uint8Array(ITEM_COUNT);
  // Loadout panel: open, cursor row, rows shown (built when opened).
  open = false;
  cursor = 0;
  rowCount = 0;
  readonly rows = new Int8Array(ITEM_COUNT + 1);
  // The panel's footer, rebuilt only when the loadout changes (no strings per frame).
  private footer = '';

  // Pockets used by worn trinkets (the Shell is armor: no pocket cost, GDD 6).
  pocketsUsed(): number {
    let n = 0;
    for (let i = 1; i < ITEM_COUNT; i++) n += this.worn[i]! * K.pocketsPer;
    return n;
  }

  armor(gains: Uint8Array): number {
    let a = 0;
    for (let i = 0; i < ITEM_COUNT; i++) if (this.worn[i] === 1 && gains[Gain.Shell + i] === 1) a += K.armorPer;
    return a;
  }

  // Knight pieces worn (the Thimble Shield as weapon counts).
  knightPieces(gains: Uint8Array, shieldInHand: boolean): number {
    let n = shieldInHand ? 1 : 0;
    for (let i = 0; i < ITEM_COUNT; i++) if (this.worn[i] === 1 && gains[Gain.Shell + i] === 1) n++;
    return n;
  }

  // A new item picked up is worn at once when it fits (the Shell always fits).
  autoWear(item: number): void {
    if (item === ITEM_SHELL || this.pocketsUsed() + K.pocketsPer <= K.pockets) this.worn[item] = 1;
  }

  // Toggle an item; a trinket goes on only if its pockets are free. True if it changed.
  toggle(item: number): boolean {
    if (this.worn[item] === 1) {
      this.worn[item] = 0;
      return true;
    }
    if (item !== ITEM_SHELL && this.pocketsUsed() + K.pocketsPer > K.pockets) return false;
    this.worn[item] = 1;
    return true;
  }

  // Bitmask for the save, and back.
  mask(): number {
    let m = 0;
    for (let i = 0; i < ITEM_COUNT; i++) m |= this.worn[i]! << i;
    return m;
  }

  setMask(m: number): void {
    for (let i = 0; i < ITEM_COUNT; i++) this.worn[i] = (m >> i) & 1;
  }

  // Open the panel: row 0 is the weapon; then each owned item.
  openPanel(gains: Uint8Array): void {
    this.open = true;
    this.cursor = 0;
    this.rows[0] = -1;
    let n = 1;
    for (let i = 0; i < ITEM_COUNT; i++) if (gains[Gain.Shell + i] === 1) this.rows[n++] = i;
    this.rowCount = n;
    this.refresh(gains);
  }

  refresh(gains: Uint8Array): void {
    this.footer = str('gear.pockets') + ' ' + this.pocketsUsed() + '/' + K.pockets + '   ' + str('gear.armor') + ' ' + this.armor(gains);
  }

  // Screen space: the panel over the nest.
  draw(ctx: CanvasRenderingContext2D, weapon: number, touch: boolean): number {
    if (!this.open) return 0;
    const h = K.rowH * (this.rowCount + 3);
    ctx.fillStyle = K.colPanel;
    ctx.fillRect(K.panelX, K.panelY, K.panelW, h);
    ctx.font = K.panelFont;
    ctx.textAlign = 'left';
    ctx.fillStyle = K.colPanelCursor;
    ctx.fillRect(K.panelX, K.panelY + K.rowH * (this.cursor + 1), K.panelW, K.rowH);
    ctx.fillStyle = K.colPanelText;
    ctx.fillText(str('gear.title'), K.panelX + 12, K.panelY + K.rowH * 0.7);
    for (let r = 0; r < this.rowCount; r++) {
      const y = K.panelY + K.rowH * (r + 1.7);
      const item = this.rows[r]!;
      if (item < 0) {
        ctx.fillStyle = K.colPanelText;
        ctx.fillText(str('gear.weapon'), K.panelX + 12, y);
        ctx.fillText(str(WEAPON_KEYS[weapon]!), K.panelX + 120, y);
        continue;
      }
      const on = this.worn[item] === 1;
      ctx.fillStyle = on ? K.colPanelText : K.colPanelDim;
      ctx.fillText(str(ITEM_KEYS[item]!), K.panelX + 12, y);
      ctx.fillText(str(on ? 'gear.on' : 'gear.off'), K.panelX + K.panelW - 44, y);
    }
    const y2 = K.panelY + K.rowH * (this.rowCount + 1.7);
    ctx.fillStyle = K.colPanelDim;
    ctx.fillText(this.footer, K.panelX + 12, y2);
    ctx.fillText(str(touch ? 'gear.helpTouch' : 'gear.help'), K.panelX + 12, y2 + K.rowH);
    return 3 + this.rowCount;
  }
}
