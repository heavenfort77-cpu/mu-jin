import { CONFIG } from '../../src/config';
import { A, Input } from '../../src/core/input';
import { Gain } from '../../src/game/gains';
import { BState, type Hairball } from '../../src/game/hairballs';
import { ITEM_BALLOON, ITEM_BATTERY, ITEM_CLOAK, ITEM_DRYER, ITEM_FOIL, ITEM_GLOWSTAR, ITEM_GOGGLES, ITEM_ROBE, ITEM_RUBBER, ITEM_SHAVING, ITEM_SHELL, ITEM_SPOON, ITEM_WATCH } from '../../src/game/gear';
import { MuMove } from '../../src/game/muFight';
import { PMove } from '../../src/game/prism';
import { RState } from '../../src/game/roach';
import { LState } from '../../src/game/flea';
import { Weapon } from '../../src/game/player';
import { R4, R7 } from '../../src/game/rooms';
import { Mode, Role, WState, type Member } from '../../src/game/warden';
import { World } from '../../src/game/world';
// Batch 115: R7's right wall is the table leg (CONFIG.mu.legPx), not the room's end.
const R7_RIGHT = R7.w - CONFIG.mu.legPx;

// Batch 32: the fight bots shared by the boss tests and the T1 sweep (moved unchanged from
// warden.test.ts and muPhase3.test.ts; the Mu bot gained a reaction delay and a heal switch,
// both off by default so its old numbers hold).
const P = CONFIG.player;
const WD = CONFIG.warden;
const CO = CONFIG.coldOpen;
const HZ = CONFIG.loop.stepHz;
const GATE = R7.muGateX;
const GAP = Math.round(0.6 * HZ);
const MIN_TELL = Math.round(0.4 * HZ);
const NEED = [Math.round(WD.slamWindupS * HZ), Math.round(WD.lungeWindupS * HZ)];

export function step(w: World, inp: Input, held: number[] = [], moveX = 0) {
  for (let a = 0; a < inp.held.length; a++) {
    const h = held.includes(a) ? 1 : 0;
    inp.pressed[a] = h === 1 && inp.held[a] === 0 ? 1 : 0;
    inp.held[a] = h;
  }
  inp.moveX = moveX;
  w.step(inp);
}

export interface Skill {
  // Steps before the bot reacts to a wind-up pose.
  react: number;
  heal: boolean;
}
export const EXPERT: Skill = { react: Math.round(0.15 * HZ), heal: false };
export const AVERAGE: Skill = { react: Math.round(0.28 * HZ), heal: true };
export const NOVICE: Skill = { react: Math.round(0.36 * HZ), heal: true };

// Builds for the sweep. Each sets gains and worn items on a fresh world, then the weapon.
// Batch 46: the T2 specialists, Mage (the Wire and its four pieces) and Archer (the Lens and
// its four pieces).
export const Build = { Needle: 0, Knight: 1, Rogue: 2, Mix: 3, Lens: 4, Mage: 5, Archer: 6 } as const;
export const BUILD_NAMES = ['needle-only', 'knight', 'rogue', 'mix', 'lens', 'mage', 'archer'] as const;
export function wearBuild(w: World, b: number): void {
  w.gear.setMask(0);
  const g = w.gains;
  if (b === Build.Knight || b === Build.Mix) for (const k of [Gain.Shield, Gain.Shell, Gain.Button, Gain.Penny, Gain.Paperclip]) g[k] = 1;
  if (b === Build.Rogue || b === Build.Mix) for (const k of [Gain.Pin, Gain.Cloak, Gain.Shaving, Gain.WatchGear, Gain.Dryer]) g[k] = 1;
  if (b === Build.Mage) for (const k of [Gain.Wire, Gain.Robe, Gain.Battery, Gain.Balloon, Gain.Rubber]) g[k] = 1;
  if (b === Build.Archer) for (const k of [Gain.Goggles, Gain.Spoon, Gain.Glowstar, Gain.Foil]) g[k] = 1;
  w.applyGains();
  // Knight: the Shell and the Knight trinkets in item order while pockets last.
  if (b === Build.Knight) for (let i = ITEM_SHELL; i < ITEM_CLOAK; i++) w.gear.autoWear(i);
  if (b === Build.Rogue) for (const i of [ITEM_CLOAK, ITEM_SHAVING, ITEM_WATCH, ITEM_DRYER]) w.gear.autoWear(i);
  // Mix: the Shell's armor with the Rogue's Shaving and Watch Gear and the Pin in hand.
  if (b === Build.Mix) for (const i of [ITEM_SHELL, ITEM_SHAVING, ITEM_WATCH]) w.gear.autoWear(i);
  if (b === Build.Mage) for (const i of [ITEM_ROBE, ITEM_BATTERY, ITEM_BALLOON, ITEM_RUBBER]) w.gear.autoWear(i);
  if (b === Build.Archer) for (const i of [ITEM_GOGGLES, ITEM_SPOON, ITEM_GLOWSTAR, ITEM_FOIL]) w.gear.autoWear(i);
  const wp = b === Build.Knight ? Weapon.Shield : b === Build.Needle ? Weapon.Needle : b === Build.Lens || b === Build.Archer ? Weapon.Lens : b === Build.Mage ? Weapon.Wire : Weapon.Pin;
  w.player.weapon = wp;
  // Batch 123: a Lens build owns the Lens (its pips regrow: the Archer's Glow-star, sunbeams).
  if (b === Build.Lens || b === Build.Archer) w.arena.lensOwned = true;
  w.applyLoadout();
}

// ---- The Warden (batch 20) ----

export function inR4() {
  const w = new World();
  w.gains.fill(0);
  w.applyGains();
  w.enterAtNest(R4.id);
  const inp = new Input();
  return { w, inp };
}

// Batch 26: R4 has two screens before the arena; the fight tests start at its door with the
// crawl's mites, hairball and tape cleared (the route test walks the whole room).
export function walkIn(w: World, inp: Input) {
  if (w.player.x < R4.wardenX - 200) w.player.place(R4.wardenX - 150, R4.floorY);
  w.mites.pool.releaseAll();
  w.hairballs.pool.releaseAll();
  w.traps.count = 0;
  for (let i = 0; i < 600 && !w.warden.fightOn; i++) step(w, inp, [], 1);
}

// Always-true rules, checked every step (GDD 6 fairness; decision 143).
export class Monitor {
  fails: string[] = [];
  private winStart = [-1, -1, -1, -1];
  private prevState = [0, 0, 0, 0];
  private prevX = [0, 0, 0, 0];
  private lastLiveEnd = -1e9;
  private n = 0;
  check(w: World) {
    const wd = w.warden;
    this.n++;
    let live = 0;
    let wind = 0;
    for (let i = 0; i < 4; i++) {
      const m = wd.members[i]!;
      const was = this.prevState[i]!;
      if (m.state === WState.Windup && was !== WState.Windup) {
        this.winStart[i] = this.n;
        if (wd.mode === Mode.Scatter && !(m.role === Role.Warden && wd.elroy())) this.fail('wind-up started in scatter');
      }
      if (m.state === WState.Live && was === WState.Windup) {
        const len = this.n - this.winStart[i]!;
        if (len < NEED[m.role === Role.Warden ? 0 : 1]! || len < MIN_TELL) this.fail(`tell ${len} steps`);
        if (this.n - this.lastLiveEnd < GAP) this.fail(`gap ${this.n - this.lastLiveEnd} steps`);
      }
      if (was === WState.Live && m.state !== WState.Live) this.lastLiveEnd = this.n;
      if (m.state === WState.Live) live++;
      if (m.state === WState.Windup) wind++;
      if (this.n > 1 && m.role === Role.Warden && m.state === WState.Move && was === WState.Move) {
        if (Math.abs(m.x - this.prevX[i]!) > WD.wardenSpeed * 1.4 + 1e-6) this.fail('Warden over 1.4x speed');
      }
      this.prevState[i] = m.state;
      this.prevX[i] = m.x;
    }
    if (live > 1) this.fail('two strikes live');
    if (wind > 2) this.fail('three wind-ups');
  }
  private fail(s: string) {
    if (this.fails.length < 5) this.fails.push(s);
  }
}

