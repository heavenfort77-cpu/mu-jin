// Gear beyond the weapon (batch 15, GDD 4 and 6; the Rogue set in batch 27): the Knight's
// Bottle-cap Shell and three trinkets, the Rogue's Tissue Cloak and three trinkets, one armor
// slot, pockets (4 in T0, 6 once the Warden crumbles; a trinket takes 2), the armor sum and
// its damage reduction, pieces per Way, and the nest loadout panel (Down while resting).
// Ownership is in the world's gains; what is worn is here and saved by main.

import { CONFIG, str, type StringKey } from '../config';
import { Gain } from './gains';

const K = CONFIG.knight;

// Ways (GDD 6) that have pieces so far.
export const Way = { Knight: 0, Rogue: 1, Mage: 2, Archer: 3 } as const;

// Wearable items, by index. The save keeps one worn bit per index, so new items go at the end.
export const ITEM_COUNT = 16;
export const ITEM_SHELL = 0;
export const ITEM_CLOAK = 4;
export const ITEM_SHAVING = 5;
export const ITEM_WATCH = 6;
export const ITEM_DRYER = 7;
// Batch 42: the Static Mage's armor and trinkets.
export const ITEM_ROBE = 8;
export const ITEM_BATTERY = 9;
export const ITEM_BALLOON = 10;
export const ITEM_RUBBER = 11;
// Batch 44: the Lens Archer's armor and trinkets.
export const ITEM_GOGGLES = 12;
export const ITEM_SPOON = 13;
export const ITEM_GLOWSTAR = 14;
export const ITEM_FOIL = 15;
export const ITEM_GAIN: readonly number[] = [
  Gain.Shell, Gain.Button, Gain.Penny, Gain.Paperclip,
  Gain.Cloak, Gain.Shaving, Gain.WatchGear, Gain.Dryer,
  Gain.Robe, Gain.Battery, Gain.Balloon, Gain.Rubber,
  Gain.Goggles, Gain.Spoon, Gain.Glowstar, Gain.Foil,
];
const ITEM_WAY: readonly number[] = [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3];
// Armors share the one armor slot and cost no pockets; the rest are trinkets.
const ITEM_ARMOR: readonly number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const ITEM_KEYS: readonly StringKey[] = [
  'gear.shell', 'gear.button', 'gear.penny', 'gear.paperclip',
  'gear.cloak', 'gear.shaving', 'gear.watch', 'gear.dryer',
  'gear.robe', 'gear.battery', 'gear.balloon', 'gear.rubber',
  'gear.goggles', 'gear.spoon', 'gear.glowstar', 'gear.foil',
];
export const ITEM_CARDS: readonly StringKey[] = [
  'card.shell', 'card.button', 'card.penny', 'card.paperclip',
  'card.cloak', 'card.shaving', 'card.watch', 'card.dryer',
  'card.robe', 'card.battery', 'card.balloon', 'card.rubber',
  'card.goggles', 'card.spoon', 'card.glowstar', 'card.foil',
];
const WEAPON_KEYS: readonly StringKey[] = ['gear.needle', 'gear.lens', 'gear.shield', 'gear.pin', 'gear.wire'];

// The wearable item a gain is (-1 if it is not one).
export function itemOfGain(gain: number): number {
  for (let i = 0; i < ITEM_COUNT; i++) if (ITEM_GAIN[i] === gain) return i;
  return -1;
}

export function isArmor(item: number): boolean {
  return ITEM_ARMOR[item] === 1;
}

// Damage after armor (GDD 4): DR = A/(A+100) capped, rounded to the nearest wisp, minimum 1.
export function armorDamage(wisps: number, armor: number): number {
  const dr = Math.min(K.drCap, armor / (armor + 100));
  const d = Math.round(wisps * (1 - dr));
  return d < 1 ? 1 : d;
}

export class Gear {
  // Worn flags per item (only owned items can be worn).
  readonly worn = new Uint8Array(ITEM_COUNT);
  // Pockets now: K.pockets in T0, CONFIG.rogue.pocketsT1 once the Warden crumbles (the world sets it).
  pockets: number = K.pockets;
  // Loadout panel: open, cursor row, rows shown (built when opened).
  open = false;
  cursor = 0;
  rowCount = 0;
  readonly rows = new Int8Array(ITEM_COUNT + 1);
  // The panel's footer, rebuilt only when the loadout changes (no strings per frame).
  private footer = '';

  // Pockets used by worn trinkets (armor costs none, GDD 6).
  pocketsUsed(): number {
    let n = 0;
    for (let i = 0; i < ITEM_COUNT; i++) if (ITEM_ARMOR[i] === 0) n += this.worn[i]! * K.pocketsPer;
    return n;
  }

  // Knight plate (GDD 6): armor per worn Knight piece (the Shell and each Knight trinket).
  armor(gains: Uint8Array): number {
    let a = 0;
    for (let i = 0; i < ITEM_COUNT; i++) if (ITEM_WAY[i] === Way.Knight && this.worn[i] === 1 && gains[ITEM_GAIN[i]!] === 1) a += K.armorPer;
    return a;
  }

  // Pieces of one Way worn, plus 1 when that Way's weapon is in hand.
  pieces(way: number, gains: Uint8Array, weaponInHand: boolean): number {
    let n = weaponInHand ? 1 : 0;
    for (let i = 0; i < ITEM_COUNT; i++) if (ITEM_WAY[i] === way && this.worn[i] === 1 && gains[ITEM_GAIN[i]!] === 1) n++;
    return n;
  }

  // Kept for the batch 15 callers and tests.
  knightPieces(gains: Uint8Array, shieldInHand: boolean): number {
    return this.pieces(Way.Knight, gains, shieldInHand);
  }

  // Worn and owned.
  wearing(item: number, gains: Uint8Array): boolean {
    return this.worn[item] === 1 && gains[ITEM_GAIN[item]!] === 1;
  }

  private armorWorn(): number {
    for (let i = 0; i < ITEM_COUNT; i++) if (ITEM_ARMOR[i] === 1 && this.worn[i] === 1) return i;
    return -1;
  }

  // A new item picked up is worn at once when it fits: an armor when the slot is empty, a
  // trinket when its pockets are free.
  autoWear(item: number): void {
    if (ITEM_ARMOR[item] === 1) {
      if (this.armorWorn() < 0) this.worn[item] = 1;
      return;
    }
    if (this.pocketsUsed() + K.pocketsPer <= this.pockets) this.worn[item] = 1;
  }

  // Toggle an item. An armor swaps out the worn armor; a trinket goes on only if its pockets
  // are free. True if it changed.
  toggle(item: number): boolean {
    if (this.worn[item] === 1) {
      this.worn[item] = 0;
      return true;
    }
    if (ITEM_ARMOR[item] === 1) {
      const on = this.armorWorn();
      if (on >= 0) this.worn[on] = 0;
    } else if (this.pocketsUsed() + K.pocketsPer > this.pockets) return false;
    this.worn[item] = 1;
    return true;
  }

  // Bitmask for the save, and back. Older saves hold 4 bits; the new bits read as 0.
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
    for (let i = 0; i < ITEM_COUNT; i++) if (gains[ITEM_GAIN[i]!] === 1) this.rows[n++] = i;
    this.rowCount = n;
    this.refresh(gains);
  }

  refresh(gains: Uint8Array): void {
    this.footer = str('gear.pockets') + ' ' + this.pocketsUsed() + '/' + this.pockets + '   ' + str('gear.armor') + ' ' + this.armor(gains);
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
