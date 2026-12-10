# 04: Regression Report

All comparisons use fbe298b (end of M2), run from a detached git worktree of that commit.

## Automated tests

`npm test`: **203 tests, 203 pass, 0 fail** (fbe298b had 184). Every test file runs in its own process.

### Old tests that asserted the old defaults, and why they changed

Each of these encoded an M2 *default* that the designer has now replaced. The M2 baseline is kept by pinning it to the explicit mode, and the new default is asserted next to it. No tolerance was widened.

| Test | Was | Now | Why |
|---|---|---|---|
| `camera.test.mjs`: default camera | default is A at 384×216 | default is **D at 480×270**; A–E still exist; `after()` restores `DEFAULTS.camera` | D approved as the normal camera |
| `mg-ground.test.mjs`: default air mode | default is `current` | default is **`ground`**; magazine (50), cadence (1/30 s) and the `current` slow-fall value (110) unchanged; `afterEach` restores `DEFAULTS.mgAir` | ground approved |
| `levels.test.mjs`: station D MG glide | one band, 80–140 px/s | `current` 80–140 (as before) **and** `ground` 60–100 | In open air, `ground` uses the `support` profile (80 px/s), the M2 design of ground mode |
| `weapons.test.mjs`: MG slow-fall band | one band, 90–140 px/s | `current` 90–140 (as before) **and** `ground` 75–85 | same reason |
| `switching.test.mjs`: modes / legacy | Sequence session-only; legacy key only | all 3 modes saved; fresh profile → Assisted; legacy `'0'`/`'1'` migrate and write `jump.switchMode`; legacy garbage → Assisted | the save model changed (see 03) |
| `switching.test.mjs`: sequence rules | assumed MG rule `empty` | pinned to `ARSENAL.sequenceMg = 'empty'` (that variant still exists); a separate test asserts **`release` is the default** | release approved |
| `switching.test.mjs`: HUD C prediction | prediction only when automatic | checks "no autoswitch" only when `!pr.auto`, and that the prediction is never the current weapon (checked before the step) | next is now shown in every mode |

### New tests (`tests/approval.test.mjs`, 17)

1. Approved defaults: camera D 480×270, HUD C, MG ground, Assisted, Sequence MG release.
2. **Movement, sword, controller and weapon constants are byte-identical to fbe298b.** This compares sha256 of `MOVE`, `STEP`, `TILE`, `SWORD`, `STICK_DEFAULTS`, `STICK_LEGACY`, `MOUSE_INTENT`, `MACHINEGUN` (minus `airMode`) and `ARSENAL` (minus `sequenceMg`) against hashes taken from fbe298b.
3. Each of the 3 modes is persisted.
4. Migration (legacy off → Manual, on → Assisted, never Sequence).
5. Missing or corrupt values and throwing storage fall back to Assisted.
6. Session overrides (`?switch=`, O) are never saved and survive level loads.
7. Menu selector with the keyboard.
8. Menu selector with a **mocked** gamepad.
9. Mode change mid-play: no refill, no cooldown reset, no stale swap, no fire, hook intact.
10. Mode change while the MG trigger is held: on release the held press never fires a different weapon, and the MG keeps its magazine.
11. HUD C in every mode × every weapon × pixel scale 1–5: current + next, next ≠ current, next not the sword, integer art scale, next smaller at S ≥ 3, order current → next → sword.
12. HUD C semantics: Manual wrap-around; Assisted skips an empty sniper ("NEXT IF EMPTY"); Assisted RPG makes no auto promise; Sequence empty next is dimmed with "NEXT AFTER SHOT" + "NEXT RELOADS ON LANDING"; "NEXT ON RELEASE".
13. HUD C: reordered loadout, nothing else loaded, one weapon, tutorial with no weapons.
14. HUD C through rapid switching, mode changes, an active hook in each mode, respawn, level change and station jump.
15. Camera D: a 20 s tutorial run stays inside the level bounds with the player on screen.
16. Camera D: every test-room station, aiming in 4 directions.
17. MG ground is the default: same trajectory as explicit `ground`, different from `current`. The player is never grounded and does not drift sideways.

## Movement measurements (`tools/measure.mjs`)

| Run | vs fbe298b |
|---|---|
| M2.1 defaults | 2 of 44 rows differ, both MG slow fall (below). All other rows are identical, including jump heights, double jump, wall jump, acceleration, pistol/sniper/RPG impulses, sword dash, hook, switch latency and deflect windows. |
| M2.1 with `--set MACHINEGUN.airMode=current` | **Identical** (only the `_meta` overrides line differs) |

| Row | fbe298b (`current`) | M2.1 default (`ground`) |
|---|---|---|
| `mgFallFromRestFiringDown` | settles 110 px/s, dy 110.3 px in 1 s | settles **80** px/s, dy 83.6 px |
| `mgFallFromMaxFallFiringDown` | 430 → 110 px/s by 750 ms, dy 216.5 | 430 → **80** px/s by 500 ms, dy 154.1 |

This is the designed behavior of `ground`: open-air support is the `support` profile, plus the ground effect near terrain. The rounds used (20) are identical. Data: `data/measure-*.txt`.

## Benches (`data/bench/`)

| Bench | Result vs fbe298b |
|---|---|
| ground-dash, mg, momentum, reach, stick, vert | **Identical** |
| camera | Differs only because MG trajectories use the new ground default. With MG `current` (`bench-now-cam-current.txt`), the only difference is the printed default mode `D` in the parameters line. |
| sequence | Differs only because of the MG default. With MG `current` (`bench-now-seq-current.txt`), identical. |

## Frame-rate independence (browser, real game loop)

The real page ran in headless Chromium with the requestAnimationFrame clock replaced, at native rate, 30 Hz, 60 Hz, 144 Hz and jittered 4–49 ms frames. A 3 s scripted route ran, jumped, used the sword twice, and selected and fired the pistol and sniper. **Mouse aim** is given as screen-pixel coordinates on the real input object, and the game's own camera and aim code turns them into an aim angle every frame. Aim therefore goes through the same screen→world path as a real mouse. The pointer events themselves are synthetic.

| Config | Trajectory hash, all 5 frame-timing runs | Identical? |
|---|---|---|
| A: D + C + ground + **Manual** | `60ac3811` | yes |
| B: D + C + ground + **Assisted** | `60ac3811` (same as Manual: the route selects every weapon itself before an auto-swap could matter) | yes |
| C: D + C + ground + **Sequence** | `5f0bd5d1` (Sequence advances the weapon, so the route diverges) | yes |

The steps per frame vary as expected: 4–5 at 30 Hz, 0–2 at 144 Hz, 0–7 when jittered. The simulated time ratio is 1.0. Data: `data/framerate-*.json`.

## Browser checks (`tools/capture/m21-checks.mjs`)

**32 / 32 pass, 0 page errors** (details in 05 and `media/checks/m21-checks.json`).

## Unchanged by design (checked)

- **Controller:** stick, deadzone, hysteresis, legacy mode and mouse-intent constants are byte-identical (test 2). Pad menu navigation passes with a mocked pad. *Physical controller validation is pending.*
- **Sword (M1), movement, training dummy, cooldowns (independent), momentum (aware), dash charge (shared):** constants are identical, and measure and benches are identical.
- **HUD A:** drawing code untouched.
