# 06 — Test Report

## Automated checks

- **Command:** `npm test` (`node --test tests/`), Node v26.14.0, linux.
- **Result:** **112 tests, 112 pass, 0 fail, 0 skipped.** Full output in [`data/test-output.txt`](data/test-output.txt).
- **How they run:** every test drives the real simulation (`js/game.js`) headless at the fixed 1/120 s step, with scripted input (`tests/harness.mjs`). No test mocks gameplay code.

| File | Tests | Covers (BIT-TASKS 7.1 groups) |
|---|---:|---|
| `sword.test.mjs` | 18 | Not a slot, never an auto-swap target, own input (fire never triggers it), keeps the selected weapon. Ground dash (horizontal, up-diagonal, straight-down = slash only). Air dash follows the aim. Empty charge still slashes. No momentum prerequisite. Jump cancels a dash into a jump. Walls stop the dash. Airborne-hit refresh. Pogo. Never spends ammunition. Independent of firearm cooldowns both ways. Input buffer (late press fires, early press does not). Aware vs fixed momentum. Hook-pull cancel. |
| `deflect.test.mjs` | 13 | A timed slash reflects toward the source, faster. Early, late and wrong-direction presses fail. Invulnerability only evades. Reflected at most once. Deflect wins over damage on the same step. Fast orbs cannot tunnel. Works with no dash charge. A dash through an orb after the window is a dodge. Hitstop freezes but keeps presses. Hitstop cap. Orbs cleaned up. |
| `weapons.test.mjs` | 24 | Pistol and sniper: exactly one round, ground and air shots spend it, empty shot = no projectile or recoil, ground reload restores exactly one, no air reload. Sniper further sideways, lifts less, anisotropic at every angle. RPG: floor and wall blasts push; empty air, expiry and enemy-only blasts do not. MG: 50 rounds, empties in 1.5–2 s, slow-fall band, no assistance when empty, no lift or endless flight, full ground reload, switching away stops the slow fall and keeps ammo. |
| `arsenal.test.mjs` | 12 | Instant manual switching (shot on the same step uses the new weapon). Custom order saved and reloaded. Legacy loadout with the sword migrates. Auto-swap on/off. Skips empty weapons and never loops. Manual selection overrides a pending swap. Independent cooldowns (RPG then pistol at once). Shared mode still works. Switching never resets ammo or cooldowns. One press never fires two weapons. Dry-fire spends no cooldown. Reset and level change clear weapon, sword and hostile state. |
| `movement.test.mjs` | 21 | **12 regression tests** comparing against the original baseline (below). Wall-slide cap. Coyote time. Jump buffering. Air momentum preserved. Hook grabs an enemy. Releasing the hook leaves no state. Hard landings and fast dashes never end inside terrain. Determinism. STEP = 1/120. |
| `levels.test.mjs` | 18 | Every sandbox station A–H is completable by its intended route, with a "falls short" control where relevant (A: double jump fails, pistol works; B: pistol + double fails, sniper + double works). Tutorial: sword taught as an ability, no RPG air-boost text, each tutorial obstacle solvable with its tool. |
| `stability.test.mjs` | 6 | Four 60 s random-input sessions with per-step invariants; sword mashing; level change leaks nothing. |

## Regression results

These 12 core movement values must be **exactly equal** (deep equality) to the original build, which was measured on commit `0c80539` and stored in [`data/baseline.json`](data/baseline.json). All 12 pass:

- `jumpHeightFull`, `jumpHeightTap`, `doubleJumpHeight`, `wallJump`
- `groundAccelToMax`, `airAccelToMax`, `airDecayNoInput`, `airDecayHoldingForward`
- `hookPullToWall`, `hookJumpCancel`
- `pistolHorizontal`, `pistolVertical`

The before/after measurement table is in [04](04-movement-benchmark.md). Every changed value there is an intended change.

## Performance and stability (BIT-TASKS 7.4)

