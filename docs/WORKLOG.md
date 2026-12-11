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
- Found by e2e and fixed: the Escape that closed the pause menu was also queued as a game
  press and reopened it (presses now clear on resume); Chrome's /favicon.ico request was a
  404 console error on the single-file build (inline icon added).
- CI run 1 (id 48838057205): not started. GitHub: "recent account payments have failed or
  your spending limit needs to be increased". Owner action needed.
- Local stand-in (software GPU, correctness and counts only): unit 42/42, e2e 12/12, perf
  stress p95 1.9 ms, worst 5.6 ms, heap flat, 760 draw calls; real-GPU gate not run.
- Open: a 4-screen room baked at full backing scale is large on 4K desktops (about 75 MB);
  chunked bakes are in, keeping only nearby chunks may be needed when real rooms land.

## Batch 2: cold open, box prototype (2026-12-12)
- Owner ask: "start build opening with narrator of the life of a dust".
- Built: src/game/coldOpen.ts (beats: rest, Mu enters, scan + tag pin, tell, dash, learn,
  second dash at the learned spot, swallow, leave, narrator, imu line, hub), src/game/heatMap.ts
  (Mu's learning), src/script/narrator.ts (lines with trigger ids). Continue skips it.
- Tone brief: claude/Narrator-Tone.md (project doc). Lines are proposals.
- Fixed from the tests: Mu 64 px tall made a jump-dodge frame-perfect (now 52, flat like a
  real robot vacuum); Mu was not solid while still; the heat map learned shoved positions;
  Mu entering bulldozed and stun-locked a player across the room (now it tosses the dust
  back over itself while only driving).
- Local: unit 51/51, e2e 13/13 (cold open 58.7 s real time). CI still blocked by billing
  (runs 3-5).
- Voice test: Phonon 31M weights blocked here (cas-server.xethub.hf.co not allowed).

## Batch 3: recorded narrator clips (2026-12-12, session 5)
- Owner ask: "continue with build and voice". No take picked; assumed take D (Edwin, -5 st,
  0.85x, formants kept), the lowest and slowest, per the owner's "tone and pitch off" note.
  One command swaps it: `python3 scripts/voice/narrator_clips.py --take A|B|C|D`.
- Built: scripts/voice/narrator_clips.py (Phonon 31M Apache 2.0 → rubberband → loudnorm →
  32 kbps mono MP3 in clips/narrator, base64 module src/script/narratorClips.ts, only
  re-renders changed lines); src/core/clipVoice.ts (decoded once after the tap, played on
  the audio clock through a voice bus, browser voice fallback per line; Mu stays on the
  browser voice, decision 34). Caption time follows the clip length plus 0.4 s.
- Spoken forms: a pause after "ridge"; "Imu" spoken "Ee-moo" (assumption, owner to confirm).
- Size: 3 clips, 17.9 s, 72 kB MP3, 96 kB base64; build 144 kB.
- Local: typecheck, hotcheck, singlefile, secret scan PASS; unit 53/53; e2e cold open with
  clipsDecoded 3 and clipsPlayed 3 PASS (real Chrome).
