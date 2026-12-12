# MV-04 "Full World Art, Sound Design and Original Music": state and restart point

- Branch `jump-metroidvania`, worktree `~/dev/jump-metroidvania`. **Baseline `048c2ca`** (verified clean, B3 + door fix).
- Not pushed. Push only after the user approves the delivery.
- Brief: `dist/mv04/briefs/MV-04.txt` (copy of the attachment). Shared agent context: `dist/mv04/briefs/CONTEXT.md`.

## Baseline evidence (outside git, dist/mv04/)
- `baseline-src/`: `git archive 048c2ca`, served on :8181 for before/after.
  - Its `dist/works/gallery` holds 118 baseline shots (menus, play, rooms).
  - Its `dist/works/clips` holds 7 replay clips with checksums.
- `before/<ROOM>/`: every room per camera cell (native and x3) plus stitched `whole.png`. Seeded, from `tools/works/art/shots.mjs`.
- `baseline-perf.log`: all rooms draw p50 0.8 / p95 1.5 / max 3.6 ms; step+draw p50 0.9 / p95 1.6 ms; display-rate replays identical.
- `baseline-{door-audit,reach,routes,smoke}.log`: doors sealed; reach OK; routes 12/12; browser smoke 41/41. Private ledger: `dist/mv04/LEDGER.md`.
- `refs/b3/`: the approved B3 frames, sheets and notes (from the MV-03 archive).

## Architecture (committed)