// One step of the Warden bot's dodges: reacts to a pose after `react` steps. A lunge coming
// its way: jump. A slat column over it: walk out (through the Warden if nearer).
function wardenDodge(w: World, inp: Input, sk: Skill, held: number[]): number {
  const wd = w.warden;
  const p = w.player;
  const r = P.coreR + 6;
  let mx = 0;
  let dodging = 0;
  for (let i = 0; i < 4; i++) {
    const m: Member = wd.members[i]!;
    const seen = (m.state === WState.Windup && m.t >= sk.react) || m.state === WState.Live;
    if (!seen) continue;
    if (m.role === Role.Warden) {
      const a = m.x + m.dir * WD.slamNearPx;
      const b = m.x + m.dir * WD.slamFarPx;
      const lo = Math.min(a, b) - r - 4;
      const hi = Math.max(a, b) + r + 4;
      if (p.x > lo && p.x < hi) {
        const goLo = (p.x - lo <= hi - p.x && lo > wd.left) || hi >= wd.right;
        mx = goLo ? -1 : 1;
        dodging = 1;
      }
      continue;
    }
    const ahead = (p.x - m.x) * m.dir;
    const left = m.state === WState.Live ? 0 : NEED[1]! - m.t;
    const inReach = ahead > -WD.larvaW && ahead < WD.lungePx + WD.larvaW + 20;
    if (inReach && underStub(p.x, p.y)) {
      // Under a slat stub a jump would bump its head: walk out from under it first.
      mx = ahead > 0 ? m.dir : -m.dir;
      dodging = 1;
    } else if (inReach && left <= 8 && p.onGround) {
      // A held Jump must be let go for a step before it can press again.
      if (inp.held[A.Jump] === 0) held.push(A.Jump);
      dodging = 1;
    }
  }
  return dodging === 0 ? 2 : mx;
}
function underStub(x: number, y: number): boolean {
  if (y <= R4.floorY - 2) return false;
  const s = R4.solids;
  for (let k = 1; k < s.length; k += 4) {
    if (s[k]! < R4.floorY && s[k]! > R4.floorY - WD.lungeHeadroomPx && Math.abs(x - (s[k - 1]! + s[k + 1]! / 2)) < s[k + 1]! / 2 + 14) return true;
  }
  return false;
}

// Needle bot (any weapon slashes the same way): dodges as above; otherwise it goes for the
// Warden, slashes larvae in reach, and heals in scatter when low (average and novice).
export function wardenFight(w: World, inp: Input, sk: Skill, mon: Monitor, maxS = 400) {
  const wd = w.warden;
  let lastSlash = -99;
  let t = 0;
  for (t = 0; t < HZ * maxS && !wd.done && w.player.deaths === 0; t++) {
    const p = w.player;
    const held: number[] = [];
    let mx = wardenDodge(w, inp, sk, held);
    const dodging = mx !== 2;
    if (!dodging) mx = 0;
    if (!p.onGround && p.vy < 0) held.push(A.Jump);
    if (!dodging) {
      const boss = wd.members[0]!;
      const dx = boss.x - p.x;
      let near = -1;
      for (let i = 1; i < 4; i++) {
        const m = wd.members[i]!;
        if (m.state !== WState.Down && Math.abs(m.x - p.x) < 44) near = i;
      }
      const busy = boss.state === WState.Windup || boss.state === WState.Live;
      const low = p.wisps <= 8 && p.dust >= P.healCost;
      if (sk.heal && low && wd.mode === Mode.Scatter && !wd.elroy() && near < 0 && Math.abs(dx) > 150 && p.onGround) {
        held.push(A.Heal);
      } else if (near >= 0) {
        p.facing = wd.members[near]!.x > p.x ? 1 : -1;
        if (t - lastSlash > 18) {
          held.push(A.Slash);
          lastSlash = t;
        }
      } else if (!busy) {
        mx = Math.abs(dx) > 34 ? Math.sign(dx) : 0;
        if (Math.abs(dx) < 50 && t - lastSlash > 18) {
          p.facing = dx > 0 ? 1 : -1;
          held.push(A.Slash);
          lastSlash = t;
        }
      } else if (boss.state === WState.Recover || boss.state === WState.Live) {
        if (Math.abs(dx) < 50 && t - lastSlash > 18 && (p.x - boss.x) * boss.dir < 0) {
          p.facing = dx > 0 ? 1 : -1;
          held.push(A.Slash);
          lastSlash = t;
        }
      }
    }
    step(w, inp, held, mx);
    mon.check(w);
  }
  return { s: t / HZ, hits: w.player.hurts, died: w.player.deaths > 0, won: wd.done };
}

// ---- Mu, three phases (batch 30) ----

// The Mu fight with the given gains (wall-jump always; Compress unless told not to).
// Batch 53: `cords` power cords cut (default all four: the full-game fight, unchanged).
export function inMuFight(compress = true, build = -1, dash = false, cords = 4) {
  const w = new World();
  w.gains.fill(0);
  w.gear.setMask(0);
  w.gains[Gain.Cling] = 1;
  cutCords(w, cords);
  if (compress) w.gains[Gain.Compress] = 1;
  if (dash) w.gains[Gain.Dash] = 1;
  if (build >= 0) {
    w.gains[Gain.WardenDone] = 1;
    wearBuild(w, build);
  }
  w.applyGains();
  w.applyLoadout();
  w.enterAtNest(R7.id);
  const lines: string[] = [];
  w.onMuLine = (k) => lines.push(k);
  const inp = new Input();
  for (let i = 0; i < 400 && !w.mu.on; i++) step(w, inp, [], 1);
  return { w, inp, lines };
}

// Batch 53: cut the first n of Mu's power cords (R4, R6, R9, R12 order).
export function cutCords(w: World, n: number): void {
  const c = [Gain.CordR4, Gain.CordR6, Gain.CordR9, Gain.CordR12];
  for (let i = 0; i < 4; i++) w.gains[c[i]!] = i < n ? 1 : 0;
}

