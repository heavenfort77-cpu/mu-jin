import { afterEach } from 'vitest';
import { setCueSink, setListener, SFX_NAMES, silentSfx } from '../../src/core/sfx';

// Batch 25: counts every sound the game cues (World, player, enemies, traps) during a test.
export function recordSfx(): Uint32Array {
  const heard = new Uint32Array(SFX_NAMES.length);
  setCueSink({ play: (id) => { heard[id]!++; } });
  return heard;
}

afterEach(() => {
  setCueSink(silentSfx);
  setListener(0);
});