| Commit | What |
|---|---|
| `8de83b2` | Per-room art modules `js/works/art/rooms/<ID>.js` (null = pre-MV-04 environment, B6 = protected B3, pixel-identical). Hooks `FOES`/`BOSSES`/`PROPS`/`FRAMES`/`HERO` in `js/works/art/actors.js`. Art contract `js/works/art/README.md`. Shots tool `tools/works/art/shots.mjs`. |
| `aa2e4f3` | Look test covers all 24 art slots; art never draws `Math.random` (camera shake's 2 pre-existing draws excepted) and never changes play. |
| `c29c73a` | Actors package entry `js/works/art/actors/index.js`. |

## Staffing (who did what; filled in as work lands)

| Role | Agent | Scope |
|---|---|---|
| Integrator, engineering, tests, reports | Claude Opus 5.5 (this session) | infrastructure, wiring, verification, delivery |
| Visual lead | Codex gpt-6.3-astra (medium): first `BIBLE.md` draft and `palette.js`, then usage limit. Continued by Claude Opus 5.5 (high), authorised by the user | `BIBLE.md`, palettes, district painters, slice rooms |
| Actors artist | Codex gpt-6.3-astra (medium): stopped at start on the usage limit, no output. Done by Claude Opus 5.5 (high), authorised by the user | foes, Registrar, NPCs, props, hero gaps |
| Audio director/engineer | Claude Opus 5.5 (high) | engine, sound design, ambience, score, mix, analysis |

## Progress log
- 2026-12-12: baseline verified and captured; infrastructure committed; wave 1 launched (lead, actors, audio).
- 2026-12-12 16:03: the actors artist stopped on a Codex usage limit (resets 18:41). It will be re-launched then; no substitute model.
- 2026-12-12 16:05: the visual lead also stopped on the Codex limit, after a first `BIBLE.md` (world rules, district recipes, painter interface) and `palette.js`. Re-launch briefs: `dist/mv04/briefs/{lead,actors}-task.md`. A scheduled resume at 18:46 re-launches both.
- 2026-12-12 ~16:10: the user authorised another agent to draw while Codex is limited. The visual lead and actors roles went to Claude Opus 5.5 (high). The 18:46 scheduled resume gives Astra non-overlapping visual work.
- 2026-12-12 ~16:15: user: "when Astra resets, let him update the Claude style; don't stop anything". At 18:46 Astra becomes art director over the Claude-drawn work. Running Claude tasks are never stopped; Astra edits only files whose Claude task has finished, and writes direction notes for the rest.
- 2026-12-12 16:40: visual lead (Claude) done and committed `90c5042`: complete bible (24-room plan with sonic signatures, B6 staging §7, geometry §8, painter API §9), district painters, slices A2 B4 C5. Three Claude district artists launched (Intake A1 A3–A8; Vertebrae B1 B2 B3 B5 B7 B8; Registry C1–C4 C6–C8), brief `dist/mv04/briefs/district-task.md`.
- Shots tool made exactly reproducible (`81dcf32`); `dist/mv04/before` re-shot with it (`before-v1` = the first, jittery set). The stray pixel at (0,0) in shots is the mouse crosshair at the headless mouse origin (pre-existing).
- Pending for the integrator/UI pass:
  - B6 staging (BIBLE §7): operator cast shadow, head differentiation, scale echoes, backdrop translate. These need drawing, so they go to Astra/the art director.
  - Boss bar placement: B6's bottom bar covers the two floor-level faces.
  - The UI artist must wait for the audio agent to release the menu files.
- 2026-12-12 16:50: actors artist (Claude) done and committed `c212772`. Salvager, Carrier, Tracker, Choir, Registrar (phase staging, faces), four NPCs, all props and hero rest/recoil, plus `tools/works/art/reel.mjs`. Integrator review:
  - strongest: the Carrier and the Voice in the Conduit;
  - weakest: the Registrar (frontal box face), so it is the art director's first target;
  - NPCs too generic.
- 16:55: the integrator added the hooks the actors artist asked for (`848e1d8`, `7e1af58`). They are presentation only and draw the same pixels when no hook is defined:
  - `FOES[kind].dead` plus life times;
  - `FRAMES['<sprite>_returned']` for returned faces;
  - `HERO.death` during the death freeze;
  - `PROPS.lever`.
  
  There is no separate door hook: shutters (`H`) have `PROPS.shutter`, gates go through `sceneArt`/`PROPS.gate`, and room exits are room art. The `e.aggro` request was declined, because it would be a simulation write.
- The UI artist brief is ready (`dist/mv04/briefs/ui-task.md`). It launches when the audio agent releases `js/ui/*` and the boss files. It includes the B6 boss bar restaging.
- 17:05: Intake district artist (Claude) done and committed `2dc5897`, rooms A1 and A3–A8. The integrator's review is in `dist/mv04/notes/integrator-review.md`:
  - clean and readable, but not yet beyond B3 in dread;
  - A8's discard wall is the weakest room in the district.
  
  It is sent to art direction. `mid: null` fix: `e6ed217`.
- 17:20: Registry district artist (Claude) done and committed `b06e090`, rooms C1–C4 and C6–C8. Tests 362/362; the audio agent's new tests are in the tree. This is the strongest district so far.
  - Open items: the red plank tabs read as hazards district-wide; C8 is too calm for the climax; C7's clasp is procedural.
  
  `P.xAt`/`P.yAt` added for the artist (`c9a17b5`).
- 17:35: Vertebrae district artist (Claude) done and committed `053af69`, rooms B1 B2 B3 B5 B7 B8. B6 is pixel-identical to the baseline; tests 362/362. All 23 non-protected rooms now have a first pass.
- 17:45: audio director/engineer (Claude) done and committed `ae7c448`. It covers the engine, 646 recipe-rendered buffers built in Workers at load (no binary audio in git), 24 room ambiences, a 15-cue adaptive score with one motif, the buses and `jump-mv:` settings, and 14 tests. All levels are measured (`reports/mv04/AUDIO.md`); **nothing has been heard by a person**.
  - Intentional difference: legacy `noise()` no longer draws `Math.random`, so in a browser with audio unlocked the simulation's random stream no longer depends on sound.
  - Open: there is no regrow sound. The audio agent asked for a `play('foeRegrow')` simulation event; it is on the polish list.
- 17:50: interface artist (Claude, `dist/mv04/briefs/ui-task.md`) launched, now that the menu and boss files are free.
- 17:55: interim perf with all wave-1 art and audio (`dist/mv04/interim-perf.md`), compared with the 048c2ca baseline:

  | Metric | Now | Baseline |
  |---|---|---|
  | Draw p50 / p95 / max | 0.7 / 1.3 / 9.3 ms | 0.8 / 1.5 / 3.6 ms |
  | Step+draw p50 / p95 / max | 0.7 / 1.4 / 9.0 ms | 0.9 / 1.6 / 5.2 ms |

  - Display-rate replays (a5-pistol, b6-counterweight) are IDENTICAL at 30, 60 and 144 Hz, with jitter and with native RAF.
  - Watch: room entry costs B1 124 ms cold / 95 ms repeat and A8 64 / 59 ms. That is a bake under the travel fade, and it is the art director's to trim. One 9.3 ms frame spike in A8.
- 18:05: **user decision process.** When Astra works, the user wants the Claude version and the Astra version of each item shown side by side, and chooses between them.
  - The Claude version snapshot is `ae7c448`: all rooms, actors and audio.
  - Astra's edits land as separate commits; a comparison page pairs the shots per item.
  - The user's pick is applied per item by restoring files from the chosen commit.
  - Astra's brief now requires per-item separable changes.
- 18:25: interface artist (Claude) done and committed `a5ccbe9`: 77 states with before/after shots (`dist/mv04/shots/ui/{before,r3}/`). The B6 boss bar is at the top, and 0 protected faces are covered (before: 51,948 of 132,275 camera positions).
  - Integrator: clean, consistent and accessible, but restrained, not grotesque.
  - Open: the hearts are red (they clash with the threat accent); the map shows the Vertebrae in red/rose; the JUMP logo keeps its M4 orange gradient.
  
  **The Claude-version snapshot for the user's Claude-vs-Astra comparison is now `a5ccbe9`** (rooms, actors, audio, UI).
- 18:35: **user clarification.** When Codex resets, Astra builds **its own version** (world, actors, UI, style), not a retouch of Claude's. The user then compares the two side by side and chooses.
  - The plan: three Astra instances (WORLD, ACTORS, UI), each in its own isolated worktree from `a5ccbe9`, with its shared code in `js/works/art/astra/` so items are mixable. Brief: `dist/mv04/briefs/astra-version-task.md`.
  - This supersedes `astra-director-task.md`.
- 18:45: Codex is back. The old Astra actors task auto-resumed after the reset; it verified the state and changed nothing. Three independent Astra 6.3 instances (codex gpt-6.3-astra, medium) launched, each in its own isolated worktree from `a5ccbe9`, brief `astra-version-task.md`:
  - WORLD on port 8281;
  - ACTORS on port 8282;
  - UI on port 8283.

## Claude vs Astra comparison (user decides per item)
- Astra WORLD (23 rooms, B6 untouched) and Astra UI (whole interface swap, 10 files) finished; ACTORS earlier.
- All three overlaid on an a5ccbe9 export at dist/mv04/compare/astra-tree (served on 8382): node --test 362/362.
- Page: dist/mv04/compare/index.html (build.mjs). 34 items: 10 characters/props, 23 rooms, 1 interface (79 states x kb).
- Collected Astra sources kept in dist/mv04/compare/astra-files/{actors,world,ui}/ with their NOTES.md.
- Measured difference: B6 boss bar. Claude bar is static (0/132275 static cameras over a face, but the moving weight/worker pass under it on 67+36 of 6152 phase-1 steps); Astra docks the bar per frame (0 overlaps over all recorded steps, six profiles).
- Waiting on the user's picks before integrating anything.

## User decision and extras (2026-12-12)
- User: Astra for everything (world, actors and UI are the default). The Claude version is kept on branch `mv04-claude` @a5ccbe9. Claude's art is reused as extras.
- 147a011 / ce6292f / aa364d2: Astra world, actors and UI applied (byte-identical to the compared tree; 362/362).
- 25ec5a7: new foes Hanged (h, Claude Carrier art), Flayer (f, Claude Tracker art), Crier (w, Claude Conduit NPC art), and THE CLERK boss (Claude Registrar art; two phases, 5+7 HP) through a parametrised boss-registrar.js.
- 8505ffe: room C9 Clerk's Office (cell 8,4, 1x2; door from C6's right ledge; 25 rooms, 34 doors). Foes placed: B2 h x2, B8 f + w, C5 f + w (on the upper plank), C7 h (before the C8 door). Lore plate text fix (the plates showed their ids). The B6 gate wall is now in rooms-b.mjs.
- Checks: tests 365/365; door audit C9 sealed and flush; reach C9 comfortable with the hook, advanced with the sword. Routes: all 3 required pass, with deaths and hits equal to the baseline (B-first 1/7, C-first 0/1, skip-guns 0/1). Browser smoke 41/41. Clerk bot win 45.7 s, 0 hits.
- Two placements were rejected during tuning: a C7 Hanged under the C5 entrance (the bot died on entry) and a C5 Crier on a path block (unavoidable contact).
- be9466a: C9 plate drawn by Claude in Astra's kit (the Astra run hit its usage limit before drawing; it resets 11:41 PM). Tests 365/365.
- Next: user play-test, then the §12 gallery, reports and ZIP. Not pushed.

