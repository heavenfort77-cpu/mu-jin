// R4's boss set (batch 20, decision 143): the Mothball Warden and three moth larvae, after
// Pac-Man's ghosts. Each member has one simple targeting rule and no map or memory (the
// contrast with Mu, the single learning boss, decision 112); together they act as a team.
//   Warden (boss): targets the dustball's x directly; at low health speeds up and never rests.
//   Ambusher: targets a set distance ahead of where he faces.
//   Flanker: doubles the vector from the Warden to a point just ahead of him.
//   Shy one: chases only from far away; up close it heads back to its corner.
// Every so often the team scatters to its corners: the rest window. All harm comes from
// strikes with a pose tell (decision 137) of at least 0.4 s; bodies never hurt or shove.
// Strikes are scheduled so only one is live at a time, with a gap around it, and every
// wind-up runs its full fixed length, so the team can never trap him.
// Box prototype: shapes only; numbers in CONFIG.warden are proposals.

import { CONFIG } from '../config';
import { cue, cueAt, S } from '../core/sfx';
import { Crit, type FeltArt } from './felt';
import { GATE_OPEN_X, type RoomDef } from './rooms';
import { newPose, P_DX, P_DY, P_FLASH, P_SX, P_SY, restPose, tellPose, TellKind } from './tells';

const C = CONFIG.warden;
const HZ = CONFIG.loop.stepHz;

export const Role = { Warden: 0, Ambush: 1, Flank: 2, Shy: 3 } as const;
export const WState = { Move: 0, Windup: 1, Live: 2, Recover: 3, Down: 4 } as const;
export const Mode = { Scatter: 0, Chase: 1 } as const;

// What the team needs to know of the dustball each step.
export interface Target {
  x: number;
  y: number;
  facing: number;
  onGround: boolean;
}

export class Member {
  role: number;
  x = 0;
  dir = 1;
  state: number = WState.Move;
  // Steps in the current state; steps since the last reversal; cooldown steps left.
  t = 0;
  turnT = 0;
  cd = 0;
  hp = 0;
  // Last hit id that touched it (one hit per swing), and whether the live strike landed.
  hitBy = -1;
  landed = false;
  // The x it heads for this step (read by the tests).
  tx = 0;
  constructor(role: number) {
    this.role = role;
  }
}

// Wind-up and live lengths in steps, by role.
function needSteps(role: number): number {
  return Math.round((role === Role.Warden ? C.slamWindupS : C.lungeWindupS) * HZ);
}

function liveSteps(role: number): number {
  return Math.round((role === Role.Warden ? C.slamLiveS : C.lungeLiveS) * HZ);
}

function sgn(v: number): number {
  return v < 0 ? -1 : 1;
}

export class Warden {
  readonly members: readonly Member[] = [new Member(Role.Warden), new Member(Role.Ambush), new Member(Role.Flank), new Member(Role.Shy)];
  fightOn = false;
  done = false;
  fights = 0;
  // Hits that landed on a turned back (Rogue 2-piece, batch 27).
  crits = 0;
  mode: number = Mode.Scatter;
  modeT = 0;
  // Steps played in the fight; the step the last live strike ended (gap rule).
  stepN = 0;
  lastLiveEnd = -1e9;
  // Counters for the tests and the fairness monitor.
  strikes = 0;
  scatters = 0;
  // Gains to report: the Warden crumbled (the world clears it), larvae curled this step.
  wonNow = false;
  curls = 0;
  curlX = 0;
  // Arena ends (corners), set on spawn.
  left = 0;
  right = 0;
  private gateSolid = -1;
  private floorY = 0;
  private solids: Float32Array = new Float32Array(0);
  private readonly turnSteps = Math.round(C.turnMinS * HZ);
  private readonly gapSteps = Math.round(C.gapS * HZ);
  private readonly pose = newPose();

  // Room entry, a nest rest and a respawn: the team back home, the gate open.
  spawn(room: RoomDef): void {
    this.fightOn = false;
    this.gateSolid = -1;
    if (room.wardenX < 0) return;
    this.gateSolid = room.gateSolid;
    this.floorY = room.floorY;
    this.solids = room.solids;
    room.solids[room.gateSolid * 4] = GATE_OPEN_X;
    this.left = room.wardenX + CONFIG.eliteArena.gateW + C.marginPx;
    this.right = room.w - C.marginPx;
    this.mode = Mode.Scatter;
    this.modeT = 0;
    this.stepN = 0;
    this.lastLiveEnd = -1e9;
    for (let i = 0; i < 4; i++) {
      const m = this.members[i]!;
      m.state = this.done ? WState.Down : WState.Move;
      m.x = this.corner(m.role);
      m.dir = m.x > (this.left + this.right) / 2 ? -1 : 1;
      m.t = 0;
      m.turnT = 0;
      m.cd = 0;
      m.hitBy = -1;
      m.landed = false;
      m.hp = m.role === Role.Warden ? C.wardenHp : C.larvaHp;
      m.tx = m.x;
    }
  }

