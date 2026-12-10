# 01 — Executive Summary

**Result.** Every phase of BIT-TASKS.md is implemented on branch `movement-evolution` (not pushed):

- **112 automated tests pass.**
- **The 12 core-movement regression checks equal the original build exactly.**
- Before/after numbers come from the real simulation.
- **11 real-speed 60 fps recordings + a showcase reel** come from the real game in a browser.

The prototype is ready for hands-on review in the sandbox (`npm start` → `?level=test`).

## What was implemented

- **Sword as a permanent ability** on its own button (Shift / LT). It is no longer a weapon slot.
  - One press = slash + a full directional dash toward the aim, from the ground or the air. The dash is not a lunge.
  - It has its own cooldown (0.4 s), its own dash charge, 125 ms dash invulnerability and a 67 ms input buffer.
  - An airborne hit refreshes the dash and double jump. A down-slash pogos.
  - It never touches weapon ammo, cooldowns or selection.
- **Projectile deflection.**
  - Sandbox turrets fire slow orbs.
  - A slash toward an orb within 100 ms of the press reflects it 1.25× faster and stuns the turret.
  - Facing away or mistimed = hit (flash and counter).
  - Invulnerability only dodges; it never reflects.
- **Hitstop:** 25–50 ms, capped at 60 ms. Presses made during the freeze are kept.
- **Sniper (new):** one round, anisotropic recoil. About 2× the pistol's horizontal reach (37 vs 19.5 tiles with a double jump), but only 21 px of lift vs the pistol's 89.
- **Pistol:** a genuine single round (9 ground taps → 1 shot, was 9).
- **RPG:** the artificial empty-air boost is removed (178 px → 0). Floor, wall and ceiling blasts are unchanged.
- **Machine gun.**
  - The 50-round magazine now empties in 1.64 s (was 3.68 s) at 30.5 rps.
  - A continuous slow fall (holds 110 px/s, was accelerating to 418).
  - No lift (max upward movement 0 px).
- **Independent weapon cooldowns** (experimental; the original shared mode is one key away). RPG → pistol goes from 692 ms to 0. Auto-swap goes to the next *loaded* weapon and needs a fresh press.
- **Sandbox stations A–H** with a station menu, plus an updated tutorial. Gaps are sized from measured reach, and each station has an automated test proving the intended route and a "falls short" control.
- **HUD and diagnostics.**
  - Per-weapon cooldown and reload bars.
  - A separate sword indicator.
  - A debug overlay with live timers and the two experiment toggles: `C` cooldown mode, `M` dash momentum.
- **Tooling.**
  - Headless measurement script (runs on old and new builds).
  - Reach, momentum and ground-dash benches.
  - Browser capture and frame-rate tools.

## What changed (biggest player-facing differences)

| | Before | After |
|---|---|---|
| Sword | Select the weapon, then fire; short lunge (29 px) | Own button, any time; 81 px ground dash, up-diagonal from the ground |
| Airborne sword chain | 408 ms | 150 ms |
| Weapon chain RPG → pistol | 692 ms | 0 ms |
| Pistol | Unlimited on the ground | 1 round, ground reload |
| RPG in empty air | +178 px rise | none |
| MG fall | Accelerates to 418 px/s | Held at 110 px/s |

The full table, with conditions for each row, is in [04](04-movement-benchmark.md).

## What was preserved

**Exactly** preserved (asserted equal to the original build):

- jump heights (held, tapped, double), wall jump;
- ground and air acceleration, air decay;
- hook pull, hook jump-cancel;
- pistol recoil travel (horizontal and vertical).

Also preserved:

- RPG surface blasts;
- instant manual switching (0 steps), custom slot order (with migration of old saves);
- the 120 Hz fixed step: **identical trajectories at 30, 60, 144 Hz and jittered frame rates**, verified in the browser.

## What remains experimental

All of these are toggles in `js/tuning.js`, live-editable:

- **Independent cooldowns** (`ARSENAL.cooldownMode`, `C` key).
- **Momentum-aware dash** (`SWORD.momentumMode`, `M` key). It differs from fixed only when the player is already faster than the dash speed.
- **One shared dash charge for ground and air dashes** (`SWORD.groundDashUsesCharge`).
- All new timing values (deflect window, invulnerability, hitstop, MG thrust): the BIT-TASKS starting values, unchanged unless [03](03-tuning-reference.md) says otherwise.

## Important unresolved issues

See [09](09-open-design-questions.md):

1. **Q1.** The effective deflection press window measures 175–225 ms, against 100 ms configured, because of the slash reach. Recommendation: playtest as is, then tighten with one value if it is too easy.
2. **Q2.** With the shared ground/air dash charge, the ground dash is the weaker opener. A free ground dash adds a dash-dash chain (11.3 vs 10.5 tiles of climb).
3. **Q3.** Fixed dash momentum turns the dash into a brake after a sniper, RPG or hook boost (for example 71 vs 235 px of rise after an RPG blast). Recommendation: keep aware.
4. **Q4.** The MG adds little sideways distance (6.9 vs 4.7 tiles). Keep it as the fall-control tool unless playtesting says otherwise.

**Not verified here:**

- gamepad play;
- real high-refresh displays;
- audio;
- above all, **feel**. The tests and measurements prove correctness and physics, not fun. The designer playtest ([07](07-designer-playtest-guide.md)) is the next step.

**Working tree.** `BIT-TASKS.md` and `JUMP-CURRENT-STATE.md` were already staged in the working tree by someone else. They were left untouched and were not committed.