| Requirement | How it was verified | Result |
|---|---|---|
| Fixed timestep correct | `STEP is 1/120` test; determinism test (two identical runs give identical state); browser recordings match the Node traces event for event in all 11 scenarios | pass |
| No stale projectile state | Fuzz invariant: hostiles < 30, pistol / RPG < 10, MG < 120; "turret orbs are cleaned up" | pass |
| No resource duplication | Fuzz invariant: 0 ≤ charges ≤ max for every id; exactly one round per reload; "one trigger press never fires two weapons" | pass |
| No unbounded particle growth | Hard cap 600 (`effects.js`); fuzz invariant ≤ 600 | pass |
| No infinite ability loops / stuck ownership | Fuzz: no ability longer than 3 s; no orphaned `sword.dash` or `hook.pull` | pass |
| No stale invulnerability | Fuzz invariant `invulnT ≤ 0.125`; dash `cancel()` clears it on every exit path | pass |
| No repeated attacks from buffering | "rapid sword mashing" (240 steps of taps ≤ cooldown-limited count); buffer test | pass |
| No persistent hook state after cancel | "releasing the hook leaves no hook state behind"; "sword dash cancels a hook pull cleanly" | pass |
| No broken save migration | "legacy loadouts with the sword migrate cleanly"; "custom slot order is saved and reloaded" | pass |
| No HUD overflow | Screenshots at 768×432 and 1920×1080 after the help-wrap fix ([08](08-visual-evidence.md)) | pass (visual check) |
| No state leaking between levels | "moving between levels does not leak state"; reset / level-change test in `arsenal.test` | pass |
| No catch-up spike from hitstop | Hitstop consumes fixed steps inside the normal accumulator. The accumulator is never paused, so no backlog builds. Cap test (≤ 60 ms) | pass (by construction + test) |
| Stable across render frame rates | `tools/capture/framerate.mjs` (raw: [`data/framerate.json`](data/framerate.json)). The real game in Chromium, with its unmodified accumulator loop, was driven at five frame-rate profiles: native RAF (60 fps), 30 Hz, 60 Hz, 144 Hz (measured 151 fps) and jittered 4–49 ms frames. The same step-indexed input script, sent through the real input object, ran a 360-step route (run, jump, sword dash, pistol, double jump, sniper, sword up). **The per-step trajectory checksum was identical at all five rates** (`60ac3811`). Simulated / wall time was 0.995–1.013. Steps per rendered frame were 4–5 at 30 Hz, 2 at 60 Hz, 0–1 at 144 Hz and 0–6 when jittered, with no bursts beyond the frame time. | pass (headless timers stand in for real displays) |

## Failed tests

None in the final run.

Failures found and fixed during development:

- capture-scenario routing (several routes missed their ledges);
- the baseline run on the old commit (the measurement script needed to tolerate the missing `tuning.js` and sniper);
- the shared-mode auto-swap metric reading the wrong field.

None of these were gameplay regressions.

## Known limitations

- **Deflection window.** The effective deflection press window (175–225 ms) is wider than the configured 100 ms. This is by design of reach + window. See [09 Q1](09-open-design-questions.md).
- **Pad input.** Gamepad input (LT sword, stick aim) is wired and bound but was **not** exercised. There is no physical pad in this environment, and all automated tests use keyboard-equivalent actions.
- **Real-time recording.** Recordings were produced by stepping the simulation manually (2 steps per 60 fps frame). The capture is exactly real-time speed, but it is not a screen capture of a human-paced session. Audio is not recorded.
- **Frame rates.** 30, 60, 144 Hz and jittered frame rates were tested with timer-driven frames in headless Chromium (identical trajectories). Real high-refresh or variable-refresh *displays* were not available. Determinism is verified; the visual smoothness on those displays needs a human check. There is no render interpolation, so at 144 Hz some frames show the same simulation state twice.

## Manual validation still required

1. **Feel.** Dash speed and length, the sword cooldown (0.4 s), the hitstop amounts, and the deflect difficulty against the 150 px/s turret ([09 Q1](09-open-design-questions.md)).
2. **The two experiment toggles,** live: cooldown `C` and momentum `M` ([07](07-designer-playtest-guide.md)), and the ground-dash charge rule ([09 Q2](09-open-design-questions.md)).
3. **Gamepad:** LT sword, right-stick aim for the dash direction, button prompts in the HUD and tutorial.
4. **High-refresh and low-refresh displays,** plus a long play session in a real browser tab.
5. **Readability.** Whether the empty-weapon red bar, the reload fill, the sword cooldown bar and the dash pip read well at normal play distance.
6. **The full tutorial played by a person** who has not seen it before. The tests prove every obstacle is solvable, not that it is taught clearly.
