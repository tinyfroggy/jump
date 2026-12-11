# M4 concept competition: three in-engine art directions

All three candidates are real, playable treatments built on one modular sprite kit, one room
composer (`js/env/compose.js`) and one renderer (`js/env/env.js`). They differ in colour
treatment, lighting, fog, light shafts and decoration density (`js/env/direction.js`). Any of
them can be viewed in the running game with `?artdir=A`, `?artdir=B` or `?artdir=C`. This is a
developer view and is never saved.

| | A "Ember Gothic" | B "Ashen Restraint" | C "Stained Liturgy" |
|---|---|---|---|
| Pitch | Cold stone in shadow, warm forge light in pools. Rich, layered, a lived-in ruin. | Near-monochrome ash and iron, with one accent light per zone. Quiet, severe, maximum readability. | Saturated zone colour, coloured light shafts and stained glass. Theatrical, a cathedral-foundry. |
| Saturation / contrast | 1.0 / 1.0 | 0.42 / 0.9 | 1.35 / 1.08 |
| Fog, light gain, density | 0.34, 1.0, 1.0 | 0.46, 0.55, 0.6 | 0.26, 1.35, 1.2 |

## Evidence

The same six rooms were rendered in each direction on the real game page (Chromium, scripted
start, 300 fixed steps, 3x nearest-neighbour). The rooms cover one per zone plus the boss arena:

- r01 Gatehouse
- r05 Bellows
- r07 Forge
- r11 Slag
- r13 Spire
- the arena

The renders are kept outside Git, under `dist/m4-evidence/concepts/`. In the final archive they are
in [`renders/`](renders/); [`../rejected-directions/`](../rejected-directions/REJECTED-DIRECTIONS.md)
explains the two directions that lost. The archive holds `sheet-A.png`, `sheet-B.png` and `sheet-C.png`,
the per-room singles `<room>-<A|B|C>.png`, and the side-by-side comparisons `cmp-r07.png` and
`cmp-r13.png`.

## Independent judging

Two review agents judged the renders separately. Each saw only the images and the criteria.
Neither saw the other's verdict or any preference of the implementer. Judge 2 saw only the
letters, not the direction names. Production feasibility and performance were not scored,
because they are equal for all three: same renderer and same sprites, with only parameters
differing.

| Criterion | J1 A | J1 B | J1 C | J2 A | J2 B | J2 C |
|---|---|---|---|---|---|---|
| Visual quality | 7 | 5 | 7 | 8 | 6 | 7 |
| Originality | 6 | 4 | 7 | 7 | 5 | 7 |
| Readability | 7 | 7 | 5 | 8 | 7 | 6 |
| Gameplay compatibility / no false cues | 6 | 6 | 4 | 7 | 6 | 5 |
| Environmental depth | 7 | 5 | 7 | 8 | 6 | 8 |
| Cohesion | 7 | 7 | 6 | 8 | 7 | 7 |
| **Total** | **40** | 34 | 36 | **46** | 37 | 40 |

**Both judges selected A, "Ember Gothic".** Each zone gets its own temperature:

- cold slate at the gate;
- grey-blue in the bellows (after refinement);
- ember in the forge;
- warm basalt in the slag works (it was grey ash until the final visual review);
- violet in the spire;
- oxblood in the arena.

The background stays one or two value steps below the terrain, so the player, hazards, enemies
and pickups remain the brightest and most saturated things on screen.

### Rejected: B "Ashen Restraint"

B is readable but lifeless. With near-grey terrain everywhere, the zones lose their identity
(r07 and r13 differ only by a faint tint) and the depth layers merge. It also still had false
cues: glowing grates in the arena, and a furnace behind the r07 spawn that hid the player.

### Rejected: C "Stained Liturgy"

C is the prettiest in stills but plays worst. In r07 and the arena the background, terrain and
lava are all saturated orange or red, so walkable edges depend on a thin highlight. It also had
the most false cues:

- glowing grates floating in mid-air read as ledges;
- gold-framed windows just above the r13 floor read as doors or pickups;
- red-lit rune rings next to the boss's fists read as projectiles.

## Refinement of the winner (defects both judges found in A, and what was done)

| Defect (judge) | Fix |
|---|---|
| r07 back-wall brick too close to the terrain brick (J1) | Per-zone extra back-plane fog (`ZONES.*.wallFog`: forge 0.22, raised to 0.32 in the final review; spire 0.16, heart 0.18, bellows 0.05) |
| Glowing grates read as ledges: r07, r11 (J1, J2) | Grates removed from the forge, slag and heart wall kits; the r11 grate landmark replaced by ceiling cables |
| Anvil on a ledge and a dark mould slab read as crawler enemies: r07 (J1) | Anvil and mould removed from the forge floor kit; anvil landmarks moved to the deep plane |
| Pale gears read as saw blades: r05 (J1, J2) | Gears moved to the deep plane: still, fogged silhouettes |
| Teal hood lost against the teal wall: r05 (J2) | Bellows palette shifted from teal to grey-blue; fog tint to match |
| Vertical copper pipes reaching the spike floor read as poles: r05 (J2) | Vertical pipes now hang only from ceilings, and stop at under half the height of the run |
| Caps on broken background pillars read as thin ledges: r01 (J2) | Broken pillars end ragged; caps only where a pillar meets the ceiling |
| Torch glow shows concentric rings: r01 (J1) | Light sprite rebuilt from 16 faint bands; the steps are below visibility |
| Full-value statue next to the beetle reads as an enemy: r01 (J1, J2) | Statue landmarks (r01, s1, r15, tutorial) moved to the deep plane |
| Window clipped by the top edge: r13 (J1) | Wall features keep clear of the top two rows |
| Red-lit rune ring at fist height reads as an attack warning: arena (J1, J2) | Runes removed from the heart wall kit; one rune landmark remains, deep, unlit and still |
| Throne at full value on the floor reads as solid: arena (J2) | Throne moved to the deep plane |
| r11 interior flat and black (J1, J2) | Molten glow lights the walls above slag pools (slag, forge and heart zones) |

After the fixes the six rooms were rendered again. They are in the archive as
`art-direction/concept-exploration/renders/refined-*.png`. These show the state after concept
judging; the final look, after the independent visual review and its fixes
(`validation/visual-review/VISUAL-REVIEW.md`), is in the gallery.
