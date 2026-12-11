# M4 asset brief: environment, story and UI sprites

Game: JUMP, an original 2D pixel-art action platformer. Native view is 480x270 pixels, shown at
an integer scale only. Tiles are 16x16. The player is a 12x16 blue figure (#5fb0ff).

Setting: **The First Trial**, an examination held inside an abandoned foundry-temple. Candidates
climb through five zones to face the Examiner, a stone-and-gold construct. The foundry once
forged the weapons the candidates use. It is long abandoned, but its machinery still breathes on
its own. All art must be ORIGINAL. Do not copy or imitate any existing game's sprites, tiles,
logos or characters.

## Zones (one modular kit, recoloured per zone)
| id | name | material identity | story |
|---|---|---|---|
| gate | The Gatehouse | big dressed ashlar blocks with mortar, flagstone tops, crimson Trial banners, torches | pilgrims' entrance; tally marks of past candidates |
| bellows | The Bellows Shafts | riveted iron plates, bolts and seams, grated catwalk tops, copper pipes, steam | vertical machinery that still pumps by itself |
| forge | The Forge Halls | small fired bricks in courses, soot, iron edge strips, anvils, furnaces | weapons were forged here; abandoned mid-work |
| slag | The Slag Works | rough cooled slag and clinker rock, porous, cracked, ash crusts | waste, collapse; discarded helmets of failed candidates |
| spire | The Crucible Spire | carved dark stone with gilded inlay lines, stained glass, watching eye sigils | the ritual ascent to the Examiner |
| heart | The Crucible Heart (boss arena) | crimson stone, gold, rune circles, a giant crucible | where the Examiner waits |

## Indexed ("ramp") colour symbols
Ramp sprites have NO palette. They are drawn with these symbols and recoloured per zone
(see `js/env/palettes.js`; previews come from `tools/env/sprite-check.mjs`):

| symbol | meaning |
|---|---|
| `.` | transparent |
| `0` to `7` | main material from darkest (`0`) to lightest (`7`) |
| `a` / `b` | secondary material, dark / light (banner cloth, copper, iron, gold trim) |
| `c` / `d` | tertiary material, dark / light (moss, steel, bronze, glass) |
| `e` / `f` | emissive, dim / bright (fire, lamps, furnace mouths, glass glow) |
| `k` | outline / deepest shadow |

Light comes from the **top left**: lighter values sit on top-left edges and darker values on
bottom-right edges.

## Readability rules (very important)
1. **Solid terrain must read as solid.** Use the full ramp, a bright lit top edge, and clear
   block shapes.
2. **Back-wall tiles and parallax layers must read as background.** Use LOW contrast and only
   the dark half of the ramp: `0`-`3` for back walls and far layers, `0`-`4` for mid layers.
   There must be no bright horizontal edges that could look like a platform.
3. **No decoration may look like a gameplay object:**
   - no small round bright dots that could read as projectiles
   - no spikes pointing up from the floor line
   - no hearts or diamonds that could read as pickups
4. **Avoid the gameplay colours.** Emissives (`e`/`f`) are for glows only, used sparingly: a
   lamp flame, a furnace mouth, glass.
5. **Clean pixel art.** No anti-aliasing noise, no dithering checkerboards over large areas,
   and readable silhouettes at 1x. Tileable sprites must tile seamlessly; check the edges.
6. **Animation frames keep the same silhouette** unless motion is the point (gears rotate,
   banners sway, flames flicker).

## File format
Plain JS files loaded by a `<script>` tag. Every file starts with a one-line comment, then:

```js
Object.assign(window.SPRITES_ENV = window.SPRITES_ENV || {}, {
  t_gate_wall: {
    w: 16, h: 16,
    frames: [
      [
        "5566555565555665",
        // ... exactly h strings of exactly w characters
      ],
      // ... exactly n frames
    ],
  },
  // fixed-palette sprites (UI only) add: palette: { ".": null, k: "#1a1423", ... }
});
```

The exact keys, sizes and frame counts are listed in `tools/env/manifest.mjs`. Do not add keys
or rename them.

Validate the files and render the previews with:

```
node tools/env/sprite-check.mjs <group> --partial --sheets /tmp/<somewhere>
```

Look at the PNG sheets. Every zone palette is applied, so check readability in all six zones.
