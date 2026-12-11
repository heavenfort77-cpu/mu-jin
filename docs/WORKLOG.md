# Work log

## Batch 1: framework (2026-12-12)
- Scope: Vite 8 + TS strict + single-file build; fixed 60 Hz loop (draw cap 60, delta clamp,
  hidden/paused stop); input (keys, floating stick with Down zone, right-thumb diamond);
  Hollow Knight-style camera; fixed pools; save store + save code; speech queue (Mu first,
  narrator second, captions); perf meter with PASS/FAIL; bake cache with loss probe; static
  hot-code check; Vitest; Playwright e2e + macOS perf; CI.
- Owner decisions: 2026-12-12 Ultimate's Theme 2 dropped (decision 123).
- Assumptions: a Mu line cuts a narrator line mid-speech; narrator lines also cut when an
  attack tell starts; portrait card applies to touch devices only (desktop letterboxes).
- Found by the unit tests and fixed in the loop: float drift turned some 60 Hz frames into
  0 steps then 2 (stutter); steps now snap within 1 ms and carry the debt.
- Open: a 4-screen room baked at full backing scale is large on 4K desktops (about 75 MB);
  chunked bakes are in, keeping only nearby chunks may be needed when real rooms land.
