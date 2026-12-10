# 05 — Interaction Matrix

This page describes the implementation as it stands (code references are under `js/`). Where an entry is backed by an automated test, the test file is named.

## Core rules

These rules are what the whole matrix follows from:

1. **One movement owner at a time.** A movement *ability* (`p.ability`) owns position updates while it runs. Only two exist: the sword dash and the hook pull.
   - Starting an ability ends the previous one (`startAbility` → `endAbility` → `cancel()`).
   - Recoils (pistol, sniper, RPG blast) are not abilities. They set velocity and then call `endAbility`, so **any recoil cancels a running dash or hook pull**.
   - The machine gun's air thrust is skipped entirely while an ability runs.
2. **Step order** (`stepGame`):
   - weapon switching → firing
   - sword
   - player movement / abilities
   - projectiles
   - sword hits
   - hostile orbs (deflect is resolved before damage)
   - enemies
   
   Pressing fire and sword on the same step therefore gives recoil first, then the dash.
3. **Resources are separate.**
   - Each firearm has its own `rounds` and its own cooldown (`independent` mode).
   - The sword has its own cooldown and its own dash charge (`charges.sword`).
   - The sword never reads or writes weapon state; weapons never read or write sword state.
   - All charges and rounds recharge **only while grounded**, after a delay.
4. **Hitstop freezes the whole simulation.** That includes timers, cooldowns, projectiles and the player. Presses made during the freeze are latched and delivered on the first live step. Hitstop is capped at 60 ms.

## Matrix

Legend:

- **Cancels**: ends the other state immediately.
- **Interrupts**: overrides its velocity but the state can continue.
- **Preserves**: leaves it alone.
- **Consumes / Restores**: resource effects.

### Sword (press: slash + dash if a charge is available)

| With | Effect |
|---|---|
| Pistol / Sniper | **Independent.** The sword can be used on the step after a shot, and in the same step if both are pressed (recoil, then dash). A dash started after a recoil replaces its velocity: `aware` mode keeps the recoil speed if it is faster along the dash direction, `fixed` brakes to 420. A shot fired *during* a dash **cancels the dash** (and its invulnerability) and applies the recoil. Neither consumes the other's resources. (`sword.test`, `weapons.test`) |
| RPG | Same as the pistol. A rocket blast on the player cancels a running dash. Firing the RPG does not affect the sword cooldown. |
| Machine gun | MG thrust and slow fall are **suspended while the dash runs** and resume after it if fire is still held. The dash does not use MG ammunition. |
| Hook | Sword dash **cancels** a hook pull and drops the hook (`endAbility`). A hook pull started during a dash **cancels** the dash. (`sword.test` "hook cancel") |
| Jump | A jump press during a dash (from step 2 of the dash) **ends the dash**: exit retention applies, or the carried speed in `aware` mode. The jump then happens: a ground jump if grounded or in coyote time, otherwise it **consumes** the air jump. A stale buffered jump from before the dash is cleared and does not cancel it. |
| Double jump | Independent resource (`airJumps`). Restored by an airborne sword hit or a pogo. |
| Wall jump | A dash **ends on contact** with a wall in its travel direction. Wall slide and wall jump then work normally. |
| Pogo | A down-slash (aim.y > 0.5) that hits an enemy while airborne sets vy = −320. If it interrupted a downward dash, it **cancels** the dash and keeps 70% of vx. |
| Hitstop | Hit 25 ms, pogo 30 ms, deflect 50 ms. The slash and dash timers are frozen too, so a freeze never eats active attack time. |
| Invulnerability | Granted for 125 ms **only if a dash actually starts**. It **ends early** whenever the dash ends for any reason (wall, jump, recoil, hook, pogo, respawn). |
| Auto-switch | **Preserves.** The sword never triggers or changes auto-swap. |
| Ground vs air | One shared dash charge (`groundDashUsesCharge`). A ground dash spends it, so ground-to-air needs a recharge: 0.9 s on the ground (0.3 s delay + 0.6 s). The recharge clock does not run while airborne. With no charge, the press is a **slash without movement**. |

**Restores (sword rewards).**

- **Airborne hit on an enemy:** restores the dash charge and the air jump, and clamps the sword cooldown to ≤ 100 ms (once per slash).
- **Grounded hit:** hitstop only, no refresh.
- **Deflect:** clamps the sword cooldown to ≤ 100 ms, adds hitstop and reflects the orb at 1.25×. It does **not** refill the dash or air jump (`deflect.test` "no dash charge").

