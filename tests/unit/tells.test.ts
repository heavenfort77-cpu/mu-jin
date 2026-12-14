import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { SpeechQueue, type SpeakerId, type VoiceBackend } from '../../src/core/speech';
import { ColdOpen, Phase } from '../../src/game/coldOpen';
import { BState, Kind } from '../../src/game/hairballs';
import { MState } from '../../src/game/mites';
import { R1 } from '../../src/game/rooms';
import { newPose, P_FLASH, poseDistance, TellKind, tellPose, type TellKindId } from '../../src/game/tells';
import { World } from '../../src/game/world';
import type { StringKey } from '../../src/config';

// Decision 137: enemy tells are poses on the enemy's own body; never a coloured mark of the
// zone a move will hit. Colour only as the closing flash.
const T = CONFIG.tells;
const C = CONFIG.coldOpen;
const HZ = CONFIG.loop.stepHz;

// Records what a draw call sends to the canvas: every fill style set, every point and rect,
// and any line path (moveTo or lineTo).
function recCtx() {
  const rec = { styles: [] as string[], xs: [] as number[], ys: [] as number[], lines: 0, rot: 0 };
  const pt = (x: number, y: number) => { rec.xs.push(x); rec.ys.push(y); };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(t, k) {
      if (k === 'fillRect') return (x: number, y: number, w: number, h: number) => { pt(x, y); pt(x + w, y + h); };
      if (k === 'arc') return (x: number, y: number, r: number) => { pt(x - r, y - r); pt(x + r, y + r); };
      if (k === 'ellipse') return (x: number, y: number, rx: number, ry: number) => { pt(x - rx, y - ry); pt(x + rx, y + ry); };
      if (k === 'moveTo' || k === 'lineTo') return () => rec.lines++;
      if (k === 'rotate') return (a: number) => { rec.rot = Math.max(rec.rot, Math.abs(a)); };
      if (k in t) return t[k as string];
      return () => undefined;
    },
    set(t, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') rec.styles.push(String(v));
      t[k as string] = v;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, rec };
}

class NoVoice implements VoiceBackend {
  available = false;
  speak(_s: SpeakerId, _k: StringKey, _t: string, _e: () => void) { return -1; }
  cancel() {}
}
function coldOpen() {
  return new ColdOpen(new SpeechQueue(new NoVoice(), { show: () => undefined, hide: () => undefined }));
}