  // @hot
  corner(role: number): number {
    return role === Role.Warden || role === Role.Flank ? this.right : this.left;
  }

  // Batch 151: the way out of the slam's column for a body at x px, half width hw: -1 or 1
  // (the nearer edge), 0 when it is already clear.
  // Playtest 2026-12-26: before its wind-up it still walks: the column is where it will stand
  // when it may slam, on the side he is on; and never out into the arena's end.
  slamOut(x: number, hw: number): number {
    const m = this.members[0]!;
    const walks = m.state === WState.Move;
    const side = walks ? (x >= m.x ? 1 : -1) : m.dir;
    const go = walks ? this.speed(m) * this.slamWait(m) : 0;
    const at = this.scattering(m) ? m.x + m.dir * go : m.x + side * Math.min(go, Math.abs(x - m.x));
    const c = at + (side * (C.slamNearPx + C.slamFarPx)) / 2;
    const reach = (C.slamFarPx - C.slamNearPx) / 2 + hw;
    if (Math.abs(x - c) > reach) return 0;
    const out = x === c ? side : Math.sign(x - c);
    const to = c + out * reach;
    const wall = C.marginPx - CONFIG.player.bodyHalfW;
    return to < this.left - wall || to > this.right + wall ? -out : out;
  }

  private scattering(m: Member): boolean {
    return m.state === WState.Move && this.mode === Mode.Scatter && !this.elroy();
  }

  // Playtest 2026-12-26: steps until the walking Warden may slam: its cooldown, and the rest
  // of its scatter.
  private slamWait(m: Member): number {
    return this.scattering(m) ? Math.max(m.cd, this.scatterSteps() - this.modeT) : m.cd;
  }

  private scatterSteps(): number {
    return Math.round((this.stepN <= this.modeT ? C.openScatterS : C.scatterS) * HZ);
  }

  // Batch 151: steps until the Warden's slam lands (in its wind-up), or -1. Playtest
  // 2026-12-26: also while its cooldown (or its scatter) runs out with him in reach (its wind-up alone is too
  // short for a slow player in the middle of the column to walk out).
  slamIn(p: Target): number {
    const m = this.members[0]!;
    if (!this.fightOn) return -1;
    if (m.state === WState.Move) {
      const wait = this.slamWait(m);
      return wait > 0 && Math.abs(p.x - m.x) <= C.slamReachPx ? wait + needSteps(Role.Warden) : -1;
    }
    if (m.state !== WState.Windup) return -1;
    return Math.max(0, needSteps(Role.Warden) - m.t);
  }

  anyWindup(): boolean {
    if (!this.fightOn) return false;
    for (let i = 0; i < 4; i++) if (this.members[i]!.state === WState.Windup) return true;
    return false;
  }

  elroy(): boolean {
    return this.members[0]!.hp <= C.wardenHp * C.elroyAtK;
  }

  scatterOn(): boolean {
    return this.mode === Mode.Scatter;
  }

  step(room: RoomDef, p: Target): void {
    if (room.wardenX < 0 || this.done) return;
    if (!this.fightOn) {
      if (p.x <= room.wardenX + C.startInPx) return;
      this.fightOn = true;
      this.fights++;
      room.solids[this.gateSolid * 4] = room.wardenX;
    }
    this.stepN++;
    this.stepMode();
    for (let i = 0; i < 4; i++) this.stepMember(this.members[i]!, p);
  }

  private stepMode(): void {
    this.modeT++;
    const scatter = this.mode === Mode.Scatter;
    const lenS = scatter ? (this.stepN <= this.modeT ? C.openScatterS : C.scatterS) : C.chaseS;
    if (this.modeT < Math.round(lenS * HZ)) return;
    this.mode = scatter ? Mode.Chase : Mode.Scatter;
    if (!scatter) this.scatters++;
    this.modeT = 0;
    // The whole team reverses at a mode switch (the ghosts' tell).
    for (let i = 0; i < 4; i++) {
      const m = this.members[i]!;
      if (m.state !== WState.Move) continue;
      m.dir = -m.dir;
      m.turnT = 0;
    }
  }

