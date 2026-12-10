# 03: Settings and Save Migration

## Changing the switching mode (player)

**Pause > Weapon switching.** Open pause with Esc / Tab / Start. The item shows the current mode, e.g. `Weapon switching  ASSISTED`. Selecting it opens a selector that lists MANUAL, ASSISTED and SEQUENCE, marks the current one "(current)", and describes the highlighted mode in a box below.

| Mode | Description shown in game |
|---|---|
| MANUAL | You choose when to switch weapons. |
| ASSISTED (default) | Switches automatically when a weapon runs empty. You can still switch at any time. |
| SEQUENCE | Weapons advance automatically in your loadout order. Set the order under Loadout. |

| Input | Move | Choose (applies and saves) | Cancel |
|---|---|---|---|
| Keyboard | W/S or ↑/↓ | Enter / Space | Esc / Backspace |
| Mouse | hover | click | Esc |
| Gamepad | D-pad or left stick | A | B (Start closes the menu) |

After choosing, the menu returns to the main pause list with the cursor on "Weapon switching". The change applies immediately, also during play (see "Mode change during play").

In fbe298b, this item cycled modes in place, and Sequence was a session-only experiment that was never saved.

## Storage keys (`localStorage`)

| Key | Values | Role |
|---|---|---|
| `jump.switchMode` | `manual` / `assisted` / `sequence` | **New.** The saved player choice. |
| `jump.autoSwap` | `'0'` / `'1'` | Legacy M1/M2 boolean. Read for migration. It is still written for Manual/Assisted so an older build keeps working; Sequence leaves it alone. |
| `jump.loadout` | JSON array | Loadout order, unchanged. Sequence uses it as the order of use. |

## Load and migration rules (`loadSwitchMode()` in `js/weapons/arsenal.js`)

| Stored state | Result | Writes |
|---|---|---|
| `jump.switchMode` is a valid mode | that mode | — |
| New player (nothing stored) | **Assisted** (`DEFAULTS.switching`) | — |
| Legacy `jump.autoSwap = '0'` (auto-swap was OFF) | **Manual** | `jump.switchMode = manual` |
| Legacy `jump.autoSwap = '1'` (ON) | **Assisted** | `jump.switchMode = assisted` |
| Legacy garbage (`'yes'`, `'2'`, `'true'`, `''`) | Assisted | — |
| Corrupt `jump.switchMode` (`{"oops":1}`, `'sequence '`, …) with no legacy key | Assisted | — (the bad value stays and is ignored on every load) |
| `localStorage` throws (blocked or private storage) | Assisted | nothing; saving also fails silently |

A legacy profile is **never migrated into Sequence**. A valid `jump.switchMode` always wins over the legacy key.

In fbe298b, a missing `jump.autoSwap` already meant ON. A player who never touched the setting therefore stays on Assisted.

## Configuration precedence

**built-in defaults < saved player setting < URL parameter < dev key**

| Setting | Default (`DEFAULTS` in `js/config.js`) | Saved? | URL (session only) | Dev key (debug overlay `` ` `` open; session only) |
|---|---|---|---|---|
| Camera | `D` | no | `?cam=A…E` | V cycles A–E |
| HUD | `C` | no | `?hud=A/B/C` | U cycles A–C |
| MG air mode | `ground` | no | `?mg=current/support/ground` | N cycles |
| Sequence MG rule | `release` | no | `?mgseq=release/empty` | — |
| Weapon switching | `assisted` | **yes**, `jump.switchMode` | `?switch=manual/assisted/sequence` | O cycles (toast: "this session, not saved") |

- Camera, HUD, MG air mode and the MG rule are approved design decisions, not player settings. Only URL and dev overrides change them, and nothing saves them.
- `?switch=` and the O key use `setSwitchMode(…, {save:false})`. They change the session and never write storage, so the player's saved choice returns on the next launch without the parameter. Browser check: saved MANUAL, then `?switch=sequence` gives SEQUENCE with storage still `manual`, then a launch without the parameter gives MANUAL.
- Choosing a mode in the pause menu saves it and clears any session override.
- `?level=` selects the start level; it is not a setting. Without it, a fresh profile starts in the tutorial and a returning player (`jump.tutorialDone`) starts in the sandbox, as before.

## Mode change during play

`setSwitchMode()` changes only the two mode flags. It drops a pending auto-swap and resets a half-armed Sequence step so nothing stale fires later. Ammunition, cooldowns, the loadout order, the selected weapon, the sword, the hook and player movement are untouched. Tests check this: the player/arsenal snapshot is unchanged and an active hook survives the change.

Special case: holding MG fire in Sequence with the `release` rule, then changing mode, hands over correctly on release. The MG keeps its remaining rounds.

## Verification

| Check | Where |
|---|---|
| Persistence of all 3 modes, migration table, corrupt values, throwing storage, session override not saved | `tests/approval.test.mjs`, `tests/switching.test.mjs` |
| Menu selector with keyboard and **mocked** gamepad (real `Input` class, fake `navigator.getGamepads()`) | `tests/approval.test.mjs`; browser checks `keyboard:*`, `mocked pad:*` in `media/checks/m21-checks.json` |
| Real browser: legacy OFF/ON, saved sequence, corrupt and garbage profiles, reload persistence, `?switch` session-only, dev URL overrides not remembered | `media/checks/m21-checks.json` (32/32) |
| Screenshots | `media/checks/04-menu-main.png`, `04-menu-switching-selector.png`, `04-menu-loadout.png`, `04-after-reload-sequence-hud.png` |

**Physical gamepad: pending.** No physical controller was available. The pad path is tested only with a mocked gamepad.