## Play-test fixes (user report: C2 freeze with a sound that kept going; text shown all at once)

- d4d9bc3 safety. The freeze was NOT reproduced: real Chromium, C1/C2 crossings, three 60 s
  controller fuzz runs, forced 3 s main-thread stalls; no errors, no leak. So every path that
  could cause it is now closed:
  - an audio watchdog after the limiter (silent 0.3 s after frames stop for 0.5 s);
  - late score notes (>80 ms) and spots (>250 ms) are skipped; the transport drops notes missed
    in a stall;
  - the main loop survives a failing frame and stores it in `jump-mv:lastError`.
  Browser-checked: level 0 at the end of a 3 s freeze, no note burst after it, and a thrown
  render error keeps the loop alive.
- 3e44695 typewriter: dialog, plates and scenes type in (42 letters/s) with a quiet tick. A shows
  all, the next A goes on, B closes. Screenshots taken with a mocked controller.
- Open: the user finds some enemy and weapon SFX weak. Not yet addressed.
- Checks: 369/369 tests; routes unchanged; smoke 41/41. Not pushed.

## Play-test 2 (2026-12-12): the user's own data (Zen browser local storage, read-only copy)
- Root cause of the crash found: jump-mv:lastError = Firefox "Can't add events during a curve"
  in bedOp (A5). Fixed in 90328c7, with a strict-rule test. The d4d9bc3 safety net had caught it
  3 times in the play session.
