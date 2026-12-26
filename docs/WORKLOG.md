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

## Batch 4: sound presets (2026-12-12, session 5)
- Built: src/core/synth.ts (presets rendered to PCM from tonal sweeps, no noise bursts),
  src/core/sfx.ts (22 presets in CONFIG.sfx: felt steps/jump/land/slash/hurt/puff/heal,
  4 chirps, Mu beep/servo/dash/bump/swallow/hum loop, 5 mode chimes; fixed pool of 8 gain
  voices; one-shot buffer sources per play; hum level written only on change). Speech
  queue onLineStart plays Mu's mode chime on the audio clock at every Mu line, voice on or
  off (decision 35). Cold open plays every beat; hum follows Mu's distance, far when
  offstage (GDD 9).
- Loading: new 'warm' phase under the loading card after calibration builds one preset per
  frame and waits for narrator clip decodes, capped at 3 s (CONFIG.audio.warmCapS).
- Cause found by e2e (1 fail in 3 suite runs before the fix): narrator clips decoded
  asynchronously after the tap, so the first line could start before its clip was ready
  and fall back to the browser voice (clipsPlayed 2 of 3). Likely cause, not proven by a
  repeat. Removed by: play waits under the loading card for decodes (warm phase).
  Proof: 3 of 3 suite runs pass after it; warm wait 400-413 ms.
- Fixed from unit tests: Mu's bump had 8% of its energy in 1-4 kHz (gate 10%); its click
  layer is now longer and louder.
- Chime notes (Hz): E6 1318.5, A6 1760, C7 2093, C6 1046.5, G6 1568, A5 880; bell partials
  x2 and x2.76 (2637, 3520, 4327.7, 2888.3).
- Local: typecheck, hotcheck, singlefile (148.6 kB), secret scan PASS; unit 90/90; e2e
  13/13 three times. Sound build 141-153 ms total, worst single step 46 ms (the hum loop),
  all under the loading card.
- Not heard: Claude cannot listen; the owner listens to "Mu-jin sound presets.mp3".

## Batch 5: narrator take K (2026-12-12, session 5)
- Owner decisions 2026-12-12: 125 Edwin with no pitch or speed processing ("your shift make
  it like a robot"; the real complaint was a monotone, non-documentary delivery); 126 take K:
  each line rendered with 8 seeds, the one with the most pitch movement kept.
- Generator: takes E-K added, no rubberband when unshifted, --seeds, --kbps (default 48),
  seed and pitch spread written to clips/narrator/manifest.json.
- Clips: n.open.home seed 2 3.95 st, n.open.predator seed 1 3.68 st, n.open.imu seed 8
  2.90 st; 14.9 s, 90 kB MP3, 120 kB base64; build 171.8 kB.
- Local: checks PASS, unit 90/90, e2e cold open PASS (clips 3 decoded, 3 played).

## Batch 6: core loop, box prototype (2026-12-12, session 6)
- Owner, 2026-12-12: "the beat work continues", read as the cold-open beats work; carry on
  (decision 127). Next per studio rule 1: prove the core loop before art.
- Built: src/game/player.ts (run, jump with short hop, coyote and buffer; Needle side, up
  and down slash (it bounced off mites and toy bricks until batch 7); 20 wisps with i-frames; Dust and the held
  heal, 32 Dust per tuft, 1.0 s, cancelled free by a hit; hazard 4w true damage and reset
  to safe ground; death), src/game/mites.ts (wander, notice, 0.45 s crouch tell, hop,
  chip 2w contact, 2 hits, 2 motes; pool 24), src/game/rooms.ts (hub and a 4-screen R1
  stand-in: 3 mite packs, 2 toy-brick beds, block, ledge, closed shape at the deep end),
  src/game/world.ts (rooms, fades, motes, flecks, bench rest, glyphs, HUD),
  src/game/hubArt.ts (hub backdrop shared with the cold open, so the hand-off shows no jump).
- The world takes over after the imu line; Continue starts at the hub bench. Resting (Up at
  the bench) refills health and saves benchRoom.
- Assumptions (stated, not asked): Dust is lost on death until the Remnant (batch 7);
  mites respawn on room entry and bench rest; mites ignore toy bricks; the hub keeps the
  2-screen cold-open size.
- Local: typecheck PASS, hotcheck PASS (16 regions), unit 101/101 (11 new; bot R1 run:
  23.0 s, 14 kills, 7 bounces, 1 hit, 0 deaths, shortest tell 0.45 s), single file 191.4 kB.
  e2e not run locally (no browser in the session).
- CI run 12 (83b44bd): checks PASS (unit 101/101, e2e 14/14, single file 191.4 kB); perf
  5 of 6 gates PASS, FAIL only "runner not capped".

## Batch 6b: imu line silence (2026-12-12, session 6)
- Owner play: "i got to apex predator line and that all".
- cause: the imu line waited on the 15 s narrator gap (speech.canNarrate), measured from the
  predator line's start; the predator clip is 4.32 s, so 10.7 s of silence followed and the
  open read as finished. / removed by: the imu line now starts imuPauseS (1.2 s) after the
  predator line ends; SpeechQueue.waiveNarratorGap() for scripted sequences only. / proof:
  unit test "the imu line follows it within 3 s of its end".
- Check changed on purpose: the old test required 15 s between all three narrator lines;
  it now requires 15 s before the predator line only (decision 128).

## Batch 6c: view drift when standing (2026-12-12, session 6)
- Owner: "why do i keep getting drag to the right?", then picked "the view shifts while he
  stays put".
- cause: Camera.follow got facing 0 when standing, so the 90 px look-ahead eased back to
  centre after every stop (stop after running left = view slides right) / removed by:
  facing 0 now holds the look-ahead / proof: unit test "the view stays put once the dustball
  stands still" (fails on the old code, passes now).

## Batch 6d: dustball walks right by himself (2026-12-12, session 6)
- Owner video (12 s, batch 6c build, phone): after Continue the dustball walks right at full
  speed from the hub bench into R1 with no touch and no stick ring ("i touch no button").
- cause: arena.driveBot writes input.keyHeld[Right/Left] during boot calibration; nothing
  cleared it when calibration ended, and a phone sends no key-up. Every e2e test locked the
  tier, which skips calibration, so no check saw it. / removed by: startWarm() calls
  input.releaseAll() and clearPresses() / proof: e2e "after a real calibration boot nothing
  is held and the dustball stands still" (boots with no tier lock).
- Batch 6c's camera change answered a misread report; it stays (the drift was real) but was
  not the owner's bug.

## Batch 7: the down-slash bounce is cut, the Drift replaces it (2026-12-12, session 6)
- Owner: "the move itself too hollow knight" (decision 129); picked Drift from three options
  (decision 130).
- Removed: the bounce off mites and toy bricks, its glyph and its CONFIG speed value.
  The down slash stays as an attack with no bounce.
- Added: hold Jump while falling to float at CONFIG.player.driftFall (0.8 px per step); the
  fluff puffs up 1.25x while drifting; glyph "Hold Space in the air" / "Hold Jump in the
  air" at the first bed. A full jump plus drift carries about 400 px.
- R1 stand-in: beds are now 220 and 280 px (a plain jump clears about 130 px, so both need
  the drift; landing margins over 40 px by test).
- Not built yet: Mu's suction pulling a drifting dustball (arrives with the Mu fight).
- Local: typecheck, hotcheck PASS, unit 105/105 (bot R1: 22.4 s, 15 kills, 4 drifts, 0 hits,
  0 hazard hits, 0 deaths), single file 191.5 kB.

## Batch 7b: banned word (2026-12-12, session 6)
- Owner: the cut move is not to be named anywhere (decision 131). Removed the word from
  code comments, tests and this log; the project docs (GDD v3.7, HANDOFF, GLOSSARY,
  Narrator-Script) were rewritten around the Drift.
- Safeguard: scripts/banned-words.mjs fails `npm run check` and CI on any hit in tracked
  files (mutation-tested: a temp file with the word fails it).
- Not changed: older commit messages (changing them means rewriting pushed history).

## Batch 7c: family in view in the cold open (2026-12-12, session 7)
- Owner: "opening protagonist is too far from family, most would miss it if don't follow mu".
- cause: the cold open's camera followed the dustball across the 2-screen hub, and Mu's
  dashes were aimed anywhere in it, so a player who ran right never saw the family being
  swallowed at the left corner / removed by: the cold open plays on one stage, the family's
  screen (CONFIG.coldOpen.stageScreensX 1): the dustball, the camera, Mu's stop point and
  dash targets stay on it; the dustball starts beside the family (dustStartX 290); the hub
  art is unchanged, so the hand-off shows no jump; the world camera starts where the cold
  open's was and eases to the player / proof: unit "the family is on screen from the first
  frame until swallowed, whatever the player does" (5 bots; the old 2-screen stage fails it
  with 6123 off-screen frames), "the dustball starts beside the family", "the hand-off ...
  eases to the player".
- Checks changed on purpose: the learning test's stand spots moved to 820 / 420 (the stage
  is now 960 px); the dodge bot steps into Mu's lane first (it now starts in the corner).
- Local: banned words, typecheck, hotcheck PASS, unit 108/108, single file 191.7 kB.

## Batch 8: the Remnant (2026-12-12, session 7)
- Built (GDD 4, decisions 27, 75, 111): death leaves the Remnant with the carried Dust at
  the last safe ground before the death (so it is always reachable; proposal); the gauge
  cracks to 64 (CONFIG.remnant.crackCap) until it breaks; one needle hit breaks it, returns
  its Dust and mends the gauge; dying again first replaces it (the old Dust is lost);
  resting at a bench with it unbroken lets Mu sweep it ("Debris collected.", trigger
  world.bench.sweep): Dust lost, gauge mended; respawning is not resting. Saved at once in
  flags remnantRoom/X/Y/Dust (-1 = none) and restored on Continue. HUD: the locked part of
  the gauge is dark with a crack mark. Drawn as a pale bobbing tuft (box prototype).
- Assumption: the Remnant is passive (no attack); GDD says only "broken by a hit".
- Not built: the boss-arena rule (Remnant waits outside the door) until a boss exists.
- Checks: 6 unit tests (leave, break, second death, bench sweep vs respawn, Continue
  restore, die-and-recover bot), 1 e2e (death saves it, reload keeps it, one slash breaks
  it). Mutation: removing the Remnant fails 5 unit tests; ignoring the crack cap fails 1.
- Local: banned words, typecheck, hotcheck PASS, unit 114/114, single file 194.3 kB.

## Batch 8b: the Tangled Hairball (2026-12-12, session 7)
- Built (GDD 8, T0 bruiser; numbers are proposals in CONFIG.hairball): src/game/hairballs.ts.
  It wanders slowly; within 380 px it picks a move: closer than 200 px, it shivers 0.6 s
  and rolls like a boulder (6.5 px per step, up to 1.4 s, stops at walls, brick beds and room
  edges), then is dizzy 0.9 s (the punish window); farther, it rears back 0.5 s and spits a
  strand aimed at the dustball's core (every 2.2 s at most). A strand slows him to half
  run speed for 1.5 s, never a stop, no damage; any slash cuts it, and the needle cuts
  strands in the air. High knockback resistance: needle hits never move or stagger it.
  6 hits unravel it for 6 motes. Contact: 4w while rolling, 2w otherwise. Pools of 4 balls
  and 8 strands. Its tells silence the narrator like mite tells.
- R1 stand-in: one Hairball at x 2050, on the open floor between the block and bed 2
  (proposal; the Hairball Elite at the deep end is a later batch).
- Found by the tests and fixed: strands were aimed at the floor under the dustball, so
  they passed below his core and missed a player standing still.
- Checks: 4 unit tests (no knockback and 6 hits to unravel; roll tell, stop at a bed and
  dizzy; a jump clears a roll; snare slows, a slash cuts it), the R1 bot now also asserts
  the hairball tells are at least 0.4 s and no pool misses; 1 e2e (rolls and spits in a
  browser). Mutation: a 0.3 s roll tell fails 3 tests; a slash that does not cut the snare
  fails 1. Bot R1: 23.2 s, 15 kills, 6 drifts, 1 hit, 0 deaths; hairball 2 rolls, 2 spits,
  0 snares, not unravelled. Test hook added: clearMites().
- Local: banned words, typecheck, hotcheck PASS, unit 118/118, single file 200.2 kB.

## Batch 8c: the bench becomes a lint nest (2026-12-12, session 7)
- Owner: "bench dont match dust"; chose the lint nest (decision 133).
- The rest, save and respawn spot is a lint nest: a low bowl of fluff with a hollow
  (drawNest in src/game/hubArt.ts), warm while resting. The hub's nest is the family's: they
  sleep in it in the cold open (spaced CONFIG.coldOpen.familySpacePx 23 on HUB.nestX), and
  it is empty after Mu takes them. Code names bench -> nest (nestX, nestReachPx, chirpNest,
  enterAtNest, trigger world.nest.sweep). The stored save keys "bench" and "benchRoom" are
  kept so older saves still load.
- Local: banned words, typecheck, hotcheck PASS, unit 118/118, single file 200.5 kB.

## Batch 8d: clean-code pass on this session's code (2026-12-12, session 7)
- Owner ran the game-code-clean skill. TS modules, so 18.4 and 18.6 apply (HTML checks skipped).
- Ratchet (function length max 60, nesting max 4, trailing comments; TypeScript 5 parser in
  a scratch folder, since TypeScript 7 has no JS API), 7cab8de vs 23f747d: one new FAIL,
  world.ts drawPlayer 61 lines (the snare marks) / fixed: drawSnare() split out. After:
  no new FAIL. Already over before this session and left alone (18.1): coldOpen step (81)
  and draw (70), main.ts state hook (79).
- Bare numbers in this session's drawing code moved to CONFIG with a comment line each:
  nest shape (nestBowlY, nestTuft*, nestHollow*), Remnant core and gauge crack (coreK,
  crackLineW, crackPath), Hairball tells and snare marks (shakePx, rearPx, flashSteps,
  snareCrossPx, snareLineW), strand launch height (strandLaunchK). Look unchanged.
- Local: banned words, typecheck, hotcheck PASS, unit 118/118, single file 201.0 kB.

