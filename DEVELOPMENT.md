# JUMP — development guide

This copy is the `codex` branch's. `main` is kept untouched, so its copy still describes the older two-worktree layout.

## Two games, one repository, one worktree

Since 2026-12-13 there is a single worktree, `~/dev/jump`. Switch games with `git checkout`.

| Game | Branch | Port |
|---|---|---|
| **JUMP**, the original game: title, The First Trial, Training, Tutorial, Camera D, HUD C | `main` (untouched) | 8080 |
| **JUMP · The Unending Works**, the Metroidvania: 25 rooms, the Works HUD, Astra's art | `codex` | 8081 |
| The Works with Claude's art (kept for comparison and reuse) | `claude` | 8081 |

`codex` was called `jump-metroidvania` until 2026-12-13; the remote branch of that name is the older MV-03 state.

- Both branches are authoritative, permanent and independently maintained.
- **Never merge one into the other**, in either direction, and never rebase one onto the other.
- A fix that both games need is committed on one branch and cherry-picked with `git cherry-pick -x` onto the other. One example is the stuck right-stick fix, `STICK_INTENT` in `js/core/input.js`. Check first that the other branch does not already have it.
- `codex` started from `main` and still shares its engine: `js/core`, `js/entities`, `js/weapons`, `js/abilities`. A change to shared engine code on one branch is not on the other until it is cherry-picked deliberately.
- Remote: `origin` is the private GitHub repository. `main`, `codex` and `claude` are pushed, with plain pushes and no force, and only when asked. Tags, experiment branches, delivery ZIPs and review media stay local.

## Run

Use Node 18 or newer. There is nothing to install and no dependencies.

```
cd ~/dev/jump && git checkout main  && PORT=8080 node tools/serve.mjs    # the original game
cd ~/dev/jump && git checkout codex && PORT=8081 node tools/serve.mjs    # The Unending Works
```

Each game has its own origin, so saves and settings never mix. In the Works, all storage keys are prefixed with `jump-mv:` (`js/core/storage.js`).

## Developer tools (codex)

With the Works server running, open http://127.0.0.1:8081/editor/ :

- **Room editor** (`editor/rooms.html`): paint room tiles, enemies and items, add new rooms and doors, validate, save and play-test.
- **Room editor › Art layers** (Tab): place drawings on a room's sky, back and front layers (position, size, depth/parallax, see-through, repeat, animation), set the room's sky colours or hide its back wall.
- **Art editor** (`editor/sprites.html`): pixel art up to 512 x 512 with palettes, brushes, shapes and frames. A drawing can become an enemy or boss (size 1-4, health up to 999, boss bar), a block (drawn over a game tile and behaving like it), or a reskin of any game sprite or enemy kind (`reskins`, including `player_*` and `weapon_*`).

The runtime for drawings, layers, blocks and reskins is `js/works/custom-art.js`; `tools/works/custom-apply.mjs` (`checkArt`) validates them.

Both save into `js/works/custom-data.js` through the dev server (`POST /__dev/custom`, loopback and same origin only), which then runs `tools/works/author-works.mjs` to validate the data and regenerate `js/works/room-maps.js`. A failed check changes nothing. With the file empty, the game is exactly as authored (`tests/editor-custom.test.mjs`). The play-test is `/?playtest=<room>[&from=<room>][&grant=none]`. It is a developer run, so it never reads or writes the save. Commit `custom-data.js` and `room-maps.js` together.

Both editors auto-save a few seconds after a change, and at least once a minute while changes keep coming. There is a footer toggle for this, kept in localStorage `jump-editor-autosave`. Auto-save never runs while a stroke or a dialog is open. The view has −, + and Centre buttons (key `0`) and cannot be dragged or zoomed off the drawing. Art layers › **Cut** (key `C`) turns a dragged box of a room's painted art (wall, ground, sky) into a drawing of up to 512 x 512 and 62 colours, saved straight away; the Art editor takes in drawings saved elsewhere, so its next save keeps them. The title menu shows **Editor** when the dev server answers `/__dev/ping`. A play-test has a "Back to the editor" button and pause-menu item.