- Save: 19/25 rooms visited. C4-C9 never entered, so no Registrar (final boss), no Clerk, no
  ending ("complete": false). The player thought the Counterweight (beaten first try, 2 hits) was
  the end. Game time 20.8 min, 3 deaths, 11 hits. The A7 lift was blocked 3 times.
- Content density: 26 regular foes over ~100 screens (0.26 per screen); 14 of 25 rooms have no
  foes; B1 is 30 screens with 1 foe. User verdict: "90% of the map is empty, no challenge,
  boring; the music is the best". Enemies and drawing updates to come from the user later.

## "Make it fun" pass (2026-12-12, after play-test 2; user: finish everything before the next play)
- 7cb28f6 kills stay dead for the run (keyed by room and spawn tile; carriers still come back).
- bbf88a4 density: tools/works/foes-plan.mjs (seeded, re-runnable) places foes in groups by
  district (A 1 per 2 screens, B 1 per 2.6, C 1 per 3), on floor runs, near walls, under ceilings.
  Boss arenas skipped; A1/A3/C3 kept calm. HP up: eye 4, piston 5, choir 7, hanged 3, flayer 3,
  crier 5. Counterweight 40 HP and faster; Registrar 14/16/18 HP with shorter rests; Clerk 8/10.
  Every telegraph is still at least 0.5 s (test).
- 1bf5ad2 bosses call reinforcements at phase changes (Counterweight 1 flayer; Registrar 2
  trackers, then 2 flayers; Clerk 2 trackers). Adds die with the boss.
- 7f085d2 signposting: map shows NEXT and OPTIONAL goals (gold pulse on the rooms), rooms walked
  N/25; a NEXT banner after resting, a boss win and the Hook; C3 sign about the swing; Keeper and
  Technician lines point to the Hook Cradle and the Archive Gate; A7 lift message says where its
  lever is.
- fc17532 five Vessels (+1 max health each) behind cracked faces: A8, B2, B5, B8, C4. Kept in
  the save; a Vessels row on the completion card.
