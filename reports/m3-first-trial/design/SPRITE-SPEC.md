# M3 sprite request: "The First Trial" chapter

Game: JUMP, a 2D precision platformer (16 px tiles, 480×270 view, integer pixel scaling, no smoothing).

## Output file

Write every sprite into ONE new file: `/home/mrfrog1/dev/jump-m3/js/sprites-chapter.js`.

```js
// Chapter sprites (M3, The First Trial). Same format as js/sprites.js.
Object.assign(window.SPRITES, {
  ch_tile_wall: { palette: { '.': null, k: '#1a1423', ... }, frames: [[ 'row', 'row', ... ], ...] },
  ...
});
```

- Each frame is an array of strings, one string per pixel row, one character per pixel.
- Each character is a key into `palette`. `'.'` maps to `null`, which means transparent.
- Every row in a frame must have exactly the stated width, and every frame must have exactly the stated height.
- **Do not edit any other file in the repository.** In particular, do not touch `js/sprites.js`, `index.html` or `js/core/art.js`.

## Style

Match the existing art in `/home/mrfrog1/dev/jump-m3/js/sprites.js`. Read it first and reuse its conventions:

- dark outline `#1a1423`;
- a limited palette per sprite;
- readable silhouettes at 1× size;
- warm accents `#f6cf75` / `#d39953`;
- the player is teal and coral.

Chapter theme: an abandoned **proving foundry** carved into a mountain. Warm dark stone, brass fittings, chains, and ember-orange glow in cracks and furnace grilles.

Readability rules (gameplay first):

- **Hazards** (spikes, slag) must use a hot, saturated colour (red/orange/white-hot) that is used nowhere else.
- **Enemies** need a distinct silhouette, and an **eye or core in a readable accent**.
- **Telegraph frames** must look clearly different from idle frames (brighter, wider, flashing white or hot pink `#ff5fa0`). Hot pink is the game's "enemy attack" colour; the existing turret orbs use it.
- **Background tiles** must be much darker and lower contrast than walls, so platforms always read as solid.
- **Hurt frames** are mostly white or very light versions of the sprite. Make the silhouette identical to the idle frame.
- All original art. No imitation of existing games' sprites.

## Sprites

`key: W×H px, N frames: description`

### Tiles and level objects

- `ch_tile_wall`: 16×16, 4 frames. Solid foundry stone, as 4 variants that tile seamlessly in any combination. Warm dark stone (base around `#4a3a44` to `#5a4650`). Variant 3 may show a small brass rivet plate; variant 4 a faint ember crack. The top 1–2 rows are a slightly lighter lip, because a top-highlight version is drawn when the tile above is empty. Every edge must tile.
- `ch_tile_top`: 16×16, 1 frame. The same stone with a clear walkable top edge: a bright worn lip on the top 2 rows, for tiles whose upper neighbour is empty.
- `ch_tile_bg`: 16×16, 2 frames. Background masonry far behind the play space. Very dark (around `#1e1722` to `#251c2a`), low contrast, tiles seamlessly.
- `ch_bg_far`: 64×64, 1 frame. A tileable distant backdrop pattern (pillars, chains, a faint furnace glow) for parallax. Extremely dark and low contrast: it must never read as solid.
- `ch_spikes`: 16×16, 1 frame. A row of upward metal spikes with hot orange/white tips, sitting on the bottom of the tile. The pointed part may occupy the bottom ~8 px. (The game rotates it for walls and ceilings.)
- `ch_slag`: 16×16, 2 frames. Molten slag surface: a bright orange/yellow wavy top, darker red below. The 2 frames animate the surface. Tileable horizontally.
- `ch_crumble`: 16×16, 3 frames. A crumbling brick platform tile: (1) intact, but visibly cracked and lighter than walls; (2) cracking, with wider cracks and dust; (3) breaking apart, with gaps.
- `ch_cracked`: 16×16, 1 frame. A breakable wall tile hiding a secret: the same stone as `ch_tile_wall`, with a subtle but noticeable diagonal crack pattern (readable once you look for it).
- `ch_oneway`: 16×6, 1 frame. A thin wooden/brass scaffold plank you can jump up through.
- `ch_anchor`: 12×12, 2 frames. A brass hook ring bolted to stone (a hook anchor point). Frame 2 glints.
- `ch_pedestal`: 16×10, 1 frame. A small stone pedestal under weapon pickups.
- `ch_relic`: 12×12, 2 frames. A secret-room reward: a small glowing brass "trial seal" medallion. Frame 2 glows brighter.
- `ch_gate`: 16×48, 2 frames. The chapter's final door/arch before the boss: (1) closed, (2) open, glowing.
- `ch_bell`: 12×16, 2 frames. A checkpoint: a small hanging brass bell on a bracket. (1) unlit/dull; (2) lit, warm glow.