describe('enemy tells are poses on the body (decision 137)', () => {
  const lengths: [string, TellKindId, number][] = [
    ['mite hop', TellKind.MiteHop, CONFIG.mite.tellS],
    ['hairball roll', TellKind.Roll, CONFIG.hairball.rollTellS],
    ['hairball spit', TellKind.Spit, CONFIG.hairball.spitTellS],
    ['elite roll', TellKind.Roll, CONFIG.elite.rollTellS],
    ['elite spit', TellKind.Spit, CONFIG.elite.spitTellS],
    ['elite burst', TellKind.Burst, CONFIG.elite.burstTellS],
    ['matriarch roll', TellKind.Roll, CONFIG.matriarch.rollTellS],
    ['matriarch spit', TellKind.Spit, CONFIG.matriarch.spitTellS],
    ['matriarch shake', TellKind.Shake, CONFIG.matriarch.shakeTellS],
    ['Mu dash', TellKind.MuDash, C.dashTellS],
    ['warden slam', TellKind.Slam, CONFIG.warden.slamWindupS],
    ['larva lunge', TellKind.MiteHop, CONFIG.warden.lungeWindupS],
  ];

  it('every tell is at least 0.4 s, snaps into a clear pose and flashes only at its end', () => {
    const p = newPose();
    for (const [name, kind, need] of lengths) {
      expect(need, name).toBeGreaterThanOrEqual(0.4);
      tellPose(kind, T.easeS, need, 1, p);
      expect(poseDistance(p, 20), name).toBeGreaterThanOrEqual(0.15);
      expect(p[P_FLASH], name).toBe(0);
      tellPose(kind, need - T.flashS - 1 / HZ, need, 1, p);
      expect(p[P_FLASH], name).toBe(0);
      tellPose(kind, need - 1 / HZ, need, 1, p);
      expect(p[P_FLASH], name).toBe(1);
    }
  });

  it('Mu draws its tell on its own body: no lines, nothing on the floor or at the target', () => {
    const c = coldOpen();
    c.muX = 700;
    c.muPX = 700;
    c.x = 260;
    c.target = 330;
    const top = c.floorY - C.muH;
    for (const [phase, t] of [[Phase.Scan, 0.5], [Phase.Tell, 0.05], [Phase.Tell, 0.5], [Phase.Tell, C.dashTellS - 0.02]] as const) {
      c.phase = phase;
      c.t = t;
      const { ctx, rec } = recCtx();
      c.drawMu(ctx, c.muX);
      expect(rec.lines, `phase ${phase} t ${t}`).toBe(0);
      expect(rec.rot).toBeLessThanOrEqual(0.1);
      const minX = Math.min(...rec.xs);
      const maxX = Math.max(...rec.xs);
      expect(minX).toBeGreaterThanOrEqual(c.muX - C.muW / 2 - T.muBackPx - 1);
      expect(maxX).toBeLessThanOrEqual(c.muX + C.muW / 2 + T.muBackPx + 1);
      expect(Math.min(...rec.ys)).toBeGreaterThanOrEqual(top - C.turretH - 1);
      expect(Math.max(...rec.ys)).toBeLessThanOrEqual(c.floorY + 0.5);
      // The scan stays on the turret face (decision 138).
      expect(rec.styles.includes(C.colScan)).toBe(true);
    }
    // The lens glints only at the end of the tell.
    c.phase = Phase.Tell;
    c.t = 0.3;
    const mid = recCtx();
    c.drawMu(mid.ctx, c.muX);
    expect(mid.rec.styles.includes(C.colGlint)).toBe(false);
    // Red lens light through the tell (decision 139), plain lens outside it.
    expect(mid.rec.styles.includes(C.colLensTell)).toBe(true);
    expect(mid.rec.styles.includes(C.colLens)).toBe(false);
    c.phase = Phase.Scan;
    const scan = recCtx();
    c.drawMu(scan.ctx, c.muX);
    expect(scan.rec.styles.includes(C.colLens)).toBe(true);
    c.phase = Phase.Tell;
    c.t = C.dashTellS - 0.02;
    const end = recCtx();
    c.drawMu(end.ctx, c.muX);
    expect(end.rec.styles.includes(C.colGlint)).toBe(true);
  });

  it('the cold open draws nothing at the dash target during the tell', () => {
    // Batch 132: Mu at size (batch 115, 1,100 px) covers the target band in the cold open,
    // so the band is compared with the same scene at rest: a marker would be extra points.
    const c = coldOpen();
    c.phase = Phase.Tell;
    c.x = 120;
    c.px = 120;
    c.muX = c.stageW - C.muOnscreenPx + C.muW / 2;
    c.muPX = c.muX;
    c.target = 300 + C.muW / 2;
    c.t = 0.5;
    c.total = 30;
    const { ctx, rec } = recCtx();
    c.draw(ctx, 1, 1);
    const band = (r: typeof rec) => {
      let n = 0;
      for (let i = 0; i < r.xs.length; i++) {
        if (Math.abs(r.xs[i]! - c.target) < 40 && r.ys[i]! > c.floorY - 90 && r.ys[i]! < c.floorY) n++;
      }
      return n;
    };
    const near = band(rec);
    // No extra line paths in the tell: the same scene with Mu at rest draws as many.
    c.phase = Phase.Rest;
    const rest = recCtx();
    c.draw(rest.ctx, 1, 1);
    expect(near).toBe(band(rest.rec));
    expect(rec.lines).toBe(rest.rec.lines);
  });

  it('mites and hairballs keep their body colour through the tell until the closing flash', () => {
    const W = CONFIG.world;
    const w = new World();
    w.enter(R1, 40);
    w.mites.pool.releaseAll();
    w.hairballs.pool.releaseAll();
    const m = w.mites.pool.acquire()!;
    m.x = 400; m.px = 400; m.y = R1.floorY; m.py = R1.floorY; m.state = MState.Tell; m.dir = -1;
    const b = w.hairballs.spawn(Kind.Elite, 700, R1.floorY)!;
    b.flash = 99;
    for (const s of [BState.RollTell, BState.SpitTell, BState.BurstTell]) {
      b.state = s;
      m.t = Math.round(0.2 * HZ);
      b.t = Math.round(0.2 * HZ);
      const mid = recCtx();
      w.draw(mid.ctx, 1, 1, false);
      expect(mid.rec.styles.includes(W.colMiteFlash)).toBe(false);
      expect(mid.rec.styles.includes(CONFIG.elite.colTellFlash)).toBe(false);
      m.t = Math.round(CONFIG.mite.tellS * HZ) - 1;
      b.t = w.hairballs.tellSteps(b) - 1;
      const end = recCtx();
      w.draw(end.ctx, 1, 1, false);
      expect(end.rec.styles.includes(W.colMiteFlash)).toBe(true);
      expect(end.rec.styles.includes(CONFIG.elite.colTellFlash)).toBe(true);
    }
  });
});
