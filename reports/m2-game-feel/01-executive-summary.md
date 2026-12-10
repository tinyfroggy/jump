# 01 — Executive summary

M2 adds four experiment switches (camera, HUD, weapon switching, MG air mode), a new controller pipeline, and a training dummy. Every default is the unchanged M1 behaviour: camera A, HUD A, switching from the saved preference, MG `current`. The new behaviour is opt-in through dev keys or URL parameters, so a designer can compare the options in the same build. Phase 2 was cancelled; the sword is untouched.

## Results by phase

| Phase | Result | Status |
|---|---|---|
| 1 Training dummy | Anchored, immortal, AI-free targets. Every weapon, the sword, pogo, reflected orbs and the hook interact with them correctly. Hit/damage counters in the overlay. New straw dummy art drawn by Codex (gpt-6.2-sol, medium). Station I. | Done. 11 tests |
| 2 Deflection without dash | **Cancelled by the designer.** M1 Dash + Slash + Deflect preserved exactly. | Not implemented (by design) |
| 3 Controller | Direct 360° aim, radial deadzone 0.15 with hysteresis, last direction held at neutral, spring-back guard, intent-based mouse/pad arbitration, diagnostics page. In mocked tests small inputs (0.18–0.34) now aim, and aim theft dropped from 60 / 7200 events per minute to 0. | Done. 19 tests. **Physical pad pending** |
| 4 MG ground effect | `support` and `ground` modes next to M1 `current`. Ground effect hovers at about 34 px clearance while the magazine lasts (≈1.6 s), with no bounce or resource refresh, and stops when you release or switch. No horizontal speed increase (Q4). | Done. 14 tests |
| 5 Camera | Modes A–E. **C** (travel look-ahead) has a 7× lower peak acceleration than A, half the reversals and about 6% more view ahead, with similar aim drift. | Done. 12 tests. Recommendation below |
| 6 HUD | A (M1 full), B (current weapon + sword), C (current + truthful next-weapon prediction). The prediction matched every automatic switch: 0 mismatches in randomized tests and on the course. | Done. 2 tests + screenshots |
| 7 Sequence | Manual / Assisted / Sequence (experimental, session-only). All integrity rules are tested. Standardized course (station L) compared over 5 loadout orders. | Done. 15 tests |
| 8 Regression | 184/184 tests (M1: 112). All M1 benchmarks byte-identical. Frame-rate independence restored and verified at 30/60/144 Hz and with jitter, in every experiment mode. | Done |

**A regression found and fixed in Phase 8.** Phase 5 had made mouse aim resolve through the last *drawn* camera, so the trajectory depended on frame rate. Aim now resolves through the simulation camera at each step, as in M1. The browser trajectory checksum is back to the M1 value (`60ac3811`) at every frame rate.

## Recommendations (each needs a human playtest before it becomes a default)

1. **Camera: try C as the default** (or D if the wider 480×270 view is acceptable). It is a one-line change (`CAMERA.mode` in `js/config.js`). The measurements show smoother motion and more forward view. They do not prove comfort.
2. **HUD: keep A for manual switching.** C is the best match for Assisted and Sequence because it shows what happens next. B hides information that manual switching needs.
3. **Switching: keep Assisted as the default. Do not make Sequence the core identity.** On the standardized course, Sequence cost 30% more time and 36% more inputs with the M1 `empty` MG rule. It also forced 2.2 wasted shots per run and left you a real choice at 0.67 of 4 obstacles (manual: 3.75). If Sequence is kept, use the `release` MG rule. It removes the 1.6 s magazine-dump trap.
4. **MG: playtest `ground` against `current`.** Ground gives a controllable 1.6 s hover near terrain without raising horizontal speed. Keep `current` until it is played.
5. **Controller: run the physical calibration checklist** in [03](03-controller-audit.md) on at least one standard pad and one non-standard pad before release.

## What the numbers cannot tell you

- Comfort, readability under stress, and whether Sequence feels like a puzzle or a straitjacket all need people.
- The scripted course player plays perfectly and never hesitates. That makes the input and switching costs of Manual look smaller than they are for a human.
- No physical controller was connected. All controller results are mocked.
