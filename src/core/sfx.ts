// Sound-effect player (GDD 12). Presets render once after the tap; a fixed pool of gain
// voices feeds the sfx bus. Per play only a one-shot buffer source is made (studio rule:
// one-shot sources are fine; graphs and buffers are built once). Mu's hum is one looping
// source made at build time; its level moves only when it changes by humStep.

import { CONFIG, type StringKey } from '../config';
import type { Audio } from './audio';
import { PresetRender, type Preset } from './synth';

export const SFX_NAMES = [
  'feltStep', 'feltJump', 'feltLand', 'feltSlash', 'feltHurt', 'feltPuff', 'feltHeal',
  'chirpHappy', 'chirpSad', 'chirpNest', 'chirpHeal',
  'muBeep', 'muServo', 'muDash', 'muBump', 'muSwallow', 'muHum',
  'chimeStart', 'chimeDetect', 'chimeLearn', 'chimeCollect', 'chimeDock',
  'hitThud', 'popKill', 'tellSmall', 'tellBig', 'hairRoll', 'spitThwip', 'burstFan',
  'muDashTell', 'muBrush', 'muClank', 'slamImpact', 'slamDive', 'compressFold', 'compressUnfold',
  'webTear', 'tapeSnap', 'ventGust', 'larvaSqueak', 'bossDown', 'muSuck', 'muClog',
  'moteTick', 'crackSqueeze', 'larvaWind', 'hairWhirr', 'stepRush', 'flurryStab',
  'airDash', 'fishLunge', 'prismBeam', 'blinkZip', 'arcCrackle', 'focusBeam', 'wardTick', 'roachSlam',
  // Batch 90: the sound audit's gaps.
  'orbBounce', 'shellTick', 'glassClink', 'glassShatter', 'clingCatch', 'heatSizzle',
] as const satisfies readonly (keyof typeof CONFIG.sfx)[];
export type SfxName = (typeof SFX_NAMES)[number];

// Numeric ids so hot code passes numbers, never looks names up.
export const S = Object.fromEntries(SFX_NAMES.map((n, i) => [n, i])) as { readonly [K in SfxName]: number };

// The mode chime for each Mu line (decision 35). Lines without one play muBeep.
export const CHIME_FOR: Partial<Record<StringKey, number>> = {
  'mu.start': S.chimeStart,
  'mu.detected': S.chimeDetect,
  'mu.pattern': S.chimeLearn,
  'mu.collected': S.chimeCollect,
  'mu.dock': S.chimeDock,
  'mu.lowbat': S.chimeDock,
  'mu.edge': S.chimeStart,
  'mu.maxSuction': S.chimeStart,
  'mu.spot': S.chimeStart,
  'mu.sentinel': S.chimeDetect,
  'mu.clog': S.chimeLearn,
  'mu.recalc': S.chimeLearn,
  'mu.overheat': S.chimeCollect,
  'mu.habitWall': S.chimeDetect,
  'mu.habitDrift': S.chimeDetect,
  'mu.habitLens': S.chimeDetect,
  'mu.habitShield': S.chimeDetect,
  'mu.habitNeedle': S.chimeDetect,
  'mu.hintA': S.chimeDetect,
  'mu.hintB': S.chimeDetect,
  'mu.glimpse': S.chimeLearn,
};

// Shortest repeat gap per preset (batch 25): a sound may start again only after its gap.
export class RepeatGate {
  private readonly gap = new Float64Array(SFX_NAMES.length);
  private readonly last = new Float64Array(SFX_NAMES.length).fill(-1e9);
  skipped = 0;
  constructor() {
    const A = CONFIG.audio;
    for (let i = 0; i < SFX_NAMES.length; i++) this.gap[i] = A.sfxGapS[SFX_NAMES[i]!] ?? A.sfxMinGapS;
  }
  allow(id: number, now: number): boolean {
    if (now - this.last[id]! < this.gap[id]!) {
      this.skipped++;
      return false;
    }
    this.last[id] = now;
    return true;
  }
}

export interface SfxSink {
  play(id: number, gain?: number): void;
}

export const silentSfx: SfxSink = { play: () => undefined };

// Game code outside the World (enemies, bosses, traps) cues sounds here (batch 25). main.ts
// sets the real player once; tests set a counting sink. Default: silent.
let cueSink: SfxSink = silentSfx;
export function setCueSink(s: SfxSink): void {
  cueSink = s;
}
export function cue(id: number): void {
  cueSink.play(id);
}
// A World built without a player (tests) sends its own sounds to the cue sink too.
export const cueSfx: SfxSink = { play: (id, gain) => cueSink.play(id, gain) };

