# M4 asset provenance and licensing

Every asset in JUMP M4 is original to this project. No third-party art, sprites, tiles, fonts,
music, sound effects, shaders or code libraries are used. The game has no runtime dependencies.

| Asset | Files | Origin |
|---|---|---|
| Environment sprites: terrain, back walls, parallax layers, architecture, story props (91 in total, with UI) | `js/sprites-env-terrain.js`, `js/sprites-env-layers.js`, `js/sprites-env-arch.js`, `js/sprites-env-story.js` | Drawn for this project as indexed text sprites. Production was delegated to an AI drawing model (OpenAI Codex, `gpt-6.2-sol`, at the project owner's standing instruction for sprite work), working from `art-direction/asset-library/ASSET-BRIEF.md`. Each sprite was then reviewed, validated by `tools/env/sprite-check.mjs` and refined in-engine. The brief forbids imitating any existing game. |
| UI sprites: frame, cursor, divider, zone emblems, logo, tower | `js/sprites-ui.js` | Same as the environment sprites. |
| Recolouring, composition, lighting, parallax, home scene | `js/env/*.js`, `js/ui/home.js` | Code written for this project. |
| Music and ambience | `js/core/music.js` | Synthesised at run time from Web Audio oscillators and filtered noise. No samples or recordings. The melodies are generated from per-zone scales and a private seeded generator, so nothing is transcribed from existing music. |
| Sound effects (M1–M3, unchanged; now routed to the SFX bus) | `js/core/audio.js` | Synthesised at run time. |
| Typeface | (none) | The player's system monospace font, via CSS `ui-monospace, monospace`. Nothing is shipped. |
| Earlier sprites: player, weapons, enemies, boss, chapter tiles (M1–M3) | `js/sprites.js`, `js/sprites-chapter.js` | Original to the project, unchanged by M4. |

## Reference games

Blasphemous, Dead Cells, Katana ZERO, Celeste and Hollow Knight were studied for principles
only (see `research/RESEARCH.md`). No screenshots, assets, palettes or text from them are
included in the game or in this archive.

## Excluded from the archive

The archive leaves out:

- personal gameplay analytics (only scripted-bot exports, clearly labelled, appear in
  validation);
- credentials;
- dependency caches;
- Git history;
- unrelated user files.
