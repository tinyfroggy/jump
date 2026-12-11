# Menu, settings and UI tests

| Suite | Where | Result |
|---|---|---|
| M4 unit tests | `tests/m4.test.mjs` (23 tests) and `tests/m4-pad.test.mjs` (3 tests, mocked gamepad) | PASS (part of `npm test`: 246/246) |
| M4 browser checks | `tools/m4/browser-m4.mjs`, log `browser-m4.txt` | 10/10 PASS |
| Browser smoke test (M3 suite, updated for the M4 title) | `tools/chapter/browser-smoke.mjs`, log `../gameplay-regressions/browser/browser-smoke.txt` | 19/19 PASS |
| Scripted menu walkthroughs on video | `media/menus/*.mp4` (`tools/m4/capture-ui.mjs`) | 6 clips, 0 page errors |

## What is covered

### Title
- Continue appears only with a valid save.
- A fresh profile starts on New Run. There is no Quit row, because this is a browser game.
- New Run with an existing save asks for confirmation and defaults to No; cancelling keeps the
  save.
- The title cannot be dismissed with back or menu.

### Navigation
- The cursor skips inert rows, wraps from top to bottom and back, and the back stack works across
  nested pages.
- Credits opens with the cursor on Back.
- Controller-style navigation was tested with a mocked gamepad (D-pad, left stick, A, B, Start).
  **Physical controller validation is pending:** no physical controller was used for this build.

### Settings
- **Video:** fullscreen, background detail, parallax, vignette, frame counter.
- **Audio:** master, music, sound effects and ambience volume, plus mute.
- **Gameplay:** weapon switching and weapon order (loadout).
- **Controls:** rebinding.
- **Accessibility:** reduce motion, reduce flashes, screen shake, particles, high contrast,
  large text.
- Values persist across a reload, and each group can be restored to defaults.
- A corrupt settings record falls back to defaults without errors.

### Remapping
- Conflicting bindings swap.
- Reserved keys are refused: Esc, Tab, Enter, backquote and 1–9, plus pad Start and Back.
- Escape cancels a rebind.
- Saved bindings round-trip; invalid saved bindings are ignored.

### Pause menu
- The pause menu freezes the simulation and never fires or dashes.
- Developer tools appear only in the Training Room, and the Training Room is not offered inside
  itself.

### Training Room and developer tools
- Both open without chapter state.
- Developer tuning changes apply only inside the room, are never persisted, and are reset on
  leaving.
- Nothing is written to save, records, analytics or settings.

### Isolation
- Opening and navigating any menu leaves the world untouched.
- Settings drive presentation only.
- Analytics are untouched by menus, settings and rendering.

### Rendering
- The chapter and title render without errors with reduced effects, high contrast and large text.
- The HUD overlays (zone card, banners, death rim, results) draw without errors.

## Visual review of the menus

See [VISUAL-REVIEW.md](../visual-review/VISUAL-REVIEW.md). An independent AI reviewer found 14 UI
defects, and all 14 got a fix. A separate confirmation review on the final evidence judged:
- 13 fixed and 1 improved (U4: in-game panels still sit at different heights);
- the U14 NEW tag as too small, which a second pass then enlarged.

It also found two new menu issues, both since fixed:
- "Left / Right: change" was shown on pages with nothing to change;
- a hint box touched the bell popup.

No human has reviewed the menus yet.
