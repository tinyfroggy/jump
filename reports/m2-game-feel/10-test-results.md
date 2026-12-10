# 10 — Test results and regression

## Automated tests: 184 pass, 0 fail

`npm test` (`node --test tests/`). Full output: `data/test-output.txt`. M1 ended with 112 tests; M2 adds 72.

| File | Tests | New in M2 |
|---|---|---|
| `arsenal.test.mjs` | 12 | — |
| `camera.test.mjs` | 12 | yes |
| `controller.test.mjs` | 19 | yes (mocked input) |
| `deflect.test.mjs` | 13 | — (unchanged, passes) |
| `dummy.test.mjs` | 11 | yes |
| `levels.test.mjs` | 19 | +stations I–L, doorway fix |
| `mg-ground.test.mjs` | 14 | yes |
| `movement.test.mjs` | 9 | — |
| `seqcourse.test.mjs` | 3 | yes |
| `stability.test.mjs` | 2 | updated for the new stations |
| `switching.test.mjs` | 12 | yes |
| `sword.test.mjs` | 18 | — (unchanged, passes) |
| `weapons.test.mjs` | 14 | — |
| **Total** | **184** | |

Two existing tests were adjusted, each for a reason:
- A station C level test relied on the 1-tile hole in sandbox doorways (a pre-existing level bug fixed in Phase 4). It now uses the intended geometry.
- The camera consistency test was rewritten in Phase 8 to "the reticle is drawn within half a pixel of the aim point", after the aim fix described below.

## M1 benchmarks: unchanged

| Benchmark | Result |
|---|---|
| `npm run measure` | 182/182 measured values identical to M1 `after.json` (only the `_meta.generated` timestamp differs) → `data/measure-after.json` |
| Reach and vertical reach | Byte-identical to M1 → `data/reach.txt` |
| Aware vs fixed momentum | Byte-identical → `data/momentum.txt` |
| Ground dash, shared vs free charge | Byte-identical → `data/ground-dash.txt` |

Movement, sword, deflection, weapons and momentum therefore behave exactly as in M1 under the default settings.

## Frame-rate independence (real browser, headless Chromium)

`tools/capture/framerate.mjs` drives the real page with the same scripted input (3 s, 360 steps, including 2 sword activations) at five display timings:
- the native refresh rate;
- fixed 30, 60 and 144 Hz;
- jittered 4–49 ms frames.

It compares the full trajectory checksum.

| Configuration | Result |
|---|---|
| Defaults (`data/framerate.json`) | **identical** at all 5 timings, checksum `60ac3811` (= M1) |
| Camera B, C, D, E | identical, `60ac3811` |
| HUD B | identical, `60ac3811` |
| MG ground mode | identical, `60ac3811` |
| Sequence switching + HUD C | identical across all 5 timings (its own checksum, because Sequence changes which weapon fires) |

Data: `data/framerate-modes/*.json`.

### Regression found and fixed in Phase 8

On the first run of this check after Phase 5, the trajectory differed between frame rates. The cause: Phase 5 resolved mouse aim through the last *drawn* camera, which only updates on rendered frames, so at 30 Hz the aim lagged behind 144 Hz.

The fix (`5701ec4`): aim and the reticle again resolve through the simulation camera `world.cam` at every step, as in M1. The drawn view is that camera rounded to whole pixels, so the reticle stays within 0.5 px of the aim point (tested). After the fix every configuration above produced identical trajectories.

## What was *not* tested

- **Physical gamepads.** None was available. Controller behaviour is validated with mocked input only. Physical validation is pending ([03](03-controller-audit.md)).
- **Real high-refresh displays.** 144 Hz was simulated by driving frames from a timer in headless Chromium. No real 120/144/240 Hz monitor was used.
- **Human play.** Every recording, screenshot and course run is scripted input.
