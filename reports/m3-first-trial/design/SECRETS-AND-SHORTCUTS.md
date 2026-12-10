# Secrets and shortcuts (SPOILERS)

**Rules applied** (from [RESEARCH.md](../research/RESEARCH.md), rules 10–12):
- Secrets are optional loops with a harder entry.
- The reward is collected on safe ground.
- A secret never holds a *required* weapon. S2's rocket also sits on the main path in r10.
- Every sequence break demands the destination's technique.
- No reachable combination of room, door and weapons can strand you.

| ID | Entry (hint in the room) | Needs | Reward | Exit | Validated | Clip |
|---|---|---|---|---|---|---|
| S1 The Undercroft | r03: strike the cracked cap of a pillar and drop. Sign: "Those who look down…" | sword (to break), pistol (relic climb) | relic | r05 lower passage. Skips r04, and needs nothing r04 teaches | `--secrets`, `--full100`, 3 modes | [s1-undercroft.mp4](../media/secrets/s1-undercroft.mp4) |
| S2 The Forgotten Mortar | r07: climb to the high shelf, hook across the gap, break the cracked wall. Sign: "Something hums behind the far wall…" | pistol, hook (the scripted route); sword for the wall | relic + early rocket | back to r07 | `--secrets`, `--full100`, 3 modes | [s2-forgotten-mortar.mp4](../media/secrets/s2-forgotten-mortar.mp4) |
| S3 The Examiner's Notes | r14: strike the cracked floor just inside the entrance and drop | sword | relic + boss hints | r15, beside the bell | `--secrets`, `--full100`, 3 modes | [s3-examiners-notes.mp4](../media/secrets/s3-examiners-notes.mp4) |
| k1 Anvil Hall shortcut | r09: a reinforced (Y) wall high on the right | rocket (from S2), rocket jumping | skips r10 and r11 | r12 lower entry | `--shortcuts`, `--shortcut` full run, 3 modes | [k1-anvil-hall-rocket-shortcut.mp4](../media/shortcuts/k1-anvil-hall-rocket-shortcut.mp4) |

## Why the shortcut cannot softlock

- **k1 needs the rocket in hand.** The reinforced wall yields only to rocket blasts. Without a rocket the wall is plainly not passable, and the main path through r10 is open.
- **r12 works without anything from r10 or r11.** Those rooms only teach rocket climbing, and the k1 player arrives with a rocket and has already rocket-jumped to reach the wall.
- **Taking k1 means skipping the r10 pedestal.** The rocket is already owned, so the pedestal would only be a duplicate.
- **The shortcut run passes in all three switching modes.** The run is r01 → s1 → r06 → s2 → r08 → k1 → r13 → s3 → arena. Its checks assert that r04, r10 and r11 were never entered and that nothing was missing afterwards.

## Softlock and backtracking checks

These are in `tests/chapter.test.mjs`:
- **Every door end** (42 of them) is safe to stand on for 2 s.
- **Every side door** can be walked back through, to the room it links to, within 4 s.
- **Top and bottom openings** are one-way drops into secrets. Each of those secrets has a side exit.

**Gate rooms.** After the independent review, a cleared gate room (r09) stays cleared, so coming back from r10 never meets a closed gate with every enemy alive again (D5).

**Restart from checkpoint** is always available in the pause menu, and death always returns you to the last door or bell.

## Validated separately

Each secret also runs on its own from its parent room's entry (`run-routes.mjs --secrets`). That separate run uses a developer entry and grants the weapons the detour expects. The legitimate fresh-save runs that include them are `--full100` and `--shortcut`.
