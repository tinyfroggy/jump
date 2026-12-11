# Executive summary: M4 Art Direction, Environmental Storytelling and Complete UI/UX Identity

**Status:** complete on branch `m4-visual-identity`. Not merged and not pushed. Gameplay is
unchanged (M4.md §2): the replay checksums are identical. All results come from automated checks
and AI reviewers; **no human has played or reviewed M4 yet.**

## What changed

**Art direction: "Ember Gothic"** ([style guide](art-direction/style-guide/STYLE-GUIDE.md)).
- Three directions were built in the real engine and judged separately by two AI review
  agents: A "Ember Gothic", B "Ashen Restraint" and C "Stained Liturgy". Both judges chose A.
  ([concept competition](art-direction/concept-exploration/CONCEPT-COMPETITION.md),
  [rejected directions](art-direction/rejected-directions/REJECTED-DIRECTIONS.md))
- The look: cold stone in shadow, warm forge light in pools, and strict value planes, so
  gameplay objects always read first. Reserved colours stay reserved for gameplay
  ([palettes](art-direction/palettes/PALETTES.md)).

**Environments** ([zone identities](art-direction/zone-identities/ZONE-IDENTITIES.md)).
- **Six zones:** Gatehouse, Bellows Shafts, Forge Halls, Slag Works, Crucible Spire, Crucible
  Heart. Each has its own palette, terrain material, back wall, fog, light, ambient particles,
  ambience bed, emblem and motto.
- **Every room** is composed on three planes (deep, back, front) by a deterministic composer.
  The composer keeps decoration clear of gameplay objects and doorways.
- **Storytelling:** every room has a story beat told by landmarks, such as the gatehouse
  statues, the forge anvils, the stained glass of the Examiner and the empty throne.
- **91 new sprites** ([asset library](art-direction/asset-library/ASSET-LIBRARY.md)): 79
  environment and 12 UI. They are indexed, recoloured per zone, and original to this project
  ([provenance](licensing/PROVENANCE.md)).

**Menus, settings and UI.**
- **Title:** a home scene with the logo, a save preview on Continue, and a confirmation before
  New Run replaces a save.
- **Settings:**
  - Video: fullscreen, parallax, detail, vignette, FPS counter.
  - Audio: master, music, effects, ambience, mute.
  - Gameplay: weapon switching, weapon order.
  - Controls: keyboard and controller rebinding, stick deadzone.
  - Accessibility: reduce motion, reduce flashes, screen shake, particles, high contrast, large
    text.
- **Other screens:** credits, pause, Training Room and developer tools, zone cards, a death rim,
  and the results screen with NEW record tags.
- **Chrome:** one forged panel style, with a footer telling how to choose and go back.
- **Storage:** settings live in their own record (`jump.settings.v1`). The run save and records
  are untouched.

**Audio.** Procedural per-zone music and ambience beds with a mixer
([audio](engineering/AUDIO.md)). There is no dynamic boss music.

## Results

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 246 / 246 pass (M3 had 223) |
| Node validation sweep (routes, secrets, shortcuts, robustness; 3 switching modes) | 23 / 23 PASS |
| Browser smoke (game, rooms, boss) | 19 / 19 PASS |
| M4 browser checks (menus, settings, saves, visuals) | 10 / 10 PASS |
| Save compatibility M3 ↔ M4 | 13 / 13 PASS: an M3 save continues in M4, and an M4 save still loads in M3 |
| Display-rate determinism (30, 60, 144 Hz, native, jittered) | IDENTICAL for all three routes ([regressions](validation/gameplay-regressions/REGRESSIONS.md)) |
| Visual review, AI reviewers (rooms / UI) | M3 3.5 / 3.5 → M4 6.5 / 8 at confirmation, then a second fix pass ([review](validation/visual-review/VISUAL-REVIEW.md)) |
| Performance in software GL ([details](validation/performance/PERFORMANCE.md)) | Frame median 0.3–0.4 → 0.7–1.0 ms, worst 2.2 ms in the final run (one 26.7 ms outlier across 3 runs). A first room entry costs about 2× M3 (7.6 → 14.6 ms mean, 20 ms worst) |
| Archive | Built and verified from a clean extraction (`*.verify.txt` next to the ZIP) |

## Still open

From [known limitations](validation/known-limitations/KNOWN-LIMITATIONS.md):
- **Pending checks:** human playtest and art review, physical controller testing (pending; only
  a mocked gamepad was tested), human listening, and measurements on real GPU hardware.
- **Room entry:** entering a room for the first time costs about twice the M3 time.
- **Art issues:** the forge furnace grid, slag reading as dirt, Spire window placement, the r06
  pipe colour, and the crumble tint (kept on purpose).
- **Recordings:** all are scripted input and labelled as such.
