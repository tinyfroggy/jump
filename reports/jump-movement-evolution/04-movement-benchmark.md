# 04 — Movement Benchmark

All numbers on this page are **simulated**: they come from the real game simulation (`js/game.js`, the same code the browser runs) stepped headless in Node at the fixed 120 Hz step. Nothing was estimated or typed in by hand. The browser recordings ([08](08-visual-evidence.md)) reproduce the same trajectories step for step: the capture log matches the Node traces exactly for all 11 scenarios.

- **Before** = commit `0c80539`. This is the original game: the sword is a weapon, the cooldown is shared, and there is no sniper. It is measured with the *current* `tests/measure.mjs`, which detects which build it is running on, in a temporary worktree. The before numbers match the first baseline run exactly, apart from one metric that only exists in the new measurement script.
- **After** = this branch with default tuning: `momentumMode: 'aware'`, `cooldownMode: 'independent'`, auto-swap on.
- Raw data:
  - [`data/baseline.json`](data/baseline.json) and [`data/after.json`](data/after.json).
  - [`data/after-momentum-fixed.json`](data/after-momentum-fixed.json) and [`data/after-cooldown-shared.json`](data/after-cooldown-shared.json): the experiment toggles.
  - [`data/reach.txt`](data/reach.txt): combination reach.
- To reproduce:
  - `npm run measure` (add `--json`, or `--set GROUP.key=value`).
  - `node tools/bench/reach.mjs`
  - `node tools/bench/vert.mjs`

## Standard conditions

Unless a row says otherwise:

- **Room.** A flat 120×40-tile room with the floor at row 36 (or a 60×200 "tall" room for falls).
- **Start.** The player is settled on the floor with vx = vy = 0, or is "airborne": placed in open air at rest with `grounded = false`, vx = vy = 0.
- **Aim.** Set as an exact unit vector. 0° = right, 90° = straight down (screen space), −90° = up.
- **Distances.** In px of the player's centre; 16 px = 1 tile. "Rise" is the peak upward displacement.
- **Inputs.** Tapped for one step unless "held".

## 7.2 table: before vs after

