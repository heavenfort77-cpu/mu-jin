// Audio shell: "Tap to begin" unlocks the context; hidden tab suspends it.
// Sound presets (felt, chirps, Mu, chimes) come in their own batch (GDD 12).

import { CONFIG } from '../config';

export class Audio {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  voiceBus: GainNode | null = null;
  sfxBus: GainNode | null = null;
  // The Sound setting; kept here so it also holds when the context is made after it.
  private muted = false;

  // Call from the tap gesture. Safe to call again.
  unlock(): void {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      // iOS silent switch: play as media, not as ringer-controlled sound (Safari 16.4+).
      if (nav.audioSession !== undefined) nav.audioSession.type = 'playback';
      if (this.ctx === null) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctor === undefined) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : CONFIG.audio.masterGain;
        this.master.connect(this.ctx.destination);
        this.voiceBus = this.ctx.createGain();
        this.voiceBus.gain.value = CONFIG.audio.voiceGain;
        this.voiceBus.connect(this.master);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = CONFIG.audio.sfxGain;
        this.sfxBus.connect(this.master);
      }
      void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master !== null && this.ctx !== null) this.master.gain.setValueAtTime(m ? 0 : CONFIG.audio.masterGain, this.ctx.currentTime);
  }

  suspend(): void {
    if (this.ctx !== null) void this.ctx.suspend().catch(() => undefined);
  }

  resume(): void {
    if (this.ctx !== null) void this.ctx.resume().catch(() => undefined);
  }
}
