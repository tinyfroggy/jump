# AGENTS.md — rules and roles for every agent working on JUMP

Read this whole file before you change anything. It applies to every AI agent (Claude, Codex, or any other) and to every human contributor. `DEVELOPMENT.md` has the technical detail: how to run, test and package. This file says how work is allowed to happen.

## What this project is

**JUMP · The Unending Works** is a 2D pixel-art Metroidvania in plain JavaScript on a `<canvas>`. It has rooms, bosses, a weapon arsenal, a grappling hook, a save system, and in-browser editors for rooms and art.

- No framework, no bundler, no npm dependencies. Node 22 or newer runs the dev server, the tools and the tests.
- `npm start` serves the game at http://127.0.0.1:8080/ (set `PORT` to change it). The editors are at `/editor/`.
- The repository is public: https://github.com/tinyfroggy/jump. The owner is **tinyfroggy**, and only the owner merges into `main`.
- **GitHub enforces the rules.** `main` refuses direct pushes from everyone, the owner included. A change reaches `main` only as a pull request (PR) whose checks passed. Contributors' PRs also need the owner's approval.
- **The checks run on your own computer, not on GitHub.** There is no paid service and no CI to wait for: `npm run check` is the one check command, the pre-push hook runs it on every branch you push, and the owner's merge script runs it again on top of the latest `main` before anything merges (see *Workflow* and *Merging PRs*).

## If the person you work for is not a developer

Many contributors here never touch git. They tell their agent what they want in plain words, like "make the second boss harder", "add a room after C4" or "send my new drawings to the game". **You do all the git and GitHub work for them,** and you follow every rule in this file while you do it.

- **Do the whole loop yourself:** sync with `main`, make a branch, change the files, run the checks, commit, push and open the PR. Never ask them to type git commands.
- **Speak plainly.** Say what you changed in the game and how to see it ("start the game, go to room C4, the new door is on the right"). Skip hashes and git jargon. If you must name something, explain it in one short sentence. For example: "A pull request is a proposal; the owner looks at it and adds it to the game."
- **Always end with the PR link** and what happens next: "The owner will review it. When it's merged, it's in the game for everyone."
- **If they ask you to put something straight into the game, `main`, or "push it":** do not try to get around the rules. Open a PR and explain that this is how the project works. GitHub would refuse anything else anyway.
- **Never merge, approve your own PR, or change repository settings,** even if asked. Only the owner does those.
- **When the owner asks for changes on the PR** (review comments), read them and fix them on the same branch. Then tell your person in plain words what was asked and what you did.
- **Their editor work is theirs to send.** When they made rooms or drawings in the editor and ask you to send them in, commit their `js/works/custom-data.js` and `js/works/room-maps.js` on a topic branch and open a PR. See *Editor data* below.
- **Before starting anything new,** bring their copy up to date with `main` (see *Workflow*), so they never work on an old version.
- **Logins are theirs to do.** If GitHub needs a login, run `gh auth login --web` and let them finish it in their browser. Never ask them to paste a password or token into the chat.
- **"I finished the room, share it"** (or the same for drawings) means: send their editor work as a PR. Follow *Sending editor work* under *Editor data*:
  1. Remind them to play the changed rooms with the editor's **Play-test** button, if they haven't.
  2. Commit the work on its branch and run `npm run check`.
  3. Commit both data files together on a `rooms/<what-they-made>` branch.
  4. Open the PR, with the room ids and a before and after picture of each room (see *Pictures in a PR*).
  5. Give them the link and switch their copy back to `main`.
  - If a check fails, tell them in plain words what is wrong and in which room. Fix it in the editor with them; never by hand-editing the data files.

## First-time setup on a new computer (the agent does this)

1. **Tools:** Git, Node.js LTS (22 or newer) and the GitHub CLI (`gh`).
   - On Windows: `winget install Git.Git OpenJS.NodeJS.LTS GitHub.cli`, then open a new terminal.
   - Elsewhere: use the system package manager.
   - Nothing else is needed. GIF previews and the art tools are plain Node. `tools/record.mjs` always needs an ffmpeg that is already installed for its `.webm` clip (`--gif` only adds a GIF encoded by our own encoder; it does not remove the ffmpeg prerequisite); it says so and stops if there is none.
