---
name: jump-sculpt-art
description: Sculpt and animate detailed dark-fantasy pixel characters, enemies, and bosses for JUMP · The Unending Works using js/works/art/astra/sculpt.js (3-4 chamfer distance-field AO/rim/ridge shading, Bayer-4 ordered dithering on B3 ramps, z-buffered 2.5D height-field banking, and crisp B3 ink outlines).
---

# JUMP sculpt.js art

Read the repository rules (`AGENTS.md`) and pair this skill with `.agents/skills/jump-enemy-art/SKILL.md` for encounter silhouette and readability craft. Reference [sculpting patterns](references/patterns.md) and inspect `js/works/art/actors/crucible.js` (grounded) and `js/works/art/actors/oculist.js` (aerial) as working examples.

## Core workflow

1. **Separate silhouettes by material.** Never merge an entire character into one mask. Build independent `mask(w, h, m => ...)` shapes for each material mass (e.g., cloak, far limbs, torso plate, pauldrons, horned helm, shield, greatsword blade, astrolabe wings). Each mask gets its own chamfer distance field so bevels, rims, and creases read crisply where parts meet.
2. **Shade each mass with `sculptLayer`.** Pick a B3 ramp from `B3_RAMPS` (`bronze`, `obsidian`, `bone`, `cloth`, `ember`, `ice`) and tune `lightX`/`lightY`, `rim`, `ridge`, `ao`, and `dither` so the play plane stays crisp and high-contrast against dark B3 stone vaults.
3. **Use `bankSculpt` for 2.5D motion.** For hovering constructs, shields, wings, or rotating ornaments, pass a sculpted layer through `bankSculpt(layer, angleRad, cx, depthPx)` to get z-buffered 3D foreshortening without sub-pixel blur.
4. **Layer raw pixel accents on top.** Paint small focal details (glowing ember visors, furnace grates, molten blade cores, cooling steam, attack crescents) into a lightweight `{ px, w, h }` overlay layer *after* sculpting so bright accents stay razor-sharp.
5. **Composite, outline, and cache.** Call `compositeSculpt(w, h, layers, { outlineColor: ink, underside: true, flash })` to merge layers in painter's order, add a 1px `#171931` ink outline (plus optional underside weight), and bake a `<canvas>`. Cache every baked frame in a `Map` keyed by `(state, frameIndex, flash, hot)`.

## Strict rules

- **Zero dependencies & deterministic.** Use only `js/works/art/astra/sculpt.js`, `js/works/art/astra/cast.js`, and `js/core/art.js`. Never call `Math.random()` while drawing and never mutate simulation state.
- **Node test-harness safe.** Always bake via `makeCanvas` + `fillRect` (as `sculpt.js` does) or guard `createImageData` when absent, so Node unit tests pass without a browser DOM.
- **Separate world-space telegraphs.** Draw locked B3 corner brackets, floor reach marks, shockwave lanes, and sightlines in the foe's `fx(g, e)` layer rather than baking them into the body sprite.
- **Relentless combat pacing.** Pair sculpted enemies with snappy, multi-ability AI (no sluggish mood-killing rest states). Verify every `play()` sound name exists in Works audio (`tests/works/audio/audio.test.mjs`).
- **Verify live in the Bestiary first.** Register new dev-preview enemies with unused Unicode glyphs in `js/works/world/bestiary.js` (after the `'c', 't', 'e', PALLBEARER` prefix so `tests/works/world/bestiary.test.mjs` stays green), play-test in `/?bestiary`, and show the user live gameplay before opening a PR.
