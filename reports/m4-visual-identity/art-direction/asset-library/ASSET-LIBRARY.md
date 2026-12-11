# Asset library

M4 adds 91 original pixel-art sprites, all drawn for this project:

| Count | Kind | Palette | Source |
|---|---|---|---|
| 79 | Environment sprites (terrain, props, parallax layers) | Indexed ramp, recoloured per zone | `js/sprites-env-terrain.js`, `js/sprites-env-arch.js`, `js/sprites-env-story.js`, `js/sprites-env-layers.js` |
| 12 | UI sprites (logo, frame, divider, cursor, tower, emblems) | Fixed | `js/sprites-ui.js` |

All sprites are stored as text rows of palette symbols. They are baked to canvases at runtime,
so the repository has no image binaries. The full list, with sizes and frame counts, is in
`sprites.json`.

## Sheets

All sheets are rendered by the game's own kit code (`tools/m4/art-sheets.mjs`). Each shows the
first frame of every sprite at 2x, with its key and frame count.

| Sheet | Contents |
|---|---|
| `asset-library-gate.png` | The whole environment kit in the Gatehouse palette |
| `asset-library-bellows.png` | The same kit in the Bellows palette |
| `asset-library-forge.png` | The same kit in the Forge palette |
| `asset-library-slag.png` | The same kit in the Slag palette |
| `asset-library-spire.png` | The same kit in the Spire palette |
| `asset-library-heart.png` | The same kit in the Heart palette |
| `ui-library.png` | The fixed-palette UI sprites |

The sheets show each sprite at full value. In the game, the back wall, the deep plane and the
parallax layers are darkened and fogged per art direction (`../palettes/PALETTES.md`).

## Kinds

- **Terrain:** for each zone, `t_<zone>_top`, `_wall`, `_under` and `_back`. These are the edge,
  body, underside and ruined back-wall tiles, with 2 to 4 variants each.
- **Parallax:**
  - `p_<zone>_far` is a far silhouette layer, tiled horizontally;
  - `p_<zone>_mid` is a mid layer (pillars, chains, pipes).
- **Props:**
  - **Animated:** furnace, torch, lamp, gears, bellows, banners and candles.
  - **Story landmarks:** statue, arch, tally marks, helm, rack, anvil, ingots, crucible,
    smokestack, stained glass, eye, notes, throne and rune ring.
  - **Small clutter:** rubble, chains, pipes and vents.
- **UI:** the JUMP logo, the panel frame and divider, the cursor, the title-screen tower, and
  seven emblems (six zones plus the secret rooms).

## Brief

`ASSET-BRIEF.md` is the brief the sprites were drawn to. It covers the indexed colour symbols,
the readability rules and the file format.

## Provenance

The sprites were drawn by an AI drawing model (OpenAI Codex) from the written brief, then checked
by `tools/env/sprite-check.mjs` and reviewed in-engine.
No external images, tiles, fonts or music were used or traced. See
`licensing/PROVENANCE.md`.
