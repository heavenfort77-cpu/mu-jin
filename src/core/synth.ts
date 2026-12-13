// Sound presets rendered to PCM once, after "Tap to begin" (GDD 12). Every preset is a
// sum of tonal sweeps (no noise bursts: noise read as crackle on phone speakers, a lesson
// from an earlier game). Pure functions, so the unit tests can measure the waveforms.

export interface Layer {
  // Waveform: sine, triangle, band-limited square or saw (harmonics kept below Nyquist).
  wave: 'sine' | 'tri' | 'sq' | 'saw';
  // Start and end frequency in Hz (exponential sweep).
  f0: number;
  f1: number;
  // Seconds.
  dur: number;
  // Peak gain of this layer before the preset is normalised.
  gain: number;
  // Start offset in s.
  delay?: number;
  // Attack in s (linear); the rest decays as (1 - x)^2 to silence.
  attack?: number;
  // Vibrato rate in Hz and depth in cents.
  vibHz?: number;
  vibCents?: number;
}

export interface Preset {
  layers: readonly Layer[];
  // Peak after normalising, 0..1.
  peak: number;
  // Loops have a flat envelope; their frequencies must fit whole cycles in dur.
  loop?: boolean;
}

const TAU = Math.PI * 2;

function harmonics(wave: Layer['wave']): number {
  return wave === 'sine' ? 1 : wave === 'tri' ? 9 : wave === 'sq' ? 9 : 10;
}

export function presetSeconds(p: Preset): number {
  let s = 0;
  for (const l of p.layers) s = Math.max(s, (l.delay ?? 0) + l.dur);
  return s;
}

// Batch 112: a preset rendered in slices (layer by layer, then the peak scan and the scale), so
// building the sound bank never puts a whole preset in one frame. The arithmetic and its order
// are the one-shot render's, so the samples are identical (unit test against recorded hashes).
export class PresetRender {
  readonly out: Float32Array<ArrayBuffer>;
  private readonly p: Preset;
  private readonly sr: number;
  private readonly n: number;
  private li = 0;
  private i = 0;
  private phase = 0;
  // 0: layers, 1: peak scan, 2: scale, 3: done.
  private stage = 0;
  private k = 0;
  private mx = 0;

  constructor(p: Preset, sampleRate: number) {
    this.p = p;
    this.sr = sampleRate;
    this.n = Math.max(1, Math.ceil(presetSeconds(p) * sampleRate));
    this.out = new Float32Array(this.n);
  }

  // Up to `budget` samples of work; true once the preset is finished.
  step(budget: number): boolean {
    const p = this.p;
    const n = this.n;
    const out = this.out;
    let left = budget;
    while (left > 0 && this.stage === 0) {
      const l = p.layers[this.li];
      if (l === undefined) {
        this.stage = 1;
        break;
      }
      const sampleRate = this.sr;
      const nyq = sampleRate / 2;
      const start = Math.round((l.delay ?? 0) * sampleRate);
      const len = Math.round(l.dur * sampleRate);
      const att = Math.max(1, Math.round((l.attack ?? 0.006) * sampleRate));
      const ratio = l.f1 / l.f0;
      const vib = l.vibHz ?? 0;
      const vibDepth = (l.vibCents ?? 0) / 1200;
      const hmax = harmonics(l.wave);
      let phase = this.phase;
      let i = this.i;
      for (; i < len && start + i < n && left > 0; i++, left--) {
        const x = i / len;
        let f = l.f0 * Math.pow(ratio, x);
        if (vib > 0) f *= Math.pow(2, vibDepth * Math.sin((TAU * vib * i) / sampleRate));
        phase += (TAU * f) / sampleRate;
        let v = 0;
        if (l.wave === 'sine') v = Math.sin(phase);
        else {
          for (let k = 1; k <= hmax; k++) {
            if (k * f >= nyq) break;
            if (l.wave === 'saw') v += Math.sin(k * phase) / k;
            else if (k % 2 === 1) {
              if (l.wave === 'sq') v += Math.sin(k * phase) / k;
              else v += (((k - 1) / 2) % 2 === 0 ? 1 : -1) * (Math.sin(k * phase) / (k * k));
            }
          }
        }
        let env = 1;
        if (!p.loop) env = i < att ? i / att : Math.pow(1 - (i - att) / Math.max(1, len - att), 2);
        out[start + i] = (out[start + i] ?? 0) + v * env * l.gain;
      }
      if (i < len && start + i < n) {
        this.i = i;
        this.phase = phase;
        return false;
      }
      this.li++;
      this.i = 0;
      this.phase = 0;
    }
    while (left > 0 && this.stage === 1) {
      const e = Math.min(n, this.k + left);
      for (let q = this.k; q < e; q++) this.mx = Math.max(this.mx, Math.abs(out[q]!));
      left -= e - this.k;
      this.k = e;
      if (e === n) {
        this.stage = this.mx > 0 ? 2 : 3;
        this.k = 0;
      }
    }
    while (left > 0 && this.stage === 2) {
      const sc = p.peak / this.mx;
      const e = Math.min(n, this.k + left);
      for (let q = this.k; q < e; q++) out[q] = out[q]! * sc;
      left -= e - this.k;
      this.k = e;
      if (e === n) this.stage = 3;
    }
    return this.stage === 3;
  }
}

export function render(p: Preset, sampleRate: number): Float32Array<ArrayBuffer> {
  const r = new PresetRender(p, sampleRate);
  while (!r.step(1 << 30));
  return r.out;
}

// Share of the signal's energy between lo and hi Hz (naive DFT over a window; tests only).
export function bandShare(pcm: Float32Array, sampleRate: number, lo: number, hi: number): number {
  const N = Math.min(pcm.length, 4096);
  let tot = 0;
  let band = 0;
  for (let k = 1; k < N / 2; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < N; i++) {
      const a = (TAU * k * i) / N;
      re += pcm[i]! * Math.cos(a);
      im -= pcm[i]! * Math.sin(a);
    }
    const e = re * re + im * im;
    const hz = (k * sampleRate) / N;
    tot += e;
    if (hz >= lo && hz <= hi) band += e;
  }
  return tot > 0 ? band / tot : 0;
}
