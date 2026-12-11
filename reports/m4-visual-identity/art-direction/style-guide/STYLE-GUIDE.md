# JUMP visual style guide (M4, direction A "Ember Gothic")

## Identity

JUMP is a crisp 2D pixel-art action platformer set in the abandoned foundry-temple of **The
First Trial**.

The mood comes from cold stone in shadow and warm forge light in pools: a lived-in ruin whose
machinery still breathes. The candidate climbs through five zones to the Examiner. The
architecture tells the story, and text stays short.

## Pixel rules

- **Native view:** 480×270 (Camera D) or 384×216, always shown at a whole-number scale with
  nearest-neighbour filtering. The view never uses a fractional scale.
- **Tiles:** 16×16. Props are snapped to whole pixels.
- **One pixel density.** No sprite is scaled up or down in the world. Only UI emblems use 2×,
  and only on the full-resolution canvas at the screen's integer scale.
- **Light direction:** top-left. Lighter values go on top and left edges, darker values on
  bottom and right.
- **Outlines:** terrain gets a 1 px `k` outline on exposed left, right and bottom sides. Its
  top edge is the lit cap. Background sprites have no outline.

## Value and plane separation

| Plane | Mix toward zone fog | Used for |
|---|---|---|
| front | 0 (full palette) | Terrain; low floor litter, drawn at `mid` tone |
| mid | 0.22 | Floor litter tone |
| back | 0.42 | Back-wall props, wall features, pipes, chains |
| deep | 0.62 | Pillars, trusses, statues, throne, gears, eyes, anvils |

On top of these mixes:

- **Back wall:** an extra fog pass of `fog × 0.45 + wallFog`. `wallFog` is 0.32 for forge (raised from 0.22 in the visual review), 0.16
  for spire, 0.18 for heart, 0.05 for bellows and 0 elsewhere. In high contrast the pass is
  black at +0.3.
- **Parallax layers:** dimmed by `farDim` 0.5 and `midDim` 0.25 (direction A).

## Gameplay colour language (reserved)

| Meaning | Colour | Rule |
|---|---|---|
| Player | blue `#5fb0ff` | Decoration never uses saturated blue near this value. |
| Dash | cyan `#7fe8ff` | |
| Enemies / hostile | magenta `#ff5fa0` | |
| Pickups / reticle | pale yellow `#fff2a0` | |
| Slag hazard | orange `#ff6a20` | Decoration glows (`e`/`f`) stay dimmer, or sit in back planes. |
| Spikes | drawn red-tipped | No upward spikes appear in decoration. |

## Zone palettes

Each zone's main ramp runs from darkest (0) to lightest (7). See `js/env/palettes.js`.

| Zone | Ramp 0 → 7 | Accent and emissive | Fog | Motto |
|---|---|---|---|---|
| Gatehouse | `#0e0d16` … `#a8abbd` (cold slate) | crimson banners `#7a3438`, torch `#e0a050` | `#1c1a30` | "Where the candidates are counted" |
| Bellows Shafts | `#0a0e13` … `#8ea2ae` (grey-blue iron) | copper `#9a6034`, lamp `#d08a38` | `#0e161e` | "The machine still breathes" |
| Forge Halls | `#120808` … `#b8704a` (fired brick) | iron `#4a4a54`, furnace `#f08a30` | `#24100c` | "Every weapon was made here" |
| Slag Works | `#0c0b0a` … `#948d7c` (ash and clinker) | ochre `#6a5a34`, molten `#c8501c` | `#1a1714` | "What failed was melted down" |
| Crucible Spire | `#0c0814` … `#9688b8` (carved violet) | gold `#b09048`, glass `#9a70c8` | `#160f26` | "It has watched every step" |
| Crucible Heart | `#100608` … `#b45a40` (oxblood) | gold `#b09048`, molten `#f07a28` | `#240a0c` | "The Examiner waits" |

## Lighting

- **Sources:** torches, lamps, furnaces, windows and glass, candles, shrines, and molten slag
  pools. Light always comes from a visible source.
- **Rendering:** an additive light sprite (16 faint bands) in the zone's emissive colour. Its
  radius and strength are set per prop.
- **Flicker:** deterministic value noise. It is off under Reduce flashes, and capped at 2 fps
  for flame frames.
- **Light shafts:** only from windows and glass (direction A at 0.5).

## Decoration rules (readability)

1. Nothing in the background has a bright horizontal edge at jump height. Pillars end ragged,
   and caps appear only where a pillar meets a ceiling.
2. Nothing looks like an enemy, projectile, pickup, door or platform. That means:
   - statues, the throne, anvils, eyes and gears sit in the deep plane;
   - there are no crates, carts or glowing grates;
   - vertical pipes hang from ceilings and stop short of the floor.
3. Floor litter goes on walkable tops only, at about one item per five cells. It never sits on
   gameplay cells, doorways or solid cells (this is tested).
4. A shrine stands behind every weapon pedestal. Landmarks keep clear of grapple anchors.
5. The boss arena carries no projectile-like decoration. The single rune landmark is deep,
   unlit and still.

## Typography and UI

- **Typeface:** the system monospace, bold for titles and normal for body text. No web fonts.
- **Size:** `max(11 px, 3.6 × scale)`, or ×1.25 with Large text. That is 11–12 px at 720p and
  15–16 px at 1080p (checked in the evidence renders).
- **Colours:** text parchment `#e8dcc0`, secondary `#9a8c7c`, titles and selection gold
  `#f0c060`, accents ember `#f08a30`, destructive choices red `#e0463c`.
- **Components:**
  - a forged-iron 9-slice frame with 8 px corners at screen scale;
  - an ember cursor;
  - a gold divider;
  - zone emblems (16×16);
  - the JUMP logo.
- **Layout:**
  - lists are left-aligned with values right-aligned;
  - a help box sits under each options page;
  - the title panel is on the left, with the save preview on the right;
  - the confirm dialog defaults to No.

## Motion

| Element | Motion | Under Reduce motion |
|---|---|---|
| Gears | 5 / 8 fps | Still |
| Bellows | 3 fps | Still |
| Banners | 2 fps | Still |
| Flames | 6–8 fps | Unchanged |
| Ambient particles | Up to 90 per room, drawn from time alone | Slower and smaller |
| Home scene | Drifts at 3 and 7 px/s | Frozen |
