# tear adoption map — proposal

Status: **proposal only**. `@anomaly/tear` (and Bun for its model layer) are **not** project
dependencies and are not used by `npm test` or `tools/check.mjs`. This file records the
opportunities found in the devx audit so the owner can decide later; nothing here should be added
to `package.json` or a feature PR without that decision (AGENTS.md rule 5: add nothing to install).

## Why it needs an owner decision

AGENTS.md rule 5 forbids new installs ("No npm packages, no CDN scripts, no global installs, no
build step") and the repository has zero dependencies by design. Tear property tests need
`@anomaly/tear` as a dev dependency; tear model tests additionally need Bun on `PATH`. That is a
governance blocker, not a technical one: the prototype properties ran successfully against this
codebase during the audit.

Options for the owner:

1. **Narrow dev-only exception** — add `@anomaly/tear` as a devDependency (and document Bun for
   the model suite) while keeping runtime/build at zero dependencies.
2. **Keep tear audit-side** — keep the property tests in the audit folder and port the valuable
   properties into plain `node:test` generators (the repo already uses generated/table tests).
3. **Status quo** — no tear in-tree; keep the audit artifacts as one-off reports.

## Where tear fits best

### Property tests (`@anomaly/tear/pbt/node`, runs under today's `node --test`)

Pure data-in/data-out functions with sharp invariants:

| Target | Useful properties |
|---|---|
| `editor/shared/merge.js` `mergeWork` | Nothing of mine is lost; every reference follows a rename; merge is idempotent; inputs are not mutated. Highest-value target (already prototyped by the rooms-data audit). |
| `editor/shared/share.js` `stripPersonal` | No e-mail/home path survives prose; stripping is idempotent; `frames`/`map` pixel rows stay byte-identical even when a row looks like a path. Already prototyped by the devx audit. |
| `js/works/custom/art-anim.js` `pickFrame` | Always returns an in-range frame index for arbitrary tags/durations/fps/t; hurt without tags blinks; once-states hold the last frame. |
| `js/works/art/astra/foe-motion.js` pose functions | Frame index in range and state canonical for arbitrary foe fields; division-by-speed edge cases. |
| `editor/art/art-logic.js` | Fill never crosses barriers; outline/ramps preserve canvas size; tag ranges clamp; palette limits. |
| `js/works/custom/custom.js` (`bodyBox`, `foeSpeed`, `foeDamage`) and `tools/works/room-ids.mjs` decision core | Clamps stay within documented ranges; room-id conflict decisions are symmetric/order-correct. |

### Model tests (`*.tear.ts` via `tear test`, needs Bun)

Sequence-shaped behaviour where shrinkers help find the losing action sequence:

| Target | Useful model |
|---|---|
| Saves through `worksSim` (`tests/support/works-kit.mjs`) | Sequences of kill/door/rest/save/reload: flags stay monotonic; enemies respawn per rules; shrinking reports a minimal tape that loses progress. |
| Editor merge sequences | `merge(theirs) → edit → merge(theirs again) → takeTheirs` variants: idempotence and no silent overwrites across interleavings. |
| Play-dock reload-on-save (`editor/studio/play-dock.js`) | Save events interleaved with play-test navigation. |

## Recommended first step if adopted

Start with the two already-proven properties (`mergeWork` and `stripPersonal`) as plain
`node:test` generators first (zero dependency, mechanical port). If the owner later allows the
dev-only tear dependency, those same properties can move to `@anomaly/tear/pbt/node` and gain
shrinking/replay tokens; model tests come after the property layer is green.
