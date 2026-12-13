# The Unending Works: sprite contract (batch 1)

Output file: `js/sprites-works.js`, same format as `js/sprites-chapter.js`:

```js
Object.assign(window.SPRITES, {
  key: { palette: { ".": null, a: "#rrggbb", ... }, frames: [ [ "row", ... ], ... ] },
});
```

Every frame of a key has exactly the listed width x height (each row string = width chars, rows = height).
`.` is transparent. Pixel art at native scale (1 px = 1 game px; the hero is 16x18, a tile is 16x16;
view 480x270). Hard pixel edges, no anti-aliasing, 1-px dark outline (#0c0a10-ish) on characters so
they read on dark backgrounds. Keep characters' silhouettes distinct from terrain and from each other.

## Tone
An unknown being wakes in a factory expanding without known limits. Tragedy, existential horror,
silence and overwhelming scale. Human-machine fusion with narrative meaning (people classified as
production material). NOT neon cyberpunk. Original designs only (no imitation of any existing game).
Districts:
- A "The Discard": cold blue-grey robotic graveyard, rust, pools of cold artificial light.
- B "The Bellows": colossal pistons, amber furnace light.
- C "The Living Assembly": tissue-fed infrastructure, surgical white and muted crimson.

Readability rules: enemies use one warm "threat" accent (a dull red-orange eye / joint glow) so they
never look like scenery; NPCs never use that accent; pickups use a pale cyan-white glint.

## Keys (name: w x h, frames and their meaning in order)

Enemies (hitbox in brackets, bottom-centred for walkers, centred for fliers):
- `wk_salvager` 14x10 [12x9]: walkA, walkB, hurt(white flash silhouette). Slow salvage crawler: a
  scrap-collecting thing on many thin legs, dragging a bundle of parts. District-neutral steel.
- `wk_eye` 12x12 [10x10]: idle, charging (telegraph: iris opens / glows bright), hurt. Stationary
  projectile eye in a socket of cables, mounted to walls.
- `wk_carrier` 16x14 [12x10]: swayA, swayB, hurt. Suspended pogo carrier: a hanging cradle/body on a
  hook from above (draw the hook loop at the top centre, 2-3 px of chain); flat hard top that invites
  a downward strike.
- `wk_piston` 18x14 [14x12]: walkA, walkB, windup (crouched, piston drawn back), charge (lunging,
  piston extended forward), stunned (slumped, sparks), hurt. Charging piston worker: a hunched human
  shape fused to a piston arm. Facing right in all frames.
- `wk_tracker` 12x12 [10x10]: hoverA, hoverB, hurt. Hovering tracker: a small flying sensor with
  vestigial human features (a jaw, a lens), rotor or vent fins.
- `wk_choir` 16x18 [12x16]: walkA, walkB, guard (shield raised, mouth open singing), hurt. Guarded
  choir unit: a robed human figure whose chest is a speaker grille, holding a riot-plate shield on
  the facing side. Facing right.

NPCs (non-hostile, 2 idle frames each, bottom-centred, no threat accent):
- `wk_keeper` 18x22: idle A, idle B. Salvage keeper at the refuge: old, hunched, wrapped in tarps,
  a lamp on a pole.
- `wk_attendant` 16x24: idle A, idle B. Lift attendant: uniformed, stiff, one arm replaced by a lever.
- `wk_technician` 16x20: idle A, idle B. Escaped technician: thin, surgical gown, cables trailing from
  the scalp, crouched against a wall.
- `wk_conduit` 20x20: idle A, idle B. Voice in a conduit: a grated duct opening in a wall with a pale
  face pressed behind the grille (the face is the only light).

World objects:
- `wk_rest` 16x24: dormant, lit. Rest point: a broken maintenance cradle/seat with a hanging cold lamp;
  lit = the lamp on and a faint warm halo (the only warm thing in a cold area).
- `wk_pickup` 16x16: frame A, frame B (glint). Discovery shrine / wrapped bundle holding a gun or tool.
- `wk_module` 12x12: frame A, frame B. A module chip / small organ-like component, pale glow.
- `wk_hook_pickup` 16x16: frame A, frame B. The grappling hook lying in a cradle of cables.
- `wk_lift` 32x12: closed/locked, open. Lift platform deck (vertebral lift motif: bone-like ribs).
- `wk_shutter` 16x48: closed, open (retracted stub). A heavy one-way shutter door.
- `wk_ladder` 16x16: one tile of a ladder (rungs), single frame.
- `wk_lever` 12x16: off, on. Switch that opens a shortcut.

UI (crisp on dark UI panels):
- `wk_icon_hook` 10x10: ready, spent. Hook readiness indicator (ready = bright, spent = hollow grey).
- `wk_icon_module` 10x10: frame for a module capacity pip, empty and filled (2 frames).
- `wk_mod_icons` 12x12: six frames, one per module, in this order: deflect-feedback (A6),
  map-sense (A8), gun-stagger (B3), sword-stagger (B7), shield (C4), deflect-haste (C6).
- `wk_map_icons` 7x7: seven frames: player, rest, npc, blocked-exit (red bar), shortcut (open arrow),
  item, boss.

Bosses (big; can be split into parts so they animate by moving parts):
- `wk_cw_body` 32x36: idle, windup, strike, stunned, hurt. Counterweight worker: a man fused into the
  pivot of a giant balance arm (his spine is the axle), arms ending in rivet guns.
- `wk_cw_weight` 40x28: frame A, frame B. The suspended counterweight block (crushes downward).
- `wk_rivet` 6x6: A, B. Deflectable rivet projectile (same threat accent).
- `wk_reg_core` 48x44: idle, scan (eye slit bright), open (vulnerable: chest opens showing a pale
  face), stunned, hurt. The Registrar: a machine assembled from former operators (several faces,
  arms folded into its frame, a registry ledger plate).
- `wk_reg_face` 16x16: A, B. A detachable operator face drone (slow, returnable projectile carrier).
- `wk_scan` 8x8: A, B. Scan beam segment (tileable vertically, cold white with a crimson edge).

Title:
- `wk_title_mark` 96x24: one frame. Logo mark for "THE UNENDING WORKS" (a small emblem; the text
  itself is rendered by the game font, so draw an emblem, not letters).
