import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG, STRINGS } from '../../src/config';
import { FixedLoop } from '../../src/core/loop';
import { Pool, type Pooled } from '../../src/core/pool';
import { Camera } from '../../src/core/camera';
import { readStick, type StickOut } from '../../src/core/input';
import { PerfMeter, perfRequested } from '../../src/core/perf';

describe('FixedLoop', () => {
  const mk = () => new FixedLoop(60, 0.05, 60, 4);
  it('runs one 60 Hz step per 60 Hz frame and interpolates', () => {
    const l = mk();
    let steps = 0;
    let alpha = -1;
    const h = { step: () => steps++, draw: (a: number) => (alpha = a) };
    for (let i = 0; i <= 60; i++) l.frame(i * (1000 / 60), h);
    expect(steps).toBe(60);
    expect(alpha).toBeGreaterThanOrEqual(0);
    expect(alpha).toBeLessThan(1);
  });
  it('caps drawing at 60 on a 120 Hz screen without losing steps', () => {
    const l = mk();
    let steps = 0;
    let draws = 0;
    const h = { step: () => steps++, draw: () => draws++ };
    for (let i = 0; i <= 240; i++) l.frame(i * (1000 / 120), h);
    expect(draws).toBeGreaterThanOrEqual(119);
    expect(draws).toBeLessThanOrEqual(121);
    expect(steps).toBeGreaterThanOrEqual(119);
    expect(steps).toBeLessThanOrEqual(120);
  });
  it('clamps a long stall to 0.05 s (3 steps)', () => {
    const l = mk();
    let steps = 0;
    const h = { step: () => steps++, draw: () => undefined };
    l.frame(0, h);
    l.frame(2000, h);
    expect(steps).toBe(3);
  });
  it('runs nothing while paused and ignores the paused gap', () => {
    const l = mk();
    let steps = 0;
    const h = { step: () => steps++, draw: () => undefined };
    l.frame(0, h);
    l.paused = true;
    l.frame(500, h);
    expect(steps).toBe(0);
    l.paused = false;
    l.resetClock();
    l.frame(5000, h);
    expect(steps).toBe(0);
    l.frame(5000 + 1000 / 60, h);
    expect(steps).toBe(1);
  });
});

describe('Pool', () => {
  interface It extends Pooled { v: number }
  it('never grows, counts misses, resets on release', () => {
    let made = 0;
    const p = new Pool<It>(4, () => (made++, { alive: false, activeIndex: -1, v: 0 }), (i) => (i.v = 0));
    const got: It[] = [];
    for (let i = 0; i < 6; i++) {
      const it = p.acquire();
      if (it) { it.v = 9; got.push(it); }
    }
    expect(made).toBe(4);
    expect(got.length).toBe(4);
    expect(p.misses).toBe(2);
    p.release(got[1]!);
    expect(got[1]!.v).toBe(0);
    expect(p.count).toBe(3);
    for (let i = 0; i < p.count; i++) expect(p.active[i]!.activeIndex).toBe(i);
    p.release(got[1]!);
    expect(p.count).toBe(3);
    p.releaseAll();
    expect(p.count).toBe(0);
    expect(p.acquire()).not.toBeNull();
  });
});

describe('Camera', () => {
  it('caps rooms at 4 screens and clamps at room edges', () => {
    const c = new Camera(960, 540, CONFIG.camera);
    expect(c.setRoom(960 * 5, 540)).toBe(false);
    expect(c.roomW).toBe(960 * 4);
    c.setRoom(1920, 1080);
    c.snap(0, 0);
    expect(c.x).toBe(0);
    expect(c.y).toBe(0);
    c.snap(5000, 5000);
    expect(c.x).toBe(960);
    expect(c.y).toBe(540);
  });
  it('looks ahead toward the facing side', () => {
    const c = new Camera(960, 540, CONFIG.camera);
    c.setRoom(3840, 540);
    c.snap(1920, 270);
    for (let i = 0; i < 600; i++) c.follow(1920, 270, 1);
    expect(c.x - (1920 - 480)).toBeGreaterThan(CONFIG.camera.lookAheadPx * 0.9);
  });
  it('the view stays put once the dustball stands still (no drift back to centre)', () => {
    const c = new Camera(960, 540, CONFIG.camera);
    c.setRoom(3840, 540);
    c.snap(1920, 270);
    for (let i = 0; i < 600; i++) c.follow(1920, 270, -1);
    for (let i = 0; i < 60; i++) c.follow(1920, 270, 0);
    const settled = c.x;
    for (let i = 0; i < 300; i++) c.follow(1920, 270, 0);
    expect(Math.abs(c.x - settled)).toBeLessThan(0.5);
  });
});

describe('readStick Down zone (decision 49)', () => {
  const out: StickOut = { x: 0, left: false, right: false, up: false, down: false };
  const r = 56;
  const at = (deg: number, frac: number) => readStick(Math.cos((deg * Math.PI) / 180) * r * frac, Math.sin((deg * Math.PI) / 180) * r * frac, r, CONFIG.input, out);
  it('Down needs more than 60 degrees below horizontal and more than half the radius', () => {
    expect(at(70, 0.8).down).toBe(true);
    expect(at(90, 0.6).down).toBe(true);
    expect(at(55, 1).down).toBe(false);
    expect(at(80, 0.4).down).toBe(false);
    expect(at(-80, 0.8).down).toBe(false);
  });
  it('horizontal has a dead zone and is clamped', () => {
    expect(readStick(5, 0, r, CONFIG.input, out).x).toBe(0);
    expect(readStick(200, 0, r, CONFIG.input, out).x).toBe(1);
    expect(readStick(-30, 0, r, CONFIG.input, out).left).toBe(true);
  });
});

describe('PerfMeter', () => {
  it('p95 and worst from frame times; PASS/FAIL against the gate', () => {
    const m = new PerfMeter();
    let t = 0;
    for (let i = 0; i < 100; i++) {
      m.begin(t);
      m.end(t + (i < 95 ? 4 : 9));
      t += 16.7;
    }
    expect(m.soakP95()).toBeGreaterThanOrEqual(4);
    expect(m.soakP95()).toBeLessThanOrEqual(4.2);
    expect(m.soakWorst).toBe(9);
    expect(m.pass()).toBe(true);
    m.begin(t);
    m.end(t + 30);
    expect(m.pass()).toBe(false);
    expect(m.line()).toMatch(/^PERF FAIL /);
  });
  it('reads ?perf=1 and #perf', () => {
    expect(perfRequested('?perf=1', '')).toBe(true);
    expect(perfRequested('', '#perf')).toBe(true);
    expect(perfRequested('?x=1&perf=1', '')).toBe(true);
    expect(perfRequested('?perf=0', '#nope')).toBe(false);
  });
});

describe('Strings', () => {
  function walk(d: string, out: string[]): string[] {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (n.endsWith('.ts')) out.push(p);
    }
    return out;
  }
  it('every str() key exists and every string is non-empty', () => {
    for (const f of walk('src', [])) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bstr\('([^']+)'\)/g)) expect(STRINGS, f).toHaveProperty([m[1]!]);
    }
    for (const v of Object.values(STRINGS)) expect(v.length).toBeGreaterThan(0);
  });
});
