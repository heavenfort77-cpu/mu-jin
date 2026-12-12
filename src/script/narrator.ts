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
  { trigger: 'world.nest.sweep', key: 'mu.collected', speaker: 'mu' },
  { trigger: 'mufight.habit.wall', key: 'mu.habitWall', speaker: 'mu' },
  { trigger: 'mufight.habit.drift', key: 'mu.habitDrift', speaker: 'mu' },
  { trigger: 'mufight.habit.lens', key: 'mu.habitLens', speaker: 'mu' },
  { trigger: 'mufight.habit.shield', key: 'mu.habitShield', speaker: 'mu' },
  { trigger: 'mufight.habit.needle', key: 'mu.habitNeedle', speaker: 'mu' },
  { trigger: 'mufight.learned', key: 'mu.pattern', speaker: 'mu' },
  { trigger: 'mufight.fooled', key: 'mu.recalc', speaker: 'mu' },
  { trigger: 'mufight.edge', key: 'mu.edge', speaker: 'mu' },
  { trigger: 'mufight.dock', key: 'mu.lowbat', speaker: 'mu' },
  { trigger: 'mufight.overheat', key: 'mu.overheat', speaker: 'mu' },
  { trigger: 'hint.cable.a', key: 'mu.hintA', speaker: 'mu' },
  { trigger: 'hint.cable.b', key: 'mu.hintB', speaker: 'mu' },
  { trigger: 'hub.glimpse', key: 'mu.glimpse', speaker: 'mu' },
  { trigger: 'ending.overheat', key: 'n.end.overheat', speaker: 'narrator' },
  { trigger: 'ending.light', key: 'n.end.light', speaker: 'narrator' },
  { trigger: 'ending.broom', key: 'n.end.broom', speaker: 'narrator' },
];
