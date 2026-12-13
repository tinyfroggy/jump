# Known limitations and gaps

## Playtesting
- **No human playthrough.** Difficulty has only been checked by scripted bots and the reachability
  analyser. The challenge rooms are tuned by feasibility, not by feel: A8's sword-only path, B7
  Gear Teeth and C6 Conduit Throat.
- **Analyser approximations.** Positions snap to the tile grid, and foes count only as advanced
  bounce points. Crumbling floors count as solid. Rising through a floor door is modelled as
  standing at the entry. Its "comfortable" and "advanced" tiers are labels set by these rules,
  not measured human skill.

## Platform coverage
- **Browsers.** Only Chromium was automated (headless). Firefox and Safari should work (plain ES
  modules and canvas) but were not run.
- **Hardware.** Frame cost was measured with software GL (SwiftShader), not a real GPU. 30, 60
  and 144 Hz were simulated with timers, not shown on real monitors.
- **Controllers.** The controller path used a mocked standard gamepad
  (`navigator.getGamepads`), not physical pads.
- **B1 entry time.** Entering B1, the largest room (12 screens), costs about 0.16 s to bake its
  backdrop the first time on software GL (0.13 s on a repeat visit). Every other room takes about 40 ms or less.

## Content and presentation
- **Audio.** Music and ambience reuse the existing synthesised beds; there is no new score.
- **Clips and stills show controller prompts.** The media replays force the controller state, so
  their prompts are controller prompts.
- **Map frame.** The map's frame always spans the whole world grid; only visited rooms are drawn
  inside it.
- **Module icons.** Fitted and unfitted module icons are close in tone at small sizes; the rest
  menu also says FITTED in text.
- **Deviations.** Two contract links are built as interactions rather than shared walls: the
  A7-C7 lift and the B3-C3 hatches. See DEVIATIONS.md.
- **Quiet climbs in district B.** The B5 middle cells are still mostly a plank ladder. The upper
  half of the B6 arena is open air, which the swing needs. Both are noted in
  `media/evidence/composition-notes.md`.
- **Boss camera.** In boss fights the camera frames the hero and the boss core together, which
  moves the view more than in ordinary rooms.