  // The member's one rule: the x it heads for.
  target(m: Member, p: Target): number {
    let tx: number;
    const tile = C.tilePx;
    if (this.mode === Mode.Scatter && !(m.role === Role.Warden && this.elroy())) tx = this.corner(m.role);
    else if (m.role === Role.Warden) tx = p.x;
    else if (m.role === Role.Ambush) tx = p.x + p.facing * C.ambushTiles * tile;
    else if (m.role === Role.Flank) {
      const pivot = p.x + p.facing * C.flankTiles * tile;
      tx = 2 * pivot - this.members[0]!.x;
    } else tx = Math.abs(p.x - m.x) >= C.shyTiles * tile ? p.x : this.corner(m.role);
    return tx < this.left ? this.left : tx > this.right ? this.right : tx;
  }

  private speed(m: Member): number {
    if (m.role === Role.Warden) return this.elroy() ? C.wardenSpeed * C.elroyK : C.wardenSpeed;
    if (m.role === Role.Ambush) return C.ambushSpeed;
    if (m.role === Role.Flank) return C.flankSpeed;
    return C.shySpeed;
  }

  private stepMember(m: Member, p: Target): void {
    m.t++;
    if (m.cd > 0) m.cd--;
    const warden = m.role === Role.Warden;
    if (m.state === WState.Down) {
      if (warden || m.t < Math.round(C.larvaDownS * HZ)) return;
      // Crawls back in from its corner (the ghosts' eyes go home).
      m.state = WState.Move;
      m.t = 0;
      cueAt(S.larvaSqueak, m.x);
      m.hp = C.larvaHp;
      m.x = this.corner(m.role);
      return;
    }
    if (m.state === WState.Windup) {
      this.stepWindup(m, warden);
      return;
    }
    if (m.state === WState.Live) {
      if (!warden) this.lungeMove(m);
      if (m.t >= liveSteps(m.role)) {
        m.state = WState.Recover;
        m.t = 0;
        this.lastLiveEnd = this.stepN;
      }
      return;
    }
    if (m.state === WState.Recover) {
      if (m.t < Math.round((warden ? C.slamRecoverS : C.lungeRecoverS) * HZ)) return;
      m.state = WState.Move;
      m.t = 0;
      m.cd = Math.round((warden ? C.slamCooldownS : C.lungeCooldownS) * HZ);
      return;
    }
    if (this.wantsStrike(m, p)) {
      m.state = WState.Windup;
      m.t = 0;
      cueAt(warden ? S.tellBig : S.tellSmall, m.x);
      if (!warden) cueAt(S.larvaWind, m.x);
      m.dir = p.x >= m.x ? 1 : -1;
      return;
    }
    m.tx = this.target(m, p);
    const d = m.tx - m.x;
    if (Math.abs(d) <= C.deadPx) return;
    m.turnT++;
    if (sgn(d) !== m.dir && m.turnT >= this.turnSteps) {
      m.dir = sgn(d);
      m.turnT = 0;
    }
    const v = this.speed(m);
    m.x += m.dir * v;
    if (m.x < this.left) m.x = this.left;
    if (m.x > this.right) m.x = this.right;
  }

  // A strike starts in chase (the Warden's also in its last stand), off cooldown, when the
  // dustball is in reach and the strike fits the schedule.
  private wantsStrike(m: Member, p: Target): boolean {
    if (m.cd > 0) return false;
    if (!this.inReach(m, p)) return false;
    return this.mayStart(m);
  }

  private inReach(m: Member, p: Target): boolean {
    const warden = m.role === Role.Warden;
    if (this.mode === Mode.Scatter && !(warden && this.elroy())) return false;
    const dx = p.x - m.x;
    if (warden) return Math.abs(dx) <= C.slamReachPx;
    // Larvae lunge along the floor only: a dustball on a platform is out of their reach.
    if (!p.onGround || p.y < this.floorY - 2) return false;
    return Math.abs(dx) <= C.lungeReachPx && Math.abs(dx) > C.larvaW / 2 && this.headroom(p.x);
  }

  // True if nothing overhangs x lower than lungeHeadroomPx above the floor (a full jump fits).
  private headroom(x: number): boolean {
    const s = this.solids;
    const hw = CONFIG.player.bodyHalfW;
    const top = this.floorY - C.lungeHeadroomPx;
    for (let i = 0; i < s.length; i += 4) {
      const sy = s[i + 1]!;
      if (sy >= this.floorY || sy + s[i + 3]! <= top) continue;
      if (x + hw <= s[i]! || x - hw >= s[i]! + s[i + 2]!) continue;
      return false;
    }
    return true;
  }

