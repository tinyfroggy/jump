# 12 — Limitations and recommended decisions

## Limitations

| Area | Limitation |
|---|---|
| Physical controller | **Not tested on hardware.** No pad was connected. Mocked input exercises the same code, but real stick noise, spring-back shapes and browser/OS layout quirks need the checklist in [03](03-controller-audit.md) |
| Displays | Frame-rate independence was checked at simulated 30/60/144 Hz and with jitter in headless Chromium, not on real high-refresh monitors |
| Human play | Every recording, screenshot and course run uses **scripted input**. None of the comfort, readability or fun questions are answered |
| Camera metrics | They measure motion (offsets, acceleration, reversals, aim drift), not comfort or motion sickness |
| Sequence bench | Perfect-knowledge, least-effort bot. It does not model decision or reaction time, and it spends weapons standing still. One short course |
| HUD | Translucent boxes (inherited from A) let busy terrain show through; readability of B/C over such terrain is untested. C's next-weapon icon is small |
| MG ground effect | Tuned for the sandbox. Behaviour in tight vertical shafts or near moving hazards is untested (no such content exists yet) |
| Camera E | Requires hand-authored `cameraRooms`. Only station K has them |
| Sandbox layout | New stations I–L widened the sandbox to 651 columns. Station L's obstacles were reshaped during course design so that each one has several answers. Every sandbox doorway had a 1-tile hole, now fixed; one station C test that relied on it was updated |

## Recommended decisions

| # | Decision | Options | Recommendation | Needs before deciding |
|---|---|---|---|---|
| 1 | Default camera | A (M1) · C · D | **Try C as the default** (D if the wider view stays readable). Keep `V` / `?cam=` | Playtest part 4 |
| 2 | Keep camera B and E? | keep · remove | Remove B from player-facing options. Keep E only as a tool for room-based sections | Playtest part 4 |
| 3 | Default HUD | A · B · C | **Keep A.** Use C with Assisted only if Assisted players prefer it; always use C with Sequence | Playtest part 5 |
| 4 | Sequence mode | remove · keep as an experiment · ship as an optional mode · make it core | **Keep as an experiment.** Do **not** make it core | Playtest part 5, then level design built for it |
| 5 | Sequence MG rule | empty · release | **release** if Sequence is kept (removes the 1.6 s magazine-dump trap) | — |
| 6 | MG air mode | current · support · ground | **Keep current** until `ground` is played; drop `support` (too small a difference) | Playtest part 3 |
| 7 | Stick defaults | deadzone 0.15 / hysteresis 0.03 / guard 0.3, 60 ms | Keep, unless the physical checklist shows resting drift above 0.12 | Physical checklist |
| 8 | Dev-only switches | keep behind the overlay · expose in the menu | Keep behind the overlay until decisions 1–6 are made | — |

## Not done, by design

- **Phase 2 (deflection without dash) was cancelled by the designer.** The sword is unchanged ([04](04-sword-deflection.md)).
- No change to movement speed, the 100 ms deflect window, the shared dash charge, aware momentum, mouse aim feel, or the MG magazine (50 rounds, about 1.6 s).
- Nothing was pushed, merged or deployed. The work is on the local branch `movement-evolution`.
