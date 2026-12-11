# M4 — Art Direction, Environmental Storytelling & UI/UX Identity: durable state

Mandate: `~/dev/jump/M4.md` (user-owned, untracked; never commit).
Authorized by the user on 2026-12-11 ("pleas build M4.md").

## Baseline
- The integrated baseline is main `7aff828`, which contains the M3 merge `23af296` (verified
  with `git merge-base --is-ancestor 80d7b90 HEAD`).
- The work happens in worktree `~/dev/jump-m4` on branch `m4-visual-identity`. The main
  checkout `~/dev/jump` stays on main, untouched.
- Do not merge, push or deploy. Do not begin M5.

## Gameplay freeze (M4.md §2)
Rendering must stay isolated from the simulation:
- No change to `js/game.js` stepping, physics, tuning, rooms, enemies, boss, saves or analytics.
- Cosmetic randomness uses its own seeded hash RNG (`js/env/rng.js`), never `Math.random`.
  `Math.random` is shared with gameplay, e.g. machine-gun spread.
- Shake reduction scales the render-side offset but keeps the `rand()` call count unchanged.

The guards are:
- `npm test` (223 in M3, 246 with the M4 tests)
- `npm run measure` (44 measurements)
- `framerate-chapter` replay hashes: assisted full `c063411f`, sequence full `afb41e0f`, manual full100 `ae66d05`

## Phases
| # | phase | status |
|---|---|---|
| 0 | branch and worktree, baseline verification | done |
| 1 | before-evidence capture, performance baseline | done (dist/m4-evidence/before) |
| 2 | research and art direction docs | done |
| 3 | concept competition (3 directions in-engine) and selection | done: A Ember Gothic (2 judges) |
| 4 | environment system | done |
| 5 | sprite kit (Codex gpt-6.2-sol medium) | done (91 sprites) |
| 6 | menus, settings, training and dev tools, pause, death, zone intro, completion | done |
| 7 | boss presentation, pickups, audio pass | done |
| 8 | tests, regression, performance | tests 246, validate 23/23, smoke 19/19, M4 browser 10/10, save compat 13/13, framerate identical; perf re-measured at the end |
| 9 | independent visual review, improvement pass | done: two reviews, a confirmation review, two fix passes (validation/visual-review) |
| 10 | gallery, videos, ZIP, verification | code committed 6862d18; gallery, media, docs done; ZIP built from tools/m4/package.py |

## Decisions
- D1: Environment sprites are indexed ("ramp") and recoloured per zone (`js/env/palettes.js`).
  One modular kit gives six zone identities, and the three concept directions are palette and
  lighting transforms of the same kit, so the competition is real and runs in-engine.
- D2: There are no foreground occluders over the play space. Foreground means vignette, light
  and atmosphere only, so hazards, enemies and projectiles are never hidden.

## Defects
See `validation/visual-review/VISUAL-REVIEW.md` (status per defect) and
`validation/known-limitations/KNOWN-LIMITATIONS.md` (what is still open).

## Continuation
If the context is lost: read this file, `git log m4-visual-identity`, and
`reports/m4-visual-identity/*`, then continue with the first phase that is not done.
