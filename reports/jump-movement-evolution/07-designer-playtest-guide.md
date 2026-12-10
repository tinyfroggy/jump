# 07 — Designer Playtest Guide

## Launch

```sh
cd jump
npm start                      # serves http://127.0.0.1:8080 (PORT=xxxx to change)
```

Open one of these in a browser (Chrome or Firefox):

| URL | What it does |
|---|---|
| `http://127.0.0.1:8080/?level=test` | Sandbox directly |
| `http://127.0.0.1:8080/?level=test&debug` | Sandbox with the diagnostics overlay open |
| `http://127.0.0.1:8080/?level=tutorial` | Tutorial |

Without `?level`, the game starts in the tutorial until you finish it once, and afterwards in the sandbox.

## Controls

| Action | Keyboard / mouse | Gamepad |
|---|---|---|
| Move | A / D (or arrows) | left stick / d-pad |
| Jump (hold for height) | Space / W | A |
| Aim | mouse | right stick |
| Fire selected weapon | left click / F / J | RT / X |
| **Sword (slash + dash toward the aim)** | **Shift** | **LT** |
| Hook / weapon release | right click | B |
| Select weapon | 1–5, Q / E, mouse wheel | LB / RB |
| Reset to station or checkpoint | R | — |
| Pause menu | Esc / Tab | Start |
| Controls help | H | Select |

The default slot order is **1 RPG · 2 Hook · 3 Pistol · 4 Sniper · 5 Machine gun**. Change it in Pause → Loadout; it is saved.

## Stations

- **Pause → "Go to station"** lists A–H. Pick one to teleport there. R then resets you to that station with everything refilled.
- With the debug overlay open, **`[` / `]`** jump to the previous / next station.

| Station | What to try | Expected |
|---|---|---|
| **A · Pistol precision** | 9-tile gap; 7-tile ledge; a side ledge 4 higher | Double jump alone falls short (7.7 tiles). Jump + pistol makes it. One shot per landing. |
| **B · Sniper distance** | 26-tile gap with distance posts every 6 tiles; a 7-tile block | Pistol + double jump falls short (~19.5). Sniper + double jump clears it (~37). The sniper *cannot* climb the block; the pistol can. |
| **C · RPG surfaces** | Floor blast onto the high platform; wall blast; a shaft; firing from a ledge into open air | Floor, wall and ceiling blasts push. A rocket into empty air does **not**. A rocket that lands near you does. |
| **D · Machine gun air control** | Spawn high; hold fire aimed down | Fall slows to ~110 px/s. Aim down-left / down-right to drift. Never lifts. Stops when empty (~1.6 s). |
| **E · Sword directions** | Gap and ledges | Ground dash sideways and up-diagonal; jump + forward dash across; dash up-diagonal onto a ledge. |
| **F · Pogo chain** | Seven dummies over a pit | Hold right; down-slash each dummy (aim below you + Shift) to bounce. Each hit refreshes the dash and double jump. |
| **G · Deflection** | Two turrets firing slow orbs (telegraph flash first) | Slash *toward* the orb just before it reaches you → it flies back faster and stuns the turret. Slashing away or too early → you get hit (red flash, counter). Works with no dash charge too. |
| **H · Combined** | 18-tile pit, a dummy mid-air, a tall ledge, no set route | Pistol jump → hit the dummy mid-air (refresh) → double jump across; then find your own way up. |

## Diagnostics

