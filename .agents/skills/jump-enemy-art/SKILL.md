---
name: jump-enemy-art
description: Draw and build high-detail dark-gothic enemies for JUMP (The Unending Works) using cast.js procedural pixel art, deterministic tactical AI, telegraphed counterplay, and Art/Room Editor integration. Use when creating a new enemy, redrawing an enemy at high detail, or exporting enemy animation frames.
---

# JUMP Enemy Art & Tactical Craft

Build enemies in **JUMP · The Unending Works** that look like dark sacred-anatomical pixel reliquaries and play like fair, readable tactical puzzles. Reference examples in this repo:

- **Veil Saint** (`js/works/art/actors/veil.js`, `wk_veil` in `js/works/foes-extra.js`) — aerial flanker & predictive diver (`96×80`, 40 frames).
- **Bell Hound** (`js/works/art/actors/hound.js`, `wk_hound`) — grounded stalker & ledge-safe rusher (`88×64`, 40 frames).
- **Marrow Cantor** (`js/works/art/actors/cantor.js`, `wk_cantor`) — ground-anchored column-spell caster (`88×88`, 32 frames).
- **Ossuary Mimic** (`js/works/art/actors/mimic.js`, `wk_mimic`) — disguised shrine with high/low aim lock & shield (`104×88`, 40 frames).

## 1. Visual Direction & Pixel Craft

### Canvas Size & Anchoring
- Paint at **3×–4× the collision box** so ornate anatomy overhangs naturally without bloating the hitbox:
  - Aerial foe: ~`88×80` to `96×80`, centred (`put(g, img, x, y, flip, X, Y)`).
  - Grounded beast: ~`88×64`, bottom-centre anchored (`put(g, img, x, y, flip)` where `y = e.y + e.h`).
  - Tall grounded figure / shrine: ~`88×88` to `104×88`, bottom-centre anchored.
- Keep all frames of a state the **exact same canvas dimensions**.
- Never use semi-transparent pixels inside baked sprite frames (alpha must be `0` or `255`), or Art Editor round-trip export will fail.

### Palette Discipline (14–18 colors, hard cap 62)
Every enemy uses 4–5 tight value ramps plus the shared B3 accents from `P` (`js/works/art/astra/cast.js`):
1. **Ink outline**: deep violet-black (`#110e21` – `#160e22`), applied both internally for crevices and around the whole silhouette via `.outline(ink)`.
2. **Cold iron / stone / patina** (3–4 steps): e.g. `#152235 → #235062 → #438587 → #95c2aa` or `#233445 → #375359 → #63877a → #afc1a0`.
3. **Tarnished brass / bronze / gilt** (3–4 steps): e.g. `#704039 → #b07846 → #f3b84e → #ffe295`.
4. **Anatomical bone / ivory** (3–4 steps): e.g. `#8c4b43 → #ac7157 → #e4c291 → #fff1c4`.
5. **Liturgical cloth / raw tissue** (3–4 steps): e.g. `#281529 → #541f39 → #97243c → #e14c4b → #ff8260`.
6. **Reserved B3 accents** (never waste on idle decor):
   - `P.f` (`#ff4c26` fire): active telegraph, glowing crack/eye/core, lethal warning.
   - `P.g` (`#ffca42` gold) & `P.m` (`#fffbd5` milk): bright specular tip, hit spark, hot core centre.
   - `P.i` (`#88fffa` ice): cool/spent state or player-side contrast.

### Layered Anatomical Drawing (`cast.js`) — Astra Detail Standard
Use `paint(W, H, b => { ... }).outline(ink).canvas()` from `js/works/art/astra/cast.js`. Build every frame **back-to-front** with small helper functions (one per anatomical part: `wings`, `bell`, `skull`, `limbs`, `weapon`, `shrine`):
1. **Back layer**: trailing vestments, tattered ribbons, far limbs, tails, organ pipes, chains.
2. **Core mass**: dark silhouette base (`poly`/`oval`), then mid-tone muscle/cloth/stone, then ribcage/joints/seams.
3. **Articulated motion**: drive all 8 frames per state from a clean periodic wave array (e.g. `const wave = [0, 1, 2, 1, 0, -1, -2, -1]` or `[0, 2, 5, 7, 6, 3, 1, 0]`) so every loop is seamless.
4. **Foreground focal point**: skull/mask/visor, exposed glowing core/heart/eye, and 1 px `gilt`/`ivory`/`P.m` rim highlights.
5. **Silhouette finish**: call `.outline(ink).canvas()` and cache frames in a `Map` (`export function <stem>Sprite(state, i)`).

#### Anti-Sloppy Rules (Mandatory — what separates Astra art from coarse shapes)
- **Never draw a face or skull with a plain oval.** Use a hand-pixelled `b.stamp(x, y, rows, pal)` matrix (15–21 rows, like `veil.js`) or a 10+ vertex sculpted polygon (`hound.js`, `mimic.js`) with explicit cheekbones, sunken `ink` eye sockets, nose bridge, brow cracks, jaw/teeth, and 1 px `ivory` highlights.
- **Never draw chunky, uniform-width cartoon limbs.** Taper every limb segment: thin `2–3 px` dark backing, `1–2 px` shaded bone/brass core, `1 px` specular rim, delicate hooked claws/needles, and small `2×2` joint rondels. Avoid `size >= 5` lines except for heavy structural masses.
- **Never draw plain triangles or rectangles for cloth, armor, or wings.** Use jagged **8–14 vertex polygons** nested in 3–4 value steps (`deep → mid → lit`) with serrated hems, pleated folds, 1 px seam highlights, and individual embroidered gold pixels.
- **Pack in fine 1–2 px anatomical storytelling:** individual curved ribs (`j = 0..4`), coiled organs/viscera (`raw + vein + wet` highlight), crimson veins/sinews wrapping around metal pipes or ribs, loose pixel-by-pixel votive chains (`for j: b.set(...)`), tiny rivets, and subtle cracks.
- **Compare side-by-side against `veil.js` / `mimic.js` / `cantor.js` PNGs** after exporting; if any silhouette looks blocky, blobby, or sparse, refine and re-export before moving on.