### HUD

- `ch_heart_full`: 9×8, 1 frame. A health pip: a small ember-heart / flame-in-a-socket. Bright.
- `ch_heart_empty`: 9×8, 1 frame. The same shape, empty socket (dark outline only, dim).

### Enemies (each needs a distinct silhouette)

- `en_crawler`: 14×10, 3 frames: walk A, walk B, hurt. A low armoured beetle-like foundry crawler with a flat, slightly domed brass back (the player pogos off the back) and a small glowing eye at the front. Faces right.
- `en_drifter`: 12×12, 3 frames: float A, float B, hurt. A small floating ember wisp in a cage-like iron shell, with an orange core. Facing does not matter.
- `en_sentry`: 12×12, 3 frames: idle, charging (telegraph: core flaring pink `#ff5fa0`), hurt. A wall- or floor-mounted furnace eye in a brass housing. Symmetric, round. Fires orbs.
- `en_charger`: 18×14, 5 frames: walk A, walk B, wind-up (telegraph: crouched, eye flaring pink), charging (leaning far forward, motion lines), stunned (head down, little stars or sparks). Plus 1 hurt frame, so 6 frames in total in that order: walkA, walkB, windup, charge, stunned, hurt. A stocky ram-headed foundry automaton. Faces right.
- `en_bulwark`: 16×18, 4 frames: walk A, walk B, hurt, shield-block flash (the shield glowing). A tall armoured guard holding a large tower shield in front of it (shield on its RIGHT side, facing right). The top of the head and back are exposed.
- `en_puffer`: 14×14, 3 frames: idle A, idle B (slight inflate), popped (burst shape). A floating bellows-balloon of stitched leather and brass with a small valve. Clearly harmless-looking (it is a traversal tool, not a threat): soft round shape, warm tan colours, NO pink.

### Boss: THE EXAMINER (a giant foundry automaton that tests trial-takers)

- `boss_head`: 48×40, 4 frames:
  1. idle: a brass mask/helm with a furnace-grille mouth, two eye slits;
  2. telegraph: eyes and grille flaring hot pink/white;
  3. hurt: whitened;
  4. core open: the faceplate split open revealing a bright orange core in the centre. **This is the weak point, so make it very readable.**
- `boss_hand`: 32×24, 3 frames:
  1. open palm, facing down (it can be stood on: the top must read as a flat platform);
  2. fist;
  3. telegraph: glowing pink knuckles.

  Brass, big rivets, dark joints. Draw it for the LEFT hand. The game mirrors it for the right.
- `boss_core`: 16×16, 3 frames: glowing furnace core (2 animation frames) + hurt (white). It flies free in the final phase.
- `boss_wave`: 16×12, 3 frames. A shockwave of molten sparks that travels along the floor (an attack). Hot pink/orange.
- `boss_rune`: 16×16, 2 frames. A floor rune that lights up before a hand slam lands there (telegraph marker). Frame 1 dim, frame 2 bright pink.

## Check your work

1. Write a small Node script at `/home/mrfrog1/dev/jump-m3/tools/sprite-sheet.mjs`. It should:
   - load `js/sprites.js` and `js/sprites-chapter.js` into a `vm` context, with `window = {}` and `window.SPRITES` set from the first file;
   - validate every new sprite: the width and height of every frame, and that every character exists in the palette;
   - render a contact sheet PNG of ALL `ch_*`, `en_*` and `boss_*` sprites (all frames, scaled ×4, with labels optional) to `/home/mrfrog1/dev/jump-m3/reports/m3-first-trial/media/sprites/chapter-sheet.png`.

   Use only Node built-ins: encode the PNG yourself with `zlib`.
2. Run it and fix any validation errors.
3. Look at the PNG and fix anything unreadable.

Report:
- the list of keys with their sizes and frame counts;
- the validation result;
- the PNG path.
