# The game's JavaScript: where things live

Plain ES modules, no build step. `index.html` loads the classic sprite scripts in `js/sprites/`, then
`js/main.js`, which imports everything else. The tests are laid out the same way: see `tests/README.md`.

```
js/
  main.js            the entry: canvas, loop, menus, and the hand-off to the Works (js/works/run.js)
  game.js            the sandbox simulation (stations, tutorial) that the engine below was built on
  config.js          approved gameplay defaults (view size, camera, HUD, move numbers)
  tuning.js          the numbers behind weapons, sword, machine gun and other approved tuning
  sprites/           pixel sprites as classic scripts that fill window.SPRITES (loaded by index.html, in order)
  core/              the platform: input, settings, storage, mixer, music, art baking, small maths
  world/             collision and the level grid: physics, props, effects, hitstop
  entities/          the player, practice targets, hostile projectiles
  abilities/         the sword (a permanent ability, never a weapon)
  weapons/           the arsenal and each gun, the Hook, projectiles, recoil
  render/            camera, the low-res screen, the main renderer
  env/               environment art: parallax, composed back walls, room scenes, zone palettes
  ui/                menus, HUD, settings pages, the home scene, shared theme
  levels/            the sandbox test stations and the tutorial course
  chapter/           The First Trial (an earlier mode that the Works still builds on): rooms, boss, saves
  works/             THE UNENDING WORKS, the game that ships (below)
```

## `js/works/`

```
works/
  run.js             the mode itself: state, the update loop, doors, pickups, rests, the map, the ending
  run/               helpers for run.js: room parsing (run-room), cast warming (run-warm), trials,
                     objectives, saving (run-persist), pieces, banner, UI states and collect (run-ui)
  save.js            progress save, one record per map
  lore.js            words: dialogue, reactions, lore plates, the two scenes (data)

  rooms.js           room list and metadata (ROOM_ORDER, ROOMS)   } data files. Their paths are used by the
  room-maps.js       the room maps. GENERATED, never hand-edited  } editors, tools/ and the open-PR checks,
  custom-data.js     what the editors saved. Written by the editors } so they stay at the top of works/.

  bosses/            registry.js (registerBoss), one file per boss (abbess, counterweight, matron,
                     registrar, scrivener, weighmaster), fight.js and moves.js (the runner for editor-made bosses)
  foes/              roles.js (the six enemy roles), glyphs.js (map glyph per enemy, also read by the map
                     builder, so it imports no generated data), extra.js (the thin registry that imports the
                     extra foes one per file: hanged, flayer, crier, cantor, veil, hound, mimic,
                     censer, spindle, reaver, moth, kiln, lantern), extra-tuning.js, smart*.js
  abilities/         hook.js (the Hook), modules.js (equipable modules)
  world/             layout.js (the world map), traps.js (spikes, bridges, bells), room-sound.js, progress.js (doors and locks: can it be finished?),
                     bestiary.js (the ?bestiary dev room), showme.js (the 1v1 test arena), showme-art.js (its pictures)
  view/              render.js (world drawing), ui.js (input for dialog, map, rests), title.js, look.js (B3 look)
  custom/            custom.js (read the editors' data), art.js (their drawings in the game), art-anim.js,
                     drawing-check.js (palette keys and pixels: one rule for every gate)
  playdata/          analytics.js (local logs), observe.js (what the player does, per frame)
  art/               the Astra art: actors, astra (room painter), rooms (art/README.md, art/BIBLE.md)
  audio/             the Works audio engine, score, instruments, ambience (audio/index.js is the way in);
                     pack.js + clips.js play the Strudel-rendered files in audio/game/ (DEVELOPMENT.md)
  b3/                the B3 "Lower Jaw" art direction used by view/look.js (b3/README.md)
```

## Rules that keep it tidy

