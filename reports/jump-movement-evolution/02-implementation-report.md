# 02 — Implementation Report

Branch: `movement-evolution`. There are four commits on top of `main`, plus the reports commit:

| Commit | Content |
|---|---|
| `0c80539` | Simulation split out of `main.js` into `js/game.js`; headless harness and measurement script; original baseline recorded |
| `4e7360e` | New sprites (sniper, turret, dummy, orb, deflect and pogo effects), drawn by Codex `gpt-6.2-sol` (medium) as specified |
| `e505a46` | Sword as an independent ability; sniper; one-round pistol; RPG / MG changes; independent cooldowns; hostile orbs and deflection; hitstop; sandbox stations; tutorial update; HUD and debug; tests |
| `3208579` | Browser capture tooling; benchmark mode overrides; HUD help wrapping and debug-panel placement fixes |

The game is still plain ES modules with no build step. `npm start` serves it, and `npm test` runs `node --test tests/`.

## Changed and new files

| File | Status | Role |
|---|---|---|
| `js/game.js` | new (split from `main.js`) | Pure simulation: `createWorld`, `stepGame`, level loading, respawn, stations, dev keys, hitstop latch, `clearTransientInput`. Shared by the browser and Node tests. |
| `js/main.js` | changed | Browser shell only: RAF loop with the 120 Hz accumulator (`MAX_FRAME` 0.1 s), menu, aim from mouse or pad, `window.JUMP` dev and capture hooks. |
| `js/tuning.js` | new | **All new or changed gameplay values** (`ARSENAL`, `SWORD`, `DEFLECT`, `HITSTOP`, `PISTOL`, `SNIPER`, `RPG`, `MACHINEGUN`, `HOOK`, `TURRET`, `PLAYER_HIT`). Live-editable via `JUMP.tuning`. Base movement stays in `js/config.js` (`MOVE`), unchanged. |
| `js/abilities/sword.js` | new (replaces `js/weapons/sword.js`) | The sword ability: slash, directional dash, rewards, pogo, deflect hooks. |
| `js/entities/hostile.js` | new | Turret orbs: substepped movement, then deflect → evade/hurt → terrain order. |
| `js/world/hitstop.js` | new | `addHitstop` (max, not sum; capped). |
| `js/weapons/recoil.js` | new | `directionalRecoil`, the shared pistol/sniper push architecture. |
| `js/weapons/sniper.js` | new | Sniper: hitscan tracer, anisotropic recoil. |
| `js/weapons/pistol.js` | changed | Uses `recoil.js`; one round. |
| `js/weapons/rpg.js` | changed | Removed the empty-air blast charge; only `cause === 'surface'` explosions move the player. |
| `js/weapons/machinegun.js` | changed | 30 rps, 50 rounds; continuous per-step `airControl` decoupled from cadence; slow fall; no lift. |
| `js/weapons/arsenal.js` | changed | Firearms only; per-weapon cooldowns (`cd[id]`) or the shared mode; auto-swap to the next loaded weapon with `needRepress`; loadout migration. |
| `js/weapons/hook.js` | changed | Pull is an ability with `cancel()` (drops the hook). |
| `js/entities/player.js` | changed | `startAbility` / `endAbility` (calls `cancel`), `invulnT`, `hurtT`, `refreshT`, per-id charge rules. |
| `js/entities/enemy.js` | changed | Training dummies and turrets (stun on a reflected hit). |
| `js/levels/test-room.js` | rewritten | Sandbox: 8 stations A–H, sized from measured reach. |
| `js/levels/tutorial.js` | changed | Sword taught as an ability (Shift / LT); sniper pickup; RPG climb without the air boost; pogo pit; MG drop; sniper pit. |
| `js/ui/hud.js` | changed | Per-weapon slot bars (own cooldown, or reload fill when empty); separate sword indicator (cooldown + dash pip + refresh flash); help text wrapping. |
| `js/ui/debug.js` | new | Diagnostics overlay (`` ` ``): velocities, state, per-weapon ammo and cooldown, sword timers, hitstop, counters. |
| `js/ui/menu.js` | changed | "Go to station" list; auto-swap toggle. |
| `js/render/renderer.js`, `js/world/effects.js`, `js/sprites.js`, `js/ui/theme.js` | changed | Slash, deflect and pogo effects, afterimages, hit flash; particle cap of 600. |
| `tests/*.test.mjs`, `tests/harness.mjs`, `tests/helpers.mjs`, `tests/*-routes.mjs` | new | 112 automated tests (see [06](06-test-report.md)). |
| `tests/measure.mjs` | new | Before/after measurement script. Works on the old and new builds; `--set` overrides. |
| `tools/capture/*` | new | Browser capture (Playwright + ffmpeg) and the Node trace runner for the 11 demonstration scenarios. |
| `tools/bench/*` | new | Reach, vertical, momentum and ground-dash benches. |

## Architecture

**Simulation and shell split.**

- `js/game.js` has no DOM access. Storage goes through guarded `storageGet` / `storageSet`.
- Node tests import the same modules as the browser, with a tiny canvas stub for sprite baking.
- This is what makes the numbers in [04](04-movement-benchmark.md) real game behaviour.

**Fixed step and order.** `stepGame` runs once per 1/120 s step, in this order:

1. If hitstop > 0: count it down, latch presses, honour reset, return.
2. `updateArsenal`: slot, prev / next and wheel switching first (so a switch and a shot on the same step fire the new weapon), then fire, then auto-swap.
3. `updateSword`: cooldown, buffer, activation.
4. `updatePlayer`: the running ability owns movement; otherwise normal run, jump and wall physics.
5. Then props, weapon projectiles, sword hits, hostile orbs, enemies, effects and camera.

## Independent sword structure

- **Not a weapon.** The sword is not in `WEAPONS`, so it cannot be a slot, an auto-swap target or an ammo user.
- **Own input.** `sword` is bound to Shift L, Shift R and pad LT. Fire never triggers it (`sword.test`).
- **Own state.** `world.sword = { cooldown, bufferT, slash, dash, activations }` plus the player charge `charges.sword` (max 1, recharge 0.6 s after a 0.3 s delay, ground only).
- **One press.** Activation sets the cooldown (0.4 s) and creates a slash. If the dash vector is valid and a charge is available, it also spends the charge, cancels any ability, starts the dash, grants 125 ms invulnerability and clears the jump buffer.
- **No charge.** The press is a slash only.
- **Grounded downward aims** are projected onto the floor. A straight-down aim on the ground is a slash only.
- **Buffer.** 67 ms (8 steps), so a press just before the cooldown ends still activates. Mashing never activates more than once per cooldown (`stability.test`).
- **Rewards.**
  - Airborne enemy hit: refresh the dash charge and air jump, and clamp the cooldown to ≤ 100 ms (once per slash).
  - Down-slash (aim.y > 0.5) airborne hit: also pogo (vy −320).
  - Grounded hit: hitstop only.

## Weapon resource model

| Weapon | Rounds | Reload | Cooldown |
|---|---|---|---|
| Pistol | 1 | ground only, 0.3 s delay + 0.7 s | 0.35 s |
| Sniper | 1 | ground only, 0.3 s + 1.0 s | 0.55 s |
| Machine gun | 50 | ground only, 0.5 s delay then 0.04 s per round | 1/30 s |
| RPG | none | — | 0.7 s |
| Hook | none | — | 0.35 s |

- Rounds live in `player.charges[id]`, the same mechanism as the sword dash charge, with per-id rules.
- **Empty fire** does nothing: no projectile, no recoil, no cooldown, only a dry click.

## Cooldown model

`ARSENAL.cooldownMode`:

- **`independent`** (default, experimental). Each weapon has `cd[id]`, which counts down whether or not the weapon is selected. Switching never resets or transfers cooldowns. The RPG → pistol delay goes from 692 ms to 0.
- **`shared`**. The original single `a.cooldown`, set by the last shot of any weapon. It includes the original auto-swap clamp (150 ms). Kept so the two can be compared, and toggled with `C` in the debug overlay.

**Auto-swap.**

- When the selected weapon has just emptied, it selects the next weapon in the saved order that is not empty. The RPG and hook always count as loaded.
- It runs once per emptying, so it never loops.
- It sets `needRepress`, so the held trigger does not fire the new weapon.
- On by default; saved in `localStorage['jump.autoSwap']`; toggled in the pause menu.

## Deflection architecture

- Turret orbs are `world.hostiles`. Each moves in ≤ 2 px substeps.
- At every substep:
  1. **Deflect:** the slash exists, its age is < `deflectWindow` (100 ms), the orb is within `reach` + radius and inside the arc (dot ≥ 0.15). The orb is reflected toward its source at 1.25× speed, becomes player-owned and cannot be deflected again. Hitstop is 50 ms, and the sword cooldown is clamped to ≤ 100 ms.
  2. **Body overlap:** if invulnerable, it is an evade (the orb ignores the player from then on). Otherwise it is a hit (counter, flash, shake).
  3. **Terrain:** the orb is destroyed.
- A reflected orb that hits a turret stuns it for 1.5 s.
- Deflection needs no dash charge.
- Invulnerability alone never reflects (`deflect.test`).

## Movement ownership rules

See [05](05-interaction-matrix.md) for the full matrix. In short:

- Exactly one `player.ability` at a time: the sword dash or the hook pull.
- `startAbility` ends the previous ability through its `cancel()`.
  - The dash's `cancel` clears `sword.dash` and invulnerability.
  - The hook's `cancel` drops the hook.
- Instant recoils (pistol, sniper, RPG terrain blast) are velocity changes, not abilities. Each calls `endAbility`, so a recoil always wins over a running dash or pull.
- The MG `airControl` is skipped while any ability runs.
- Respawn and level load call `endAbility` and reset all sword, arsenal and hostile state.

The fuzz test checks every step for:

- an orphaned `sword.dash`;
- an orphaned `hook.pull`;
- any ability lasting > 3 s.

## Save migration

`localStorage` keys: `jump.loadout` (slot order), `jump.autoSwap`, `jump.tutorialDone`.

`migrateOrder(saved)`:

1. drops the legacy `sword` and any unknown ids;
2. removes duplicates;
3. keeps the remaining relative order;
4. inserts the new `sniper` right after the pistol (or at the end if there is no pistol);
5. appends any weapon the save does not know;
6. writes the migrated order back only if it changed.

Invalid JSON falls back to the default order. Covered by `arsenal.test` "legacy loadouts with the sword migrate cleanly" and "custom slot order is saved and reloaded".

## Dev and capture hooks (development only)

- **`window.JUMP`** exposes:
  - `world`, `input`, `tuning`, `MOVE`
  - `stations()`, `goToStation(i)`, `refill()`, `fire()`, `switchWeapon(i)`
  - `step`, and `advance(n)` with `manual` / `onStep` for the capture tool
- **`?debug`** opens the overlay at load.
- **`?level=test|tutorial`** picks the level.
- **Dev keys** only work while the overlay is open.
- **Production play** is unaffected: the overlay is off by default and `manual` / `onStep` are unset.
