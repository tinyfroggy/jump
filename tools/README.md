# Tools index

Everything here is plain Node.js (22+) or Python with **no dependencies to install**. The current
game is **The Unending Works** (`main`), so `tools/works/` is the current tree; the other folders
are historical/archive tools kept for old branches and milestone reports. When in doubt, use a
script under `tools/works/` — especially for art, where several generations of `capture` and
`sprite-sheet` names exist (DEVX-14).

Common setup for the Works browser tools:

```sh
PORT=8080 node tools/serve.mjs &                       # same default as npm start
PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core   # Chromium via playwright-core
JUMP_URL=http://127.0.0.1:8080/                         # override the default port/url (DEVX-8)
```

## Current: `tools/` (top level)

| Tool | What it does | Command |
|---|---|---|
| `serve.mjs` | The dev server: game, editors, `/__dev/*` save/check API (default `PORT=8080`) | `npm start` or `PORT=8080 node tools/serve.mjs` |
| `check.mjs` | The one gate: runs the whole suite on a clean copy of the commit, door audit, room ids and personal-file guard; prints the slowest test files with durations | `npm run check` |
| `test-fast.mjs` | Inner-loop fast lane: every test file except the six slow ones; **not** a substitute for `npm run check` | `npm run test:fast` |
| `run-tests.mjs` | Runs the whole suite for `check.mjs`: the same files as `npm test`, but the slowest (`SLOW_FIRST`) start first so the suite does not wait on them at the end; `--list` prints the order | (used by `check.mjs`) |
| `test-reporter.mjs` | Small Node test reporter used by `check.mjs` (failure details + per-file durations) | (used by `check.mjs`) |
| `merge-pr.mjs` | The owner's merge script: updates, checks the exact commit, posts status, merges, rechecks `main` | `node tools/merge-pr.mjs <pr>` |
| `pack-windows.mjs` | One-file `JUMP.html` share build (+ `--dev` editor copy) | `node tools/pack-windows.mjs [ref] [--dev]` |
| `sprite-sheet.mjs` | **Historical** chapter sprite sheet (the original game); for the Works cast use `tools/works/art/sprite-sheet.mjs` | `node tools/sprite-sheet.mjs` |
| `git-env.mjs` | Helper: clean git env for child test/check processes | (library) |
| `protect-main.sh` | Script the owner runs to apply GitHub branch rulesets | `bash tools/protect-main.sh` |

## Current: `tools/works/` (The Unending Works)

### Checks and audits
| Tool | Purpose |
|---|---|
| `door-audit.mjs` | Every boss gate and shutter sealed while shut (`node tools/works/door-audit.mjs`). |
| `room-ids.mjs` | No new room id clashes with `main` or an older open PR. |
| `foes-plan.mjs` | Plans the density-pass foes deterministically; `--check` fails on drift. |
| `foes-added.mjs` | Shared data for that plan (imported by `author-works.mjs`). |
| `personal.mjs` | Shared generated/personal-file guard and scrubber (definitions used by `check.mjs` and the packer). |
| `world.mjs`, `rooms-a.mjs`, `rooms-b.mjs`, `rooms-c.mjs` | Room authoring kit and district sources. |
| `author-works.mjs` | Builds/validates room maps and regenerates `js/works/room-maps.js`. |
| `custom-apply.mjs` | Applies editor data (`js/works/custom-data.js`) and checks rooms/drawings/foes. |
| `merge-editor-data.mjs` | Safe merge for editor data/PR conflicts (same merge as the Room editor). |
| `secrets.mjs`, `placeholder.mjs`, `layout-solve.py`, `package.py`, `verify-package.py` | Vessel table, placeholder geometry, layout search, delivery archive build/verify. |

### Browser checks and evidence (need `PLAYWRIGHT_CORE`; default URL 8080)
| Tool | Purpose |
|---|---|
| `browser-smoke.mjs` | Real keyboard/mouse + mocked gamepad smoke test of the title, A1→A2, pause/map, reload/Continue, rest; 41 checks. `--json path` writes evidence. |
| `gallery.mjs` | Shots of every room/menu/play state and the offline gallery page (`--only rooms,menus,play`). |
| `gallery-rooms.mjs` | Pure room-compose logic for `gallery.mjs` (importable by tests; lists the known no-standing-spot cells). |
| `perf.mjs` | Per-room frame cost and display-rate independence. |
| `run-routes.mjs`, `routes.mjs` | Real-input route bots from a fresh save. |
| `reach.mjs`, `reach-capture.mjs` | Inventory-aware reachability with the real physics. |
| `spoiler-map.mjs` | Spoiler map / spoiler-free outline (uses headless Chromium only as a canvas). |
| `record.mjs`, `replay.mjs`, `clip-scripts.mjs` | Scripted-input gameplay clips (`.webm`, optional `--mp4`, `--gif` using our own encoder). Always needs ffmpeg for its `.webm` clip (even with `--gif`); fails fast if ffmpeg is missing. |
| `browser-kit.mjs`, `cli.mjs`, `boss-bots.mjs` | Shared browser plumbing (default `JUMP_URL` 8080, plain failure lines), plain CLI error guard, boss bot exports. |

