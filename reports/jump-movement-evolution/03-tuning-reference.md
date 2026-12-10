# 03 — Final Tuning Reference

All gameplay values now live in one file, [`js/tuning.js`](../../js/tuning.js). The only exception is basic movement, which stays in `js/config.js` → `MOVE` and is unchanged. Every value can be edited live from the browser console through `JUMP.tuning`, for example `JUMP.tuning.SNIPER.recoilX = 600`. See [07](07-designer-playtest-guide.md).

**Columns.**

- **Original**: the value in commit `11924ef`/`0c80539`. "—" means it did not exist.
- **Proposed**: the BIT-TASKS.md starting value.
- **Final**: what ships on this branch.

Units are seconds, px/s, px/s² and px. All final values were kept at the proposal unless the Reason column says otherwise.

## Sword (ability) — `SWORD`

| Value | Original | Proposed | Final | Reason / note |
|---|---|---|---|---|
| Input | weapon slot + fire | own button | Shift / pad LT | D-decision |
| `dashSpeed` | 420 (air only) | 420 | 420 | |
| `dashTime` | 0.15 | 0.15 | 0.15 | measured 150 ms |
| Nominal dash distance | 63 | 63 | 63 (measured 61.1) | exit keeps 45% of the speed |
| `dashKeep` (exit retention) | 0.45 | 0.45 | 0.45 | |
| Ground dash | 220 px/s lunge, horizontal only | full directional | full directional, same as air | |
| `groundDownProject` | — | — | true | Down-aimed ground dash slides along the floor; straight down = slash only, so it never digs into the floor |
| `groundDashUsesCharge` | — | shared charge | true | configurable as proposed |
| `dashCharges` | 1 air dash | 1 | 1 | |
| `rechargeDelay` / `recharge` | 0.3 / 0.6 | 0.3 / 0.6 | 0.3 / 0.6 | ground only |
| `momentumMode` | (fixed) | preserve faster speed | `'aware'` (alternative `'fixed'`) | All nine cases from BIT-TASKS 1.8 measured in [09 Q3](09-open-design-questions.md). Aware differs from fixed only when the player is already faster than 420 along the dash, and there it avoids the dash acting as a brake. |
| `cooldown` | 0.4 | 0.4 | 0.4 | |
| `slashTime` | 0.18 | 0.183 | 0.18 | 22 steps at 120 Hz |
| `reach` / `arcDot` / `sweep` | 22 / 0.15 / 1.1 | 22 | unchanged | |
| `deflectWindow` | — | 0.100 | 0.100 | measured press window is wider: see [09 Q1](09-open-design-questions.md) |
| `invulnTime` | — | 0.125 | 0.125 | only when a dash actually starts; ends early if the dash is cancelled |
| `rewardCooldown` | — | clamp ≤ 0.1 | 0.1 | after an airborne hit or a deflect |
| `pogoV` | 320 | ≈ 320 | 320 | |
| `pogoAimY` | 0.5 | — | 0.5 | aim.y above this counts as a down-slash |
| `pogoKeepX` | — | — | 0.7 | a pogo interrupting a down-diagonal dash keeps 70% vx, so chains keep flowing |
| `buffer` | — | 0.050–0.083 | 0.067 (8 steps) | mid-range |
| `damage` / `knock` / `lift` | 1 / 220 / 80 | — | unchanged | |

## Deflection — `DEFLECT`, hitstop — `HITSTOP`

| Value | Original | Proposed | Final | Note |
|---|---|---|---|---|
| Reflected speed multiplier | — | 1.25× | 1.25 | |
| Hostile projectile radius | — | — | 3 | used for both the sword and body checks |
| Hitstop: miss | — | 0 | 0 | |
| Hitstop: ordinary hit | — | 0.025 | 0.025 | |
| Hitstop: pogo | — | 0.025–0.033 | 0.030 | |
| Hitstop: deflect | — | 0.050 | 0.050 | |
| Hitstop cap | — | — | 0.060 | stacked contacts never freeze longer |

## Firearms

