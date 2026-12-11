# Controls (M4)

The default bindings are unchanged from M3. Every key and button can be rebound under **Settings → Controls**. A conflict swaps the two actions, Esc cancels, and Esc, Tab, Enter, ` (backquote) and the number keys 1–9 are reserved; pad Start and Back are reserved.

Press **H** (pad: **Back**) in game to show the controls overlay.

## Keyboard and mouse

| Action | Keys |
|---|---|
| Move | A / D, or ← / → |
| Jump (press again in the air for the double jump) | Space, W or ↑ |
| Sword (hold a direction to aim; strike down in the air to pogo) | Shift |
| Aim | mouse |
| Fire the current weapon | left mouse button, F or J |
| Release the hook | right mouse button |
| Previous / next weapon | Q / E |
| Pick a weapon directly | 1–9 (only weapons you own) |
| Restart from checkpoint (keeps current hearts) | R |
| Controls help | H |
| Pause menu | Esc or Tab |
| Menus: move / confirm / back | arrows or W/S, Enter or Space, Esc or Backspace |
| Menus: change a value | ← / → (or click) |

## Gamepad (standard mapping)

| Action | Button |
|---|---|
| Move | left stick or d-pad |
| Jump | A |
| Sword | LT |
| Fire | RT or X |
| Release the hook | B |
| Previous / next weapon | LB / RB (Y also selects the next weapon) |
| Help | Back |
| Pause menu | Start |
| Menus: move / change / confirm / back | d-pad or left stick / left-right / A / B |

> **Physical controller validation is pending.** All gamepad behaviour was tested with mocked Gamepad API input in Node and in the browser. No physical controller was used for this build.

## Weapon switching modes

Change these under *Settings → Gameplay* or *Weapon switching* in the pause menu.

| Mode | Behaviour |
|---|---|
| **Assisted** (default) | You choose the weapon. When it is empty or cooling down, firing falls through to the next ready weapon. |
| Manual | Firing uses only the selected weapon. Switching is entirely up to you. |
| Sequence | Each shot advances to the next weapon in a fixed order. |

Only weapons you have collected appear in the cycle. The sword is always available, from the first room.

## Developer tools (not part of normal play)

The debug overlay opens with **`** (backquote) or `?debug`. Its keys stay inactive until the overlay is open. Any developer key that changes play (refill, turrets, mode overrides) flags the run as `dev`, and dev runs never set records. Developer room entry (`?trial=continue&room=r07`) never writes to the player save.
