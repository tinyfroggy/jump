# 05: Combined Gameplay Evidence

> **All gameplay media here is SCRIPTED INPUT.** Generator scripts press real game keys and move the real mouse in headless Chromium. No clip is human gameplay. Every clip has "SCRIPTED INPUT ·" burnt into its caption bar. Gamepad evidence uses a **mocked** gamepad; **physical controller validation is pending**.

## Configurations validated

Every configuration uses Camera **D** (480×270), HUD **C** and MG **ground**:

| Config | Switching | Evidence |
|---|---|---|
| A | Manual | clips m21-02 and m21-03; HUD set `manual-*`; frame-rate run (hash `60ac3811`); tests |
| B | **Assisted** (default) | clips m21-01, m21-06 and m21-07; HUD set `assisted-*`; frame-rate run (`60ac3811`); browser launch checks |
| C | Sequence (MG `release`) | clips m21-04 and m21-05; HUD set `sequence-*`; frame-rate run (`5f0bd5d1`); reload-persistence check |

## Scripted clips (`media/clips/`)

These were captured at 1440×810 (pixel scale 3) by `tools/capture/capture.mjs` with `CAP_SCENARIOS=./m21-scenarios.js`. Capture steps the game 2 fixed steps (1/120 s) per frame and encodes at 60 fps, so playback is real-time even though capture was slower. Console errors: **0**.

| Clip | Length | Shows | Logged events / stats |
|---|---|---|---|
| `m21-01-defaults-assisted` | 4.7 s | Sandbox launch with the defaults. The pistol is fired and Assisted swaps to the sniper, as HUD C's next box predicted | event "pistol fired -> sniper"; 3 auto switches |
| `m21-02-hud-rapid-switching` | 4.8 s | E/Q pressed rapidly; HUD C updates current + next every press, sword box fixed | 22 manual switches |
| `m21-03-manual` | 3.1 s | Manual: an empty weapon stays selected (no auto switch); next is a dim preview | 0 auto switches, 2.0 s waiting |
| `m21-04-sequence` | 5.2 s | Sequence through the loadout order, with the rule text shown | 5 auto switches |
| `m21-05-sequence-mg-release` | 2.9 s | Sequence MG `release`: hold fire, release, hand over to the RPG with the magazine kept | event "released -> rpg, MG rounds 38" |
| `m21-06-mg-ground-effect` | 4.1 s | Station J: drop off and fire down; the ground cushion near the floor | — |
| `m21-07-tutorial-defaults` | 4.5 s | Fresh-profile tutorial start with Camera D and HUD C | — |
| `m21-08-settings-menu` | 5.2 s | Pause > Weapon switching with the keyboard: move, read the descriptions, choose | — |

The `.mp4` files (about 6 MB in total) are **gitignored** and included only in the review ZIP. The poster `.png` files and `capture-log.json` (input method, events, stats) are committed. To regenerate, with the dev server running:

```sh
PLAYWRIGHT_CORE=<path to playwright-core> CAP_SCENARIOS=./m21-scenarios.js CAP_VIEWPORT=1440x810 \
  node tools/capture/capture.mjs reports/m2.1-final-approval/media/clips
```

## Browser checks (`tools/capture/m21-checks.mjs`): 32 / 32 pass, 0 page errors

These are real page loads in headless Chromium. Profiles were prepared in `localStorage` before load, and input used real keyboard events and a **mocked** gamepad.

| Group | Checks |
|---|---|
| Launch | Fresh profile with no URL → tutorial, D 480×270, HUD C, MG ground, Assisted, MG release; respawn and pause-menu round trip keep these; returning player → sandbox with the same defaults |
| Stations | I, J, K and L each keep D 480×270 and HUD C (screenshots `03-station-*.png`) |
| Levels | Level changes keep the defaults |
| Existing profiles | Legacy OFF → Manual (still Manual after reload, migrated key written); legacy ON → Assisted; saved Sequence → Sequence; corrupt value → Assisted; legacy garbage → Assisted |
| Keyboard menu | Weapon switching opens the selector; choosing SEQUENCE applies and saves; still SEQUENCE after reload |
| Mocked pad menu | Start opens pause; A opens the selector on the current mode; D-pad + A chooses ASSISTED (saved); B closes |
| Session overrides | `?switch=sequence` applies for that session only and the saved MANUAL returns without it; `?cam=A&hud=A&mg=current` still work and are not remembered |
| Resize | 1920×1080 → S4, 1280×720 → S2, 1366×768 → S2, 2560×1440 → S5, 1440×900 → S3, 960×540 → S2, 800×600 → S1; view always 480×270 (`05-resize-*.png`) |

## Screenshots

- `media/checks/01-normal-launch-tutorial.png`, `02-sandbox-launch.png`: normal gameplay, overlays off.
- `media/checks/04-menu-*.png`: pause menu, switching selector, loadout.
- `media/hud-after/<mode>-<state>.png`: 42 normal-gameplay screenshots with the debug overlay off (see 02).

## What this evidence does not cover

- It contains no human play. Feel, readability at speed and the clarity of preview versus promise need the designer's session (06).
- No physical gamepad was tested.
- Rendering was headless Chromium only. Firefox and Safari were not run.