| Metric | Before | After | Difference | Conditions |
|---|---|---|---|---|
| Normal jump height (held) | 48.4 px | 48.4 px | 0 | grounded, at rest, jump held, no direction |
| Jump height (tapped) | 9.5 px | 9.5 px | 0 | grounded, at rest, 1-step tap |
| Double-jump height | 42.1 px | 42.1 px | 0 | airborne at rest, jump pressed and held |
| Pistol horizontal travel | 141.7 px / 0.5 s | 141.7 px | 0 | airborne at rest, aim 180° (push right), measured over 0.5 s |
| Pistol vertical travel | 89.4 px rise | 89.4 px | 0 | airborne at rest, aim 90° (push up) |
| Pistol shots before reload (ground) | 9 of 9 taps | **1** of 9 taps | one real round | grounded, 9 taps 44 steps (367 ms) apart, aim 0° |
| Pistol air shot right after a ground shot | fired (vy −299) | **no shot** (vy +347, still falling) | — | pistol fired up from the ground, then fired again 42 steps later in the air |
| Sniper horizontal travel | N/A | 268.8 px / 0.5 s, peak 593.6 px/s | new | airborne at rest, aim 180° |
| Sniper vertical travel | N/A | 20.8 px rise | new | airborne at rest, aim 90° |
| RPG surface-assisted: floor | 200.8 px rise | 200.8 px | 0 | grounded, at rest, aim 90° |
| RPG surface-assisted: adjacent wall | 199.9 px sideways | 199.9 px | 0 | grounded 4 px from a wall, aim 0° into it |
| RPG surface-assisted: ceiling | pushed down 36.5 px | 36.5 px | 0 | jumping toward a ceiling 5 tiles up, aim −90° |
| **Artificial RPG air boost** (empty air, aim down) | **178.3 px rise** | **0 px** (falls 114 px) | removed | airborne at rest, no surface within blast radius |
| RPG empty air, horizontal | 0 | 0 | 0 | airborne at rest, aim 0° |
| MG magazine duration (50 rounds, held) | 3683 ms | **1642 ms** | −55% | grounded, fire held |
| MG measured fire rate | 13.6 rps | **30.5 rps** | ×2.2 | same |
| MG controlled fall speed, from rest | accelerates to 418 px/s within 1 s | **holds at 110 px/s** | slow fall | airborne at rest, aim 90°, fire held; vy sampled at 250/500/750/1000 ms |
| MG controlled fall, from max fall | 430 → 418 → 430 → 418 | **297.5 → 172.5 → 110 → 110** | brakes, never lifts | airborne at vy = 430, same |
| MG maximum upward movement | 0.5 px | **0 px** | no lift | airborne at rest, aim 90° |
| MG while aiming sideways | falls normally (vy 430 by 0.5 s) | unchanged | 0 | airborne, aim 0°: no forced slow fall |
| Sword ground dash distance | 28.9 px / 500 ms (lunge) | **81.2 px** / 500 ms | full dash | grounded at rest, aim 0° |
| Sword ground up-diagonal | 0 px rise | **67.1 px rise**, 40.1 px across | ground-to-air | grounded at rest, aim −60° |
| Sword air dash distance | 64.6 px, 158 ms | 61.1 px, 150 ms | −3.5 px | airborne at rest, aim 0° (nominal 63 px) |
| Sword input-to-action latency | 1 step (8.3 ms) **after selecting the sword**: 2 inputs unless already held | **1 step (8.3 ms), 1 input** (own button) | 1 input fewer | airborne at rest, aim 0°; steps from the press until the first displacement > 0.5 px |
| Weapon-switch latency | 0 steps | 0 steps | 0 | `next` pressed: selection changes in the same step |
| RPG→Pistol usable delay | 691.7 ms | **0 ms** | −692 ms | RPG fired, switch to pistol, tap fire every step |
| Pistol→Sniper usable delay (switch 8 steps later) | N/A | 0 ms | new | airborne, pistol fired, 8 steps, switch |
| Successful airborne sword-chain delay | 408.3 ms | **150 ms** | −258 ms | airborne slash hits an enemy; time until the sword acts again (reward clamp to 100 ms, plus the slash still running) |
| Auto-swap after the pistol air shot | → machine gun, 150 ms cooldown left | → **sniper**, 0 ms | next loaded weapon, no shared clamp | airborne, pistol fired, auto-swap on |
| Deflection window (configured) | N/A | 100 ms (12 steps) | new | `SWORD.deflectWindow` |
| Deflection window (measured, orb 150 px/s) | N/A | **225 ms** (press 1–27 steps before contact) | new | standing, aim 0°, no dash charge; turret orb from 80 px |
| Deflection window (measured, orb 260 px/s) | N/A | **175 ms** (1–21 steps) | new | same, faster orb |
| Hook pull | 224 px in 825 ms | same | 0 | grounded, wall 14 tiles away |
| Hook jump cancel | vy −224.5, ability cleared | same | 0 | mid-pull jump |
| Wall jump | vx −170, rise 43.1 px | same | 0 | wall slide, jump |
| Ground accel to max run | 83.3 ms | same | 0 | grounded |
| Air accel to max | 125 ms | same | 0 | airborne |
| Air decay (no input) from 400 px/s | 355 @0.5 s, 310 @1 s | same | 0 | airborne |
| MG ground run speed while firing | 35% cap | 38.5 px/s = 35% of 110 | 0 | grounded, running right, fire held (any aim) |

**Configured vs measured.**

- The deflection window is configured as 100 ms. The measured *press-timing* window is wider (175–225 ms). The slash can catch an orb anywhere inside its 22 px reach while the window is open, so an early press still works if the orb flies into reach before the window closes. See [09 Q1](09-open-design-questions.md).
- The air dash is configured as 420 px/s × 0.15 s = 63 px. The measured distance is 61.1 px: the first step starts from the current position, and the exit keeps 45% of the speed.

## Experiment toggles

