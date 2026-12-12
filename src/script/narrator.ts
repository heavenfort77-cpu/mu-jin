// The narrator script (decision 118): every line with its trigger id, so recorded clips
// can replace the speech voice later. Text lives in STRINGS; lines are proposals until
// the owner locks them (claude/Narrator-Tone.md).

import type { StringKey } from '../config';

export interface ScriptLine {
  trigger: string;
  key: StringKey;
  speaker: 'narrator' | 'mu';
}

export const SCRIPT: readonly ScriptLine[] = [
  { trigger: 'coldopen.start', key: 'n.open.home', speaker: 'narrator' },
  { trigger: 'coldopen.mu.enter', key: 'mu.start', speaker: 'mu' },
  { trigger: 'coldopen.mu.scan', key: 'mu.detected', speaker: 'mu' },
  { trigger: 'coldopen.mu.learned', key: 'mu.pattern', speaker: 'mu' },
  { trigger: 'coldopen.mu.swallow', key: 'mu.collected', speaker: 'mu' },
  { trigger: 'coldopen.mu.leave', key: 'mu.dock', speaker: 'mu' },
  { trigger: 'coldopen.after', key: 'n.open.predator', speaker: 'narrator' },
  { trigger: 'coldopen.imu', key: 'n.open.imu', speaker: 'narrator' },
  { trigger: 'world.bench.sweep', key: 'mu.collected', speaker: 'mu' },
];
