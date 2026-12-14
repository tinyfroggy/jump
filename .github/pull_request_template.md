<!-- Read AGENTS.md first. One topic per PR. The owner merges. -->

## What and why

<!-- What does this change for the player or the developer, and why? Link the issue if there is one. -->

## Role

<!-- Builder / Level designer / Artist / Tester / Packager / Docs — see AGENTS.md › Agent roles. -->

## How it was checked

- [ ] `npm test` passes
- [ ] `node tools/works/door-audit.mjs` exits 0
- [ ] Played the change in the browser (say where and how below)

<!-- Commands, results, play-test steps. -->

## Before and after pictures

<!-- Required for anything visible: editors, rooms and maps, characters, enemies, drawings, menus. Show the pictures as images, with links to the pr-pictures branch (AGENTS.md › Pictures in a PR). For logic-only changes, write "Logic only, nothing visible changed". -->

| Before | After |
|---|---|
|  |  |

## Editor data (only if `custom-data.js` / `room-maps.js` changed)

<!-- Rooms added or changed (ids), drawings, enemies, blocks, art layers. Both files are in the same commit, and neither was edited by hand. -->

## Left undone / risks

<!-- Anything a reviewer should know. -->

## Rules

- [ ] Topic branch from current `origin/main`. No commits on, or pushes to, `main`.
- [ ] Up to date with `main` when asking for review (GitHub shows no "out of date").
- [ ] New room ids pass `node tools/works/room-ids.mjs` (CI runs it too). Enemy and boss names checked against open PRs. Tests compare lists, not totals (AGENTS.md › Tests that grow with the game).
- [ ] Only explicit paths staged. No `dist/`, ZIPs, media, personal paths, secrets or new dependencies.