// Where the dustball is (the World writes it each step). Sounds placed at x fade with the
// distance and are silent beyond cueRangePx, so tells in another part of the room stay quiet.
let listenerX = 0;
export function setListener(x: number): void {
  listenerX = x;
}
export function cueGain(x: number): number {
  const A = CONFIG.audio;
  const d = Math.abs(x - listenerX);
  if (d >= A.cueRangePx) return 0;
  return d <= A.cueFullPx ? 1 : 1 - (d - A.cueFullPx) / (A.cueRangePx - A.cueFullPx);
}
export function cueAt(id: number, x: number): void {
  const g = cueGain(x);
  if (g > 0) cueSink.play(id, g);
}

export class Sfx implements SfxSink {
  ready = false;
  played = 0;
  buildMs = 0;
  buildMaxStepMs = 0;
  private failed = false;
  humLevel = 0;
  humWrites = 0;
  private readonly bufs: (AudioBuffer | null)[] = [];
  private readonly voices: GainNode[] = [];
  // A swarm cannot stack one sound (batch 25); times on the audio clock.
  readonly gate = new RepeatGate();
  private next = 0;
  private hum: GainNode | null = null;
  // Batch 112: the preset being rendered in slices.
  private cur: PresetRender | null = null;

  constructor(private readonly audio: Audio) {}

  // Under the loading card after the audio unlock: one preset per call, so no frame
  // carries the whole build. True when done (or when there is no audio to build for).
  buildStep(): boolean {
    const ctx = this.audio.ctx;
    const bus = this.audio.sfxBus;
    if (ctx === null || bus === null || this.ready || this.failed) return true;
    const t0 = performance.now();
    try {
      const name = SFX_NAMES[this.bufs.length];
      if (name !== undefined) {
        // Batch 112: one slice of the preset per step (a whole preset took up to 58 ms on the
        // Mac runner, run 150), the buffer made when the preset is finished.
        if (this.cur === null) this.cur = new PresetRender(CONFIG.sfx[name] as Preset, ctx.sampleRate);
        if (this.cur.step(CONFIG.audio.sfxSliceSamples)) {
          const pcm = this.cur.out;
          const b = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
          b.copyToChannel(pcm, 0);
          this.bufs.push(b);
          this.cur = null;
        }
        return this.track(t0, false);
      }
      for (let i = 0; i < CONFIG.audio.sfxVoices; i++) {
        const g = ctx.createGain();
        g.connect(bus);
        this.voices.push(g);
      }
      this.hum = ctx.createGain();
      this.hum.gain.value = 0;
      this.hum.connect(bus);
      const src = ctx.createBufferSource();
      src.buffer = this.bufs[S.muHum] ?? null;
      src.loop = true;
      src.connect(this.hum);
      src.start();
      this.ready = true;
    } catch {
      this.failed = true;
    }
    return this.track(t0, true);
  }

  // Batch 32: build steps until done or `budgetMs` of this call is spent; at least one
  // step, so a slow frame rate never stalls the bank.
  buildFor(budgetMs: number): boolean {
    const t0 = performance.now();
    let done = this.buildStep();
    while (!done && performance.now() - t0 < budgetMs) done = this.buildStep();
    return done;
  }

  private track(t0: number, done: boolean): boolean {
    const ms = performance.now() - t0;
    this.buildMs += ms;
    this.buildMaxStepMs = Math.max(this.buildMaxStepMs, ms);
    return done;
  }

  play(id: number, gain = 1): void {
    const ctx = this.audio.ctx;
    const buf = this.bufs[id];
    if (!this.ready || ctx === null || buf === undefined || buf === null || ctx.state !== 'running') return;
    if (!this.gate.allow(id, ctx.currentTime)) return;
    const v = this.voices[this.next]!;
    this.next = (this.next + 1) % this.voices.length;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    v.gain.setValueAtTime(gain, ctx.currentTime);
    s.connect(v);
    s.start(ctx.currentTime);
    this.played++;
  }

  // The chime that carries a Mu line (decision 35), on the audio clock.
  chimeFor(key: StringKey): void {
    this.play(CHIME_FOR[key] ?? S.muBeep);
  }

  // Hum level 0..1; written only when it moves by humStep.
  setHum(level: number): void {
    const ctx = this.audio.ctx;
    if (this.hum === null || ctx === null) return;
    if (Math.abs(level - this.humLevel) < CONFIG.audio.humStep) return;
    this.humLevel = level;
    this.humWrites++;
    this.hum.gain.setTargetAtTime(level, ctx.currentTime, CONFIG.audio.humGlideS);
  }
}

// Hum level for Mu at distance d px from the dustball (offstage = far).
export function humFor(distPx: number, onstage: boolean): number {
  const A = CONFIG.audio;
  if (!onstage) return A.humFar;
  const k = Math.max(0, 1 - distPx / A.humRangePx);
  return A.humFar + (A.humNear - A.humFar) * k * k;
}
