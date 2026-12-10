# 03 — Controller audit (before / after)

> **Physical controller validation: PENDING.** No gamepad was connected to the build machine. Every result below comes from **mocked input**: synthetic axis samples fed to the same code the browser runs (`tests/controller.test.mjs`, `tools/bench/stick.mjs`, `tests/padenv.mjs`). These are not physical gamepad tests.

## Problems found in the M1 pipeline

| # | M1 behaviour | Effect on play |
|---|---|---|
| 1 | Deadzone 0.35 (square-ish, per magnitude) | Gentle stick inputs (0.15–0.34) did nothing: 213 of 360 test inputs were ignored |
| 2 | Aim direction dropped at neutral | Letting go of the stick snapped aim back to a default/mouse direction |
| 3 | Any `mousemove` took aim from the pad | A bumped desk or sensor jitter stole aim: 60 thefts per minute of pad play |
| 4 | A held left stick or held button re-took aim for the pad every frame | Mouse play while resting a thumb on the pad: 7200 thefts per minute |
| 5 | Right stick always read from axes 2/3 | On non-standard 6-axis pads (e.g. Firefox/Linux XInput) axis 2 is a trigger, so aim followed the trigger |
| 6 | Pad sampled only on frames with a sim step | At 144/240 Hz, 16.6% / 50% of drawn frames showed a stale aim |

## M2 pipeline

`js/core/stick.js`. Defaults: deadzone **0.15**, hysteresis **0.03**, outer **0.95**, spring-back guard **0.3** within **60 ms**.

- **Direct 360° aim.** The output direction is the stick direction. No angle snapping, smoothing, acceleration or turn-rate limit.
- **Sticky neutral.** Releasing the stick keeps the last direction.
- **Spring-back guard.** A released stick overshoots past centre. A weak reversed reading right after release is ignored. A deliberate flick passes 0.3 magnitude within a sample, so it costs at most one sample.
- **Intent-based arbitration.** The mouse takes aim after 8 px of travel within 250 ms, or on a click. The pad takes aim on a fresh button press or with the stick outside its deadzone. Holding a stick or button does not re-take aim.
- **Layout detection.** See problem 5. Overrides are available on the pad page (`X`).
- **Fresh sampling.** The aim is refreshed on every drawn frame, even without a sim step.

## Measurements (mocked input, `data/stick.txt`)

| Metric | Legacy (M1) | M2 | M2 without guard |
|---|---|---|---|
| Max direction error at stick magnitude 1.0 / 0.5 | 0° / 0° | 0° / 0° | 0° / 0° |
| Max direction error at magnitude 0.30 / 0.20 | **180° / 180°** (ignored) | **0° / 0°** | 0° / 0° |
| Inputs ignored (360 angles × magnitudes) | 213 / 360 | **0 / 360** | 0 / 360 |
| 90° flick, time to within 2° (stick travel 24 ms) | 24 ms | 24 ms | 24 ms |
| 180° flick through centre (24 ms travel) | 20 ms | **16 ms** | 16 ms |
| 180° slow flick (60 ms travel) | 44 ms | **40 ms** | 36 ms |
| Release spring-back: aim flipped > 90° | 0 / 500 † | **0 / 500** | 344 / 500 (68.8%) |
| Aim stolen, pad play + mouse jitter (60 s) | 60 | **0** | 0 |
| Aim stolen, mouse play + held left stick (60 s) | 7200 | **0** | 0 |
| Stale aim on drawn frames, 144 Hz / 240 Hz | 16.6% / 50.0% | **0% / 0%** | 0% / 0% |

† The legacy pipeline avoided spring-back flips only because its 0.35 deadzone also swallowed every small input. The "without guard" column shows why the guard is needed once the deadzone is lowered.

Flick times are bounded below by the stick's own travel time. A flick cannot be faster than the thumb.

## Tests (19, `tests/controller.test.mjs`)

They cover:
- exact cardinals and diagonals, and 1° resolution;
- 90°/180° changes applied on the next sample;
- flicks through centre;
- sticky neutral and spring-back;
- deliberate small reverses after the guard window;
- small inputs aiming, hysteresis flicker;
- drift never stealing aim;
- held inputs not stealing aim;
- mouse intent thresholds;
- non-standard layouts;
- sword dash and shots leaving along the stick direction;
- 30/60/144 Hz and irregular sampling;
- unplugging keeping the last aim;
- settings persisting and resetting.

## Diagnostics (pad page)

Open the overlay (`` ` ``), then press `P`. The page shows the pad id, mapping and detected layout, raw and processed axes, a stick diagram with deadzone rings, the aim device, switch counts and rejected spring-back samples.

| Key | Action |
|---|---|
| `-` / `=` | Deadzone down / up |
| `K` | Hysteresis |
| `X` | Cycle axis-layout override |
| `L` | Toggle the legacy pipeline (A/B) |
| `0` | Reset to defaults |

Settings persist in `localStorage` (`jump.stick`).

## Physical calibration checklist (to be run by a person; pending)

Run on at least one standard-mapping pad (Xbox/DualSense in Chrome) and one non-standard pad or browser (e.g. Firefox on Linux):

1. Pad page shows the expected mapping and layout. The right stick moves the diagram dot, and the triggers do not.
2. Rest the stick untouched for 30 s. The aim device must stay `mouse` and the aim must not drift. Note the resting raw magnitude. If it exceeds 0.12, raise the deadzone.
3. Push the stick gently to about 20% in eight directions. Aim follows each one.
4. Hold a direction, release sharply, ten times. Aim never flips the opposite way. Watch the rejected counter rise.
5. Make fast 180° flicks. Aim lands on the new side with no visible lag.
6. Play with the mouse while resting a thumb on the left stick. Aim stays with the mouse.
7. Play with the pad while lightly bumping the mouse. Aim stays with the pad. A deliberate mouse move takes it back.
8. Sword dash and pistol in eight directions go exactly where the stick points (station E).
9. If a 120/144 Hz display is available, repeat 3 and 5 there.
10. Record any pad, browser or OS combination where the layout is wrong, and the override (`X`) that fixes it.