| Value | Original | Proposed | Final | Note |
|---|---|---|---|---|
| **Pistol** rounds | unlimited on the ground, 1 air shot | 1 real round | 1 | |
| Pistol recoil floor | 300 | 300 | 300 | |
| Pistol perpKeep / lowGrav time / multiplier / wallLock | 0.25 / 0.16 / 0.12 / 0.08 | same | same | |
| Pistol cooldown | 0.35 | 0.35 | 0.35 | |
| Pistol reloadDelay / reload | 0.3 / 0.7 (air shot) | 0.3 / 0.7 | 0.3 / 0.7 | ground only |
| **Sniper** rounds | — | 1 | 1 | new weapon |
| Sniper recoilX / recoilY | — | 550 / 100 | 550 / 100 | anisotropic: target = (550·\|aim.x\|, 100·\|aim.y\|) |
| Sniper cooldown | — | 0.55 | 0.55 | |
| Sniper reloadDelay / reload | — | 0.3 / 1.0 | 0.3 / 1.0 | |
| Sniper perpKeep / dashTime / gravity / wallLock | — | — | 0.25 / 0.2 / 0.12 / 0.14 | pistol architecture; longer lock reads better at 550 px/s |
| Sniper bullet speed / damage | — | — | 1500 / 3 | |
| **RPG** cooldown | 0.7 | — | 0.7 | |
| RPG artificial air blast | 1 charge (airBlastDist 10, aim.y > 0.3) | remove | **removed** | push only from terrain-contact explosions |
| RPG radius / minPush / maxPush / upBias | 52 / 230 / 560 / 110 | — | unchanged | |
| **Machine gun** rounds | 50 | 50 | 50 | |
| MG fire interval | 0.07 (≈14 rps) | ≈ 1/30 | 1/30 (measured 30.5 rps) | |
| MG magazine duration | 3.68 s measured | 1.5–2.0 s | 1.64 s measured | |
| MG movement model | 34 px/s impulse per shot | decoupled from cadence | continuous thrust per step while firing | `airThrust` 480 px/s², `airMaxPush` 210 × \|aim.x\| |
| MG slow fall | — | 90–140 px/s | `slowFall` 110, `slowFallBrake` 1400 | smooth blend over aim.y 0.3 → 0.85 (`downAimMin` / `downAimFull`) |
| MG aiming up | — | — | `downThrust` 480 | pushes down (fast fall); never lifts |
| MG reloadDelay / reload per round | 0.5 / 0.04 | — | 0.5 / 0.04 | |
| MG ground slow | 35% for 0.12 s | measure | unchanged (measured 38.5 px/s = 35%) | kept, as instructed |
| **Hook** | | | unchanged | cooldown 0.35, pull 430 |

## Arsenal — `ARSENAL`

| Value | Original | Proposed | Final | Note |
|---|---|---|---|---|
| `cooldownMode` | shared global cooldown | independent per weapon (experimental) | `'independent'` | `'shared'` is kept and reproduces the original 691.7 ms RPG→pistol delay |
| `sharedAutoSwapCooldown` | 0.15 | — | 0.15 | shared mode only |
| Auto-swap | to the next weapon in order, 0.15 s clamp | next *loaded* weapon, toggle | next loaded weapon, then fire must be pressed again | toggle in the menu; saved |
| `kickTime` / `kickPixels` | 0.06 / 2 | — | unchanged | |

## Sandbox turret — `TURRET`

| Value | Final | Note |
|---|---|---|
| `interval` | 1.4 | per-turret override in the level (G floor turret 1.4; platform turret 2.0) |
| `speed` | 150 | orb speed |
| `telegraph` | 0.35 | flash before firing |
| `stun` | 1.5 | when hit by its own reflected orb |
| `hp` | ∞ | training turret |

## Unchanged base movement — `MOVE` (`js/config.js`)

| Value | Value |
|---|---|
| `maxRun` | 110 |
| `accelGround` / `accelAir` | 1400 / 900 |
| `gravity` / `maxFall` | 900 / 430 |
| `jumpV` / `jumpCut` | 290 / 0.45 |
| `coyote` / `buffer` | 0.1 / 0.12 |
| `airJumps` / `airJumpV` | 1 / 270 |
| `wallSlide` | 70 |
| `wallJumpVX` / `wallJumpVY` | 170 / 275 |

All of these are verified unchanged by `tests/movement.test.mjs`, which compares against the baseline measurements.
