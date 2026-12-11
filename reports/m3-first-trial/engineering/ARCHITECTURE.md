# Architecture

## Base engine (unchanged)

- Vanilla JavaScript ES modules. No build step and no dependencies.
- Fixed-step simulation at 120 Hz (`STEP = 1/120`) on 16 px tiles, rendered at 480×270 (Camera D) and scaled.
- `js/game.js` is the pure simulation (`createWorld`, `stepGame`). The browser (`js/main.js`) and the Node harness (`tests/harness.mjs`) share it, so every route, test and replay runs the exact game code headless.

## The chapter layer (`js/chapter/`, new)

| File | Responsibility |
|---|---|
| `rooms.js` | Room table: name, zone, map, door links, pickups, signs, gate type (`clear` / `boss`), secret flags, hint text. |
| `room-maps.js` | ASCII room maps (one character per tile), authored with `tools/chapter/author-rooms.mjs`. |
| `room-level.js` | Builds a `Level` from a map: spikes, slag, crumbling blocks, one-way planks, cracked and reinforced walls, bells, door spans, spawn points. |
| `chapter.js` | Run state and rules: enter and leave rooms through edge doors, checkpoints, the HEALTH model (hearts, i-frames, knockback, hazard grace), hazards, death, retry and fades, bells, pickups and relics, gates, records, persistence, analytics hooks. |
| `enemies.js` | The 6 archetypes (crawler, drifter, sentry, charger, bulwark, pod) and the FOES tuning, registered on the existing enemy system. |
| `boss.js` | THE EXAMINER: a 3-phase state machine with a seeded RNG, the BOSS tuning, and its renderer. |
| `save.js` | `jump.trial.v1` and `jump.trial.records.v1`: validated, memoised load; corrupt data is ignored; the checkpoint is sanitised. |
| `analytics.js` | `jump.trial.analytics.v1`: local event log (capped at 4000), `summarize()`, `exportJson()`. Nothing leaves the browser. |
| `render.js` | Chapter tiles, backdrop, hazards, hearts HUD, banners, fades, results screen. |
| `js/sprites-chapter.js` | 27 procedural pixel-art sprite keys for the chapter. |

## How the chapter plugs into the core

All hooks into the core are gated on `world.chapter`, so the Tutorial and Sandbox run the unchanged M2.1 code paths.

| Core file | Hook |
|---|---|
| `js/game.js` | `chapterHold` (fades freeze the sim), `chapterAfterMove` (doors, hazards, pits, cracked walls, terrain pogo), `chapterAfterStep` (contact damage, pickups, gates, boss). Reset maps to `chapterRetry`. `leaveChapter` runs on any non-chapter level load. Dev keys flag the run. `stations()` is safe in rooms. |
| `js/world/physics.js` | One-way planks, only when `level.oneways` is set (chapter rooms only). |
| `js/entities/hostile.js` | Optional per-orb fields (radius, damage, gravity, non-deflectable, sprite). `world.damagePlayer` routes orb hits to hearts. Orbs pass through during i-frames. |
| `js/entities/enemy.js` | Kind registry hooks (`onHook`, `hookAnchor`, contact kinds). |
| `js/weapons/hook.js` | `onHook` lets heavy enemies get yanked round instead of reeled in. |
| `js/abilities/sword.js` | `terrainPogo` lets a downward slash bounce off spikes. |
| `js/weapons/arsenal.js` | A shots-fired counter for analytics. |
| `js/render/renderer.js` | Chapter back and world layers, i-frame blink, chapter HUD. |
| `js/ui/menu.js`, `js/main.js` | Title screen (The First Trial entries, Tutorial, Sandbox, switching mode, play-data export), chapter pause items, URL entry (`?trial=new\|continue`, developer `&room=`). |

**Unchanged:** movement tuning, the sword, pogo and hook tuning, Camera D, HUD C, the MG ground effect, and the M2.1 default of Assisted switching. The full pre-existing test suite still passes.

## Determinism and replays

- The simulation's `Math.random` is a seeded stream, so routes and replays are reproducible.
- `tools/chapter/record.mjs` records per-step input.
- The browser replays it through `JUMP.manual` + `advance(n)`, with a separate render RNG (`drawRandom`) swapped in for drawing.
- A browser run therefore produces the same state hash as Node at any display rate.

## Tooling (`tools/chapter/`)

| Tool | Purpose |
|---|---|
| `bot.mjs`, `routes.mjs` | Scripted-input route bot. One route per room, secret, shortcut and boss, in 3 switching modes. |
| `run-routes.mjs` | Runs rooms, secrets, shortcuts, full, 100% and shortcut runs, robustness trials, and the analytics export. |
| `validate-all.sh` | The whole Node validation sweep, with a PASS/FAIL summary. |
| `measure.mjs` | Measures movement reach (`design/reach-measurements.*`). |
| `framerate-chapter.mjs` | Browser replay at 30, 60 and 144 Hz, native and jittered rates, compared with Node. |
| `browser-smoke.mjs` | Browser smoke test: title, pause and retry, saves and Continue, New-run confirmation, corrupt save, play-data export, preferences untouched, Tutorial and Sandbox isolation, dev flag, page errors. |
| `capture-chapter.mjs`, `cut-media.mjs`, `stills.mjs` | Recordings, clips and stills. |
| `author-rooms.mjs`, `room-map.mjs`, `map-images.mjs`, `grid.mjs`, `world-map.mjs` | Room authoring and maps. |
| `tools/sprite-sheet.mjs` | Sprite validator and contact sheet. |
