# Palettes

![Zone palettes](palettes.png)

`palettes.png` is rendered by the game's own code (`tools/m4/art-sheets.mjs`); the colours come
from `js/env/palettes.js`.

## How the palettes work

Environment sprites are drawn once with symbolic colours and recoloured per zone when they are
baked, so one modular kit produces six zones.

| Symbol | Role |
|---|---|
| `0`–`7` | Main material ramp, darkest to lightest |
| `a` `b` | Trim: banner cloth, copper, iron, ochre, gold (dark / light) |
| `c` `d` | Tertiary: moss, steel, bronze, glass (dark / light) |
| `e` `f` | Emissive: fire, lamps, furnace mouths, glass glow (dim / bright) |
| `k` | Outline and deepest shadow |

The art direction (`js/env/direction.js`) adjusts each palette per plane:
- **Back wall and deep plane:** darkened and pushed toward the zone's fog tint.
- **Parallax layers:** dimmed further with distance.
- **Terrain and front decoration:** keep full value.

The background therefore stays one or two value steps below anything the player can stand on.

## Reserved gameplay colours

These hues belong to gameplay. The environment never uses them at full strength.

| Use | Colour |
|---|---|
| Player | `#5fb0ff` |
| Dash | `#7fe8ff` |
| Enemies and hostile shots | `#ff5fa0` |
| Pickups and reticle | `#fff2a0` |
| Slag hazard | `#ff6a20` |

Zone emissives stay dimmer than these or sit on a different hue. The slag zone is the closest
case: its emissives (`#7a2a10`, `#c8501c`) are darker and redder than the hazard orange. In the
final review the slag ramp was warmed, but its emissives were deliberately left unchanged for
this reason.

## High contrast

The high-contrast option (Settings, then Accessibility):
- darkens the back wall and the parallax layers toward black instead of the fog tint;
- makes menu panels solid.

The gameplay colours above do not change.

## UI palette

Menus and the HUD use a fixed palette (`js/ui/chrome.js`, `UI`):
- near-black panels `#0e0a0e`;
- parchment ink;
- an ember accent for selection;
- gold for titles and records.