New drawings start at the game's own sizes (`KINDS` in `editor/common.js`: hero 12 x 16, enemy 14 x 12, boss 48 x 40, block and item 16 x 16, weapon 14 x 6, backdrop 480 x 270). **Same size as** copies the size of any game sprite. Room editor › Import › **Add it to my work** merges someone else's work into yours (`editor/merge.js`, `tests/editor-merge.test.mjs`). Drawings and enemy digits that clash are renamed or moved, and everything that refers to them follows. A new room whose id is taken gets the next free id. For a room you both changed, you choose whose version to keep. Their removals are ignored. **Replace** is the old import.

**Work kept outside the copy.** With `JUMP_WORK=<folder>` (`START-EDITOR.bat` sets `Documents\JUMP-work`), the server keeps your editor work in `<folder>/my-work.json`. It is stored as the difference from the data this copy shipped with: `js/works/custom-data.shipped.json`, written by the packer and git-ignored. On start, a newer copy writes that work back over its own data. If the work fails the checks, the copy starts from its own data and the work is kept as `backups/*-did-not-fit.json`. Backups: one every 10 minutes at most, the newest 30.

**Play data.** The game logs play locally (`js/works/analytics.js`, plus `js/works/observe.js` for kills, heat, pauses, idle time, settings, devices, fps and errors). The editors log what is used (`editor/track.js`). With the dev server, both logs are copied every minute and when the page is hidden (`POST /__dev/analytics`) into `<JUMP_WORK>/play-data/game.json` and `editor.json`. A log started afresh keeps the old file as `<kind>-<start>.json`. Without the server, use the title menu › Export play data. Read the logs in `editor/analytics.html` (Play data): sessions and routes, a per-room table, heatmaps with deaths, hits and kills, bosses, settings and editor activity. **This browser's own logs** reads the local logs without a file.

## Share a build (Windows or any desktop)

`node tools/pack-windows.mjs [ref=main]` bundles a commit's `index.html` and `js/` into one offline `JUMP.html` (local esbuild, `--esbuild <path>` to override) plus a README. It writes `dist/share/JUMP-<ref>-<commit>.zip` (about 150 KB). The player unzips it and double-clicks `JUMP.html`; it runs in Edge, Chrome or Firefox from `file://`, and saves stay in that browser. With `--dev` (codex), the ZIP also holds `JUMP-dev/` and `START-EDITOR.bat`. `JUMP-dev/` has the game, editors, tools and tests (a git archive of the ref, with personal paths removed). The `.bat` checks for Node.js, sets `PORT=8080` and `JUMP_WORK`, opens the browser and runs `tools/serve.mjs`. Port 8080 is fixed so that the editor-hosted game keeps its save across versions.

## Test

```
node --test tests/                       # both branches: the whole suite must pass
node tools/works/door-audit.mjs          # Works: every boss gate and shutter sealed while shut (exit 0)
```

Browser checks run in headless Chromium. Set `PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core` and start the game's server first:

- **main:** `node tools/chapter/browser-smoke.mjs` uses http://127.0.0.1:8080/. Set `JUMP_URL` to change it.
- **Works:**
  - `node tools/works/browser-smoke.mjs` uses http://127.0.0.1:8081/.
  - `node tools/works/run-routes.mjs` runs the route bots from a fresh save.
  - `node tools/works/reach.mjs` runs reachability with the real physics.
  - `node tools/works/perf.mjs` measures frame cost per room.

Generated output goes to `dist/`, which is ignored by git. Do not commit generated media or ZIPs.

## Temporary worktrees

Do task work in a temporary worktree created from the game's branch, never on the other game's branch:

```
git worktree add ../jump-<task> -b <task> codex     # or: main
# ... work, test, commit ...
cd ~/dev/jump && git checkout codex && git merge --ff-only <task>
git worktree remove ../jump-<task> && git branch -d <task>
```

Never use `git worktree remove --force` on a worktree that may hold unsaved work.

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

- **The original game (`main`)** keeps its M4 / M4.1 visual identity and HUD C.
- **The Unending Works** uses **B3 · The Lower Jaw** wherever finished B3 art exists: the hero, the Runner, the Palm/Lookout, orbs, rivets, levers, and the Counterweight chamber (B6) with its boss. Everything else keeps the Works art. See `js/works/b3/README.md` on `codex`.
- **All new drawing is done by Astra 6.3** (Codex `gpt-6.3-astra`, medium effort), never Sol 6.2. Rolling B3 out to more rooms or enemies is new art and needs its own brief.
- B3 is never added to `main`, and nothing from the Works (rooms, systems, HUD, title) is added to the original game.
