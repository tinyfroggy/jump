# JUMP — development guide

**How work is allowed to happen (branches, PRs, roles) is in `AGENTS.md`. Read it first.** This file is the technical detail.

## Branches

Since 2026-12-13, `main` is **JUMP · The Unending Works**, the Metroidvania, with the Works HUD and Astra's art. It was the `codex` branch until then.

| Branch | What | Port by habit |
|---|---|---|
| `main` | The game. Protected: PRs only, never a direct commit or push (`AGENTS.md`). | 8081 (owner), 8080 (`npm start`) |
| `original` | The original JUMP: title, The First Trial, Training, Tutorial, Camera D, HUD C. A read-only archive, as `main` was on 2026-12-13 (c97390f). | 8080 |
| `claude` | The Works with Claude's art, kept for comparison and reuse. | 8081 |
| `codex`, `jump-metroidvania` | Retired names of older Works states. | |

- `main` keeps the original game's history: the merge 7e1393f has both lines as parents and takes the Works' files.
- A fix the original game also needs is cherry-picked onto a branch made from `original` (`git cherry-pick -x`), never merged.
- Remote: `origin` is the public GitHub repository (https://github.com/tinyfroggy/jump). Tags, experiment branches, delivery ZIPs and review media stay local.

## Run

Use Node 22 or newer (the current LTS is fine). There is nothing to install and no dependencies. Once per clone, run `npm run setup` to turn on the git hooks.

```
npm start                              # http://127.0.0.1:8080/ (editors at /editor/)
PORT=8081 node tools/serve.mjs         # the owner's usual port, which keeps that browser save
git worktree add ../jump-original original && cd ../jump-original && PORT=8080 node tools/serve.mjs   # the original game
```

Each port is its own origin, so saves and settings never mix. In the Works, all storage keys are prefixed with `jump-mv:` (`js/core/storage.js`).

## Developer tools

With the dev server running, open http://127.0.0.1:8080/editor/ (or your port). That is **JUMP Studio**: every editor in one window, with a rail of workspaces on the left (Alt+1 to Alt+7), one search for everything (Ctrl+K), one save light and one Play button, which opens the game beside the editors and reloads it on every save. How it is built is in `editor/README.md`. Every tool tree and entry point (current and historical) is listed in `tools/README.md`.

- **Home**: what to make, what you have made, recent work, sharing.
- **Library** (`editor/library/`): everything in the game (its enemies, bosses and mini bosses, trap machines and hazard tiles, people, hero poses, blocks, items, room pieces, weapons and other art) and everything you made, with the rooms each is used in. Pick one to place it in a room, make your own copy, or redraw it in the game.
- **World › Rooms** (`editor/rooms/`): paint room tiles, enemies and items, add new rooms and doors, validate, save and play-test.
  - **Your rooms can hold the game's pieces:** every game boss and mini boss (Room › Boss, with a Boss anchor `K` and Boss gates `G`), people, guns, modules, the Hook and lore plates, each with a setting for who or which one. A game boss in your room is its own fight, won per room (`boss:<name>@<room>`); only the Registrar in its own hall ends the game. Levers, lifts, hatches and shutters stay in the game's own rooms. Your rooms can also carry the Tolling Walk's trap machines (Room › Traps: metronome, swinging lantern, Gravity Bell, in room tiles; gold marks on the canvas show where each sits).
  - **Every enemy, boss and trap as pictures:** `node tools/works/enemy-trap-catalog.mjs` writes one HTML page listing all of them (plus the first game's enemy art); the page is generated, never committed.
  - **Make a level:** a new room shows a checklist (a door, ground, something to fight, a boss's anchor and gates, saved, played) with a button for each next step (`editor/rooms/level-checklist.js`).
- **World › Rooms › Art layers** (Tab): place drawings on a room's sky, back and front layers (position, size, depth/parallax, see-through, repeat, animation), set the room's sky colours or hide its back wall.
- **World › Can it be finished?** (`editor/progress/`): walks the doors and locks with the saved data.
- **Art** (`editor/art/`): pixel art up to 512 x 512 with palettes, brushes, shapes and frames. A drawing can become an enemy or boss (size 1-4, health up to 999, boss bar), a block (drawn over a game tile and behaving like it), or a reskin of any game sprite or enemy kind (`reskins`, including `player_*` and `weapon_*`).
  - **Animation by state:** frames can be tagged `idle`, `move`, `windup`, `attack` and `hurt` (`tags: { move: [1, 3] }`), and each frame can have its own time in ms (`durations`). The game picks the run from what the enemy or boss is doing (`js/works/custom/art-anim.js`). A drawing without tags plays exactly as before.
  - **Tools:** select, move, copy and paste (S, Ctrl+C/X/V), a shade brush (D), pixel-perfect lines, an ink outline, Shift+fill to recolour everywhere, edit all frames at once, a silhouette check (H), onion skin both ways, colour ramps and the B3 palette. The pure drawing logic is `editor/art/art-logic.js`.
  - **Preview:** at game scale beside the hero, on the game's backgrounds, with the enemy's body box.
  - **Cast art skill:** `.agents/skills/jump-enemy-art/` explains the cast drawing workshop, wiring checklist and `scripts/export.mjs` (exports any actor's states/frames as Art Editor JSON + PNGs offline, no browser or server needed).
- **Characters › Enemies, Bosses, Hero** (`editor/enemies/`, `editor/bosses/`, and the Art editor's hero kit): how a drawn enemy moves and fights, boss phases and moves, and every pose of the player on one page.
- **Writing** (`editor/texts/`): every sign, lore plate and line, previewed in the game's own text box.
- **Play data** (`editor/play-data/`): see *Play data* below.

Every page still opens on its own with `?solo` (for example `/editor/art/?solo`). The old addresses (`/editor/rooms.html`, `/editor/sprites.html`, …) redirect to the new ones.

### Reusing room art and lighting

Open **Room editor → Art layers → Room library**. Choose a thumbnail and move the pointer over the room to preview it. Click once to place it. Press Escape to cancel. Library items start on **Back**, behind the terrain and player. Drag to move, hold Shift to snap, or select an item by name in **Art in this room** when several overlap.

- **Lights** places one beam, glow or shadow. Adjust colour, intensity and size under **Selected**. Mirror a slanted beam to change its direction.
- **Rooms** places the original A1–A4 lighting on a transparent layer. Centre it in a room with matching dimensions or scale it to fit. The colours in a complete arrangement stay linked. Use individual lights to mix colours independently.
- **Props** places decorative figures, braces and wall fittings. They have no collision.
- **Platform shadows** follow the room's actual walls and platforms, including edits and broken walls. A1–A4 have this built in. B6 uses a separate renderer.
- **Copy** and **Paste from room** (Ctrl/Cmd+C and Ctrl/Cmd+V) carry a placed item and its settings between rooms in the same editor tab. Use **Duplicate** (Ctrl/Cmd+D) for a nearby copy. Save and export include the settings, so there is no separate image to copy.

Game settings for low detail and high contrast hide the library lights and platform shadows. The Art layers view shows the full-detail composition. **Cut** remains available for static sections of painted rooms.

The runtime for drawings, layers, blocks and reskins is `js/works/custom/art.js`; `tools/works/custom-apply.mjs` (`checkArt`) validates them.

Both save into `js/works/custom-data.js` through the dev server (`POST /__dev/custom`, loopback and same origin only), which then runs `tools/works/author-works.mjs` to validate the data and regenerate `js/works/room-maps.js`. A failed check changes nothing. With the file empty, the game is exactly as authored (`tests/editor/custom.test.mjs`). The play-test is `/?playtest=<room>[&from=<room>][&grant=none]`. It is a developer run, so it never reads or writes the save. Commit `custom-data.js` and `room-maps.js` together.

**The Bestiary** (`/?bestiary`, `js/works/world/bestiary.js`) is a developer test room with every foe in a pen of its own, each with a sign naming it, and every gun and the Hook. It is built from `FOE_OF` when the run starts, so a new enemy (or one made in the Enemy editor) gets a pen without editing anything. It is never in the room order, the world map or a save. Reload the page to bring every foe back. Use it to review a new or redrawn enemy beside the others.

Both editors auto-save a few seconds after a change, and at least once a minute while changes keep coming. There is a footer toggle for this, kept in localStorage `jump-editor-autosave`. Auto-save never runs while a stroke or a dialog is open. The view has −, + and Centre buttons (key `0`) and cannot be dragged or zoomed off the drawing. Art layers › **Cut** (key `C`) turns a dragged box of a room's painted art (wall, ground, sky) into a drawing of up to 512 x 512 and 62 colours, saved straight away; the Art editor takes in drawings saved elsewhere, so its next save keeps them. The title menu shows **Editor** when the dev server answers `/__dev/ping`. A play-test has a "Back to the editor" button and pause-menu item.

New drawings start at the game's own sizes (`KINDS` in `editor/shared/common.js`: hero 12 x 16, enemy 14 x 12, boss 48 x 40, block and item 16 x 16, weapon 14 x 6, backdrop 480 x 270). **Same size as** copies the size of any game sprite. Room editor › Import › **Add it to my work** merges someone else's work into yours (`editor/shared/merge.js`, `tests/editor/merge.test.mjs`; without a browser: `tools/works/merge-editor-data.mjs`). Drawings and enemy digits that clash are renamed or moved, and everything that refers to them follows. A new room whose id is taken gets the next free id. For a room you both changed, you choose whose version to keep. Their removals are ignored. **Replace** is the old import.

**Work kept outside the copy.** With `JUMP_WORK=<folder>` (`START-EDITOR.bat` sets `Documents\JUMP-work`), the server keeps your editor work in `<folder>/my-work.json`. It is stored as the difference from the data this copy shipped with: `js/works/custom-data.shipped.json`, written by the packer and git-ignored. On start, a newer copy writes that work back over its own data. If the work fails the checks, the copy starts from its own data and the work is set aside in `<folder>/my-work-set-aside.json`, which saving never writes (a copy also goes to `backups/*-did-not-fit.json`). Every start tries it again and takes it back when it fits and nothing made since would be replaced. If the check does not finish (too slow, out of memory or disk), nothing is changed and the editors do not save until the work has been loaded. Backups: one every 10 minutes at most, the newest 30.

**Play data.** The game logs play locally (`js/works/playdata/analytics.js`, plus `js/works/playdata/observe.js` for kills, heat, pauses, idle time, settings, devices, fps and errors). The editors log what is used (`editor/shared/track.js`). With the dev server, both logs are copied every minute and when the page is hidden (`POST /__dev/analytics`) into `<JUMP_WORK>/play-data/game.json` and `editor.json`. A log started afresh keeps the old file as `<kind>-<start>.json`. Without the server, use the title menu › Export play data. Read the logs in `editor/play-data/` (Play data): sessions and routes, a per-room table, heatmaps with deaths, hits and kills, bosses, settings and editor activity. **This browser's own logs** reads the local logs without a file.

## Game audio (Strudel)

The game's sounds and music are files in `audio/game/` (Ogg Opus), made offline with [Strudel](https://strudel.cc/) from the sources in `audio/strudel/` (one `.mjs` per family: effects, ambient spots, room beds, music). Strudel is a production tool here, never part of the game: nothing new is installed for playing, testing or packing, and the procedural engine in `js/works/audio/` still plays them (routing, voices, music director, mix). `audio/strudel/README.md` has the source format; `audio/strudel/INVENTORY.md` lists every sound the game can ask for and where it is heard.

- **Check coverage:** `node tools/audio/strudel/inventory.mjs` (exit 1 when a sound has no source; `--md` rewrites `INVENTORY.md`). `tests/works/audio/strudel-pack.test.mjs` checks that the rendered pack covers the inventory, that every file is there and that levels, silence and loop seams are within limits.
- **Render (opt-in, needs a browser):** `node tools/audio/strudel/setup.mjs` once installs the pinned Strudel and esbuild into `~/.cache/jump-strudel` (outside the repository). Then `PLAYWRIGHT_CORE=<path> node tools/audio/strudel/render.mjs` renders, masters (peak, loudness, seamless loops) and encodes everything with a local `ffmpeg`, and rewrites `audio/game/`, `audio/game/catalog.json` and `js/works/audio/pack.js`. Renders are cached by content and seeded, so an unchanged source gives the same file. `--only <id>` renders one, `--audit` measures without writing.
- **Review:** `node tools/audio/review.mjs` writes `audio-review/index.html` (gitignored): every sound, new against old, loop previews, game scenarios (exploration, combat, weapon combos, every boss's phase changes), ratings and verdicts, exported as JSON. It opens from disk, with no server.
- `audio/game/{sfx,spot,bed,music}/*.ogg` are the one kind of media file the repository takes (`tools/works/personal.mjs`); every other audio file is still refused. The share build inlines them (`tools/pack-windows.mjs`).

## Share a build (Windows or any desktop)

`node tools/pack-windows.mjs [ref=main]` bundles a commit's `index.html`, `js/` and game sounds (`audio/game/`) into one offline `JUMP.html` (local esbuild, `--esbuild <path>` to override) plus a README. It writes `dist/share/JUMP-<ref>-<commit>.zip` (a few MB, mostly the sounds). The player unzips it and double-clicks `JUMP.html`; it runs in Edge, Chrome or Firefox from `file://`, and saves stay in that browser. With `--dev`, the ZIP also holds `JUMP-dev/` and launchers for every OS: `START-EDITOR.bat` (Windows), `START-EDITOR.command` (macOS), `START-EDITOR.sh` and `START-EDITOR.desktop` (Linux; BEG-2, no terminal needed). `JUMP-dev/` has the game, editors, tools and tests (a git archive of the ref, with personal paths removed). A launcher checks for Node.js (and explains how to install it if missing), sets `PORT=8080` and `JUMP_WORK`, opens the browser and runs `tools/serve.mjs`. Port 8080 is fixed so that the editor-hosted game keeps its save across versions. The repository root ships the same launchers for a plain clone (they run the server in place, without `JUMP_WORK`); opened from `file://`, the game page names these three ways in instead of only telling developers to run `npm start`.

## Test

```
npm run check                            # everything below, on a clean copy of the last commit (run before every push); prints the slowest test files with their durations
npm test                                 # the whole suite (tests/README.md says where each test lives)
npm run test:fast                        # inner loop: every test except the six slow files; NOT a substitute for npm run check
npm run test:editor                      # one area lane; also test:engine and test:works
node --test tests/works/foes/            # one area; or one file: node --test tests/works/foes/hound.test.mjs
node tools/works/door-audit.mjs          # Works: every boss gate and shutter sealed while shut (exit 0)
node tools/works/room-ids.mjs            # no new room id is on main or added by an older open PR
```

`tools/check.mjs` validates `TMPDIR` (creating its temp directory) before any network call, so a bad `TMPDIR` is a named failure at once instead of waiting on a fetch. Its optional `git fetch origin` for `origin/main` is bounded at 15 s: if the fetch times out or fails, check prints `check: could not fetch main … using the last one fetched` and continues with the previously fetched `origin/main` (if none was ever fetched, the "no generated or personal files" step fails by name). It never hangs on an unreachable origin.

Without `PLAYWRIGHT_CORE`, the browser tests are skipped: `npm test` still passes, and `npm run check` prints how many tests were skipped for having no browser (set `PLAYWRIGHT_CORE` to run them) instead of hiding them behind "all passed".

Browser checks run in headless Chromium. Set `PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core` and start the game's server first:

- **Works (`main`):** these use http://127.0.0.1:8080/ (`PORT=8080 node tools/serve.mjs`, same as `npm start`). Set `JUMP_URL` to use another address. `record.mjs` always needs ffmpeg for its `.webm` clip (first-time setup in `AGENTS.md` lists it; `--gif` adds a GIF written by the built-in encoder, so it still needs ffmpeg).
  - `node tools/works/browser-smoke.mjs` loads the page as a player gets it.
  - `node tools/works/run-routes.mjs` runs the route bots from a fresh save.
  - `node tools/works/reach.mjs` runs reachability with the real physics.
  - `node tools/works/perf.mjs` measures frame cost per room.
  - `node tools/works/pr-pictures.mjs <room|actor|kind> [--clip <name>]` renders before/after PR pictures (and optional GIF) in one command.
- **The original game (`original`):** `node tools/chapter/browser-smoke.mjs` uses http://127.0.0.1:8080/.

Generated output goes to `dist/`, which is ignored by git. Do not commit generated media or ZIPs.

## Work on a change

Every change is a topic branch and a PR into `main`, made in its own worktree so nobody's open editor work is touched. The full workflow, the branch names and the roles are in `AGENTS.md`.

```
git fetch origin && git worktree add ../jump-<task> -b <topic>/<task> origin/main
# ... work, commit explicit paths, npm run check ...
git push -u origin <topic>/<task> && gh pr create --base main --fill
git worktree remove ../jump-<task>          # after the merge
```

Never use `git worktree remove --force` on a worktree that may hold unsaved work.

**Guards.**
- **GitHub rulesets** (the repository is public; `tools/protect-main.sh` sets them up and is safe to run again):
  - `main` takes changes only from PRs with a green `local-check` status and one approval. The branch must be up to date with `main`, so the check ran with everything already merged. The owner's own PRs may merge without the approval. Nobody can push, force-push or delete.
  - `original` is read-only.
- **`.githooks/`** (turned on by `npm run setup`) refuses commits on `main` and pushes to `main` or `original`, and runs `npm run check` on every branch before it is pushed.
- **`node tools/merge-pr.mjs <n>`** is how PRs merge: it updates the PR with `main`, runs `npm run check` on that exact commit, posts the `local-check` status, merges exactly that commit, and checks `main` after.
- **No GitHub Actions.** Every check runs locally, so the workflow costs nothing and needs no CI minutes.

**Editor data conflicts:** `node tools/works/merge-editor-data.mjs <work>` adds a custom-data.js, my-work.json or export to this copy's data with the editor's merge, checked (see `AGENTS.md`).

## Restoring past experiments

Retired branches are kept as local annotated tags, `archive/*`:
- `archive/art-lab`, `archive/art-lab-b2`, `archive/art-lab-b3`: the Art Lab looks A/B/B2/C and B3;
- `archive/m4-visual-identity`, `archive/m4.1-artistic-excellence`, `archive/m3-first-trial`;
- `archive/stash-2026-12-11`.

`archive/t3-remake-gameplay-sfx` keeps Astra's SFX branch. The old `~/dev/jump-archive/` backup folder (bundles, delivery ZIPs) was moved to the system Trash on 2026-12-13. To look at one:

```
git worktree add ../jump-restore-b3 archive/art-lab-b3     # detached, read-only by habit
```

Art Lab code is never merged into a production branch. Production-relevant parts are promoted selectively, with provenance in the commit message.

## Art direction

- **The original game (`original`)** keeps its M4 / M4.1 visual identity and HUD C.
- **The Unending Works** uses **B3 · The Lower Jaw** wherever finished B3 art exists: the hero, the Runner, the Palm/Lookout, orbs, rivets, levers, and the Counterweight chamber (B6) with its boss. Everything else keeps the Works art. See `js/works/b3/README.md`.
- **B3 rollout / protected B3 art is Astra 6.3 work.** Rolling B3 out to more rooms or enemies, or replacing protected B3 art, is new art drawn by Astra 6.3 (Codex `gpt-6.3-astra`, medium effort), never Sol 6.2, under its own brief. Any agent or contributor may draw new actors, reskins and Art editor drawings in this style (with owner review; see AGENTS.md), and may export/review cast art with `.agents/skills/jump-enemy-art/`.
- Nothing from the Works (B3, rooms, systems, HUD, title) is added to the original game on `original`.
