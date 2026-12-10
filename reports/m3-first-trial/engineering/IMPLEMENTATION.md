# Implementation summary

**Milestone:** M3, The First Trial.
**Branch:** `m3-first-trial` (git worktree), based on `d67ec75` (M2.1).
**Status:** not merged and not pushed. See [COMMITS.md](COMMITS.md).

## What was built

| MASTER-PLAN requirement | Delivered |
|---|---|
| Standalone chapter, menu entry "The First Trial" | Title-screen entries Begin, Continue and New run. Separate from the Tutorial and Sandbox, whose code paths are untouched. |
| 15 rooms, 3 secrets, 1 boss arena | 5 zones × 3 rooms, S1–S3, The Crucible Heart ([ROOMS.md](../design/ROOMS.md)) |
| Mandatory 3-phase boss | THE EXAMINER: Understanding, Adaptation, Mastery ([BOSS.md](../design/BOSS.md)) |
| 4–6 enemy archetypes as movement opportunities | 6: crawler, drifter, sentry, charger, bulwark, pod ([ENEMIES.md](../design/ENEMIES.md)) |
| Progressive weapons, sword from the start | sword, then pistol r02, hook r05, MG r07, rocket r10 (or early from S2), sniper r13 ([WEAPONS.md](../design/WEAPONS.md)) |
| Sequence breaks need a later skill; no softlocks | k1 needs the S2 rocket. Every door end is safe, and every side door can be walked back through ([SECRETS-AND-SHORTCUTS.md](../design/SECRETS-AND-SHORTCUTS.md)) |
| Manual, Assisted and Sequence switching | All rooms, secrets, the shortcut and full runs pass in all 3 modes |
| 3 hearts, i-frames, retry in 0.3–0.6 s | 3 hearts, 1.0 s i-frames. Death retry takes about 0.46 s, hazards about 0.46 s, voluntary retry 0.32 s. These are asserted in tests |
| Boss death restarts only the boss; weapons persist | Tested |
| Checkpoints and persistence; a corrupt save must not break startup | Checkpoint at every door and bell. Validated and memoised save. Corrupt or out-of-room checkpoints are handled |
| Unrelated preferences preserved | Separate `jump.trial.*` keys. The switching mode and loadout use their existing keys |
| Dev tools separate | Dev room entry never writes the save. Dev keys flag the run, and flagged runs set no records |
| Unavailable weapons not in the cycle | Only owned weapons are cycled or selectable |
| Local, exportable analytics that never change gameplay | `jump.trial.analytics.v1`. Export from the pause menu or the title screen. Isolation is tested |
| Measured movement capabilities | `tools/chapter/measure.mjs` gives [MOVEMENT-REFERENCE.md](../design/MOVEMENT-REFERENCE.md) |
| Research with real sources | [research/](../research/) |
| Browser tests at 30/60/144 Hz and jitter | Bit-identical to Node at every rate ([validation](../validation/README.md)) |
| Full runs in 3 modes; secrets validated separately; robustness | `validate-all.sh`: 23/23 PASS |
| Independent review; defect register | 13 findings, 12 fixed, 1 intended ([DEFECT-REGISTER.md](../validation/DEFECT-REGISTER.md)) |

## Size

There are about 8,200 added lines across 47 files since `d67ec75`. That breaks down as:
- Chapter code: about 2,850 lines.
- Sprites: about 1,400.
- Tests: about 370.
- Tools: about 3,300 (including capture).

## Key numbers

| Table | Where |
|---|---|
| `HEALTH` | `js/chapter/chapter.js` |
| `FOES` | `js/chapter/enemies.js` |
| `BOSS` | `js/chapter/boss.js` |

All three are documented in [DIFFICULTY.md](../design/DIFFICULTY.md), [ENEMIES.md](../design/ENEMIES.md) and [BOSS.md](../design/BOSS.md).
