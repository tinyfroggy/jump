# Enemy Wiring Checklist

Run `node --test tests/works/foes/wiring.test.mjs` after wiring: for every foe kind it checks every
registration below and prints one line naming the missing file and line to add.

When adding a new enemy `<stem>` with kind `wk_<stem>` and room glyph `<ch>` (pick an unused letter not in `BASE_GLYPHS` in `tools/works/custom-apply.mjs`):

1. **Sprite & render module**: `js/works/art/actors/<stem>.js`
   - Export `<stem>Sprite(state, i)` backed by a `Map` cache.
   - Register its sprite sheet for the art tools (`sheet('wk_<stem>', { group: 'foe', file: import.meta.url, hook: 'wk_<stem>', ...spriteSheet(<stem>Sprite, STATES) })` from `../actors.js`) so `tools/works/art/sprite-sheet.mjs`, `lint.mjs` and the exporter see every state.
   - Register `FOES.wk_<stem> = (g, e, world, t) => { ... return true; }`.
   - Register `FOES.wk_<stem>.warning = (g, e) => { ... }` if it draws world-space telegraphs.
   - Register `FOES.wk_<stem>.dead = (g, e, world, t, { deadT }) => { ... return true; }`.
   - Register its pose provider: `registerActorPose('wk_<stem>', (e, world) => ...)` from `js/entities/hitboxes.js`, sharing the same pose function the drawing calls (the shared clock/motion helpers live in `js/entities/actor-poses.js` / `js/entities/foe-motion.js`; bosses share `js/entities/boss-pose.js`). Add `case 'wk_<stem>':` to `visualParts()` in `js/entities/hitboxes.js` with the sheet id and anchor/offset, then run `node tools/works/art/fit-hitboxes.mjs` to generate its `SHAPE_DATA`. Add an `ATTACK_RULES` entry in `js/entities/hitboxes.js` if it deals contact damage.
   - Import `'./<stem>.js'` in `js/works/art/actors/index.js`.

2. **Behavior & stats**: `js/works/foes/<stem>.js` (import it in order from the thin registry `js/works/foes/extra.js`)
   - Add tuning block `EXTRA.<stem> = { w, h, ... }` to `js/chapter/extra-tuning.js` (the table that module exports; `js/works/foes/extra-tuning.js` is only a re-export shim).
   - If grounded, add `'wk_<stem>'` to `GROUNDED` in `js/works/foes/extra-common.js`.
   - If it has `.warning`, invoke `FOES.wk_<stem>?.warning?.(g, e)` inside `look()` in `js/works/foes/extra-common.js`.
   - Call `registerEnemyKind('wk_<stem>', { w, h, hp, anchored, respawn, init, update, ...look(...), onDeath })`.
   - Add its contact-damage rule to `extraHurts(e)` in `js/works/foes/extra.js`.

3. **Room glyph & editor registration**:
   - `js/works/foes/glyphs.js`: add `<ch>: 'wk_<stem>'` to `FOE_OF` (and `<ch>` to `AIR_FOES` + `AIR_CENTRED` if aerial).
   - `js/works/foes/roles.js`: add `'wk_<stem>'` to `EXTRA_KINDS`.
   - `js/sprites/works.js`: add compact fallback/editor icon `window.SPRITES.wk_<stem>`.
   - `editor/shared/common.js`: add `wk_<stem>: '<Display Name>'` to `FOE_KINDS` and `<ch>: { name, group: 'foe', sprite: 'wk_<stem>', color, air? }` to `GLYPHS`.
   - `tools/works/custom-apply.mjs`: append `<ch>` to `BASE_GLYPHS` and add `<ch>: [w, h]` to `GROUND_BODIES` (or `AIR_BODIES`).
   - `tools/works/author-works.mjs`: add room placement in `AUTHORED` and regenerate `js/works/room-maps.js`.

4. **Tests**:
   - `node --test tests/works/foes/wiring.test.mjs` must pass: it checks the actor file + index import, foes registry, roles, editor `FOE_KINDS`/`GLYPHS`, `custom-apply.mjs` lists and `AUTHORED` entries, plus the `registerActorPose` provider, `visualParts` case and `fit-hitboxes.mjs` `SHAPE_DATA` for every foe and boss kind, and names the missing file and line to add.
   - `node tools/works/art/fit-hitboxes.mjs --check` must pass: `SHAPE_DATA` in `js/entities/hitboxes.js` is current with the sheets.
   - `tests/works/foes/<stem>.test.mjs`: deterministic simulation tests using `tests/support/works-kit.mjs` (`worksSim`) covering sight/aggro, telegraph lock (never retargets), attack execution, counterplay/dodge/deflect/interrupt, stun & Hook behavior, contact damage rules, and death/respawn.
   - `tests/works/foes/<stem>-editor.test.mjs`: verify glyph validation, room editor placement, custom reskin compatibility, and `checkGroundBodies` / `checkAirBodies`.

## Match the behavior to the drawing

Use this section only for gameplay work. Derive decisions from observable player movement, sight, available floor and clearance. Choose the response before showing the warning. Lock its position, height or direction while the player dodges. Define when contact can hurt, what interrupts the action, and when recovery permits a counter. Test both a player who stays and one who moves. The Hound crouches for 0.55 seconds and the Cantor chants for 0.8 seconds. Use each actor's own timer.

Check the audio routing in `js/works/audio/events.js`. For a custom projectile, inspect the branch's `js/entities/hostile.js` and the Spindle Weaver if present. Verify the sprite, returned variant, rotation and trail options exist before using them. Keep friendly returns visibly distinct. Check reduced motion and reskins in the actual room.
