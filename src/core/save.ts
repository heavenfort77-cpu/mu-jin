// One save slot in browser storage plus a save code to copy and paste (decisions 73-78).
// Storage can be missing or blocked (itch, iPad): every access is in try/catch and a
// failed boot probe raises a one-line notice. Old saves are upgraded, never wiped.

import { CONFIG } from '../config';

export interface Settings {
  voice: boolean;
  mute: boolean;
  reduceFlash: boolean;
  // Playtest 2026-12-26: the music alone (mute covers all sound), and whether the player ever
  // set reduceFlash; until then the browser's prefers-reduced-motion decides (reduceFlashOn).
  music: boolean;
  flashChosen: boolean;
}

export function reduceFlashOn(s: Settings, systemPrefers: boolean): boolean {
  return s.flashChosen ? s.reduceFlash : systemPrefers;
}

export interface SaveData {
  v: number;
  // Rest spot (lint nest) id for Continue; null = new game. The key name is kept from before
  // decision 133 so older saves still load.
  bench: string | null;
  // Permanent gains and world flags by id.
  flags: Record<string, number>;
  settings: Settings;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export type Upgrade = (d: Record<string, unknown>) => Record<string, unknown>;

// UPGRADES[n] turns a version-n save into version n+1. Add one per format change.
export const UPGRADES: Record<number, Upgrade> = {};

export function freshSave(): SaveData {
  return { v: CONFIG.save.version, bench: null, flags: {}, settings: { voice: true, mute: false, reduceFlash: false, music: true, flashChosen: false } };
}

// FNV-1a 32-bit, as 8 hex chars.
export function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function toB64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(s: string): string {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '==='.slice((b.length + 3) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// Validates shape and upgrades older versions. Returns null for anything unusable.
export function normalise(raw: unknown, upgrades: Record<number, Upgrade> = UPGRADES): SaveData | null {
  if (typeof raw !== 'object' || raw === null) return null;
  let d = raw as Record<string, unknown>;
  if (typeof d.v !== 'number' || !Number.isInteger(d.v)) return null;
  if (d.v > CONFIG.save.version) return null;
  while ((d.v as number) < CONFIG.save.version) {
    const up = upgrades[d.v as number];
    if (up === undefined) return null;
    const from = d.v as number;
    d = up(d);
    if (d.v !== from + 1) return null;
  }
  const base = freshSave();
  const s = d.settings as Partial<Settings> | undefined;
  return {
    v: CONFIG.save.version,
    bench: typeof d.bench === 'string' ? d.bench : null,
    flags: typeof d.flags === 'object' && d.flags !== null ? (d.flags as Record<string, number>) : {},
    settings: {
      voice: typeof s?.voice === 'boolean' ? s.voice : base.settings.voice,
      mute: typeof s?.mute === 'boolean' ? s.mute : base.settings.mute,
      reduceFlash: typeof s?.reduceFlash === 'boolean' ? s.reduceFlash : base.settings.reduceFlash,
      music: typeof s?.music === 'boolean' ? s.music : base.settings.music,
      // Saves from before the switch hold reduceFlash false that nobody chose; true is a choice.
      flashChosen: typeof s?.flashChosen === 'boolean' ? s.flashChosen : s?.reduceFlash === true,
    },
  };
}

export function encodeCode(d: SaveData): string {
  const json = JSON.stringify(d);
  return CONFIG.save.codePrefix + toB64Url(json) + '.' + checksum(json);
}

export function decodeCode(code: string, upgrades: Record<number, Upgrade> = UPGRADES): SaveData | null {
  const c = code.trim();
  if (!c.startsWith(CONFIG.save.codePrefix)) return null;
  const body = c.slice(CONFIG.save.codePrefix.length);
  const dot = body.lastIndexOf('.');
  if (dot < 1) return null;
  try {
    const json = fromB64Url(body.slice(0, dot));
    if (checksum(json) !== body.slice(dot + 1)) return null;
    return normalise(JSON.parse(json), upgrades);
  } catch {
    return null;
  }
}

export function defaultStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// A code handed to the page's next load through window.name. Any name the tab or frame had is
// kept behind it and put back by takeHandover.
export function putHandover(w: { name: string }, code: string): void {
  w.name = CONFIG.save.handoverPrefix + code + '|' + w.name;
}

// The handed-over code, once ('' when there is none).
export function takeHandover(w: { name: string }): string {
  const p = CONFIG.save.handoverPrefix;
  if (!w.name.startsWith(p)) return '';
  const end = w.name.indexOf('|', p.length);
  if (end < 0) return '';
  const code = w.name.slice(p.length, end);
  w.name = w.name.slice(end + 1);
  return code;
}

export class SaveStore {
  data: SaveData = freshSave();
  // False when the boot probe failed: the game shows the save.failed notice (decision 78).
  available = false;
  // Batch 140: true while a soft change (a narrator first, a field-guide sighting) waits for
  // the next write; storage is synchronous, so those never write in the middle of play.
  dirty = false;
  // Storage writes done (read by tests: flat through a fight).
  writes = 0;
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null) {
    this.storage = storage;
  }

  // Probe storage once at boot and load the slot. Returns true if storage works.
  boot(): boolean {
    this.available = false;
    if (this.storage === null) return false;
    try {
      const k = CONFIG.save.storageKey + '.probe';
      this.storage.setItem(k, '1');
      const ok = this.storage.getItem(k) === '1';
      this.storage.removeItem(k);
      if (!ok) return false;
      this.available = true;
      const raw = this.storage.getItem(CONFIG.save.storageKey);
      if (raw !== null) {
        const d = normalise(JSON.parse(raw));
        if (d !== null) this.data = d;
      }
    } catch {
      this.available = false;
    }
    return this.available;
  }

  // Call on a nest rest and every permanent gain (decision 73). Returns false if not written.
  write(): boolean {
    if (this.storage === null || !this.available) return false;
    try {
      this.storage.setItem(CONFIG.save.storageKey, JSON.stringify(this.data));
      this.writes++;
      this.dirty = false;
      return true;
    } catch {
      return false;
    }
  }

  // A change that can wait (batch 140): kept in data, written by the next write() or flush().
  soft(): void {
    this.dirty = true;
  }

  // Writes waiting soft changes. Call where no play frame can be hurt: the pause menu, a
  // room change under the fade, a hidden or closing tab. Returns true if it wrote.
  flush(): boolean {
    if (!this.dirty) return false;
    return this.write();
  }

  code(): string {
    return encodeCode(this.data);
  }

  loadCode(code: string): boolean {
    const d = decodeCode(code);
    if (d === null) return false;
    // A code whose player never set "Less flashing" does not undo the choice made here.
    if (!d.settings.flashChosen) {
      d.settings.flashChosen = this.data.settings.flashChosen;
      d.settings.reduceFlash = this.data.settings.reduceFlash;
    }
    this.data = d;
    this.write();
    return true;
  }

  // New game (the second tap is the UI's job, decision 74).
  clear(): void {
    const keep = this.data.settings;
    this.data = freshSave();
    this.data.settings = keep;
    this.write();
  }
}
