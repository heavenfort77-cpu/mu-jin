# 無塵 Mu-jin

A dustball against the vacuum that learns you. Canvas 2D, TypeScript strict, Vite 8;
the shipped build is one self-contained `index.html` for itch.io.

Design lives in the project docs (GDD, HANDOFF). This repo holds code only.

## Commands
- `npm run dev`: dev server.
- `npm run check`: typecheck, hot-code check, unit tests, build, single-file check.
- `npx playwright test --project=e2e`: correctness in a browser (CI, Linux).
- `npx playwright test --project=perf`: heaviest scene vs reference (CI, macOS real GPU).
- `node scripts/secret-scan.mjs`: run before every push.
- `scripts/ci-status.sh [run_id]`: read runs and gate lines from CI.

## URL switches
- `?perf=1` or `#perf`: PASS/FAIL perf line (gate: p95 own work <= 10 ms, no frame over 25 ms, heap flat).
- `?tier=desktop|phone&pr=1.5|1.25|1.0`: lock rung and pixel ratio (tests).
- `?scene=reference|stress&bot=1`: harness scenes.

## Hot code
Per-frame and per-event code sits between `// @hot` and `// @hot-end` lines;
`scripts/hotcheck.mjs` fails on allocation, closures, lookups, DOM reads, unchecked DOM
writes (use `src/core/dom.ts`), audio-node creation and console calls inside.

## Test hooks (`window.__game`)
Read-only: `state()` (includes `music`: on, playing, decoded, held, errors, starts, stings, duckWrites, evictions), `steps()`, `draws()`, `rafTicks()`, `gameTime()`, `perf()` (fps over the soak window; emaFps the HUD value), `perfBotSteps()`, `flags()`; `state().fight` (batch 31: Mu and Warden fight state), `saveCode()`.
Read-only (batch 137): `docBar()`, the letterbox bars' height in logical px.

Dev actions: `perfReset()`, `perfSample()`, `setScene()`, `perfFight()` (batch 31: the bot-played Mu phase 3 or Warden fight for the perf gate), `perfDrawOff()` (batch 31: perf control, drawing off while play goes on), `say()`, `loseBakes()`, `setFlag()`,
`loadCode()`, `newGame()`, `throwOnce()`, `setAbility()`, `replayColdOpen()`, `enterRoom()`, `setWisps()`,
`setDust()`, `clearMites()`.

- `saveWrites()`, `saveDirty()` (read-only, batch 140): storage writes done; a soft change waiting.
- `state().masterGain`, `state().reduceMotion` (read-only, playtest 2026-12-26): the mixer's main gain (0 with Sound off, -1 before the tap); "Less flashing and shaking" in effect.
- `state().bestiaryOpen`, `state().bestiaryDrawn` (read-only, batch 142): the bestiary is open; pictures drawn when it last opened.
- `roomW()` (read-only, batch 141): the current room's width. `state().viewW`: the view's logical width now; `state().world.nestPlate`, `nestX`: the lint nest's plate (0 none, 1 name, 2 rest and save) and x.

URL switch for measuring: `?music=0` (music never loaded).

Release (decision 147): `npm run zip` makes mu-jin.zip from dist (index.html plus music/*.mp3)
for itch.io. The page alone still plays, without music, from file:// or as one HTML file.

`src/arena/` is a harness only (box and shapes), not game content.
