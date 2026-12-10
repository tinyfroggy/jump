# M3 "The First Trial": working state (development note)

This note is for continuing development. Designers should start with [START-HERE.md](START-HERE.md).

## Setup
- **Worktree:** the `jump-m3` worktree, branch `m3-first-trial`, based on `d67ec75` (M2.1). Not merged and not pushed.
- **Mandate:** the user's `MASTER-PLAN.md`, kept in the main checkout. It is user-owned and never committed.
- **Commits:** own paths only, using a pathspec. Large media and the delivery ZIP stay out of Git (`.gitignore`).

## Status: complete
- [x] Systems: chapter mode, rooms and doors, hearts and damage, hazards, persistence, title and menu entry, HUD hearts, local analytics with export
- [x] 6 enemy archetypes; 15 rooms, 3 secrets and the boss arena; the 3-phase boss
- [x] Bot routes for every room, secret, the shortcut, and full, 100% and shortcut runs, in 3 switching modes
- [x] Tests (`npm test`), robustness, browser frame-rate checks, browser smoke test
- [x] Independent review; defect register; all critical and high defects fixed
- [x] Media, documentation, final ZIP (built by `tools/chapter/package.py`, verified by `tools/chapter/verify-package.py`)

## Pending (human only)
- Human playtests: see `review/HUMAN-VALIDATION-CHECKLIST.md`.
- Physical controller validation.

## Re-validating after a change
`sh tools/chapter/validate-all.sh` covers Node. For the browser checks, see `engineering/REPRODUCE.md`.
