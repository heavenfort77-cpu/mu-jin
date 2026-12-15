# Trailer tools (YouTube Shorts, 2026-12-15)

Capture-only, not shipped. Footage comes from a capture build: the release build plus one
dev hook, `capTaught()` (marks every tutorial plate as used so they do not show), added to the
`game` hooks object in src/main.ts only for the capture build and never committed there:

    capTaught: () => { world.player.used.fill(1); world.player.wallJumps = Math.max(1, world.player.wallJumps); world.doc.seen |= 0x7f; world.doc.seen2 |= 0xf; },

1. `npx vite build --outDir /tmp/capdist` with that hook in place.
2. `MODE=doc node cap.mjs /tmp/cap/doc main` and `MODE=hk node cap.mjs /tmp/cap/hk main`
   (Playwright clock steps the game; canvas JPEGs piped to ffmpeg; HK fights at 60 fps).
3. `python3 render.py hk.json OUT` and `python3 render.py doc.json OUT` (1080x1920, 30 fps,
   one file per scene, concat -c copy). Audio: Mu track (mu.mp3, 129 bpm grid 0.165 + 0.4615k)
   with a low-pass intro and a synth boom for HK; narrator clips plus theme.mp3 ducked for doc.
Text sits in Google's vertical safe zone (top 288, right 192, bottom 672, left 48).

v2 (2026-12-15, owner: "all character move double speed", "the line from the card is distracting"):
the first capture advanced the fake clock by time, but its rAF fires faster than real time, so
footage ran at about 2.8x (169 logic steps per video second, measured). cap.mjs now advances
exactly 60/fps logic steps per frame, read from __game.steps(). capTaught() also marks every
species as seen, so no field-guide card or its pointer line is drawn.

v3 (2026-12-15, owner: "where does hollow knight trailer have the character keep taking damage
walking into trap"): fights and rooms are no longer filmed from scripted key presses. film.ts
runs the game's own skilled test bots in Node (EXPERT Warden and Prism bots, the Knight Mu bot,
the walked T2 route through R1, R5, R9 and R10), draws the real World every 2nd logic step
(@napi-rs/canvas, 30 fps, real speed) and logs hurts and the dust's screen x per frame.
Run: FILM=warden,prism,mu,rooms npx vitest run --config tools/trailer/vitest.film.ts
Footage used has 0 hurts (Mu: hits at frames 2047 and 3183 are cut around, blink included).
mkclip.py crops a 900x1080 window that follows the dust; sheet.py makes contact sheets.
