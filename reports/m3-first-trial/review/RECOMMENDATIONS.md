# Recommendations

These are ordered by expected value for the next milestone. Each is grounded in a measurement or a pending check from this build.

## Before wider playtesting
1. **Run 3–5 first-time human playtests** using [PLAYTEST-GUIDE.md](PLAYTEST-GUIDE.md), and collect each `first-trial-analytics.json`. Compare per-room deaths and time with the bot times in [design/ROOMS.md](../design/ROOMS.md) to find the rooms that are actually hard.
2. **Validate on a physical controller.** All gamepad testing so far used mocked input.
3. **Run one test on a real 144 Hz display.** The browser frame-rate checks use emulated display rates in headless Chromium; they agree with Node bit for bit, but no real monitor was involved.

## Tuning candidates (only if playtests confirm)
4. If r13's first gap causes repeated pistol attempts, widen it to 24–25 tiles so only the sniper (25.3) clears it, or add a sniper-only sign.
5. If the phase 1 orb volley catches players, raise its telegraph from 0.55 s to 0.65 s (`BOSS.p1.volleyTelegraph` in `js/chapter/boss.js`).
6. If Sequence-mode players stall at the boss, lengthen phase 2's open window in Sequence mode only.
7. If the r01 spike-and-crawler lesson causes early quits, move the crawler one tile away from the spikes. The hazard grace (D1) already prevents double damage from one mistake.

## Engineering
8. **Add an automated check that every boss attack can be escaped.** Today this rests on a design argument plus the clean bot runs (rule 15 is only partly met).
9. Make drifters fully predictable stepping stones: give each a fixed bob phase at spawn, and limit its chase (rule 9 is only partly met; see [RESEARCH-TO-IMPLEMENTATION.md](../research/RESEARCH-TO-IMPLEMENTATION.md)).
10. Keep `tools/chapter/validate-all.sh` as the gate before any content change. It covers every room, secret, shortcut, full run, mode and robustness trial.

## Content (next chapter)
11. Reuse the room-as-test structure (teach, test, then twist), with checkpoints at every door. Neither the bot nor the robustness data found a softlock or an unrecoverable state.
12. Introduce new enemy archetypes at the same rate as now (about one per zone), each a movement opportunity first.
