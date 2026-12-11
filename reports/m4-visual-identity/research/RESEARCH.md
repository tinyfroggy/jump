# M4 research: principles, lessons and where they were applied

**What this research is based on.** This is desk research from established, widely published
game-art and UI practice: developer talks and postmortems, and the reference games as played
experiences. No web pages were fetched for this milestone, so no external URLs are cited.
Nothing was copied from any game: no sprite, tile, screenshot, palette file, font, sound or
music. The reference games informed principles only. Every asset in JUMP was drawn or
synthesised for this project (see `licensing/PROVENANCE.md`).

Each lesson below is followed by where it lives in the shipped build.

## 1. Readability first: precision-platformer lessons (Celeste)

- **Traversable surfaces must be consistent.** Every solid tile in a zone shares one material
  and a lit top edge. Nothing in the background may carry a bright horizontal edge.
  *Applied:*
  - `drawTerrainCell` draws top, under and wall variants with a 1 px `k` outline on exposed
    sides.
  - Back-wall tiles use only the dark half of the ramp (asset brief, rule 2).
  - Broken background pillars end ragged rather than capped, so their caps don't read as
    ledges (concept-review fix).
- **Hazards own their colour.** Slag orange and spike red are never used at full strength by
  decoration. *Applied:*
  - The gameplay colour language is reserved in `js/env/palettes.js`.
  - Glowing grates were removed from wall kits after both judges read them as ledges.
- **Silhouettes must survive speed.** The player, enemies and pickups are the brightest and
  most saturated elements on screen. *Applied:*
  - Back planes are pushed toward each zone's fog colour (`PLANE_MIX`, `wallFog`).
  - The vignette is drawn before entities, so gameplay sprites are never darkened.

## 2. Layered depth and foreground/background separation (Dead Cells, Hollow Knight)

- **Separate planes with value as well as parallax.** Far layers are darker and lower in
  contrast. Mid layers sit between them and the play space, and the play space has full
  contrast. *Applied:*
  - Four planes: `deep`, `back`, `mid` and `front`, mixed 0.62, 0.42, 0.22 and 0 toward the
    fog.
  - Two screen-space parallax layers (`far` 0.18, `mid` 0.42 of camera motion) plus the room's
    own back wall.
- **Parallax must never touch gameplay.** *Applied:*
  - Parallax is computed from the drawn camera only, and drawn at whole-pixel offsets
    (`tileLayer`), so it does not shimmer.
  - The simulation camera, mouse-to-world conversion and collisions are untouched.
  - Settings offer full, reduced or off, and Reduce motion caps it at reduced.
- **Environmental motion must be gentle and purposeful.** *Applied:*
  - Only machinery animates: gears, bellows, banners, furnaces, lamps.
  - Ambient particles (dust, steam, embers, ash, motes) are stateless functions of time, so
    they cost no simulation state.

## 3. Material density and storytelling through architecture (Blasphemous)

- **Each place should say what it was.** *Applied:* `js/env/room-art.js` gives every room a
  story line and landmarks:
  - the Gatehouse tally marks and banners;
  - the bellows that still heave;
  - forge anvils and moulds;
  - helmets of failed candidates in the Slag Works;
  - the Examiner's statues and the empty throne.
- **Compose, don't scatter.** *Applied:*
  - `js/env/compose.js` places structures at an irregular rhythm, at least 6 columns apart.
  - Ceiling details appear only under thick ceilings.
  - Floor litter is limited to about one item per five cells, never on gameplay cells.
  - Landmarks take the best-scoring free spot.
  - Composition is seeded by room, zone and direction, so it is stable between visits and
    builds.

## 4. Colour scripting and dramatic light (Katana ZERO, Hollow Knight)

- **Give each zone a temperature and let the climb read as a colour journey:**
  1. cold slate (Gatehouse)
  2. grey-blue iron (Bellows)
  3. ember brick (Forge)
  4. ash and molten glow (Slag)
  5. violet and gold (Spire)
  6. oxblood (Heart)

  *Applied:* `ZONE_PALETTES`, `ZONES[*].fogTint` and the generated zone ambience.
- **Pixel-art light should be pooled and soft-stepped, not a smooth airbrush.** *Applied:*
  - Additive light sprites are built from 16 faint bands, so steps sit below visibility while
    pixels stay square.
  - Flicker comes from deterministic value noise. Reduce flashes makes lights steady.
  - Light shafts come only from windows and glass.

## 5. Menus and UI identity (Katana ZERO, Hollow Knight)

- **The menu is part of the world.** *Applied:* the title screen is an animated night scene of
  the Crucible Spire with rising embers. While it is open the simulation is neither stepped nor
  drawn.
- **One frame language.** *Applied:*
  - A forged-iron 9-slice frame, an ember cursor, gold titles, a divider and zone emblems are
    used across the title, pause, settings, banners, zone cards and the completion screen.
- **Controller-first navigation.** *Applied:*
  - Everything is reachable with up/down, left/right (change value), confirm and back.
  - Mouse hover and click are supported too.
  - The title cannot be dismissed by mistake.
  - Destructive choices default to **No**.

## 6. Accessibility

*Applied:*
- Reduce motion (parallax capped, ambience calmer, machinery still).
- Reduce flashes (hazard flash at 35%, steady lights).
- Screen shake from 0 to 10, where only the drawn offset is scaled and the random draws stay
  identical.
- Particles: full, reduced or off.
- High contrast.
- Large text (1.25x).
- A frame counter.
- Remappable keys and buttons with conflict swapping, and a stick deadzone.

## 7. Performance-conscious Canvas rendering

*Applied:*
- Static parts of each room are baked once into a back and a front cache.
- An LRU of 3 rooms is kept.
- Parallax layers are cached per zone.
- Light sprites and the vignette are cached.
- Per frame the renderer blits the visible slice and adds a bounded number of animated props,
  lights and particles.
- All numbers are in `engineering/PERFORMANCE.md`.

## 8. Tooling considered

| Tool / approach | Decision | Why |
|---|---|---|
| External editors (Aseprite, LibreSprite, Tiled, LDtk) | Not adopted | Rooms are authored as glyph maps that the gameplay already validates. Sprites are indexed text grids recoloured at bake time, which keeps the build dependency-free and reviewable in diffs. An editor would add a binary-file round-trip without improving the delivered game. |
| Hand-placed decoration per room | Replaced by a deterministic composer plus per-room landmarks | 20 levels × 3 candidate directions would be unmanageable by hand, and the composer applies the readability rules everywhere. |
| Indexed "ramp" sprites | Adopted, built for M4 | One modular kit becomes five zones and three directions. `tools/env/sprite-check.mjs` validates all 91 sprites. |
| Pre-rendered music files | Not used | Music is synthesised live in Web Audio. Nothing is licensed and there is nothing to download. |
| Web fonts | Not used | System monospace only, so no font licensing is involved. |