### State Silhouettes & World-Space Telegraphs
Design **4–5 unmistakable states** (8 frames each) whose silhouettes read at 1× game scale without needing text:
- **Idle / Watch**: restrained posture, cool or dim eyes/core.
- **Stalk / Alert**: forward lean, active gait/bob, weapon or limbs ready.
- **Telegraph** (`mark` / `crouch` / `chant` / `rattle` / `windup`): dramatic silhouette shift (arms spread, jaw gaping, weapon cocked, cracks flaring `P.f` + `P.m`).
- **Commit / Attack** (`dive` / `rush` / `release` / `burst` / `strike`): maximum stretch/extension.
- **Recover / Spent**: slumped, sagging, dimmed core, visually open for counterattack.

Draw world-space telegraph markers using `cord()` and `box()` with an **ink backing** (`size 2–3` in `ink`, then `size 1–2` in `P.f` / `gold` / `P.m`) so warnings stay legible over busy rooms. Put persistent warnings on `FOES.wk_<stem>.warning = (g, e) => { ... }` so they still draw if a contributor reskins the enemy in the Art Editor.

#### Signature Attack Effects & Custom Projectiles (Never Generic Orbs or Plain Lasers)
- **Never ship bare straight lines + generic `proj_orb` dots** as a ranged enemy's signature ability.
- **Custom animated projectiles:** bake dedicated multi-frame pixel art in `onInit()` onto `FRAMES.wk_<stem>_<proj>` and its ice-cyan deflected counterpart `FRAMES.wk_<stem>_<proj>_returned`, and pass `{ sprite, rotate: true, trail: { back, core, len }, burstColors }` to `fireHostile()`.
- **Layered, theatrical telegraphs:** combine an ink-backed world-space geometric sigil (contracting snare, converging thorns, falling column marks, or chevron tracks) with animated poised weapons/sparks, muzzle snap bursts, and particle/shake payoff on release.

Always implement a custom `FOES.wk_<stem>.dead = (g, e, world, t, { deadT }) => { ... }` that splits, collapses, or dissolves the sprite and respects `ENV_OPTS.reduceMotion`.

## 2. Tactical Behavior Craft (`js/works/foes-extra.js`)

Every enemy must be a **deterministic combat puzzle**, never a dumb contact walker:
- **Zero randomness**: use only positions, velocities, timers, and line-of-sight (`lineOfSight`).
- **Read the player**: respond to distance, elevation, movement direction, grounded vs. airborne state, or room geometry (ledges, walls, headroom).
- **Fair, locked telegraphs**: telegraph for `0.55–0.80 s` with `play('enemyCharge', { e, dur })` (or distinct cue). Lock the target/direction/height on entry and **never retarget** during the telegraph so dodging works cleanly.
- **Clear counterplay**: every attack should have at least two ways to beat it (dodge/reposition, jump/duck, deflect projectile, stun/hook interrupt, or punish the `0.85–1.6 s` recovery window).
- **Contact damage discipline**: specify exact contact rules in `extraHurts(e)` — e.g. only lethal during the committed strike state, or never on touch when projectiles/weapons are the whole attack.
- **Engine integration**: respect `e.stunT > 0`, `e.grabbed` (Hook), `ENV_OPTS.reduceMotion`, `moveBody`, ledges/hazards, and `world.level.isSolidAt`.

## 3. Wiring, Testing & Verification

See [references/wiring.md](references/wiring.md) for the exact checklist of files to touch (`foes-extra.js`, `foes.js`, `art/actors/<stem>.js`, `art/actors/index.js`, `sprites-works.js`, `editor/common.js`, `tools/works/custom-apply.mjs`, `tools/works/author-works.mjs`, and `tests/works-<stem>.test.mjs`).

### Export & Verify Frames
With the dev server running (`JUMP_URL=http://127.0.0.1:8080/`) and `PLAYWRIGHT_CORE` set, run:

```sh
node .agents/skills/jump-enemy-art/scripts/export.mjs <stem> <state1>:8:<fps> <state2>:8:<fps> ...
```

This verifies every frame is non-empty, same-sized, opaque (0 or 255 alpha), <= 62 colors, and byte-identical through `frameCanvas`, then writes `dist/review/<stem>/<stem>.json` (Art Editor import) and `<state><i>.png`.

Before finishing:
1. Regenerate room maps if you placed the enemy in a room: `node tools/works/author-works.mjs`.
2. Run `npm test` and `node tools/works/door-audit.mjs` (must exit 0).
3. Visually inspect the exported PNGs and an in-room playtest screenshot (`/?playtest=<room>`) to confirm silhouette, contrast against the room backdrop, and telegraph legibility at 1× scale.
