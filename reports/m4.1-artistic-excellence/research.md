# M4.1 research: what was read, what was learned, where it changed the game

Method: primary sources (developer interviews and case studies) were read. Every lesson below is
tied to a statement on the page; nothing was taken from memory of how the games look. **No art,
sprite, palette, tile or composition was copied.** All M4.1 art is original: procedural scene
painting in this repository (`js/env/*`) and hand-pixelled sprites (`js/sprites-*.js`).

Pages were fetched in this session (11 Dec 2026). The status of each source is recorded honestly,
including the ones that did not deliver.

## Sources and lessons

### Dead Cells: art design deep dive (Game Developer) — primary source, read in full
<https://www.gamedeveloper.com/production/art-design-deep-dive-giving-back-colors-to-cryptic-worlds-in-i-dead-cells-i->

| Statement on the page | Lesson | Where it changed M4.1 |
|---|---|---|
| backgrounds and collisions should "contrast as much as possible" | The playable surface must separate from the painted wall by value, not only by hue | The wall plane is painted one value step below the terrain in every room (`wallMass`, `falloff` in `js/env/scene-kit.js`). The rendering-risk test `ledge mimicry` fails the build if a lit horizontal edge floats in the air on the wall plane (`tests/m41.test.mjs`) |
| threats get "high levels of saturation, contrast and brightness"; interactive elements sit "somewhere between the backgrounds and the obstacles" | Reserve the value and saturation peaks for gameplay | Reserved-colour test (min RGB distance 32 from player blue, dash cyan, hostile pink, pickup pale yellow, slag-hazard orange). Furnace mouths use the dim cap (`dim: 2`), window glass is capped (`peak`), lamp cones were dimmed below the shrines in review pass 2 |
| indoor levels use complementary palettes to "give a confined feeling"; "bursting out of a darkened room into blinding sunlight" | Alternate compression and release along the route | Interiors (R08 hall, S1 crypt, S2 storeroom, R11 flue) have only dark roof haze in the far plane; the exposed crossings (R01 battlements, R03 rampart, R12 aqueduct) open to a lit horizon. See ROOMS.md, "sightline" |
| parallax textures are drawn in grayscale and a gradient map sets the biome palette | Author structure once, colour by zone | Scene planes are painted in an indexed value ramp (`I`, `R0–R7`, haze `H`, light `L`/`W`) and resolved per zone and per art direction at bake time (`js/env/scene.js`, `js/env/direction.js`) |
| "parallax textures, particle effects giving more density to the air" | Depth comes from several cues, not parallax alone | Far/mid planes are separated by value (haze ramp), texture frequency (mid planes use larger, quieter shapes) and scale; depth still reads with parallax off (see a11y captures) |

### Hollow Knight: Unity "Made with Unity" case study — read; vendor page, little technique
<https://unity.com/madewith/hollow-knight>

| Statement | Lesson | Where |
|---|---|---|
| "Rather than using complex 3D lighting systems, they handled lighting with soft transparent shapes" | Light as authored shapes, not a lighting engine | M4.1 light is authored per room as a few shapes (`pool`, `shaft`, `grad`, `cone`, `rise`) quantised into pixel bands with an ordered-dither seam, one key light per room (`js/env/scene.js`). No blanket bloom, no repeated radial glow |
| "built levels with 2D assets layered in a 3D environment" | Layer count and depth ordering carry the space | Four planes: far, mid (screen-space parallax), wall (world-anchored, k = 1), fg (k > 1, masked to terrain interiors so it never covers the player, doors, pickups, threats or aim paths) |
| setting described as "ruined 'gothic-like' underground cities" | (no technique; tone reference only) | — |

### Blasphemous II: "Making huge genre-specific swings" (Game Developer) — read; design-heavy
<https://www.gamedeveloper.com/design/making-huge-genre-specific-swings-in-blasphemous-ii>

| Statement | Lesson | Where |
|---|---|---|
| "environmental detail and passive storytelling that added more flavor to its characters and world" | Each room should say what it is for without text | Every room scene carries a one-line `landmark` that is also its function (R04 bellows, R05 winding house, R07 hammer hall, R10 ladle pour, R11 flue, R12 sluice aqueduct). Coverage test requires a name and landmark for every room |
| a "moody visual style" built on a "macabre tone" | Monumental, devotional scale | R15 hooded colossi; the Heart arena is a colossal furnace porthole framing the boss like a mandorla, its glass changing with the boss phase (render-only) |

### Blasphemous II dev diary #7 (GoNintendo) — page holds only a video intro
<https://gonintendo.com/contents/28532-blasphemous-ii-dev-diary-7-bringing-the-pixel-to-life>
The article text names the topic (environments and animation) but the content is in a video that
was not watched. **No lesson is attributed to it.**

### Katana ZERO: askiisoft interview (MCV/DEVELOP) — read
<https://www.mcvuk.com/business-news/askiisoft-katana-zero/>

| Statement | Lesson | Where |
|---|---|---|
| "Because everything has this cohesive neon glow, you can't really tell that it's all from different artists" | One shared light treatment unifies art from different makers | M4.1 mixes procedural scene painting (code) with hand-pixelled sprites (Codex). Both are unified by the same banded light (warm forge `L` / cool sky `W`), applied by the same bake, and by the shared zone palettes |

### Blasphemous (Hollywood Reporter) — not read
<https://www.hollywoodreporter.com/heat-vision/blasphemous-designer-purist-approach-games-pixel-art-style-1238370>
Redirected to a metered host; not followed. **No lesson attributed.**

### Celeste — no primary art source found
A search for a primary interview or talk on Celeste's art did not return one in this session.
**No lesson is attributed to Celeste.** It is named in the brief as a reference; this is a research gap.

### Also consulted
- saint11 (Pedro Medeiros) tutorial index, <https://saint11.art/blog/pixel-art-tutorials/>: index page only, used to confirm terminology (clusters, dithering); no specific tutorial is cited.
- Medium "The Art of Hollow Knight": HTTP 403, not read.

## Lessons that came from our own review, not from sources
- **No fake ledges.** The independent A/B critique found the single most serious defect class: background horizontals (slabs, plinths, shelves, capitals, sills, anvils) inside jump reach that read as platforms. All were removed or pushed dark (review pass 2), and the test now guards long ones.
- **Landmarks must be in the cameras players actually use.** The blind recognition test found rooms whose landmark sat off the typical camera (R08 entry, R02 lower floor). See REVIEW.md.
