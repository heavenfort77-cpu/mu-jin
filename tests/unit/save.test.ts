import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { SaveStore, checksum, decodeCode, encodeCode, freshSave, normalise, type StorageLike } from '../../src/core/save';

class Mem implements StorageLike {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
class Broken implements StorageLike {
  getItem(): string | null { throw new Error('blocked'); }
  setItem(): void { throw new Error('blocked'); }
  removeItem(): void { throw new Error('blocked'); }
}

describe('save', () => {
  it('round-trips through storage', () => {
    const st = new Mem();
    const a = new SaveStore(st);
    expect(a.boot()).toBe(true);
    a.data.flags['cableA'] = 1;
    a.data.bench = 'hub';
    expect(a.write()).toBe(true);
    const b = new SaveStore(st);
    b.boot();
    expect(b.data.flags['cableA']).toBe(1);
    expect(b.data.bench).toBe('hub');
  });
  it('soft changes wait for the next write or flush (batch 140)', () => {
    const st = new Mem();
    const a = new SaveStore(st);
    a.boot();
    expect(a.flush()).toBe(false);
    expect(a.writes).toBe(0);
    a.data.flags['nar0'] = 5;
    a.soft();
    expect(a.dirty).toBe(true);
    expect(st.m.has(CONFIG.save.storageKey)).toBe(false);
    expect(a.flush()).toBe(true);
    expect(a.dirty).toBe(false);
    expect(a.writes).toBe(1);
    expect(a.flush()).toBe(false);
    a.data.flags['nar0'] = 7;
    a.soft();
    // A hard save carries the waiting change and clears the mark.
    expect(a.write()).toBe(true);
    expect(a.dirty).toBe(false);
    const b = new SaveStore(st);
    b.boot();
    expect(b.data.flags['nar0']).toBe(7);
  });
  it('a failed write keeps the soft change waiting (batch 140)', () => {
    const a = new SaveStore(new Broken());
    a.boot();
    a.soft();
    expect(a.flush()).toBe(false);
    expect(a.dirty).toBe(true);
  });
  it('reports blocked or missing storage (decision 78) without throwing', () => {
    const a = new SaveStore(new Broken());
    expect(a.boot()).toBe(false);
    expect(a.write()).toBe(false);
    expect(new SaveStore(null).boot()).toBe(false);
  });
  it('save code round-trips, including non-ASCII', () => {
    const d = freshSave();
    d.flags['無塵'] = 3;
    d.bench = 'den';
    const back = decodeCode(encodeCode(d));
    expect(back).toEqual(d);
  });
  it('rejects tampered, foreign and newer codes', () => {
    const c = encodeCode(freshSave());
    expect(decodeCode(c.slice(0, -1) + (c.endsWith('0') ? '1' : '0'))).toBeNull();
    expect(decodeCode('hello')).toBeNull();
    expect(decodeCode(CONFIG.save.codePrefix + '!!!.00000000')).toBeNull();
    const newer = JSON.stringify({ ...freshSave(), v: CONFIG.save.version + 1 });
    expect(normalise(JSON.parse(newer))).toBeNull();
    expect(checksum('a')).toMatch(/^[0-9a-f]{8}$/);
  });
  it('upgrades older saves through the chain, never wipes (decision 77)', () => {
    const old = { v: CONFIG.save.version - 1, oldFlags: { x: 1 } };
    const ups = { [CONFIG.save.version - 1]: (d: Record<string, unknown>) => ({ v: (d.v as number) + 1, flags: d.oldFlags }) };
    expect(normalise(old, ups)?.flags).toEqual({ x: 1 });
    expect(normalise(old, {})).toBeNull();
  });
  it('new game keeps settings', () => {
    const a = new SaveStore(new Mem());
    a.boot();
    a.data.settings.voice = false;
    a.data.flags['k'] = 1;
    a.clear();
    expect(a.data.flags).toEqual({});
    expect(a.data.settings.voice).toBe(false);
  });
});
