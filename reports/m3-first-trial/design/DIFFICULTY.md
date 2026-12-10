# Difficulty progression (SPOILERS)

**Target.** Challenging but fair (MASTER-PLAN). Difficulty comes from *execution of known tools*, never from ambiguity, unseen threats or long replays.

## Curve

Each zone follows the arc the research recommends (rule 4): **introduce → develop → twist → test → rest**.

| Zone | Introduce | Develop | Twist / test | Rest |
|---|---|---|---|---|
| Gatehouse | r01 movement, sword, pogo | r02 pistol over floor | r03 pillars, drifter chain, sentry | r02 bell |
| Bellows Shafts | r05 hook (pedestal over floor) | r04 tool-per-step climb | r06 vertical mix between sentries | door checkpoints |
| Forge Halls | r07 machine gun, shallow skim | r08 slag basin, crumbling islands | r09 combat gate (bulwarks) | — |
| Slag Works | r10 rocket, one step | r11 rocket chimney | r12 everything so far | — |
| Crucible Spire | r13 sniper gaps | — | r14 Gauntlet (every tool in turn) | r15 bell, lore |
| Boss | phase 1 teaches the slam, pogo, strike | phase 2 removes the floor | phase 3 recombines | defeat |

The relative difficulty below is the designer's intended *hypothesis*, on a scale of 1 to 5.

| Room | r01 | r02 | r03 | r04 | r05 | r06 | r07 | r08 | r09 | r10 | r11 | r12 | r13 | r14 | r15 | arena |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Intended | 1 | 1 | 2 | 3 | 2 | 3 | 2 | 3 | 3 | 2 | 3 | 4 | 3 | 5 | 1 | 4–5 |

These ratings are **not measured human difficulty**. Scripted routes run 0-hit by construction, and the robustness sweep measures how tolerant each route is to timing and aim noise: an open-loop script, not a player. In that sweep:
- r08 and r12 (enemy timing), r05, r06 and s1 (precise leaps), and the k1 shortcut are the most sensitive.
- This matches the intended "hard" rooms, plus r05, which may be tighter than intended. That is an open question for playtesting.

## Fairness mechanisms

| Mechanism | Value | Where |
|---|---|---|
| Hearts | 3, refilled by death and by bells | `HEALTH.max` |
| Damage i-frames | 1.0 s, with knockback | `HEALTH.iframes` |
| Hazard (spikes, slag, pit) | −1 heart, back to the last safe ground in about 0.46 s, 0.8 s of i-frames against contact and orbs | `hazard()` |
| Knocked into a hazard by a hit | no second heart (once per hit, within 1.0 s) | `HEALTH.knockGrace` |
| Death | respawn at the last door or bell in about 0.46 s, full hearts, room enemies reset | `die()` |
| Voluntary retry (R, or the menu) | 0.32 s, keeps your current hearts | `chapterRetry()` |
| Door entry | 0.35 s of i-frames; every entry point is safe to idle on for 2 s (tested) | `enterRoom()` |
| Boss death | only the boss restarts | test |
| Checkpoint density | every door. No death costs more than one room; the longest is r14, at about 17 s of bot time | |

All retry times fall within the plan's 0.3–0.6 s requirement and are asserted in `tests/chapter.test.mjs`.

## Duration hypotheses (MASTER-PLAN §13.3)

These are **hypotheses only; no human has played this build.**
- **Bot times.** The scripted bot finishes the main path in about 201 s (Assisted). With all secrets it takes about 198 s, and with secrets plus the shortcut about 181 s.
- **Plan targets (§13.3), carried over as untested hypotheses.**

  | Player | Target |
  |---|---|
  | first-time | 30–60 min |
  | experienced | 15–25 min |
  | mastered | 5–10 min |
  | optimized | under 5 min |

  The bot's 3–3.5 minutes is a frame-perfect lower bound with no deaths, so it falls in the "optimized" band. Even so, it does not show that a human can reach that band.
- **What playtesting must confirm.** Whether a first-time player lands in 30–60 minutes, counting deaths, reading and exploring. Nothing here measures that. The local analytics export (`first-trial-analytics.json`: per-room time, deaths and retries) is the way to find out. See [HUMAN-VALIDATION-CHECKLIST.md](../review/HUMAN-VALIDATION-CHECKLIST.md).