| Metric | Default | Alternative | Conditions |
|---|---|---|---|
| Forward dash 5 steps after a horizontal sniper shot | `aware`: dash keeps 550 px/s; 264.8 px in the next 0.5 s | `fixed`: dash brakes to 420, exits at 45%; **118.1 px** | airborne at rest, sniper aim 180°, then dash aim 0° |
| RPG→Pistol usable delay | `independent`: 0 ms | `shared`: 691.7 ms (identical to the original) | as above |
| Pistol→Sniper usable delay | 0 ms | 283.3 ms | as above |
| Auto-swap cooldown left | 0 ms | 150 ms (the original clamp) | as above |

All other metrics are identical between the modes. Only the rows above differ.

**Momentum, all nine BIT-TASKS 1.8 cases.** The table is in [09 Q3](09-open-design-questions.md), raw output in [`data/momentum.txt`](data/momentum.txt) (`node tools/bench/momentum.mjs`). Fixed and aware differ only when the player is already faster than 420 px/s along the dash: after a sniper recoil, after an RPG blast, in a fast fall, or after a hook slingshot.

**Shared vs free ground dash charge.** See [09 Q2](09-open-design-questions.md) and [`data/ground-dash.txt`](data/ground-dash.txt) (`node tools/bench/ground-dash.mjs`).

## Combination reach (after build)

From `tools/bench/reach.mjs` and `tools/bench/vert.mjs`. Values are in tiles.

- **Horizontal** runs use a running start at max run speed (110 px/s), with jump held from take-off. Distance is measured until the player is back at take-off height. Actions fire at the step listed in the script (for example 0.3 s after take-off).
- **Vertical** runs start standing.

| Horizontal (running start) | Tiles | Vertical (standing) | Tiles |
|---|---:|---|---:|
| run jump | 4.7 | jump | 3.0 |
| + double jump | 7.7 | jump + double | 5.7 |
| jump + pistol 180° | 10.5 | jump + pistol down | 8.4 |
| jump + pistol 160° | 12.4 | jump + sniper down | 4.1 |
| jump + sniper 165° | 19.8 | jump + double + pistol down | 11.2 |
| jump + pistol 160° + double | 19.5 | jump + double + sniper down | 6.9 |
| jump + sniper 170° + double | 37.3 | jump + sword up | 7.8 |
| jump + sword forward | 9.4 | jump + double + sword up | 10.6 |
| jump + sword + double | 13.9 | double + pistol + sword up | 15.3 |
| jump + pistol + sword + double | 19.2 | RPG floor blast, standing | 12.5 |
| jump + sniper + sword + double | 39.9 | | |
| jump + MG held sideways | 6.9 | | |

**Identity check.**

- The sniper is the horizontal specialist: about 2× the pistol's horizontal reach.
- It is a poor climber: 4.1 vs 8.4 tiles up.
- The pistol is the versatile one: 89 px up vs the sniper's 21 px.
- The anisotropy by angle is in [`data/after.json`](data/after.json) under `sniperAngles`:

| Angle | vx (px/s) | rise (px) |
|---|---:|---:|
| 0° | 550 | 0 |
| 45° | 389 | 12.5 |
| 90° | 0 | 20 |

**Sandbox gap sizing.** The sandbox gaps are sized from these numbers, and the level tests prove both the success route and a "falls short" control:

- A 9-tile gap needs more than a double jump (7.7).
- The 26-tile sniper gap is beyond pistol + double (19.5) but within sniper + double (37.3).
- The 7-tile ledge is above jump + double (5.7) but within pistol (8.4).

## Trajectories

The per-step trajectories for the 11 demonstration routes (position, velocity, selected weapon and stats at each scripted event) are in [`data/scenario-traces.json`](data/scenario-traces.json). The command is `node tools/capture/trace.mjs`.

## Methodology notes

- The before/after runs use the same script, the same rooms and the same inputs. The script detects the build (sword-as-weapon or ability) only to press the right input for the sword.
- Every run is deterministic. Re-running gives identical numbers: the fixed step and no randomness in movement. Particles use `Math.random` but do not affect movement.
- The hostile-turret orb speed in the sandbox is 150 px/s (`TURRET.speed`). The 260 px/s row is an extra test.
- Measured on Node 26 (linux).
