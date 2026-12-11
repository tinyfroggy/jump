# Defect register

This register combines two sources:
- **Internal defects (M-xx)**, found during development, self-review and the scripted sweeps.
- **The independent review (D1–D13).** It was run by a separate read-only agent (Claude Opus, high effort) against `m3-first-trial` vs `d67ec75`. That agent verified items with Node harness probes or by reading the code. Its full table is reproduced below.

Every critical and high defect is fixed and has a regression test. The commit is given for each fix.

## Severity scale

| Severity | Meaning |
|---|---|
| critical | Breaks a required flow for every player. |
| high | Breaks fairness, progression or another mode. |
| medium | Real gameplay or integrity issue with a workaround. |
| low | Polish, robustness or tooling. |

## Internal defects

| ID | Sev | Area | Description | Found by | Status | Commit, test |
|---|---|---|---|---|---|---|
| M-01 | **critical** | Pause menu | Opening the pause menu inside the chapter threw an exception every step. `stations()` looked up `LEVELS['trial:<id>']`, which does not exist. Result: no pause menu, no Restart, no Return to title. | browser stills (`tools/chapter/stills.mjs` captured a menu-less pause) | fixed | `9e7be51`; test "pause menu items resolve inside the chapter" |
| M-02 | high | Damage fairness | A crawler hit knocked the player into spikes, costing two hearts within 0.6 s for one mistake. | robustness sweep (r01 start-delay trials died) | fixed. First version in `8c40306`; replaced by the dedicated grace window after review D1 | `3be25fe`; hazard tests |
| M-03 | high | Progression | The r07 secret shelf was sealed by geometry, so S2 was unreachable. | secret routes (`--secrets`) | fixed | `fe0313d` |
| M-04 | high | Crash | Entering S3 through its top opening crashed: no respawn cell for the door key. | secret routes | fixed. Every door now has a fallback respawn | `fe0313d`; test "every linked opening has a respawn point" |
| M-05 | medium (tooling) | Validation | Browser replays at different frame rates diverged from Node. Rendering consumed the shared `Math.random` between steps. | frame-rate check | fixed. Separate render RNG during replays. Every rate now gives an IDENTICAL checksum | `8c40306` |
| M-06 | low (tooling) | Validation | Frame-rate statistics counted frames outside the replay, and the step counter could go negative. | review of the frame-rate output | fixed | `9e7be51` |
| M-07 | low | Analytics | Usage requested in §17 (weapon, sword, pogo, deflect, hook, switching) was not recorded. A respawn in the same room counted as a room completion, and boss phase times were missing from the summary. | self-review against MASTER-PLAN §17 | fixed. Per-visit usage on `room_exit` and `complete` | `ca09cdf` |

## Independent review

| ID | Sev | Area | Description (condensed) | Status | Fix, test |
|---|---|---|---|---|---|
| D1 | **high** | Damage fairness | A hazard was free whenever `iframeT > 0`. Hazard-respawn i-frames (0.8 s) and door i-frames therefore made fast repeated hazards free, so hazards could never kill. | fixed | `HEALTH.knockGrace`: only a damage hit opens a 1.0 s window, used up by the first hazard. Test "hazard respawn and door i-frames never make hazards free" (three quick spike touches kill). `3be25fe` |
| D2 | **high** | Regression: Tutorial and Sandbox | Chapter i-frames only ticked in chapter code. Leaving right after a hit left the player invulnerable to orbs, and blinking, forever in the Sandbox. | fixed | `leaveChapter` clears `iframeT` and `hurtT`. Test "leaving the chapter clears its i-frames". `3be25fe` |
| D3 | medium | Boss: cheese | Deflected orbs home onto the core and chipped damage in every phase, making the runes and dives optional. Floor corners were safe from phase 2 sweeps. | fixed | Chip damage only in phase 1. Corners stay safe, but with no chip damage, standing there no longer progresses the fight. Arena route still 0-hit in 3 modes. `3be25fe` |
| D4 | medium | Boss: telegraph | The phase 2 flood had no on-floor warning; a player standing on the floor lost a heart. | fixed | The floor glows with rising intensity through the 1.8 s transition. Contact in the first 0.5 s after the flood is spared and returns you to the entry step. `3be25fe` |
| D5 | medium | Perceived softlock | r09's cleared gate was not remembered. Backtracking from r10 met a closed gate with all enemies alive. | fixed | `clear:<room>` flag, saved. Enemies (not pods) are not respawned; gates open. Test "a cleared arena room stays cleared". `3be25fe` |
| D6 | medium | Dev separation | `?trial=continue&room=rXX` overwrote the real save's checkpoint and tagged it dev. | fixed | `run.dev`: persistence and records disabled for developer entry. Test "developer room entry never overwrites the player save". `3be25fe` |
| D7 | low | Boss, save | Continuing after the boss died, or walking back into the arena, re-created the boss and closed the gate. | fixed | No boss is created when `bossDone`. Covered by the "beaten boss stays beaten" test. `3be25fe` |
| D8 | low | Retry, records | A voluntary retry healed to full and was not counted as a death: a free heal. | fixed | A retry keeps the current hearts (decision D5). Asserted in the hazard test. `3be25fe` |
| D9 | low | Dev separation | Dev overlay keys (refill, turrets) worked in the chapter without flagging the run. | fixed | Any play-changing dev key flags the run `dev`, and dev runs set no records. `3be25fe` |
| D10 | low | Save robustness | A checkpoint inside stone or outside the room was accepted. | fixed | `sanitizeCheckpoint` falls back to the room's spawn or entry, else the start. Test with both cases. `3be25fe` |
| D11 | low | Boss visuals | A sweep hand kept flashing "hot" after the runes opened the core mid-sweep. | fixed | `3be25fe` |
| D12 | low | Startup | First-time visitors now see the title screen instead of going straight to the Tutorial. | **intended, not changed** | [DECISIONS.md](../design/DECISIONS.md) D11 |
| D13 | low | Performance | The title screen parsed and validated the save several times per step. | fixed | Memoised on the stored text. `3be25fe` |

## Re-validation after the fixes

All of these were rerun on the final code (see [README.md](README.md)):
- `npm test`: 222 tests.
- All rooms, secrets, the shortcut, and the full, 100% and shortcut runs, in 3 modes.
- Robustness.
- Browser frame-rate checks, the browser smoke test, and the recapture of every video (checksum-matched to Node).
