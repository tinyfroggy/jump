# Test results

All results come from the final build on branch `jump-metroidvania`, regenerated on 2026-12-12 after the last room polish. Raw outputs are in `media/evidence/` and `media/routes/`.

## Unit and rule tests: `npm test`

**339 / 339 pass, 0 fail** (about 27 s; `node --test tests/`).

- **255 base-game tests are unchanged.** They prove the original game behaves the same outside this mode:
  - approval 17, arsenal 12, camera 12, chapter 20, controller 19, deflect 13, dummy 11, levels 20, m41 9;
  - m4-pad 2, m4 21, mg-ground 14, movement 21, seqcourse 3, stability 6, switching 12, sword 18, weapons 25.
- **84 Unending Works tests:**

| File | Tests | Covers |
|---|---:|---|
| works-bosses | 7 | Each arena wakes, shuts its gates, telegraphs for at least 0.5 s and hurts a passive player; a death resets the boss; Counterweight and Registrar (all 3 phases) beaten by scripted input; the RPG is locked until B6 falls |
| works-camera | 1 | The Registrar core is on screen for more than 90% of the win; the focus clears after it |
| works-death | 11 | Combat death goes to the last rest, healed, with encounters reset and progress kept; environmental failure goes to a foothold with no HP loss and no room reset; recovery stays in the arena during a boss attempt; no corpse run |
| works-doors | 5 | Every door pairs both ways (including the lift and the hatch) and lands at the matching opening; doors never refresh the Hook; shutters open from one side |
| works-framerate | 3 | The same inputs give the same result at 30/60/144 Hz and with jitter |
| works-guns | 6 | Guns are found in the world and kept permanently; only owned guns switch |
| works-hook | 11 | Ownership; the latch charge and its refresh rules (miss, cancel, hit, landing, point-blank latch, rest, respawn); never part of the arsenal; bindings do not overlap |
| works-modules | 8 | Six finds, capacity 3 and costs; exact rejection reasons; equip only at a rest by real input; each module's effect |
| works-reach | 3 | Analyser self-check; every entrance × gear × tier can leave with no dead ends; required routes reach C8 without the MG, RPG or sniper |
| works-rooms | 3 | Brief placements (rests, guns, modules, Hook, NPCs, bosses, a single start); lore and NPC data complete |
| works-save | 5 | Atomic writes; reload restores all progress; no duplicate rewards; corrupt data falls back safely; no currency and no corpse run |
| works-storage | 4 | The build namespace is `jump-mv:`; a full session never touches earlier builds; no bare keys; no direct localStorage use or clears |
| works-ui | 15 | Title menu (Continue / New Game confirm / Settings / Training / Credits), pause, map, rest menu, scenes, dialogue |
| works-zones | 2 | Room metadata, bakes and district IDs agree; each district kit has full terrain, parallax planes and emblems |

## Browser smoke: `tools/works/browser-smoke.mjs`

**41 / 41 pass** in headless Chromium against `http://127.0.0.1:8081/`.

- **Title and menus:** Continue/New Game, Settings, Training and Credits open.
- **Keyboard and mouse:** play, pause, the map and the rest menu work.
- **Mocked standard gamepad:**
  - A starts and pages the scene; the left stick moves the hero;
  - Start pauses; the D-pad picks Map; B closes it.
- **Errors:** no page errors and no console errors.
- **Storage isolation**, with keyboard and gamepad separately:
  - every write uses `jump-mv:`;
  - `localStorage.clear()` is never called;
  - all 9 legacy sentinel records are unchanged;
  - no foreign keys appear.

## Routes played with real inputs: `tools/works/run-routes.mjs`

**12 / 12 runs reached their goal.** A bot drives held keys or pad buttons; it does not teleport. Details are in ROUTES.md.

| Run | Result | Moves | Deaths | Registrar |
|---|---|---:|---:|---|
| C-first (hook, no guns) | reached | 57 | 0 | won, 113.6 s, 0 hits |
| B-first (detours B4, B7, B8) | reached | 173 | 1 | won, 113.9 s, 0 hits |
| Skip sniper and RPG | reached | 131 | 0 | won, 113.6 s |
| Gamepad A1>A2>A3 | reached | 14 | 0 | n/a |
| C-first at 30 / 60 / 144 Hz and with jitter, step-decided | reached; identical to 120 Hz | | | |
| C-first at 30 / 60 / 144 Hz and with jitter, frame-decided | reached | | | |

The Counterweight was beaten by input in 80.6 s, with 0 deaths, 1 hit and 5 reflected blows (`works-bosses`, clip `b6-counterweight`).

## Reachability: `tools/works/reach.mjs`

- **Checks:** 852 room/entry/inventory checks; 0 with no way out; 0 stuck pockets.
- **Trajectories:** 4265 captured from the real physics; the analysis took 43.7 s.
- **Gates and bypasses:** each gate and bypass was checked per inventory (sword, +pistol, all guns, +hook) and per skill level (comfortable/advanced).
- **Door entrances:** `node tools/works/walk.mjs all` enters every room from every door; all 66 entries are safe.

## Performance: `tools/works/perf.mjs`

The renderer was SwiftShader software GL in headless Chromium 159, with a 1920x1080 viewport. Each room was measured twice, with 240 draw frames and 240 step+draw frames per run.

| Measure | p50 | p95 | Max | Over 16.7 ms |
|---|---:|---:|---:|---:|
| Draw (ms) | 0.7 | 1.2 | 3.5 | 0 |
| Step+draw (ms) | 0.8 | 1.2 | 3.1 | 0 |

- **Room entry, first visit:** median about 25 ms. B1 is the slowest at 160 ms.
- **Heap:** flat across three tours, 4.7 → 5.6 MB.

## Media

- **Clips:** 7 / 7 recorded and replayed with matching checksums and 0 page errors.
  - a5-pistol, a4-death-rest, a8-hazard-return, c3-hook;
  - b6-counterweight (84.5 s) and c8-registrar (117.5 s): boss wins by input.
- **Gallery:** 118 shots (rooms, menus and play stills), each inspected by eye. Notes and the resolutions are in `media/evidence/composition-notes.md`.

## Not covered
No human playtest. No physical controllers and no real high-refresh monitors. Chromium only. See LIMITATIONS.md.
