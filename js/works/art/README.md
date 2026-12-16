# MV-04 world art: the contract

MV-04 takes the approved B3 look ("The Lower Jaw", `../b3/`) to every room, actor, prop and screen
of *The Unending Works*. Everything here is **presentation only**. Nothing here may read input or
write simulation state.

## Where things plug in

| What | File | Hook |
|---|---|---|
| A room's backdrop, terrain, light and foreground | `rooms/<ID>.js` (one per room) | `export default { bake, terrain, back, light, world, front, sceneArt }` |
| District painters, palettes and motifs | `districts/<name>.js` | imported by the rooms |
| Enemies, NPCs, Registrar, props | `actors/*.js`, registered in `actors.js` | `FOES`, `BOSSES`, `PROPS`, `FRAMES` |
| Tile access | `grid.js` | `f.grid` |
| Wiring (do not edit casually) | `../view/look.js`, `../../render/renderer.js` | |

A room whose module is `null` keeps its pre-MV-04 environment. B6 (`rooms/B6.js`) routes to B3
and must stay pixel-identical.

## Room module

```js
export default {
  bake(f) { return state },   // optional. Runs once per room visit (cached for the last 4 rooms).
                              // Build canvases here (makeCanvas from ../../core/art.js), never per frame.
  terrain(f, state) { return canvas },  // REQUIRED. A level.width x level.height canvas with every
                              // collision tile drawn (see the vocabulary below). Drawn at world (0,0).
                              // Rebuilt when a secret wall breaks (f.grid.version changes).
  back(g, f, state) {},       // REQUIRED. Screen space (480x270). Must paint every pixel: it replaces
                              // the clear. Parallax planes, sky, far architecture, slow motion.
  light(g, f, state) {},      // optional. Screen space, after the terrain (dust, shafts, haze).
  world(g, f, state) {},      // optional. World space (camera applied), after the terrain and before
                              // props, foes and the hero: animated machinery on the back plane.
  front(g, f, state) {},      // optional. World space, after every actor and effect: foreground
                              // occluders. Sparse, never over a landing, a hazard, a foe or the hero's
                              // usual path; keep them dark and partly open.
  sceneArt() { return { ch_spikes: [...] } },  // optional ART frames swapped in while the room's
                              // animated tiles draw (only if you replace those frames).
};
```

`f` (frame context): `{ id, world, level, cam: {x, y}, t, grid, opts, view: {w: 480, h: 270}, noHud }`
- `t` is simulation time in seconds. All motion derives from `t`, so a replay draws the same frames.
- `opts` holds the player's presentation settings. Respect them:
  - `parallax: 'full'|'reduced'|'off'`. Reduced scales parallax by half; off pins far planes.
  - `reduceMotion`: slow or stop ambient motion.
  - `reduceFlashes`: no flicker.
  - `highContrast`: darken everything behind the play plane.
  - `detail: 'high'|'low'`.
- `grid`: `kind(c, r)`, `solid(c, r)`, `glyph(c, r)`, `authored(c, r)`, `cols`, `rows`, `version`. See `grid.js`.

### Tile vocabulary the terrain must draw

| Kind | Rule |
|---|---|
| `solid` | Solid rock. |
| `oneway` | A plank you can jump through. Its top edge must read as a surface. |
| `cracked` | A secret wall. It must stay discoverable: hairline cracks, as before. |
| `reinforced` | Visibly banded. |
| `spike` | Direction comes from `glyph`. Pointed, hot accent; the danger must be unmistakable. |
| `slag` | A molten pool. |
| `anchor` | A Hook ring. Every one must be visible. |
| `crumble`, `gate` | Paint as air. They are drawn live (the default art, or `PROPS.crumble` / `PROPS.gate`). |

Shutter (`H`) and ladder (`:`) cells are drawn live by the prop layer. `grid.authored` shows where
they are, so the terrain can frame them.

## District painters (the usual way to write a room)

Most rooms are written with their district painter: `export default D.room({ far, mid, wall, near,
terrain, k, tiles, live })`, from `districts/intake.js`, `vertebrae.js` or `registry.js`. `D.room`
returns a complete module honouring `opts`. The bible (`BIBLE.md` §9) documents the planes, the `P`
plane helper, `terrain(g, T)` (drawn over the cached terrain), `k` (parallax factors), `tiles`
(per-room terrain overrides) and `live.{back, world, front, light}` (per-frame motion). Each painter
file documents its full API at the top.

## Rules

- **Deterministic, presentation only.**
  - Never call `Math.random`. Gameplay draws from it.
  - Hash positions instead: see `hash` in the district files.
  - Never write to `world`, `level`, `player` or any entity.
- **Readability first.**
  - Landings, exits, hazards, anchors, projectiles and threats must read at native 480x270, and must not rely on colour alone.
  - The play plane is lighter and crisper than the backdrop. Backdrops sit back in value and saturation.
  - Gold `#ffca42` and milk `#fffbd5` are for surfaces and interactables. Fire `#ff4c26` is for threat and telegraphs. Ice `#88fffa` is for the player's side. Do not spend these accents on decoration.
- **Pixel discipline.**
  - Integer coordinates and hard clusters, with the ink outline `#171931` where B3 uses it.
  - No smoothing or blur. No automatic gradients standing in for drawing; banded dithering is fine.
- **Protected B3.**
  - Hero, Runner, Palm/Lookout, Counterweight and operator, levers, orbs, and B6's terrain and backdrop are approved art.
  - Do not edit `../b3/`. Staging around them is fine.
- **Budget.**
  - `bake` + `terrain` should take under ~150 ms per room (B1 is 1440x2720).
  - Per-frame hooks should stay under ~1.5 ms at native resolution in headless Chromium.
  - Reuse baked canvases. Never allocate canvases per frame.
- **Geometry.**
  - Never edit `../room-maps.js` (generated) or any simulation file.
  - If a room's art would be much better with a geometry change, write the proposal in your notes (room, reason, cells). The lead decides, and challenge equivalence is checked separately.

## Seeing your work

```
PORT=8080 node tools/serve.mjs &     # once, from the worktree root (same default as npm start)
PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core \
  node tools/works/art/shots.mjs A1,A2 --out dist/mv04/shots/<you>
```

This writes the native 480x270 frame and a x3 enlargement of every camera cell, plus `whole.png`, the room stitched at native scale. Pass `--hud` for HUD screenshots. To see the room in the browser, open `http://127.0.0.1:8080/?works=new&noscene&room=A2`. For actor sheets use `node tools/works/art/sprite-sheet.mjs <actor>` (strips, sheets, GIFs, hitbox overlay, lint; no browser needed) and `node tools/works/art/lint.mjs` for the cast lint.
