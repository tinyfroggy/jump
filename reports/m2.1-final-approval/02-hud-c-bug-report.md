# 02: HUD C Bug Report: the next weapon was missing

## Symptoms (designer report)

HUD C was meant to show the current weapon and the next weapon. In play, the next weapon often did not appear. It was also hard to read next to the more prominent sword indicator.

## Reproduction

**Method (programmatic, not the designer's session).** The fbe298b build ran from a detached git worktree in headless Chromium at 1920×1080 (pixel scale 4) with `?level=test&cam=D&hud=C&mg=ground`. The M2.1 approved settings were forced on so that only the HUD code differs.

`tools/capture/hud-c-check.mjs` sets each game state by script and records what the HUD draws: a proxy counts every weapon icon passed to `drawImage`. It then saves a full screenshot and a 4× nearest-neighbor crop of the HUD.

The same script ran against M2.1 (`media/hud-after/`, and `media/hud-after-720p/` at 1280×720, pixel scale 2). The states are 14 per mode, in all three modes:

- RPG, ready and recovering;
- hook;
- pistol, loaded and empty;
- sniper, loaded and empty;
- MG full, partial and empty;
- next weapon empty;
- only one weapon loaded;
- single-weapon loadout;
- reordered loadout.

This reproduces the defect class that was reported. It does not replay the designer's exact moment of play.

### Result: was a next weapon drawn?

States where a next weapon exists (39 of 42; the 3 single-weapon states have none):

| Mode | fbe298b | M2.1 |
|---|---|---|
| Manual | **0 / 13** | 13 / 13 |
| Assisted | **8 / 13** (missing: RPG ready, RPG recovering, hook, one loaded, reordered starting on RPG) | 13 / 13 |
| Sequence | 13 / 13 | 13 / 13 |
| **Total** | **21 / 39** | **39 / 39** |

Raw data: `media/hud-before/hud-c-check.json` and `media/hud-after/hud-c-check.json`.

## Root cause

In fbe298b `js/ui/hud.js` → `drawCompact()`, the next box was drawn only if `predictNext()` returned a weapon. `predictNext()` (`js/weapons/arsenal.js`) answered a different question: *"what will the game switch to automatically?"*

```js
if (a.sequence) return { kind: 'sequence', weapon: next, ... };
if (!a.autoSwap) return { kind: 'manual', weapon: null };   // Manual: never a next weapon
if (!w.rounds)   return { kind: 'never',  weapon: null };   // RPG / hook: never a next weapon
const i = autoSwapTarget(world);
return i < 0 ? { kind: 'none', weapon: null } : { kind: 'ifEmpty', weapon: a.slots[i] };
```

The HUD comment said so: `// manual: nothing is predicted, nothing is drawn.` With the RPG or hook selected in Assisted, it drew `›×` and "NO AUTO-SWAP" instead. The RPG is the first weapon of the default loadout, so the defect showed at every spawn. HUD C therefore displayed a next weapon only when an automatic switch was already pending. The milestone brief asked us to check for exactly this.

### Presentation problems (secondary)

| Problem | fbe298b |
|---|---|
| Size and scale | The next icon was 8 game px for 12 px art (`NEXT_ICON = 8`). At pixel scale 4 that is 32 screen px, a **non-integer 2.67×** scale, so the art was resampled and blurry. |
| Contrast | Dark border on a dark panel. Alpha 0.7 for an auto-swap target and 0.35 for an empty weapon. |
| Arrow | A text glyph `›` drawn at font size, hard to see. |
| Hierarchy | The sword box was larger and brighter than the next box, so the eye went to the sword first. |

## Changes (M2.1)

**`predictNext()` now answers "what is next?" in every mode.** It says whether the switch will happen by itself (`auto`), whether the next weapon is ready, and whether it is empty:

| Mode | Kind | What is shown | Text |
|---|---|---|---|
| Manual | `cycle` | Dim preview of what Next (E / RB / wheel) selects | — (no false promise) |
| Assisted, current can run empty | `ifEmpty` (auto) | The real auto-swap target, bright border | NEXT IF EMPTY |
| Assisted, RPG / hook / no target | `order` / `none` | Dim preview of the next slot | — (no false promise) |
| Sequence | `sequence` (auto) | The actual next slot, bright border | NEXT AFTER SHOT / NEXT ON RELEASE / NEXT WHEN EMPTY / NEXT HOOK DONE |
| Any, single weapon | `single` | Nothing; the slot stays an empty gap so the sword does not move | — |

Rules (all covered by `tests/approval.test.mjs`):

- The next weapon is never the current weapon and never the sword.
- An empty next weapon is drawn at half alpha with its red reload bar.
- In Sequence, an empty next weapon also gets "NEXT RELOADS ON LANDING", because Sequence cannot skip it. This note was kept from M2: an intermediate M2.1 build dropped it, and the before/after sheets caught that before delivery.

**Drawing (`js/ui/hud.js`, HUD B and C only; HUD A untouched):**

- **Current weapon:** a 28 px box with a 12 px icon (48 screen px at 4×) and the accent border. The ready bar and MG magazine bar are unchanged.
- **Next weapon:** the icon is drawn at an **integer** scale, `S-1` for pixel scale ≥ 3, so it is 36 px at 4×, 24 px at 3× and 48 px at 5×. Below that it uses scale `S`. It has its own ready bar. The border is bright when the switch is automatic and dim for a preview.
- **Arrow:** a pixel chevron, accent-coloured when automatic and dim for a preview.
- **Sword:** stays a separate box after the reserved next slot, unchanged.

## Before / after evidence

- `media/compare/hud-before-after-1.png` and `-2.png`: 10 states, fbe298b on the left and M2.1 on the right, 4× nearest-neighbor crops at 1920×1080. The states are:
  - manual pistol;
  - manual MG partial;
  - assisted RPG;
  - assisted hook;
  - assisted pistol;
  - assisted one loaded;
  - sequence MG partial;
  - sequence next empty;
  - manual reordered;
  - sequence reordered.
- `media/hud-before/` and `media/hud-after/`: for each mode and state, `<mode>-<state>.png` is the full 1920×1080 gameplay screenshot and `<mode>-<state>-hud.png` is the 4× nearest-neighbor HUD crop. The debug overlay is off; these are normal gameplay views.
- `media/hud-after-720p/`: the same set at 1280×720 (pixel scale 2).
- In-motion views: clips `m21-02` (rapid switching), `m21-03` (manual), `m21-04` (sequence) and `m21-05` (sequence MG release) in `media/clips/`. These are scripted input.

The required screenshot cases map to these files:

| Required | Files (`media/hud-after/`) |
|---|---|
| Manual | `manual-*.png` |
| Assisted | `assisted-*.png` |
| Sequence | `sequence-*.png` |
| Reordered loadout | `*-reordered*.png` |
| Partial MG | `*-mg-partial*.png` |
| Unavailable weapon | `*-pistol-empty*`, `*-sniper-empty*`, `*-mg-empty*`, `*-next-empty*`, `*-one-loaded*` |
| Normal gameplay, overlays off | every full `<mode>-<state>.png`; also `media/checks/01-normal-launch-tutorial.png` and `02-sandbox-launch.png` |

## Verification

| Check | Result |
|---|---|
| Browser render, 1080p | 42 states, every expected icon present and 0 page errors. Each crop was viewed by eye; it was not judged by test status alone. |
| Browser render, 720p | Same 42 states, 0 page errors |
| Node render tests (`tests/approval.test.mjs`) | Every mode × weapon × pixel scale 1–5: two icons, next ≠ current, one sword, next smaller at S ≥ 3, integer art scale, left-to-right order current → next → sword. Also the cases above plus rapid switching, mode change, active hook, respawn, level change and station jump. |
| Scripted clips | `m21-02` holds the HUD through rapid E/Q switching; all clips have 0 console errors |

## Remaining limits

- At pixel scale ≤ 2 (windows below about 1440×810), the next icon uses the same art scale as the current one. Hierarchy comes from the larger current box and its accent border (see `media/hud-after-720p/`). A smaller integer scale does not exist at scale 1, and at scale 2 it would be the unreadable 1× art.
- Manual and the Assisted RPG/hook state show a *preview*, not a promise. The only cue is the dim border and arrow; no text is shown, on purpose, to avoid a false auto-switch promise. The designer should confirm this reads clearly in play (guide 06, step 3).