### Art tools (`tools/works/art/`) — use these instead of the old exporter/reel scripts
| Tool | Purpose |
|---|---|
| `sprite-sheet.mjs` | **The unified cast sheet tool** (IMP-1): registry-driven PNG strips, full sheets (all states × frames, both facings), animated GIF previews (built-in GIF89a/LZW encoder, no ffmpeg), lint checks and hitbox overlays. Works in Node with no server. `node tools/works/art/sprite-sheet.mjs hound --states crouch,gallop --hitbox --gif`. |
| `lint.mjs` | Palette/outline/edge/clipping/colour/hitbox lint over the whole cast (`--strict` makes warnings fail). |
| `cast.mjs`, `pixel-canvas.mjs`, `png.mjs`, `gif.mjs` | Libraries behind the art tools: Node cast loader (bakes every actor on a software canvas), canvas stub, PNG codec, GIF89a/LZW codec. |
| `shots.mjs` | Room screenshots (cells and stitched whole-room) at 1×/3× for art review. |
| `ui-shots.mjs` | Every player-facing screen/overlay at 1×/3× with keyboard and controller glyphs. |
| `reel.mjs` | 1×/3× contact sheets of cast sheets (alias of the registry renderer; `sprite-sheet.mjs` is the richer tool). |
| `enemy-trap-catalog.mjs` (in `tools/works/`, not `art/`) | One HTML page with every enemy, boss, trap and hazard tile; shows the real cast art where a sheet exists and labels fallback editor icons. |
| `pr-pictures.mjs` (in `tools/works/`) | One command for PR pictures: renders before (worktree of `--ref`, default `origin/main`) and after (current tree) for a room/actor/kind, optional `--clip` GIF, writes to the `pr-pictures` branch or `--out DIR`, prints raw URLs. |
| `sprite-check-works.mjs` (in `tools/works/`) | Validates the classic `js/sprites/works.js` string sprites (icons/fallback art) and writes a contact sheet. |
| `.agents/skills/jump-enemy-art/scripts/export.mjs` | Actor frame exporter for the Art Editor (JSON + PNGs); registry-driven for every actor including hook-only actors and `claude/`. |

### Audio tools (`tools/works/audio/`)
`analyze.mjs` (measure loudness/peaks), `build.mjs` (rebuild/check audio buffers), `capture.mjs`
(simulation-clock audio session), `measure.mjs` (WAV/loudness helpers), `reels.mjs` (score/ambience
review renders), `render-clip.mjs` (sound laid onto a clip), `sfx-review.mjs` (SFX audition copies).

## Historical / archive trees

| Tree | What it is | Where it belongs |
|---|---|---|
| `tools/chapter/` | Screenshots, captures, route bots, smoke tests, packaging helpers for **the original JUMP** (The First Trial/Training/Tutorial). | The `original` branch and old milestone reports. Not used by `main`. |
| `tools/capture/` | M2.1 capture driver, framerate checks, scenarios, HUD checks. | Historical evidence in `reports/m2.1-*`. |
| `tools/m4/` | M4 menu/UI capture, art sheets, evidence, perf, save-compat. | Historical evidence in `reports/m4-visual-identity/`. |
| `tools/m41/` | M4.1 capture/gallery/perf/hero-sheet tools. | Historical evidence in `reports/m4.1-artistic-excellence/`. |
| `tools/bench/` | Early movement/momentum/camera benchmarks. | Historical measurement only. |
| `tools/env/` | Old environment sprite manifest/checker. | Historical art checks. |

Older trees also contain files named `capture.mjs`, `gallery.mjs`, `cut-media.mjs` and
`sprite-sheet.mjs`; they are **not** the current Works tools. Use `tools/works/…` for anything on
`main`, and this index to tell which vintage a name belongs to.

## Tear tests (proposal, not installed)
The audit's tear property/model tests stay outside the repository. See
[tear-adoption.md](tear-adoption.md) for the proposal and the governance decision it needs.