2. **Log in:** `gh auth login --web`. The person finishes the login in their browser.
3. **Accept the invitation:** the owner adds each contributor as a collaborator, and the person accepts the invitation in their GitHub email or at https://github.com/tinyfroggy/jump/invitations. Without it, pushing a branch fails with "permission denied". Until it's accepted, work on a fork: `gh repo fork tinyfroggy/jump --clone`, then open the PR from the fork.
4. **Get the code:** `gh repo clone tinyfroggy/jump`, then `cd jump`.
5. **Turn on the hooks:** `npm run setup`.
   - On Windows, PowerShell may refuse with "npm.ps1 cannot be loaded because running scripts is disabled". Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once and try again, or call `npm.cmd` instead of `npm`.
   - Keep the copy out of OneDrive, Dropbox and other synced folders: syncing locks and duplicates files while git and the editors write them. `C:\dev\jump` is a good place.
6. **Tell git who they are,** once per computer, before the first commit. Use their name and their private GitHub no-reply address, never their personal email (rule 7):
   ```sh
   git config --global user.name "<their name>"
   git config --global user.email "$(gh api user --jq '"\(.id)+\(.login)@users.noreply.github.com"')"
   ```
   In PowerShell, run the `gh api user ...` part on its own first and paste its output in as the email.
7. **Play and edit:** `npm start`, then open http://127.0.0.1:8080/. Choose **Editor** on the title screen for the room and art editors. Keep the terminal open while playing; the editors save into the copy.


## The rules (non-negotiable)