  // Wind-up: a fixed length, so a member's tell always runs the same time and can be
  // learned. The strike goes live when it ends.
  private stepWindup(m: Member, warden: boolean): void {
    if (m.t < needSteps(m.role)) return;
    m.state = WState.Live;
    m.t = 0;
    if (warden) cueAt(S.slamImpact, m.x);
    m.landed = false;
    this.strikes++;
  }

  // Strike scheduling (batch 20; holding a wind-up made a held pose look like one about to
  // strike, which baited players): a wind-up starts only if its live window will sit at
  // least gapS clear of every other live or scheduled one, before or after it.
  mayStart(self: Member): boolean {
    const s0 = this.stepN + needSteps(self.role);
    const e0 = s0 + liveSteps(self.role);
    const g = this.gapSteps + 1;
    if (s0 < this.lastLiveEnd + g) return false;
    for (let i = 0; i < 4; i++) {
      const o = this.members[i]!;
      if (o === self) continue;
      let s1: number;
      if (o.state === WState.Windup) s1 = this.stepN + needSteps(o.role) - o.t;
      else if (o.state === WState.Live) s1 = this.stepN - o.t;
      else continue;
      const e1 = s1 + liveSteps(o.role);
      if (!(s0 >= e1 + g || e0 + g <= s1)) return false;
    }
    return true;
  }

  private lungeMove(m: Member): void {
    m.x += (m.dir * C.lungePx) / (C.lungeLiveS * HZ);
    if (m.x < this.left) m.x = this.left;
    if (m.x > this.right) m.x = this.right;
  }

  // The live strike's damage to a dustball whose core is at (x, cy) with radius r, or 0.
  // A strike lands once. The Slat Slam is a column in front of the Warden, ceiling to floor;
  // a lunge is the larva's own body along the floor.
  strikeHit(x: number, cy: number, r: number, floorY: number): number {
    if (!this.fightOn) return 0;
    for (let i = 0; i < 4; i++) {
      const m = this.members[i]!;
      if (m.state !== WState.Live || m.landed) continue;
      if (m.role === Role.Warden) {
        const a = m.x + m.dir * C.slamNearPx;
        const b = m.x + m.dir * C.slamFarPx;
        const lo = a < b ? a : b;
        const hi = a < b ? b : a;
        if (x + r < lo || x - r > hi) continue;
        m.landed = true;
        return C.slamWisps;
      }
      if (x + r < m.x - C.larvaW / 2 || x - r > m.x + C.larvaW / 2) continue;
      if (cy + r < floorY - C.larvaH || cy - r > floorY) continue;
      m.landed = true;
      return C.lungeWisps;
    }
    return 0;
  }

  // The x of the member whose strike just landed (for knockback direction).
  liveX(): number {
    for (let i = 0; i < 4; i++) if (this.members[i]!.state === WState.Live) return this.members[i]!.x;
    return 0;
  }

  // A hit box (x, y, w, h) from a swing with id, worth n hits. Returns the number of members
  // touched; crumbles the Warden and curls larvae (wonNow, curls, curlX for the world).
  // crit: needle-hits added when a member's back is turned to fromX (Rogue 2-piece, batch 27).
  hitBox(b: Float32Array, id: number, n: number, floorY: number, crit = 0, fromX = 0): number {
    if (!this.fightOn) return 0;
    let touched = 0;
    for (let i = 0; i < 4; i++) {
      const m = this.members[i]!;
      if (m.state === WState.Down || m.hitBy === id) continue;
      const warden = m.role === Role.Warden;
      const k = warden ? this.scaleK() : 1;
      const hw = ((warden ? C.wardenW : C.larvaW) * k) / 2;
      const h = (warden ? C.wardenH : C.larvaH) * k;
      if (m.x + hw < b[0]! || m.x - hw > b[0]! + b[2]!) continue;
      if (floorY < b[1]! || floorY - h > b[1]! + b[3]!) continue;
      m.hitBy = id;
      const back = crit > 0 && (m.x - fromX) * m.dir > 0;
      if (back) this.crits++;
      m.hp -= back ? n + crit : n;
      touched++;
      if (m.hp > 0) continue;
      m.state = WState.Down;
      m.t = 0;
      if (warden) this.crumble();
      else {
        this.curls++;
        this.curlX = m.x;
        cueAt(S.popKill, m.x);
      }
    }
    return touched;
  }

  // The Warden crumbles: larvae curl up for good, the gate opens.
  private crumble(): void {
    cue(S.bossDown);
    this.done = true;
    this.fightOn = false;
    this.wonNow = true;
    for (let i = 1; i < 4; i++) {
      this.members[i]!.state = WState.Down;
      this.members[i]!.t = 0;
    }
  }