- e28ed21 fighters and shooters keep 13 tiles from doors (only salvagers may stand near one);
  C2 (Technician's rest) only salvagers/trackers; B5 entry from A2 is the ledge a jump reaches.
  Route bot: an exit move that throws it straight back counts as failed.
- bf0f682 a trial in A8: past the cracked wall the gate shuts, 3 waves (trackers, flayers); the
  sniper and its module appear when the last wave falls. At most 2 flayers, criers, choirs a room.
- Foes now: 160 in the maps over ~100 screens (was 26), plus boss adds and trial waves.
- Checks at bf0f682: 376/376 tests; routes all 3 reached twice (deaths 0-1); reach all REACH C8;
  door audit A8 gate flush; browser smoke 41/41 (at e28ed21+trial); trial screenshot checked.
- Open: SFX remake (all gameplay sounds; menu sounds and music kept) delegated to Astra at its
  usage reset (23:46). Not pushed.
- C9 Clerk's Office: Astra's painting (finished after its limit lifted) replaces Claude's stand-in
  plate; room map unchanged; 376/376 tests.
- 6668ba5 SFX remake by Astra 6.3 (Codex gpt-6.3-astra; cherry-picked from t3/remake-gameplay-sfx
  c5826c8, based on 9ec8eab): 108 gameplay effects rebuilt, 14 new foe cues (Hanged, Flayer, Crier
  have their own warnings, hurts, deaths; the Crier warns once per volley), quieter idle chatter,
  ambience refined in all 25 rooms. Music and the five menu sounds byte-identical. Astra's renders
  and NOTES.md copied to dist/mv04/audio/sfx-v2/ (untracked). Nobody has listened to them yet.
- Checks at 6668ba5: 377/377 tests; routes all 3 reached (bosses won); browser smoke 41/41; perf
  display rates PASS. Not pushed. Next: user play-test 3.
- Trial fix: A8 trial foes hunt (the leash home of trackers and flayers follows the player), so
  none idles out of reach over the pits and stalls a wave. Showcase clips (bot input, seeded):
  fun-kills-stay, fun-vessel-map, fun-trial, fun-brawl-b2, c9-clerk; the brawl helper fires only
  when the gun can fire (no dry clicks). Replay accepts the 'map' action.
- Review media (untracked): dist/mv04/showcase/sound-tour.mp4 (every new sound, labelled,
  peak-normalised) and fixes-reel.mp4 (7 clips with title cards, game mix, browser replays with
  matching checksums, audio rendered offline). Nobody has listened to them yet.
- Checks: 377/377 tests; routes all 3 reached (C-first boss won, deaths 0; skip-guns boss won).

## 2026-12-13: one worktree, developer editors

- Pushed codex (MV-04 state, was jump-metroidvania) and claude (was mv04-claude) to origin before
  the move. One worktree now: ~/dev/jump with main (untouched), codex, claude. The four t3 worktrees
  were removed (untracked files saved to dist/old-worktrees/*.tar; Astra's SFX branch kept as the tag
  archive/t3-remake-gameplay-sfx). The ~/dev/jump-archive backup folder went to the system Trash.
  Review media moved to ~/dev/jump/dist/.
- Developer editors (http://127.0.0.1:8081/editor/): a room editor (paint tiles, foes, items; new
  rooms on the world map with doors; validate, save, play-test) and a character editor (pixel art,
  palettes, frames, onion skin, mirror; PNG/JSON import, PNG sheet / JSON / js/sprites*.js export;
  a character can become a new enemy type, glyph 1-9, with a proven behaviour, own name, health and
  look). Data: js/works/custom-data.js, saved by the dev server (POST /__dev/custom, loopback and
  same origin only) which runs author-works.mjs (--check to validate only); a failed check restores
  the file. New rooms take their district's sky, terrain and ambience; their back wall is bare until
  painted. Empty data = the shipped game, byte for byte (tests/editor-custom.test.mjs).
- Fix: a developer run (debug overlay `?works=new&room=`, the editors' play-test) no longer clears the
  player's save when it starts.
- Checks: 383/383 tests; browser smoke 41/41; route bots 12/12 reach their goals, but the fixed-step
  determinism check fails (C-first at 30/144 Hz and jitter differ from 120 Hz). It fails the same way
  at 9f1793d without the editors (4 of 4 differ there), so it predates this work; open.

## 2026-12-13: full art freedom in the editors, fullscreen by default

- The game fills the window (integer scale when it fits) and enters fullscreen on the first click or
  key (a browser rule: a gamepad button cannot start it). Settings › Video keeps the options.
- Art editor (was the character editor): drawings up to 512 x 512, brush size, circles, kinds
  (character, boss, block, scenery, backdrop, weapon). "Use it in the game": enemy or boss (size 1-4,
  health up to 999, boss bar while near, stays beaten for the run), block (a drawing over a game
  tile that behaves like it), or a redraw of any game sprite or enemy kind (hero poses, weapons,
  shots, pickups...).
- Room editor › Art layers (Tab): drawings on a room's sky, back and front layers with position,
  size, depth (parallax), see-through, repeat, mirror and animation; own sky colours; hide the back
  wall. The editor shows the game's baked art under them.
- Runtime: js/works/custom-art.js; checks: checkArt in tools/works/custom-apply.mjs. Empty data is
  still the shipped game (tests/editor-custom.test.mjs, now 8 tests).
- Checks: 385/385 tests; browser smoke 41/41; in-game check of a test room with a sky, moon,
  repeating towers, brick blocks, a 3x boss with its bar, a redrawn enemy, hero and pistol: no errors.