### Pistol / Sniper

| With | Effect |
|---|---|
| Rounds | 1 real round each. Firing **consumes** it on the ground or in the air. Empty fire does nothing: no recoil, no projectile. Reload only on the ground (delay 0.3 s, then 0.7 / 1.0 s). (`weapons.test`) |
| Cooldown | Own cooldown per weapon in `independent` mode. In `shared` mode the last shot blocks every weapon (the original behaviour). |
| Movement | **Interrupts** velocity: the speed along the push is raised to at least the target, never added on top. Perpendicular speed is kept at 25%. Short low-gravity window and wall lock. **Cancels** dash or hook. |
| Jump / double jump | **Preserves** both resources. The recoil clears the variable-jump "jumping" flag, so releasing jump does not cut the recoil. |
| Pogo / airborne hit | Does **not** restore rounds; only the sword and the air jump are restored. |
| Auto-switch | When the selected firearm becomes empty, selection moves to the next *loaded* weapon in the saved order. Fire must be pressed again (`needRepress`), so a held button never auto-fires the new weapon. |

### RPG

| With | Effect |
|---|---|
| Empty air | **No self-push** (artificial air boost removed). The rocket flies on; if it later explodes against terrain or an enemy within the blast radius of the player, *that* explosion pushes. |
| Terrain contact (floor, wall, ceiling) | Push away from the blast, as originally. **Cancels** dash or hook. |
| Enemy contact / expiry | Damages and pushes enemies, but **never moves the player**, even point-blank. Only an explosion caused by terrain contact is eligible to push the player (`weapons.test` "rpg: hitting only an enemy in mid-air does not push the player", "an expiring rocket gives no movement"). |
| Resources | No magazine, cooldown only (0.7 s). Never affects the sword. |

### Machine gun

| With | Effect |
|---|---|
| Rounds | 50; ~30.5 rps; empty in 1.64 s; reload on the ground. |
| Air movement | Continuous per-step thrust **while actually firing**: sideways away from the aim up to 210 × \|aim.x\| px/s. Aiming down blends the fall toward 110 px/s. Aiming up pushes down. It **never lifts**, never acts once empty or after release, and is **suspended during any ability**. |
| Ground | 35% move speed while firing (unchanged). |
| Switching away | Slow fall stops immediately; ammunition count is kept. (`weapons.test`) |

### Hook

| With | Effect |
|---|---|
| Pull | The pull starts when the hook latches. It is an ability, so it **cancels** a running dash. Simply firing the hook, before it latches, does not. |
| Cancelled by | A sword dash (`sword.test` "sword dash cancels a hook pull cleanly") or a firearm recoil. |
| Jump | A jump press **cancels** the pull into a slingshot: vy = min(vy, −290 × 0.8 = −232), measured as −224.5 after that step's gravity. This is unchanged from the original and does **not** consume the air jump. |
| Release | Right-click / pad B drops the hook. After release the hook leaves no state behind (`movement.test`). |

### Hostile orbs (sandbox turrets)

The order of checks is fixed, applied per 2 px substep:

1. **Deflect** if the deflect window is open and the orb is inside the slash arc. It is reflected once, owned by the player and flies 1.25× faster. A second slash cannot deflect it again.
2. **Body**:
   - Invulnerable: the orb passes through and counts as a dodge (evade). It is not reflected.
   - Otherwise: a hit. Counter, flash and shake only; there is no damage or knockback in this training setup.
3. **Terrain**: the orb is destroyed.

A reflected orb that hits a turret stuns it for 1.5 s.

### Hitstop

- **Freezes:** everything.
- **Latched presses:** jump, fire, sword, release, prev / next and slot keys are delivered on the first live step. They are never dropped and never duplicated (`deflect.test` "freeze/latch/cap").
- **No catch-up spike:** hitstop runs *as* fixed steps that do nothing. The 120 Hz accumulator is not paused, so there is nothing to catch up afterwards.

### Respawn / level change / pause menu

- **Respawn** resets the player, the arsenal (rounds, cooldowns), the sword (cooldown, buffer, dash) and hostile orbs. It also clears latched presses and hitstop.
- **Level change** also resets `world.station` (`stability.test` "no leak").
- **Opening or closing the menu** clears the jump buffer, the sword buffer and latched presses, so a press made while paused never fires in the game.