Press **`` ` ``** (backquote), or open the page with `?debug`. The overlay shows:

- velocity and |v|, movement state, grounded, air jumps;
- selected weapon and cooldown mode;
- per weapon: ammo and its own remaining cooldown;
- sword: cooldown, dash charge, buffer, momentum mode;
- slash age, deflect window remaining, invulnerability remaining;
- hitstop, turrets on/off, counters (hits, deflects, evades, pogos);
- a trail of the player's path, with dash segments marked.

**Dev keys** (they only work while the overlay is open):

| Key | Effect |
|---|---|
| `B` | Hitboxes |
| `G` | Refill ammo, dash and cooldowns |
| `T` | Turrets on/off |
| `Y` | Reset targets and counters |
| **`C`** | **Cooldown mode: independent ↔ shared** |
| **`M`** | **Dash momentum: aware ↔ fixed** |
| `[` `]` | Previous / next station |

## Changing tuning live

All new values are in `js/tuning.js`. Edit the file and reload, or change them live from the browser console:

```js
JUMP.tuning.SWORD.dashSpeed = 480          // dash speed (px/s)
JUMP.tuning.SWORD.cooldown = 0.3           // sword cooldown (s)
JUMP.tuning.SWORD.deflectWindow = 0.05     // tighter deflection (see 09 Q1)
JUMP.tuning.SWORD.groundDashUsesCharge = false  // free ground dash (09 Q2)
JUMP.tuning.SNIPER.recoilX = 600           // sniper horizontal push
JUMP.tuning.MACHINEGUN.airMaxPush = 300    // more MG drift (09 Q4)
JUMP.tuning.HITSTOP.hit = 0.04
JUMP.refill()                              // refill after changing ammo values
```

- Live changes last until you reload the page.
- Base movement (run, jump, gravity) is `JUMP.MOVE`, from `js/config.js`, unchanged.
- [03](03-tuning-reference.md) lists every value with its original and the reason for any change.

## The cooldown experiment

1. Go to **station B**, or anywhere with room, and open the overlay (`` ` ``).
2. In **independent** mode (default): fire the RPG (1), immediately press 3 and fire the pistol. It fires at once. The RPG slot bar keeps counting its own cooldown.
3. Press **`C`** → **shared** (the original): repeat. The pistol waits for the RPG cooldown (~0.7 s).
4. Also compare pistol → sniper in the air (0 vs ~0.28 s), and the auto-swap moment after the pistol empties (0 vs the 150 ms clamp).

Measured numbers are in [04](04-movement-benchmark.md) under "Experiment toggles".

## Combos to reproduce

Each one is also a recording in `media/` ([08](08-visual-evidence.md)).

- **Ground → air dash** (E): aim up-right ~55°, Shift; at the top of the dash press jump (it uses the double jump).
- **Jump + dash gap** (E): run, jump, double jump, aim forward, Shift.
- **Pogo chain** (F): hold right, aim straight down, tap Shift each time you are above a dummy.
- **Pistol + double jump + sword** (H or A): jump, pistol aimed back-down (~160°), double jump at the apex, then dash forward.
- **Sniper long jump** (B): run, jump, sniper aimed back (~170°), double jump late. Then try a forward Shift dash right after the shot: in **aware** mode it keeps the sniper speed (39.9 tiles total); press `M` for **fixed** and feel it brake.
- **Three weapons in one jump** (B): jump, then fire the RPG down-back, the pistol and the sniper in sequence. Switching is instant and each weapon has its own cooldown.
- **MG glide** (D): step off the high spawn holding fire aimed down-right; land far right.
- **Auto-swap** (B): pistol shot in the air; the sniper is selected automatically; release fire and press again to shoot it.

## What to pay attention to

1. **Sword responsiveness.** Does Shift feel instant from any weapon? Is 0.4 s between dashes right, or does it break the flow?
2. **Dash length and the shared charge.** Is one ground-or-air dash per landing enough? Try `groundDashUsesCharge = false` ([09 Q2](09-open-design-questions.md)).
3. **Deflection.** Is the timing readable and fair? Is the failure obvious (red flash, counter)? Is it too easy at 150 px/s ([09 Q1](09-open-design-questions.md))?
4. **Pogo.** Does the bounce height (−320) and the refresh flash make chaining feel earned?
5. **Pistol vs sniper.** Does the sniper clearly read as "far, flat" and the pistol as "versatile, up"?
6. **RPG.** Do you miss the empty-air boost? Are surface blasts discoverable?
7. **Machine gun.** Is the 1.6 s magazine short enough to feel like a resource? Is the drift too weak ([09 Q4](09-open-design-questions.md))?
8. **Cooldown model.** Independent vs shared. Which one makes weapon chains feel better, and does independent make anything too strong?
9. **HUD.** Can you read, without looking away from the action, which weapon is empty, reloading or cooling down, and whether the sword dash is ready?
10. **Hitstop.** 25–50 ms freezes. Punchy, or interruptive?