- **A feature's files live in its folder.** A new boss goes in `works/bosses/`, a new foe in
  `works/foes/`, a new room's art in `works/art/rooms/<id>.js` (see `AGENTS.md` › Avoiding conflicts).
- **Prefer a new file to a longer shared one.** Register it in the shared list, one entry per line.
  No hand-written `js/` module may exceed 1200 lines: `tests/architecture.test.mjs` enforces the
  ceiling (classic sprite scripts, generated `room-maps.js` and editor data are excluded). Split
  along a clean seam instead of growing a giant file; the ceiling may only go down.
- **Dependencies point down.** `works/*` may import the engine folders (`core`, `world`, `entities`,
  `abilities`, `weapons`, `render`, `env`, `ui`, `chapter`). The engine does not import from `works/`,
  except five files that already do: `chapter/render.js`, `render/renderer.js`, `ui/chrome.js`,
  `ui/menu.js`, `ui/pages.js` (and `main.js`, which wires everything). The architecture test pins
  that list; do not add to it.
- **Keep the three data files where they are** (`rooms.js`, `room-maps.js`, `custom-data.js`). Never
  hand-edit the last two.
- **Classic sprite scripts** (`sprites/`) are not modules: they are listed, in order, in `index.html`.
  Add a new one there, and to `tests/support/harness.mjs` if the simulation needs it. The architecture
  test fails if the two lists disagree beyond the commented allow-list of environment/UI scripts the
  Node simulation does not load.
- **New enemy wiring:** register a foe in every place `.agents/skills/jump-enemy-art/references/wiring.md`
  lists. `tests/works/foes/wiring.test.mjs` checks all of them (`FOES` actor hook + `actors/index.js`
  import, `registerEnemyKind` + `EXTRA` tuning, `FOES`/`EXTRA_KINDS` roles, `FOE_OF`/`AIR_FOES` glyphs, editor
  `FOE_KINDS`/`GLYPHS`, `custom-apply.mjs` `BASE_GLYPHS`/`GROUND_BODIES`/`AIR_BODIES`, `AUTHORED`,
  a `registerActorPose('wk_<stem>', ...)` provider, a `visualParts` case in `entities/hitboxes.js`
  and `fit-hitboxes.mjs` shape data) and prints the missing file and line to add. Run
  `node tools/works/art/fit-hitboxes.mjs` after adding the sheet and `--check` to confirm `SHAPE_DATA` is current.
- **Logic that needs no browser** stays free of `document` and `window`, so Node tests can import it.
- `tests/architecture.test.mjs` fails when an import points at nothing, when a sprite script is
  missing from `index.html`, when the harness sprite list drifts from `index.html`, when a reserved
  accent colour (`js/core/palette.js`) is redefined as a constant, or when a file lands outside the
  folders above.

## Drawing APIs: which one to use

| API | Use it for | Examples |
|---|---|---|
| String rows + palette (`window.SPRITES` in `js/sprites/*.js`, baked by `js/core/art.js`; defaults in `js/core/sprite-defaults.js`) | Small sprites loaded by `index.html` as classic scripts: hero/chapter sprites, Works fallback icons, pickups, effects. Each character in a row is one palette key. | `js/sprites/works.js`, `js/sprites/chapter.js` |
| Pixel buffer `Bits` (`js/works/art/astra/cast.js`: `paint(w, h, fn).outline(ink).canvas()`, `P`, `put`, `box`, `cord`) | Cast actors, bosses, projectiles and room art painted pixel by pixel with the shared cast palette. | `js/works/art/actors/*.js`, `js/works/art/astra/*.js` |
| Direct-canvas primitives (`js/works/b3/masonry.js`: `box`, `plate`, `stamp`, `cord`, and the `paint` helpers) | B3 "Lower Jaw" rooms, figures and simple masks built from boxes, stamps and cords; B3 figures may combine this with `cast.js` helpers. | `js/works/b3/b3.js`, `js/works/b3/figures.js` |
