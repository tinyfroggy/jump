# Designer review guide (M4)

This guide is for a human reviewer. It covers what to open, what to look at, and what is still unverified.

## 1. Launch

```sh
cd playable && node tools/serve.mjs     # http://127.0.0.1:8080/
```

Use a desktop browser. If Node is not installed, run `python3 -m http.server 8080` inside
`playable/`. Opening `index.html` from disk does not work.

**Developer-only view of the competing art directions:** add `?artdir=B` or `?artdir=C` to the
URL to see a concept direction in the engine. A is the default.

## 2. What to review (about 20 minutes)

| Area | Where | Look for |
|---|---|---|
| Home scene | Title screen | Calm motion with no busy flicker. Continue appears only when there is a save. New Run asks for confirmation, with No selected by default. |
| Settings | Title → Settings | Every page is reachable by keyboard, mouse and pad, and Back always works. Values survive a reload. Each "Restore defaults" asks for confirmation. |
| Controls remap | Settings → Controls | Rebind a key. A conflict swaps the two actions. Esc cancels the prompt. Reserved keys are refused. |
| Training Room | Title → Training Room, then pause → Developer tools | Tuning changes apply to this session only. Return to the title, start New Run or Continue, and check that the chapter plays with the approved tuning. |
| Zone identity | Play R01 → R15 | Each zone reads as a different part of the foundry: the Bellows (grey-blue), the Forge (ember), the Slag pits (molten), the Spire (cold iron) and the Heart (crimson). A zone card appears the first time you enter each zone. |
| Readability | All rooms | Hazards, enemies, pickups and projectiles stand out from the background. No decoration looks solid when it is not. |
| Death and retry | Die anywhere | An ember rim appears during the existing fade. Retry timing is unchanged from M3. |
| Completion | Beat the boss | The results panel shows real values only: time, deaths, hits, relics and weapons, plus records once they exist. |
| Accessibility | Settings → Accessibility | Reduce motion, reduce flashes, screen shake 0–10, particles, high contrast and large text. Gameplay is identical whichever you choose. |

The gallery (`gallery/index.html`) compares every room before and after at the same camera
position, with a draggable slider and zoom.

## 3. Still pending human verification

- **Physical controller validation is pending.** Menu navigation, remapping and gameplay on a
  pad were tested only with a mocked Gamepad API, in Node and in the browser. No physical
  controller was used.
- **Listening.** The music and ambience are synthesised. Levels were checked by measurement
  only. Nobody has listened to them in a playtest.
- **Real-play feel.** Every recording is driven by scripted input. None of them is human
  gameplay.
- **Displays.** The layout was checked from renders at 720p and 1080p and at several integer
  scales. It has not been checked on a high-DPI laptop or an ultrawide monitor.

## 4. Questions for the designer

1. Is the ember-gothic palette the right long-term identity, or should one zone (the Spire, say)
   move further away from it?
2. Should zone cards appear on every new run, or only on the first run per save? They currently
   appear on the first entry to each zone in every run, and they never pause play.
3. The Heart zone's runes and throne are deliberately dim. Should they be stronger for the boss
   reveal?
4. Music is a single generated bed per zone, and the boss has no dedicated music. Is a boss
   theme wanted in M5?

See also `HUMAN-CHECKLIST.md` and `CONTROLS.md`.
