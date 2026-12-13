// Perf meter (GDD 13; gate = owner decision 46): own work per frame, p95 and worst
// from fixed histograms (no sorting, no allocation per frame), heap growth, PASS/FAIL.
// Turned on with ?perf=1 or #perf.

import { CONFIG } from '../config';

const BIN_MS = 0.1;
const BINS = 500;

interface MemPerf {
  memory?: { usedJSHeapSize: number };
}

export function perfRequested(search: string, hash: string): boolean {
  return /(^|[?&])perf=1(&|$)/.test(search) || /(^|[#&])perf(=1)?(&|$)/.test(hash);
}

export class PerfMeter {
  // Rolling window (last ringSize frames).
  private readonly ring = new Float32Array(CONFIG.perf.ringSize);
  private ringPos = 0;
  private ringFill = 0;
  private readonly hRoll = new Uint32Array(BINS + 1);
  // Soak since reset.
  private readonly hSoak = new Uint32Array(BINS + 1);
  soakFrames = 0;
  soakWorst = 0;
  soakLong = 0;
  heapStartMb = -1;
  heapNowMb = -1;
  drawCalls = 0;
  private t0 = 0;
  private lastFrameT = 0;
  // Smoothed draw interval: the HUD line only (about the last 20 draws). The perf gate
  // reads soakFps(), over the whole soak window (batch 31: the smoothed value read at a
  // window's end swung 0.81-1.14 against the blank page on unchanged code).
  intervalMs = 16.7;
  // First and last drawn-frame start since the soak reset.
  soakT0 = 0;
  soakT1 = 0;
  // Event marks for the long-frame log: code and time.
  private readonly markCode = new Int32Array(32);
  private readonly markT = new Float64Array(32);
  private markPos = 0;
  onLongFrame: ((ms: number, codes: Int32Array, times: Float64Array, now: number) => void) | null = null;

  // @hot
  begin(now: number): void {
    this.t0 = now;
  }

  // Call only for frames that drew, so the fps reads draws, not display refreshes.
  // drawStart is the callback start of this drawn frame.
  end(now: number): void {
    if (this.lastFrameT > 0) this.intervalMs += (this.t0 - this.lastFrameT - this.intervalMs) * 0.05;
    this.lastFrameT = this.t0;
    const ms = now - this.t0;
    const old = this.ring[this.ringPos]!;
    if (this.ringFill === this.ring.length) this.hRoll[binOf(old)]!--;
    else this.ringFill++;
    this.ring[this.ringPos] = ms;
    this.ringPos = (this.ringPos + 1) % this.ring.length;
    this.hRoll[binOf(ms)]!++;
    this.hSoak[binOf(ms)]!++;
    if (this.soakFrames === 0) this.soakT0 = this.t0;
    this.soakT1 = this.t0;
    this.soakFrames++;
    if (ms > this.soakWorst) this.soakWorst = ms;
    if (ms > CONFIG.perf.longFrameLogMs) this.soakLong++;
    if (ms > CONFIG.perf.logFrameMs && this.onLongFrame !== null) this.onLongFrame(ms, this.markCode, this.markT, now);
  }

  mark(code: number, now: number): void {
    this.markCode[this.markPos] = code;
    this.markT[this.markPos] = now;
    this.markPos = (this.markPos + 1) & 31;
  }

  sampleHeap(): void {
    const m = (performance as unknown as MemPerf).memory;
    if (m === undefined) return;
    this.heapNowMb = m.usedJSHeapSize / 1048576;
    if (this.heapStartMb < 0) this.heapStartMb = this.heapNowMb;
  }

  rollP95(): number {
    return pct(this.hRoll, this.ringFill, 0.95);
  }

  soakP95(): number {
    return pct(this.hSoak, this.soakFrames, 0.95);
  }

  // Draws per second over the soak window (0 until two frames drew).
  soakFps(): number {
    return this.soakFrames > 1 && this.soakT1 > this.soakT0 ? ((this.soakFrames - 1) * 1000) / (this.soakT1 - this.soakT0) : 0;
  }

  heapGrowthMb(): number {
    return this.heapStartMb < 0 ? 0 : this.heapNowMb - this.heapStartMb;
  }

  pass(): boolean {
    return (
      this.soakFrames > 0 &&
      this.soakP95() <= CONFIG.perf.p95MaxMs &&
      this.soakWorst <= CONFIG.perf.worstMaxMs &&
      this.heapGrowthMb() <= CONFIG.perf.heapGrowthMaxMb
    );
  }
  // @hot-end

  resetSoak(): void {
    this.hSoak.fill(0);
    this.soakFrames = 0;
    this.soakWorst = 0;
    this.soakLong = 0;
    this.soakT0 = 0;
    this.soakT1 = 0;
    this.heapStartMb = -1;
    this.sampleHeap();
  }

  // Cold: called at most every lineRefreshMs.
  line(): string {
    const heap = this.heapStartMb < 0 ? 'n/a' : this.heapGrowthMb().toFixed(1) + 'MB';
    return (
      'PERF ' +
      (this.pass() ? 'PASS' : 'FAIL') +
      ' p95 ' +
      this.soakP95().toFixed(1) +
      'ms worst ' +
      this.soakWorst.toFixed(1) +
      'ms fps ' +
      (1000 / this.intervalMs).toFixed(0) +
      ' heap+' +
      heap +
      ' calls ' +
      this.drawCalls +
      ' n ' +
      this.soakFrames
    );
  }
}

function binOf(ms: number): number {
  const b = (ms / BIN_MS) | 0;
  return b < 0 ? 0 : b > BINS ? BINS : b;
}

// Upper edge of the bin holding the q-th sample: a slight overestimate, never under.
function pct(h: Uint32Array, n: number, q: number): number {
  if (n === 0) return 0;
  const target = Math.ceil(n * q);
  let acc = 0;
  for (let i = 0; i <= BINS; i++) {
    acc += h[i]!;
    if (acc >= target) return (i + 1) * BIN_MS;
  }
  return (BINS + 1) * BIN_MS;
}
