# M3 "The First Trial": working state (development note)

This note is for continuing development. Designers should start with [START-HERE.md](START-HERE.md).

## Setup
- **Branch:** `m3-first-trial`, based on `d67ec75` (M2.1). The approved build `80d7b90` is **merged into `main`** (merge commit `23af296`, no squash). Not pushed.
- **Mandate:** the user's `MASTER-PLAN.md`, kept in the main checkout. It is user-owned and never committed.
- **Commits:** own paths only, using a pathspec. Large media and the delivery ZIP stay out of Git (`.gitignore`).

## Status: complete
- [x] Systems: chapter mode, rooms and doors, hearts and damage, hazards, persistence, title and menu entry, HUD hearts, local analytics with export
- [x] 6 enemy archetypes; 15 rooms, 3 secrets and the boss arena; the 3-phase boss
- [x] Bot routes for every room, secret, the shortcut, and full, 100% and shortcut runs, in 3 switching modes
- [x] Tests (`npm test`), robustness, browser frame-rate checks, browser smoke test
- [x] Independent review; defect register; all critical and high defects fixed
- [x] Media, documentation, final ZIP (built by `tools/chapter/package.py`, verified by `tools/chapter/verify-package.py`)

## Project status (2026-12-11)

| Milestone | Status |
|---|---|
| M1 movement evolution | Done, in `main` |
| M2 game feel | Done, in `main` |
| M2.1 final designer approval | Done, in `main` (`d67ec75`) |
| **M3 The First Trial** | **Implemented, human-playtested up to the final boss, and merged** into `main` (`23af296`, merging `80d7b90`). Officially approved for integration. |
| M4 | **Not authorized.** Do not start. |

- **Gameplay freeze.** M3 was merged exactly as approved: no boss, difficulty, room, weapon, movement, physics, controller-aim, camera or HUD changes. The First Trial remains an experimental chapter, not the final production campaign.
- **Boss difficulty.** The designer found the boss difficult but judged that it calls for practice and mastery, not a nerf. **Preserve the current balance** pending further playtesting.
- **Human playtesting and analytics evaluation: ongoing.** The designer has played the chapter up to the final boss. No human times, scores or analytics from those sessions are recorded in this repository.
- **Not merged:** `4e9c0ef` on `m3-first-trial` (after the approved build) makes a right stick stuck outside its deadzone unable to pin aim away from the mouse. It is a controller-aim change, so it is outside the freeze and awaits a decision.
- Post-merge validation: [validation/post-merge/README.md](validation/post-merge/README.md).

## Pending (human only)
- Further human playtests and evaluation of the local analytics exports: see `review/HUMAN-VALIDATION-CHECKLIST.md`.
- Physical controller validation.

## Re-validating after a change
`sh tools/chapter/validate-all.sh` covers Node. For the browser checks, see `engineering/REPRODUCE.md`.
