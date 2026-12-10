# 08 — Visual Evidence

## How the recordings were made

- **Real recordings of the real game.** The recordings are not mock-ups, and nothing was edited.
- **Rendering.** Each recording is the actual game (`index.html` and `js/`) running in headless Chromium through Playwright, rendered by the game's own renderer at 1152×648 (3× pixel scale).
- **Input.** Inputs enter through the game's real input object (`JUMP.input`): the same key and mouse path a player uses. They are scripted step by step by `tools/capture/scenarios.js`.
- **Speed.** **Real gameplay speed at 60 fps.** The page runs in manual mode: each video frame advances exactly 2 fixed 1/120 s steps. That way the headless renderer's own speed cannot speed up or slow down the result. Frames are encoded with ffmpeg (H.264, CRF 18, 60 fps).
- **Overlay.** A caption bar at the bottom (the scenario title plus a caption for the current action) is drawn by the capture driver, not by the game.
- **Not included.** **No audio.** These are not screen captures of a human playing.
- **Cross-check.** Every scenario was also run headless in Node (`node tools/capture/trace.mjs`). The browser event log ([`media/capture-log.json`](media/capture-log.json)) matches the Node traces ([`data/scenario-traces.json`](data/scenario-traces.json)) event for event. One difference: scenario 04 reports 2 reflected hits in the browser vs 1 in Node, only because the browser keeps recording 30 extra frames after the script ends.
- **Real-time check.** A separate real-time sample of the normal RAF loop measured **60.1 fps**, with **0 console errors or warnings**.
- **To reproduce:**

  ```sh
  npm start
  PLAYWRIGHT_CORE=/path/to/playwright-core node tools/capture/capture.mjs          # all
  PLAYWRIGHT_CORE=... node tools/capture/capture.mjs reports/jump-movement-evolution/media 04-deflection   # one
  ```

## Showcase reel

[`media/00-showcase-reel.mp4`](media/00-showcase-reel.mp4) contains all 11 demonstrations back to back (~48 s).

## The 11 demonstrations (BIT-TASKS 7.3)

| # | Recording | Station | What happens (scripted events, in order) | Length |
|---|---|---|---|---|
| 1 | [01-sword-independent.mp4](media/01-sword-independent.mp4) | A | The **RPG stays selected**. Shift → ground dash left; RPG floor blast; Shift → air dash. The weapon slot never changes. | 2.7 s |
| 2 | [02-ground-to-air-dash.mp4](media/02-ground-to-air-dash.mp4) | E | Ground dash up-diagonal (−55°) → jump at the top of the dash → lands on a ledge. Then jump + up dash (−80°) onto a 7-tile ledge. | 3.2 s |
| 3 | [03-sword-combos.mp4](media/03-sword-combos.mp4) | E | Jump → double jump → forward dash across the gap; then jump + up-diagonal dash onto a ledge. | 4.7 s |
| 4 | [04-deflection.mp4](media/04-deflection.mp4) | G | **Failure first:** two slashes facing away → the orb hits (red flash, hit counter). **Then success:** two slashes toward the orbs → **2 deflects**, the orbs fly back faster and stun the turret. | 6.4 s |
| 5 | [05-pogo-chain.mp4](media/05-pogo-chain.mp4) | F | Holding right, **7 consecutive pogos** off 7 dummies (each refreshes the dash and double jump), then a refreshed jump + dash onto the far ledge. | 6.4 s |
| 6 | [06-pistol-vs-sniper.mp4](media/06-pistol-vs-sniper.mp4) | B | Same 26-tile gap: pistol + double jump **falls into the pit**; sniper + double jump **clears it**. | 6.4 s |
| 7 | [07-rpg-environment.mp4](media/07-rpg-environment.mp4) | C | Floor blast launches onto the high platform. Then a shot from the high ledge into **open air gives no push**; the push only comes when the rocket lands near the player. | 4.0 s |
| 8 | [08-mg-controlled-fall.mp4](media/08-mg-controlled-fall.mp4) | D | Step off the high spawn holding fire aimed down / sideways: a slow, steerable glide that never rises; lands far right. | 4.0 s |
| 9 | [09-manual-switch.mp4](media/09-manual-switch.mp4) | B | In one jump: **RPG → pistol → sniper**, each fired the moment it is selected (independent cooldowns), landing past the pit edge. | 2.0 s |
| 10 | [10-auto-switch.mp4](media/10-auto-switch.mp4) | B | Pistol fired → empty → **auto-swap to the sniper** → a new press fires the sniper. | 3.9 s |
| 11 | [11-combined.mp4](media/11-combined.mp4) | H | Pistol jump → **mid-air dummy hit (refresh)** → double jump across the 18-tile pit; then a 10-tile wall via jump + double + up dash. | 4.6 s |

Every scenario's outcome is also asserted by an automated test in `tests/levels.test.mjs` (stations A–H) and `tests/sword.test.mjs` / `tests/deflect.test.mjs` / `tests/arsenal.test.mjs`.

### Stills (frame 45 of each)

| | | |
|---|---|---|
| ![01](media/01-sword-independent.png) | ![02](media/02-ground-to-air-dash.png) | ![03](media/03-sword-combos.png) |
| ![04](media/04-deflection.png) | ![05](media/05-pogo-chain.png) | ![06](media/06-pistol-vs-sniper.png) |
| ![07](media/07-rpg-environment.png) | ![08](media/08-mg-controlled-fall.png) | ![09](media/09-manual-switch.png) |
| ![10](media/10-auto-switch.png) | ![11](media/11-combined.png) | |

## UI screenshots

| Screenshot | Shows |
|---|---|
| [ui-hud-cooldowns.png](media/ui-hud-cooldowns.png) | Weapon slots, each with its own cooldown or reload bar, and the separate sword indicator (cooldown bar + dash pip) |
| [ui-debug-overlay.png](media/ui-debug-overlay.png) | The diagnostics overlay with per-weapon ammo and cooldown, sword timers and counters, placed below the toast |
| [ui-pause-menu.png](media/ui-pause-menu.png) | Pause menu: Go to station, auto-swap toggle, loadout |
| [ui-station-menu.png](media/ui-station-menu.png) | Station list A–H |
| [ui-station-toast.png](media/ui-station-toast.png) | Arrival toast after a station jump |
| [ui-hud-help-768x432.png](media/ui-hud-help-768x432.png) / [ui-hud-help-1920x1080.png](media/ui-hud-help-1920x1080.png) | The controls help at a small and a large window, wrapped with no overflow (this was a bug before the fix in `3208579`) |

## Comparison material

- **Before/after numbers:** [04](04-movement-benchmark.md), raw data in [`data/`](data/).
- **Pistol vs sniper, RPG empty air vs surface, success vs failed deflection:** shown side by side *within* recordings 06, 07 and 04.
- **Original build:** there is no video of it, because the old build has no sniper, sword ability or turrets to show the same routes. Its behaviour is captured numerically in [`data/baseline.json`](data/baseline.json).

## What still needs human eyes

Recordings show that the mechanics work and how they look. They do not show how they *feel* with a human's reaction time, a real display, audio, or a gamepad. See [06](06-test-report.md), "Manual validation still required".
