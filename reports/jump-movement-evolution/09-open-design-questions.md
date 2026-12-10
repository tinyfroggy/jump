# 09 — Open Design Questions

This page lists only questions that implementation and measurement left genuinely open. Approved decisions (D01–D…) are not reopened.

Every number comes from [04](04-movement-benchmark.md) or [`data/`](data/). Each question can be tried live in the sandbox with the debug overlay (`` ` ``) and the console (`JUMP.tuning…`); see [07](07-designer-playtest-guide.md).

---

## Q1 — The deflection press window is about twice the configured 100 ms

**Issue.**

- `SWORD.deflectWindow = 0.1` means the slash can deflect for 100 ms (12 steps) *after the press*.
- But the slash covers a 22 px reach.
- So a press made before the orb arrives still works if the orb flies into reach before the window closes.
- The window in which a press is accepted relative to *contact* is therefore wider than 100 ms.

**Evidence.** Standing, no dash charge, aim 0°, turret orb fired from 80 px (`measure.mjs` `deflectWindowOrb150/260`):

| Orb speed | Presses that deflect | Effective window |
|---|---|---|
| 150 px/s (sandbox turret) | 1–27 steps before body contact | **225 ms** |
| 260 px/s | 1–21 steps before contact | **175 ms** |

Two controls behave as intended:

- Late presses (after contact) and early presses (window closed before the orb reaches 22 px) fail (`deflect.test`).
- A press facing the wrong way fails.

**Alternatives.**

- **A. Keep as is.** Forgiving. The configured value means "how long the blade is a deflector", which is easy to reason about in code.
- **B. Shorten `deflectWindow` to ~0.04–0.05 s.** That brings the effective window at 150 px/s to roughly 120–130 ms.
- **C. Shorten `SWORD.reach` for deflection only** (a separate `DEFLECT.reach`, e.g. 14 px). This keeps the slash hit reach for enemies.

**Recommendation.** **A for the first hands-on session.** Then decide by feel. If deflection feels trivial against the slow sandbox turret, try B first, because it is one live-editable number: `JUMP.tuning.SWORD.deflectWindow = 0.05`.

**Tradeoff.**

- A wide window reads as generous and lets the player learn the timing.
- A tight window rewards mastery but punishes the 1-frame display/input latency that the headless measurement does not include.
- The effective window also depends on orb speed, so faster enemy projectiles become naturally harder even with A.

---

## Q2 — One shared dash charge for ground and air (proposed starting rule)

**Issue.**

- BIT-TASKS 1.7 proposed one shared charge to "prevent unrestricted ground-to-air double dashing", and asked for it to be evaluated.
- With it, a ground dash spends the only charge.
- The player cannot follow it with an air dash until **0.9 s on the ground** (0.3 s delay + 0.6 s recharge; the clock stops while airborne), unless an airborne sword hit refreshes it.

**Evidence.** From `node tools/bench/ground-dash.mjs`, raw output in [`data/ground-dash.txt`](data/ground-dash.txt). Rise from standing, flat room:

| Route | Shared charge (current) | Free ground dash |
|---|---:|---:|
| Ground dash up → air jump at its top → sword up again when the cooldown allows (0.4 s) | 6.4 tiles (the second press is a slash only) | **11.3 tiles** (both dashes move) |
| Jump → sword up → double jump (the best sword-only route with a shared charge) | 10.5 tiles | 10.5 tiles |

- With the shared charge, the ground dash is the weaker opener. The best route starts with a jump instead, and the ground dash is a short burst.
- A free ground dash makes the ground dash the best opener, at +0.8 tiles over the current maximum.
- Recording `02-ground-to-air-dash`: after the ground dash, the route continues with a jump out of the dash (the air jump), because the charge is spent.
- The toggle exists: `SWORD.groundDashUsesCharge = false`.

**Alternatives.**

- **A. Shared charge (current).** Strict and readable.
- **B. Free ground dash** (`groundDashUsesCharge: false`). This gives ground dash + air dash chains. Since the sword cooldown is 0.4 s, the air dash comes ≥ 0.4 s after the ground dash.
- **C. Free ground dash with a short "ground dash used" lockout** that only clears on landing. This would need a small code change.

**Recommendation.** **Keep A as the default, and playtest B for one session.** It is a single console line: `JUMP.tuning.SWORD.groundDashUsesCharge = false`.

**Tradeoff.**

- B raises the sword-only climbing ceiling only a little (10.5 → 11.3 tiles).
- But B lets the player dash from the ground and dash again in the air with no jump in between. That is the "unrestricted ground-to-air double dash" the starting rule was written to prevent, and it changes how the sword reads: a dash on every surface.
- A keeps the weapons as the main vertical tools: pistol down 8.4 tiles, jump + double + pistol 11.2.

---

## Q3 — Momentum-aware dash (default) vs fixed dash

**Issue.**

- BIT-TASKS 1.8 asked whether the fixed dash velocity destroys earned momentum, and to pick the most predictable rule from measurements.
- The aware rule is implemented as the default:
  - It keeps speed along the dash direction only when the player is already faster than 420 px/s.
  - It never adds to that speed.
- The fixed rule is the original, kept as a toggle.

**Evidence.**

- Sniper shot (aim 180°), then a forward dash 5 steps later:
  - **aware: 264.8 px** in the next 0.5 s;
  - **fixed: 118.1 px**.
  - So in fixed mode, dashing *after* a sniper shot shortens the jump. A forward input loses distance.
- Best horizontal combination: jump + sniper + sword + double = **39.9 tiles** (aware), vs sniper + double = 37.3 tiles. The dash adds a little and does not multiply.
- No acceleration loop:
  - The 4 × 60 s random-input fuzz sessions keep every invariant (`stability.test`).
  - Chained dashes cannot exceed the faster of the existing speed or 420.
- All nine cases from BIT-TASKS 1.8 are measured below (`node tools/bench/momentum.mjs`, raw output in [`data/momentum.txt`](data/momentum.txt)):
  - **v_in**: speed along the dash direction at the press.
  - **v_exit**: speed when the dash ends.
  - **dist**: displacement along the dash direction in the 0.5 s after the press.

| Case | Dash dir | v_in | fixed: v_exit / dist | aware: v_exit / dist |
|---|---:|---:|---|---|
| Stationary (air) | 0° | 0 | 189 / 122 px | same |
| Running (ground) | 0° | 110 | 189 / 104 px | same |
| After pistol recoil | 0° | 300 | 189 / 122 px | same |
| **After sniper recoil** | 0° | 550 | 189 / 122 px | **550 / 269 px** |
| **After RPG floor blast** | −90° (up) | 582 | 189 / 71 px | **582 / 235 px** |
| **Fast fall** | 90° (down) | 430 | 189 / 180 px | **430 / 215 px** |
| **After hook slingshot** | −28° (along travel) | 457 | 189 / 95 px | **457 / 153 px** |
| Opposite to motion | 180° | −300 | 189 / 122 px | same |
| Perpendicular | −90° | ≈0 | 189 / 71 px | same |

- Fixed and aware differ **only** when the player is already faster than 420 px/s along the dash direction (four cases).
- In each of them, fixed makes the dash a brake. For example, dashing upward right after an RPG floor blast *loses* 164 px of rise (71 vs 235).

**Alternatives.**

- **A. aware (current).**
- **B. fixed.**
- **C. aware, but cap the kept speed** (e.g. ≤ 600 px/s) to bound sniper + dash reach.

**Recommendation.** **A.** It only differs from fixed when the player is already fast, and there it removes a "dash makes me slower" trap.

**Tradeoff.**

- With aware, the sniper + sword route reaches the longest distance in the game (39.9 tiles).
- Level gaps must be sized with this in mind. The sandbox B gap (26 tiles) is already passable with sniper + double alone.
- To compare live, press `M` with the debug overlay open.

---

## Q4 — Machine-gun sideways air push is small

**Issue.**

- BIT-TASKS 4.2 asks to "preserve useful directional control" and to prevent flight.
- The implemented sideways thrust (480 px/s² up to `airMaxPush` 210 × |aim.x| px/s, away from the aim) is safe: there is no lift, and it stops on empty, release or during an ability.
- But it adds only a little horizontal distance.

**Evidence.**

| Route | Distance |
|---|---|
| Running jump | 4.7 tiles |
| Running jump + MG held sideways | 6.9 tiles |
| Running double jump | 7.7 tiles |

Vertical control (the slow fall) is strong: it holds 110 px/s from 430 px/s within 0.75 s. Recording `08-mg-controlled-fall`: a drop of about 29 rows from the station D spawn, turned into a slow glide that drifts sideways.

**Alternatives.**

- **A. Keep.** The MG is the fall-control tool, not a distance tool.
- **B. Raise `airMaxPush` to ~300** and/or `airThrust` to ~700. This gives more sideways drift, still without lift.
- **C. Blend:** aiming diagonally down-back gives both slow fall and push. This already happens, scaled by |aim.x| and the down-aim blend. Only tutorial text would teach it.

**Recommendation.** **A + C** (teach the diagonal). Only consider B if playtesting finds the MG pointless in the sandbox D station.

**Tradeoff.**

- Stronger push makes the MG overlap with the pistol and sniper horizontal identities.
- A weak push risks the MG feeling like "only a parachute".

---

## Not open (checked and decided by the spec)

- **RPG empty-air boost removal:** approved. The only remaining air push comes from a rocket that hits *terrain* within the blast radius of the player. Enemy hits and expiring rockets never move the player. It is consistent with "environmental" use and visible in `07-rpg-environment`.
- **One-round pistol and sniper, grounded recharge:** approved and implemented exactly.
- **Independent cooldowns:** kept as an experiment with a live toggle (`C`). Measured differences are in 04 "Experiment toggles". Which mode to ship is the designer's call after playtesting, not an open technical question.
