# JUMP — development guide

This file is the same on both production branches.

## Two games, one repository

| Game | Branch | Worktree | Port |
|---|---|---|---|
| **JUMP**, the original game: title, The First Trial, Training, Tutorial, Camera D, HUD C | `main` | `~/dev/jump` | 8080 |
| **JUMP · The Unending Works**, the Metroidvania: 24 rooms, the Works HUD and the B3 look | `jump-metroidvania` | `~/dev/jump-metroidvania` | 8081 |

- Both branches are authoritative, permanent and independently maintained.
- **Never merge one into the other**, in either direction, and never rebase one onto the other.
- A fix that both games need is committed on one branch and cherry-picked with `git cherry-pick -x` onto the other. One example is the stuck right-stick fix, `STICK_INTENT` in `js/core/input.js`. Check first that the other branch does not already have it.
- `jump-metroidvania` started from `main` and still shares its engine: `js/core`, `js/entities`, `js/weapons`, `js/abilities`. A change to shared engine code on one branch is not on the other until it is cherry-picked deliberately.
- Remote: `origin` is the private GitHub repository. Only `main` and `jump-metroidvania` are pushed, with plain pushes and no force. Tags, experiment branches, delivery ZIPs and review media stay local.

## Run

Use Node 18 or newer. There is nothing to install and no dependencies.

```
cd ~/dev/jump && PORT=8080 node tools/serve.mjs                  # the original game
cd ~/dev/jump-metroidvania && PORT=8081 node tools/serve.mjs     # The Unending Works
```

Each game has its own origin, so saves and settings never mix. In the Works, all storage keys are prefixed with `jump-mv:` (`js/core/storage.js`).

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
git worktree add ../jump-<task> -b <task> jump-metroidvania     # or: main
# ... work, test, commit ...
cd ~/dev/jump-metroidvania && git merge --ff-only <task>        # or in ~/dev/jump for main
git worktree remove ../jump-<task> && git branch -d <task>
```

Never use `git worktree remove --force` on a worktree that may hold unsaved work.

## Restoring past experiments

Retired branches are kept as local annotated tags, `archive/*`:
- `archive/art-lab`, `archive/art-lab-b2`, `archive/art-lab-b3`: the Art Lab looks A/B/B2/C and B3;
- `archive/m4-visual-identity`, `archive/m4.1-artistic-excellence`, `archive/m3-first-trial`;
- `archive/stash-2026-12-11`.

They also live in full Git bundles in `~/dev/jump-archive/`, which has `RECOVERY.md`. To look at one:

```
git worktree add ../jump-restore-b3 archive/art-lab-b3     # detached, read-only by habit
```

Art Lab code is never merged into a production branch. Production-relevant parts are promoted selectively, with provenance in the commit message.

## Art direction

- **The original game (`main`)** keeps its M4 / M4.1 visual identity and HUD C.
- **The Unending Works** uses **B3 · The Lower Jaw** wherever finished B3 art exists: the hero, the Runner, the Palm/Lookout, orbs, rivets, levers, and the Counterweight chamber (B6) with its boss. Everything else keeps the Works art. See `js/works/b3/README.md` on `jump-metroidvania`.
- **All new drawing is done by Astra 6.3** (Codex `gpt-6.3-astra`, medium effort), never Sol 6.2. Rolling B3 out to more rooms or enemies is new art and needs its own brief.
- B3 is never added to `main`, and nothing from the Works (rooms, systems, HUD, title) is added to the original game.
