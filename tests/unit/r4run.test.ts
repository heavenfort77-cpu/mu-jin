import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain, GAIN_KEYS } from '../../src/game/gains';
import { HUB, HUB_UPPER_Y, R4, RoomId } from '../../src/game/rooms';
import { WState } from '../../src/game/warden';
import { World } from '../../src/game/world';
import { trapMove } from './trapGuard';

// Batch 26: R4 Under the Bed as a room. From the hub's upper floor (reached by wall-jump, as
// the T0 route proves) through its door, along the crawl to the Warden's gate, the Warden
// crumbles (its fight is tested on its own in warden.test.ts), Clump Compress is his, then
// back to the cobweb pit by the nest: slam through, take the cache, climb out, back to the
// hub. The bot cannot be hurt.
const HZ = CONFIG.loop.stepHz;
let w: World;
let inp: Input;
function step(held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.player.iframes = 1e9;
  w.step(inp);
}
function idle(n: number) {
  for (let i = 0; i < n; i++) step();
}
// A solid within 70 px ahead at body height.
function blocked(dir: number): boolean {
  const p = w.player;
  const s = w.room.solids;
  const ahead = p.x + dir * 70;
  for (let i = 0; i < s.length; i += 4) {
    const top = s[i + 1]!;
    if (top >= p.y - 1 || top + s[i + 3]! <= p.y - 26) continue;
    if (ahead > s[i]! && ahead < s[i]! + s[i + 2]!) return true;
  }
  return false;
}
function walkTo(x: number, max = HZ * 60) {
  const room = w.room.id;
  let held = false;
  for (let i = 0; i < max && w.room.id === room && w.fadeT < 0; i++) {
    const p = w.player;
    if (Math.abs(p.x - x) <= 6 && p.onGround) return;
    const dir = p.x < x ? 1 : -1;
    const keys: number[] = [];
    if (p.onGround && !held && blocked(dir)) keys.push(A.Jump);
    else if (!p.onGround && held) keys.push(A.Jump);
    if (i % 25 === 0 && p.onGround) keys.push(A.Slash);
    held = keys.includes(A.Jump);
    const mv = Math.abs(p.x - x) < 8 ? 0 : dir;
    step(keys, p.onGround && !keys.includes(A.Jump) ? trapMove(w, mv) : mv);
  }
}
function door() {
  step([A.Up]);
  idle(60);
}
function fresh(): void {
  w = new World();
  inp = new Input();
  w.gains.fill(0);
  w.gains[Gain.Cling] = 1;
  w.applyGains();
}

describe('R4 Under the Bed (batch 26)', () => {
  it('hub door → crawl → the Warden crumbles → Compress → the cobweb pit cache → back to the hub', () => {
    fresh();
    // The door stands on the upper floor, which only a wall-jump (or the expert drift) reaches.
    const d = HUB.doors;
    let k = -1;
    for (let i = 0; i < d.length; i += 8) if (d[i + 4] === RoomId.R4) k = i;
    expect(k).toBeGreaterThanOrEqual(0);
    expect(d[k + 1]! + d[k + 3]!).toBe(HUB_UPPER_Y);
    w.enter(HUB, d[k]! + 22, HUB_UPPER_Y);
    idle(30);
    door();
    expect(w.room.id).toBe(RoomId.R4);
    expect(R4.w).toBe(CONFIG.view.width * 3);
    // Along the crawl to the arena; the gate shuts behind him.
    walkTo(R4.wardenX + CONFIG.warden.startInPx + 60, HZ * 120);
    expect(w.warden.fightOn).toBe(true);
    const boss = w.warden.members[0]!;
    boss.hp = 1;
    w.warden.hitBox(Float32Array.of(boss.x - 5, R4.floorY - 30, 10, 30), 9001, 1, R4.floorY);
    idle(5);
    expect([w.gains[Gain.WardenDone], w.gains[Gain.Compress], w.player.compress]).toEqual([1, 1, true]);
    expect(R4.solids[R4.gateSolid * 4]).toBeLessThan(0);
    // Back to the pit: stand on the web, jump, slam through it.
    const pitX = R4.caches[0]!;
    walkTo(pitX, HZ * 120);
    expect(w.player.y).toBe(R4.floorY);
    for (let i = 0; i < 12; i++) step([A.Jump]);
    step([A.Down, A.Ability]);
    for (let i = 0; i < HZ && !w.player.onGround; i++) step();
    // The web breaks under the landing (hit stop), then he drops into the pit.
    for (let i = 0; i < HZ && !(w.player.onGround && w.player.y > R4.floorY); i++) step();
    idle(10);
    expect(w.webBreaks).toBe(1);
    expect(w.player.y).toBe(R4.caches[1]!);
    expect(w.gains[Gain.CacheR4]).toBe(1);
    // Out of the pit and home.
    walkTo(R4.doors[0]! + 30, HZ * 60);
    expect(w.player.y).toBe(R4.floorY);
    door();
    expect(w.room.id).toBe(RoomId.Hub);
    expect(w.player.y).toBe(HUB_UPPER_Y);
  });

  it('a crumbled Warden stays down on Continue: no fight, the gate open', () => {
    fresh();
    const keys: Record<string, number> = {};
    w.gains[Gain.WardenDone] = 1;
    w.gains[Gain.Compress] = 1;
    for (let i = 0; i < GAIN_KEYS.length; i++) keys[GAIN_KEYS[i]!] = w.gains[i]!;
    fresh();
    for (let i = 0; i < GAIN_KEYS.length; i++) w.gains[i] = keys[GAIN_KEYS[i]!] === 1 ? 1 : 0;
    w.applyGains();
    w.enterAtNest(R4.id);
    w.player.place(R4.wardenX - 100, R4.floorY);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    for (let i = 0; i < HZ * 4; i++) step([], 1);
    expect(w.player.x).toBeGreaterThan(R4.wardenX + CONFIG.warden.startInPx);
    expect(w.warden.fightOn).toBe(false);
    expect(w.warden.members.every((m) => m.state === WState.Down)).toBe(true);
    expect(w.player.compress).toBe(true);
  });
});
