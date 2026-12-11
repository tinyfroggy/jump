# M4.1 "Artistic Excellence": executive summary

**What it is.** An art pass over M4 "Ember Gothic". Gameplay is untouched.

- **Branch:** `m4.1-artistic-excellence`, from M4 (`ace80fb`). Not merged and not pushed.
- **Commits:** listed in `engineering/COMMITS.md`.
- **Scope:** every room, all three secret rooms, the boss arena, the Tutorial, the Training Room and the
  title screen.
- **Unchanged:** the 480×270 view, collision, physics, the room graph, timing, enemies, the boss,
  saves, HUD C and the settings.

## What changed

1. **Every room has an authored scene instead of biome wallpaper.**
   - **Planes:** far (sky and skyline), mid (structures in the depth), a world-anchored back wall, and
     a masked foreground that can never cover play.
   - **Landmarks:** each room has one, chosen for its function. For example, R08 is the quench hall,
     with a furnace taller than the screen. R09 next door has a different function: a breach onto the
     loading line, with a hanging crucible.
   - Room-by-room notes are in `docs/ROOMS.md`.
2. **One key light per room, banded in pixel clusters.** The peaks (player, threats, pickups, slag) are
   reserved for gameplay; a test enforces it. Terrain always sits one value step above the wall.
3. **No fake ledges.** No lit horizontal edge in the background may sit within jump reach. This rule
   came out of the review. It removed slabs, plinths, shelves, capitals, sills and rack shelves that read
   as platforms, and a test guards it.
4. **Depth.** There are three spatial experiences:
   - a vast window: R15 and R13;
   - a machine bigger than the screen: R05, R08 and R04;
   - an exposed crossing: R03 and R12.

   Depth reads by value, texture frequency and scale, so it survives parallax "off".
5. **Hero.** The signature feature is the swept-back teal hood, with a red scarf as the secondary read.
   It was checked in colour, silhouette and grayscale, and reviewed side by side with the M4 hero. The
   hitbox and frame sizes are unchanged.
6. **Home screen.** The hero stands at the gatehouse threshold over the lit foundry. The eye path is
   hero → logo → menu. The selection cue is shape as well as colour. The scene freezes under Reduce
   Motion. All menu functions are unchanged.
7. **Boss arena.** The Heart porthole frames the boss and responds to each phase, rendering only:
   - phase 1: dark glass and a molten seam;
   - phase 2: molten metal fills the lower panes;
   - phase 3: every pane glows and the rim cracks;
   - defeated: the glass goes dead under a cool shaft of light.
8. **Slag** now reads as poured strata, a cooled crust, in a desaturated palette.

**Competitions.** Competing treatments were built in-engine for R08 (4 candidates), R06 (3) and the
home screen (3). The winners and the reasons the rest were rejected are in `docs/COMPETITION.md`.

## Evidence

**Review (AI reviewers, not humans; no human validation).**

- **Blind A/B:** the reviewer preferred M4.1 in 15 of 22 pairs. Almost every loss was a fake ledge,
  and the pass-2 corrections removed them.
- **Blind room recognition** (titles and HUD hidden, before pass 2): 14 of 21 M4.1 rooms recognisable,
  against 1 of 21 for M4. Scale read "yes" for 9 of 21 M4.1 rooms and 0 of 21 for M4.
- The recognition test was not repeated after pass 2.
- The defect register (`docs/DEFECTS.md`) has 33 entries: 20 fixed, 2 partly fixed, 7 open, 1 accepted, 3 won't fix.

**Gameplay unchanged** (`docs/REGRESSIONS.md`).

- **Node checks** (`validation/node`):
  - `npm test`: 255/255;
  - `validate-all`: 23/23;
  - every route, robustness run and movement measurement is identical to the same suite run on M4
    (`validation/baseline-m4`).
- **Browser checks** (`validation/browser`):
  - browser smoke 19/19;
  - M4 browser checks 10/10;
  - save compatibility M4 ↔ M4.1 13/13;
  - the framerate runs: the route replays identically at 30, 60 and 144 Hz, under jittered timing and
    on native RAF.
- **The full 100% scripted run** records the same input hash in both builds (c677a055, 24 135 steps).

**Performance** (`docs/PERFORMANCE.md`, SwiftShader software rendering).

- **Steady frames:** the same as M4, a median of 0.9 ms.
- **Regression found and fixed:** the first M4.1 build hitched 70–260 ms on room entry.
  - The light pass was rewritten to give identical bytes with less work.
  - A worker now prefetches neighbouring rooms.
- **Room entry now:** 9.7 ms mean and 19.7 ms worst, against M4's 16.6 and 35.5.
- **M4's own 14.6/26.7 ms entry cost** was traced to the per-room back-cache bake (`drawImage` under
  software GL).

## Still weak

These are open defects:

- R12's slag lake still reads as mud at far-plane scale.
- The R04 bellows reads as a gate.
- R10's ladle is mostly off camera.
- R11 is the least recognisable room.
- The R09 breach edge reads as stairs.
- Crane arms can sit under targets.
- One skyline repeats across four outdoor rooms (accepted as a compass point).

Not done at all:

- **Human validation:** not done.
- **Physical hardware and controller:** not tested.

All of these are in `docs/LIMITATIONS.md`.

## Final judgement test

The question: without the HUD and labels, can a player recognise the hero, tell the rooms apart, and
understand scale?

- **The hero:** yes. The hood silhouette survives grayscale and silhouette tests, and an AI reviewer
  picked the hero out in every pair.
- **Telling rooms apart:** mostly. An AI reviewer, blind, recognised 14 of 21 rooms against 1 of 21 in
  M4. The weak rooms are R11, R10, the Training Room, and R04 by function.
- **Scale:** partly. 9 of 21 rooms read "yes" for scale and 10 "some". The machine rooms and the
  statue hall carry it; the plain shafts do not.

None of this has been confirmed by a human player.
