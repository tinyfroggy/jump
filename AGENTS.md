# AGENTS.md — rules and roles for every agent working on JUMP

Read this whole file before you change anything. It applies to every AI agent (Claude, Codex, or any other) and to every human contributor. `DEVELOPMENT.md` has the technical detail: how to run, test and package. This file says how work is allowed to happen.

## What this project is

**JUMP · The Unending Works** is a 2D pixel-art Metroidvania in plain JavaScript on a `<canvas>`. It has 25 rooms, bosses, a weapon arsenal, a grappling hook, a save system, and in-browser editors for rooms and art.

- No framework, no bundler, no npm dependencies. Node 22 or newer runs the dev server, the tools and the tests.
- `npm start` serves the game at http://127.0.0.1:8080/ (set `PORT` to change it). The editors are at `/editor/`.
- The owner is **tinyfroggy** on GitHub. Only the owner merges into `main`.

## The rules (non-negotiable)

1. **Never push to `main`. Never commit on `main`.** Every change goes the same way: branch → PR → checks → review → the owner merges. This applies to you even if the owner's own agent asked you. The only exception is the owner typing the push themselves.
2. **Run `npm run setup` once in every new clone.** It turns on the repo's git hooks (`.githooks/`), which refuse commits on `main` and pushes to `main` or `original`. Never bypass a hook: no `--no-verify`, and no `core.hooksPath` changes.
3. **Never rewrite shared history.** No force-push to `main`, `original` or anyone else's branch. No deleting remote branches you did not create. Force-pushing *your own* PR branch after a rebase is fine (`git push --force-with-lease`).
4. **The checks must pass before you ask for review:** `npm test` (the whole suite) and `node tools/works/door-audit.mjs` (exit 0). CI runs the same checks on every PR. Never delete, skip or weaken a test to make it pass. If a test is wrong, say why in the PR and fix it in its own commit.
5. **Add nothing new to install.** No npm packages, no CDN scripts, no global installs, no build step. Use only local, licensed tools and assets. No cloud generation, paid services or external research for game content. Never ask anyone for credentials, and never commit any.
6. **Stage explicit paths only:** `git add path/to/file`. Never `git add -A`, `git add .` or `git commit -a`. Contributors keep their own notes and editor work in the folder, and blanket adds sweep them in.
7. **Never commit generated or personal files:**
   - `dist/`, ZIPs, videos, frame dumps and review media;
   - `js/works/custom-data.shipped.json`;
   - the owner's planning notes (`BIT-TASKS.md`, `JUMP-CURRENT-STATE.md`, `MASTER-PLAN.md`, `M4.md`, briefs);
   - anything with a personal path (`/home/<name>/`, `C:\Users\<name>\`) or an email address.
8. **One topic per PR.** Keep PRs small. Do not mix a refactor with a feature, or code with editor data, unless one needs the other.
9. **Leave other people's uncommitted work alone.** If `git status` shows changes you did not make, do not commit, stash, restore, reset or overwrite them. Work in a separate worktree instead (see *Workflow*). This matters most for `js/works/custom-data.js` and `js/works/room-maps.js`, which the editor rewrites as people work.
10. **When unsure, stop and ask** in the PR or the chat. Do not guess on anything that is hard to undo: history, deletions, saves, the editor data files.

## Branches

| Branch | What it is | Who writes to it |
|---|---|---|
| `main` | The game: The Unending Works. The only line that ships. | Nobody directly. PR merges by the owner only. |
| `original` | The original JUMP (The First Trial, Training, Tutorial), as it was on 2026-12-13. An archive. | Nobody. Read-only. |
| `claude` | The Works with Claude's alternative art, kept for comparison and reuse. | Nobody, unless the owner asks. |
| `codex`, `jump-metroidvania` | Retired names of older Works states. | Nobody. Do not branch from them. |
| `<topic>/<short-name>` | Your work for one PR. | You. |

Name your branch by its topic: `feat/`, `fix/`, `rooms/`, `art/`, `audio/`, `docs/`, `test/`, `tools/`. Examples: `rooms/c10-flooded-gallery`, `fix/hook-through-ceiling`, `art/clerk-boss-frames`.

## Workflow

```sh
git fetch origin
git worktree add ../jump-<name> -b <topic>/<name> origin/main   # a clean copy, away from anyone's open work
cd ../jump-<name>
npm run setup                                                     # hooks, once per clone or worktree

# ... make the change, add or update tests ...
npm test && node tools/works/door-audit.mjs

git add <the exact files you changed>
git commit                                                        # message format below
git push -u origin <topic>/<name>
gh pr create --base main --fill                                   # then complete the template
```

- **Keep the branch current** with `git fetch origin && git rebase origin/main`, then push with `--force-with-lease`. Do not merge `main` into your branch unless rebasing is impossible.
- **After review,** push fixes as new commits so the reviewer sees what changed. The owner may squash when merging.
- **When the PR is merged,** remove the worktree (`git worktree remove ../jump-<name>`, never with `--force` if it may hold unsaved work) and the local branch.

### Commit messages

Follow the style already in the log:

- **Subject:** `Area: what the player or developer gets`, in plain English, ideally under 90 characters. Examples: `Room editor: cut pieces of the game's painted room art into reusable drawings`, `Play-test fixes: sword kills ordinary foes in one slash`.
- **Body:** what changed and why, and anything a reviewer must know.
- **Trailers:** AI agents add the co-author trailer their tool asks for, such as `Co-Authored-By: ...`.

### Pull requests

Fill in every section of `.github/pull_request_template.md`:

- **What and why.**
- **How it was checked:** the commands you ran and their results, plus the browser or play-test steps.
- **Screenshots or a short clip** for anything visible.
- **The rooms, drawings and enemies touched,** for editor data.
- **Anything left undone.**

A PR that fails CI or has unanswered review comments is not ready.

## Editor data: `custom-data.js` and `room-maps.js`

Rooms, doors, drawings, custom enemies, blocks and art layers made in the editors are saved to `js/works/custom-data.js`. `tools/works/author-works.mjs` then regenerates `js/works/room-maps.js` from it.

- **Never hand-edit either file.** Change them only through the editors (`npm start`, then `/editor/`) or the tools that write them.
- **Commit them together, in the same commit.**
- **Merge conflicts in these files are not resolved by hand.** Do this instead:
  1. On your branch, open the Room editor › **Export** to save your work as `jump-editor-data.json`.
  2. Rebase onto `origin/main`. For both files, take `main`'s version: `git checkout origin/main -- js/works/custom-data.js js/works/room-maps.js`.
  3. Start the dev server. Open the Room editor › **Import** › **Add it to my work**, and pick your export. This merges safely (`editor/merge.js`): clashing ids are renamed, and you choose whose version of a room you both changed.
  4. Run the checks, then commit both files.
- **Run the door audit after any room change,** and play the changed rooms with the editor's **Play-test** button.

## Agent roles

A task gets one role. The **Lead** may split a large task into several role tasks, each with its own branch and PR. If a task needs two roles (a new enemy needs art *and* code), either the Lead splits it, or one agent does both and says so in the PR. Every role follows **all** the rules above.

### Lead (coordinator)

- **Job:**
  - Turn the owner's request into small tasks, each with one role, one branch and one PR.
  - Write each task brief: the goal, the files likely involved, what done means, and what not to touch.
  - Track open PRs, and sequence PRs that touch the same files (above all the editor data) so they don't conflict.
  - Tell the owner what is ready to merge.
- **Must not:** merge, push to `main`, or approve its own work as a substitute for review.

### Builder (engine and gameplay code)

- **Owns:**
  - `js/**`, except the generated `js/works/room-maps.js`;
  - `tests/**`;
  - `tools/**`.
- **Job:**
  - Features and fixes in the game: movement, weapons (`js/weapons`), abilities, enemies (`js/entities`), the Works systems (`js/works`), UI (`js/ui`), audio (`js/works/audio`).
  - Every behaviour change comes with a test in `tests/`. The kit is `tests/works-kit.mjs`, and `worksSim(room)` simulates a room.
- **Watch for:**
  - Tuning constants live in `js/tuning.js` and the Works files.
  - Saves use the `jump-mv:` storage prefix (`js/core/storage.js`).
  - **Never break existing save data.** Migrate it instead.
  - Keep frame cost low: `node tools/works/perf.mjs` measures it per room.

### Level designer (rooms)

- **Owns:** room content, through the Room editor only. That means `js/works/custom-data.js` together with the regenerated `js/works/room-maps.js`.
- **Job:** new rooms, doors, enemy and item placement, art layers, pacing and difficulty.
- **Checks:**
  - the door audit;
  - `node tools/works/reach.mjs` (reachability with real physics, needs `PLAYWRIGHT_CORE`; see `DEVELOPMENT.md`);
  - a play-test of every changed room.
- **In the PR:** list the room ids changed and added, with a screenshot of each.
- **Must not:** hand-edit the data files or change engine code in the same PR.

### Artist (drawings and visual direction)

- **Owns:**
  - drawings made in the Art editor (saved into `custom-data.js`);
  - sprite code in `js/sprites*.js` and `js/works/b3/`.
- **Job:** characters, enemies, bosses, blocks, items, backdrops and reskins.
- **Sizes:** new drawings start at the game's sizes, from `KINDS` in `editor/common.js` (hero 12×16, enemy 14×12, boss 48×40, block and item 16×16, weapon 14×6, backdrop 480×270).
- **Direction:** follow `js/works/b3/README.md`:
  - hard pixel shapes;
  - the ink outline `#171931`;
  - the accents: gold `#ffca42`, milk `#fffbd5`, fire `#ff4c26` for threats, ice `#88fffa` for the player's side.
- **Before and after** screenshots go in every PR.
- **Must not:** pull in outside images or generated art from online services. Every pixel is drawn here, by the contributors or their local tools.

### Reviewer

- **Job:**
  - Review someone else's PR, never your own.
  - Check out the branch in its own worktree, run the checks, and play the change.
  - Read the diff against the rules above and comment with clear findings: what is wrong, where, and why.
- **Approve** only when the checks pass and every finding is resolved.
- **Must not:** push to the author's branch unless asked, or merge.

### Tester (QA and play data)

- **Job:**
  - Run the suite and the browser checks (`tools/works/browser-smoke.mjs`, `run-routes.mjs`, `reach.mjs`, `perf.mjs`).
  - Play-test PR builds.
  - Read play logs in `editor/analytics.html` (Play data): deaths, heatmaps, room times.
  - Report each bug as a GitHub issue with steps, expected and actual results, and a screenshot or log.
- **Fixes** go to a Builder or Level designer PR.

### Packager (share builds)

- **Job:** build share copies with `node tools/pack-windows.mjs main --dev` and check them.
  - Output goes to `dist/share/`, which is never committed.
  - Check that the package holds no personal paths or emails.
- **Must not:** commit build output, or change game code as part of packaging.

## Map of the repository

| Path | What it holds |
|---|---|
| `index.html`, `js/main.js` | Entry point and frame loop |
| `js/core/` | Input, storage, settings, audio, workers (shared engine) |
| `js/entities/`, `js/weapons/`, `js/abilities/` | Enemies, the arsenal, movement abilities |
| `js/works/` | The Metroidvania: rooms, run logic, saves, audio, analytics, custom art |
| `js/ui/`, `js/render/`, `js/env/` | Menus and HUD, drawing, backgrounds |
| `editor/` | Room editor, Art editor, merge, the play-data viewer |
| `tools/serve.mjs` | The dev server, which the editors save through |
| `tools/works/` | Room authoring, audits, bots, perf, packaging helpers |
| `tools/pack-windows.mjs` | The one-file share build |
| `tests/` | `node --test` suite |
| `reports/` | Past milestone reports. Read only for history. |

## Definition of done

- [ ] On a topic branch from current `origin/main`, with only the task's files changed.
- [ ] `npm test` passes and `node tools/works/door-audit.mjs` exits 0.
- [ ] New behaviour has a test, and visible changes have screenshots.
- [ ] Nothing generated, personal or secret is in the diff.
- [ ] The PR template is filled in and CI is green.
- [ ] Review comments are answered. The owner merges.
