# M4 engineering: how the visual layer is built and why it cannot change gameplay

## Isolation guarantees

| Guarantee | How | Checked by |
|---|---|---|
| The simulation is untouched | Nothing in `js/env/`, `js/ui/home.js`, `js/ui/chrome.js`, `js/ui/pages.js` or `js/core/music.js` is called from `step()`, except the bake. The bake draws pixels into the room canvas from the same glyph map and reads no simulation state. | All 23 Node validation checks, the 44 measurements and every run result are identical to M3. The browser determinism hashes are identical at 30, 60 and 144 Hz, native RAF and jittered timing. |
| No gameplay randomness is consumed | Composition, ambience, flicker and the home scene all use hash-based RNG (`js/env/rng.js`). Music uses a private mulberry32. | `tests/m4.test.mjs`: draw calls for all 20 levels and the home scene make **0** `Math.random` calls. |
| Effect toggles change only what is drawn | Screen shake scales the drawn offset; the `rand()` call is kept. Particle reduction draws a subset; particles still exist and update. Reduce flashes scales only an overlay alpha. | `tests/m4.test.mjs` checks shake call counts and identical player state under different FX settings. |
| Parallax never touches aim or collisions | Parallax is computed from the drawn camera (`cameraView`). Aim resolves through `world.cam`, and collisions use the level grid. | The framerate hashes, which include per-step aim and position. |
| The menu never runs the simulation | `main.js` runs `stepMenu` only while a menu is open. The title draws the home scene and does not draw the world. | `tools/m4/browser-m4.mjs`: with the pause menu open and fire, sword, move and click held, the player, time, shots and projectiles are all unchanged. |
| Training is isolated | Developer tools change session tuning only. Leaving training for the chapter or the tutorial restores the approved tuning. Nothing is written to storage. | `tools/m4/browser-m4.mjs`: localStorage is byte-identical after training, tuning is restored on leaving and after a reload, and analytics are untouched. |
| Saves stay compatible | `jump.trial.v1` is unchanged. Settings are a new key, `jump.settings.v1`, validated field by field. The older `jump.loadout`, `jump.switchMode` and `jump.stick` keep their owners. | `tests/m4.test.mjs`: corrupt or partial settings fall back, and other keys are untouched. `browser-smoke` passes 19/19. |

## Render order (per frame, `js/render/renderer.js`)

1. **Title open:** `drawHome`, then present, then the menu and the frame counter. Stop.
2. `drawEnvBack`: the zone fog fill plus the far and mid parallax layers, in screen space.
3. Translate to the drawn camera, then `drawEnvWorldBack`:
   - the visible slice of the baked back cache: the deep plane, back wall, ruined edges,
     back props, shafts and fog;
   - animated props;
   - additive lights;
   - stateless ambient particles.
4. `level.canvas`: the baked terrain and the gameplay tiles. Terrain uses `drawTerrainCell`
   zone variants; spikes, slag, gates and the rest are unchanged.
5. `drawEnvWorldFront`: front-plane litter, at mid tone.
6. Vignette, drawn **before** entities so gameplay sprites are never darkened.
7. Entities, effects, then the HUD on the full-resolution canvas (banners, zone cards, death
   rim, results), then menus, then the frame counter.

## Caching

- **Room cache:** an LRU of 3, keyed `room|direction|detail|contrast`. It stores the
  composition plus the back and front canvases, and is stored on the level as a non-enumerable
  `__env`, so saves and snapshots never see it.
- **Kit cache:** baked sprite frames per `direction|zone|plane|key`.
- **Parallax layers:** cached per zone and layer, pre-dimmed.
- **Light sprites:** cached per radius and colour. The vignette gradient is also cached.
- **Invalidation:** `clearKitCache` and `clearEnvCache` run on a direction change (developer
  `?artdir=`). The bake reruns when `level.dirty` is set (cracked walls).

## Files

| File | Role |
|---|---|
| `js/env/palettes.js`, `direction.js`, `zones.js` | Colour data, the three art directions, zone identity (name, emblem, motto, light, fog, ambience) |
| `js/env/kit.js` | Recolours the indexed sprites per zone, plane and direction |
| `js/env/compose.js`, `room-art.js` | Deterministic room composition and per-room landmarks and story |
| `js/env/env.js` | Environment renderer: caches, parallax, lights, ambience, vignette, terrain cells |
| `js/core/settings.js`, `fx.js` | Settings schema, persistence, and presentation scalars |
| `js/core/audio.js`, `music.js` | Audio buses, generated music and ambience |
| `js/core/input.js` | Remapping additions: `rebind`, `export`/`apply`/`reset`, reserved keys |
| `js/ui/menu.js`, `pages.js`, `chrome.js`, `home.js`, `fps.js` | Menus, option pages, UI chrome, home scene, frame counter |
| `js/chapter/render.js` | Zone-aware terrain bake, banners, zone cards, death rim, completion panel |
| `js/sprites-env-*.js`, `js/sprites-ui.js` | Original sprite data (91 sprites) |
| `tools/m4/*.mjs` | Evidence capture, performance, M4 browser checks, gallery |
| `tests/m4.test.mjs`, `tests/m4-pad.test.mjs` | 23 new tests |
