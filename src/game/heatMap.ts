// Mu's learning (decisions 5, 52-53): a 1D heat map of where the player stands and dodges.
// Fixed bins, no allocation per step. Reset each fight attempt.

export class HeatMap {
  readonly bins: Float32Array;
  readonly binPx: number;
  samples = 0;

  constructor(widthPx: number, binPx: number) {
    this.binPx = binPx;
    this.bins = new Float32Array(Math.max(1, Math.ceil(widthPx / binPx)));
  }

  reset(): void {
    this.bins.fill(0);
    this.samples = 0;
  }

  // @hot
  add(x: number, weight: number): void {
    let i = (x / this.binPx) | 0;
    if (i < 0) i = 0;
    if (i >= this.bins.length) i = this.bins.length - 1;
    this.bins[i] = this.bins[i]! + weight;
    this.samples++;
  }

  // Centre x of the hottest bin, or fallback when empty.
  hottest(fallback: number): number {
    if (this.samples === 0) return fallback;
    let best = 0;
    let bv = -1;
    for (let i = 0; i < this.bins.length; i++) {
      if (this.bins[i]! > bv) {
        bv = this.bins[i]!;
        best = i;
      }
    }
    return (best + 0.5) * this.binPx;
  }
  // @hot-end
}
