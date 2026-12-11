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

export function render(p: Preset, sampleRate: number): Float32Array<ArrayBuffer> {
  const n = Math.max(1, Math.ceil(presetSeconds(p) * sampleRate));
  const out = new Float32Array(n);
  const nyq = sampleRate / 2;
  for (const l of p.layers) {
    const start = Math.round((l.delay ?? 0) * sampleRate);
    const len = Math.round(l.dur * sampleRate);
    const att = Math.max(1, Math.round((l.attack ?? 0.006) * sampleRate));
    const ratio = l.f1 / l.f0;
    const vib = l.vibHz ?? 0;
    const vibDepth = (l.vibCents ?? 0) / 1200;
    const hmax = harmonics(l.wave);
    let phase = 0;
    for (let i = 0; i < len && start + i < n; i++) {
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
  }
  let mx = 0;
  for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(out[i]!));
  if (mx > 0) {
    const k = p.peak / mx;
    for (let i = 0; i < n; i++) out[i] = out[i]! * k;
  }
  return out;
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