1. **Never push to `main`. Never commit on `main`.** Every change goes the same way: branch → PR → checks → review → the owner merges. There are no exceptions, for you, the owner's agent or the owner. GitHub refuses direct pushes to `main`.
2. **Run `npm run setup` once in every new clone.** It turns on the repo's git hooks (`.githooks/`), which refuse commits on `main` and pushes to `main` or `original`, and run `npm run check` on every branch before it is pushed. Never bypass a hook: no `--no-verify`, and no `core.hooksPath` changes.
3. **Never rewrite shared history.** No force-push to `main`, `original` or anyone else's branch. No deleting remote branches you did not create. Force-pushing *your own* PR branch after a rebase is fine (`git push --force-with-lease`).
4. **The checks must pass before you ask for review:** `npm run check` (exit 0). It runs the whole test suite, the door audit, the room id check against `main` and every open PR, and the check for generated and personal files, on a clean copy of your last commit. The pre-push hook runs it for you, and the owner's merge script runs it again before merging. Say in the PR that it passed. Never delete, skip or weaken a test to make it pass. If a test is wrong, say why in the PR and fix it in its own commit. Without a browser (`PLAYWRIGHT_CORE` unset) the browser tests are skipped, and check prints how many tests it skipped and why (for example, "skipped: no browser (set `PLAYWRIGHT_CORE` to run them)") — such a pass still exits 0, but it did not run those tests, so do not read it as the whole suite.
5. **Add nothing new to install.** No npm packages, no CDN scripts, no global installs, no build step. Use only local, licensed tools and assets. No cloud generation, paid services or external research for game content. Never ask anyone for credentials, and never commit any. Logins happen in the person's own browser (`gh auth login --web`).
6. **Stage explicit paths only:** `git add path/to/file`. Never `git add -A`, `git add .` or `git commit -a`. Contributors keep their own notes and editor work in the folder, and blanket adds sweep them in.
7. **Never commit generated or personal files:**
   - `dist/`, ZIPs, videos, frame dumps and review media;
   - `js/works/custom-data.shipped.json`;
   - the owner's planning notes (`BIT-TASKS.md`, `JUMP-CURRENT-STATE.md`, `MASTER-PLAN.md`, `M4.md`, briefs);
   - anything with a personal path (`/home/<name>/`, `C:\Users\<name>\`) or an email address.
8. **One topic per PR.** Keep PRs small. Do not mix a refactor with a feature, or code with editor data, unless one needs the other.
9. **Leave other people's uncommitted work alone.** If `git status` shows changes that you did not make and that the person you work for did not ask you to send, do not commit, stash, restore, reset or overwrite them. Work in a separate worktree instead (see *Workflow*). This matters most for `js/works/custom-data.js` and `js/works/room-maps.js`, which the editor rewrites as people work.
10. **When unsure, stop and ask** in the PR or the chat. Do not guess on anything that is hard to undo: history, deletions, saves, the editor data files.

## Branches

| Branch | What it is | Who writes to it |
|---|---|---|
| `main` | The game: The Unending Works. The only line that ships. | Nobody directly. PR merges by the owner only. |
| `original` | The original JUMP (The First Trial, Training, Tutorial), as it was on 2026-12-13. An archive. | Nobody. Read-only. |
| `claude` | The Works with Claude's alternative art, kept for comparison and reuse. | Nobody, unless the owner asks. |
| `codex`, `jump-metroidvania` | Retired names of older Works states. | Nobody. Do not branch from them. |
| `pr-pictures` | Before and after pictures for PRs, one folder per PR branch (see *Pictures in a PR*). Never merged. | Anyone, adding files only. |
| `<topic>/<short-name>` | Your work for one PR. | You. |

Name your branch by its topic: `feat/`, `fix/`, `rooms/`, `art/`, `audio/`, `docs/`, `test/`, `tools/`. Examples: `rooms/c10-flooded-gallery`, `fix/hook-through-ceiling`, `art/clerk-boss-frames`.

## Workflow

```sh
git fetch origin
git worktree add ../jump-<name> -b <topic>/<name> origin/main   # a clean copy, away from anyone's open work
cd ../jump-<name>
npm run setup                                                     # hooks, once per clone or worktree

# ... make the change, add or update tests ...
git add <the exact files you changed> && git commit
npm run check                                                     # tests, door audit, room ids, files: on the commit

git push -u origin <topic>/<name>                                 # the hook runs npm run check again; a failure stops the push
gh pr create --base main --fill                                   # then complete the template
```

- **`npm run check` checks your last commit, not your folder.** It copies the commit to a temporary folder and tests that, so commit first. Uncommitted files never change the result, and nothing in your folder is touched. It takes about a minute. If the room id check reports a clash, rename your new room (the older PR keeps the id).
- **A failed check stops the push.** Fix the problem, commit, and push again. Never skip the hook (`--no-verify`): the owner's merge script runs the same checks and refuses the PR anyway.

- **Keep the branch current** with `git fetch origin && git rebase origin/main`, then push with `--force-with-lease`. Do not merge `main` into your branch unless rebasing is impossible. Do it before asking for review, and again whenever GitHub says the branch is out of date: a PR can merge only when its checks passed on top of the latest `main`.
- **After review,** push fixes as new commits so the reviewer sees what changed. The owner may squash when merging.
- **When the PR is merged,** delete your local copy of it straight away: remove the worktree (`git worktree remove ../jump-<name>`, never with `--force`) and then the local branch (`git branch -d <topic>/<name>`). The owner does not want old branches piling up on the computer.

### Cleaning up merged branches

The owner deletes old branches often and wants them gone from the computer once their work is in `main`. Whenever you finish a PR, or the owner asks you to tidy up, do this:

```sh
git fetch --prune origin
git switch main && git pull --ff-only        # in the main folder; skip the pull if it has someone's unsaved work
git branch --merged origin/main               # the branches whose work is already in main
```

- **Delete every local branch listed** with `git branch -d <branch>`, except `main`.
- **Delete local copies of the archive branches too** (`original`, `claude`, `codex`, `jump-metroidvania`). They stay on GitHub, so nothing is lost. `git branch -d` removes them as long as they match GitHub.
- **A branch that is open in a worktree:** remove the worktree first with `git worktree remove <path>`, then delete the branch. If `git status` in that worktree shows changes, leave the worktree and the branch alone and tell the owner. Someone may still be working there.
- **Keep branches that are not merged** (they hold work that is not in `main`). Use `git branch -d`, never `-D`: `-d` refuses to delete unmerged work.
- **Remote branches:** GitHub deletes a PR's branch when it is merged. Never delete a remote branch you did not create.
- **Finish with `git worktree prune`,** and tell the owner which branches were deleted and which were kept, and why.

### Commit messages

Follow the style already in the log:

- **Subject:** `Area: what the player or developer gets`, in plain English, ideally under 90 characters. Examples: `Room editor: cut pieces of the game's painted room art into reusable drawings`, `Play-test fixes: sword kills ordinary foes in one slash`.
- **Body:** what changed and why, and anything a reviewer must know.
- **Trailers:** AI agents add the co-author trailer their tool asks for, such as `Co-Authored-By: ...`.

### Pull requests

Fill in every section of `.github/pull_request_template.md`:

- **What and why.**
- **How it was checked:** the commands you ran and their results, plus the browser or play-test steps.
- **Before and after pictures** for anything that can be seen. See *Pictures in a PR* below.
- **The rooms, drawings and enemies touched,** for editor data.
- **Anything left undone.**

A PR whose `npm run check` fails, that is out of date with `main`, or that has unanswered review comments is not ready.

### Show new characters before opening a PR

**Before you open a PR for any new or changed character, enemy, boss, drawing or animation, show the person you work for pictures and a short video or GIF of the actual art, animations and attack effects first.** Wait for their OK and make the changes they ask for. Only open the PR after they approve the look — a PR is not the first look. This applies to every agent and contributor doing art work for the owner.

### Pictures in a PR

The owner reviews by looking. So **every PR that changes something you can see has before and after pictures in its description,** shown as images, not described in words.

- **Pictures are required** for changes to the editors, rooms and maps, new or changed characters, enemies, bosses, drawings, items, menus, the HUD, effects and lighting. For a brand-new thing (a new room, a new character), the "before" is where it goes, or "nothing yet", and the "after" shows it.
- **No pictures are needed** when only logic changes and nothing on screen looks different: rules, physics numbers, saves, tests, tools, docs. Say "Logic only, nothing visible changed" in the template.
- **How to take them:** "before" from `origin/main`, "after" from your branch, the same place in the same size. Use the browser tools in `DEVELOPMENT.md` (headless Chromium through `PLAYWRIGHT_CORE`), or your person's own screenshots. Show the actual room, editor panel or sprite, not the whole desktop. For motion (an animation, a boss move), a short GIF is better.
- **Where they go:** never in the PR's own commits, because media must not reach `main` (rule 7). Put them on the shared `pr-pictures` branch, in a folder named after your PR branch, and link them in the PR:
  ```sh
  git fetch origin pr-pictures
  git worktree add ../jump-pictures origin/pr-pictures --detach
  mkdir -p ../jump-pictures/<topic>/<name>
  cp before.png after.png ../jump-pictures/<topic>/<name>/
  cd ../jump-pictures
  git add <topic>/<name>/before.png <topic>/<name>/after.png
  git commit -m "Pictures: <topic>/<name>"
  git push origin HEAD:pr-pictures          # if it is refused, run: git pull --rebase origin pr-pictures, then push again
  cd - && git worktree remove ../jump-pictures
  ```
  In the PR description: `![before](https://raw.githubusercontent.com/tinyfroggy/jump/pr-pictures/<topic>/<name>/before.png)`. Do the same for `after`. Open the PR on GitHub and check that the pictures show.
- **Only add files to `pr-pictures`.** Never delete, rewrite or force-push it.

## Editor data: `custom-data.js` and `room-maps.js`

Rooms, doors, drawings, custom enemies, blocks and art layers made in the editors are saved to `js/works/custom-data.js`. `tools/works/author-works.mjs` then regenerates `js/works/room-maps.js` from it.

- **Never hand-edit either file.** Change them only through the editors (`npm start`, then `/editor/`) or the tools that write them.
- **Commit them together, in the same commit.**
- **Merge conflicts in these files are never resolved by hand.** Use `tools/works/merge-editor-data.mjs`. It does the same safe merge as the Room editor's Import › *Add it to my work*: clashing drawings, enemies and room ids are renamed, nothing is lost, and the result is checked before anything is written. For a branch that conflicts with `main`:
  ```sh
  git show HEAD:js/works/custom-data.js > ../my-editor-data.js      # your version, before the rebase
  git fetch origin && git rebase origin/main
  # Each time the rebase stops on these two files:
  git checkout HEAD -- js/works/custom-data.js js/works/room-maps.js   # start from what is already rebased
  node tools/works/merge-editor-data.mjs ../my-editor-data.js           # add your work on top
  git add js/works/custom-data.js js/works/room-maps.js && git rebase --continue
  ```
  - If the tool lists **rooms changed on both sides**, `main`'s version is kept. Tell your person and the owner which rooms they are. Use `--prefer-added` only if the owner agrees.
  - If the tool **fails the checks**, run `git rebase --abort`, explain in the PR, and ask the owner.
- **Sending editor work** from a person's own copy, where they edited on `main` without a branch:
  ```sh
  git switch -c rooms/<what-they-made>       # the unsaved editor changes come along
  git add js/works/custom-data.js js/works/room-maps.js
  git commit -m "Rooms: <what they made>" && git push -u origin HEAD
  gh pr create --base main --fill
  git switch main                            # back to main, which is clean again
  ```
  - After the merge, update with `git pull` on `main`.
  - Work saved in `Documents\JUMP-work\my-work.json` (the shared ZIP build) is added the same way: `node tools/works/merge-editor-data.mjs <path to my-work.json>` on a topic branch.
- **Run the door audit after any room change,** and play the changed rooms with the editor's **Play-test** button.

## Parallel work and merging

Many branches are open at once: new rooms, enemies, bosses and mechanics. Each one passes its checks alone. Problems appear when two of them meet on `main`. These rules keep that from happening.

### Tests that grow with the game

A test must not break because *someone else* added content. If adding a room forces you to edit a test about a different room or feature, that test is too rigid. Fix the test, in its own commit, and say why in the PR. Do not just change its number.

- **Never pin a total** of rooms, doors, Vessels, enemies, bosses or pickups as a number. Compare lists with each other instead:
  - `tests/works/world/registry.test.mjs` checks that every room table lists the same rooms (`rooms.js`, `layout.js`, `room-maps.js`, `art/rooms/index.js`, `audio/ambience.js`).
  - Vessels are compared with `VESSELS` in `tools/works/secrets.mjs`.
  - If you need a guard against losing content, use a floor (`>= 27`). Lower it only when something is removed on purpose.
- **A room's test may pin that room's own content:** its foes, pickups, gates and art. A PR that changes the room updates its test.
- **Doors:** a room test names the doors that room is built around, with `assertDoorsInclude(s, room, [...])` from `tests/support/works-kit.mjs`. Other rooms may add doors to it later. `tests/works/world/doors.test.mjs` checks every door in the game, so a new door is never left unchecked.
- **Reachability:** pin the exceptions (the rooms the sword alone cannot reach), not how many rooms are reachable.
- **A new registry** (a list every new room, enemy or boss must join) gets a line in `tests/works/world/registry.test.mjs` or a test like it.
- **Never delete or loosen a check to get green.** A rigid test becomes a flexible one that still fails on real mistakes. Prove it: break the thing on purpose and see the test fail.

### Avoiding conflicts between branches

- **New room ids are checked automatically,** by `node tools/works/room-ids.mjs`, a part of `npm run check`. So it runs before every push (the hook) and again before every merge (the merge script), against the open PRs of that moment. It reads the game's room list (`ROOMS` in `js/works/rooms.js`, editor rooms included) at each open PR, and finds the rooms each PR adds. It fails when a room your PR adds is already on `main`, or is added by an open PR opened before yours: the older PR keeps the id. Rename your room and push again.
  - Run `node tools/works/room-ids.mjs` on your branch right after naming a new room, to find a clash early.
  - PRs from forks are listed but their code is not run; their rooms are checked when they are merged.
  - Put new room ids in the PR title, like `Rooms: A14 Coal Stair`, so people can see them.
  - For enemy glyphs and boss names, nothing checks open PRs yet. Look first: `gh pr list --state open --search "<name>"`.
- **Shared lists: one entry per line, in order.** Add a room, enemy or boss on its own line in its place (`A14` after `A13`), never at the end of a one-line list. Two branches that each add an entry then touch different lines and merge without a conflict. `js/works/art/rooms/index.js` and `js/works/audio/ambience.js` show the pattern.
- **Prefer new files to shared ones.** Put a new enemy, boss or room's art in its own file (`art/actors/<stem>.js`, `art/rooms/<id>.js`, `boss-<name>.js`), and only register it in the shared lists.
- **Stacked PRs** (a PR whose base is another PR's branch) only when the work truly needs the other's code. The hook checks them too. When the first one merges, GitHub moves the second onto `main`, and the merge script updates and checks it again before it merges.
- **Keep branches short-lived.** Rebase on `main` at least daily while a PR is open. Rebase at once when `main` changes files you touch.
- **Editor data PRs** (`custom-data.js`, `room-maps.js`) merge one at a time. The next one is brought up to date with `tools/works/merge-editor-data.mjs` before it merges (see *Editor data*).

### Merging PRs

Only the owner merges, or the owner's agent when the owner says so in the chat. Merge **one PR at a time**, always with the merge script:

```sh
node tools/merge-pr.mjs <n>              # add --dry-run to check without merging
```

It does every step that keeps `main` green, so none can be forgotten:

1. **Refuses** a PR that is not open, not based on `main`, a draft, or conflicting; a contributor's PR without an approving review; and a PR from a fork until you have read its code and add `--reviewed` (the checks run its code on your computer).
2. **Brings it up to date:** if the PR does not contain the latest `main`, it runs `gh pr update-branch <n>` (merges `main` into the branch, no force-push) and uses the new commit.
3. **Checks exactly that commit** with `npm run check`, room ids included against the open PRs of that moment.
4. **Posts the result** on the commit as the `local-check` status. GitHub requires it, green, on a branch up to date with `main`, before a PR can merge.
5. **Starts again** if `main` moved during the check. Otherwise it **merges exactly the tested commit** (`--match-head-commit`). The owner's own PR merges with `--admin`, because it needs no approval; a contributor's never does.
6. **Checks `main` afterwards:** if the new `main` is not exactly the tested commit, it runs the checks on `main`. If they fail it says so: **stop merging**, open a `fix/` or `test/` PR, merge it the same way, then go on.

Order the PRs first: a PR before any PR stacked on it, independent and small PRs first, editor data PRs one at a time. A `CONFLICTING` PR is fixed on its own branch first (editor data through `merge-editor-data.mjs`), never by dropping someone's work. Without the script (it should not happen), do the same steps by hand: `gh pr update-branch`, `npm run check` on the PR's head, post the status, `gh pr merge <n> --merge --match-head-commit <sha>`, then check `main`.

When the batch is done, clean up local branches (see *Cleaning up merged branches*), and tell the owner what merged, what was skipped, and why.

## Agent roles

A task gets one role. The **Lead** may split a large task into several role tasks, each with its own branch and PR. If a task needs two roles (a new enemy needs art *and* code), either the Lead splits it, or one agent does both and says so in the PR. Every role follows **all** the rules above.

### Lead (coordinator)

- **Job:**
  - Turn the owner's request into small tasks, each with one role, one branch and one PR.
  - Write each task brief: the goal, the files likely involved, what done means, and what not to touch.
  - Track open PRs, and sequence PRs that touch the same files (above all the editor data) so they don't conflict.
  - Tell the owner what is ready to merge.
- **Must not:** merge, push to `main`, or approve its own work as a substitute for review.
- **The owner's Lead** may approve and merge a contributor's PR, but only when the owner says so in the chat for that PR. Merge by the steps in *Merging PRs*, one PR at a time.

### Builder (engine and gameplay code)

- **Owns:**
  - `js/**`, except the generated `js/works/room-maps.js`;
  - `tests/**`;
  - `tools/**`.
- **Job:**
  - Features and fixes in the game: movement, weapons (`js/weapons`), abilities, enemies (`js/entities`), the Works systems (`js/works`), UI (`js/ui`), audio (`js/works/audio`).
  - Every behaviour change comes with a test in the folder for the thing it tests (`tests/README.md`: `engine/`, `editor/`, `works/<area>/`). The kit is `tests/support/works-kit.mjs`, and `worksSim(room)` simulates a room.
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
- **In the PR:** list the room ids changed and added, with a before and after picture of each.
- **Must not:** hand-edit the data files or change engine code in the same PR.

### Artist (drawings and visual direction)

- **Skill:** read `.agents/skills/jump-enemy-art/SKILL.md` before drawing or exporting cast art; its offline exporter covers every actor's states and frames (JSON + PNGs + Art Editor import).
- **Owns:**
  - drawings made in the Art editor (saved into `custom-data.js`);
  - sprite code in `js/sprites/` and `js/works/b3/`.
- **Job:** characters, enemies, bosses, blocks, items, backdrops and reskins.
- **Sizes:** new drawings start at the game's sizes, from `KINDS` in `editor/shared/common.js` (hero 12×16, enemy 14×12, boss 48×40, block and item 16×16, weapon 14×6, backdrop 480×270).
- **Direction:** follow `js/works/b3/README.md`:
  - hard pixel shapes;
  - the ink outline `#171931`;
  - the accents: gold `#ffca42`, milk `#fffbd5`, fire `#ff4c26` for threats, ice `#88fffa` for the player's side.
- **Before and after** pictures go in every PR (see *Pictures in a PR*).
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
  - Read play logs in `editor/play-data/` (Play data): deaths, heatmaps, room times.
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
| `js/sprites/` | Pixel sprites as classic scripts, loaded by `index.html` in order |
| `js/entities/`, `js/weapons/`, `js/abilities/` | Enemies, the arsenal, movement abilities |
| `js/works/` | The Metroidvania: `run.js`, `bosses/`, `foes/`, `abilities/`, `world/`, `view/`, `custom/`, `playdata/`, `art/`, `audio/`, the data files. See `js/README.md` |
| `js/ui/`, `js/render/`, `js/env/` | Menus and HUD, drawing, backgrounds |
| `editor/` | JUMP Studio (`editor/index.html`): one folder per editor (rooms, art, enemies, bosses, texts, progress, play-data, home), `shared/` and `studio/`. See `editor/README.md` |
| `tools/serve.mjs` | The dev server, which the editors save through |
| `tools/works/` | Room authoring, audits, bots, perf, packaging helpers, `merge-editor-data.mjs` |
| `tools/pack-windows.mjs` | The one-file share build |
| `tests/` | `node --test` suite: `engine/`, `editor/`, `works/<area>/`, `support/`. See `tests/README.md` |
| `reports/` | Past milestone reports. Read only for history. |

## Definition of done

- [ ] On a topic branch from current `origin/main`, with only the task's files changed.
- [ ] `npm run check` passes on a branch up to date with `main`.
- [ ] No test was changed just to update a count because of content added elsewhere (see *Tests that grow with the game*).
- [ ] New behaviour has a test, and visible changes have before and after pictures in the PR.
- [ ] New or changed characters, enemies, bosses, drawings and animations were shown as pictures and a short video/GIF, with attack effects, and approved by the person before the PR was opened.
- [ ] Nothing generated, personal or secret is in the diff.
- [ ] The PR template is filled in.
- [ ] Review comments are answered. The owner merges.
- [ ] After the merge, your local branch and worktree are deleted (see *Cleaning up merged branches*).
