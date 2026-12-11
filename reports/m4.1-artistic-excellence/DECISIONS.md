# M4.1 style and engineering decisions

## Direction kept: Ember Gothic
- Cold stone shadows and warm forge light, with six zone identities: Gate, Bellows, Forge, Slag Works, Spire, Heart.
- M4.1 refines the art. It does not change gameplay.
- Framing (480×270), camera, input, collision, room graph, secrets, checkpoints, hazards, enemies, weapons, timing, physics, boss patterns, retry speed and progression are unchanged.
- The R09→R12 route without the RPG is unchanged.
- HUD C, sword feedback, switching modes, settings, save format, training tools and analytics are unchanged.
- The route, measurement and save-compatibility suites were rerun to confirm this (see REGRESSIONS.md).

## 1. From tiled wallpaper to authored scenes
M4 drew each zone's back wall as one repeating tile set. The blind recognition test confirmed that
rooms within a zone could not be told apart ("interchangeable"; M4: 1 of 21 recognisable).

M4.1 replaces that with **one authored scene per room** (`js/env/scenes*.js`). Each room has a
function, a landmark, a dominant shape, a quiet area and one key light.

Planes:
- **far:** sky, skyline, interior haze. Screen-space parallax, k ≈ 0.1–0.18.
- **mid:** structures in the depth (aqueducts, bellows, loading line). k ≈ 0.3–0.48, tuned per room and per axis (x and y separately).
- **wall:** the back wall. World-anchored (k = 1), so architecture never slides against terrain. All landmarks that touch gameplay space live here.
- **fg:** silhouettes in front (k > 1), masked to the inside of plain `#` terrain. They can never cover the player, landing points, doors, pickups, threats or aim paths.

Planes are painted once per room into indexed buffers, then resolved to the zone palette and the
active art direction, baked to canvases, and cached.

## 2. Procedural painting is code, not drawn art
The scene painters (`js/env/arch.js`: piers, arcades, furnaces, wheels, windows, strata,
colossi…) are deterministic code. They were written by me, the implementing agent, as code.

Hand-pixelled sprites were delegated to a separate drawing model (Codex, gpt-6.2-sol). This
follows the project's standing rule that sprite drawing goes to that model:
- the new 16×18 hero (`js/sprites-hero.js`): pointed hood, red scarf. The review-pass-2 leg values and run bob were also drawn by Codex;
- the 40×56 title portrait (`js/sprites-hero-title.js`);
- the slag tiles redrawn as pour strata (`js/sprites-env-terrain.js`).

Each sprite delegation had a written brief, a preview PNG, and my in-engine check.

**Provenance:** all art is original to this repository. No external images, fonts, tiles or
palettes were imported. No new dependencies were added. No engine was replaced.

## 3. Value structure (the Dead Cells contrast rule)
- **Terrain is brighter than the wall.** The wall is painted one value step below the terrain, so the play surface always separates.
- **Peaks are reserved for gameplay.** The reserved colours (player blue, dash cyan, hostile pink, pickup pale yellow, slag-hazard orange) are never reached by environment art. A test enforces a minimum RGB distance of 32.
- **What stays below the pickups.** Furnace mouths in rooms with a hazard nearby use a dimmer cap. Window glass has a cap. Lamp cones sit below the shrines.
- **No fake ledges.** No lit horizontal edge floats in the air within jump reach. A test guards long runs. Review pass 2 removed the shorter ones the critique found: slabs, plinths, shelves, capitals, sills, anvils, the colossus hands and the rack shelves.

## 4. Light: one key light per room, in pixel clusters
- Lights are authored shapes, not an engine:
  - `pool`: radial, with an optional flat core;
  - `shaft`: a directional beam with occluders, used for windows;
  - `grad`: a directional gradient with an optional box;
  - `cone`: a soft teardrop under a lamp;
  - `rise`: light rising off a glowing floor (slag, hearth).
- They are quantised into **bands**: warm L0–L3 and cool W0–W2. A narrow Bayer-dither seam sits only at the first step, so light forms clusters, not gradients.
- There is no blanket bloom and no repeated circular glow.
- A rim light picks out terrain edges facing the key light.
- **Rejected:** smooth alpha gradients (they muddied the pixel art) and the hard triangular cone (it read as a solid pyramid).

## 5. Depth
- Layers are separated three ways: by **value** (the haze ramp lightens with distance), by **texture frequency** (far planes have no small detail; mid planes use large quiet shapes) and by **scale**.
- Depth holds with parallax **off**: the value and scale separation remain (see the a11y captures and the gallery's "parallax off" section).
- Parallax modes: `full`, `reduced` (k pulled toward 1) and `off`. Reduce Motion forces at least `reduced`.
- Planes have a 24 px margin. Positions are integer-snapped, so there are no seams and no shimmer.
- **Three spatial experiences:**
  - **Vast window:** R15's window onto the Heart between the colossi, and R13's rose.
  - **Machine larger than the screen:** R05's winding wheel, the R08 furnace (taller than the frame) and the R04 bellows.
  - **Exposed crossing:** R03's rampart and R12's aqueduct.

## 6. Hero
- **Signature feature:** the pointed, swept-back teal hood. A red scarf is the secondary read.
- Hitbox (8×14) and the bottom-centre anchor are unchanged. Every pose keeps its frame size (tested).
- Review pass 2 lightened the lower body, because the legs vanished on dark walls, and added a one-pixel run bob.
- Grayscale and silhouette sheets and an M4/M4.1 side-by-side are in the gallery ("Hero").
- `?hero=m4` shows the old hero for comparison.

## 7. Home screen
- **Threshold** won the competition (COMPETITION.md). The hero stands at the foot of the gatehouse arch against the lit sky. Furnaces and steam are in the middle distance.
- **Eye path:** hero (largest contrast, centre-right) → logo (upper left) → menu (right).
- The selection cue is shape as well as colour: a cursor marker and a highlight bar (`js/ui/menu.js`, unchanged from M4), so it reads in grayscale.
- With Reduce Motion, steam and the hero's sway are frozen and the scene is still complete.
- All menu functions are unchanged: Continue preview, New Run confirm defaulting to Cancel, Training, Tutorial, Settings, Credits, exit.

## 8. Randomness
- Cosmetic variation uses seeded hashes (`hash01`, `h01`, `bayer`). Scene code never calls `Math.random` (tested across parallax modes, high contrast and the competition variants).
- Simulation randomness is untouched. Route hashes are identical at 30/60/144 Hz and under jittered frame timing (REGRESSIONS.md).

## 9. Rendering cost
- Scenes are baked once per room and cached (the last 3 rooms).
- The bake is pure data (`buildSceneData`). A module worker (`js/env/scene-worker.js`) bakes the rooms behind the current room's doors while the player is still in it. On entry, the main thread only uploads finished pixels.
- The first build baked on entry and hitched 70–260 ms. With a bounded light pass and the prefetch, cold entry is now faster than M4's (PERFORMANCE.md).
- Rooms reached without passing a neighbour still bake synchronously: a Continue, the Training Room (651×44 tiles, a 10416×704 wall plane) or `?room=`. That happens behind the transition.

## 10. Accessibility behaviour (unchanged contracts)
- **Reduce Motion:** calmer ambience (slower embers, no spinning machinery, parallax at least reduced, title scene frozen). Embers are still drawn under Reduce Motion, slower and fewer; that is M4's documented contract ("calmer", not "none"), not a regression.
- **High Contrast:** darkens the background behind gameplay, as in M4. The reviewer suggested it should also raise gameplay objects. Recorded as a suggestion (D-16), not done in M4.1 because settings were out of scope.
