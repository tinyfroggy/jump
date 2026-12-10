# 01: Executive Summary

## Outcome

The approved M2 options are now the normal game:

- Camera D;
- HUD C;
- MG `ground`;
- Assisted switching;
- Sequence MG `release`.

Manual, Assisted and Sequence can all be chosen and are saved from a new **Pause > Weapon switching** selector. The selector works with the keyboard, the mouse and a pad.

The HUD C next-weapon defect was reproduced against fbe298b, its root cause found and fixed. The fix is verified visually in all three switching modes.

Movement, sword, controller and aim constants are byte-identical to fbe298b, and the tests check this. Every measured or benchmarked number matches fbe298b except the MG open-air slow fall. That change is the intended effect of making `ground` the default (see 04).

## What was wrong with HUD C

The fbe298b HUD C drew the "next weapon" box **only when the game was about to switch automatically**:

| Mode | Next weapon shown? |
|---|---|
| Manual | Never |
| Assisted | Not shown with the RPG or hook selected (the RPG is the default first weapon), nor when no other weapon was loaded. In those cases the HUD drew "›× NO AUTO-SWAP". |
| Sequence | Shown in every state except a single-weapon loadout |

The next box also had weak contrast: a 32 px icon, a non-integer 2.67× pixel scale, a dark border and 0.35 alpha. The sword box sat beside it and drew the eye first. Across the 39 states that have a next weapon, fbe298b showed none in **18**; M2.1 shows one in **all 39**. Details are in 02.

## Changes

| Area | Change |
|---|---|
| HUD C (`js/ui/hud.js`) | Next weapon is always shown. **Manual:** a dim preview of what E/next selects. **Assisted:** the auto-swap target ("NEXT IF EMPTY") when one exists, otherwise a preview. **Sequence:** the actual next weapon plus its rule, e.g. "NEXT ON RELEASE". The icon is crisp at an integer scale (36 px at 4×), with a pixel chevron. An empty next is drawn at half alpha. With a single weapon, the next slot stays an empty gap so the sword never moves. The sword indicator stays separate. HUD A is untouched. |
| Defaults (`js/config.js`, `js/tuning.js`) | One `DEFAULTS` object: camera D, HUD C, MG ground, switching assisted, sequence MG release. |
| Switching (`js/weapons/arsenal.js`, `js/ui/menu.js`, `js/main.js`, `js/game.js`) | All three modes are saved in `jump.switchMode`. The legacy `jump.autoSwap` migrates (off → Manual, on → Assisted, never Sequence). Corrupt values and blocked storage fall back to Assisted. Dev key O and `?switch=` apply for the session only. The menu item opens a selector with a description of each mode. |
| Test room signs | Station J/K texts now say which mode is the default. |
| Tests | 6 old default-asserting tests now pin their baseline explicitly and also cover the new default (reasons in 04). New `tests/approval.test.mjs` adds 17 tests. |
| Tools | `tools/capture/hud-c-check.mjs`, `m21-checks.mjs` and `m21-scenarios.js`. `capture.mjs` and `browser-driver.js` are extended. |

## Results

| Check | Result |
|---|---|
| `npm test` | **203 / 203 pass** (184 before) |
| Browser checks (`m21-checks.mjs`) | **32 / 32 pass**, 0 page errors |
| HUD C render check | 42 states × 3 modes × 1080p and 720p, 0 page errors, visually inspected |
| Frame-rate independence | Native, 30, 60 and 144 Hz and jittered frames give identical trajectory hashes in all three modes |
| measure / bench vs fbe298b | Identical except the MG open-air fall (intended); with `?mg=current` it is identical |

## Limitations

- **Physical controller validation is pending.** The pad checks use a mocked gamepad driving the real input code.
- The HUD defect was reproduced programmatically, not from the designer's session.
- At pixel scale ≤ 2 (e.g. a 1280×720 window) the next icon uses the same art scale as the current one. Hierarchy then comes from box size and border colour.
- `ground` lowers the open-air MG settle speed from 110 to 80 px/s. This is part of the approved ground mode (`ground` = `support` + proximity effect, as in M2).
- There is no fullscreen feature. Windows smaller than 480×270 CSS px crop at scale 1.
- An unreadable saved switching value is ignored on every load. It is not erased.
- Clips are scripted input, not human gameplay.

## Readiness

Ready for the designer's hands-on verification with guide 06. Nothing is merged or pushed.