  openGate(room: RoomDef): void {
    if (this.gateSolid >= 0) room.solids[this.gateSolid * 4] = GATE_OPEN_X;
  }

  remnantOutside(room: RoomDef): number {
    return this.fightOn ? room.wardenX - C.remnantOutPx : -1;
  }

  // Body size factor: the Warden shrinks as it crumbles (no health bar, GDD 8).
  scaleK(): number {
    const hp = this.members[0]!.hp;
    const f = hp <= 0 ? 0 : hp / C.wardenHp;
    return C.minScaleK + (1 - C.minScaleK) * f;
  }

  draw(ctx: CanvasRenderingContext2D, room: RoomDef, art: FeltArt | null = null): number {
    if (room.wardenX < 0) return 0;
    let calls = 0;
    const fy = room.floorY;
    if (this.fightOn && (art === null || !art.feltGate(room))) {
      ctx.fillStyle = C.colGate;
      ctx.fillRect(room.wardenX, 0, CONFIG.eliteArena.gateW, fy);
      calls++;
    }
    for (let i = 3; i >= 0; i--) calls += this.drawMember(ctx, this.members[i]!, fy, art);
    return calls;
  }

  private drawMember(ctx: CanvasRenderingContext2D, m: Member, fy: number, art: FeltArt | null): number {
    const warden = m.role === Role.Warden;
    if (warden && this.done) return 0;
    const p = this.pose;
    if (m.state === WState.Windup) {
      const need = (warden ? C.slamWindupS : C.lungeWindupS) * HZ;
      tellPose(warden ? TellKind.Slam : TellKind.MiteHop, m.t / HZ, need / HZ, m.dir, p);
    } else restPose(p);
    const k = warden ? this.scaleK() : 1;
    const down = m.state === WState.Down;
    const w = (warden ? C.wardenW : C.larvaW) * k * (down ? 0.5 : p[P_SX]!);
    const h = (warden ? C.wardenH : C.larvaH) * k * (down ? 0.9 : p[P_SY]!);
    const x = m.x + p[P_DX]! - w / 2;
    const y = fy - h + p[P_DY]!;
    let col: string = C.colWarden;
    if (down) col = C.colCurled;
    else if (p[P_FLASH] === 1) col = C.colFlash;
    else if (m.role === Role.Ambush) col = C.colAmbush;
    else if (m.role === Role.Flank) col = C.colFlank;
    else if (m.role === Role.Shy) col = C.colShy;
    const felt = art !== null && art.crit !== null;
    if (felt) {
      // Batch 83: the felt Warden and larvae, stretched into the same boxes (tells unchanged).
      const flash = p[P_FLASH] === 1;
      let id: number = warden ? (flash ? Crit.WardenFlash : Crit.Warden) : Crit.LarvaShy;
      if (!warden) {
        if (down) id = Crit.LarvaCurled;
        else if (flash) id = Crit.LarvaFlash;
        else if (m.role === Role.Ambush) id = Crit.LarvaAmbush;
        else if (m.role === Role.Flank) id = Crit.LarvaFlank;
      }
      art.drawCrit(ctx, id, x + w / 2, y + h, w, h, m.dir);
    } else {
      ctx.fillStyle = col;
      ctx.strokeStyle = warden ? C.colWardenEdge : C.colLarvaEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (warden) ctx.rect(x, y, w, h);
      else ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Facing: a darker head end (shapes only; art comes after the owner says the loop works).
      ctx.fillStyle = warden ? C.colWardenEdge : C.colLarvaEdge;
      const hx = m.dir > 0 ? x + w - 6 : x;
      ctx.fillRect(hx, y + 3, 6, warden ? 10 : h - 6);
    }
    if (warden && m.state === WState.Live) {
      // The slat coming down in front of him (the strike itself, drawn while it is live): a
      // bed slat in felt, wood with a dark edge.
      const a = m.x + m.dir * C.slamNearPx;
      const b = m.x + m.dir * C.slamFarPx;
      const sx = a < b ? a : b;
      const sw = Math.abs(b - a);
      ctx.fillStyle = felt ? CONFIG.felt.critters.slat : C.colWardenEdge;
      ctx.fillRect(sx, 0, sw, fy);
      if (felt) {
        ctx.fillStyle = CONFIG.felt.critters.slatEdge;
        ctx.fillRect(sx, 0, 3, fy);
        ctx.fillRect(sx + sw - 3, 0, 3, fy);
      }
      return 4;
    }
    return 3;
  }
  // @hot-end
}