## Batch 9: the Hairball Elite arena (2026-12-12, session 7)
- Owner: "do up till first equipment"; read as the Lens route (decision 92: the Hairball
  Elite at R1's deep end guards cable B and gives the Lens), not asked.
- R1 stand-in: the placeholder block at the deep end and the third mite pack are gone; a
  lint nest at x 2960 stands outside the gate (x 3040) of the arena, the last screen;
  cable B hangs on its back wall (x 3790). Respawn and Continue go to the last nest rested at.
- src/game/arena.ts: walking 60 px past the gate shuts it (a floor-to-ceiling solid) and
  wakes the Elite. Beaten, the gate opens and the Lens lies where it unravelled; picking
  it up shows the card "Lens · Archer". One slash cuts cable B; cut mid-fight it is the
  expert bypass (gate opens, Elite stays, no Lens; the fight does not restart until the
  room is entered again). A death inside resets the fight; the Remnant waits 90 px outside
  the gate. Gains eliteDone, cableB, lens are saved at once; the hub's cable B plug hangs
  loose once cut.
- src/game/hairballs.ts now serves both kinds from CONFIG tables (hairball, elite). The
  Elite (proposals in CONFIG.elite): radius 34, 22 hits, Roll (0.7 s shiver, 7 px per step),
  3-strand spit (0.6 s), Burst (0.8 s puff, ring of 8 darts, 2w each) when he is close,
  alternating with Roll; dizzy 1.2 s after a roll; shrinks to 0.7 and speeds up to 1.3x as it
  unravels; no motes (boss).
- Found by the tests and fixed: after a bypass the fight restarted at once (the player was
  still inside); the fight bot stood still after jumping a roll (a bot gap, not the game).
- Tuning measured: 20 hits took a cautious bot 194 s before the chase fix; with 22 hits the
  cautious Needle bot wins in 60.4 s, the bold one in 39.6 s, both with 0 hits taken
  (perfect dodgers; players will take longer). The old R1 bot now ends at the nest.
- Checks: 8 unit tests (gate holds; cautious and bold bots win with tells at least 0.4 s,
  Lens dropped and picked up, no motes; unravel size and speed cap; Burst ring and chip;
  bypass; death outside the gate and respawn at the R1 nest; Continue after the win),
  1 e2e. Mutation: no bypass guard fails 1 test; a gate that never shuts fails 3.
- Local: banned words, typecheck, hotcheck PASS, unit 126/126, single file 207.1 kB; shape
  ratchet no new FAIL.

## Batch 9b: the Lens (2026-12-12, session 7)
- Built (GDD 6; the attack and shot numbers are proposals in CONFIG.lens):
  - Picking up the Lens equips it with 3 pips and shows "Lens · Archer". At a nest, Ability
    (K) swaps Needle and Lens ("Needle" / "Lens · Archer" card); the weapon is saved (flag
    weapon) and restored on Continue. The Ability button shows once the Lens is owned
    (decision 50), written to the DOM only on change.
  - Lens Slash fires a light bolt (side, up, or down in the air; 9 px per step, about 240 px,
    0.4 s between shots). A bolt stops at the first thing it hits or at a solid; it pays
    4 Dust (GDD 4 projectile), hits mites, hairballs, the Elite, strands and the Remnant.
    It does not cut cable B (no bypass from range).
  - Backflip shot (K, spends a pip): a 0.3 s hop back with i-frames and a big bolt worth two
    hits. No pip, no shot.
  - Sunbeams (R1 x 760 and in the arena x 3300, 80 px wide): standing in one drains 1 Dust
    per s (GDD 8 proposal); with the Lens it charges 1 pip per s, up to 3.
  - HUD: gear icon (needle line or lens ring) with the 3 pips; a one-time "K" / "Ability"
    glyph until the first backflip shot.
- Batch 9's CI run (48941647004) had 2 e2e fails, both in the tests: the hairball test
  counted 1 ball, but the Elite now shares the pool (2 in R1, as intended); the cable test
  jumped before the up-slash, which swings above the plug. Both fixed in the tests.
- Checks: 6 unit tests (pick-up equips; bolt hits a mite out of needle reach for 4 Dust;
  backflip spends a pip, hops back, big bolt, none without pips; sunbeam pips and drain,
  drain only without the Lens; nest swap and save calls; a bolt breaks the Remnant and
  stops at solids), 1 e2e. Mutation: bolts that ignore solids fail 1 test.
- Local: banned words, typecheck, hotcheck PASS, unit 132/132, single file 212.0 kB; shape
  ratchet no new FAIL.

## Batch 10: attack button, combo and heavy (2026-12-12, session 7)
- Owner: "attack button hold to have a heavy attack. tap in a row to have combo".
- Needle (proposals in CONFIG.combo): taps within 0.45 s after a swing's cooldown chain a
  3-swing combo; the third is a finisher (2 needle-hits, +16 px reach, +10 px thick, 0.5 s
  cooldown). A down slash or a hit taken breaks the chain. Holding after the press charges
  (a hold over 0.15 s slows him to half speed and shows a ring); at 0.5 s the heavy is ready
  (bright ring); letting go swings it (3 needle-hits, +30 px reach, +16 px thick, 0.6 s
  cooldown). A hit or a heal cancels the charge. Each landed swing still pays 8 Dust once
  per target. One-time glyph "Hold J" / "Hold Slash" after the first full combo.
- Lens: taps fire bolts as before; a charged release fires the big bolt without a pip.
- Design knock-on: the GDD's "hold Slash = signature" (5-piece sets, T1+) now needs another
  input when signatures arrive.
- Found by the tests and fixed: a quick tap ran its release step at the charging speed.
- Elite fight with combos: cautious bot 55.5 s, bold bot 36.4 s (was 60.4 / 39.6).
- Checks: 5 unit tests (finisher 1+1+2 hits; a pause restarts the combo; heavy 3 hits at
  the longest reach; charging slows, a tap does not, a hit cancels; Lens charged release
  is a free big bolt), 1 e2e. Mutation: no chaining fails 1 test; never charged fails 2.
- Local: banned words, typecheck, hotcheck PASS, unit 137/137, single file 214.7 kB; shape
  ratchet no new FAIL.

## Batch 11: attack feel (2026-12-12, session 7)
- Owner sent 4 reference videos without words (Sakurai "Breaking Down Attack Animations";
  lukasirzl attack animation tips; mardt impact frames; a scroll through attack shorts incl.
  "the recoil fix" and InboundShovel's combo timer). Read as: make the attacks feel like
  that (not asked). Each part has an on/off switch in CONFIG.juice; numbers are proposals.
- Hit stop: the world holds still 3 steps on a normal hit, 5 on a finisher, 8 on a heavy,
  2 on a bolt, 4 when the dustball is hurt (Sakurai, lukasirzl).
- Screen shake: finisher 3 px, heavy 6 px, hurt 2 px, fading over 0.2 s; normal swings do
  not shake; the reduce-flash setting turns it off (world.reduceMotion).
- Smear: a filled crescent over each swing, held 0.08 s after the hit window (follow-
  through); combo swing 2 bends the other way; finishers and heavies add a wider layer.
- Poses: the dustball stretches toward a swing and squashes low while charging the heavy.
- Impact burst: a star of 6 lines where a hit lands (pool of 8).
- Target recoil, drawn only: strike, snap back, overshoot, settle (mites and hairballs).
- Attack buffer: a tap in the last 0.15 s of the cooldown fires when it ends (mashing is
  not lost). Found by rendering the frames: the smear reached only half the swing (a
  quadratic curve peaks half way to its control point); fixed.
- Rendered check: the game's own draw code on a Node canvas (@napi-rs/canvas in a scratch
  folder, not in the repo): combo 1-3, finisher, charging, charged, heavy, recoil.
- Checks: 5 unit tests (hit stop lengths and the frozen player; shake only on big swings,
  fades, off with reduce-flash; impact burst expires; draw runs on a fake canvas; mashing
  buffered). Tests changed on purpose: the hairball hit count now counts health drops (a
  flash holds still during hit stop) and allows more steps. Mutation: hit stop off fails 1
  test; no buffer fails 1.
- Elite fight with hit stop: cautious bot 56.5 s, bold 37.4 s.
- Local: banned words, typecheck, hotcheck PASS, unit 142/142, single file 219.0 kB; shape
  ratchet no new FAIL.

## Batch 12: enemy tells are poses (2026-12-12, session 8)
- Owner (decision 137): "refer to similar game, enemies should have tell but not colour
  strip of attack zone". Read against Hollow Knight, Dead Cells, Ender Lilies: a quick snap
  into a wind-up pose held until the move, then one short body flash; nothing marks the
  floor or the target.
- src/game/tells.ts: one pose function for every tell (width and height factors, drawn
  offset away from the target, shiver, nose lift, closing flash); values in CONFIG.tells,
  each a proposal. Snap 0.1 s, flash 0.1 s. Tell lengths unchanged (all at least 0.4 s).
- Mu, cold open: removed the red scan lines to the floor and the blinking tag pin at the
  dash target. Scan: a red slit sweeps the turret face only (open question to the owner
  whether even this may stay). Tell: slit and front lens turn to the target, Mu rocks back
  6 px with its nose lifted 0.07 rad on the rear wheel, wheels rev, the lens glints in
  the last 0.1 s. Mu now has wheels and a front lens (box prototype parts).
- Dust Mites: crouch 1.35 x 0.5 and back off 5 px; orange only as the closing flash.
- Hairball and Elite: roll = squash, lean back 7 px, shiver; spit = rear up 8 px, back
  5 px, stretch tall; Burst = puff 0.2 of r; tell colour only as the closing flash. Shapes
  now sit on the floor (the old puff grew around the centre).
- Retired keys: coldOpen.colPin, hairball.shakePx and rearPx, elite.puffK, colTell and
  colMiteTell (now colTellFlash and colMiteFlash, flash only).
- Checks: 4 unit tests (tests/unit/tells.test.ts): every tell at least 0.4 s, snaps to a
  pose at least 0.15 from rest, flash only at the end; Mu's drawing stays inside its body
  box, no line paths; nothing drawn near the dash target; mites and hairballs keep body
  colour until the flash. Mutation: floor line from Mu fails 1; pin at the target fails 1;
  whole-tell mite colour fails 1; flash with no pose fails 1.
- Rendered check (scratch @napi-rs/canvas, not in the repo): "Mu-jin batch 12 tell
  frames.png", colour and grey rows.
- Local: banned words, typecheck, hotcheck PASS, unit 146/146, single file 220.9 kB.
- Owner, 2026-12-12 (decision 138): Mu keeps the red scan slit on its turret ("as it is
  robot with light is reasonable"). Comment beside CONFIG.coldOpen.colScan updated.

## Batch 12b: Mu's red tell light (2026-12-12, session 8)
- Owner (decision 139): "robot tell can be red light". Mu's front lens glows red
  (CONFIG.coldOpen.colLensTell) through each dash tell, then the white glint at its end.
  On Mu's body only; nothing on the floor.
- Check: tells test asserts the red lens in the tell and the plain lens outside it;
  mutation (no red lens) fails it.

## T0 completion plan (2026-12-12, session 8; owner: "complete all T0 room")
Read as: the whole T0 of GDD 10 (hub, R1, R3 Matriarch, R7 Mu, the ending, Knight and
Archer gear, the Remnant), not room shells only (stated, not asked).
Readiness: rooms and Matriarch 75 (rooms are data, Elite arena is the pattern); Mu fight
70 (design in GDD 9, learning prototype in coldOpen/heatMap).
Layout assumptions (stated, not asked): every T0 room stays one screen tall (the cold-open
hand-off and the bake chunks assume it); Mu's door, the hub's upper floor and the Den's
climb fit in that height; doors are walked into with Up (glyph), the shortcut is a lint
plug slashed from above.
Batches (each ends with checks green and a playable build):
- 13 rooms and wall-jump: doors (Up), place at x,y, Static Cling (wall-slide, wall-jump)
  behind a flag; hub ledges, Mu's door with both plugs, radiator updraft (drift skip),
  shortcut plug; R1 door to R3, canopy locked spot, detour cache; R3 layout with cable A,
  nest, arena gate, climb shaft to the hub's upper floor.
- 14 the Matriarch: Roll, Snare spit, Shake (3-4 mites), self-tangle; 2 phases capped
  1.4x; unravels; Thimble Shield and Static Cling; tells via tells.ts.
- 15 Knight kit: Thimble Shield swing and shield charge (K); Bottle-cap Shell and 3
  trinkets in revisit spots; pockets 4; nest loadout; armor DR table; Knight 2-piece;
  Static meter and the wall-jump pounce.
- 16 R7 and Mu: antechamber nest, gate; Heat bar, phase floor; phase 1 Sweep dash on the
  heat map and Side-brush flick; phase 2 Edge Clean at the learned cling height; dock
  pauses; mites in, swallowed ones vent Heat; turret 2x; voice lines; 1 phase after the
  skip; perf run moves to this fight.
- 17 ending: overheat, family into the sunbeam, the one input, footsteps and broom;
  ending screen (time, deaths, Needle-only, skip); Continue to the open hub.
- 18 the rest of T0: pause map, stuck hints, mid-game glimpse, detours in every room,
  narrator event triggers (proposal lines), fresh-player bot through all T0 (15-20 min
  target), fairness sweeps (Knight, Lens + Knight, Needle-only).
Premortem: world.ts already 1200 lines (new systems go in their own files: doors in
rooms, den.ts, muFight.ts, gear.ts, ending.ts); one-screen rooms make climbs short
(wall-jump test asserts the climb needs it and a plain jump cannot); saves from batch 12
must load (new flags default off); cold-open hand-off must not move (e2e covers it);
perf scene must change to the Mu fight in batch 16 (rule 24).

## Batch 13: T0 rooms and wall-jump (2026-12-12, session 8)
- src/game/gains.ts: permanent gains by index (cableA, shortcut, cling, shield,
  matriarchDone, muDone, Knight items, caches, skip), saved at once under their keys and
  restored on Continue (main.ts); the Elite's keys stay in arena.ts.
- Player: Static Cling behind player.cling (from the Matriarch, batch 14): touching a wall
  in the air while falling slides at 1.6 px/step; Jump springs off it (9 up, 5 away, push
  held 0.13 s); pressing away lets go. Warm air: a drift inside an updraft rises 1.8 px/step.
- Rooms (src/game/rooms.ts; one screen tall, stated): doors walked into with Up
  (src/game/roomFeatures.ts; arrow over an open door). Hub: the radiator's body is solid
  (the art already draws it; screen 1, the cold open's stage, looks the same); screen 2 has
  a table leg to wall-jump, the upper floor at y 230 with the shortcut plug (slashed from
  above only), the gap in the skirting to the Den's climb, Mu's door (not walkable until R7,
  batch 16), and a 16 px column of warm air in front of the radiator (expert skip). R1: a
  burrow at x 2150 to R3; the canopy (shelf on a hanging fibre wall, wall-jump only). R3
  Tangled Den (2 screens): the mouth shelf joined to R1 with cable A, a drop that only
  wall-jump climbs back, 3 mites, a nest at 800, the arena space (batch 14), and the right
  wall climb to the hub's upper floor.
- The cold-open hand-off puts the dustball back on the floor if he would be inside the
  radiator's body.
- Found by the tests: the plug's starting x was read from rooms another World had already
  opened (rooms are shared objects); the laid-out x is now room data (plugX).
- Checks: 8 unit tests (tests/unit/rooms.test.ts): leg climb with wall-jump, not with
  jumps and drifts; plug only from above, drops to the floor, closes again for a new run;
  burrow both ways; cable A; one-way Den drop and the mouth climb; Den climb to the hub;
  Mu's door stays shut; the warm-air skip lands on the upper floor without wall-jump.
  Mutation: no updraft fails 1; no wall slide fails 3; door locks ignored fails 1.
- CI run 30 (14556ee): checks PASS (unit 154/154, e2e 21/21, single file 226.6 kB).

## Batch 14: the Tangled Matriarch (2026-12-12, session 8)
- A third hairball kind (CONFIG.matriarch; Kind.Matriarch): r 40, 50 needle hits, Roll
  (tell 0.7 s), Snare spit of 3 strands (0.6 s), and from half unravelled (phase 2,
  decision 70) the Shake up close, alternating with the Roll (tell 0.8 s: hunches tall
  and shivers, tells.ts) that drops 3 Dust Mites, the fight's mote source. A roll of
  1.5 s or more leaves her tangled for 2.0 s (decision 71); shorter rolls 0.9 s dizzy.
  Shrinks to 0.65 and speeds to 1.35x as she unravels. No motes from her.
- src/game/den.ts: walking 60 px past the gate (R3 x 1000) shuts it and wakes her; beaten,
  the gate opens, Static Cling is granted at once (card "Static Cling · jump off walls")
  and the Thimble Shield lies where she unravelled (card "Thimble Shield · Knight").
  Gains matriarchDone, cling, shield saved at once. A death inside resets her; the
  Remnant waits 90 px outside the gate (the boss-arena rule, GDD 4, now for both arenas).
- Found by the tests: the Den's "won" flag was cleared at the start of its own step before
  the world read it; the world now reads it after the step's hits and clears it.
- Measured (Needle bots, perfect dodgers): cautious 59.9 s, 5 hits taken, 0 deaths; bold
  67.8 s, 0 deaths. With 44 hits or a 1.6 s long roll the bots died once: the fight is
  sensitive to these numbers (proposals). A player's time is not measured (guess: longer).
- Checks: 4 unit tests (tests/unit/den.test.ts) plus her 3 tells in the tells test.
  Mutation: no self-tangle fails 2; no Shake fails 1.
- Local: unit 158/158, single file 230.4 kB.

## Batch 15: the Knight kit and Static (2026-12-12, session 8)
- Thimble Shield (weapon 2): a bash of 2 needle-hits, 14 px shorter and 14 px thicker
  than the Needle's swing, every 0.5 s, no combo chain (the heavy still works). Ability:
  shield charge, 0.25 s at 8 px/step, hits for 2, blocks strands and darts from the
  front, every 0.9 s. All proposals (CONFIG.knight).
- src/game/gear.ts: the Bottle-cap Shell and three trinkets (Shirt Button, Dropped Penny,
  Paperclip), worn flags, pockets 4 (a trinket takes 2; the Shell none), armor 25 per
  worn piece, DR as the GDD table (tested row by row), heal channel +0.125 s per 25
  armor, Knight 2-piece (Shield in hand counts) halves knockback. Nest loadout panel:
  Down while resting opens it; Up/Down choose, Jump toggles (row 1 cycles the weapon),
  Slash closes. Ability at a nest cycles Needle, Lens, Thimble Shield (owned only).
  Picked-up pieces are worn at once if they fit. Saved: weapon, worn mask (flag "worn").
- Placement (proposal, decision 86): R1 canopy: Shell and Shirt Button; the hub
  radiator's top: Dropped Penny and Paperclip.
- Static (GDD 5, CONFIG.stat): from Static Cling on, it fills running on a carpet floor
  (R1, R3; not the hub) and on wall slides; a slash within 0.35 s of a wall-jump with 33
  Static is a pounce (+1 needle-hit). HUD bar under the Dust Gauge once owned.
- Glyphs: "↓ Loadout" while resting; "Jump against a wall" in the air until the first
  wall-jump.
- Checks: 6 unit tests (tests/unit/gear.test.ts). Mutation: no projectile block fails 1;
  armor ignored in hurt fails 1 (that check was missing at first and is added).
- Local: unit 164/164, single file 238.2 kB.

## Batch 16: R7 and the Mu fight (2026-12-12, session 8)
- R7 Baseboard Altar (2 screens): antechamber with a lint nest at 300, gate at 640, arena
  to the dock at 1780. Mu's door in the hub now opens once both cables are cut (it was
  unbuilt); a door back from R7 to the hub's upper floor.
- src/game/muArt.ts: Mu's body drawing, shared by the cold open and the fight (the cold
  open's drawMu now fills a MuLook and calls it; its tests pass unchanged). Adds the side
  brush raised before a flick or an edge clean, and an overheated colour.
- src/game/muFight.ts (CONFIG.mu, proposals): past the gate it shuts and Mu names one
  habit from the run (decision 114: wall-jumps, drifts, or the weapon in hand). Heat, not
  health: 1.2 per needle-hit, turret x2, venting 0.25/s never below the phase floor; 50
  per phase; phase 2 (Edge Clean) only with wall-jump, so the skip leaves 1 phase. Moves:
  Sweep dash (tell 0.9 s, 0.7 s in phase 2) to the learned hottest floor spot once it has
  4 s of samples ("Pattern updated."), then a 1.0 s stop (punish window); "Recalculating."
  when it lands over 220 px from him (baiting, decision 57); side-brush flick of 3 grit
  arcs (tell 0.6 s, chip) when he is far or above; Edge Clean every third move in phase 2
  (drive to the wall he clings to most, tell 0.8 s, brush up the wall at the learned
  height for 1.0 s); dock pause every 27 s, staying 2.0 s ("Low battery. Returning to
  dock."). Mites wander in every 9 s (at most 3); a dashing Mu swallows them, venting 6
  (floor holds). Suction pulls a drifting dustball in front of a dash (decision 130).
  Mu's top is a moving platform (turret reachable). Overheat: Mu stops, then the gate
  opens; gain muDone saved. A death or re-entry resets Mu and its memory (decision 53);
  the Remnant waits outside the gate. Heat bar top-centre, only in this fight.
- Found by the bot: a stationary or slowly driving Mu chipped him on touch with no tell
  (every bot hit came from it); only the dash and the edge brush hurt now, otherwise Mu's
  body shoves him aside (as in the cold open). Mu lines were also cleared before the world
  read them (the habit line was lost); the world clears them after reading.
- Measured: the Needle bot overheats Mu in 155.4 s, 8 hits taken, 3 heals, 0 deaths, 4
  docks, 5 mites swallowed, 24 learned aims, 21 fooled. At 1.5 Heat per hit the same bot
  died once: sensitive to bot quality (proposal values).
- Checks: 6 unit tests (tests/unit/mu.test.ts), the rooms test for Mu's door changed on
  purpose (it now opens with both cables). Mutation: no phase floor fails 2; no learning
  fails 2.
- Plan change: the perf run's move to this fight goes to batch 18 (with the T0 bot run).
- Local: unit 170/170, single file 250.9 kB.

## Batch 17: the ending (2026-12-12, session 8)
- src/game/ending.ts (CONFIG.ending, proposals): when the overheated Mu stops, its bin
  spills the family in arcs into a sunbeam (2.0 s) and "↑ Stay in the light" shows; Up
  while standing in the light is the one input (decision 6). He is then held still: 4 s
  in the light, the Giant's three footsteps (thud, shake 7 px), a broom sweeps across the
  room (2.4 s), fade, the ending screen: 無塵, clear time, deaths, badges "Needle only"
  and "The long way skipped" (decision 100). Jump continues to the hub's nest with the
  world open (decision 77); gain endingSeen saved. Afterwards R7 is quiet (Mu does not
  fight again).
- Narrator: the script's three ending proposals (ending.overheat, ending.light,
  ending.broom) as STRINGS n.end.*, spoken as one scripted sequence (gap waived,
  decision 128); browser voice until the owner locks and they are rendered.
- Run stats saved with every world save: playS (s), deaths, other (any weapon but the
  Needle chosen).
- Checks: 3 unit tests (tests/unit/ending.test.ts). Mutation: the input accepted outside
  the light fails 1; the player not held fails 1. The clip check changed on purpose:
  every clip must belong to a script line and every cold-open line must have one (later
  lines are proposals in the browser voice until locked).
- Local: unit 173/173, single file 256.4 kB.

## Batch 18: T0 end to end (2026-12-12, session 8)
- Dust caches (decision 94; 16 motes, a heal's worth; saved): R1 on the high ledge past
  the block, the hub's upper floor at its far end, R3 on a high shelf near the climb wall
  (wall-jump, after the Matriarch).
- Stuck hints (decision 101): 180 s with no gain and not in a fight, offstage Mu says
  where an uncut cable is ("Foreign matter detected: carpet, far east." / "...: den
  entrance."). Mid-game glimpse (decision 110): the first time in the hub after a cable is
  cut, a small Mu crosses a gap in the far wall (4 s, visual only) and says "Debris
  pattern logged: carpet route." Lines from the narrator script's proposals.
- Found by the route test: the Den's detour shelf, laid against the climb wall, blocked
  the climb out (its underside); it now stands 60 px clear of the wall.
- tests/unit/t0run.test.ts: the whole T0 route walked by a bot that cannot be hurt (no
  teleports): hub, R1, the Elite, the Lens, back to the nest to swap to the Needle (Lens
  bolts do not cut cables, batch 9b), cable B, the burrow, cable A, the drop, the
  Matriarch, the Thimble Shield, the climb, the hub's upper floor, Mu's door, Mu, the
  ending, back in the hub. 652.2 s of game time, 0 deaths. Not a player's time (the bot
  is invulnerable and only hits Mu in its stops).
- Not done in this batch (planned): the pause map (decision 99), narrator event lines
  beyond the ending (proposals, waiting for the owner to lock the script), the perf run on
  the Mu fight, bot sweeps at several skill levels across T0.
- Fix (batch 18b): 0e8b772 was pushed with one failing unit test (the Den climb test): the
  check's output was filtered through grep, so its failure did not stop the commit. Cause:
  a wall-jump springs 40 px out, which put his body 4 px under the shelf's end / removed
  by: the shelf moved to 100 px clear of the wall (x 1600-1740) / proof: npm run check exit
  0, unit 174/174. Process: commits now wait on the check's exit code.
- Not tested: that the R3 cache shelf is reachable (by springing off the climb wall).

## Session 8: documentary tone and a documentary-style sample (2026-12-12)
- Owner (decision 140): "deadpan documentary with some astonishing tone when something
  expected happen", and "put in graphic for T0 in documentary style". Read literally (not
  asked): the narrator stays deadpan and is astonished at the expected. claude/Narrator-Tone.md
  rewritten: two registers, budget (at most one astonished line in four), guardrails, 8
  astonished T0 proposals, astonished delivery (phrase by phrase, flattest seed for the
  set-up, largest final rise for the wonder phrase, 0.45 s pause, no pitch shifting) and a
  wonder chime proposal (tonal, 1-4 kHz, ducked under the voice).
- Graphics: one sample at play size first (studio rule 4): tools/art/doc-sample.mjs draws
  an R1 screen in the approved Macro Felt style (code ported from the style test) with a
  proposed Dust Mite design (felted bead, eight hair legs, bead eyes, mandible tufts; one
  standing, one in its crouch tell) and the documentary layer: letterbox while the narrator
  speaks, a location stamp, a field-guide species card with a pointer line and a 1 mm scale
  bar, the caption in the bottom bar, vignette and grain; plus a chapter card ("Chapter I ·
  The Carpet Thicket"). Not in the game; waiting for the owner's approval. The mite's
  readability against the carpet is not measured yet.

## Batch 19: dust traps (2026-12-12, session 8)
- Owner (decision 142): "protagonist is a dust so falling to death make no sense so platform
  can have hole that kill when fall through, it can fall to another room at worst. trap must
  mean requirement of thing that get rid of dust" (read as: holes never kill, they drop to
  another room; every trap is a thing that removes dust). Sent with three videos: a timed
  fire trap (WARNING -> FIRE -> SAFE GAP) and other 2D trap references, the Bone Trap
  (springs from the ground), and InboundShovel's camera smoothing (lerp the camera; do not
  follow large vertical moves). Camera: already lerped; T0 rooms are one screen tall, so it
  never follows jumps vertically (no change; the rule is kept for taller rooms).
- Toy-brick beds become sticky-tape strips (same mechanic: drift over them; touching costs
  4w and resets to safe ground; drawn as a glossy strip with stuck dust specks over a pale
  backlight).
- src/game/traps.ts (CONFIG.traps, proposals): the vent (rest 2.0 s safe gap, warning 0.8 s
  with louvres rattling and fibres lifting at its edges, suction 1.0 s pulling dust within
  80 px beside and 200 px above into the grille), and the tape snap (notices him within 110
  px, warning 0.5 s with its edge lifting and quivering, snaps up 60 px over +-34 px for
  0.3 s, lies flat 1.5 s to re-arm). Caught = a trap hit (true damage, reset). Safe ground is
  never within 70 px of a trap. Their warnings silence the narrator. R1: vent at 890, snap at
  2110 (beside the burrow door); R3: snap at 620 on the den floor.
- Found by the tests: the first snap spot (R1 1690) was where the drift over the first strip
  lands (unfair); moved. Test helper tests/unit/trapGuard.ts plays the traps as a careful
  player would (wait out a vent, spring a snap from outside its reach, cross while it
  re-arms); the R1 bot and the walked T0 route use it and still take 0 trap hits. The
  Static test runs back and forth before the vent (the game changed on purpose).
- Checks: 5 unit tests (tests/unit/traps.test.ts, includes "a drop from the top of the room
  costs nothing"). Mutation: vent with no warning fails 1; snap catching across its notice
  range fails 1. Local: npm run check exit 0, unit 179/179, single file 262.5 kB.

## Batch 20: R4's boss set after Pac-Man's ghosts (2026-12-12, session 9; decision 143)
- Owner: "1 boss 3 minion with the attach file logic". Not asked which boss: the stated
  default was taken, the Mothball Warden + 3 moth larvae in R4 (T1), as a box prototype
  reached only by a dev link (#warden, ?room=r4, or a VITE_WARDEN=1 build), with no
  storage (the real save is never touched). T0 is unchanged (no door from the hub).
- src/game/warden.ts, CONFIG.warden (all proposals). One rule each, no map, no memory:
  Warden targets his x (speeds up 1.4x and never scatters at 35% health); ambusher 4 tiles
  ahead of his facing; flanker doubles the Warden-to-(2 tiles ahead) vector; shy one chases
  from 8+ tiles, else its corner. Scatter: 2 s at the open, then 7 s chase / 3 s scatter;
  the team reverses together at each switch; no wind-up starts in scatter.
- Strikes: Warden Slat Slam (0.6 s pose: rears up tall and back; a column ceiling to floor
  in front, 8w: dodge sideways or walk through him); larva lunge (0.45 s crouch; 130 px
  along the floor, 4w: jump it). Bodies never hurt or shove. Larvae curl after 3 hits (2
  motes) and crawl back from their corner after 6 s. The Warden shrinks as it crumbles
  (no bar); crumbled: larvae curl, the gate opens (Compress and the Safety Pin are T1, not
  built).
- Found by the bots, fixed in the game: (1) cause: a jump under a bed-slat stub bumps its
  head and lands in the lunge (trace step 255-258, apex 37 px) / removed by: a larva starts
  a lunge only with 125 px headroom over him / proof: expert 0 hits. (2) cause: a wind-up
  held its pose while waiting for the gap, so a held pose looked like one about to strike
  and baited the jump (trace steps 1724-1754, pose held 25 steps) / removed by: strikes are
  scheduled at wind-up start (live window gapS clear of every other) and wind-ups never
  pause / proof: expert 0 hits from 4 starting spots. The wind-up cap became redundant and
  was removed.
- Checks (tests/unit/warden.test.ts, 12): the four rules and scatter targets, the mode clock
  (switches at 2, 9, 12, 19 s) and team reversal, bodies harmless, headroom, curl and
  return with motes, crumble and death reset (Remnant outside the gate), and an always-true
  monitor every step (tell >= its CONFIG time and >= 0.4 s, one strike live, gap >= 0.6 s,
  no wind-up in scatter, Warden <= 1.4x speed). Bots react to the pose after 0.15 / 0.28 /
  0.36 s: expert won 107.9 s, 0 hits; average won 106.1 s, 1 hit; novice died 47.4 s, 3 hits.
  Mutations: scheduling bypassed and a 0.2 s slam tell both fail the monitor.
  tests/e2e/world.spec.ts: ?room=r4 boots in R4 with no storage and the team strikes.
- Perf: hotcheck covers warden.ts (PASS); the fight's logic step in Node, 70 s scripted
  play: p95 0.010 ms, worst 6.2 ms (one outlier; CPU only, not a GPU or phone figure). The
  CI perf job still measures the arena stress scene, not this fight.
- Local: npm run check exit 0, unit 191/191, single file 271.9 kB.

## Batch 21: the narrator through play (2026-12-12, session 9)
- Owner: "build to T1" with "1. Narrator lines through play: lock the script so we can wire
  room first visits, deaths, bosses and asides" (read as: every line in
  claude/Narrator-Script.md and the astonished proposals in claude/Narrator-Tone.md is
  locked as written; not asked). Mid-batch, decision 144: "refer to documentary, they
  almost never stop comment": the narrator gap goes from 15 s to 6 s start to start
  (CONFIG.speech.narratorMinGapS), and fill lines keep him talking.
- Locked lines wired (src/game/narration.ts, 52 triggers, priority by index): deaths by
  cause (Cause on the player: minions and traps astonished, bosses and Mu deadpan, decision
  141), the Elite, the Matriarch, Mu (intro, phase 2, baited, dock), cables, the skip, the
  glimpse, nest rests and Mu's sweep, the Remnant (near, broken, lost), room first visits
  (hub, R1, R3, R7, R4), Mu's door seen, the first mites and sunbeam, wall-jumps, trap
  hits, the astonished firsts (mite kill, heal, door, shortcut, 3 wall-jumps in a row,
  second rest, a cut cable seen on a later visit, a 150 px fall), and asides (heal cut,
  needle only at Mu, long drift, slow heal, long sun, idle 20 s). Not wired: the T2/T3
  room lines, R8 (not built), the void tiles (not built), the missed-jump aside (no clear
  trigger); the brick-fields line is retired (bricks became tape, decision 142).
- Fill lines (106 proposals in 22 pools: each room, running, air, still, mites, hairball,
  low health, heal, rest, a hit, full gauge, shield, lens, wall cling, Mu, bosses, the
  Warden, astonished): after 1.5 s of free quiet, the pool for the moment, else the room's;
  a pool repeats only after the room's pool is used up.
- Budget: astonished at most 1 in 4, never two in a row. Firsts are saved (flags nar0,
  nar1). Silent while Mu speaks and during tells (now also Mu's tells and the Warden's
  wind-ups).
- Clips: decoded on demand (the cold open's 3 at boot): about 160 clips decoded at once
  would be about 150 MB at 48 kHz (estimate), over the phone budget. Rendering the 161 new
  clips (take K, 8 seeds, 32 kbps) runs in batch 21b; until then new lines use the speech
  voice.
- Checks: tests/unit/narration.test.ts (7): keys in STRINGS and the script, 18 words max;
  first visit line then at least 12 lines in 2 standing minutes with no fill repeated; mite
  death astonished then deadpan; the astonished budget under load; saved firsts; the rest
  pool at a nest; silence during tells and Mu. speech.test.ts gap test rewritten for the new
  rule (game changed on purpose). Local: npm run check exit 0, unit 198/198, single file
  297.0 kB.

## Batch 22: Macro Felt and the documentary layer in the game (2026-12-12, session 9)
- Owner: "2. Approve the documentary sample, then the Macro Felt art pass on T0" (read as
  decision 145: the documentary sample and the proposed Dust Mite design are approved; not
  asked). This batch ports only what the sample showed: the felt dustball, the Dust Mite,
  the carpet backdrop (R1, R3) and the documentary layer. Hairballs, the Elite, the
  Matriarch, Mu, the hub's art, R7 and R4 get samples first (studio rule 4).
- src/game/felt.ts (CONFIG.felt, values ported unchanged from tools/art/doc-sample.mjs):
  dustball atlas (20 health levels) and mite atlas (2 faces x 3 crouch levels) baked once
  under the loading card at 1.5x; the carpet backdrop baked one screen per step under the
  room fade (all at once before play shows on Continue and the dev link); a vignette and
  grain plate. In play each is one drawImage. Studio change, the owner can overrule: the
  dustball is drawn at 0.6x so its felt core matches the 9 px hit core (decision 25: the
  core is the hitbox), the mite at 0.73x to match its hit box; the sample drew both larger.
  The box platforms take the carpet's dark tones; sunbeams lean in from the upper left.
- src/game/doc.ts (CONFIG.doc): letterbox bars ease in while the narrator speaks and hold
  2.5 s (so near-continuous narration does not flicker them); a location stamp on each
  room entry (top centre, clear of the health tufts); a chapter card on a room's first
  visit (R1 I, R3 II, R7 III, R4 IV; play waits 2.6 s under it); a field-guide card with a
  pointer and a 1 mm scale bar the first time each creature is seen (mite, hairball, Elite,
  Matriarch, Mu, larva, Warden). Seen flags saved (save key doc). The narrator caption is
  restyled as the sample's lower third. Off in headless runs (main turns it on).
- Texts: the R1 stamp, chapter I and the mite card are the approved sample's; the other
  stamps, chapters and cards are proposals (STRINGS doc.*).
- Found in the frames and fixed: the card and stamp inherited a centred text alignment
  (the card text sat centred, the stamp ran off the left edge over the HUD).
- Checks: tests/unit/doc.test.ts (3): the chapter pauses play once per save; a card shows
  once and saves; the letterbox eases and holds; every felt bake runs and each sprite and
  room screen is one drawImage. Frames: "Mu-jin batch 22 felt frames.png" (R1 with the mite
  card and letterbox, R1 plain, R3 with stamp and card), drawn by world.draw on a Node
  canvas. Local: npm run check exit 0, unit 201/201, single file 314.7 kB.
- Perf: not measured on a GPU for the new art (the CI perf scene is the arena stress scene).
  Per frame it adds the finish plate and one or two backdrop screens (full-screen
  drawImage each) and one drawImage per creature.

## Batch 21b: narrator clips for play (2026-12-12, session 9)
- 161 new clips rendered with take K (Phonon Edwin, no processing, liveliest of 8 seeds by
  pitch movement), 32 kbps mono (the cold open's 3 approved clips stay at 48 kbps, unchanged:
  manifest entries and mp3 files not touched). 164 clips, 708 s in all (2.35-6.55 s each),
  2.90 MB MP3, 3.87 MB base64. Only the cold open's clips decode at boot; the rest decode
  when spoken (batch 21).
- Single file grows from 314.7 kB to 3976.0 kB.
- Check changed on purpose: scripts/banned-words.mjs now removes runs of 80+ base64
  characters before scanning (3 false hits were random letters inside the clip data). Proof
  that it still bites: the word in prose and in code still hits, inside a base64 run it does
  not (node one-liner, session 9).
- Also in this commit (switched off, CONFIG.felt.hairArtOn false): the felt hairball family
  proposal (bakeHairball in felt.ts: tangle, Elite with a crown, Matriarch with braids and
  the thimble worn as a helm), sample "Mu-jin hairball family sample.png", waiting for the
  owner.
- Local: npm run check exit 0, unit 201/201, single file 3976.0 kB.

## Batch 22b: e2e drift test waits for the chapter card (2026-12-12, session 9)
- CI runs 41 (ee9282d) and 42 (66af7fe): checks FAIL on one e2e test, "drift: holding Jump
  carries the dustball over a toy-brick bed" (hazardHits 5, expected 0). Cause: the R1
  chapter card (batch 22) pauses play 2.6 s on a first visit; the test held D and Space
  through it, so the jump press fell inside the pause and he walked into the tape / removed
  by: the test waits for the card to clear (new state hook world.chapterOn) before pressing
  (the game changed on purpose; the check is not loosened) / proof: the next CI run. All
  other e2e tests passed in both runs (21 of 22), unit 201/201.

## Perf drop after batch 21b (2026-12-12, session 9; closed by batch 23a, see below)
- CI run 43 (6488d79), perf job, two attempts: stress 15.59 fps vs blank page 33.74
  (ratio 0.46); attempt 2: 14.51 vs 35.68 (0.41). Before: run 40 (9a39d78) 27.69 vs 30.72
  (0.90), run 39 (b9be445) 18.88 vs 21.82 (0.87). Own work unchanged (stress p95 0.80 ms).
- Bisect, run 44 (branch bisect-22, 4e68cc3 = batch 22 + the 22b test fix, no clips):
  stress 30.31 vs blank 27.63 (1.10). So the drop arrives with batch 21b (3.87 MB of base64
  clip strings inlined in the JS bundle). One run per side: not yet a noise band.
- Not proven what in 21b costs frame rate (the stress scene runs none of the narrator code).
  Next: a ladder of controls on CI (21b with the clips module emptied; clips moved out of
  the JS bundle into a non-JS data block decoded on demand), each measured twice.
- Until then: the S25 soak decides (decision 51); do not publish this build to itch before
  that, per the rule on failing perf gates.
- The branch bisect-22 is a measuring branch only; delete it on GitHub when done.

## Music received and measured (2026-12-12, session 9)
- The owner generated the ten cues with Gemini from the studio's prompts and sent them in
  prompt order. Measured, not yet in the game: docs/MUSIC.md (mapping, tempo, key, loudness,
  phone-speaker risks, loop and budget plan). Decision 146 recorded there (documentary
  narration: sequences, quiet at fight peaks, field notes; a score).

## Batch 23a: audio out of the JS bundle (2026-12-12, session 10)
- Change: narrator clips leave the JS bundle. Each clip is a non-JS data block in the page
  (<script type="application/octet-stream" data-audio="narrator/KEY">); src/core/audioPack.ts
  reads a block's text only when that clip is decoded. src/script/narratorClips.ts removed;
  scripts/voice/narrator_clips.py now writes clips/narrator/index.json. Single file kept
  (decision 61). JS bundle 194.2 kB (was about 4 MB); page 3988.0 kB.
- Also fixed on the same lines: a decode that threw at once left ClipVoice.pending above 0.
- New check (own commit 75d86b2): singlefile-check fails on a base64 run of 2000+ characters
  in any JS script and on any indexed clip without its block. Mutation proof: both faults
  injected into dist, both FAIL, exit 1; clean build PASS (session 10).
- Note: commit 75d86b2 also carries the removal of narratorClips.ts (staged earlier), so it
  does not build alone; b1f084f is the complete change. Rewriting it needed a force-push,
  which was not done.
- Ladder (perf job, stress fps / reference-scene fps in the same job):
  clips in JS (6488d79 and docs-only commits on top, same game code): run 43a1 0.58,
  43a2 0.47, 45 1.09, 46 0.95, 47 1.02, 49 0.49. Stress-only collapse in 3 of 6.
  no clips: run 40 1.09, run 44 1.21.
  23a (b1f084f): runs 48 1.10, 50 1.16, 51 0.90, 54 0.82, 55 0.91 (whole VM slow: blank
  20.82, reference 16.38, stress 14.93), 56 1.03. Stress-only collapse in 0 of 6.
  Game work p95 0.6-0.8 ms in every run on both sides: the lost time is outside our JS.
- Cause: the 3.87 MB of base64 clip strings in the JS bundle (the only difference between
  the two sides) / removed by: batch 23a / proof: runs 48, 50, 51, 54, 55, 56. Mechanism
  inside the browser not measured (not proven why it hit only the 760-call scene).
- Still failing in every run, before and after, unchanged: the blank-page control gate (the
  Mac runner caps at 20-39 fps), so the fps gate is judged against the control and
  reference. The S25 soak still decides before any itch upload (decision 51).
- Checks on b1f084f: unit 202/202, e2e 22/22, hotcheck, banned words, singlefile PASS.
- Measuring branches to delete on GitHub when done: bisect-22, measure-23a-1,
  measure-23a-2, batch-23a.
- Music (next) goes in as data blocks in the same way; the new check covers it.


## Batch 23b (session 10, 2026-12-12): music player and prep script
- Goal: HANDOFF "Next 2": the owner's score in the game as data blocks, loops cut from
  inside, -18 LUFS, mono 48 kbps, crossfades, ducked under the narrator.
- Blocked part: the owner's ten MP3s are not in this session (the session-9 workspace copy
  is gone). The tracks go in when the owner attaches them again; everything else is built.
- New: scripts/music/prep_music.py, src/core/music.ts (Music, cueFor, cuesForRoom),
  CONFIG.music, src/script/musicLoops.ts (empty stub), vite.config.ts builds the music pack
  when clips/music exists, main.ts stepMusic() (hot region, no allocation), state().music.
- Prep proof (synthetic tracks, not committed): 9 loops at 57.60 s, within 2.3 ms of the
  known phrase; every seam PASS; build with that pack: single file 8144.4 kB, JS 199.7 kB,
  music 10 blocks.
- Unit: tests/unit/music.test.ts, 9 tests (no-pack no-op, decode then start at loop points,
  crossfade timing, resume wrapped into the loop, one duck write per change, decode cap,
  silence fade, failed decode, director, every cue named exists and is preloaded).
  Mutation proof: removing the duck guard, the resume store, the playing-cue and sting
  eviction guards, or the danger branch each fails a test.
- Local check on the committed state: banned words, typecheck, hotcheck PASS, unit 211/211,
  single file 3993.2 kB, JS 199.4 kB.
- e2e: tests/e2e/music.spec.ts skips until the music pack exists (skipped is not a pass).
- Not measured: music decode and playback in a browser or on a GPU; the perf gate with music
  runs once the real pack is in.
- Session 10, later: the owner re-attached the ten tracks. Originals now kept in the repo
  (assets-src/music, 34 MB) so no later session depends on chat uploads (the session-9
  handoff pointed at uploads only that chat could read). Cut: 10 cues, all seams PASS, pack
  2.7 MB; local check PASS (unit 211/211, single file 7625.4 kB, JS 199.7 kB).
- Perf with music (main 848eb4a, page 7625.4 kB): run 60 attempt 1 blank 19.04 / reference
  16.91 / stress 17.07 (0.89, 0.90 of blank); attempt 2 blank 35.97 / reference 13.08 /
  stress 15.14 (0.36, 0.42): a drop. Own work p95 0.8 ms in both. Gate fps FAIL both.
- Ladder round 1 (run 61, 744e1d7, stress fps, A B C C B A): default (music decoded) 26.35,
  24.10; ?music=0 16.74, 25.88; ?music=strip 17.79, 19.15; blank control 23.12 at the start,
  19.63 at the end. Decoding is not the cause (default fastest); noise inside one variant
  about +-25%. Gate test in the same run: stress 0.88 of blank (FAIL).
- Ladder round 2 (run 62, 20f6337): the page with the music pack vs a page built without it
  (nomusic.html, perf job only), A B B A A B. Stress fps: music page 17.36, 17.39, 15.03
  (mean 16.6); no-music page 22.79, 26.30, 19.46 (mean 22.9). Every music sample is below
  every no-music sample, in interleaved order; blank control 23.44 at the start, 19.38 at
  the end; own work p95 0.8 ms on both pages. Gate test in the same run: reference 30.52,
  stress 22.07, blank 29.06 (stress 0.76, FAIL).
- Cause (named, mechanism not measured): the page size. The 3.6 MB music pack makes the page
  7.8 M characters (4.1 M without); decoding it is not the cause (round 1), and removing its
  blocks from the DOM at boot did not help (round 1), so the cost follows the document's size,
  not what our code does with it. Same pattern as batch 23a (3.9 MB of base64 in JS).
  Not yet removed: the fix changes decision 61 (one self-contained file) or the music's
  quality; options go to the owner.

## Batch 23c (session 10, 2026-12-12): music as files beside the page (decision 147)
- Decision 147 (owner, 2026-12-12): option A, ship the music as separate files next to
  index.html in the itch zip, loaded room by room. Changes decision 61 for music only; the
  page stays one self-contained file (narrator clips as data blocks).
- Cause: the page size with the music pack inside (run 62: stress fps 16.6 vs 22.9 mean) /
  removed by: music/KEY.mp3 emitted beside index.html, fetched per room with one retry
  (src/core/audioPack.ts FetchAudioPack), page 3993.9 kB / proof: this batch's CI run.
- A cue whose file cannot be fetched fades out (no last-room music carried in); e2e blocks
  music/den.mp3 and checks the room goes silent and the game plays on.
- Release check (scripts/singlefile-check.mjs): dist = index.html + music/KEY.mp3 for each
  key, same sizes, nothing else, no music in the page. Fault proof: a missing file, an extra
  file and a music block in the page each FAIL; clean PASS.
- `npm run zip` -> mu-jin.zip (index.html + music/). Ladder code removed (perf job back to
  25 min); ?music=0 kept.
- Local: unit 212/212, hotcheck, banned words, secret scan PASS, single file 3993.9 kB.

## Batch 23d (session 10, 2026-12-12): lines never cut; control hints
- Decision 148 (owner, 2026-12-12: "voice line keep getting cut. voice line take priority
  over action"). Cause: SpeechQueue.update cut a narrator line at any attack tell or a
  waiting Mu line (decision 119, kept by the studio, not asked); the pause menu and a hidden
  tab also stopped it / removed by: a started line always plays to its end; Mu waits
  (muStaleS 4 -> 12); pause and hidden tab pause the line (clips pause with the audio
  context, the browser voice by speechSynthesis.pause); new narrator lines are held only
  during an attack tell in a boss fight or the cold open's dash (decision 146), never cut /
  proof: unit speech tests (restoring the old cut fails 2 of 11), e2e "a narrator line
  survives the pause menu" (this batch's CI run).
- Decision 149 (owner, 2026-12-12: "there no tutorial"). Cause: move and jump were never
  shown; slash showed a bare "J" (touch "Slash"), pale 15 px text with no backing; the phone
  buttons had no visible names (aria-label only) / removed by: cold-open hints "A / D Move"
  and "Space Jump" (touch "Drag left side Move", "Tap Jump") above the dustball until each
  is used; every world hint on a dark plate at 17 px (src/game/hints.ts); "J Slash" / "Tap
  Slash"; touch buttons show Jump, Slash, Heal, Ability / proof: unit cold-open hint test,
  e2e "touch buttons show their names".
- Local: unit 214/214, hotcheck, banned words, secret scan PASS, page 3995.4 kB.

## Batch 23e (session 10, 2026-12-12): the narrator teaches attack and drift
- Decision 150 (owner, 2026-12-12: "narrator should make comment to be tutorial on how to
  attack and float"). Four lines (proposals; they name the buttons, Slash and Jump, as the
  plates and phone buttons do): n.tut.slash (in R1 until the first slash), n.tut.combo
  (after the first slash, until the first three-hit finisher), n.tut.heavy (after the first
  finisher, until the first heavy), n.tut.drift (falling 0.1 s without drifting, until the
  first drift; a tapped jump falls about 0.12 s). Each repeats every 25 s until the move is
  done; a waiting line is dropped once its move is done. Pick order: deaths, bosses, cables
  and first-visit lines, then the tutorial, then every other line.
- Voiced now in Edwin take K (32 kbps, 8 seeds, seeds 7/5/4/8; 4.73, 4.73, 3.96, 5.09 s);
  the narrator voice stays Edwin take K (owner, 2026-12-12: "i did not use gemini for the
  line. refer to handover or repo for voice"); the session-10 Gemini TTS plan is withdrawn.
- Unit: two tutorial tests (order R1 first-visit -> slash -> combo -> heavy, nothing after;
  drift on falling, none once drifting). Local: unit 216/216, all checks PASS, page 4094.4 kB.

## Batch 23f (session 10, 2026-12-12): documentary sequences (decision 146)
- Three sequences, setup -> tension -> payoff, tied to play (src/game/narration.ts, CONFIG
  narration.seq*): mite hunt (in sight 360-560 px, close inside 360 px, just outside the
  mite's 300 px notice range, payoff on a kill); hairball (440-640 px / inside 440, notice
  380; payoff when one unravels); sunbeam (in the light, 2.5 s in, back to shade). Three
  variants per step, field notes with a joke as the sting (27 lines, proposals). A payoff
  needs its setup; a sequence rests 45 s after a payoff, ends after 8 s with nothing in
  sight, and on a room change. Setup and tension wait while their condition holds; a payoff
  waits 13 s (two line slots).
- Order: deaths, bosses, cables, first visits, tutorial, then sequences, then other remarks
  and fills. Quiet at the peak: no setup, tension or fill line starts while an attack tell
  is on screen (world.narrateQuiet from main); payoffs come after. The save's first mite
  kill keeps its locked astonished line, which serves as that payoff.
- Voiced in Edwin take K (27 clips, 32 kbps; 195 narrator clips in all). The renderer now
  reads double-quoted STRINGS too (a line with an apostrophe).
- Unit: three sequence tests (mite order and rest; no payoff without setup and nothing during
  a tell; sunbeam order). Mutation proof: removing the quiet rule, the kill payoff, or the
  rest after a payoff each fails a test. Local: unit 219/219, all checks PASS.

## Batch 24 (session 10, 2026-12-13): Clump Compress (T1), test room
- GDD 7: the Mothball Warden's gain. Down + Ability once owned (Gain.Compress, save key
  'compress'; batch 25 gives it in play). On the ground: a pellet (terrain box 14 px, normal
  26; run at 0.6x) that fits a crack 16-25 px tall; Ability or Jump unfolds him where there
  is headroom (a buffered Jump then jumps). In the air: a slam (16 px per step straight
  down, no drift, no cling); the landing is a heavy blow at his feet (2 needle-hits, box
  130 x 40), and landing on a cobweb breaks it (RoomDef.webs; restored on the next entry).
  The Lens backflip and Shield charge keep Ability when Down is not held. CONFIG.compress
  (switch, numbers are proposals). Box prototype: the pellet is the dustball squashed, a web
  is threads over its rect.
- Test room (dev, not saved): ?room=compress or #compress, or __game.compressTest(); a
  hairball, a crack (18 px under a wall), a ledge with a cobweb over a pocket; hint plates
  "S + K Compress" / "In the air: S + K Slam" (touch: stick down + Ability).
- Unit: tests/unit/compress.test.ts, 6 tests (crack: blocked full size, passes as a pellet,
  no unfold inside; pellet speed; no gain no effect; slam breaks the web, drops into the
  pocket, web back on re-entry; slam hurts a hairball; slam ignores drift). Mutation proof:
  no headroom check, no web break, no pellet slowdown, drift during a slam: each fails a
  test. e2e: real keys S + K make a pellet, K unfolds.
- Local: unit 225/225, all checks PASS, page 4710.0 kB.

## Batch 25 (session 11, 2026-12-13): sound for enemies, bosses, traps and Compress
- Owner: "do up outstanding and add audio". Read as: sound effects for everything that had
  none, then the T1 batches; R4 for real moves to batch 26.
- Before: only the dustball, the cold open and Mu's lines made sounds. Mites, hairballs,
  the Elite, the Matriarch, the in-game Mu fight, the traps and the Warden set were silent
  (no tell sound at all); a needle hit played the generic puff; the in-game hum stayed at
  its offstage level even beside Mu.
- 19 new tonal presets in CONFIG.sfx (studio proposals, no noise): hitThud, popKill,
  tellSmall, tellBig, hairRoll, spitThwip, burstFan, muDashTell, muBrush, muClank,
  slamImpact, slamDive, compressFold, compressUnfold, webTear, tapeSnap, ventGust,
  larvaSqueak, bossDown. 11 are gameplay-critical and carry at least 10% of their energy in
  1-4 kHz (tested). Render 99.6 ms in all at 48 kHz, worst one step 12.5 ms (bossDown;
  Node, this machine), one per frame under the loading card.
- Hooks: each enemy's state setter (mites.go, hairballs.go/spit/burst, muFight.go/flick,
  traps.go, warden strike start, live, curl, return, crumble), den/arena unravel, World
  hits (Mu gets the clank), kills, cobweb breaks; Compress fold/unfold/dive/impact (unfold
  sounds only when it succeeds). src/core/sfx.ts: cue()/cueAt() through a sink main.ts sets
  (tests set a counting one; World's default sink is the same), placed sounds fade from
  cueFullPx 480 to silence at cueRangePx 960 from the dustball. RepeatGate: a sound starts
  again only after its gap (default 0.05 s; tellSmall 0.25, popKill 0.1, hitThud 0.06): the
  walked route counted 986 small tells in the den (Matriarch's shaken mites) before it.
- In-game hum follows Mu's distance in the Mu fight (was fixed at humFar).
- Unit: route test hears every enemy, boss and trap sound it meets and bossDown exactly 3
  times; mite tell heard near and silent a screen away; placement curve; repeat gate; Mu's
  edge drive gives one rev-up and one brush; Warden tell and slam, larva pop and squeak by
  distance, crumble sigh; Compress one fold and one unfold (failed unfolds silent), dive,
  web tear, impact. Mutation proof: removing any of 15 hooks fails a test; changing the
  tellSmall gap value does not (the tests read it from CONFIG; it is a design number).
- Local: unit 259/259, all checks PASS, page 4714.9 kB.
- Claude cannot hear audio: levels and character are the owner's call.

## Batch 26 (session 11, 2026-12-13): R4 Under the Bed as a room
- Hub: a door on the upper floor at x 1250 (between the plug and Mu's door), so only the
  wall-jump or the expert drift reaches it (decisions 2, 32); drawn as a dark doorway (box).
- R4 is three screens (was two): 1 the way in (door back to the hub), the lint nest, a crack
  of light (sunbeam, decision 20), and a cobweb lid flush with the floor over a 50 px pit
  holding a Dust cache (Gain.CacheR4): a Compress slam opens it on the way back; 2 the
  crawl: two bed-slat stubs, two mites, a hairball, a tape snap, a crack of light; 3 the
  Warden's arena (batch 20 set, moved one screen right, gate at 2W). Darkness waits for its
  art sample (studio rule 4). Layout values are proposals.
- The Warden crumbled gives Gain.WardenDone and Clump Compress at once with a card
  ("Clump Compress · Down + Ability"); a crumbled Warden stays down on Continue. The Safety
  Pin comes with the Rogue gear (batch 27), not as an item without its move.
- Save keys 'wardenDone', 'cacheR4' (appended; older saves load with them unset).
- Tests: tests/unit/r4run.test.ts (hub door on the upper floor → R4 → crawl → gate shuts →
  crumble → Compress → back to the pit, slam through the web, cache taken, climb out, door
  to the hub; Continue keeps the Warden down). Mutation proof: no Compress gain, no
  WardenDone on Continue, no web, no hub door, cache out of reach: each fails.
  warden.test.ts: fight tests start at the arena door with the crawl cleared, positions
  shifted with the arena; the team-turn check now compares only members moving on both
  sides of a switch (a larva leaving its recover pose in the switch step was counted as
  moving; the longer room made that coincide).
- Local: unit 261/261, all checks PASS, page 4715.4 kB.

## Batch 27 (session 11, 2026-12-13): Rogue gear
- Gains Pin, Cloak, Shaving, WatchGear, Dryer (save keys appended; older saves load unset).
- gear.ts: 8 wearable items by index (Knight 0-3, Rogue 4-7; worn mask grows to 8 bits, a
  4-bit save reads back unchanged); one armor slot (the Cloak swaps the Shell out); pockets
  4, or CONFIG.rogue.pocketsT1 (6) once the Warden crumbles (studio assumption: GDD 6 only
  says "6 in T1"). Pieces counted per Way.
- Safety Pin (Weapon.Pin = 3): the Needle's combo with +14 px reach, -6 px thickness, 0.75x
  cooldown. Ability: step-through, 0.15 s straight rush at 9 px/step (about 81 px) through
  any body, i-frames for its length, turns round at its end (stepTurn), 0.8 s wait (Watch
  Gear 0.4 s). The Warden lays it down where it crumbles; walked into, it is owned and in
  hand (as the Lens is); left there, it waits 300 px into the arena.
- Tissue Cloak: every 4th enemy hit misses (after i-frames, before armor; 0.3 s i-frames).
- Rogue 2-piece: a melee hit on a back (target faces along the line from him to it) adds 1
  needle-hit; Pencil Shaving +1 more; bolts never crit. Mites, hairballs (Elite and
  Matriarch too), the Warden team and Mu (heat; GDD 6 "backstabs the filter").
- Pin Flurry (all 5 pieces): Ability still held 0.3 s after the press: 5 stabs, 0.08 s
  apart, +20 px reach, 2 s wait (decision 135's input: the studio's assumption).
- Dryer Sheet: snares last half as long.
- Fix: the phone Ability button showed only with the Lens or Compress; a player with only
  the Thimble Shield had no button for the shield charge. Cause: main.ts abilityOn read
  lensOwned || compress / removed by: World.abilityOwned() counts the Shield and the Pin /
  proof: rogue.test.ts "Ability button shows for the Shield alone".
- Dev room: #rogue or ?room=rogue (the Pin, 6 pockets, the Cloak and three trinkets on the
  floor, a nest, 2 mites and a hairball). The Cloak and trinkets move to R8 in batch 28.
- Every number is in CONFIG.rogue (studio proposals). Box shapes only.
- Tests: tests/unit/rogue.test.ts (13); e2e "rogue" in world.spec.ts. Mutation proof: 11 of
  11 killed (evasion count, crit sign on world/Warden/Mu, pockets, armor slot, flurry gate,
  turn, Dryer, Ability button, Pin drop).
- Run 75 (9c7b1e2): unit 273/273; e2e 26/28. (1) "rogue" e2e: K did nothing. Cause: doc.ts
  read STAMP[8] and CH_TITLE[8] as undefined, which is !== null, so entering the id-8 test
  room started a chapter card and paused play / removed by: (x ?? null) !== null in
  doc.enter / proof: rogue.test.ts "starts no chapter card" (mutation killed) and the next
  run's e2e. (2) "a narrator line survives the pause menu": caption null after the menu
  opened; passed in runs 71-74; no change in this batch touches speech. Cause not found
  yet; watched in the next run.

## Batch 28 (session 11, 2026-12-13): cracks and R8 Laundry Pile
- Cracks (rooms.ts DOOR_CRACK, DOOR_CRACK_CABLES; CONFIG.crack): an 18 px slit at floor
  level, drawn dark in every room (the hub's too). A Compress pellet standing in one goes
  through at once (no Up) and arrives unfolded; unfolded, a crack is not a door. A crack
  under Mu's lock beeps once per visit.
- The crack route into R7 (GDD 10, T1): hub ground floor x 1690, under Mu's door, to R7's
  antechamber (x 182, before the gate), and back. It keeps Mu's lock (both cables cut):
  studio assumption, so T0's two goals and decision 104 still hold.
- R4 ↔ R8 by Compress (GDD 7 assumption): a crack in R4's crawl at W+880.
- R8 Laundry Pile (id 5), three screens, box prototype, layout values are proposals:
  1 the crack to R4, a lint nest, a fold with an 18 px tunnel under it holding the Tissue
  Cloak; 2 three folds 70 px apart to climb (Pencil Shaving on top), two mites, a hairball,
  a cobweb over a 50 px sock pit (Watch Gear; slam through); 3 a fold wall down to an 18 px
  gap, a tape snap, the Dryer Sheet at the far end. Doc stamp and chapter V texts are
  proposals; music: 'home', danger 'tangle' (proposals). No narrator lines of its own (no
  new voice clips rendered).
- Tests: tests/unit/r8run.test.ts (3): the crack route both ways (unfolded no, pellet
  without cables no, with cables yes); R4 → R8 → all four items by their gates → back to
  R4 (the bot is unhurtable; a tape snap reset unfolds him, as it should). e2e "r8" draw
  smoke test. Mutation proof: 7 of 7 killed.
- Local: unit 277/277, all checks PASS, page 4723.9 kB.

## Batch 29 (session 11, 2026-12-13): narrator lines for T1 (owner: "continue and fill in narrator line")
- Wired the two locked lines that were waiting: r8.enter.first (R8's first visit) and
  aside.missjump (a jump from the ground landing >= missJumpDropPx below its take-off after
  >= missJumpRunPx sideways; CONFIG.narration, proposals).
- New event lines (proposals): warden.intro, warden.down, pin.got, crack.seen (a crack
  within crackSeenPx with Compress owned, none used yet), crack.first, step.first,
  cloak.first (astonished), flurry.first. Warden intro/down and pin.got join the
  scene-setting group, ahead of the tutorials.
- Tutorial lines (decision 150 extended, proposals): tut.compress (Compress owned, never
  folded), tut.step (Pin in hand, no step-through yet), tut.flurry (whole set worn, no
  flurry yet); each repeats every 25 s until done, like the others.
- Fill pools: r8 (6) so R8 no longer borrows the hub's lines; pin (2) as a gear pool.
- 69 lines now: a third save mask (nar2); old saves load with nar2 = 0.
- Voice: 21 new clips, Edwin take K, best of 8 seeds, 32 kbps as the existing ones
  (--only; no approved clip changed). A first full run started re-rendering every clip
  (the script defaults to 48 kbps, the clips are 32); it was stopped and the clips restored
  from git before anything was committed. clips 216/216.
- Tests: narration.test.ts +6 (three masks; R8 line and pool; Warden, Pin and step
  tutorial order; crack hint, fold tutorial and first squeeze; Cloak and flurry firsts;
  the missed jump vs a jump in place).
- Local: unit 283/283, banned words, typecheck, hotcheck, build, single file, secret scan
  all PASS; page 5270.3 kB (+546.4 kB, the new clips).

## Batch 30 (session 11, 2026-12-13): Mu phase 3, Max Suction (GDD 9, T1)
- Phases = 1 + wall-jump + Compress (world.muPhases); Max Suction joins at the last phase
  (muSuckPhase, 99 without Compress). Phase lines past 1 step up one at a time; the dash
  tell stays the shorter one from phase 2 on; the Edge Clean keeps running in phase 3.
- Max Suction (CONFIG.mu, all proposals; switch suckOn): every third move in phase 3 (the
  one after the Edge Clean's turn). Tell 0.8 s on its body: it plants facing him, the
  intake opens at the front, the lens goes red, the turret slit turns to him, mode chime
  and "Max suction." Then 2.2 s of pull in front of the intake only: 4.3 px/step within
  150 px (above the 3.6 run speed), falling to 1.2 at 520 px; none behind Mu or on its
  top. Reaching the intake: a standard hit (4w), then it stops (Bump, the punish window).
- The Compress counters: a pellet is not pulled; a Compress slam landing on Mu's top
  during the tell or the pull clogs it: +9 Heat, "Obstruction detected. Clearing intake.",
  a 1.6 s stall with the felt plug in its mouth.
- Sounds (proposals): muSuck (rising whine with a 1.5-3.6 kHz layer), muClog (choke).
- Narrator (proposals, two Edwin clips, 32 kbps): n.mu.phase3, n.mu.clog.
- Tests: tests/unit/muPhase3.test.ts (8): phases with and without Compress; tell >= 0.4 s
  then pull, one hit, stop; running during the tell escapes, behind Mu nothing; a pellet
  stays put; slam clog (Heat, line, stall on Mu's clock); narrator marks; draw states.
  Bot (Needle, folds near, runs far): overheats the three-phase Mu in 236.6 s, 0 deaths,
  6 suctions, 0 gulps, pellet held 11 s, shortest tell 0.70 s (T0 two-phase: about 155 s).
  Mutation proof: 6 of 6 killed.
- Local: unit 292/292, all checks PASS, page 5324.3 kB.
- Follow-up: dev link #mu3 (or ?room=mu3): R7's nest with every T1 gain, so the fight
  has three phases; no save. e2e smoke test "mu3".

## Batch 31 (session 12, 2026-12-13): perf gate measures the whole window, real heaviest scenes
- Owner: "next" = HANDOFF-session11 "Next" item 1. Measurement and test-tool change only
  (no game rules changed), in its own commit (rule: numbers stay comparable).
- Cause (named from the code, to be proven by the run): the gate's fps was
  1000 / PerfMeter.intervalMs, a smoothed draw interval (alpha 0.05, about the last 20
  draws) read at the end of the window, compared against a blank page timed over 600
  frames once, before boot. A ratio of 1.14 (run 49018526021) is impossible for a
  whole-window average on a capped runner, so the read was not one.
- Removed by: PerfMeter.soakFps() = drawn frames over the soak window (first to last drawn
  frame); perf().fps now reads it, perf().emaFps keeps the old value for comparison.
- Perf spec: blank page before boot and after the last sample (control = their median);
  3 interleaved rounds of reference, stress, mu, warden; settle 6 s and window 20 s of
  game time each (rule 18). Every heavy sample (stress, mu, warden) must pass p95, worst,
  heap and fps (>= 95% of the blank control); no median over samples. New gates: the
  fights were really played (last phase, fight on, no deaths) and sounds were on (audio
  context running, sounds played). Log: per-sample lines and the spread of window and
  smoothed ratios per scene.
- Perf browser: --autoplay-policy=no-user-gesture-required, so the synthetic tap on the
  card starts audio (before, the audio context could stay suspended in the perf run).
- Real heaviest scenes: src/game/perfBot.ts (dev, @hot, no allocations) plays the fight:
  walks to the boss, slashes in reach, jumps a Mu dash, runs from Max Suction or a Warden
  wind-up. Dev holds: full wisps; Mu pushed to the line of phase 3 and held under
  overheat; the Warden held at its late-mode HP (0.35 of 220) and refilled under 20%.
  Hook __game.perfFight('mu' | 'warden'), perfBotSteps(), state().fight. #mu3 and
  #warden setup now shared functions (enterMu3, enterWardenSet).
- Tests: tests/unit/perfBot.test.ts (2): 90 s each; Mu in phase 3 for > 60 s, Max
  Suction tells > 3, no overheat, no deaths; Warden on, late mode > 80 s, > 20 hits, no
  deaths. Mutation proof 5 of 5 killed. e2e: "batch 31: perfFight ..." (Linux).
- Local: unit 295/295, banned words, typecheck, hot-code, build, single file PASS.
- Fix from CI run 81 (e2e "batch 31: perfFight" timed out waiting for the Warden fight).
  Cause: enterWardenSet only added gains, so Gain.WardenDone left by enterMu3 kept the
  Warden crumbled. Removed by: both dev set entries start from no gains and no gear
  (gains.fill(0), gear.setMask(0)). Proof: the e2e now runs Mu, Warden, Mu again.
- CI run 82 (a9cb622): checks PASS (unit 295/295, e2e 31/31). Perf: p95, worst, heap,
  fights played (6 of 6), sounds on (6 of 6), real GPU PASS; fps FAIL (r2 warden, r3
  stress, mu, warden); runner-cap control FAIL. Every scene, the 4-call reference
  included, fell from about 27 fps (rounds 1-2) to about 14 (round 3); blank page 27.97
  before, 18.80 after the game closed. Heavy scenes against the reference of the same
  round: 1.03 1.04 1.17 / 1.16 1.13 0.61 / 1.01 1.05 1.12. Not proven: runner drift, or
  our page slowing the browser. Control added: tests/e2e/perf-drift.spec.ts, blank page
  only, never loads the game, 14 windows (workflow_dispatch input drift; job "drift").
- CI run 83 (f0c7126, drift job): blank page only, never loading the game, 14 windows
  of 600 frames: 28.19 27.34 31.39 37.08 36.04 37.27 36.81 36.40 33.52 27.76 20.47
  25.39 21.03 19.26 (0.52 of max) over 5.3 min. Proven: the runner's frame rate drifts
  by itself; a blank page timed at another moment cannot be the fps control.
- Control now at the same moment in the same scene: __game.perfDrawOff(on) clears the
  frame only while play, bot and sound go on. Each sample: 4 pairs of 2.5 s windows
  (drawing off, then on); gate per heavy sample: fps >= 58, or on/off >= 0.95 (the 95%
  threshold kept). p95 and worst from the drawing-on windows, heap across the sample.
  e2e "batch 31: perfFight" also toggles the control.
- CI run 84 (d50be16): checks PASS (unit 295/295, e2e 31/31). Perf: p95 (<= 1.1 ms),
  worst (<= 9.4 ms), heap, fights played 6 of 6, sounds on 6 of 6, real GPU PASS; fps
  per sample FAIL on r2 stress 0.93 and r3 warden 0.90; runner-cap control FAIL. On/off
  over the 9 heavy samples averages 1.00 (no drawing cost seen); the 4-call reference
  read 0.97 0.97 1.03; single 2.5 s pairs 0.77-1.25. Pooled per scene from run 84:
  stress 0.99, mu 1.01, warden 0.99 (not counted: the pooling was chosen after it).
- Gate (studio assumption, owner may veto): fps per heavy scene over its 3 samples
  pooled (12 pairs, 60 s), threshold 0.95 kept; p95, worst, heap stay per sample.

## Batch 32 (session 13, 2026-12-13): T1 length check and bot sweeps
- Owner: "continue". Read as HANDOFF-session12 "Next" item 2 (item 1, the owner's play
  and listen, is the owner's), run alongside it. Stated, not asked.
- 32a (cc2f0eb, test tools only): the fight bots (Warden, three-phase Mu) and the fairness
  monitor moved from warden.test.ts and muPhase3.test.ts to tests/unit/bots.ts; the walk
  helpers and the T0 route's legs from t0run.test.ts, and the R8 item loop from
  r8run.test.ts, to tests/unit/route.ts. Proof the move changed nothing: Warden expert /
  average / novice 107.9 / 106.1 / 47.4 s, Mu bot 236.6 s, T0 route 561.0 s, before and
  after. New: builds for the sweep (needle-only; knight = Shield, Shell and Knight
  trinkets; rogue = Pin, Cloak, 3 trinkets; mix = Pin, Shell, Shaving, Watch Gear); the
  Mu bot takes a reaction delay on the suction tell and a heal switch (default as before).
- 32b (d9a63ef, game fix), found by the first sweep (geared builds lost to Mu, Needle won):
  - cause: world.ts set Mu's shove x with no room bound: at R7's right wall Mu stops at
    x 1825 (body to 1920 = the wall), and the shove put the dustball at 1932, out of the
    room; moveX clamped him to 1908 and the shove pushed him back each step. He could not
    walk out (Mu's side) or jump out (Mu's top platform over his head). Trace: 40 steps at
    x 1932, moveX -1, no movement.
  - cause: muFight.contact() hurt anything overlapping the body during a dash, whichever
    way it drove: Mu driving away (dir -1) hit him at its back, 4 wisps (trace: hit at
    t 3019, Mu state Dash, dir -1).
  - removed by: Player.clampToRoom (moveX's bound, now shared); the shove is clamped, and
    when it has no room on his side he is squeezed up onto Mu's top (safe, as before).
    The dash hurts only ahead of Mu's centre in its drive direction,
    CONFIG.mu.dashFrontOnly = true (studio fix, owner may veto; false = old hit).
  - proof: tests/unit/mu.test.ts "Mu at the wall (batch 32)" (2). Mutation: the old
    world.ts fails it (x 1932 > 1908); dashFrontOnly false fails the back test. With both
    fixes reverted, 9 of 18 sweep tests fail.
  - The phase 3 bot changed with it: 236.6 s -> 243.5 s, 0 deaths (game changed on
    purpose).
- 32c (a669b3a): tests/unit/t1run.test.ts, the whole T1 walked (walker cannot be hurt):
  T0 route to the hub's upper floor, R4 door, crawl, Warden (average bot), Pin, crack into
  R8, the four Rogue pieces, back through the crack, R4 door, Mu's door, three-phase Mu
  (bot with the Rogue set and Pin in hand), the ending, the hub. Order R4 before Mu
  (studio assumption about a first clear); caches left, as on the T0 route.
  - 1020.7 s: T0 to upper floor 465.9, hub to Warden 71.5, Warden 106.5, Pin and R4 to R8
    66.8, R8 loop 41.6, R8 to Mu 74.9, Mu 118.2, ending 75.3. (T0 route 561.0 s.)
  - Bot time, not a player's. The GDD gives T1 no length target (T0 15-20 min, T3 60-80).
    Guess: T1 adds 460 s of walker time (+82% over T0); if a player's T0 lands in 15-20
    min, T1 by the same ratio is about 27-36 min. Unknown until a player plays it.
- 32c: tests/unit/t1sweep.test.ts. Builds x skills (expert 0.15 s, average 0.28 s,
  novice 0.36 s reaction), from the arena door, up to 5 tries (a death restarts the
  fight, as a player at the nest would). Warden: needle-only and knight only (the Pin and
  Rogue pieces come after it). Mu: all four builds; every level heals against Mu (a Mu
  fight always takes hits); only the reaction varies. The bots only slash, jump, fold and
  heal: no Shield charge, step-through or Pin Flurry, no seeking Mu's back.
  - Warden: needle-only expert won 107.9 s 0 hits; average won 106.1 s 1 hit; novice
    lost 5 of 5 (237.0 s total, 15 hits). Knight expert won 83.3 s 0 hits; average won
    88.1 s 3 hits; novice won 84.2 s 3 hits.
  - Mu, three phases, all won on the first try: needle-only 229.3 / 244.4 / 235.7 s
    (16 / 21 / 21 hits); knight 153.4 s (3 hits) at every level; rogue 101.0 / 101.0 /
    99.7 s (2 hits); mix 101.0 / 101.0 / 99.7 s (2 hits). Shortest tell seen >= 0.4 s.
  - Gates (baseline, a profile that stops winning fails): Warden monitor clean, every
    profile wins but needle-only novice, experts take 0 hits; every Mu profile wins on
    try 1, tells >= 0.4 s.
  - Findings for the owner (no values changed): the Pin and the Rogue set overheat Mu
    2.4x faster than the Needle (GDD 9: about 5 min for a T0 first win); a 0.36 s
    reaction cannot beat the Warden with the Needle alone, the Knight set can; Mu's
    reaction spread is flat because its tells (0.7-0.9 s) outlast the slowest reaction.
- 32d (71fe8ad): the page's claude:search meta tag (open item from session 12).
- Local: npm run check exit 0: banned words, typecheck, hotcheck, unit 316/316 (317 shown
  in that run included a debug test, deleted, never committed), build, single file PASS.
- CI run 86 (71fe8ad), attempt 1: checks PASS (unit 316/316, e2e 31/31, secret scan,
  typecheck, hotcheck, single file 5327.2 kB). Perf: p95, worst, heap, fps pooled (stress
  0.95, mu 0.98, warden 0.98), fights played 6 of 6, real GPU PASS; sounds on in the fights
  FAIL 0 of 6 (sfx=0 in every sample, audio running); runner-cap control FAIL as always.
  Attempt 2 (same commit, perf job only): the same, sounds 0 of 6; fps pooled 1.08 / 1.01
  / 1.07. Runs 84 and 85 (c121a45) had sounds 6 of 6.
- Found reading the code (a fault whatever this failure's cause): warm() builds one sound
  preset per frame (43 presets) and, once its 3 s cap passes, play starts and buildStep()
  is never called again: the bank stays unbuilt and the game is silent for the session.
  At 13-28 fps with steps up to 49 ms (the hum) the build can outlast the cap; Linux CI at
  60 fps waits about 0.8 s (run 86: warm wait 812 ms). Removed by: Sfx.buildFor(budget)
  builds until done or the budget is spent (at least one step); the card spends
  CONFIG.audio.sfxWarmBudgetMs (12) a frame, and play keeps building with
  sfxPlayBudgetMs (4) a frame until the bank is done. Proof: tests/unit/sfx.test.ts
  "sound bank build (batch 32)" (2); unit 318/318.
- Not proven: that the cap caused run 86's 0 of 6 (it repeated on the same commit, while
  c121a45 passed twice). Measurement added in its own commit: the perf run logs the sound
  bank at boot and at the end (ready, warm wait, build ms, played, audio state).
- CI run 87 (ba71f87): checks FAIL: e2e "a narrator line survives the pause menu"
  (caption null while the menu is open; the same test failed once in run 75, cause not
  found then); unit 318/318, e2e 30/31; perf skipped (it waits on checks).
  - cause: ClipVoice.speak sent a line with no clip (the test line) straight to the
    browser voice without stopping the last clip. A clip whose line had ended on game time
    (clip + tail) while the audio clock lagged kept playing; its late onended called the
    speech queue's one shared end callback and ended the new line: caption gone.
  - removed by: every new line stops the last clip first (stopClip() before the fallback
    path).
  - proof: tests/unit/speech.test.ts "a late clip end never ends the next line (batch
    32)". Mutation: the old clipVoice.ts fails it (expected null to be 'mu.overheat').
  - Not proven: that this was run 87's (and run 75's) failure; the e2e run decides.
  - Not covered: the browser voice reuses one utterance per speaker, so a late end event
    from its last utterance could still end the next browser-voice line.
- CI run 88 (719951a, final code of batch 32): checks PASS (unit 319/319, e2e 31/31,
  single file 5327.5 kB); perf: p95, worst, heap, fps pooled (stress 0.99, mu 1.07, warden
  1.00), fights played 6 of 6, sounds on 6 of 6, real GPU PASS; sound bank at boot ready,
  warm wait 1598.8 ms; runner-cap control FAIL as always. Play page republished from
  719951a (index.html only), version 1797131372-87d1.

## Batch 33 (session 13, 2026-12-13): browser voice, R3 shelf test, T0 boss sweeps
- Owner: the "not blocked" list approved, plus a V studio logo and a title splash (batch 35).
- Browser voice. cause: one SpeechSynthesisUtterance per speaker was reused, so a late
  end or error event of the last line ended the next line (the open item from batch 32).
  removed by: a new utterance per line; the speech engine is cancelled first; only the live
  utterance's end or error ends the line. proof: tests/unit/speech.test.ts "browser voice:
  a late end never ends the next line (batch 33)"; mutation: the old file fails it
  (expected [0, 1] to equal [0, 0]).
- tests/unit/r3cache.test.ts: the R3 shelf cache is taken by climbing the climb wall 45
  steps and springing left (it bursts on touch in the air); a plain jump from the floor
  under the shelf never reaches it.
- tests/unit/t0sweep.test.ts, a bot that can be hurt: tests/unit/bots.ts hairFight, the
  batch 9/14 boss bot seeing the boss 0.15 / 0.28 / 0.36 s late, jumping a roll from the
  tell it saw (a learned rhythm: jumps when, by what it saw, the roll lands within 10
  steps); every level heals; up to 5 tries.
  - Elite: needle-only won 42.6 / 45.6 / 52.6 s (6 / 7 / 8 hits); knight 24.4 / 26.2 /
    26.3 s (4 hits). Matriarch, needle-only: expert won 92.5 s (18 hits); average and
    novice lost 5 of 5. Gate: profiles that win now must keep winning.
  - Not swept: the Matriarch with the Lens (this bot fights at melee range).
  - Finding (owner's call, looks): a plain jump never clears a phase-1 Matriarch roll
    (radius 40, 80 px tall; the jump peaks at 91 px). Jump plus drift clears it only when
    the jump starts in a 5-step window (0.08 s). Measured windows: radius 36 18 steps
    (0.30 s), radius 34 (the Elite's size) 25 steps (0.42 s); a slower roll makes it
    worse (5.5: 2 steps, 5.0: 1 step). No value changed.
- Local: npm run check exit 0, unit 331/331.

## Batch 34 (session 13, 2026-12-13): the sounds that had none
- Six tonal presets (studio proposals, CONFIG.sfx): moteTick (mote picked up; was the
  footstep), crackSqueeze (a pellet entering a crack), larvaWind (a moth larva's wind-up,
  with the small tell; the Warden keeps the big tell only), hairWhirr (a rolling hairball,
  again every CONFIG.audio.rollWhirrS 0.25 s while it rolls, placed by distance, repeat gap
  0.12 s), stepRush (the step-through; was the felt jump), flurryStab (each Pin Flurry stab;
  was the felt slash). larvaWind and hairWhirr join the 1-4 kHz rule (gameplay-critical);
  hairWhirr's high layer raised from 0.35 to 0.5 to meet it (measured 9.3% first).
- tests/unit/sfx34.test.ts (5): each sound heard at its moment and count (a 60-step roll
  whirrs 4 times; 1 squeeze per crack; one larvaWind per larva wind-up; 1 stepRush and
  CONFIG.rogue.flurryStabs flurryStabs per flurry). Mutation: with the old player, world,
  warden and hairballs files, 5 of 5 fail.
- Local: npm run check exit 0, unit 344/344, page 5328.6 kB.

## Batch 37 (session 13, 2026-12-13): narrator sequences for the boss fights, the heal and the Remnant
- Owner (11:26): "33: browser-voice fix, 37: narrator sequences, with Edwin clips". Read as:
  do these two now; the logo, title screen and pause map wait (batch 34 was already
  committed and ships with this one).
- Four new documentary sequences (decision 146), setup / tension / payoff, 3 variants each,
  36 lines (proposals, marked P in the script):
  - beast (Elite, Matriarch, Warden) and machine (Mu): setup once the fight has run
    CONFIG.narration.seqBossSetupS (10 s) at a calm moment; tension when he is down to
    seqLowWisps (8); payoff when he heals after that; the fight ending ends it.
  - heal (outside boss fights): setup when low with Dust to spend; tension when still low
    and not healing seqHealTenseS (3 s) after it (the gathering itself, about 1 s, is
    shorter than any line); payoff when a heal completes (setup then payoff when he heals
    at once); healthy again or out of Dust ends it.
  - Remnant: setup when it is within seqRemnantSeePx (520) in his room; tension within
    seqRemnantClosePx (220); payoff when he breaks it; out of sight or lost ends it.
  - Sequences still yield to scene lines and tutorials, and wait through attack tells.
- Voice: 36 clips, Edwin take K, best of 8 seeds, 32 kbps (scripts/voice/narrator_clips.py
  --take K --seeds 8 --kbps 32 --only ...); 254 clips in all; index.json +36 and
  manifest.json +288 lines, additions only: no approved clip changed. +724 kB of MP3s.
- Tests: tests/unit/narration.test.ts "narrator sequences (batch 37)" (5): heal setup /
  tension / payoff and setup / payoff; Remnant; the Elite fight (and no heal sequence in a
  fight); Mu. Mutation: the old narration.ts fails 5 of 5.
- Local: npm run check exit 0, unit 349/349, page 6210.9 kB (+882 kB; the clips). Watch:
  the handoff's 7.8 MB was measured slow; next voice batch should weigh moving clips to
  files beside the page.
- CI run 89 attempt 2 (ebcb5a0, perf job only, the noise control): fps pooled stress 1.02,
  mu 0.93 FAIL, warden 1.02; attempt 1 had mu 0.99, warden 0.93 FAIL. Same code: the
  pooled fps gate swings 0.93-1.07 on this runner; the failing scene moved. Not loosened;
  owner call (HANDOFF-session13).
- CI run 90 (eb48c21, batches 34 and 37): checks PASS (unit 349/349, e2e 31/31, single file
  6210.9 kB); perf: p95, worst, heap, fps pooled (stress 0.98, mu 1.01, warden 1.02), fights
  played 6 of 6, sounds on 6 of 6, real GPU PASS; runner-cap control FAIL as always. Play page
  republished from eb48c21, version 1797134408-4bf2.

## T2 and T3 (owner, 2026-12-13 12:13: "do up T2 onward")
Plan, design proposals and premortem: claude/T2-T3-Plan.md (project). Batches 38-46 T2,
47-52 T3; box prototypes, one scope each.

## Batch 38 (session 13, 2026-12-13): Draft Dash
- Gain.Dash (index 24, save key "dash"; old saves load it as 0). CONFIG.dash (proposals): on;
  speed 11 px per step for 0.25 s (about 165 px); untouchable 0.08 s at its start; resetOnHit.
- Input (proposal): Jump pressed again in the air dashes, straight, toward the stick or
  facing, gravity off for its length; holding Jump after it drifts as before. Not on a
  wall-jump (stepCling takes the press first), not in coyote time (the press jumps), not as
  a pellet or in a slam. One per airtime; given back at the top of the jump step on the
  ground or a wall, and by a melee hit in the air (GDD 7 proposal). Sound airDash (tonal).
- Found by the tests (fixed before commit): the give-back sat after the jump code, which had
  already cleared onGround, so a jump on the first step after landing (a buffered jump) never
  got the dash back. Moved to the top of stepJump.
- Dev room #dash (?room=dash; id 9, never saved): a 560 px chasm whose floor is 50 px lower
  (a miss only drops him), a nest, a mite on the far side. Hook dashTest(); state().dash.
- tests/unit/dash.test.ts (7): a jump and drift fall in, a dash at the top crosses; once per
  airtime, landing gives it back; straight and fast with i-frames; a wall-jump never dashes
  and a cling gives it back; coyote time jumps; a melee hit gives it back; not owned or off,
  none. e2e "dash" (Space in the air dashes once; landing gives it back).
- Not yet: the Prism gives it in play (batch 41); art for the dash (box prototype); a
  narrator line and tutorial (voice batch).
- Local: npm run check exit 0, unit 357/357.

## Batch 39 (session 13, 2026-12-13): the Silverfish
- src/game/silverfish.ts (fixed pool of CONFIG.silverfish.pool 12), box prototype; rooms
  list them in RoomDef.silverfish (optional; T2 rooms). CONFIG.silverfish (proposals).
- Behaviour (proposals): wanders the floor; sees only ahead of its head: when he is ahead,
  within 320 px and level within 24 px, it flattens and draws back for 0.5 s (tell pose on
  its body, then the short flash; decision 137), then lunges 11 px per step for 0.33 s
  (about 220 px; stops at walls and floor ends), then rests 0.9 s. A lunge hits 4w,
  touching it otherwise 2w (chip, as a mite). Its armoured head shrugs off hits from the
  front (a puff, no Dust) unless it is resting after a lunge; from behind hits land (GDD 8
  counter: drift over the lunge and slash its back). 3 hits, 3 motes. Rogue crits from
  behind apply. Sounds: tellSmall, fishLunge (new, 1-4 kHz).
- Found by the fairness bot (fixed before commit): a fish that noticed him behind it turned
  to face him for its tell, so a dustball closing in on its back was suddenly touching its
  front (2 chip hits on the expert bot). It now sees only ahead.
- tests/unit/silverfish.test.ts (6): tell at least 0.4 s and a lunge of more than 180 px;
  not level, no tell; behind it, no tell; head shrugs off front hits, back and rest take
  them; lunge 4w and touch 2w; expert bot (sees the tell 0.15 s late, jumps and drifts over,
  slashes the back) kills three in 25.1 s, never hit. Mutation: seeing behind fails the
  sight test.
- Narrator quiet and the speech tell include Silverfish tells.
- Not yet: placed in a real room (batch 40, R6); felt art; narrator lines (voice batch).
- Local: npm run check exit 0, unit 364/364.

## Batch 40 (session 13, 2026-12-13): R5 Bookshelf Peak and R6 Desktop Canyon (box prototypes)
- RoomId R5 = 6, R6 = 7 (ROOMS is indexed by id, so real rooms stay 0..11 without gaps); the
  dev test rooms move to ids 101-103 (never saved; doc layer skips ids outside its table).
- R5 (2 screens): in from a gap behind R1's canopy (door on the canopy, wall-jump only;
  R1 → R5, GDD 7); book tops at 70 px steps; a shaft: the left upright hangs 50 px clear of
  the floor (walk in under it), the right upright's face is climbed by wall-jump to the top
  shelf (y 120); the shelf runs to a gap in the back panel into R6. Nest at the foot. Mites
  on the books, a hairball on the far floor.
- R6 (3 screens): in from R5; two canyons (240 and 260 px), each crossed by a running jump
  and a drift with no dash (GDD 7: no dash needed before the Prism); their floors are 50 px
  lower (a miss only drops him, decision 142); a ruler step; two sunlight pools (sunbeams,
  the heat patches); three Silverfish; a nest before the Prism's arena (batch 41); the
  shortcut drop home at the far end (R6 → hub floor x 900, one way).
- Doc: stamps and chapter tables to 12 rooms; chapters VI Bookshelf Peak and VII The Desktop
  Canyon (texts proposals). Music (proposals): R5 'den', R6 'thicket' with 'tangle' in danger.
- tests/unit/r5r6run.test.ts (4): the walked route R1 canopy → R5 → shaft → R6 → canyons →
  hub; without wall-jump neither the canopy nor the top shelf is reached; each canyon by a
  jump and a drift, no dash; real rooms (ROOMS by id, nest, cue, chapter). e2e "r5 r6".
- Not yet: the Prism (batch 41), R5 → R10 and R6 ↔ R9 doors (batches 43-44), room narrator
  lines (voice batch), felt art (samples first).
- Local: npm run check exit 0, unit 368/368.

## Batch 41 (session 13, 2026-12-13): the Sunbeam Prism (R6 boss), box prototype
- src/game/prism.ts; CONFIG.prism (proposals); Gain.PrismDone (index 25, save key
  "prismDone"); RoomDef.prismX / prismExitSolid / prismExitX (R6). R6: solid 6 the gate,
  solid 7 the arena's far wall (opens when it shatters; the shortcut home lies beyond).
- The fight: walking 120 px past the gate starts it and shuts the gate. Moves alternate,
  every third a Split. Sweep: tell 0.6 s (its top tilts toward him), then its beam's hot spot
  runs along the floor from it to the wall on his side at 7 px per step (hurts 4w on the
  floor only: jump or drift over it). Split: tell 0.7 s (it rises on its base), then 3 beams
  for 0.5 s centred where he stood at the tell's start, 150 px apart (a gap between them).
  Rest 1.4 s between moves (the punish window). Phase 2 at half (speed 1.25x, cap 1.4x):
  5 beams, and the sweep comes back. A closing glint ends each tell; colour only there.
  60 hits; no health bar, it cracks (a line per 3 hits). Sounds: tellBig, prismBeam (new).
- Shattered: both gates open, Gain.PrismDone and Gain.Dash at once, card "Draft Dash · Jump
  again in the air". Remnant outside the gate. Music: the boss cue; narrator: the beast
  sequence; speech: tells quiet the narrator.
- Found and fixed: the far wall's shut x was read back from room.solids, which a win moves
  to the open position, so a second run in the same page (New game) found the arena's
  right edge at -10000. Now from the room definition (prismExitX). Test: a win, then a new
  run in the same page, finds the arena whole; mutation (old read) fails 4 tests.
- R6 layout fix: canyon 2 moved to 1520-1780 so the checkpoint nest (arena - 160) and the
  arena (R6W - 860) stand on the flat; Silverfish at 450, 1250, 1450.
- Prism bot (tests/unit/bots.ts prismFight): expert, average and novice all win in about
  48 s with 0 hits (30 hits: 26 s, raised to 60). Its skill spread is flat: it reads the
  hot spot's position, so only the Split tell is delayed. tests/unit/prism.test.ts (9).
  The R5/R6 route now beats the Prism and takes the shortcut home. e2e "prism".
- Not yet: the Copper Wire laid down (batch 42), felt art, narrator lines.
- Local: npm run check exit 0, unit 378/378.
- CI run 91 (7ed5e32, batch 38): checks PASS (unit 357/357, e2e 32/32); perf: p95, worst,
  heap, fps pooled (stress 1.00, mu 0.99, warden 1.01), fights 6 of 6, sounds 6 of 6, real
  GPU PASS; runner-cap control FAIL as always.

## Batch 42 (session 13, 2026-12-13): the Static Mage set
- Gains 26-30 (save keys wire, robe, battery, balloon, rubber); items 8-11 (Robe armor,
  Battery, Balloon, Rubber trinkets; Way.Mage = 2; old saves' worn bits keep their items,
  new bits read 0); Weapon.Wire = 4 (in the nest swap cycle once owned). CONFIG.mage, all
  proposals.
- Copper Wire: the Needle's combo, plus a spark forward on each swing (bolt kind 3, 10 px per
  step for 0.25 s, about 150 px; a projectile hit, 4 Dust, GDD 6). Ability: vertical blink
  110 px (Rubber Band 1.4x), stops under a solid in the way, resets the fall, 0.1 s
  i-frames, 0.6 s wait. Sounds blinkZip, arcCrackle (new).
- Wool-sock Robe: a barrier (ring round his core) soaks one hit after evasion (resolve
  order, GDD 4); a full Static meter recharges a spent barrier and is spent doing it.
- Trinkets: Capacitor Battery (Static 1.5x), Balloon Scrap (drift falls 0.7x), Rubber Band
  (blink 1.4x). 2-piece: Static 2x (multiplies with the Battery). Not done: "the pounce
  chains once more" (the other half of the 2-piece).
- Chain arc (all 5 pieces): Ability held 0.3 s with the Wire and a full meter spends it; up
  to 4 enemies within 220 px take 2 needle-hits each (mites, Silverfish from any side,
  hairballs, the Prism, Mu: the Mage counter).
- The Prism lays down the Wire where it shattered; walked into: owned and in hand. A save
  after the shatter without the Wire finds it lying there again.
- Found by the tests (fixed before commit): the arc counted targets by the hit helpers'
  return value, which reports bolt hits only, so it never stopped at 4; then a target it
  killed went back to its pool with its hit id cleared. Now: hit id or a kill.
- Dev room #mage (?room=mage, id 104). tests/unit/mage.test.ts (8); mutation: no barrier,
  1 fails. rogue.test's old-save mask check now expects every later item bit 0. e2e "mage".
- Local: npm run check exit 0, unit 388/388.

## Batch 43 (session 13, 2026-12-13): R9 Cable Nest and static sparks
- RoomId R9 = 8 (3 screens). In from R6's flat behind the desk (door at x 990, before the
  Prism; R6 ↔ R9, GDD 7). Cables step up 70 px at a time to a high cable at y 270; from it
  two 560 px gaps to the next high cables that only Draft Dash crosses (jump and drift at
  the same height reach about 475 px). Items (the Mage set, GDD 7): the Wool-sock Robe on
  the first far cable; the Capacitor Battery and the Balloon Scrap on the second; the
  Rubber Band on the floor at the far end. Mites, two Silverfish, a nest by the door.
- Static sparks (TrapKind.Spark = 2, Cause.Spark = 8; CONFIG.traps spark*, proposals): a
  frayed wire end on the floor; rest 1.6 s, tell 0.6 s (its tip glows and quivers, on its
  body), sparks 0.5 s (arcs up 60 px within 26 px: the attack itself), costing a hazard
  hit (4w true damage and a reset to safe ground, GDD 4). Tell sound tellSmall; sparking
  arcCrackle. Three on R9's floor. Narration treats a spark death as a small death.
- Doc: chapter VIII The Cable Nest (proposal); music 'underbed', danger 'tangle' (proposals).
- tests/unit/r9run.test.ts (4): R6 → R9 → up the cables → two dashes → Robe, Battery,
  Balloon → Rubber Band → back to R6; without the dash the first gap is short; a spark
  tells at least 0.4 s and catches only while sparking; real room. e2e "r9".
- Not yet: R9 → R12 (T3); felt art; narrator lines.
- Local: npm run check exit 0, unit 392/392.

## Batch 44 (2026-12-13): R10 Window Sill and the Lens Archer's T2 pieces
- R5 change: the top shelf now ends at 1300 (R5_SHELF_END); the gap into R6 moved with it
  (R6's back door lands at R5_SHELF_END - 55). A window ledge (R5_LEDGE_X 1600, 120 wide,
  60 px above the shelf, 300 px past its end, 200 px from the wall) holds the window to R10.
  Proof (archer.test.ts): from the shelf's end a jump and drift lands back below the shelf;
  a jump plus Draft Dash lands on the ledge.
- R10 Window Sill (id 9, 2 screens, proposal): two floor sunbeams, a curtain and window
  frame both hanging 50 px off the floor make a chimney (as R5's shaft) up to a high sill.
  Items: Chrome Spoon in the first sunbeam, Foil Wrapper on the sill, Glow-star Sticker in
  the dark far corner. Mites, one Silverfish, a nest. Doc chapter IX, music 'home' (proposals).
- Glass-bead Goggles lie in the Prism's arena in R6 (R6W - 260), so they come with the win.
- Archer effects (CONFIG.archer, proposals): Goggles' ward ignores the first projectile hit
  per room (darts, Mu's grit; shotHit); Goggles and Foil each halve the sun's drain; 2
  pieces: pips charge twice as fast; Spoon: a bolt glances back off its first solid; Glow-
  star: one pip regrows every 8 s out of the sun; 5 pieces: Focus beam (hold Ability 0.3 s,
  a pip: a 360 px beam at core height, 3 hits on all it crosses).
- Input change, 5-piece Archer only: the backflip shot now fires on a short release of
  Ability (it fired on the press), so a hold can become the beam. Without the full set the
  press still fires at once. Owner call if the release delay feels late.
- tests/unit/archer.test.ts (7) and r5r6run updated to the moved door; e2e "r10".
  Mutation: ward, Spoon bounce and drain factor turned off → 3 of 7 fail.
- Local: npm run check exit 0, unit 401/401.

## Batch 45 (2026-12-13): Mu phase 4, Purge Overdrive / Spot Clean
- Draft Dash owned adds the last phase (GDD 9; muPhases + 1, muSpotPhase). With Cling,
  Compress and Dash the fight has 4 phases: Sweep, Edge Clean, Max Suction, Spot Clean.
  Without the dash nothing changes (test: phases 3, spotPhase 99).
- Spot Clean (CONFIG.mu spot*, proposals; switch spotOn): every fourth move in phase 4.
  Tell 0.8 s on its body (brushes lift, turret slit spins 4x, lens red, the tell chime;
  no rock back, so it reads apart from the dash). Then it spins in place and throws 3 rings,
  1.0 s apart, each after a 0.5 s brush flare (its own tell). A ring runs out both ways
  along the floor at 5 px/step, 150 px tall (above a jump), 20 px thick; 3 wisps, a
  projectile hit (the Goggles' ward takes one). Its spinning top hurts while it throws.
  Answers: jump and Draft Dash into the ring (the dash's 0.08 s untouchable start crosses
  it), or cling higher than 150 px on a wall.
- Mu line 'mu.spot' "Spot clean. Purge overdrive." (proposal; browser voice, chime).
  No narrator line yet (needs a clip; voice batch).
- Dev: #mu4 link and perfFight('mu4') (the #mu3 gains plus Draft Dash); hook muToPhase(n);
  state().fight.muSpots. The perf runs still use 'mu' (3 phases) until batch 46 measures.
- tests/unit/muPhase4.test.ts (4). Bot (muFight3, test side): a ring coming → jump at
  80 px, dash into it at 46 px, then drift back off the next ring; keeps 170 px off Mu's
  sides while it spins. First runs found the bot landing in the next ring and standing
  where a ring starts; both were bot faults, fixed in the bot. Result (heal on):
  expert 320.6 s, 18 rings, 0 ring hits; average 349.5 s, 3 ring hits; novice 331.8 s,
  4 ring hits; all win, no deaths. Mutation: ring hits off, or a 3-step flare tell →
  2 of 4 fail. e2e "mu4" (runs on CI).
- Fight length: three-phase Mu 236.6 s (batch 32) → four-phase 320-350 s for the bots.
  Owner call with batch 46's T2 length.
- Local: npm run check exit 0, unit 405/405.

## Batch 46 (2026-12-13): T2 length and sweeps; two game fixes found by them
Game fixes (cause / removed by / proof):
- R5 soft lock. Cause: the shaft's right upright reached the floor (batch 40), so a fall
  from the top shelf's end, or a missed window ledge (batch 44 widened that drop), left him
  on the floor beyond it with no wall pair to climb. Removed by: it hangs 50 px clear of the
  floor like the left one. Proof: r5r6run "a fall from the top shelf's end ... walks back
  under the shaft"; mutation (old upright) fails it and the T2 route.
- Spot Clean's spinning top hurt any time his feet were above its top height over its width,
  jumping beside or over it included (batch 45). Found by the sweep: the Knight's phase-4
  hits were 8 of "Spot 3w". Removed by: only feet within spotTopPx (4) of the top count.
  Proof: muPhase4 "the spinning top hurts only when his feet are on it"; mutation fails it.
- Tried and taken out: rings growing from 40 px to full height (to make a ring thrown
  beside him jumpable). Measured worse for every bot build (needle lost more); reverted.
Test tools (same commit; the route lengths below changed because of the first one):
- Walker dead zone: walkTo stopped moving within 8 px but counted arrival within 6, so a stop
  6-8 px short stood still until its 60 s cap. Fixed (stops at 6). Batch 32's route lengths
  carried these stalls: T0 561.0 → 472.2 s, T1 1020.7 → 762.7 s (splits that moved: hub to
  Warden 71.5 → 14.3, R8 to Mu 74.9 → 17.2, ending 75.3 → 17.4, T0 part 465.9 → 379.6).
- Trap guard: the static spark (batch 43) was treated as a tape snap and waited beside it for
  ever (the R9 test had cleared its traps). Now crosses early in its rest.
- tests/unit/routeT2.ts: the T2 segments, shared by the room tests (moved from r5r6run,
  r9run, archer tests) and the route; t1Rooms moved from t1run into route.ts. The canopy
  segment clears the mites within 300 px of its foot (they bump the walker off the wall).
- Bots: Mage and Archer builds; muFight3 fights with the Lens from 200 px (it fought in melee:
  the Lens lost the three-phase Mu); ring handling: jump and dash into a ring at 80/46 px,
  drift back off the next after the dash, keep 170 px off Mu while it spins, and jump as a
  ring leaves when within 50 px of its side.
T2 length (t2run.test.ts, walker unhurt, average bots): 863.4 s. Splits: T0 part 379.6,
  T1 rooms 230.2, hub to R5 27.0, shaft to R6 8.6, Prism and Goggles 29.1, R9 37.2, ledge and
  R10 27.3, back to R6 and home 20.4, crack to Mu 7.6, Mu (4 phases) 78.5, ending 17.8.
  Guess: T2/T0 walker time 1.83; if a player's T0 is 15-20 min, T2 about 27-37 min.
Sweeps (t2sweep.test.ts): one run per profile flipped between win and loss with any small
  bot change, so each profile now runs 5 starts 7 steps apart, one attempt each.
  - Prism: 60 of 60 wins, 0 hits; 18.5-48.0 s (the proposal said about 2 minutes).
  - Mu four phases, wins of 5 (expert/average/novice): needle 2/1/0, knight 2/2/3, rogue
    4/3/3, mix 4/4/3, mage 3/3/3, archer 2/3/2; 47 of 90. Same method on the three-phase Mu:
    72 of 90 (needle 3/3/3, knight 4/4/4, rogue 4/4/4, mix 4/4/4, mage 4/4/4, archer 5/5/5).
    So batch 32's "every profile wins its first try" was one sample. Phase 4 costs about 25
    points of win rate and 50-100 s. Reaction speed changes little (bots read positions).
  - Baselines written; a change either way fails the sweep.
- muPhase4 bot test narrowed to the expert from the standard start (wins, 0 ring hits); the
  three-skill claim rested on one run each.
- Run 93 (f10c792): checks pass (unit 392/392, e2e 36/36). Perf: GATE FAIL mu fps 0.93
  pooled (r1 0.86, r2 0.95, r3 0.99); Warden 0.99, stress 0.99; p95, worst, heap, fights,
  sounds PASS; runner-cap control FAIL as always. Not explained; the fps-gate owner call.
- Local: npm run check exit 0, unit 418/418.

## Batch 47 (2026-12-13, T3): the Static Flea
- src/game/flea.ts (CONFIG.flea, proposals): sits; in sight (360 across, 160 up or down) it
  faces him; closer than 130 px it hops back first. Tell 0.5 s on its body (crouches, a glow
  band at its legs brightening, a flash at the end; tellSmall cue). Then a spark orb in an
  arc toward him (speed by distance, 2.5-5 px/step), bouncing up to 3 times along floors,
  turning at walls, fading after 3.5 s; 3 wisps, a projectile hit (Goggles' ward, Cause
  Spark). A slash or a bolt pops an orb. 2 needle hits kill a flea (no armour); touching
  it is a chip hit (2). Pools: 10 fleas, 12 orbs. Rest 1.4 s after a shot.
- RoomDef.fleas (x, y pairs). Dev: #flea test room (id 105, three fleas), hook fleaTest(),
  state().world fleas / fleaShots / orbsPopped. The narrator's tell-quiet flag includes it.
- Not yet: the Chain arc does not reach fleas; fleas placed in T3 rooms (batches 49-50).
- tests/unit/flea.test.ts (8): tell at least 0.4 s; hop back; orb bounces then fades; an orb
  hits a standing player for 3, a slash pops it; bots clear three fleas: expert 7.4 s,
  average 7.5 s, novice 7.6 s, 0 hits, 3 shots, all popped; mutation (0.2 s tell) caught.
  e2e "flea" (CI).
- Local: npm run check exit 0, unit 426/426, page 6244.3 kB.

## Batch 48 (2026-12-13, T3): the Roach Sentinel
- src/game/roach.ts (CONFIG.roach, proposals): patrols the floor, sees ahead (300 px, level
  within 40). Its shell turns hits from the front (a puff, no Dust) except while it rests
  after a slam or staggers; its back always takes them. Behind it within 160 px it turns
  slowly (0.6 s, the window on its back). Ahead and near: tell 0.7 s on its body (rears up
  to 1.5x, wings spread, a flash at the end; tellBig cue), then a slam (0.45 s): a standard
  strike (4 wisps) within 40 px of its face in its first 6 steps, and a gust 280 px ahead and
  120 px up that shoves him 5 px/step along its facing (times his knock factor; never into a
  solid; a pellet holds). Rest 1.0 s. 6 needle hits. Pool 6; spawnAt() ready for batch 51.
- New sound roachSlam (low thud plus a 1-4 kHz gust hiss, proposal). Room field roaches.
- Dev: #roach test room (id 106, two roaches, a brick bed behind the meeting point), hook
  roachTest(), state().world roaches / roachSlams. Tell-quiet flag includes it.
- Finding while testing: after a gust he lands about 230 px off, so the 1.0 s rest is not
  reachable face on; the way in is its back (jump it, 27 px reared). Owner call if the rest
  should be a front window too.
- tests/unit/roach.test.ts (8): tell at least 0.4 s then the strike (4); gust shoves him more
  than 0.8 x 5 x 27 px, a pellet 0; shell and back; the slow turn; bots (vault, slash its
  back): expert 5.2 s, average 5.3 s, novice 5.3 s, 0 hits; mutation (0.2 s tell) caught.
  e2e "roach" (CI).
- Run 94 (7095e78): checks PASS (unit 418/418, e2e 38/38); perf running.
- Local: npm run check exit 0, unit 435/435, page 6250.1 kB.

## Batch 49 (2026-12-13, T3): R11 Toy Box
- R1: the toy box lid (R1_LID_X 2480, 120 wide, 210 px up), 60 px above the cache ledge and
  300 px past its end: only Draft Dash reaches it. Its keyhole is a crack (DOOR_CRACK): a
  pellet goes in (R1 → R11). Proof (toybox.test.ts): jump and drift from the ledge's end
  lands below it, jump plus dash lands on it; the keyhole ignores Up, takes a pellet.
- R11 Toy Box (id 10, 2 screens, proposal): toy blocks a jump high (60-70 px) between two brick
  beds (160 and 200 px, jumped); a Static Flea nest (4 fleas, three on blocks); a tall block
  against the back wall with a hanging toy shelf 120 px in front of it, 50 px off the floor:
  a wall-jump chimney to its top and the room's Dust cache (new gain CacheR11, 35). Out by a
  crack at the floor's start onto the lid. Nest inside the keyhole. Doc chapter X, music
  'tangle' (proposals).
- Layout errors found by the walker test and fixed before commit: a 100 px block (a jump
  rises about 90) and a chimney that could not be reached from the floor.
- No armor or trinket here: all 16 already have spots (Knight R1, Rogue R8, Mage R9, Archer
  R6 and R10). GDD 7's "last set pieces" for R11 has nothing left to hold; owner call.
- tests/unit/toybox.test.ts (4); e2e "r11" (CI).
- Local: npm run check exit 0, unit 439/439, page 6251.0 kB.

## Batch 50 (2026-12-13, T3): R12 Wastebasket
- R9: a slot in the floor near its far end (R9_SLOT_X = R9W - 340, a crack): a pellet drops
  through (R9 → R12, GDD 7). Proof (wastebasket.test.ts): Up does nothing; a pellet drops in
  and lands on the paper.
- R12 Wastebasket (id 11, 2 screens, proposal): crumpled paper balls a jump high; two Roach
  Sentinels and two mites on the floor; a heavy paper fold at the far end hangs to CRACK_H
  above the floor with the room's Dust cache under it (new gain CacheR12, 36), a pellet's
  only; standing he cannot pass it. Out by a crumpled column hanging 50 px off the floor,
  140 px from the wall: a wall-jump chimney to a ledge on its top and a door over the rim
  back to R9 beside the slot. Nest at 640. Doc chapter XI, music 'underbed' (proposals).
- tests/unit/wastebasket.test.ts (4); e2e "r12" (CI).
- Local: npm run check exit 0, unit 443/443.

## Batch 51 (2026-12-13, T3): Roach Sentinels in the Mu fight (switched off for the owner)
- GDD 9 "Roach Sentinels join in T3". T3 adds no ability, so (proposal) they join from phase
  4: each dock pause sends one out beside the dock toward him (mu.sentinels), at most
  CONFIG.mu.roachMax (2) alive, all gone when Mu overheats. Mu line "Deploying sentinels."
  (proposal, chimeDetect).
- Measured with the sweep method (90 single attempts, 5 starts per profile): none 47, one at
  most 30, two at most 28. Needle-only and Archer go to 0 of 15 with any. The bots handle
  sentinels crudely (back off from a rearing one, slash an open back or a rest), so this
  overstates it for players, but the step is large: switched off (roachOn false) until the
  owner chooses off / 1 / 2. Sweep baselines unchanged with it off (47 of 90 reproduced).
- Bots: muFight3 knows sentinels (test side).
- Items: all 16 armors and trinkets already have spots (batch 49 note); nothing to add.
- tests: muPhase4 "from phase 4 a dock pause sends a Roach Sentinel ..." (switch forced on),
  "switched off ... no sentinel comes".
- Local: npm run check exit 0, unit 445/445.

## Batch 52 (2026-12-13, T3): T3 length and sweeps
- tests/unit/routeT3.ts and t3run.test.ts: the whole T3 walked. T2's route plus R12 (from R9's
  slot) and R11 (back to R1 from the hub; up the block, the cache ledge, the dash to the lid).
  972.1 s walker time. Splits: T0 part 379.6, Warden 14.3+103.8, Pin/R4/R8 70.5, R8 loop
  41.6, to R6 and the Prism 64.7, R9 and R12 89.3, R10 and home 47.7, R11 58.5, Mu (4 phases,
  sentinels off) 84.2, ending 17.8.
  Guess: T3/T0 walker time 2.06; if a player's T0 is 15-20 min, T3 is about 31-41 min,
  short of the owner's 60-80 min target. Unknown until a player plays it. Owner call.
- Test-tool fixes found by the route: the trap guard compared x only, so a walker on R1's cache
  ledge waited for ever on the tape snap below it; it now ignores floor traps when he stands
  more than 40 px up. T0/T1/T2 routes unchanged (472.2, 762.7, 863.4 s). The R1 segment clears
  the mites within 400 px of the ledge (they bump the walker off it).
- tests/unit/t3sweep.test.ts: every build x three skills x 5 starts against the new enemies.
  Flea nest (R11's four fleas, flat floor): 90 of 90 clears, 7.5-9.5 s, 0-5 hits. R12's two
  sentinels: knight and mage 15/15; needle, rogue, mix, archer 10/15 (expert 0/5, average and
  novice 5/5); clears take 90-120 s of 120. The expert losing where slower bots win is a bot
  artifact (the roach bot among R12's paper), not a balance reading: open item.
  Bots moved: fleaBot and roachBot into bots.ts (numbers unchanged); roachBot hops obstacles.
- Run 94 (7095e78, batches 44-46): checks PASS (unit 418/418, e2e 38/38). Perf: mu4 PASS
  (fps 1.01 pooled, p95 <= 1.6 ms, worst <= 5.0 ms, heap flat, spots 2-6, no deaths), mu 0.99
  PASS, stress 1.04 PASS, Warden 0.93 FAIL (code untouched since batch 31), runner-cap control
  FAIL as always. The 0.93 moves between scenes on unchanged code (runs 89, 93, 94): owner call.
- Local: npm run check exit 0, unit 458/458, page 6252.3 kB.

## Batch 53 (2026-12-13): Mu's power cords, the full game as the way
- Owner (13:44-13:47): "i want full game"; "4 room should be at a difficulty high that low% can
  do it. refer to any game that have this sort of mechanism to skip"; "it should be a
  difficulty barely doable so that people play full game". Before this, a player could reach
  Mu after 4 of 12 rooms (hub, R1, R3, R7), and Mu was easiest that way (2 phases).
- Reference: Breath of the Wild. Calamity Ganon has 8,000 HP; each freed Divine Beast takes
  1/8 (4,000 with all four), and the unfreed beasts' bosses join the fight. Super Metroid's
  low% runs are the speedrun culture this targets.
- Built (all proposals, CONFIG.mu.cord*): four cords feed Mu's dock, in R4 (arena end, past the
  Warden), R6 (past the Prism, before the drop home), R9 (before the bin slot), R12 (between
  the sentinels). A slash cuts one (gains CordR4-CordR12, ids 37-40, appended). Mu's door in the
  hub shows four more plugs that drop when cut. Each uncut cord: Heat per phase +50%; dock
  pauses +4 s apart; Mu's pace +10% (dash, drive, rests, tells; 1.4x cap with none cut, tells
  never under 0.4 s); Dust gained in the fight -25% (none cut: no Dust, so no heals). Three or
  more uncut: the dash and edge brush are heavy hits (8 wisps), grit standard (4). R12's cord
  uncut: Roach Sentinels come out on each dock pause from phase 1, up to 3. All four cut is the
  full-game fight exactly as before (proof below).
- Rejected while tuning (rush probe, T0 kit, 0 cords): Mu in all four modes whatever he owns
  (CONFIG.mu.allModes, kept off): with no Compress or Draft Dash bots won 1 of 90 even with
  every cord cut (25-minute stalls in phase 4). Heat alone (2x-3.75x): bots healed through
  12-18 minute fights and still won 60-90%; length is not difficulty.
- Bot changes (tests/unit/bots.ts): the rush's answers (Spot Clean: climb the wall on its side
  by wall-jumps and hold above the rings; Max Suction: onto Mu's top when close); and Mu's dash
  is seen `react` steps after it starts (it was flat across skills, so expert, average and
  novice gave identical results). Re-measured baselines: T2 mu4 54 of 90 (was 47); T1 mu3
  Needle-only average and novice now lose 5 of 5 (time out). Same numbers with
  CONFIG.mu.cordsOn false, so these moved with the bot, not the game.
- tests/unit/rush.test.ts: T0 kit (Needle, Knight, Lens) x 3 skills x 20 starts against Mu with
  no cords cut: 16 of 180 wins (Needle 1/1/1, Knight 1/6/6, Lens 0/0/0), tells at least
  0.43 s; the same kit with all four cut 155 of 180. Knight average/novice beating the expert
  is a bot artifact (open). Ramp, T0 kit (probe): 1 cut 25-60%, 2-3 cut 50-100%.
- The expert skip (no wall-jump; decision 95 gives Mu 1 phase) against no cords: Needle bots
  won 19 of 60 (probe), easier than the rush's 2-phase fight. Owner call: keep the skip's
  1-phase reward, or give it the rush's fight.
- Full game: the T3 walker cuts all four on its route (R9's cord moved before the slot so the
  way to R12 passes it); t3run asserts it. Walker 960.2 s (Mu 72.0 s).
- Old saves: a save from before batch 53 has no cords cut, so its Mu fight is the rush's until
  the player cuts them (every cord stays reachable).
- Local: npm run check exit 0, unit 466/466, page 6254.5 kB.
- Run 96 (852a221): checks FAIL, 1 of 466: a rush sweep test passed the default 5 s time limit
  on the CI runner (the file takes about 5 s locally). Cause: rush.test.ts's sweeps had no time
  limit of their own / removed by: SWEEP_MS (180 s) on the two sweep tests / proof: next run.
- Run 97 (da3ddc2): checks PASS (unit 466/466, e2e 42/42); perf running when written.

## Batch 53c (2026-12-13): is the rush's 8.9% valid? A speedrunner search says no
- Owner (14:08): "look online search for speed runner on how they break the record. use bot to
  stimulate, does your 16 of 180 rush attempts (8.9%) valid".
- Runners exploit boss AI, tune one strategy over many attempts and pick the loadout. The
  8.9% came from one fixed bot strategy, so it measured that strategy, not the rush.
- Tool (test change only, game untouched): the Mu bot's numbers became strategy knobs
  (bots.ts Strat; STRAT0 = the old values, every baseline unchanged: rush, t1sweep, t2sweep,
  muPhase4 pass). tests/unit/runner.test.ts (RUNNER=1, skipped otherwise): random search over
  the knobs at expert reaction with heals, scored on 20 starts, the best 3 replayed on 60 fresh
  starts they were not chosen on.
- Results, rush (no cords), fresh starts: default strategy Needle 1/60, Knight 6/60, Lens
  0/60. 48 strategies per build: Knight best 17/60, Lens best 26/60. 150 strategies: Knight
  best 44/60 (73%), Lens best 27/60, Needle best 7/60.
- The Lens pattern (stand about 125 px off Mu's side, shoot, jump the dash from about 310 px)
  wins with 1-2 hits taken in about 190 s; its losses come in the first 20 s. More Heat
  (cordHeatK 0.75) or more sentinels (cordRoachMax 5) left it at 23-27/60: Mu cannot touch
  that pattern, so length and adds do not matter. Knight's best fell to 7-13/60 with more Heat.
- Conclusion: for a practised runner the rush is doable (about 40-70%), not barely. The weak
  point is Mu's T0 moveset against a fixed-range pattern, which may also exist in the full
  game. Owner call on the fix (the handoff lists the options).
- Run 97 (da3ddc2) perf: fps gates PASS (stress 0.99, mu 1.00, warden 1.08); p95 and heap PASS;
  worst-frame FAIL: r1 mu 33.3 ms (r2 2.0, r3 1.9). The perf "mu" scene starts with no cords
  cut since batch 53, so it now spawns Roach Sentinels in R7 (pace, heat 327). One long frame in
  the first sample only points at a first use (guess, not proven). Next batch, before any other:
  split perf scenes (full-game Mu, all cords cut; rush Mu, none cut), log frames over 25 ms with
  the 200 ms of events before, name the cause, then fix.

## Batch 54 (2026-12-13, measurement only): find run 97's 33.3 ms frame
- Owner (14:28): "when i say speed runner. i mean not to let them reach mu in 4 room easily."
  Read as: the barrier goes on reaching Mu (the door), with one hard skip left for runners.
  That is batch 55; rule 23 puts this perf batch first.
- Found: perf.mark() had no callers and onLongFrame fired only over 100 ms, so run 97's
  33.3 ms frame left no trace. Now: main.ts marks events each step (1 sentinel spawned, 2xx
  Mu's move changed to xx, 3 mite came, 4 sound played, 5 speech line started);
  CONFIG.perf.logFrameMs 25 logs frames over 25 ms with the marks of the 200 ms before
  (long= still counts frames over 100 ms); perf.spec prints them tagged by sample and window.
- Scenes: 'mu' and 'mu4' get all four cords cut again (the full-game fights, as before batch
  53); new heavy scene 'rush' (T0 kit, no cords: pace, heavy hits, sentinels from phase 1),
  held in its last phase (proof: 2 phases).
- Local: npm run check exit 0, unit 466/466 (+1 skipped: the runner tool), page 6255.2 kB.

## Batch 55 (2026-12-13): the way to Mu needs the full game; one hard skip
- Owner (14:28): "when i say speed runner. i mean not to let them reach mu in 4 room easily."
- Mu's dock door and the crack into R7 now need both cables AND all four power cords
  (CONFIG.skip.cordDoor). The cords still weaken Mu (batch 53), so a skipper meets Mu at full
  strength, as in Breath of the Wild.
- The one skip (replaces decision 95's single tall warm-air column, whose purpose, reaching
  the door without wall-jump, ended with the cord lock): the radiator's warm air is a chain
  of 7 thin columns (12 px wide, 75 px tall, 12 px overlap, centres alternating 70 px apart)
  up to a duct grille in the ceiling that leads into R7 beside its main door. Drift up one,
  wait at its top, hold toward the next and let go inside it. A miss drops him to the floor.
  Uses only jump and drift (a T0 dustball, with or without wall-jump). Values are proposals.
- tests/unit/skipRunner.ts and skip.test.ts: a planner finds, per hop, the timings that work
  and picks the safest; a runner plays it with Gaussian timing error on every press and
  release (sd in steps, 1 step = 16.7 ms) plus one correction tap 0.15 s after a miss. 300
  attempts per sd: sd 1 step 105 (35%), 1.5 steps 48 (16%), 2 steps 18 (6%), 3 steps 2
  (0.7%). Layouts tried: 6 columns 12 px 131/69/40/10; 7 columns 10 px 36/10/3/1; 6 columns
  10 px 50/24/5/2. Human timing sd per press is an assumption (top runner about 1-1.5 steps,
  typical player about 3), not measured here.
- Routes: T0, T1 and T2 kits cannot cut all four cords, so their walked routes reach Mu by
  the skip (the rush walked); the T3 route still uses the crack with all cords cut. Walker
  times: T0 1011.8 s (was 472.2; Mu at rush strength), T1 1485.6 s (Mu fight 832.6 s with 3
  cords uncut, walker unhurtable), T2 866.5 s, T3 960.2 s.
- Tests changed on purpose: rooms.test (door needs the cords; the old single-column skip test
  is now "the first column rises to its top"), r8run and sfx34 (the crack needs the cords).
- Local: npm run check exit 0, unit 469/469 (+1 skipped), page 6256.2 kB.

## Run 101 read; batch 56 (2026-12-13, measurement only): where a long frame's time goes
- Run 101 (accbf36): checks PASS (unit 469/469, e2e 42 passed). Perf: p95 PASS, worst PASS
  (highest 15.7 ms, r2 mu), heap PASS, fights 9 of 9, sounds 9 of 9, real GPU PASS. FAIL:
  warden fps 0.93 pooled (r1 0.96, r2 0.93, r3 0.91; stress 0.98, mu 1.00, mu4 1.05, rush
  1.00) and the blank-page control (22.4 fps, fails every run).
- Run 97's 33.3 ms frame (r1 mu, timed window) did not recur: no frame over 25 ms in any
  timed window of run 101. Its cause is not named.
- Long frames logged: boot 43.7 ms (no marks); r1 mu settle 142.9 ms after marks 200,4. The
  second is the first frame after the run's first jump into the world (reference and stress
  are arena scenes; marks 200 and 4 are raised by the first world step). r1 warden (first R4
  backdrop) and r2/r3 mu logged none. Guess, not proven: first-ever world step or draw
  (first draw of the sprite atlases, the finish layer and a new backdrop; or the first
  music/speech step in game mode). The log could not tell step from draw.
- Batch 56: the long-frame line now adds steps=, step= ms (world=, sound= for speech, music
  and UI tick), draw= ms and worldDraws= (1 = the first world draw). No game change.
- Local: npm run check exit 0, unit 469/469 (+1 skipped), page 6256.6 kB.
- Run 102 (5230819): checks FAIL, perf skipped. cause: "TestTimeoutError: Test timed out in
  5000ms" in tests/unit/t2run.test.ts (5151 ms on the runner, 2289 ms locally): the four
  walked-route tests ran under vitest's default 5 s wall-clock limit, and batch 55 made the
  walks longer / removed by: ROUTE_TEST_LIMIT_MS = 60000 (route.ts) on t0run, t1run, t2run
  and t3run; the walks stay capped in game steps, no assertion changed / proof: run 103.

## Run 103 read; batch 57 (2026-12-13): first world draw under the loading card
- Run 103 (dfe3582): checks PASS (unit 469/469, e2e 42 passed). Perf FAIL lines: worst
  (r2 mu 35.7 ms), warden fps 0.93 pooled (spread 0.82-1.04), blank-page control. PASS: p95,
  heap, fps stress 0.97 / mu 0.98 / mu4 0.99 / rush 1.00, fights 9 of 9, sounds 9 of 9, GPU.
- Long frame A: "r1 mu settle: 162.3ms after marks 200 | steps=3 step=5.6ms (world=0.4
  sound=4.0) draw=156.6ms worldDraws=1".
  cause: the first world draw of the page costs 156.6 ms and lands on the first frame of
  play in the world (run 101: 142.9 ms, same frame) / removed by: batch 57, warmDraw() at
  the end of the warm phase bakes the room's backdrop and draws the world and the cold open
  once under the loading card (CONFIG.perf.warmDraw) / proof: run 104, "PERFRUN warm draw
  under the card" line and the new gate "no frame over 25 ms after boot, settle windows
  included". Which layer of the draw costs it is not known (the R4 backdrop's first draw in
  r1 warden logged nothing, so not a new backdrop).
- Long frame B: "r2 mu on: 35.7ms after marks 202 | steps=3 step=34.8ms (world=34.7
  sound=0.0) draw=0.9ms worldDraws=2009". Same kind as run 97 (33.3 ms, r1 mu): inside
  world.step, within 200 ms of Mu going Idle, in the three-phase scene only (3 runs). Cause
  not named: batch 57a (measurement) adds world.step's time by part (parts=0 before play /
  1 player / 2 enemies / 3 room fights / 4 Mu / 5 hits / 6 room things / 7 narration /
  8 effects, camera) and the heap change over the frame (a drop = garbage collection).
- New checks: perf gates "warm draw ran under the loading card" and "no frame over 25 ms
  after boot, settle windows included"; framework.spec boot test expects both warm draws.
- Warden fps 0.93 pooled in runs 95, 101 and 103 (0.98-1.08 in runs 85-97 otherwise). Open:
  noise (run 89's same-commit rerun moved the failing scene) or the Warden scene.
- Local: npm run check exit 0, unit 469/469 (+1 skipped), page 6257.4 kB. Browser checks
  for the boot change run on CI (run 104).

## Run 104 read; batch 58 (2026-12-13): canvas fonts drawn once under the loading card
- Run 104 (ec39920): checks PASS (unit 469/469, e2e 42 passed). Perf PASS: p95, worst, heap,
  fps (stress 1.01, mu 0.97, warden 1.04, mu4 1.02, rush 1.00), fights 9 of 9, sounds 9 of
  9, warm draw ran, GPU. FAIL: "no frame over 25 ms after boot, settle windows included
  (1 logged)" and the blank-page control. Long frame B (33-36 ms in world.step) did not
  recur; still not named.
- Batch 57 did not remove long frame A: "PERFRUN warm draw under the card: world=8.00ms
  coldOpen=0.20ms", then "r1 mu settle: 143.8ms after marks 200,4 | steps=3 step=4.2ms
  draw=139.6ms worldDraws=2". The cause named in batch 57 ("the first world draw") was
  wrong: the Hub's warm draw cost 8 ms and the cost stayed on the first frame in Mu's room.
  The warm draw stays (it is proven to run and costs 8 ms), but it is not the fix.
- Candidate cause, by elimination, not yet proven: the first canvas text of the page. Mu's
  room is the first place the perf run shows documentary text (room stamp / card); the Hub
  warm draw shows none; the Warden's room, entered after it, logged nothing; neither R7 nor
  R4 has a baked backdrop (carpet: false). The fonts name "Liberation Sans/Serif" first,
  which the Mac runner does not have (falls back to Arial / Georgia).
- Batch 58a (measurement): long-frame line adds drawParts= room / finish layer /
  documentary text / HUD and cards.
- Batch 58: warmDraw() draws one line in each of the 12 canvas fonts under the card;
  "text=" ms added to the PERFRUN warm draw line and to the warm gate; framework.spec
  expects warmTextMs > 0. Proof or refutation: run 105 (text= large and no settle frame =
  proven and removed; text= small and the frame still there = refuted, drawParts says where).
- Local: npm run check exit 0, unit 469/469 (+1 skipped), page 6258.1 kB.
- Run 105 (90c71e2): checks FAIL (unit 469/469; e2e 41 passed, 1 failed), perf skipped.
  cause: "framework.spec.ts:122 a narrator line survives the pause menu: TimeoutError:
  page.waitForFunction: Timeout 60000ms exceeded": the test's line waits behind the cold
  open's own lines and the narrator gap; the same wait took 7.4 s (runs 103, 104) and 43.4 s
  (run 101, before batches 56-58) / removed by: the wait's hang guard 60 s -> 180 s and a
  300 s test limit; the condition (the caption is the test line) and every expect are
  unchanged / proof: run 106. Not ruled out: batch 58 slowing the cold open's lines; run
  106's duration for this test will show it.

## Run 106 read; batch 59 (2026-12-13, measurement only)
- Run 106 (e9acca9): checks PASS (unit 469/469, e2e 42 passed; the pause-menu narrator test
  took 1.0 min: 7.4 s in runs 103-104, over 60 s in 105, so since batch 58 the cold open's
  lines get the voice before the test's line; the test now allows either order).
- Long frame A, proven and removed. cause: "PERFRUN warm draw under the card: world=18.30ms
  coldOpen=2.50ms text=273.60ms": the first canvas text of the page (font matching) /
  removed by: batch 58 / proof: run 106 has no r1 mu settle line (143-162 ms in runs 101,
  103, 104).
- Run 106 FAIL lines: worst (r2 mu 26.7 ms); fps rush 0.88 pooled; "no frame over 25 ms
  after boot (3 logged)"; blank-page control. PASS: p95, heap, fps stress 0.98 / mu 0.98 /
  warden 1.01 / mu4 1.00, fights 9 of 9, sounds 9 of 9, warm draw, GPU.
- The 3 logged frames:
  "r1 warden settle: 73.7ms | step=0.6ms draw=73.1ms worldDraws=579 drawParts=69.8/3.2/0.1/0.0"
  (the room part of the draw on the first frame in the Warden's room; not seen in runs
  101-104; not named);
  "r1 rush off: 223.6ms | steps=1 step=0.2ms draw=0.0ms heap=3kB" and
  "r2 mu on: 26.7ms | steps=3 step=0.0ms draw=0.2ms heap=4kB": the frame's span is long but
  step and draw are near 0. Not named. Two candidates: the heap reading batch 57a put inside
  the timed span, or the runner stalling. The rush fps 0.88 is the sample with the 223.6 ms
  frame.
- Long frame B (runs 97, 103: 33-36 ms inside world.step, three-phase Mu scene) has not
  recurred since the parts split went in (runs 104, 106). Not named.
- Batch 59: the heap reading moves to before the timed span. No game change.
- Local: npm run check exit 0, unit 469/469 (+1 skipped), page 6258.1 kB.

## Run 107 read; batch 60 (2026-12-13, session 14)
- Run 107 (19ffa9d): checks PASS (unit 469/469, e2e 42, page 6258.1 kB). Perf FAIL lines:
  fps stress 0.91 pooled (the arena stress scene; pair 32.8/16.6 in r1); blank-page control
  (blank 36.6 before, 17.8 after). PASS: p95, worst, heap, fps mu 1.03 / warden 0.96 /
  mu4 0.99 / rush 0.98, fights 9 of 9, sounds 9 of 9, warm draw, "no frame over 25 ms after
  boot (0 logged)", GPU.
- Long frames B, C, D: none logged in run 107. C (step and draw near 0) is gone after batch
  59 moved the heap reading out of the timed span: consistent with that cause, not proven
  by one run. B and D did not recur; not named.
- Batch 60 (owner, 2026-12-13 16:41, decision 153: "dont put audio into the game else will
  bring the Frame rate too high"): the narrator clips leave the page. dist/narrator/KEY.mp3
  beside index.html, like the music (decision 147). The cold open's 3 clips are fetched and
  decoded under the loading card; the other 251 are fetched one at a time in the background
  (CONFIG.speech.clipTrickleGapMs) and kept as compressed bytes; a line whose clip is not
  held yet is fetched first. A file the server cannot give: one retry, then that line on the
  browser voice with its caption (unchanged fallback for a missing clip). A page opened from
  file:// gets no clips (browser voice). DomAudioPack and the data-block build path are
  removed; the single-file check fails on any audio data block or long base64 run in the page
  and on any clips/ pack not shipped as files.
- Local: npm run check exit 0, unit 471/471 (+1 skipped; the base64 test removed, 3 clip-file
  tests added, mutation proof: removing the stale-line token or the byte cache fails them),
  page 297.2 kB (was 6258.1), narrator 254 files 4456.6 kB, music 10 files 2723.3 kB.
  New e2e: tests/e2e/narratorFiles.spec.ts (each clip fetched once; a blocked clip retried
  once, the cold open plays on).
- Run 108 (51a69a0): checks FAIL before e2e ran: "Module clips/narrator/index.json needs an
  import attribute of type: json" (the new e2e spec imported the JSON). Fixed in 5e115c9: the
  spec reads the index as a file. No game change.

## Batch 61 (2026-12-13, session 14): T2/T3 narrator lines placed (decision 153)
- Owner, 16:41: "place in the narration line". The six room first-visit lines (R5, R6, R9-R12)
  are the owner's, locked 2026-12-12 (they waited in the script doc's "waiting for their
  rooms" list); now wired. Proposals (P): the Prism's intro, phase 2 and shatter; first sight
  of a silverfish, a flea, a roach; a bug death (astonished; new Cause.Bug for silverfish,
  roach and flea bodies, was Cause.Mite); the cord lock at Mu's door, the first cord, all four
  cords; tutorials for Draft Dash, the blink, the Chain arc, the Lens backflip and the Focus
  beam (each repeats every 25 s until the move is used, as decision 150); the Robe's first soak
  (astonished) and the Goggles' first ward; the warm-air duct ride; Mu's phase 4. Fill pools
  for R5, R6, R9-R12 (two lines each); the Prism fight uses the boss pool.
- 25 new event lines need a fourth said-mask: save key nar3 (old saves load it as 0).
- 37 clips, Edwin take K (seeds 8, 32 kbps); 12 re-rendered after the room lines were set to
  the locked wording. Narrator pack: 291 files, about 5.2 MB beside the page; page 308 kB.
- Unit: 4 new tests (room lines and pools, the Prism and the dash tutorial, cords / bug death /
  duct once, kit tutorials); mutation proof: removing the bug-death branch or the R9 pool map
  fails them. The mask test now covers four masks (the save layout changed on purpose).

## Batch 62 (2026-12-13, session 14): R6 desk art sample (switched off)
- Owner, 16:41: "add in graphics". One Macro Felt sample at play size first (rule 4): R6
  Desktop Canyon at dust scale (felt.ts bakeDeskChunk, CONFIG.felt.desk, deskArtOn false).
  Wall and one warm window glow, far book spines out of focus (canvas blur where the browser
  has it), a fallen pencil dimmed behind the lane, the desk's lit edge and grained face
  following the floor solids, canyons in shadow, the ruler as a ticked plank, heat patches as
  slanted shafts with motes, a pool and a glare line on the lacquer, a dark foreground.
- Readability gate behind the dustball (share of background reaching 3:1 against the core or
  the light fluff, min 90%): beside the heat patch 98.1%, on the ruler 100.0%. First try was
  64.1% (mid-tone shaft and pencil behind him); fixed by fading the shaft at the desk line,
  dimming the pencil band and brightening the pool.
- Render: tools/art/desk/desk_sample.test.ts (@napi-rs/canvas, outside the checks).
- Run 109 (473352f): checks FAIL in one e2e test: a blocked clip was fetched 6 times (the
  boot, the background fetch and its line each tried it with a retry); the test expects 2.
  cause: fetchBytes kept no record of a failed key / removed by: batch 60c, a failed key is
  never fetched again this session (its lines use the browser voice) / proof: unit test (the
  line and the background ask again, one load in total; removing the check fails it); e2e on
  the next run. Unit 475/475 (+1 skipped), page 308.4 kB.
- Run 110 (e56ee87): checks FAIL in the same e2e test: the narrator caption was never seen.
  cause: with the failed clip now going to the browser voice at once, the runner's speech
  engine ended the utterance immediately and the queue ended the line the same step (the
  caption flashed; true for any browser-voice line where speech errors) / removed by: batch
  60d, a line ends no sooner than CONFIG.speech.captionMinS (1.6 s, the existing shortest
  caption) / proof: unit test (a voice that ends at once keeps the caption 1.6 s; reverting
  fails it); e2e on the next run. Unit 476/476 (+1 skipped).

## Batches 63-65 (2026-12-13, session 14, after the owner's "ok continue" at 17:54)
- Run 111 (85a8f1d): checks PASS (unit 476/476, e2e 44). Perf: all five fps gates PASS (stress
  1.03, mu 1.05, warden 1.02, mu4 1.02, rush 0.96); FAIL worst (r1 mu) and "no frame over 25 ms
  after boot (1 logged)": "r1 mu on: 44.3ms after marks 4 | steps=1 step=44.1ms (world=0.1
  sound=0.0) draw=0.2ms". 44 ms inside the step, outside world.step and sound. The code there
  (perf bot, input latch, marks, hum, tell checks) was read: all small loops. Not named.
- Batch 63 (measurement): the long-frame line splits the step into bot, world, post, sound and
  rest (unaccounted), adds mark 7 (a narrator clip file arrived) and "clips=fetched/total".
  If the next long frame shows rest ~ the whole step, the time is outside our functions
  (a pause such as garbage collection), and mark 7 / the clip count tell whether the
  background clip fetching (new in batch 60) is near it.
- Batch 64 (measurement): the Prism fight in R6 is a perf scene ('prism', bot holds phase 2;
  unit test: fight on, phase 2, no deaths over 30 s). Perf time limit 1200 s (seven scenes).
- Batch 65: CONFIG.felt.deskArtOn true (decision 154: the owner's "ok continue" after the
  sample, read as approval). Game frame rendered through world.draw in R6: desk backdrop,
  HUD, nest and the silverfish boxes on top, no box shapes over the desk (47 calls).
- Local: npm run check exit 0, unit 477/477 (+1 skipped), page 309.2 kB.
- Run 112 (3b47871): checks FAIL before e2e: "the warm-air skip: played exactly ..." timed out
  at vitest's default 5 s (5130 ms on the runner; 1.7 s locally; skip.test.ts took 5.6 s in
  run 107, 6.9 s in run 111, 10.2 s here). No game logic changed since run 111. The test gets
  the walked-route hang guard (ROUTE_TEST_LIMIT_MS, 60 s, as batch 53b); no assertion changed.

## Batch 66 (2026-12-13, session 15): the fps gate's pair order (test tool only)
- Question (handoff 15 Next 1): run 113 rush pooled 0.94 (FAIL). Read from the pair lines of
  runs 85-113 (19 perf runs, 285 samples, 855 consecutive pairs), not from summaries.
- Cause in the measurement: every pair ran off then on. When the runner slows inside a pair
  (next off lower than this off by >5%), on/off averages 0.941 (n=278); when it speeds up,
  1.067 (n=297); flat, 1.011 (n=280). Drift vs pair ratio: corr 0.51. Run 113 r1 rush shows
  it: off 31.3 34.1 25.9 16.1 falling through the window, each on read after its off.
- Game side, same runs: rush step p95 1.1-1.2 ms (mu 1.1-1.7 ms), no long frames, so the
  game's frame work is not near the 35-75 ms frame interval the runner gives.
- Noise floor of the gate: the reference scene (4 draw calls) pooled ratio mean 0.994, sd 0.034,
  below 0.95 in 2 of 19 runs. Rush pooled mean 0.965 raw over 7 runs; with each on compared to
  the mean of the offs either side of it (analysis only), 0.986 vs reference 0.996. A real
  rush draw cost is not proven and not ruled out; the order bias is proven.
- Removed by: pairs alternate order (off,on | on,off | off,on | on,off). Threshold 0.95,
  pooling and window lengths unchanged. Backup /tmp only (perf.spec_before_66.ts).
- Commit 4359a6a. Proof: run 114.
- Run 114 (4359a6a): checks PASS (unit 477/477, e2e 44). Perf: fps PASS in all six heavy
  scenes (stress 1.07, mu 1.01, warden 0.99, mu4 1.04, rush 0.96, prism 1.09), p95, worst,
  heap, fights 12/12, sounds 12/12, warm draw, GPU PASS. FAIL: "no frame over 25 ms after
  boot" (3 logged, all r1 mu settle: 40.3 ms sound 9.4 + draw 17.7 with documentary layer
  11.6; 28.8 ms bot 17.4 post 10.6; 40.5 ms world 39.1 with part 7 narration 22.4 and part 6
  8.2, mark 5 speech). Blank-page control FAIL as always.
- The long frames are not from batch 66: the old pair order logged first-fight-entry long
  frames in runs 104 (r1 mu settle 143.8 ms), 106 (r1 warden settle 73.7 ms) and 111.

## Batch 67 (2026-12-13, session 15): main-thread trace of the first Mu entry (measurement)
- Can't be seen yet: what runs inside the long frame (our script, garbage collection,
  compiling, audio decode, drawing). The time lands in a different part each frame, which a
  per-function timer can't name.
- tests/e2e/perf-trace.spec.ts (PERF_TRACE=1, dispatch input trace=true, own macOS job, not
  a gate): reference 6 s, stress 6 s, then traces Mu entry 1 and, as the same-page control,
  Mu entry 2 (8 s game time each). Prints frames >= 25 ms with gc/compile/draw/audio ms and
  the top events inside. playwright.config: perf-trace joins the perf project. No game code.
- Run 115 (152516b, dispatch trace=true; game code as 113/114): checks PASS (477/477, e2e 44).
  Trace: one page, Mu entry 1 frames 241, long 0, gc 8.1 ms, compile 18.0 ms; entry 2 frames
  246, long 0, gc 12.3 ms, compile 7.5 ms. Not reproduced. Perf: long-frame gate PASS (0
  logged); fps PASS mu 1.02, warden 0.98, mu4 1.08, rush 1.01, prism 1.00; FAIL stress 0.93
  (r1 0.93, r2 0.88: on below off in all 8 pairs of both orders, so not drift; r3 1.01).
  Stress read 1.04 (run 113) and 1.07 (run 114) on the same code.
- Batch 67b: the trace job traces 6 fresh pages (the long frame comes in some runs only).

## Batch 68 (2026-12-13, session 15): perf on 3 parallel runners (test tool only)
- Owner's call 2026-12-13 19:57: "the perf gate split across 3 parallel runners".
- ci.yml: perf is a matrix of 3 macOS shards (fail-fast off), each running the whole perf
  spec with PERF_SHARD=n and uploading perf-out/shard-n.json. New job perf-pool (ubuntu,
  needs checks and perf, runs even if a shard failed) pools the fps gate.
- perf.spec.ts: with PERF_SHARD set, every other gate (p95, worst, heap, fights, sounds, warm
  draw, long frames, blank control, real GPU) stays in each shard, so 3 pages are checked
  instead of 1; the fps gate is left out there and written to the shard file. Without
  PERF_SHARD (local) the spec is as before.
- scripts/perf-pool.mjs: per heavy scene, mean on / mean off over all 9 samples (36 pairs)
  >= 0.95, same formula; fails if a shard is missing or a scene lacks samples.
- Checked locally: fed runs 113, 114, 115 as shards 1-3, it gives back each run's own
  per-scene ratio (stress 1.04/1.07/0.93, rush 0.94/0.96/1.01) and pools to stress 1.01,
  mu 1.01, warden 0.99, mu4 1.06, rush 0.97, prism 1.06 (all PASS). 2 of 3 shards: FAIL
  "2 of 3"; none: FAIL, exit 1; mu on x0.9 in all shards: FAIL 0.91, exit 1.
- Status script also prints PERFPOOL lines. Backups /tmp/*_before_68.
- Run 116 (36d8580, before batch 68): trace 12 entries, 0 long. Perf: fps all PASS (stress
  1.00, mu 1.02, warden 1.01, mu4 0.96, rush 1.01, prism 1.01); FAIL worst (r1 mu4) and
  long frames 2: r1 mu4 on 33.7 ms (draw 33.1, mark 3 mite); r1 prism settle 63.5 ms (sound
  24.6, world 14.3, draw 24.3, mark 200). First-fight-entry long frames again; not named.

## Batch 69 (2026-12-13, session 16): first-fight-entry hitch named and fixed (GPU pipelines)
Owner, 21:43: "find the problem. don keep fucking guessing and what else not place in start placing in".
- 69a (948fbaf, measurement): the trace job replays the perf gate's own round 1 (same URL, scene order,
  settle, 4 alternating off/on pairs) on 3 macOS runners. Run 119: 5 long frames; inside each, one
  FunctionCall (our rAF callback) for the whole frame, no GC, compile, canvas or GPU event of 1 ms or more.
- 69b (73468a0, 81073cb, measurement): thread CPU time and V8 profiler samples per long frame; trace build
  unminified. Run 120 crashed in the report (profiler pseudo-nodes have no url), fixed and smoke-run locally.
  Run 121: long frames got 0.2 of 1.2 ms, 11.9 of 74.7 ms, 20.5 of 64 ms of main-thread CPU while the GPU
  process ran 46, 74 and 635 ms tasks flushing our page's canvas commands.
- 69c (10c754c, measurement): GPU process breakdown per long frame, longest GPU tasks per scene, round 2 in
  the same page as the control, scene switch 0.5 s after the profiler start (its start is a ~30 ms frame).
  Run 122, longest GPU task, round 1 vs round 2: prism 867/1133/1154 vs 28/38/48 ms; mu 372/417/448 vs
  12/14/18 ms; warden 336/390 (one shard 8.7) vs at most 23 ms. Inside: Skia Graphite
  TaskList::prepareResources, createGraphicsPipeline 508.7 ms, SkSL::ToWGSL 394.3 ms (s2 prism).
  Main thread in those frames: thread CPU 11.2 of 81.2 ms and 3.4 of 393.4 ms.
- Cause: the first time each kind of drawing appears in a page, the GPU process builds its shader
  pipelines (0.3-1.2 s on the Mac runners); our main thread waits on the GPU, so the long frame lands in
  whichever part of ours touches the canvas next (why the cost moved between draw, sound, hits, narration).
  At fight entry (room felt bake) and mid-fight when a new attack first shows (Mu ~9-10 s, Warden ~10-17 s).
  The batch-67 candidate (first use of our code: JS compile) is ruled out by runs 119-122.
- 69d (game): CONFIG.perf.warmGpu. Under the loading card, after the sound/clip warm, a throwaway World
  (silent sinks, the shared FeltArt) plays each perf fight set (mu, mu4, rush, warden, prism) 20 s with the
  perf bot, then stands 2 s in each of the 12 rooms, drawing on the game canvas every 10 steps; then the
  card waits for 10 frames in a row at 25 ms or less; cap 8 s. Shared state set back: cue sink, input,
  perf bot, room plugs (World.syncPlugs, split out of applyGains). Gates and room gates reset on entry
  (arena, den, mu, prism spawn). URL warmgpu=0 switches it off; e2e boots pass it (helpers.withWarm)
  except the cold-open journey test, which now runs with it on (new player and Continue). Perf gate adds
  "gpu rehearsal ran in full" (17 entries, draws counted, silent, not capped).
  Local (software GPU, 2 cores): 17 entries, 7440 steps, 744 draws, 5701 ms; cold-open test and the five
  fight-set e2e tests pass. Real-GPU loading time: unknown until the CI run.
- Run 123 (ef7001f, perf): rehearsal 17 entries, 744 draws, sounds 0, but capped at 8.0 s in the settle
  wait (gate FAIL). Pooled fps PASS all six. Non-boot long frames 2/1/1 (r1 mu4 on 28.7, r1 prism settle
  26.7 and 26.5, r1 prism on 46.8); none in Mu or Warden (runs 117/118: 3 and 3). Not done.
- Run 124 (ef7001f, trace), longest r1 GPU task, before (run 122) -> after: prism 867-1154 -> 34/53/62 ms;
  warden 336/390 -> 6/148/6 ms; mu 372-448 -> 180/339/412 ms (at +4-9 s, still there); mu4 10-84 ms.
  Remaining r1 long frames: mu +3014 ms (53.5 ms, thread CPU 0.3, no GPU event in it), mu4 +3793 (50.7,
  CPU 3.9), rush +19910 (32.3, CPU 2.4, GPU 30 ms raster). Mu's remaining GPU work is not named yet (no
  long frame landed on it, so no GPU breakdown was printed). r2 reference shows 254-381 ms GPU tasks in
  2 of 3 shards (new, not named).
- Owner 22:36: "trim sheets, channel packing, mixed lighting. use to lower frame rate issue". The game is
  Canvas 2D with no material textures or live lights; the 2D analogue that targets the measured cause is
  a sprite atlas (trim-sheet idea): fight sprites and effects baked once under the card, drawn as image
  copies in play, so far fewer kinds of GPU pipeline are needed. Not built; measure Mu's GPU work first.
- Run 125 (fdc4702, trace, every GPU task >= 100 ms): pipeline preparation in Mu's remaining tasks is 4-22 ms
  (was 509). Two kinds left. (a) Mu round 1 only, all 3 runners: "TaskList::addCommands / addRenderPass"
  220-355 ms at about +4.0-4.2 s and +8.2-8.4 s; round 2: none. (b) macOS display backpressure
  (Present / ApplyBackpressure::Metal) 105-467 ms in both rounds and in non-fight scenes.
- Run 126 (dd2ea1b, trace with game events stamped): the +8.2-8.4 s Mu task comes 87-164 ms after the
  caption "mu.habitNeedle" first shows, in all 3 runners; one mu4 task (175 ms) 87 ms after "mu.pattern".
  The +4.0-4.2 s task has no stamped event in the 400 ms before (stamped: chapter, caption, Mu on/phase,
  room, music).
- 69g (game): the rehearsal drew several world frames per animation frame on the covered game canvas;
  each draw opens with a full-view fill, which lets the canvas drop that frame's earlier draws unsent.
  Each rehearsal draw is now followed by using the game canvas as an image source (into a 1 x 1 cleared
  sink), which sends its recorded draws to the GPU. Counted (warmGpuFlushes = warmGpuDraws, gated).
  Test of the idea: the trace's Mu round-1 +4 s task should be gone. The caption task is a separate item.
- Run 127 (32b8ee5, trace): Mu round-1 +4.0-4.2 s GPU task gone in all 3 runners (was 257-337 ms in 3 of
  3, runs 125-126). Proof that those rehearsal draws had not reached the GPU before 69g. Left in Mu round 1:
  370-471 ms at +8.3-8.5 s, 86-112 ms after the first caption (mu.habitNeedle), 3 of 3; round 2: none.
  Display backpressure tasks (Present) 115-172 ms in some scenes, both rounds.
- 69h (game): during the settle wait, both caption styles (Mu, narrator) show over the loading card at
  2% opacity with every letter and mark the strings use, then hide before play. Counted, gated.
  Test of the idea: the trace's Mu round-1 +8.3 s task should be gone.
- Run 128 (8209fbf, trace): Mu round-1 +8.3 s GPU task gone in all 3 runners (longest Mu r1 task 82, 9,
  7 ms; was 370-471). Left: display backpressure (Present) 115-295 ms in both rounds and non-fight scenes;
  one 209 ms raster task at prism entry (1 of 3 runners).
- Run 129 (8209fbf, checks + perf): checks PASS. Pooled fps PASS all six. Non-boot long frames 0 / 1 / 0
  (r1 warden on 79.3 ms, draw 79.0); runs 117, 118, 123 had 3, 3, 5. Rehearsal 17 entries, 744 draws,
  744 flushes, captions shown, sounds 0, but capped at 8.0 s in all 3 (gate FAIL). Blank-page control
  FAIL as always. Not done: the cap, and the r1 warden frame (not named).
- 69i (measurement): rehearsal time and settle wait split (warmGpuRunMs, warmGpuSettleMaxMs), printed.
- Run 130 (cdb7a18, checks + perf): checks PASS. Pooled fps PASS all six. Non-boot long frames 1 / 0 / 0
  (r1 mu4 settle 31.7 ms, world part 1 player 31.1; not named). Rehearsal 5660 / 6217 / 5821 ms, then the
  settle wait never saw 10 frames in a row at 25 ms or less (longest settle frame 251-319 ms), so all 3
  capped at 8.0 s (gate FAIL). Blank-page control FAIL as always.

## Batch 70 (2026-12-14, session 16): felt hairball family in the game
Owner, 00:53: "do up all graphics and audio b4 talking about Frame rate". Frame-rate work paused; batch 69's
open items stay in the handoff.
- FeltArt.bakeHair(): hairball, Elite, Matriarch (the batch-22 bakeHairball sample) baked once under the
  loading card into one atlas, 4 looks per kind (rest, tell flash, hurt flash, dizzy) as baked tints, so
  play only copies (CONFIG.felt.hair.cellK, tintK). World.drawHairballs draws from it; a rolling hairball
  turns with its travel. CONFIG.felt.hairArtOn true (off = the old ellipses). Tells stay poses (decision 137).
- Render tool tools/art/hair/hair_sample.test.ts (R1 carpet, 1.5x, dustball for scale).
- Local: unit 477/477; e2e hairball, elite arena, perfFight PASS.

## Batch 71 (2026-12-14, session 16): R7 Baseboard Altar in felt
- felt.ts roomBake(): one table for baked rooms other than carpet (R6 desk, R7 altar); FeltArt uses it.
- bakeAltarChunk (CONFIG.felt.altar, on): dark painted baseboard with lit moulding, the giant wall outlet
  above the dock out of focus with Mu's two cords, warm window light left and cold right, bumper scuffs,
  the Spotless Void as pale tile with a hard dark reflection band, Mu's dock with its charge light.
- Contrast gate behind the dustball (tools/art/rooms/room_sample.test.ts): 100% both screens (84.2%
  before the reflection band lost its mid-greys). Unit 477/477; e2e mu3, mu4 PASS.
- Found: the in-game Mu (muArt.ts) is still a box prototype, not the approved option A. Next batch.

## Batch 72 (2026-12-14, session 16): the approved white Mu in the game
- The in-game Mu was still the box prototype. FeltArt.bakeMu() bakes the approved option A (2026-12-05:
  lid with one specular line, front bumper, stereo lens glass, dust-bin window glowing with the family
  inside, seams, vent grille, LiDAR turret with its slit band) into the game's body box (muW 190 x muH 52
  plus the turret), rows rest and overheated; muArt.drawMuBody draws it (mirrored facing right). Wheels,
  scan slit, front lens, brush, intake stay per frame, so every tell is unchanged. CONFIG.felt.mu (on).
- Unit 477/477; e2e cold open, mu3, mu4, perfFight PASS.

## Batch 73 (2026-12-14, session 16): R4 Under-Bed Abyss in felt
- bakeAbyssChunk (CONFIG.felt.abyss, on): the bed's underside (box-spring cloth, giant slats) out of focus,
  lost things (sock heap, coin on edge), cracks of light on the room's sunbeams with motes and floor pools,
  dusty floorboards with grey fuzz; floorSolids() keeps the cobweb pit open. Platforms (bed-slat stubs)
  take wood tones via solidTones(room). Room tool now draws the platforms too.
- Contrast behind the dustball 100% on all 3 screens. Unit 477/477; e2e warden set PASS.

## Batch 74 (2026-12-14, session 16): R8 Laundry Pile in felt
- bakeLaundryChunk (CONFIG.felt.laundry, on): far heaps of worn clothes out of focus (muted denim, shirt
  with a stripe, red sock), window glow, a towel's terry loops as the floor (pit kept open). Fixed folds
  and walls are baked as stacked folded garments; thin ledges hang a hem below (never above the top).
  bakesSolids()/liveSolid(): the world skips baked solids; gates, plugs, Mu's top and cobweb lids stay live.
- Contrast behind the dustball 98.8-99.1%. Unit 477/477; e2e r8, rogue PASS.

## Batches 75-79 (2026-12-14, session 17): R5, R9, R10, R11, R12 in felt
Owner list, 01:11: the five rooms, the creatures, the small pieces, then audio. Each room bakes its
own fixed solids (bakesSolids); CONFIG.felt.<room>.kinds names each solid (unit test checks one
letter per solid). Shared helpers place far things on a room-wide grid, so screen seams match.
- 75 R5 Bookshelf Peak (CONFIG.felt.shelf): back panel, far rows of spines out of focus, the window
  opening and its cool light above the Draft Dash ledge; lying books (cloth cover, page block),
  boards for the uprights and top shelf, painted frame for the ledge. Contrast 94.7% both screens.
- 76 R9 Cable Nest (CONFIG.felt.cable): far cable loops, a power strip's LED, small soft blue
  glints (never the floor sparks' shape); cables as rubber tubes with ties, ends drooping into
  the dark, veiled so they never read as walls. Contrast 100% on 3 screens.
- 77 R10 Window Sill (CONFIG.felt.sill): sky and trees through the glass, mullions, the sunbeams
  with motes and floor pools, the far corner in shade; curtain in folds with a tie-back on top
  (the drop above is veiled: he can pass there), painted frame and sill. Contrast 100%.
- 78 R11 Toy Box (CONFIG.felt.toy): plywood, the keyhole's beam, a ball, a cart wheel, a doll's
  face with one open eye; painted blocks with embossed shapes and chips, the tall stack, the
  hanging toy shelf. Contrast 94.7%.
- 79 R12 Wastebasket (CONFIG.felt.bin): wire mesh with light through it, the rim's light, thrown-
  away things; crumpled paper underfoot, faceted paper balls, twisted column, cardboard ledge,
  the folded letter (ruled lines, margin, squiggle handwriting, creases). Contrast 99.5-100%.
- Tool (own commit): the room render places the dustball at the first x from 300 clear of solids;
  R12 screen 1 had him inside a paper ball (24.4%, not a place he can be).
- Local: npm run check PASS (unit 478 passed, 1 skipped); e2e r5 r6, r9, r10, r11, r12 5/5 PASS.

## Batches 80-84 (2026-12-14, session 17): the remaining creatures in felt
- FeltArt.bakeCritters(): one atlas under the loading card (CONFIG.felt.critters, on), one cell per
  look in the creature's nominal box plus padding; drawCrit() stretches a cell into the creature's
  current box, so every pose tell (squash, rear, lean, crouch) is unchanged; flashes are baked
  tints (flashK). Off = the box prototypes.
- 80 Silverfish: tapered silver scales, darker armoured head plate (the front third, as the box),
  tail filaments, antennae.
- 81 Static Flea: glossy hunched body, big folded hind leg; tell look has the glowing legs baked in.
- 82 Roach Sentinel: glossy oval, the dark shield over its front half (blocks frontal hits), swept
  antennae; amber veined wings drawn behind with the box's reach when it rears.
- 83 Mothball Warden: camphor golem of three chalky balls with facets, pits and vapour wisps; the
  larvae as segmented grubs in their role tints with a head capsule, curled as a C when down; the
  slat strike drawn as a wooden slat with dark edges.
- 84 Sunbeam Prism: glass with a spectral band and lit edge, skewed by the Sweep tell's lean;
  shards when beaten. Cracks and beams stay per frame as before.
- Tool (own commit): tools/art/critters renders each creature's looks at play size on its room.
- Local: npm run check PASS (unit 478 passed, 1 skipped; hotcheck 0 failures); e2e warden set,
  perfFight, r5 r6, prism, r9, flea, roach, r12 8/8 PASS.

## Batches 85-89 (2026-12-14, session 17): small pieces in felt
- FeltArt.bakeBits(): one atlas under the loading card (CONFIG.felt.bits, on). Off = the box
  prototypes.
- 85 Items: each the real thing it is named for, with a soft glow under it: bottle-cap Shell,
  button, penny, paperclip, tissue (Cloak), pencil shaving, watch gear, dryer sheet, wool sock
  (Robe), battery, balloon scrap, rubber band, two glass beads (Goggles), spoon, glow-star, foil.
- 86 Dust caches: three clumps of saved dust bundled with a red thread.
- 87 The Remnant: a pale ghost of his own dustball in a cold glow.
- 88 Effects: Lens bolts and big bolts as glowing beads, flea orbs with a crackle, a hit puff
  of loose fibres behind the burst lines (grows and fades with it); sticky-tape strips as a
  glossy tile with stuck dust, end to end over the pale backlight (readability gate kept).
- 89 Mu's wheels: a rubber tyre with treads, pale hub and three spokes, turned by the wheel angle.
- Tool (own commit): tools/art/bits renders them at play size on R8.
- Local: npm run check PASS (unit 478 passed, 1 skipped; hotcheck 0 failures); full e2e 44/44 PASS.

## Batch 90 (2026-12-14, session 17): sound audit, the gaps filled
Audit of every creature, boss and move against its cues (script over src/game: each state
change and hit path, and which S.* it plays). Already covered: mite, hairball family, silverfish
(tell, lunge), Static Flea (tell, shot), Roach (tell, slam), Warden (wind-up, slam, larva wind,
squeak on return, curl pop, down), Prism (tells, beams, down), Mu (every move and phase-4 grit),
traps, player moves (slash, flurry, step-through, compress, slam, dash, blink, arc, beam, heal,
jump, wall-jump, drift). Gaps found and filled (presets are proposals in CONFIG.sfx):
- orbBounce: a flea orb bouncing (was silent). Critical, 1-4 kHz.
- shellTick: a roach shell turning a front hit (was the felt puff, same as a dust puff). Critical.
- glassClink: a hit on the Prism (was the felt thud). Critical.
- glassShatter: the Prism shattering, with the boss-down tone (was the generic tone alone).
- clingCatch: Static Cling catching a wall (was silent).
- heatSizzle: a sunbeam taking a Dust (was silent). Critical.
- feltLand now plays in play on a landing at 4 px/step or more (was the cold open only), and
  feltStep (a preset that never played) patters every 0.3 s while walking: CONFIG.audio
  stepsOn / stepEveryS / landMinVy (proposals; switch off if the patter clutters the narration).
- tests/unit/sfx90.test.ts (7): each heard at its moment; sfx.test.ts band test covers the four
  critical ones. Local: npm run check PASS (unit 495 passed, 1 skipped); e2e core loop, drift,
  prism, flea, roach, r10 6/6 PASS.

## Batch 91 (2026-12-14, session 17): narrator clip check
- tools/audio/clip_report.test.ts lists every line the game can play (event lines, sequences,
  fill pools, other 'n.' keys in the code) against clips/narrator. Result: 291 placed, 291 with a
  clip, 0 without; index 291 keys, every one has its mp3; no clip unplaced. The batch-61
  proposal lines are not placed (waiting for the owner), so they need no clip yet.

## Batch 92 (2026-12-14, session 17): the owner's seven Gemini tracks in the game
- Originals to assets-src/music/; scripts/music/prep_music.py CUES gains shelf, desk, cables, sill,
  toybox, bin, prism (by title to prompt). Cut: all seams PASS, -18 LUFS (table in docs/MUSIC.md).
- CONFIG.music: roomCues R5 shelf, R6 desk, R9 cables, R10 sill, R11 toybox, R12 bin; preload and
  resume lists; prismCue 'prism' (new MusicState.prismFight, set from world.prism.fightOn in
  main.ts; the hairball fights keep boss). Danger cues unchanged.
- tests/unit/music.test.ts: the director picks the new cues; the made-cue list gains the seven.
- Local: npm run check PASS (unit 495 passed, 1 skipped; music pack 17 files 4.77 MB); e2e music,
  narrator clips, prism, r5 r6, r9, r10, r11, r12 10/10 PASS. Review file for the owner's ears:
  "Mu-jin_music_seams_T2T3.mp3" (8 s either side of each seam, table order).

## Batch 93 (2026-12-14, session 18): the ending in felt
- src/game/felt.ts: bakeDustball takes an optional palette and eyes switch (hero atlas hash
  aad500d6c49f before and after); bakeKin draws Ma (tall, crown curl, content lids), the Kid (small,
  big eyes, cowlick) and Pa (wide, heavy fringe) from the hero's felt with their own strokes in a
  warm palette; one atlas 'felt.ending' (shaft tile, handle tile, broom head, floor pool, mote,
  three family cells) under the loading card; FeltArt.drawEnd copies one cell per call.
- src/game/ending.ts: draw(ctx, room, art) draws the felt ending when baked (shaft, pool, 14 motes
  rising, the family, handle and head in the broom beat; 19-21 calls), else the box prototype.
  CONFIG.felt.ending (on, palette, sizes; studio proposals).
- Hooks: muOverheat(); state().world gains endState, endSunX, px, muOn, endArt.
- Tests: unit 'ending in felt' (atlas path and fallback); e2e 'ending' plays #mu3 to the screen
  through the broom beat and fails on the error screen (mutation: a throw in the broom beat is
  caught). Local: npm run check PASS (unit 497, 1 skipped); e2e ending, cold open, mu3 3/3 PASS.
- Tool (own commit): tools/art/ending writes ending_spill/light/steps/broom.png at 1.5x and
  ending_family_3x.png.

## Batch 94 (2026-12-14, session 18): species cards for the T2/T3 creatures
- src/game/doc.ts: Species gains Fish 7, Flea 8, Roach 9, Prism 10. Premortem: bits 8+ of seen
  are chapters (8 + room id), so kinds 7-10 go in a second field seen2 (save key doc2, bit kind-7).
  Doc.load(flags) / store(flags) replace main.ts's direct 'doc' reads; a missing doc2 (saves from
  before batch 94) loads as 0. Doc.saw(kind) reads either field.
- world.ts sightings(): nearest silverfish, flea, roach within cardSeePx; the Prism when its fight
  starts (beside n.fish/flea/roach.first and n.prism.intro in narration.ts).
- Card texts 7-10: proposals in the narrator's voice (config STRINGS doc.card.*.7-10).
- Tests: unit 4 new (cards show once and set no chapter bit, R1/R3/R7 chapters still show; old
  save loads new kinds unseen and keeps old bits, new save round-trips; strings exist; the world
  shows the silverfish card). Local: npm run check PASS (unit 501, 1 skipped); e2e save, prism,
  flea, roach, r5 r6, r12, ending 7/7 PASS.
- Tool (own commit): tools/art/cards writes card_<name>.png at 1.5x; widest line 222 of 240 px.

## Batch 95 (2026-12-14, session 18): narration for the later half
- STRINGS: n.f.r5/r6/r9/r10/r11/r12 .3-.6 (24 fill lines; six per room now) and n.seq.fish/flea/
  roach/prism .setup/.tense/.pay .1-.3 (36 lines). All proposals, marked (P) by narrator-doc.
- narration.ts: SEQ_NAMES + fish, flea, roach (seqNear on their nearest distance, paid off by
  w.fishKills / fleaKills / roachKills, new in world.ts) and prism (seqFight on the Prism's fight;
  the Prism left the beast sequence). CONFIG.narration seqFish/Flea/RoachSee/ClosePx (close just
  outside each notice range).
- Clips: narrator_clips.py --take K --seeds 8 --kbps 32 --only <60 keys>: 60 OK, pitch spread mean
  3.67 st (min 2.56); clip report: 351 placed, 351 with a clip, 0 missing, 0 unplaced.
- Tests: unit 4 new (pools >= 6; the three creature sequences in order; another kind's kill does
  not pay off the fish; the Prism's own sequence, beast quiet). Local: npm run check PASS (unit
  505, 1 skipped); e2e narrator files, captions, narrator pause, cold open 5/5 PASS.

## Batches 97-101 (2026-12-14, session 18): the last box shapes in felt
- One new atlas felt.kit (FeltArt.bakeKit, cells packed in 256-px rows, baked under the loading
  card; drawKit centred, drawKitBox stretched; one drawImage each). CONFIG.felt.kit, one switch
  per piece (off = the box prototype). Tools in their own commits: tools/art/kit, tools/art/traps.
- 97 (2bb859b): the Safety Pin (coil, two wires, clasp head) and the Copper Wire (four loops)
  where they lie on the floor; the HUD pin icon stays the line drawing like the other icons.
- 98 (1906030): the Robe's barrier as a halo of charged wool on the old ring's radius (core + 7).
- 99 (0e13919): cobwebs as silk sheets over each web's box (3 px overhang), uneven strands,
  loose threads, caught specks.
- 100 (1c5c09d): trap pieces at rest: spark wire end (insulated stub, copper tip; the tell tip
  glows), vent (frame and louvres; the louvres take the tell's rattle), snap tape (flat strip,
  end piece lifts in the tell). Tell offsets and the attack arcs/air column are unchanged.
- 101 (9cbbe8c): the hub's duct grille (dark throat, warm glow from below, three bars).
- Tests: unit 'kit atlas' (every cell bakes, one drawImage each). Local per batch: npm run check
  PASS (unit 506, 1 skipped); covering e2e rogue/mage/warden/prism 5/5, mage 1/1, compress/
  warden/r8 5/5, core/drift/r8/r9/r12 5/5, core/keyboard/cold open/ending/calibration 5/5.

## Batches 102-105 (2026-12-14, session 19): the last basic shapes
- 102 (9c0bc9e, tool df86b0c): the cold open's family (the ending's warm felt Ma, Kid, Pa) and
  dustball (hero sprite, world centre) in felt, CONFIG.felt.coldOpenOn. Mu was already the
  approved sprite (drawMuBody). familySpacePx 23 -> 28 and dustStartX 290 -> 300 so the wider
  felt bodies don't overlap; timings unchanged. Hook state().cold.felt; e2e cold open checks
  cold.felt and errorShown (mutation-checked: switch off fails). Hero hash aad500d6c49f.
- 103 (226360c, tool b9785dd): Mu's bin window shows the warm family, CONFIG.felt.mu.binKinOn
  (off = the approved 2026-12-05 look). Mu atlas bca42f26f30e -> 927763fd7346; 2041 px changed,
  box x 84-148 y 60-85 in each row, inside the window (x 77-154, y 49-88). e2e mu3, mu4, cold
  open, ending 4/4.
- 104 (e3b6ef3, tool 19b3b11): doorways (burrow mouth, frayed felt rim), cable A and Mu's cords
  (felt jacket cropped to length, one drawImage; cut: frayed copper ends), the hub's shortcut
  plug, CONFIG.felt.kit.doorOn / cableOn / plugOn. Up arrow and cracks unchanged. New unit test
  'room features draw in felt' (mutation-checked doorOn, cableOn). e2e 8/8.
- 105 (e450db3, tool c918578): HUD icons (Needle, Lens, Thimble Shield, Safety Pin, Copper Wire)
  in the kit, CONFIG.felt.kit.iconsOn; Lens pips unchanged; the Wire now shows its own coil (it
  showed the Needle's line, and only once the Lens was owned). Unit test 'HUD weapon icons'
  (mutation-checked). Local: npm run check PASS (unit 508, 1 skipped); e2e 9/9.
- Found, not done: the hub backdrop (radiator, Mu's dock door, its cable plugs and four power-cord
  plugs) is still drawHubBack's box shapes, in the cold open and in the world.

## Batches 106-110 (2026-12-14, session 20; owner 04:32 "settle all box shape then frame rate")
- Audit first: tools/audit (dev server, sampled raw-shape call sites per scene: cold open, 12
  rooms x 4 spots, death, pause, 9 sandboxes, ending). Results in tools/audit/boxaudit_*.txt.
- 106 (c044001, tools 418dccb): the hub in felt, baked per screen (CONFIG.felt.hub, kinds
  'frtPtlw'): wallpaper, skirting, cast-iron radiator and glow, floorboards, tabletop and leg,
  wall stub, Mu's dock bay (arched, contacts, standby light). Live each frame (hubArt
  drawHubLive): the two cable plugs (right drops when cable B is cut) and four power cords
  (shorter with a frayed end, plug dropped, when cut). Hub bakes at boot so the cold open shows
  it. Contrast 91.8% / 100%. e2e cold open checks cold.hubFelt (mutation-checked).
- 107 (23de790, tools 6584e68): platforms as felt slabs (FeltArt.drawSlab: 256 x 128 tiles,
  lip rows once, flat body repeated, lit and shaded edges): carpet pile, R4 slat, R6 wood. Mu's
  top solid (collision only) no longer drawn over his sprite. The lint nest in felt (rest, lit).
- 108 (1184d5c, tool 9af39a9): HUD in felt: tufts in sockets (scaled by sqrt as before), the
  stitched Dust gauge (fill and the Remnant's crack cropped to width, cross-stitch heal marks),
  Static meter, Mu's Heat bar. Kit rows now as wide as the widest cell (Heat bar 324).
- 109 (b7423d6, tool 2b3eee8): fight gates drawn from the room's gate solid as a lint curtain
  (all five fights; FeltArt.feltGate keeps the fights' box gates off); Lens and Thimble pickups;
  cable B felt cord and plug.
- 110 (8879eac, tool b10d7c6): effects in felt and light in the old rects: Prism spot, beam
  (drawKitBeam, affine) and split columns (solid to the last tenth: the hit width shows); Mu's
  lens, slit, intake/glow/clog, brush, glint (muArt setMuFx), grit crumbs, grit walls, edge
  brush, air wisps (drawKitLine); trap bolts, vent fibres and air, snap arc; hair strands,
  darts, snare; cracks, warm-air wisps, tape backlight. Tells, timings and hit boxes unchanged.
- Tests: unit 6 new (each mutation-checked by its switch), total 512. 'room features' count
  updated for cracks and wisps (game changed on purpose). Local per batch: npm run check PASS,
  covering e2e all pass (9, 9, 8, 9, 15).
- Kept on purpose (not box shapes): full-screen fills and fades, documentary letterbox, chapter
  and species cards, hint plates, gear menu, slash arcs, charge ring, Prism crack lines; the dev
  sandbox rooms (flea/roach/rogue/mage/compress/dash test rooms) keep box solids.
- 111 (see git log): cause: after a room change the fade lifted while the room still baked one
  screen per step, so the box fallback drew for 4-6 steps under a 70-95% dark fade (audit
  'death' scene, the real respawn path) / removed by: World.stepFade holds at full black while
  FeltArt.roomPending (adds those steps, ~0.1 s, to a change) / proof: unit 'room fade lifts
  only once the new room is baked' (mutation-checked) and the final audit (below). Also felt
  motes, flecks, Lens pips, the mite's tell flash, and the hub's Mu glimpse (approved sprite
  through a torn gap).
- Final audit (tools/audit/boxaudit_all.txt): raw shapes left only in the background fill and
  fade, the documentary letterbox, chapter and species cards, hint plates, and the dev sandbox
  rooms' solids. Unit 514. Local check PASS; covering e2e 12/12.

## Batch 112 (2026-12-14, session 20): frame rate, first causes from run 150 and trace run 151
- Run 150 (e7df4d7) perf: runners capped (blank-page control 19.7-29.5 fps median; reference
  scene the same; on/off ratios about 1.0): fps not judgeable. Game gates PASS in shards 1-2.
- Cause: sound bank still building in play in whole-preset steps (run 150 shard 3 "sound boot
  ready=false warmWait=4815ms maxStep=58.1ms"; longframe r1 stress step rest=35.7ms; trace 151
  s1p1/s2p1 r1 reference 35-41 ms frames, stack render < buildStep < buildFor < frame) /
  removed by: synth PresetRender (layer, peak scan, scale advanced in slices of
  CONFIG.audio.sfxSliceSamples = 2048), Sfx.buildStep one slice per call / proof: unit
  synthSlices (126 waveform hashes recorded before the change, identical at slices 1, 97,
  2048), sfx 'one slice per call' (mutation-checked with slice 1e9); next perf run.
- Cause: Mu's speech line called speechSynthesis.cancel() before every speak (trace 151 s1p1 r1
  mu +8069ms: 31.4 ms frame, thread-cpu 3.5 ms, stacks cancel < speak, speak) / removed by:
  BrowserVoice cancels only when one of its lines is live / proof: unit 'browser voice cancels
  only a live line' (mutation-checked); next trace. speak() itself still blocks (part of the
  31 ms, not split): open.
- Not ours: the +0ms 28-30 ms frames in trace scenes are CpuProfiler::StartProfiling (the
  trace tool). Open, not named: run 150 shard 3 r1 mu4 draw 48.8 ms (did not recur in trace
  151); macOS Present/ApplyBackpressure::Metal GPU stalls 113-507 ms (no draws of ours in the
  40 ms before; also in the stress scene).
- Local: npm run check PASS (unit 517); e2e 7/7 + narrator files and music 4/4.
- Run 152 (eab46a4): checks PASS (unit 517, e2e 45/45). Sound bank built in play again (shard
  2: 93.7 -> 328.1 ms) with no long step frames (run 150 had them). Runners capped again (blank
  page 23.4-24.9 fps median); pooled on/off ratios 0.95-1.06 PASS. Shard 3: r1 mu draw 37.5 ms,
  r1 warden draw 65.9 ms.
- Trace run 153 (eab46a4): shards 1-2 no long frames. Shard 3's long frames ran 34-102 ms with
  our thread on the CPU 0.1-1.1 ms (thread-cpu), stacks "(program)": the host took the thread,
  not our code; the same shard's r1 mu step part 7 33.2 ms is one of them (+14771ms, 34.4 ms,
  thread-cpu 1.1 ms). Present/ApplyBackpressure::Metal GPU stalls also hit the 4-call reference
  scene (s2p1 r2 232.7 ms) with no draws of ours before them: the runner's display, not the
  game. +0ms frames: CpuProfiler::StartProfiling (the trace tool).
- Re-ran run 152's perf jobs for uncapped runners (fps still unjudged).
- Rerun of run 152's perf (same commit): runners capped again (blank page 22.8-24.2 fps median;
  shard 2's settle wait logged an 820 ms frame). Three runs in a row (150, 152, rerun) cannot
  judge fps. Long frames logged there (shard 1 r1 stress step rest 26.7 ms on the scene's first
  frame; shard 2 r2 mu step part 1 75.3 ms, r3 rush draw part 0 67.1 ms) are on those runners
  and not yet traced. Next: the owner's S25 (rule 30), or a run whose blank-page control passes.

## Batch 113 (2026-12-14, session 20): the hub radiator back to the approved near giant
- Owner 09:46: "scale is wrong. how the dust become giant" (hub beside R1). Cause: batch 106
  kept the box prototype's layout, a whole 9-fin radiator 230 px tall on screen, against the
  approved Macro Felt rule (landmarks tower over the dust, tops off screen; style test
  ROOM_NEAR: wide columns, valve 46, skirting 40). / removed by: bakeHubChunk draws the radiator
  as the near giant (CONFIG.felt.hub.near: 2 columns from y -60, header pipes, the lower header
  is the solid's ledge at y 160, giant feet, valve wheel), skirting 40 / proof: hub render
  contrast 91.8% / 100%; check PASS (unit 517); e2e cold open, core loop, boot 3/3.
- Same mistake found, not yet changed: R5 (whole books on two shelves), R8 (folded stack in
  front), R11 (whole beach balls and toy blocks). Asked the owner.

## Batch 114 (2026-12-14, session 21): R5, R8, R11 redrawn as near giants
- Owner 09:55: "redraw R5, R8 and R11 the same". Cause: batches 74-78 drew whole objects at
  play size (books on shelves, folded garments, beach balls and blocks), so the dustball read
  big; same cause as batch 113. / removed by: bakeShelfChunk, bakeLaundryChunk, bakeToyChunk
  redrawn with landmarks towering off screen (CONFIG.felt.shelf.near, laundry.near, toy.near):
  R5 giant standing spines (cloth threads, gilt band, part of a stamped letter), the window
  as a gap between two books; solids as card slips, wooden rulers with millimetre ticks.
  R8 giant drapes, a seam with giant stitches, shirt buttons r 120, terry loops near half the
  dustball; solids as a rolled jeans cuff, hems, a knitted wall. R11 the keyhole r 60, a beach
  ball r 900, a tyre's tread, a doll's eye; solids as crayon stubs and a yo-yo string. Solids
  unchanged (rooms.ts untouched). eachSlot passes the slot index.
  / proof: rooms tool contrast R5 94.7/94.7%, R8 98.6/100/100%, R11 94.7/94.7% (gate 90%);
  check PASS (unit 517, HOTCHECK 0 failures, single file 441.3 kB); e2e drift, r8, r5 r6,
  r11 4/4.
- Owner decision (09:55 + question answer): Mu becomes a true Goliath (about 1,100 px wide, 4x
  the dustball's height, the approved style test's MU_SCALE 2 size), "if need have platform and
  narrator to hint how dust attack Mu"; the other bosses sized by their real size against the
  dust with hit boxes and moves scaled to match (table). Not started: Task 15.

## Batch 122 (2026-12-14, session 25): looks approved; every narrator "it" made clear
- Owner 14:21 "all ok": the three looks in mu_ways_play.png (Rogue choked-grille glow, Archer
  turret cook band, Mage stalled slit dark) and the four prey lines approved; rule "dont use
  'it'", refined 14:23: "the 'it' must be obvious what it is referring to"; 14:27 "go" on the
  rewrites. Approval noted beside CONFIG (archer muCookBandPx, mage muOn, rogue muGrilleDrawOn).
- 29 lines reworded so each "it"/"its" points to a thing named earlier in the same line (prey
  brace/flank/sting/shock/surge, Mu intro/phase2-4/baited/dock/clog, glimpse "Something is
  taking notes", hub door, cord one, fills mu.2/mu.5/boss.4/hairball.2, ten sequence lines).
  Six cut to fit the 18-word cap (narration.test). All other STRINGS lines with "it" read
  as clear (hint lines name the machine first).
  / proof: 29 clips voiced, Phonon Edwin take K, 32 kbps (356 of 362 lines voiced); narration,
  speech, knight/rogue/archer/mage Mu tests 61/61; unit 528 pass, 9 fail (the known sweep
  and tells list, unchanged); banned words, typecheck, hotcheck, build, single file, secret
  scan PASS.

## Batch 124: the turret counts double only at the dock (2026-12-14, session 27)
- Owner 15:09 picked option B; CONFIG.mu.turretDockOnly. The dock hint plays on the first
  dock arrival; new line n.mu.prey.crown at the first docked turret hit.
- Owner rule 15:09: every skill and tell is taught or hinted by the narrator; src/game/teach.ts
  and tests/unit/teach.test.ts enforce it for Mu moves and player skills.
- Measured (climb bot, four phases, 5 starts): deck experts 111-138 s, Mage 64-70 s at every
  skill, floor unchanged (Mix 142 s). Owner 15:25 "expert so better is fine"; 15:28 the Mage
  at 64-70 s "is fine". Proof: commits 4611320, d36d9ac; unit 537 pass, 9 known fail.

## Batch 125: lines for the four teach gaps (2026-12-14, session 27)
- Owner 15:18 "do it": n.mu.hint.flick, n.tut.charge, n.tut.slam, n.tut.static (proposals,
  browser voice); n.mu.prey.crown kept. Proof: commit 5909dc7; teach.test 7/7, each trigger
  mutation-checked; unit 541 pass, 9 known fail; build, single file, secret scan PASS.

## Batch 126: Edwin voices the five new lines (2026-12-14, session 28)
- n.mu.prey.crown, n.mu.hint.flick, n.tut.charge, n.tut.slam, n.tut.static: Phonon Edwin
  take K, 8 seeds, 32 kbps (4.9-5.8 s each). 361 of 367 lines voiced. Still browser voice,
  never rendered: n.mu.hint.see/fall/dock/ride, n.mu.prey.outlast/warm (no manifest entry).
  / proof: narration, speech, teach 55/55; unit 541 pass, 9 known fail; banned words,
  typecheck, hotcheck, build, single file (458.4 kB), secret scan PASS; 361 mp3 in dist.

## Batch 127: Edwin voices the six unrendered Mu lines (2026-12-14, session 28)
- Owner 15:43 "yea": n.mu.hint.see/fall/dock/ride, n.mu.prey.outlast/warm, take K, 8 seeds,
  32 kbps (4.4-5.4 s each). 367 of 367 narrator lines voiced; none uses the browser voice.
  / proof: unit 541 pass, 9 known fail; banned words, typecheck, hotcheck, build, single
  file (458.5 kB), secret scan PASS; 367 mp3 in dist.

## Batch 128: strategy search per Way and one re-baseline of the sweeps (2026-12-14, session 28)
- Tool: tests/unit/waySearch.test.ts (WAYSEARCH=1, PHASES=3|4): per Way and skill, 33 knob sets
  x climb x farm, 8 tuning starts, top 3 plus STRAT0 on 20 fresh starts, picked by fight time
  per win. Logs kept in session scratch (waysearch_128.log, waysearch3_128.log).
- Plans (bots.ts WAY_STRAT four phases, WAY_STRAT3 three phases). Four phases: every Way
  climbs except Rogue and Mix at average and novice (tuned floor, 106 s). The Mage's farm
  never wins. Three phases: Knight climbs; Needle-only, Rogue, Mix stay on the floor.
- Found, not fixed: in the three-phase fight (no dash) Mu parks and flicks at the deck's
  front end, where the bot's dodge toward the brush is blocked (atEnd -> mx 0); the climb
  plans then die in 23 s. Variants measured over 36 cells x 5 starts (wins / hits / deaths):
  as is 130 / 958 / 50; step off the end 106 / 1850 / 69; run back 86 / 1632 / 92; bail
  after a hit 118 / 1793 / 57. Kept as is; per-fight plans route round it.
- Floor grit dodge (session 26 item 2): old and new trigger dodged the same flicks (2, 4, 7, 2
  in four ranged floor fights; melee floor bots met 0 flicks). No cause; no change.
- Re-baseline: t2sweep Mu 4p 5/5 for all 18 cells; t1sweep Mu 3p won on try 1 for all 12.
  New check: t2sweep band (decision 24), pure Ways within 1.25x the Mix's mean at each skill
  (mutation: BAND 0.9 fails on knight expert 0.96x, novice 1.02x).
- Band now (mean s ratio to Mix, expert / average / novice): Knight 0.95 / 0.74 / 1.02,
  Rogue 1.00 / 1.00 / 1.00 (the 1.27x is gone), Mage 0.67 / 0.51 / 0.55, Archer 0.93 /
  0.71 / 0.73, Needle-only 1.49 / 1.24 / 1.15.
  / proof: unit 550 pass, 1 known fail (tells cold-open); banned words, typecheck, hotcheck,
  build, single file (458.5 kB), secret scan PASS (7 of 7 ran).

## Batch 129: deck-buck prototype, off (2026-12-14, session 28)
- Owner 16:18 "ok" on the batch 128 results: Needle-only (climb, 122-132 s) and the Mage
  (about 55 s) kept as measured. 16:21 asked whether the deck has a solution.
- Cause (measured, Needle-only expert, 5 fights): on the deck 115 of 122 s, 0 hits taken,
  108 turret hits (12 at the dock), 0.89 hits/s against 0.54 on the floor; floor fight 399 s.
- Prototype CONFIG.mu.deckBuckS (0 = off, committed off): after that many seconds on the deck
  without a break, Mu's next move is a Spot Clean, any phase. Best plan per Way (s per win,
  ratio to Mix) at buck 0 / 10 / 20 / 30 s, current plans not re-searched:
  Needle-only 122-132 / 399-481 / 399-481 / 141-149; Knight 78-109 / 137-154 (1.22-1.44x) /
  same / 100-137; Archer 76-77 / 142-181 (1.33-1.69x) / 155-181 / 155-181; Mage 55-59 /
  124 / 69-105 / 80-90; Rogue, Mix about unchanged (107-172).
  With the buck, the climber dies on the way back up (1 Spot hit, the rest from dashes,
  edges, flicks), so the floor plan wins; no buck time keeps Needle-only hard and the other
  Ways in band at once.
  / proof: unit 550 pass, 1 known fail; banned words, typecheck, hotcheck, build, single
  file (458.7 kB), secret scan PASS (7 of 7 ran).

## Batch 130: the deck buck on (10 s), its hint, the Needle-only line (2026-12-14, session 28)
- Owner 16:30: every Way but Needle-only within 3 min; Needle-only may take any length.
  16:31: the narrator says why Needle-only is slow. 16:46 "ok" to both line drafts.
- CONFIG.mu.deckBuckS 10 (decision beside it). Plans searched again with the buck on (4p at
  10 and 20 s, 3p at 10 s; logs in session scratch). 10 s picked: at 20 s the Archer novice
  took 176 s. Only the Archer novice (4p) still climbs; the rest play the floor.
- Lines (voiced, Edwin take K): n.mu.hint.buck after the first buck; n.mu.hint.needle once per
  fight at phase 2 with the needle and no Way piece. TEACH 'mu.SpotTell' gains the buck hint.
- Sweeps: wins unchanged (4p 5/5 in 18 cells, 3p try 1 in 12). 4p mean s: Needle-only
  321-334, Knight 110-124, Rogue and Mix 107, Mage 89, Archer 142-151. 3p: Needle-only 250,
  Rogue and Mix 74, Knight 78-102.
- t2sweep: decision 24's 1.25x band for the Mu fight replaced by the owner's 180 s cap for
  every Way but Needle-only (Archer is 1.41x the Mix); mutation: cap 100 fails on Knight.
- climbMu.test runs with the buck off (it checks climb mechanics; an always-climbing Archer
  now loses with the buck on, as intended).
- deckBuck.test (3): buck before phase 4 after 10 s on the deck, hint said; off gives neither;
  the Needle line only for Needle-only. Mutations: needleOnly always true fails the Knight
  case; hint gate off fails the hint check.
  / proof: unit 553 pass, 1 known fail (tells cold-open); banned words, typecheck, hotcheck,
  build, single file (459.4 kB), secret scan PASS (7 of 7 ran); 369 of 369 lines voiced.

## Batch 131: the fourth-wall lines (2026-12-14, session 28)
- Owner 16:18: approved lines 1, 2, 3 and the spare; plan: once each, at the nest, at 3/5/7/9
  deaths without a new gain, in place of n.death.repeat; CONFIG switch; SCENE pick group.
- Lines n.death.wall.1-4 (NL 114-117; LINES 118 of the 124 the save masks hold), voiced in
  Edwin take K (373 of 373). CONFIG.narration.fourthWall (on) and fourthWallAt [3, 5, 7, 9].
- World.gainsGot counts new gains; the narrator counts deaths since it last changed. When a
  death would get the repeat line and the count has reached the next entry, the next unsaid
  wall line is held and marked once the dustball is back at the nest (not dead, no fade).
  They sit at the front of SCENE with the death lines: behind the Remnant line the first one
  lost its 8 s wait in the trace and went out a death late.
- fourthWall.test (3, real deaths through the respawn): lines in order at deaths 3, 5, 7, 9,
  each after the respawn at the nest; a gain restarts the count; switch off gives the repeat
  line. Mutations (no threshold, no gain reset, switch ignored, said at death) each fail.
  / proof: unit 556 pass, 1 known fail (tells cold-open); banned words, typecheck, hotcheck,
  build, single file (460.6 kB), secret scan PASS (7 of 7 ran).

## Batch 132: cold-open test, air rule, arena platforms, the sweep as a check (2026-12-14, session 28)
- Owner 17:38 "go and finish it": the rest of Next (HANDOFF-session23 item 4-5). Proposal
  values throughout; owner approved the plan 11:33 (GDD-Boss-Scale section 7).
- tells.test cold-open dash target. Cause: the test's scene put the target at 420 with Mu
  at 700 and the old 190 px body (comment "Mu starts at 605"); at size (batch 115, 1,100 px)
  the body covers the band (4 points). The game changed on purpose, so the check: the band
  is compared with the same scene at rest (the real Scan position and target). Mutation: a
  dot drawn at the target in the tell fails it.
- Air rule (CONFIG warden.airOn, prism.airOn, roach.airOn, each on): the Warden's slat crash
  (live and 0.8 s after, 240 px from the slat's middle, core up to 210 px), the Prism's
  Sweep hot spot (30 px past its edge, core up to 170 px) and a Roach gust (up to gustH; no
  shove while drifting) lift a drifting dustball at the bow wave's rise (World.inBossAir).
- Platforms: R1 Elite arena two at 140 up (ARENA_X+220, +520); R4 Warden arena one at 190 up
  (2W+410); R6 Prism arena two at 160 up (arena +100, exit -170). All above a jump (91 px).
- bossAir.test (3): a held jump rides each boss move onto each new platform (Elite bow wave,
  Warden, Prism x2); off, the same try is a plain jump and misses; the Roach gust lifts past
  gustH, off it does not. Mutations (each lift off, a switch ignored, no boss air) all fail.
- Safe-spot sweep with a hopping camper and Mu's deck and lips (muSpots). First run: Elite
  hop 2 (both new platforms), Matriarch hop 3 (380 up), Mu deck stand 2 in every phase (both
  lips). Causes / removed by:
  - Hop: a strand tugs only a dustball on the ground above the floor, and strands never
    hurt / the tug also applies in the air above the surface he last stood on (standY).
  - Lips: no move reaches a dustball standing on a lip (riding, suction blocked, Spot Clean
    on the deck only), and the deck timer counted the deck only / the lip counts for the
    buck, and a buck's Spot Clean sweeps the lips (other Spot Cleans do not, so short rides
    and the climb are unchanged: climbMu passes with the buck off).
  - After: 0 safe spots in 26 of 26 lines (9 arena phases, stand and hop, Mu deck stand and
    hop in 4 phases). About 4 s, so safespots.test is a check now (SAFESPOT gate removed).
- The Archer novice's climb plan lost with the lip buck (0/5, 336 s). Searched again
  (WAYSEARCH=1 BUILDS=6 SKILL=novice): floor plan 10/10 fresh, 176.3 s; t2sweep archer
  novice 5/5 in 176.5 s against the 180 s cap (3.5 s margin).
- Not done: narrator hints for the three new air rides (owner rule: every new skill is
  hinted); drafts in HANDOFF-session28 for the owner to approve before voicing.
  / proof: unit 569 pass, 0 fail, 2 skipped; banned words, typecheck, hotcheck, build, single
  file (461.6 kB), secret scan PASS (7 of 7 ran).

## Session 29 (2026-12-14), batches 133-136: release build
Owner 21:40: "you can do the 4, no fresh player except me. gemini music. add in a logo at the
start of a stylish V in tune with the game theme and a splashart menu ... create the zip,
screenshot, cover page, itch page." Read as: the three ride-hint drafts approved; the owner is
the only fresh-player tester; music credited as Gemini.
- 133: ride hints n.ride.warden / prism / roach (NL 118-120), once each after the first ride
  on that boss's air (World.bossRides by source, set where inBossAir finds the air). Wording:
  the drafts trimmed to the 18-word cap and the it-rule ("goes with the air"; "So does dust
  that holds its drift"; "Drifting dust is not driven, but lifted"). Voiced, Edwin take K
  (376 of 376 clips). bossAir.test: ride counted for its boss only, hint marked; mutation
  (Warden hint unmarked) fails it. fourthWall.test indexed Wall4 by name (lines now follow it).
- 134: src/core/intro.ts, CONFIG.intro (switches on, logoOn): felt V logo (3.4 s, tap or
  Enter skips) then the splash (carpet forest, sunbeam, the hero dustball, Mu filling the
  right with its eye pulsing, title) under a see-through "Tap to begin" card. Baked once,
  per frame only drawImage, motes and the eye (hot-checked). ?scene= harness keeps the plain
  card. intro.spec (e2e): mutation (splash not closed) fails it.
- 135: cause: release screenshots showed "Hold J" over "Jump against a wall" (follow glyphs
  all at p.y - 58 or - 76) / removed by: follow glyphs stack, CONFIG.world.glyphFollowPx 58,
  glyphStackPx 29 / proof: glyphStack.test fails on the old code, passes now.
  scripts/release-check.mjs: unzips mu-jin.zip, serves it from /html/<id>/ like itch, plays
  logo, splash, tap, cold open, all 12 rooms and Mu's fight; again with music/thicket.mp3 and
  narrator/n.open.home.mp3 blocked.
- 136: docs/STORE.md (page settings, text, credits, AI disclosure, devlog).

## Batch 137 (2026-12-14): owner playtest fixes
Owner 22:21: "no explaination on jump and drift"; "some of the trap are almost at the edge of
drift too much of a difficulty"; "the captions block sight". Chose: captions "fit to bar, bar
grows"; traps: floor vent, sparking wires, gaps drifted across; jump line approved.
- cause: narrator caption sized to the window (19 px, 80vw) wrapped to 3 lines on a 780x360
  phone and covered 57 px (19%) of play / removed by: captions sized to the view (CONFIG.captions)
  inside the letterbox bars (narrator bottom, Mu top); bars grow to hold 2 lines (doc.barPx);
  bars come in for either speaker / proof: captions.spec 3 of 3 (780x360, 1366x768, 1920x1080).
- cause: drift lesson waited for a free voice after a fall: measured 0.1-5.4 s after his first
  landing; jump had no narrator line / removed by: drift lesson offered on the first hub step;
  drift plate follows him in the air until his first drift; n.tut.jump in the cold open at
  7.5 s if he has not jumped (Edwin take K, 377 of 377 clips) / proof: teachEarly.test 3 of 3
  (both lesson tests fail with their trigger switched off).
- cause: crossing windows (drift launch points that clear a live hazard): R1 vent 15 of 22 px
  (hanging fibre wall 28 px from its pull), R1 strip 2600 (280 wide) 95 px, R9 sparks 105 px /
  removed by: vent 890 -> 930, ventPullReachPx 50 -> 20; strip 280 -> 200; sparkReachUpPx
  60 -> 45 / proof: crossings.test (new gate, driftWindowPx 150 or 0.6 of a shorter launch
  surface): vent 90 of 92, strip 175, sparks 180 each.
- Tests changed with the game: traps.test "near" inside the new reach; coldOpen.test counts
  the jump lesson apart; teach.test counts cold-open lines as played; glyphStack 4 plates.

## Batch 138 (2026-12-14): the two leftovers from the playtest (owner 23:09 "fix only these before merge")
- cause: the doc scale bar and "1 mm" label sat 22-40 px under a creature's feet, inside the
  bottom letterbox bar where the subtitle sits / removed by: when the bar leaves less than
  CONFIG.doc.scaleUnderPx under the feet, the scale bar hangs under the species card instead
  (above a big creature it would cover the body) / proof: docScale.test (fails with the move off).
- cause: on touch screens the view was centred and the button diamond (232 px wide plus a
  24 px margin) sat over its right edge / removed by: View.fit keeps a band right of the view
  for the diamond: view pushed left first, diamond shrunk to fit (never below 44 px buttons),
  then the view shrunk (780x360: view 606 px wide, was 640) / proof: touchBand.spec 3 of 3
  (780x360, 780x310, 915x412); framework touch test still passes.
- Batch 137 follow-up (needed for the merge): the jump lesson was fetched only when spoken
  and played as a clip 0 times in framework.spec (clipsPlayed 3 of 4, CI run 158 failed it):
  renamed n.tut.jump -> n.open.jump so it is decoded at boot with the cold open's lines;
  framework.spec expects 4 cold-open clips / proof: framework.spec "imu line" passes, 4 of 4.
- CI run 159 (63b8580): narratorFiles.spec expected 3 boot-decoded clips (2 with one blocked);
  the jump lesson is now the fourth n.open. clip: 4 and 3. Test-only commit.

## Batch 139 (2026-12-15): the grown caption bar hid the dustball (owner's phone screenshot)
- cause: batch 137 grew the letterbox bars to hold two caption lines; the bars draw over the
  view, and the floor is the bottom 60 px of it, so on the owner's S25 in Chrome (about 780x273
  CSS px with the address bar) the bottom bar was 78 px and covered the floor and the dustball /
  removed by: the bars keep CONFIG.doc.bar (40); View.fit keeps a strip under the view for the
  rest of two caption lines and shrinks the view to make room (captionStripPx); the caption
  sits in bar plus strip / proof: captions.spec 4 of 4 incl. 780x273 (docBar 40); with batch
  138's code it fails at 780x273 (docBar 78).

## Batch 140 (2026-12-15): the open items after the merge (owner 06:41 "solve the open portion")
- cause: CI runs 161 (d6df2e8) and 162 (b187d82) each logged one long frame in Mu's fight
  ("r1 mu4 off": 152.2 ms and 73.8 ms) with all of it in world.secMs[7] (parts
  .../151.2/0.0 and .../73.4/0.0), the section that holds impact, leaveRemnant and narrate.
  narrate's callback (world.onNarrate) wrote the save to localStorage whenever a narrator
  "first" mask changed; doc.onSeen did the same in the hit section. Probe on b187d82 (Chrome,
  setItem timed): 6 storage writes inside 3200 steps of the mu4 fight, 4 from onNarrate and 2
  from doc.onSeen. Storage writes are synchronous. Not proven: that the write itself took the
  74/152 ms on the runner (0.0-0.3 ms here); it is the only non-arithmetic call in that section /
  removed by: SaveStore.soft() marks those two changes as waiting; they are written by the
  next hard save (gains, rest, loadout, remnant: unchanged, decisions 73 and 75) or by flush()
  on the pause menu, a room change under the fade, a hidden tab and pagehide / proof:
  saveQuiet.spec (0 writes through 600 fight steps with a change waiting, 1 write on pause,
  1 on hidden tab; with onNarrate's write put back it fails), save.test 2 new cases.
- Not fixed, cause unknown: run 162 shard 1 "r1 stress off" 27.3 ms, all in arena.step
  (rest=27.2), no event mark, seen once in runs 160-162. The same runs' blank-page control
  was 24-27 fps (runner capped), so it stays "not proven" either way.
- cause: the touch Pause button showed the menu title "Paused" (about 52 px of text in a
  44 px box), and "Ability" (46.5 px) was wider than a button shrunk to 44 px by batch 138 /
  removed by: the button shows a "II" mark with aria-label "Pause" (strings pause.button,
  pause.buttonMark); button labels scale with the button (min(15px, --btn * 0.26)) / proof:
  saveQuiet.spec "every touch button label fits" at 844x390 (failed before: Slash 39.7 of 40
  with a 4 px margin, Ability 46.5 of 40).
- Local: check 7 of 7 (unit 579), e2e saveQuiet + framework + touchBand + captions 25 of 25.
- CI run 164 (c90a0c1, batch 140): checks job failure, 1 of 57 e2e: saveQuiet "every touch
  button label fits": "Ability" 41.7 px of 38 on the runner's wider system font (35.4 here).
  Perf jobs skipped. Fixed in batch 141 (labels at --btn * 0.22).

## Batch 141 (2026-12-15): the owner's phone video and two reports (07:04, 07:17)
- Owner decision 2026-12-15 07:1x (asked as options): "fill the whole screen", "without the
  caption blocking the bottom. lift the playing screen on the black bar for caption".
- cause: the video (2340x1080, page 748x360 CSS px beside the camera cutout) shows the picture
  at 572x322, 66% of the screen: View.fit kept the view 16:9, shrank it for the caption strip
  (batch 139) and again for a free band right of it for the buttons (batch 138) / removed by:
  on a touch screen in landscape the view keeps its height and widens to the screen
  (View.logicalW, VS.w in core/viewSize.ts, up to CONFIG.view.touchMaxWidth 1800; rooms are
  at least 1920); it shows more of the room. Cameras take the width (Camera.setViewW);
  screen-space drawing (fills, fades, letterbox, chapter card, stamp, Heat bar, arena card,
  ending, felt finish, felt chunk range) uses VS.w; the cold open's stage edge is the view's
  edge (Mu waits, stops and leaves past what is seen). The see-through buttons sit on the
  picture, the diamond at most half the screen's height (diamondMaxScreenK), never under
  44 px. Desktop and non-touch: unchanged, 960. The caption strip under the picture stays /
  proof: touchFill.spec 6 of 6 (780x360, 748x360, 780x273, 915x412: full width, 85%+ of the
  screen, no stretch, buttons on screen and 44 px+; all 12 rooms at both ends never show past
  the room; cold open Mu out of sight; desktop 960). touchBand.spec removed: the game changed
  on purpose (its rule, buttons clear of the view, is the one the owner replaced).
  Not measured yet: frame time on the S25 with the wider picture (about 30% more pixels).
- cause: "i see neither save point nor continue button": only the hub's nest had a plate
  ("↑ Rest", gone after the first rest); a returning player's title said "Tap to begin" and
  resumed silently; no New game in the UI; nothing said a rest saved / removed by: every
  nest shows "Lint nest" within nestSeePx (320) and "↑ Rest and save" in reach; a rest shows
  "Saved at the lint nest." (only if the write succeeded); with a save the title says "Tap to
  continue" and has a "New game" button (second tap erases, decision 74) / proof:
  continue.spec 1 of 1.
- Local: check 7 of 7 (unit 579, 477.9 kB); e2e framework, captions, touchFill, saveQuiet,
  continue, intro 31 of 31.
- Queued, not started: batch 142 bestiary on the title (owner 07:19, 07:20: the in-play
  species card stays; the bestiary is for players who missed it; data and image of enemies
  defeated).
- CI run 165 (id 49421040045, 4ec8eb0, batch 141): checks job success (unit 579, e2e 61 of
  61). Perf: failure. Game gates PASS on 3 of 3 shards (p95, worst, heap, fights, sounds, warm
  draw); perf-pool success. Runner controls FAIL on 3 of 3 (blank page 23-24 fps, rehearsal
  capped). "No frame over 25 ms after boot" FAIL on 2 of 3: mu settle 60.6 ms (draw 49.4,
  first draw after the scene change, marks 200,7), mu off 33.1 ms (world 33.0, sections sum
  0.3), r2 mu settle 44.8 ms (sound 19.3, draw 21.1). None in world section 7 (the narrator's
  save write, 1 per run in 161 and 162); three shards is too few to call that proven.
  Causes of these three: not named.

## Batch 142 (2026-12-15): bestiary; the species card over Mu's dock
- Owner decisions 2026-12-15: 07:19 "a bestiary at title screen that keep data and image of
  enemies defeat"; 07:20 the in-play species card stays ("good"), "bestiary is for those who
  miss it"; 08:18 do items 3 and 4 of the last report; 08:21 "i dont need number of time
  kill. bestiary just to show after meet them"; 08:21 "also in the pause menu".
- Bestiary (CONFIG.bestiary.on): a "Bestiary" button on the title and in the pause menu opens
  a list of the 11 species. One met (the field guide's saved bits, keys doc and doc2; nothing
  new in the save, so older saves fill in) shows its card title, Latin name, two lines and its
  picture drawn by the game's own sprites (game/bestiary.ts drawSpecimen); the rest show
  "? ? ?  Not met yet." On the title the sprites bake when the list first opens (rebake(),
  the loading card's own bake; 223-409 ms here in Chrome). Space/Enter does not start the
  game while it is open; Escape closes it before the pause menu. "New game" erases it with
  the save (assumed; not asked). Proof: bestiary.spec 1 of 1 (0 of 11 on a first visit; 9 of
  11 with pictures non-blank for a save with those bits; pause menu the same; the game
  starts after the early bake), bestiary.test 3 of 3.
- The pause menu scrolls when it is taller than the screen (it gained a button).
- cause: the species card's back was 62% opaque, so Mu's dock showed through its text in the
  Mu fight / removed by: CONFIG.doc.cardBack 0.86 / proof: screenshot from the build
  (store shot 5).
- Not changed (item 4, second half): on a phone the buttons sit over Mu's body in the
  opening. Measured at 748x360: the buttons start 846 game px from the view's left; desktop
  shows 960. So they cover 114 px that desktop shows and 205 px desktop never shows; they are
  see-through and the dustball and the family are left of them.
- Local: check 7 of 7 (unit 582, 483.4 kB); e2e framework, continue, intro, bestiary,
  touchFill, saveQuiet 28 of 28.
- CI run 166 (id 49429800819, 2c42705, batch 142): checks job success (unit 582, e2e 62 of
  62). Perf: failure. Runner controls FAIL on 3 of 3 (blank page 23-24 fps, rehearsal
  capped). Shards 1 and 2: no other FAIL. Shard 3: "worst <= 25 ms" FAIL in r1 rush (one
  37.6 ms frame: draw 29.5, world 8.0) and "no frame over 25 ms" FAIL, 2 logged (that one
  and r2 stress settle 60.3 ms, 59.5 in arena.step). perf-pool success. Causes not named.

## Perf ladders 1-4 (2026-12-15, branch perf-ladder on batch 142's code; owner 09:00 "probe find
## and solve. start from most simple cause to more advance")
- Correction: the perf job did not start failing at run 154. It failed in every run from 117
  to 166 that ran it (runs 151 and 153 were trace runs with perf skipped).
- Ladder 1 (run 167, blank page, 8 browser set-ups, twice): runner = "Apple M1 (Virtual)",
  3 CPUs, GPU "Apple Paravirtual device". Headless (any flags, GPU on, off or software):
  27-43 fps with frame intervals on multiples of 16.7 ms. Vsync off: 21-24. Headed: 47-54.
- Ladder 2 (run 168, 7 min): load average fell 32 -> 1 (the job's own setup: provjobd, node,
  npm); the fixed JS loop stayed 109-142 ms, yet the headless blank page fell 45 -> 17 fps
  while WindowServer sat at 99.8% of a core. A page drawing a fixed canvas scene: headless
  17.8-18.6 fps, headed 60.0 fps (1201 frames in 20 s, twice); a headed page that draws
  nothing 39-40 fps. Own work per frame never over 8.7 ms in 5,431 frames with no game.
- cause: the perf gate ran in headless Chrome, which on this runner presents 17-45 fps
  whatever the page does; and its runner-cap control was a page that draws nothing, which a
  headed window also runs under 58 / removed by: the perf project runs headed on macOS
  (playwright.config.ts); the runner-cap control draws a full canvas each frame, same 58 limit
  (the blank page is still logged) / proof: run 169 (headed): fps pooled 59.63-59.97 in 6 of
  6 scenes (was about 20-40), gpu rehearsal not capped 3 of 3 (3.2-3.4 s; it had hit its 8 s
  cap in every headless run), drawn-page control 59.8-60.0 in 6 of 6; run 170: drawn-page
  gate PASS 3 of 3, rehearsal PASS 3 of 3.
- Not solved: frames over 25 ms. Headed runs 169 and 170 (6 shards): 10 logged, 8 of them in
  round 1 (the first time each scene runs) and 2 in round 2; 6 of the 10 are draw time
  (26-82 ms, drawParts 0 and 3). "Worst <= 25 ms" failed only on round-1 samples in run 170.
  Cause not named. Disproved here: assigning a decoded music buffer to a source node (0.0-0.1
  ms for all 17 tracks in Chrome on Linux). Invalid tool: ladder 4's worker "stall watcher"
  (about 11,400 gaps over 20 ms per shard, so not an idle clock); its verdicts are removed.
- The long-frame line now splits "sound" into speech and music and carries a wall time.

## Perf ladders 5-6 (2026-12-15, branch perf-ladder; owner 10:53 quoted the open slow-frame item)
- Round effect, headed runs 169-170 (126 samples): worst frame over 5 ms in 15 of 42 round-1
  samples, 4 of 42 in round 2, 4 of 42 in round 3.
- Ladder 5 (run 171): load average per sample; shard 1 started at once, shards 2 and 3 waited
  for a 1-minute load average under 3. Shard 1: load 84.3 at the start, 46.9 -> 13.8 through
  round 1; frames of 31.8 and 39.4 ms; job failed. Shards 2 and 3 (waited 135 s and 361 s):
  0 FAIL lines, worst frame 0.3-7.4 ms in every round, the same first use of every scene.
- cause: the perf test began while the 3-CPU runner was still busy with the job's own setup
  (npm ci, build, browser download; load average 15-84 at the start in runs 171-173) / removed
  by: every shard waits for a load average under 3 (at most 6 min) before it starts; no gate or
  limit changed / proof: run 172 (all waited): 2 of 3 shards with 0 FAIL lines, the third 1
  (below); run 173: every job success, 0 FAIL lines in 3 of 3, the run's conclusion "success"
  (the first in runs 117-173). "First use of a scene" was the wrong lead.
- Still open, rare: run 172 shard 3, "r1 mu settle", one 100.6 ms frame, all of it world
  drawing (drawParts 100.4/0/0/0), on a quiet machine. 1 frame in 8 quiet shards (171 s2-s3,
  172, 173). "mu settle" also logged slow frames in runs 161, 165, 169 and 170 on busy
  machines. Cause not named.
- Ladder 6 (run 173), idea tested and wrong: a room's backdrop screens are baked again on each
  entry and the far ones are first drawn when the camera reaches them. Control shard: 28 such
  first draws in play cost 0.1-2.6 ms (median 0.3). CONFIG.perf.primeChunks (draw each once
  after the bake) is left OFF; the first-draw log stays in the perf run.
- Final run on this code: CI run 174 (id 49464481379, 5cf0ee4): conclusion "success". checks
  (unit 582, e2e 62 of 62); perf 3 of 3 shards with 10 GATE PASS and 0 FAIL lines each (waited
  285-325 s, load 64-87 at the start); pooled fps 59.68-60.00 in 6 of 6 scenes; worst frame of
  the 63 samples 20.1 ms. Logged and allowed by the gate: one 153.4 ms frame during boot
  (shard 3). Room-screen first draws: 84 in play, median 0.4-0.5 ms, max 15.3, none over 25.
- Release check on the 5cf0ee4 zip: 11 of 11. Store images retaken from it.

## Batch 153 (2026-12-26): playtest as many kinds of player, one thread per fault (branch playtest-fixes, on post-jam 40251c2)
- Players: random masher (every room and gain stage), slow reader (stands still on arrival), quitter, rester, leaver, dier (every room and boss), every weapon in every room and arena, loadout fiddler; in the browser: keyboard only, mouse chords, touchscreen laptop, phone fingers and rotation, blocked storage, sound and Web Audio, save-code user, idle newcomer, five screen sizes. Scripts: tools/playtest (copy the .txt files to tests/unit/zz_*.test.ts to run).
- Fixed, each with a test that fails on the old code: ending lost after quit, rest, leave or death; fall out of the world at Mu's gate; no ceiling (Wire over boss gates); hit on arrival (CONFIG.arrive); stuck Slash from a mouse chord; keyboard menus and the save-code box; save code half-loaded; touchscreen laptop treated as a phone; no sound, music or flash switches (CONFIG.calm); goal line, boss name, room stamp, gear card unreadable or overlapping; shouts that led into the attack (Elite, Matriarch, Warden, Prism, under Mu's lip); family drawn twice; ending replay after its end screen; browser voice left paused.
- Existing tests changed on purpose: readability and goalLine (family goal line), continue.spec (wording), shout "quiet until" (place), bots.ts PERCH_GATE 400 to 370 (ceiling).
- Known, not changed: the Saved notice can cover the start of the species card's title on a 748x360 phone; quitting during the ending's footsteps, broom or fade replays it; the prototype float (floatOn) is still off.
- Owner 2026-12-26 22:48: the arrival grace and the species card 14 px lower are "both ok merge in": merged to main. This also brings in batches 140-152, which main (b187d82, batch 139) did not have.
