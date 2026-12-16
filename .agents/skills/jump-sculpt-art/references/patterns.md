# sculpt.js API & Patterns

Module: `js/works/art/astra/sculpt.js` (adapted from `stmn/pixelship`'s MIT-licensed chamfer distance-field shading, Bayer-4 dithering, and height-field banking math for JUMP's B3 palette).

## Exports

- **`B3_RAMPS`**: Pre-tuned 5-step dark-to-light ramps matching JUMP's B3 · The Lower Jaw palette:
  - `bronze`: `#3c1b29 → #633039 → #ad633a → #ebac52 → #ffdf89` (reliquary armor, shields, bells, astrolabe wings)
  - `obsidian`: `#140f23 → #292135 → #47415a → #66748a → #9ea6b8` (dark iron plates, chassis, greaves)
  - `bone`: `#4a2a33 → #754646 → #936054 → #c99878 → #e4c194` (skulls, ribs, horn tips)
  - `cloth`: `#140f23 → #241830 → #3a2540 → #543857 → #7b587a` (tattered capes, cowls, vestments)
  - `ember`: `#631b26 → #a72a39 → #ff4c26 → #ffca42 → #fffbd5` (molten blades, danger cores, fire arcs)
  - `ice`: `#163f52 → #1f7085 → #3eb8c9 → #88fffa → #effffe` (vulnerable openings, cooling vents, player side)
- **`mask(w, h, fn)`**: Creates a `Mask(w, h)` with integer primitives: `.set(x, y, v)`, `.rect(x, y, w, h, v)`, `.oval(cx, cy, rx, ry, v)`, `.line(x0, y0, x1, y1, size, v)`, `.poly(pts, v)`, `.mirrorX(cx)`. Pass `v = 0` to carve negative space (visor slots, wing cutouts, jaw notches).
- **`sculptLayer(mask, w, h, ramp, opts)`**: Runs a 3-4 chamfer distance field (`chamferDist`), computes dome normals + directional lighting + edge rim + crest ridge + concavity AO, applies Bayer-4 ordered dithering, and returns `{ px, height, w, h }`.
  - Default light is top-left (`lightX: -0.58, lightY: -0.72, lightZ: 0.38`).
  - Use lower `dither` (`0.18`) for smooth bone/cloth and higher `dither` (`0.32–0.4`) for hammered bronze/iron.
- **`bankSculpt(layer, angleRad, cx, depthPx)`**: Projects `layer` through a z-buffered 2.5D rotation around vertical axis `cx` using its chamfer `height` field. Ideal for hovering enemies (`±28°`), angled shields (`±18°`), and recoil/dash tilt.
- **`compositeSculpt(w, h, layers, opts)`**: Composites sculpted layers and raw `{ px, w, h }` accent layers in painter's order, adds a 1px B3 ink outline (`outlineColor = ink`), optional double-weight underside (`underside: true`), and optional milk-white hit flash (`flash: true`), returning a baked `<canvas>`.

## Grounded Armored Character Pattern (`crucible.js`)

1. Canvas size `96×72` to `104×80`, anchored at feet centre `(AX, AY)` with a 2px bottom margin for underside ink.
2. Paint layers in strict depth order:
   1. `cloth` cape (billowing behind)
   2. Far leg (`obsidian` greave + `bronze` knee/boot)
   3. Torso breastplate (`obsidian` core + `bronze` trim)
   4. Near leg (`obsidian` + `bronze`)
   5. Horned helm (`bronze` dome + `bone` horns, carved dark visor slot)
   6. Curved shoulder pauldron (`bronze`, high `rim` & `ridge`)
   7. Shield (`bronze` + `bankSculpt` for guard/bash angle)
   8. Weapon (`obsidian` haft + `ember` molten edge)
   9. Raw pixel accent layer (glowing visor slit, chest furnace grate, attack smear crescent)
3. Drive all limb endpoints from shared hip/shoulder pivots so feet stay planted during strides and lunges.

## Aerial 2.5D Construct Pattern (`oculist.js`)

1. Canvas size `80×80` to `88×88`, centred on `(w/2, h/2)`.
2. Build symmetrical masks with `m.mirrorX()` and carve pierced negative space (`v = 0`) inside wings/rings so the silhouette reads at 480×270.
3. Pre-bake 7–9 banked angles (`-28°..+28°`) per wing pose (`hover`, `warn`, `attack`, `dash`) using `bankSculpt`, and select the bank index from `e.bank` (driven smoothly by horizontal velocity and recoil).
4. Layer live rotating halos, furnace vents, and lens flares cleanly over the cached banked sprite.