const MU_BOT: Skill = { react: 0, heal: true };
// Batch 53: the Mu bot's strategy knobs (the defaults are the bot as it was), so a search can
// play it the way a speedrunner tunes one strategy (tests/unit/runner.test.ts).
export interface Strat {
  // Jump Mu's dash when its front is this close, px (batch 115: then ride it on the air).
  dashJumpPx: number;
  // Walk in until this far off Mu's side before slashing, px.
  closePx: number;
  // Steps between slashes at Mu, at mites, at sentinels.
  slashGap: number;
  mobGap: number;
  roachGap: number;
  // Back off when Mu is not open and this close to its side, px.
  keepPx: number;
  // Heal at or under this many wisps, when Mu docks or is this far, px.
  healWisps: number;
  healFarPx: number;
  // The Lens's standing range off Mu's side, px; extra keep-away from a rearing sentinel, px.
  lensRange: number;
  roachExtra: number;
  // Slash mites in reach (0: ignore them; they are the only Dust, and swallowed ones cool Mu).
  mites: number;
  // Batch 117a (the Knight's Way): 1 meets Mu's dash and suction with a shield charge (it
  // blocks and braces) instead of jumping or folding; the gap from Mu's front lip to his core at
  // which the charge starts against a dash, and against the suction's pull, px.
  block: number;
  blockPx: number;
  bracePx: number;
  // Batch 123 (bot gaps): 1 climbs to Mu's deck and works the turret (2x Heat; the Archer's
  // beam cooks it, the Mage arcs from there): a wall-jump climb of the wall on his side of Mu
  // (the gate, or the table leg under its rail), then a drift onto the deck once it is in
  // reach. 0 is the bot as it was.
  climb: number;
  // Batch 123: 1 lets the Mage farm Static on the wall on his side (cling slides fill it) when
  // the meter is not full and Mu is not in reach.
  farm: number;
}
export const STRAT0: Strat = { dashJumpPx: 230, closePx: 30, slashGap: 20, mobGap: 20, roachGap: 14, keepPx: 140, healWisps: 10, healFarPx: 320, lensRange: 200, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 };
// Batch 128/130: each Way's plan for the Mu fight, per skill (expert, average, novice), from
// the strategy search (tests/unit/waySearch.test.ts: 33 knob sets x climb x farm, 8 tuning
// starts, then 20 fresh starts; picked by fight time per win, STRAT0 included), with the deck
// buck on (CONFIG.mu.deckBuckS 10 s). Indexed by Build. The sweeps play these, so they measure
// a player who tuned a plan for that fight.
// WAY_STRAT: the four-phase fight, all cords cut (t2sweep).
export const WAY_STRAT: readonly (readonly [Strat, Strat, Strat])[] = [
  // needle-only
  [
    { dashJumpPx: 286, closePx: 18, slashGap: 15, mobGap: 22, roachGap: 14, keepPx: 238, healWisps: 12, healFarPx: 499, lensRange: 291, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 184, closePx: 23, slashGap: 23, mobGap: 27, roachGap: 14, keepPx: 184, healWisps: 15, healFarPx: 396, lensRange: 190, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 278, closePx: 12, slashGap: 22, mobGap: 24, roachGap: 14, keepPx: 169, healWisps: 14, healFarPx: 425, lensRange: 219, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // knight
  [
    { dashJumpPx: 233, closePx: 14, slashGap: 16, mobGap: 27, roachGap: 14, keepPx: 122, healWisps: 4, healFarPx: 292, lensRange: 278, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 233, closePx: 14, slashGap: 16, mobGap: 27, roachGap: 14, keepPx: 122, healWisps: 4, healFarPx: 292, lensRange: 278, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 233, closePx: 14, slashGap: 16, mobGap: 27, roachGap: 14, keepPx: 122, healWisps: 4, healFarPx: 292, lensRange: 278, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // rogue
  [
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // mix
  [
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // lens: not searched for this fight (no sweep fights Mu with it here).
  [STRAT0, STRAT0, STRAT0],
  // mage
  [
    { dashJumpPx: 255, closePx: 12, slashGap: 14, mobGap: 24, roachGap: 14, keepPx: 126, healWisps: 5, healFarPx: 362, lensRange: 215, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 255, closePx: 12, slashGap: 14, mobGap: 24, roachGap: 14, keepPx: 126, healWisps: 5, healFarPx: 362, lensRange: 215, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 255, closePx: 12, slashGap: 14, mobGap: 24, roachGap: 14, keepPx: 126, healWisps: 5, healFarPx: 362, lensRange: 215, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // archer
  [
    { dashJumpPx: 206, closePx: 73, slashGap: 23, mobGap: 24, roachGap: 14, keepPx: 241, healWisps: 11, healFarPx: 464, lensRange: 127, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 206, closePx: 73, slashGap: 23, mobGap: 24, roachGap: 14, keepPx: 241, healWisps: 11, healFarPx: 464, lensRange: 127, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    // Batch 132: searched again (BUILDS=6 SKILL=novice) after the buck's Spot Clean began to
    // sweep the lips; the climb plan lost (0/5), this floor plan won 10/10 fresh, 176.3 s.
    { dashJumpPx: 208, closePx: 11, slashGap: 22, mobGap: 17, roachGap: 14, keepPx: 108, healWisps: 7, healFarPx: 499, lensRange: 149, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
];
// WAY_STRAT3: the three-phase fight, no Dash (t1sweep).
export const WAY_STRAT3: readonly (readonly [Strat, Strat, Strat])[] = [
  // needle-only
  [
    { dashJumpPx: 184, closePx: 23, slashGap: 23, mobGap: 27, roachGap: 14, keepPx: 184, healWisps: 15, healFarPx: 396, lensRange: 190, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 233, closePx: 14, slashGap: 16, mobGap: 27, roachGap: 14, keepPx: 122, healWisps: 4, healFarPx: 292, lensRange: 278, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 233, closePx: 14, slashGap: 16, mobGap: 27, roachGap: 14, keepPx: 122, healWisps: 4, healFarPx: 292, lensRange: 278, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // knight
  [
    { dashJumpPx: 233, closePx: 14, slashGap: 16, mobGap: 27, roachGap: 14, keepPx: 122, healWisps: 4, healFarPx: 292, lensRange: 278, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 252, closePx: 21, slashGap: 30, mobGap: 23, roachGap: 14, keepPx: 114, healWisps: 9, healFarPx: 212, lensRange: 283, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 233, closePx: 14, slashGap: 16, mobGap: 27, roachGap: 14, keepPx: 122, healWisps: 4, healFarPx: 292, lensRange: 278, roachExtra: 40, mites: 1, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // rogue
  [
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // mix
  [
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
    { dashJumpPx: 304, closePx: 64, slashGap: 15, mobGap: 25, roachGap: 14, keepPx: 156, healWisps: 4, healFarPx: 380, lensRange: 158, roachExtra: 40, mites: 0, block: 1, blockPx: 120, bracePx: 60, climb: 0, farm: 0 },
  ],
  // lens: not searched for this fight (no sweep fights Mu with it here).
  [STRAT0, STRAT0, STRAT0],
  // mage: not searched for this fight (no sweep fights Mu with it here).
  [STRAT0, STRAT0, STRAT0],
  // archer: not searched for this fight (no sweep fights Mu with it here).
  [STRAT0, STRAT0, STRAT0],
];
// The batch 16 fight bot plus Max Suction: in front of a suction tell or pull it folds into
// a pellet when close and runs when far, and unfolds once the pull ends. With a reaction
// delay it notices the suction tell only `react` steps after it starts.
// Batch 45: Spot Clean rings. A ring front running at it (seen for `react` steps): jump when
// it is RING_JUMP px off, let go of Jump, then Draft Dash into it at RING_DASH px (the dash's
// untouchable start carries it through).
const RING_JUMP = 80;
const RING_DASH = 46;
// Jump this many steps before a ring leaves Mu's side when caught close to it (then dash).
const SPAWN_LEAD = 6;
// ... only this close to its side, past its lip, px: the band where a ring seen `react` steps
// late is already inside RING_JUMP (batch 119: at 50 px a last ring thrown 131 px off him hit
// the expert three times in one fight; farther, the usual jump and dash serve).
function leavePx(react: number): number {
  return CO.lipW + RING_JUMP + CONFIG.mu.spotSpeed * (react + 1);
}
// Batch 51: keep this far from a sentinel's face while it rears or slams, px.
const ROACH_KEEP = CONFIG.roach.halfW + CONFIG.roach.slamPx + 40;
// Batch 53, the rush (no Draft Dash, no Compress): GDD 9's other answers. Spot Clean: run to
// the wall on its own side of Mu and climb it by wall-jumps (Static Cling), staying above the
// rings (CONFIG.mu.spotH) until they are gone. Max Suction in front and close: jump onto Mu's
// top (no pull there); farther: run. WALL_JUMP_PX: jump for the wall from this far off it.
const WALL_JUMP_PX = 70;
// Batch 115: jump this many steps before a close dash's tell ends.
const DASH_LEAD = 8;
// Batch 116 (Hollow Knight-style bot): keep this far off a lane end on the floor, px; a grit
// dodge runs this many steps, toward the side with at least this much floor, px.
const END_KEEP = 110;
const GRIT_DODGE = 24;
const GRIT_ROOM = 120;
const ON_TOP_PX = 120;

// Batch 123, the turret climb. Perch heights on each wall, px above the floor (the leg's rail
// at CONFIG.mu.highPx caps its climb); drift fall per step and run speed give the reach of a
// launch; land this far inside the deck's ends, px; stand this far from the turret's middle,
// toward Mu's middle, px; give up a perch after this long, s, and wait this long before the
// next climb, s. Playtest 2026-12-26 (roof): the gate's perch was 400, whose wall-jumps (about
// 74 px) went out of the picture; from 370 they stay under the ceiling (CONFIG.player.roofY).
const PERCH_GATE = 370;
const PERCH_LEG = 262;
const DECK_IN = 60;
const TURRET_STAND = CO.turretHalfW + 14;
const PERCH_MAX_S = 6;
const CLIMB_REST_S = 3;
// On the deck a flick's three bits spread about 80 px either side of where he stood (a long,
// slow arc): dodge this many steps toward the brush.
const DECK_DODGE = 40;
// The deck's half-width (between the lid's rounded ends), px.
const DECK_HALF = CO.muW / 2 - CONFIG.mu.cornerPx;
// Climb state: 0 on the floor, 1 on a wall (climbing or perched), 2 drifting to the deck,
// 3 on the deck, 4 on a ledge (a cable or the rail) waiting for the deck, 5 drifting off the
// deck before a Spot Clean. Counts for the sweeps (reset by each muFight3).
export const climbStats = { climbs: 0, launches: 0, decks: 0, deckSteps: 0, wallSteps: 0, farms: 0, bails: 0 };
function reachPx(p: World['player'], h: number): number {
  const fall = p.balloon ? P.driftFall * CONFIG.mage.balloonFallK : P.driftFall;
  return Math.max(0, ((h - CO.muH - 8) / fall) * P.runSpeed);
}

function ringNear(w: World, x: number): number {
  const r = w.mu.ringX;
  let best = 1e9;
  for (let i = 0; i < r.length; i++) {
    const rx = r[i]!;
    if (rx !== rx) continue;
    const coming = i % 2 === 0 ? rx > x : rx < x;
    if (coming && Math.abs(rx - x) < Math.abs(best)) best = rx - x;
  }
  return best;
}

export function muFight3(w: World, inp: Input, maxS = 900, sk: Skill = MU_BOT, st: Strat = STRAT0) {
  let t = 0;
  let last = -99;
  let ring = 0;
  let ringSeen = 0;
  let wallDir = 0;
  let gritT = 0;
  let dodgeT = 0;
  let dodgeDir = 1;
  // Batch 123: the climb (see climbStats).
  let cl = 0;
  let clT = 0;
  let clRest = 0;
  let clWall = 0;
  let farming = false;
  // Steps since Mu's latest flick left the brush (grit from one flick can still fly when the
  // next leaves, so the grit count alone misses the second).
  let flickT = 999;
  let flicksSeen = w.mu.flicks;
  climbStats.climbs = climbStats.launches = climbStats.decks = climbStats.deckSteps = climbStats.wallSteps = climbStats.farms = climbStats.bails = 0;
  // The beam count when a Focus beam hold began (the hold ends when it fires).
  let beamsAt = w.player.beams;
  const noDash = w.gains[Gain.Dash] !== 1;
  const noFold = w.gains[Gain.Compress] !== 1;
  for (t = 0; t < HZ * maxS && w.mu.on && w.player.deaths === 0; t++) {
    const p = w.player;
    const mu = w.mu;
    const dx = mu.x - p.x;
    const ad = Math.abs(dx);
    const toward = dx > 0 ? 1 : -1;
    const held: number[] = [];
    let mx = 0;
    const sucking = (mu.state === MuMove.SuckTell && mu.t >= sk.react) || mu.state === MuMove.Suck;
    const inFront = (p.x - mu.x) * mu.dir > 0;
    const knight = st.block === 1 && p.weapon === Weapon.Shield;
    // Batch 120b: a cord-fed heavy dash goes through the shield; he jumps it like any build.
    const knightDash = knight && (CONFIG.knight.muBlockHeavy || mu.dashW <= CONFIG.mu.dashWisps);
    const gapF = ad - CO.muW / 2 - CO.lipW - P.coreR;
    const open = mu.state === MuMove.Bump || mu.state === MuMove.Dock || mu.state === MuMove.Idle || mu.state === MuMove.Intro || mu.state === MuMove.Clog;
    let mite = -1;
    const ms = w.mites.pool.active;
    for (let i = 0; i < w.mites.pool.count; i++) if (Math.abs(ms[i]!.x - p.x) < 60) mite = i;
    // Batch 51: the nearest Roach Sentinel within reach of a slam or a slash.
    let rdx = 1e9;
    let rr = -1;
    const ra = w.roaches.pool.active;
    for (let i = 0; i < w.roaches.pool.count; i++) {
      const d = ra[i]!.x - p.x;
      if (Math.abs(d) < Math.abs(rdx)) {
        rdx = d;
        rr = i;
      }
    }
    const rFacing = rr >= 0 && (p.x - ra[rr]!.x) * ra[rr]!.dir > 0;
    const rState = rr >= 0 ? ra[rr]!.state : -1;
    const roachDanger = rr >= 0 && rFacing && Math.abs(rdx) < ROACH_KEEP - 40 + st.roachExtra && (rState === RState.Tell || rState === RState.Slam);
    const roachOpen = rr >= 0 && Math.abs(rdx) < CONFIG.roach.halfW + 30 && (!rFacing || rState === RState.Rest || rState === RState.Stagger);
    const rd = ringNear(w, p.x);
    ringSeen = rd < 1e9 ? ringSeen + 1 : 0;
    const rad = Math.abs(rd);
    // A ring about to leave its side (the flare or the tell ending) with him close: in the
    // air as it leaves. The flare is seen `react` steps after it starts, well before its end.
    const U = CONFIG.mu;
    const gap = Math.round(U.spotGapS * HZ);
    const leaving = (mu.state === MuMove.SpotTell && mu.t >= Math.round(U.spotTellS * HZ) - SPAWN_LEAD) || (mu.spotFlare() && gap - (mu.t % gap) <= SPAWN_LEAD);
    const spotSeen = (mu.state === MuMove.SpotTell && mu.t >= sk.react) || mu.state === MuMove.Spot;
    if (noDash && (spotSeen || (wallDir !== 0 && rd < 1e9))) {
      // The rush's Spot Clean answer: the wall on his side of Mu, climbed and held.
      if (wallDir === 0) wallDir = p.x < mu.x ? -1 : 1;
      const wallX = wallDir < 0 ? GATE + CONFIG.eliteArena.gateW : R7_RIGHT;
      const off = Math.abs(wallX - p.x);
      mx = wallDir;
      if (p.onGround && off < WALL_JUMP_PX && inp.held[A.Jump] === 0) held.push(A.Jump);
      else if (!p.onGround && p.vy < 0 && inp.held[A.Jump] === 1) held.push(A.Jump);
      else if (!p.onGround && p.wallSide !== 0 && inp.held[A.Jump] === 0) held.push(A.Jump);
      step(w, inp, held, mx);
      continue;
    }
    wallDir = 0;
    gritT = mu.grit.count > 0 ? gritT + 1 : 0;
    if (mu.flicks !== flicksSeen) {
      flicksSeen = mu.flicks;
      flickT = 0;
    } else if (flickT < 999) flickT++;
    // Batch 123: the turret climb and the Mage's Static farm (st.climb, st.farm).
    if (st.climb === 1 || st.farm === 1) {
      const deckTop = R7.floorY - CO.muH;
      const onDeck = p.onGround && Math.abs(p.y - deckTop) < 1 && ad < CO.muW / 2 + P.bodyHalfW;
      const h = R7.floorY - p.y;
      const deckL = mu.x - DECK_HALF + DECK_IN;
      const deckR = mu.x + DECK_HALF - DECK_IN;
      const wallL = GATE + CONFIG.eliteArena.gateW;
      const wantFarm = st.farm === 1 && p.mageFull && p.weapon === Weapon.Wire && p.static < CONFIG.stat.max;
      if (clRest > 0) clRest--;
      if (cl === 3 && !onDeck) {
        cl = p.onGround ? 0 : 2;
        if (cl === 0) clRest = Math.round(CLIMB_REST_S * HZ);
      }
      if (cl === 2 && p.onGround) {
        if (onDeck) {
          cl = 3;
          climbStats.decks++;
        } else if (h > CO.muH + 20) {
          // A ledge (a cable or the rail): wait there for the deck.
          cl = 4;
          clT = 0;
        } else {
          cl = 0;
          clRest = Math.round(CLIMB_REST_S * HZ);
        }
      }
      if (cl === 4 && !p.onGround) cl = 2;
      if (cl === 5 && p.onGround) {
        cl = 0;
        clRest = Math.round(CLIMB_REST_S * HZ);
      }
      const dashAtMe = (mu.state === MuMove.DashTell || mu.state === MuMove.Dash) && Math.sign(-dx) === mu.dir && ad - CO.muW / 2 < st.dashJumpPx + 160;
      const punish = open && ad < CO.muW / 2 + st.closePx + 60;
      const farNow = ad - CO.muW / 2 > 300 || mu.state === MuMove.Dock;
      if (cl === 0 && clRest === 0 && p.onGround && !p.compressed && ring === 0 && !sucking && !spotSeen && rd >= 1e9 && !dashAtMe && !punish && (st.climb === 1 || (wantFarm && farNow))) {
        cl = 1;
        clT = 0;
        clWall = p.x < mu.x ? -1 : 1;
        farming = st.climb !== 1;
        if (farming) climbStats.farms++;
        else climbStats.climbs++;
      }
      // Caught on the floor by a dash on the way to the wall: the floor bot's answer.
      if (cl === 1 && p.onGround && dashAtMe) cl = 0;
      if (cl >= 1) {
        const near = clWall < 0 ? wallL + P.bodyHalfW : R7_RIGHT - P.bodyHalfW;
        const edgeHere = (mu.state === MuMove.EdgeDrive || mu.state === MuMove.EdgeTell || mu.state === MuMove.Edge) && mu.edgeSide === clWall;
        if (cl === 1) {
          clT++;
          if (!p.onGround) climbStats.wallSteps++;
          const perch = clWall < 0 ? PERCH_GATE : PERCH_LEG;
          const reach = reachPx(p, h);
          const inReach = clWall < 0 ? deckL <= near + reach && deckR >= near + 40 : deckR >= near - reach && deckL <= near - 40;
          const canLaunch = !farming && !wantFarm && p.wallSide === clWall && h > CO.muH + 20 && inReach && mu.state !== MuMove.Dash && mu.state !== MuMove.EdgeDrive && mu.state !== MuMove.Overheat;
          if (edgeHere || (farming && (p.static >= CONFIG.stat.max || !wantFarm)) || clT > Math.round(PERCH_MAX_S * HZ)) {
            // Let go: away from the wall, down to the floor.
            mx = -clWall;
            cl = 0;
            clRest = Math.round(CLIMB_REST_S * HZ);
          } else if (canLaunch) {
            mx = -clWall;
            if (inp.held[A.Jump] === 0) {
              held.push(A.Jump);
              cl = 2;
              climbStats.launches++;
            }
          } else {
            mx = clWall;
            const off = Math.abs(near - p.x);
            if (p.onGround) {
              if (off < WALL_JUMP_PX && inp.held[A.Jump] === 0) held.push(A.Jump);
            } else if (p.vy < 0 && inp.held[A.Jump] === 1) held.push(A.Jump);
            else if (p.wallSide !== 0 && inp.held[A.Jump] === 0 && (h < perch || flickT === sk.react)) held.push(A.Jump);
          }
        } else if (cl === 2) {
          // Drifting to the deck; over it, Jump let go so he drops onto it (a slow drift over
          // the deck is a target: the Balloon's drift once hung the Mage there under flicks).
          const over = p.x >= deckL && p.x <= deckR;
          if (!p.onGround && !over) held.push(A.Jump);
          if (p.airDashT === 0 && p.wallJumpT === 0) mx = p.x < deckL ? 1 : p.x > deckR ? -1 : 0;
        } else if (cl === 5) {
          // Off the deck before a Spot Clean (its spinning top throws him): drift past its end.
          if (!p.onGround) held.push(A.Jump);
          mx = p.x < mu.x ? -1 : 1;
        } else if (cl === 4) {
          // On a ledge: step off toward Mu's middle once the deck is under or close.
          clT++;
          if (Math.abs(p.x - mu.x) < DECK_HALF + 120 || clT > Math.round(PERCH_MAX_S * HZ)) mx = mu.x > p.x ? 1 : -1;
        } else {
          // On the deck: by the turret, facing it; dodge a flick toward the brush.
          climbStats.deckSteps++;
          const tx = mu.x + mu.dir * CO.turretOffPx;
          const standX = tx - mu.dir * TURRET_STAND;
          const spotSeen3 = (mu.state === MuMove.SpotTell && mu.t >= sk.react) || mu.state === MuMove.Spot;
          if (spotSeen3) {
            held.push(A.Jump);
            mx = p.x < mu.x ? -1 : 1;
            cl = 5;
            climbStats.bails++;
            step(w, inp, held, mx);
            continue;
          }
          if (flickT === sk.react) {
            dodgeT = DECK_DODGE;
            // Toward the brush: the grit flies over him and comes down behind (running with it,
            // its fall catches him).
            dodgeDir = mu.dir;
          }
          const atEnd = Math.abs(p.x + dodgeDir * P.runSpeed - mu.x) > DECK_HALF - P.bodyHalfW;
          if (p.weapon === Weapon.Lens && p.archerFull && inp.held[A.Ability] === 1 && p.pips > 0 && beamsAt === p.beams) {
            // A Focus beam being held: held to the end (let go early, it is the backflip shot).
            held.push(A.Ability);
            p.facing = mu.dir;
          } else if (dodgeT > 0) {
            dodgeT--;
            mx = atEnd ? 0 : dodgeDir;
          } else if (mu.grit.count > 0 && Math.abs(p.x - standX) > 8) {
            // Grit still in the air (a long flick comes down late): back to the turret after it.
            mx = 0;
          } else if (Math.abs(p.x - standX) > 8) mx = standX > p.x ? 1 : -1;
          else {
            p.facing = mu.dir;
            const calm = mu.grit.count === 0 && mu.state !== MuMove.FlickTell && dodgeT === 0;
            if (p.weapon === Weapon.Lens && p.archerFull && p.pips > 0 && calm && mu.state !== MuMove.Overheat) {
              held.push(A.Ability);
              beamsAt = p.beams;
            }
            else if (p.mageFull && p.weapon === Weapon.Wire && p.static >= CONFIG.stat.max && mu.state !== MuMove.Dock && mu.state !== MuMove.Overheat) held.push(A.Ability);
            else if (t - last > st.slashGap) {
              held.push(A.Slash);
              last = t;
            }
          }
          if (sk.heal && p.wisps <= st.healWisps && p.dust >= P.healCost && mu.grit.count === 0 && mu.state !== MuMove.FlickTell && dodgeT === 0) {
            held.length = 0;
            held.push(A.Heal);
            mx = 0;
          }
        }
        if (cl >= 1) {
          step(w, inp, held, mx);
          continue;
        }
      }
    }
    if (ring === 0 && leaving && ad < CO.muW / 2 + leavePx(sk.react) && p.onGround && !p.compressed) {
      held.push(A.Jump);
      ring = 4;
    } else if (ring === 4) {
      // Up as a ring leaves its side: dash into it when close (let go of Jump a few steps
      // first, so the press is new).
      if (p.onGround) ring = 0;
      else if (rd < 1e9 && rad < RING_DASH && !p.airDashSpent && inp.held[A.Jump] === 0) {
        held.push(A.Jump);
        mx = rd > 0 ? 1 : -1;
        ring = 3;
      } else if (p.vy < 0 && !(rd < 1e9 && rad < RING_DASH + 20)) held.push(A.Jump);
    } else if (ring === 0 && ringSeen > sk.react && rad < RING_JUMP && p.onGround && !p.compressed) {
      held.push(A.Jump);
      ring = 1;
    } else if (ring === 1) {
      ring = 2;
    } else if (ring === 2) {
      if (p.onGround || rd >= 1e9) ring = 0;
      else if (rad < RING_DASH) {
        held.push(A.Jump);
        mx = rd > 0 ? 1 : -1;
        ring = 3;
      }
    } else if (ring === 3) {
      // Through it: once the rush ends, drift back from the next ring to land with room to jump.
      if (p.onGround) ring = 0;
      if (p.airDashT > 0) mx = p.airDashDir;
      else if (rd < 1e9) mx = rd > 0 ? -1 : 1;
      else mx = -toward;
    } else if ((mu.state === MuMove.SpotTell && mu.t >= sk.react) || mu.state === MuMove.Spot) {
      // Spinning: keep well off its sides (rings grow to full height and are dashed through);
      // caught close as one leaves, the jump above clears it while it is still low.
      if (ad < CO.muW / 2 + 170) mx = -toward;
      if (p.x < GATE + 40 || p.x > R7_RIGHT - 40) mx = 0;
    } else if (knightDash && mu.state === MuMove.DashTell && Math.sign(-dx) === mu.dir && p.dashCool === 0) {
      // Batch 117a: with the charge ready the Knight stands his ground for the dash, facing it;
      // one that starts close is met as its tell ends (read from the tell, as the jump below).
      // With it cooling he jumps the dash as every build does.
      p.facing = toward;
      if (mu.dashTellSteps() - mu.t <= DASH_LEAD && gapF < st.blockPx + st.bracePx && p.dashCool === 0) held.push(A.Ability);
    } else if (knightDash && mu.state === MuMove.Dash && mu.t >= sk.react && Math.sign(-dx) === mu.dir && gapF < st.blockPx && p.dashCool === 0) {
      p.facing = toward;
      held.push(A.Ability);
    } else if (knight && sucking && inFront && gapF < st.bracePx && p.dashCool === 0 && !p.compressed) {
      p.facing = toward;
      held.push(A.Ability);
    } else if (sucking && inFront && noFold) {
      // The rush's Max Suction answer: onto its bumper lip when close (above the intake;
      // batch 115, it was its 52 px top), else run.
      const lipD = (p.x - mu.lipX()) * mu.dir;
      if (ad < CO.muW / 2 + ON_TOP_PX) {
        mx = Math.abs(lipD) > 6 ? (lipD > 0 ? -mu.dir : mu.dir) : 0;
        if (p.onGround && Math.abs(lipD) < 60 && !mu.onLip(p, R7.floorY)) held.push(A.Jump);
      } else mx = -toward;
    } else if (sucking && inFront) {
      if (p.compressed) held.push(A.Down);
      else if (ad < CO.muW / 2 + 230 && p.onGround) held.push(A.Down, A.Ability);
      else mx = -toward;
    } else if (p.compressed) {
      if (t % 2 === 0) held.push(A.Jump);
    } else if (mu.state === MuMove.DashTell && Math.sign(-dx) === mu.dir && ad - CO.muW / 2 < st.dashJumpPx + 120 && mu.dashTellSteps() - mu.t <= DASH_LEAD) {
      // Batch 115: a dash that starts close is jumped as its tell ends (read from the tell).
      if (p.onGround) held.push(A.Jump);
    } else if (mu.state === MuMove.Dash && mu.t >= sk.react && Math.sign(-dx) === mu.dir && ad - CO.muW / 2 < st.dashJumpPx) {
      // Batch 53: the dash is seen `react` steps after it starts (it was flat before).
      if (p.onGround) held.push(A.Jump);
    } else if (roachDanger) {
      // Batch 51: a sentinel rearing up or slamming at him: out of its reach.
      mx = rdx > 0 ? -1 : 1;
    } else if (roachOpen && t - last > st.roachGap) {
      p.facing = rdx > 0 ? 1 : -1;
      held.push(A.Slash);
      last = t;
    } else if (st.mites === 1 && mite >= 0 && t - last > st.mobGap) {
      p.facing = ms[mite]!.x > p.x ? 1 : -1;
      held.push(A.Slash);
      last = t;
    } else if (p.weapon === Weapon.Lens && open) {
      // Batch 46: the Lens shoots from range: hold st.lensRange off its side and fire.
      if (ad > CO.muW / 2 + st.lensRange + 40) mx = toward;
      else if (ad < CO.muW / 2 + st.lensRange - 40 && p.x > GATE + 70 && p.x < R7_RIGHT - 40) mx = -toward;
      else if (t - last > st.slashGap) {
        p.facing = toward;
        held.push(A.Slash);
        last = t;
      }
    } else if (open && !(mu.state === MuMove.Idle && ad < CO.muW / 2 + 60)) {
      if (ad > CO.muW / 2 + st.closePx) mx = toward;
      else if (t - last > st.slashGap) {
        p.facing = toward;
        held.push(A.Slash);
        last = t;
      }
    } else if (ad < CO.muW / 2 + st.keepPx) {
      mx = -toward;
      if (p.x < GATE + 70 || p.x > R7_RIGHT - 40) mx = toward;
    }
    // Batch 116 (Hollow Knight-style): never camp a lane end (Mu's dash and flick reach it);
    // grit seen in the air `react` steps after it leaves the brush: step out of its landing.
    const wallL = GATE + CONFIG.eliteArena.gateW;
    if (p.onGround && ring === 0 && !sucking && !open) {
      if (p.x < wallL + END_KEEP && mx <= 0) mx = 1;
      else if (p.x > R7_RIGHT - END_KEEP && mx >= 0) mx = -1;
    }
    if (gritT === sk.react + 1 && ring === 0) {
      dodgeT = GRIT_DODGE;
      const away = p.x < mu.x ? -1 : 1;
      const room = away < 0 ? p.x - wallL : R7_RIGHT - p.x;
      dodgeDir = room > GRIT_ROOM ? away : -away;
    }
    if (dodgeT > 0 && ring === 0 && !sucking) {
      dodgeT--;
      mx = dodgeDir;
    }
    // Batch 117d (the Mage's Way): with full Static and Mu in reach, hold Ability for a chain
    // arc (it stalls Mu); nothing else he does this step needs Ability.
    if (p.mageFull && p.weapon === Weapon.Wire && p.static >= CONFIG.stat.max && mu.state !== MuMove.Dock && ad <= CONFIG.mage.arcRangePx + CO.muW / 2 && p.onGround && !sucking && ring === 0) held.push(A.Ability);
    // Batch 115: hold Jump in front of a dash coming at him (carried on its air onto the lip).
    const riding = (mu.state === MuMove.Dash || mu.state === MuMove.DashTell) && Math.sign(-dx) === mu.dir;
    if (ring === 0 && !p.compressed && !p.onGround && (p.vy < 0 || riding)) held.push(A.Jump);
    if (ring === 0 && sk.heal && !sucking && p.wisps <= st.healWisps && p.dust >= P.healCost && p.onGround && (mu.state === MuMove.Dock || ad > st.healFarPx)) {
      held.length = 0;
      held.push(A.Heal);
      mx = 0;
    }
    step(w, inp, held, mx);
  }
  return t;
}

// ---- Hairball bosses: the Elite (R1) and the Matriarch (R3) (batch 33) ----

// The batch 9 / batch 14 boss bot (keep away, jump rolls coming at it, back off from a
// Shake or Burst, slash it while dizzy or resting near, slash mites in reach, heal when low
// and safe), seeing the boss `react` steps late: it acts on where the boss was and what it
// was doing then, so a slower player reacts to every move later. Like a player who has
// learned the roll's tell, it times its jump from the tell it saw: it jumps when, by what
// it saw, the roll would reach it within JUMP_LEAD steps.
const SEEN = 64;
const JUMP_LEAD = 10;
// Batch 115: a ball taller than a jump is ridden over on its bow wave: jump this many steps
// before the tell ends (at the apex as the roll starts) and hold Jump until it has passed.
export const BOW_LEAD = 18;
export function bigRoll(r: number): boolean {
  return CONFIG.bow.on && 2 * r > CONFIG.bow.minH;
}
const ROLL_TELL = [CONFIG.hairball.rollTellS, CONFIG.elite.rollTellS, CONFIG.matriarch.rollTellS];
const ROLL_SPEED = [CONFIG.hairball.rollSpeed, CONFIG.elite.rollSpeed, CONFIG.matriarch.rollSpeed];
export function hairFight(w: World, inp: Input, boss: () => Hairball | null, on: () => boolean, left: number, right: number, sk: Skill, maxS = 400) {
  const hx = new Float32Array(SEEN);
  const hs = new Uint8Array(SEEN);
  const hd = new Int8Array(SEEN);
  const ht = new Uint16Array(SEEN);
  let t = 0;
  let lastSlash = -99;
  for (t = 0; t < HZ * maxS && on() && w.player.deaths === 0; t++) {
    const now = boss();
    if (now === null) break;
    const k = t % SEEN;
    hx[k] = now.x;
    hs[k] = now.state;
    hd[k] = now.dir;
    ht[k] = Math.min(now.t, 65535);
    const j = (t - Math.min(t, sk.react)) % SEEN;
    const ex = hx[j]!;
    const es = hs[j]!;
    const p = w.player;
    const dx = ex - p.x;
    const ad = Math.abs(dx);
    const held: number[] = [];
    let mx = 0;
    const toward = dx > 0 ? 1 : -1;
    let mite = -1;
    const ms = w.mites.pool.active;
    for (let i = 0; i < w.mites.pool.count; i++) if (Math.abs(ms[i]!.x - p.x) < 70) mite = i;
    const opening = es === BState.Dizzy || (es === BState.Rest && ad < 150);
    // Batch 115: a roll that has passed him no longer stops him slashing mites.
    const coming = -dx * hd[j]! > -(now.r + 15);
    if (mite >= 0 && !(coming && (es === BState.Roll || es === BState.RollTell))) {
      p.facing = ms[mite]!.x > p.x ? 1 : -1;
      if (t - lastSlash > 20) {
        held.push(A.Slash);
        lastSlash = t;
      }
    } else if (opening && !p.onGround && ad < now.r + 20 && bigRoll(now.r)) {
      // Batch 115: above a stopped giant ball: steer off it, never land on it.
      mx = -toward;
    } else if (opening) {
      mx = ad > now.r + 30 ? toward : 0;
      if (ad < now.r + 60 && t - lastSlash > 20) {
        p.facing = toward;
        held.push(A.Slash);
        lastSlash = t;
      }
    } else if (es === BState.RollTell && Math.sign(-dx) === hd[j]) {
      // Steps until the roll reaches him, by what he saw.
      const tell = Math.round(ROLL_TELL[now.kind]! * HZ);
      const arrive = tell - ht[j]! + Math.max(0, ad - now.r - P.coreR) / ROLL_SPEED[now.kind]!;
      // Batch 115: a giant ball is jumped when its roll starts (below), not in the tell.
      if (!bigRoll(now.r) && p.onGround && arrive <= JUMP_LEAD && inp.held[A.Jump] === 0) held.push(A.Jump);
    } else if (es === BState.Roll && Math.sign(-dx) === hd[j]) {
      if (p.onGround && ad < (bigRoll(now.r) ? now.r + 240 : 160)) held.push(A.Jump);
    } else if (es === BState.Roll) {
      mx = toward;
    } else if (es === BState.ShakeTell || es === BState.BurstTell || ad < 180) {
      mx = -toward;
      if (p.x < left + 80 || p.x > right - 60) mx = toward;
    } else if (es === BState.SpitTell) {
      mx = p.x > (left + right) / 2 ? -1 : 1;
    }
    // Batch 115: hold Jump over a roll only while it is still coming at him.
    if (!p.onGround && (p.vy < 0 || (es === BState.Roll && (coming || !bigRoll(now.r))))) held.push(A.Jump);
    if (sk.heal && p.wisps <= 8 && p.dust >= P.healCost && (es === BState.Dizzy || ad > 320) && p.onGround && mite < 0) {
      held.length = 0;
      held.push(A.Heal);
      mx = 0;
    }
    step(w, inp, held, mx);
  }
  return t;
}

// ---- The Sunbeam Prism (batch 41) ----

// Sees the Prism's pose `react` steps late. A Sweep's hot spot coming at him: jump as it
// nears and drift over it. A Split's wind-up: step into the gap beside where it aimed. While
// it rests, slash its body. Heals in a rest when low (skill heal).
export function prismFight(w: World, inp: Input, sk: Skill, maxS = 300) {
  const pr = w.prism;
  const PR = CONFIG.prism;
  let t = 0;
  let last = -99;
  let gapX = -1;
  for (t = 0; t < HZ * maxS && !pr.done && w.player.deaths === 0; t++) {
    const p = w.player;
    const held: number[] = [];
    let mx = 0;
    const seenTell = pr.t >= sk.react;
    const dx = pr.x - p.x;
    if (pr.state === PMove.Sweep) {
      const toward = (p.x - pr.spotX) * pr.spotDir > 0;
      const d = Math.abs(p.x - pr.spotX);
      if (p.onGround && toward && d < PR.spotW / 2 + P.coreR + 60 && inp.held[A.Jump] === 0) held.push(A.Jump);
      else if (!p.onGround) held.push(A.Jump);
      gapX = -1;
    } else if (pr.state === PMove.SplitTell && seenTell) {
      if (gapX < 0) {
        const mid = (pr.x + p.x) / 2;
        gapX = p.x + (p.x < mid ? -1 : 1) * PR.splitGapPx / 2;
        if (gapX < pr.x - 400 || gapX > pr.x + 400) gapX = p.x - (gapX - p.x);
      }
      mx = Math.abs(gapX - p.x) > 4 ? Math.sign(gapX - p.x) : 0;
    } else if (pr.state === PMove.Split) {
      mx = 0;
    } else if (pr.state === PMove.Idle) {
      gapX = -1;
      if (sk.heal && p.wisps <= 8 && p.dust >= P.healCost && p.onGround) held.push(A.Heal);
      else {
        mx = Math.abs(dx) > PR.w / 2 + 20 ? Math.sign(dx) : 0;
        if (Math.abs(dx) < PR.w / 2 + 40 && t - last > 18) {
          p.facing = dx > 0 ? 1 : -1;
          held.push(A.Slash);
          last = t;
        }
      }
    } else if (!p.onGround) {
      held.push(A.Jump);
    }
    step(w, inp, held, mx);
  }
  return { s: t / HZ, hits: w.player.hurts, died: w.player.deaths > 0, won: pr.done };
}

// ---- Static Flea and Roach Sentinel (batches 47-48; moved from their tests in batch 52) ----

// The fairness bot: walk at the nearest flea; an orb coming within reach: slash it (a pop),
// or jump it when it is above slash height; slash a flea in reach; heal when low. It sees the
// flea's state `react` steps late (it acts on the pose it saw).
export function fleaBot(w: World, inp: Input, sk: Skill, maxS = 60): { s: number; hits: number; won: boolean } {
  const seen = new Uint8Array(64);
  let last = -99;
  let t = 0;
  const h0 = w.player.hurts;
  for (t = 0; t < HZ * maxS && w.fleas.pool.count > 0 && w.player.deaths === 0; t++) {
    const p = w.player;
    const held: number[] = [];
    let mx = 0;
    let fl = w.fleas.pool.active[0]!;
    for (let i = 1; i < w.fleas.pool.count; i++) if (Math.abs(w.fleas.pool.active[i]!.x - p.x) < Math.abs(fl.x - p.x)) fl = w.fleas.pool.active[i]!;
    seen[t % 64] = fl.state;
    const st = seen[(t - Math.min(t, sk.react)) % 64]!;
    let orb = -1;
    let od = 1e9;
    for (let i = 0; i < w.fleas.orbs.count; i++) {
      const o = w.fleas.orbs.active[i]!;
      const d = o.x - p.x;
      if ((d > 0 ? o.vx < 0 : o.vx > 0) && Math.abs(d) < Math.abs(od)) {
        od = d;
        orb = i;
      }
    }
    const dx = fl.x - p.x;
    if (orb >= 0 && Math.abs(od) < 46) {
      p.facing = od > 0 ? 1 : -1;
      if (t - last > 10) {
        held.push(A.Slash);
        last = t;
      }
    } else if (sk.heal && p.wisps <= 8 && p.dust >= CONFIG.player.healCost && p.onGround && w.fleas.orbs.count === 0) {
      held.push(A.Heal);
    } else if (Math.abs(dx) < 34) {
      p.facing = dx > 0 ? 1 : -1;
      if (t - last > 14) {
        held.push(A.Slash);
        last = t;
      }
    } else if (st !== LState.Tell || Math.abs(dx) > 200) {
      mx = dx > 0 ? 1 : -1;
    }
    step(w, inp, held, mx);
  }
  return { s: t / HZ, hits: w.player.hurts - h0, won: w.fleas.pool.count === 0 };
}

// The fairness bot: its back is the way in. Facing it, walk up and jump over it while it walks
// or rests (not while it rears or slams: then back off beyond the strike); behind it, slash
// its back while it turns; when it rests or staggers, slash whatever side is near. It sees the
// roach's state `react` steps late. Heals when low and safe.
// A solid within 30 px ahead at body height, low enough to jump (top within 90 px up).
function solidAhead(w: World, dir: number): boolean {
  const p = w.player;
  const s = w.room.solids;
  const x = p.x + dir * (CONFIG.player.bodyHalfW + 30);
  for (let i = 0; i < s.length; i += 4) {
    const top = s[i + 1]!;
    if (top >= p.y - 1 || top < p.y - 90) continue;
    if (x > s[i]! && x < s[i]! + s[i + 2]!) return true;
  }
  return false;
}

export function roachBot(w: World, inp: Input, sk: Skill, maxS = 90): { s: number; hits: number; won: boolean } {
  const seen = new Uint8Array(64);
  const seenDir = new Int8Array(64);
  let last = -99;
  let t = 0;
  const h0 = w.player.hurts;
  const keep = CONFIG.roach.halfW + CONFIG.roach.slamPx + CONFIG.player.coreR + 24;
  let vault = 0;
  for (t = 0; t < HZ * maxS && w.roaches.pool.count > 0 && w.player.deaths === 0; t++) {
    const p = w.player;
    const r = w.roaches.pool.active[0]!;
    seen[t % 64] = r.state;
    seenDir[t % 64] = r.dir;
    const j = (t - Math.min(t, sk.react)) % 64;
    const st = seen[j]!;
    const facing = (p.x - r.x) * seenDir[j]! > 0;
    const dx = r.x - p.x;
    const ad = Math.abs(dx);
    const toward = dx > 0 ? 1 : -1;
    const held: number[] = [];
    let mx = 0;
    const open = st === RState.Rest || st === RState.Stagger || !facing;
    if (!p.onGround) {
      // Over it: keep going to land behind, holding Jump while rising.
      mx = vault;
      if (p.vy < 0) held.push(A.Jump);
    } else if (open) {
      vault = 0;
      if (ad > CONFIG.roach.halfW + 14) mx = toward;
      else if (t - last > 12) {
        p.facing = toward;
        held.push(A.Slash);
        last = t;
      }
    } else if (st === RState.Tell || st === RState.Slam) {
      if (ad < keep + 30) mx = -toward;
    } else if (sk.heal && p.wisps <= 8 && p.dust >= CONFIG.player.healCost && ad > keep) held.push(A.Heal);
    else if (ad < CONFIG.roach.halfW + 60) {
      vault = toward;
      held.push(A.Jump);
      mx = toward;
    } else mx = toward;
    // Batch 52: a solid a jump high in the way (R12's paper balls): hop it.
    if (mx !== 0 && p.onGround && !held.includes(A.Jump) && solidAhead(w, mx)) {
      held.push(A.Jump);
      vault = mx;
    }
    step(w, inp, held, mx);
  }
  return { s: t / HZ, hits: w.player.hurts - h0, won: w.roaches.pool.count === 0 };
}

