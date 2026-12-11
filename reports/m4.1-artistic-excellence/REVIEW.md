# M4.1 review: method, findings, corrections

**Who reviewed.** The independent reviewers were separate AI agents, each in a fresh context with no access to the code, the brief or my notes. They are not human players. **No human validation was done for M4.1.** Treat every "player would…" statement below as an AI reviewer's judgement.

The full reviewer outputs are in the archive under `review/`:
- `ab-critique.md`
- `recognition.md`

The scoring key that maps image numbers to rooms and builds is `review/key.json`.

## 1. Blind A/B critique (before pass 2)

**Material.** 22 side-by-side pairs:
- 20 gameplay rooms, plus the boss arena and the title;
- each pair shows one M4 and one M4.1 capture at 960×540 (×2 of native), with HUD C visible on both sides (M4 has no HUD-off switch, and the HUD is identical in both builds);
- the left/right order was randomised per pair, and the labels and room titles were stripped.

The reviewer also got:
- the hero sheet;
- four accessibility variants of R08: default, no parallax, high contrast and reduced motion.

**Results**
- The reviewer identified the newer art correctly in all 22 pairs (style X = per-room set pieces).
- It preferred the new art in **15 of 22** pairs.
- Nearly every loss came from one cause: background shapes that read as platforms (**fake ledges**). The second cause was background brightness above the player and pickups.
- Strongest new screens: R15 (statue hall), the arena (wheel and porthole) and the title.
- Weakest: S2 (racks), S3 (shelves) and R04 (bellows).

## 2. Blind recognition test (before pass 2)

**Material.** 42 unlabelled screenshots:
- 21 rooms × {M4, M4.1};
- the HUD strip (top 40 px) cropped from both builds, room titles hidden, order shuffled.

The task:
- name each place and its most memorable landmark;
- say whether it could be recognised from another view (yes/maybe/no) and whether it conveys scale (yes/some/no);
- group the images into rooms.

| | Recognisable: yes | maybe | no | Scale: yes | some | no |
|---|---|---|---|---|---|---|
| **M4.1** (21) | **14** | 5 | 2 | **9** | 10 | 2 |
| M4 (21) | 1 (the arena idol) | 4 | 16 | 0 | 5 | 16 |

- The reviewer paired all 21 rooms correctly, but only by the platform layout, because "the two versions share nothing in the background".
- M4 backgrounds fell into five sets of identical "wallpaper" per biome.
- M4.1 weak rooms: R11 (flue: "dark red shaft"), the Training Room, R10 (ladle off camera), and R02/R06/R08/R14 (maybe).
- M4.1's shared skyline (R01/R03/R09/Tutorial) was flagged as a repeat, though the foregrounds still told the four rooms apart.

## 3. Correction pass 2 (commit 79f6586)

**Rule adopted from the critique.** No background horizontal edge within jump reach of the play space may carry a lit top. Such an edge must instead be:
- removed;
- broken up;
- or pushed at least two value steps below the terrain with a dark top line.

I applied the rule to every set piece and checked it with a ledge diagnostic: a script that lists wall-plane lit horizontal runs of 32 px or more within 6 tiles above terrain. Accepted residuals are in DEFECTS.md (D-30).

| Area | Change |
|---|---|
| Fake ledges | S1 slabs dark; R13 piers into the floor; S2 racks rebuilt (vertical and diagonal only); S3 shelf boards dark; R03 and R12 wall piers removed; R08 pier dark with no base; R07 anvil dark; R15 hands peaked; R02 sill removed; window sills off by default |
| Brightness | R08 window glass capped at W1 and the windows shortened; light cones at k 0.6 with a visible lantern; S3 spines muted; arena rim lower half dark |
| Weak landmarks | R02 big bell with clapper and rope; R06 pressure gauge (r26) between the trunks; R11 iron hoops; Training Room stencilled bay numbers; R08 shorter gothic lancets |
| Hero (Codex) | Lower body lightened two steps; run cycle gets a one-pixel bob and scarf motion |
| Tutorial | Placeholder pale square → two small dim panes |

**Not corrected** (see DEFECTS.md for the reasons):
- R04 bellows still reads as a gate;
- the R09 breach steps and dither band;
- the R12 slag colour;
- the R10 ladle placement;
- R11 is still the weakest room;
- the shared skyline;
- the teal hood vs the Gate stone;
- High Contrast does not raise gameplay.

## 4. Re-check after pass 2

- I re-captured 84 shots (2 camera spans per room, HUD hidden with the M4.1 capture switch) and checked them on contact sheets myself. The ledge diagnostic was re-run.
- **The blind recognition test was not repeated after pass 2.** The numbers above are from the pre-pass-2 build. Pass 2 only added landmarks or darkened shapes, so it should not lower them, but that is my inference, not a measurement.

## 5. Accessibility views

These were captured and compared:
- 720p and 1080p page captures (integer-scaled canvas);
- Reduced Motion, parallax off, and High Contrast.

Findings:
- **Depth with parallax off:** depth holds through value and texture frequency, because the planes keep their value bands. The critic's "no-parallax identical" note is expected for a still at camera (0,0). The scrolled-camera pairs in the gallery show the difference.
- **Reduced Motion:** behaves as in M4 (slower ambience, title and machinery frozen, embers kept). Recorded as D-17.
- **High Contrast:** see D-16.
