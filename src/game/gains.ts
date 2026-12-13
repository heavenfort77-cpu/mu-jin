// Permanent gains beyond the Elite arena's own (batch 13 on). Each is saved at once under its
// key in the save's flags (decision 73) and restored on Continue. Index constants keep the
// per-frame code free of name lookups.

export const Gain = {
  CableA: 0,
  Shortcut: 1,
  Cling: 2,
  Shield: 3,
  MatriarchDone: 4,
  MuDone: 5,
  Shell: 6,
  Button: 7,
  Penny: 8,
  Paperclip: 9,
  CacheR1: 10,
  CacheHub: 11,
  CacheR3: 12,
  Skip: 13,
  EndingSeen: 14,
  Glimpse: 15,
  // T1 (batch 24): Clump Compress, from the Mothball Warden (batch 25 gives it in play).
  Compress: 16,
  // T1 (batch 26): the Warden crumbled; R4's cobweb-pit cache.
  WardenDone: 17,
  CacheR4: 18,
  // T1 (batch 27): the Rogue set. The Warden lays down the Safety Pin; the Cloak and the
  // three trinkets wait in R8 (batch 28) and the #rogue test room for now.
  Pin: 19,
  Cloak: 20,
  Shaving: 21,
  WatchGear: 22,
  Dryer: 23,
  // T2 (batch 38): Draft Dash, from the Sunbeam Prism (batch 41 gives it in play).
  Dash: 24,
  // Batch 41: the Sunbeam Prism shattered.
  PrismDone: 25,
  // T2 (batch 42): the Static Mage set. The Prism lays down the Copper Wire; the Robe and the
  // three trinkets wait in R9 (batch 43) and the #mage test room for now.
  Wire: 26,
  Robe: 27,
  Battery: 28,
  Balloon: 29,
  Rubber: 30,
  // T2 (batch 44): the Lens Archer's armor and trinkets (the Prism zone, GDD 6).
  Goggles: 31,
  Spoon: 32,
  Glowstar: 33,
  Foil: 34,
  // Batch 49 (T3): R11's Dust cache.
  CacheR11: 35,
  // Batch 50 (T3): R12's Dust cache.
  CacheR12: 36,
  // Batch 53: Mu's four power cords (owner, 2026-12-13: the full game is the way, the
  // four-room rush barely doable). Each one cut weakens Mu (CONFIG.mu.cord*).
  CordR4: 37,
  CordR6: 38,
  CordR9: 39,
  CordR12: 40,
} as const;
export type GainId = (typeof Gain)[keyof typeof Gain];

// Save keys, by index (cableA matches the GDD's name; the Elite's keys stay in arena.ts).
export const GAIN_KEYS: readonly string[] = [
  'cableA',
  'shortcut',
  'cling',
  'shield',
  'matriarchDone',
  'muDone',
  'shell',
  'button',
  'penny',
  'paperclip',
  'cacheR1',
  'cacheHub',
  'cacheR3',
  'skip',
  'endingSeen',
  'glimpse',
  'compress',
  'wardenDone',
  'cacheR4',
  'pin',
  'cloak',
  'shaving',
  'watchGear',
  'dryer',
  'dash',
  'prismDone',
  'wire',
  'robe',
  'battery',
  'balloon',
  'rubber',
  'goggles',
  'spoon',
  'glowstar',
  'foil',
  'cacheR11',
  'cacheR12',
  'cordR4',
  'cordR6',
  'cordR9',
  'cordR12',
];
