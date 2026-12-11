// Fixed-step loop: logic in fixed 60 Hz steps, drawing interpolates (GDD 13).
// Delta is clamped (rule 27); drawing is capped at 60 on faster screens (decision 42).

export interface LoopHooks {
  step(dtS: number): void;
  draw(alpha: number): void;
}

export class FixedLoop {
  readonly stepS: number;
  private readonly stepMs: number;
  private readonly maxDeltaMs: number;
  private readonly drawIntervalMs: number;
  private readonly toleranceMs: number;
  // A frame within this many ms of a full step counts as one, so float drift and vsync
  // jitter never turn a 60 Hz frame into 0 steps then 2 (stutter). The debt carries over.
  private readonly snapMs = 1;
  private accMs = 0;
  private lastMs = -1;
  private nextDrawMs = 0;
  steps = 0;
  draws = 0;
  paused = false;

  constructor(stepHz: number, maxDeltaS: number, drawCapFps: number, toleranceMs: number) {
    this.stepS = 1 / stepHz;
    this.stepMs = 1000 / stepHz;
    this.maxDeltaMs = maxDeltaS * 1000;
    this.drawIntervalMs = 1000 / drawCapFps;
    this.toleranceMs = toleranceMs;
  }

  // Call after a pause or hidden tab so the gap is not fed to logic.
  resetClock(): void {
    this.lastMs = -1;
    this.accMs = 0;
  }

  // @hot
  // Returns true when this display frame was a draw slot.
  frame(nowMs: number, hooks: LoopHooks): boolean {
    if (this.paused) return false;
    if (this.lastMs < 0) {
      this.lastMs = nowMs;
      this.nextDrawMs = nowMs;
    }
    if (nowMs < this.nextDrawMs - this.toleranceMs) return false;
    this.nextDrawMs += this.drawIntervalMs;
    if (this.nextDrawMs < nowMs - this.drawIntervalMs) this.nextDrawMs = nowMs + this.drawIntervalMs;
    let d = nowMs - this.lastMs;
    this.lastMs = nowMs;
    if (d > this.maxDeltaMs) d = this.maxDeltaMs;
    if (d < 0) d = 0;
    this.accMs += d;
    while (this.accMs >= this.stepMs - this.snapMs) {
      hooks.step(this.stepS);
      this.accMs -= this.stepMs;
      this.steps++;
    }
    hooks.draw(this.accMs > 0 ? this.accMs / this.stepMs : 0);
    this.draws++;
    return true;
  }
  // @hot-end
}
