# Provenance

Everything in this build is original work made for JUMP. No assets, code, names, characters,
levels, music or text were copied from any other game. The brief named BLAME!, Blasphemous,
Hollow Knight and Silksong as tonal references only.

| Part | Made by | Where |
|---|---|---|
| Engine, rules, Hook, modules, saves, analytics, doors | Claude (lead) and Claude agents | js/works/*.js, js/core/storage.js |
| Bosses (Counterweight, Registrar) | Claude agent | js/works/boss-*.js |
| Title menu, HUD, map, rest menu, dialog, scenes | Claude agent | js/works/render.js, ui.js, title.js, js/ui/menu.js |
| Tests, reachability analyser, route bot, evidence tooling | Claude agents | tests/works-*.test.mjs, tools/works/* |
| Room layouts for districts A, B and C | Codex (gpt-6.3-astra) | tools/works/rooms-a.mjs, rooms-b.mjs, rooms-c.mjs |
| Sprites (enemies, NPCs, props, icons, bosses, title mark) | Codex (gpt-6.3-astra), pixel data as code | js/sprites-works.js |
| District terrain and backdrops (Intake, Vertebrae, Registry) | Codex (gpt-6.3-astra), procedural | js/env/works.js and js/env/* additions |
| Base game (movement, sword, guns, camera, audio, original modes) | Earlier JUMP milestones | the rest of js/ |

Story text (NPC lines, lore plates, scenes) is in js/works/lore.js. Sounds are synthesised at run
time by the existing engine; there are no audio files.
