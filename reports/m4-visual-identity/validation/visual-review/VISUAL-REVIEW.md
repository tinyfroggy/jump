# Visual review record

M4.md asks for an independent visual review, then fixes, then a check of those fixes. There were
three review passes and two fix passes:

1. **Independent review of the first M4 build.** Two reviewers, each a separate AI agent with no
   part in the art work: one for UI, one for rooms. Each saw before (M3) and after screenshots.
2. **Fix pass 1:** all 14 UI defects and most room defects (below).
3. **Confirmation review on the final evidence** (`gallery/after/`), by a third separate agent.
   It judged every earlier defect against its description and looked for new ones.
4. **Fix pass 2:** the worst of what the confirmation review still found.
5. **Spot check of fix pass 2.** The developer agent (not independent) viewed the recaptured stills
   for each fixed item. There was no fourth independent review.

All reviewers are AI agents. **No human has reviewed the art yet.** See
`designer-review/HUMAN-CHECKLIST.md` for what a human reviewer should look at first.

## Scores (out of 10)

| | M3 (before) | first M4 build | final evidence, before fix pass 2 |
|---|---|---|---|
| Rooms | 3.5 | 7 | 6.5 |
| UI | 3.5 | 7.5 | 8 |

The rooms score went *down* at confirmation. The confirmation reviewer used stricter crops and
judged against the defect descriptions, not against M3. The UI score went up. Fix pass 2 came
after these scores and was not re-scored.

## Room defects

| # | defect (first review) | fix pass 1 | confirmation | fix pass 2 | status |
|---|---|---|---|---|---|
| R1 | Lit furnaces on platforms read as hazards | Furnaces deep, max 2, ground floors only, away from gameplay objects | Improved; one lit furnace still on the r09 floor (a room landmark that bypassed the rule) | Landmarks marked `ground` follow the machine rule (deep, ground only, clear of gameplay objects). r09 has no such spot, so its furnace is no longer placed | **Fixed** (r09 lost its furnace landmark) |
| R2 | Embers and candles on the arena floor | Candles removed from floor kits | Fixed | n/a | **Fixed** |
| R3 | Bellows and pipes hang under platforms | Bellows deep; pipes only from thick ceilings | Improved; a bellows wedge still on the r04 floor, reads as a crate or ramp | The bellows landmark follows the machine rule: deep plane, on the ground floor, behind the back wall | **Fixed** |
| R4 | Wall gauges read as targets | Removed or deep | Improved; pipe valves with orange caps still slightly target-like | n/a | **Improved**, still open |
| R5 | Straight-edged backdrop patches | Dithered value-noise edges | Improved; r12 still has stepped notches | n/a | **Improved**, still open |
| R6 | Forge back wall too bright, grid repetition | wallFog 0.22 → 0.32 | Back wall darker; r08 still shows a two-row furnace grid | n/a | **Partial** |
| R7 | Spire windows cut by ceilings | Windows only on rows where `r % 5 == 2` | No cut windows; heights still look random | n/a | **Improved**, still open |
| R8 | r01 arch reads as a platform | Arch made deep | Darker, no platform edge; still a floating half-arch | n/a | **Improved** |
| R9 | Zone card collides with signs | Signs hidden under the zone card | Fixed for the card; a hint box touched the BELL RUNG popup in `pickup-pistol` | Banners stack below any hint panel | **Fixed** |
| R10 | Slag zone grey ash | Warm basalt | Warm now, but reads as dirt or cave | n/a | **Improved**, still open |
| R11 | Crumble tile mauve looks off-palette | Not changed: gameplay tile kept distinct | Not fixed | n/a | **Open, deliberate** |
| R12 | Map seam | Not verified | Seams in `map-r08` and `map-r12` are probably stitching artefacts | n/a | **Open, unverified** |
| R13 | Floor litter close to enemy size and shape | Litter threshold 0.14 and toned down | Darker; still about beetle size | n/a | **Partial** (gameplay sprites unchanged, so no enemy outline) |

## UI defects

| # | defect | fix | confirmation |
|---|---|---|---|
| U1 | No back hint on most pages | A footer on every menu | Fixed |
| U2 | Controls page columns | KEYBOARD / CONTROLLER header, padded columns | Fixed |
| U3 | Controls panel touches the logo | Title pages placed under the logo (`homeColumn`) | Fixed |
| U4 | Panels jump between pages | Shared title column | Improved: title pages share a corner, widths still vary; in-game panels sit at different heights |
| U5 | Cramped divider | Spacing | Fixed |
| U6 | Credits cursor on a text row | Text rows skipped | Fixed |
| U7 | World tooltip under menus | Hidden while a menu or the zone card is up | Fixed |
| U8 | See-through panels | Opaque `#0e0a0e` | Fixed |
| U9 | Loadout hint text | "Left / Right" wording, divider | Fixed |
| U10 | Save card padding | Padding | Fixed |
| U11 | Title footer illegible | Dark plate, brighter text | Fixed |
| U12 | Meters without values | Percent values | Fixed |
| U13 | Zone card subtitle low contrast | UI ink colour | Fixed |
| U14 | New records not marked | NEW tag | Fixed, but the tag was tiny and record rows were dim. **Fix pass 2:** filled ember NEW tag; new-record labels in full ink |

## New defects found at confirmation

| # | severity | defect | status |
|---|---|---|---|
| 1 | medium | `pickup-pistol`: a hint box touching the BELL RUNG popup | **Fixed** (fix pass 2, see R9) |
| 2 | medium | Slag open air uses a texture close to solid ground | Open |
| 3 | medium | r06 copper pipe close to the one-way planks in colour and segmentation | Open |
| 4 | low–medium | `entry-r04`: the coin icon overlaps the third heart | Open; cause not investigated (still visible in the recaptured still) |
| 5 | low | The zone card covers part of a ledge in `pickup-machinegun` | Open (card is up for about 2 s) |
| 6 | low | "Left / Right: change" on pages where nothing changes | **Fixed** (fix pass 2: shown only when a row on the page is adjustable) |
| 7 | low | s1 HUD slot spacing differs | Open (gameplay HUD layout unchanged from M3) |
| 8 | low | "NEXT IF EMPTY" label is small and grey | Open (M3 HUD element, unchanged) |
| 9 | low | Vertical brightness seams in two overview maps | Open, probably stitching (see R12) |

All open items are listed in `validation/known-limitations/KNOWN-LIMITATIONS.md`.

## Evidence

- Before and after stills, side by side: `gallery/index.html` and `gallery/comparisons/`.
- The concept competition: `art-direction/concept-exploration/CONCEPT-COMPETITION.md`.
- The after stills were recaptured on the final build. Replay checksum `c677a055`: the browser
  and recording hashes match, and rooms match.
