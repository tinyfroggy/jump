# Room authoring brief: The Unending Works

This is the level-design contract for the 24 rooms. Three designers work at the same time, one per
district (A, B, C), in the shared worktree `/home/mrfrog1/dev/jump-metroidvania`. Each designer edits
only their own district file: `tools/works/rooms-a.mjs`, `rooms-b.mjs` or `rooms-c.mjs`.

## Tools

- `tools/works/world.mjs` is the author kit. `room(id)` returns a `RoomGrid` that starts as solid
  rock over the room's bounding box.
  - It has `.cells` (local cell rectangles; each cell is 30x17 tiles), `.hollow(i, wall)`,
    `.air(c0, r0, c1, r1)`, `.rock(...)`, `.fill(..., ch)`, `.set(c, r, ch)`, `.ladder(c, r0, r1, ch)`
    and `.at(c, r)`.
  - The tile legend is in the file's header comment.
  - Coordinates are room-local tiles: column c, row r, with row 0 at the top.
- `tools/works/placeholder.mjs` contains the current placeholder `blank()`. Replace it in your district.
- `js/works/layout.js` (`RECTS`) gives each room's world cells. `js/works/rooms.js` (`META`) gives
  each room's name, the `params` order for entity glyphs (reading order: row by row, then left to
  right), `cond` (shutter/ladder flags) and `boss`.
  - Do not change META ids, params or flags.
  - You MAY add `entries: { FROMROOM: [col, row] }` for a room in META when the automatic entry spot
    is bad.
- Doors are carved automatically by `tools/works/author-works.mjs` from `DOOR_SPECS`.
  - Left/right doors default to the floor of the lowest shared cell: 4 tall, rows `CH-5 .. CH-2`
    of that cell, so their bottom sits on the cell's floor row `CH-1`.
  - Top/bottom doors default to columns `13..16` of the first shared cell.
  - To move a door inside your district, set
    `globalThis.__WORKS_DOOR_OPTS['A3-A4'] = { cell, off, size }` in your file **before** building
    (the key is the pair exactly as written in DOOR_SPECS).
  - Do **not** override doors that cross districts: A4-C1, A7-B1, A2-B5, B8-C5. Their defaults are
    the contract both sides build to.
  - Keep 2+ tiles of air inside every door and a floor or plank at its foot. The tool reports
    "rock behind door" if you block one.
- Build check: `node tools/works/author-works.mjs` regenerates `js/works/room-maps.js` and
  validates. Another designer may be mid-edit; if the error is in their file, wait and retry.
- In-engine check: `node tools/works/walk.mjs ROOM` (if present) spawns you in a room. Run
  `npm test` at the end; it must stay green.

## Movement facts (measured, in tiles; player is about 1 tile wide and 1.5 tall)

| Move | Wide | High |
|---|---|---|
| Run jump | 5.2 | 2.9 |
| + double jump (always owned) | 8.2 | 5.6 |
| + sword dash | 13.4 | — |
| double + sword up-slash | — | 10.6 |
| Pistol recoil + double + sword | — | about 15.3 |
| RPG floor blast | — | 12.5 |

- Walls 5 tiles apart or closer allow an endless wall-jump climb. Wall-jumping is always available.
- A downward sword strike pogos off foes, spikes (`^`) and cracked blocks.
- Hook: latches any solid tile within about 18 tiles (300 px), pulls you to it, and jumping
  slingshots. One latch per airborne chain, refreshed on landing.

**Comfortable** means a normal player does it first try: jumps of at most 4 wide or 2 high with
single jumps, and double-jump climbs of at most 4 high.
**Advanced** means near the limits above, chained.

## Design rules (from the brief; these are hard)

- Starting kit: sword only, 3 HP. Every room must be enterable and exitable with the sword only,
  from every door, unless this brief names a gate. Never make a consumable, a dead enemy or a
  single-use platform the only way out.
- No doorway damage: no enemies, spikes or slag within 6 tiles of a door opening. Enemies stand
  on floor (`c`, `p`, `q`); `e`, `a` and `t` float.
- Teach each enemy alone before mixing:
  - `c` salvage crawler: A2.
  - `e` projectile eye: A3 or A5.
  - `a` suspended pogo carrier: A6.
  - `p` piston worker: first in B1 or B2.
  - `t` tracker: first in B or C1.
  - `q` choir unit: C5 or later.

  Keep counts modest: 0–4 per room, more in the challenge rooms.
- Pits and hazards return you to a foothold with no HP loss. Still give hazard routes a clear
  read: spikes visible, no blind drops onto spikes.
- Rests (`r`) go in A4, B4, C2 and C7 only: on flat ground with 3+ tiles of headroom and nothing
  hostile in view.
- NPCs (`n`) stand beside the rest in A4 (keeper) and B4 (attendant), next to the rest in C2
  (technician), and in a niche in C6 (conduit voice).
- Each room needs a readable composition at a 30x17 view: a clear floor line, landmarks, varied
  silhouettes (shelves, ribs, hoppers, chutes), negative space and some vertical rhythm. Avoid
  rooms that are a flat box with floating planks. One-way planks `=` are cheap. Crumble `%` and
  cracked `X` add texture. Use `A` anchor tiles to mark intended Hook points.
- Signs `S` (A1 x2, A5 x1) stand where the lesson happens. Lore plates `i` are optional and need
  an `i` param (use none unless you also add params; ask in your report instead).
- Bosses (B6, C8) are arenas: a wide, flat floor; the boss anchor `K` placed in the upper
  middle; `G` tiles just inside every arena door (1 column for side doors, 1 row for top/bottom
  doors), which close during the fight. Leave the arena interior free of spikes and pits. Put the
  boss-room pickup `g` (B6 only, the RPG) on the floor where the boss stood; it appears after
  victory.

## District contents (from the brief)

**A, The Intake** (cells A1..A8; start A1 at the `P` spawn; keep a `P` in A1)
- A1: cradle and sword introduction.
- A2: first enemy, and a visible high ledge or opening toward B5. A2-B5 is a ceiling door in A2,
  reached by ladder rungs `:` that drop when B5's lever is pulled, or by advanced movement
  (RPG blast, pistol + double + sword, or a long wall-jump line).
- A3: split shaft with two readable routes (to A4 and to A5).
- A4: rest, map and keeper. Its ceiling door leads to C1 and is open from the start; make it
  reachable comfortably, with a wall-jump shaft or planks.
- A5: pistol, with a safe demonstration spot and a walk-back.
- A6: optional pogo challenge (carriers over spikes) and the `ring` module.
- A7: locked freight lift (`j`) and a view toward B. The A7-B1 door is open from the start.
- A8: hidden sniper behind a hard, sword-only path (pogo chains, a dash line), plus the `sense`
  module.

**B, The Vertebrae**
- B1: overlook of a return route (the `H` shutter tiles at the B8-B1 door; solid until B8's
  lever).
- B2: long gallery; first piston worker.
- B3: machine gun, the `gunjam` module, and the arch hatch `u` (interact) to C3.
- B4: vertebral lift shaft, rest and attendant.
- B5: tall chute; its lever `l` lowers A2's rungs (`ladder:A2`).
- B6: optional Counterweight boss arena.
- B7: harsh precision route to the `edge` module.
- B8: its lever opens the B1 shutter; it has the ceiling/floor door to C5.

**C, The Registry**
- C1: a glimpse of the rail (C4) through a window. The C1-C4 door is a HIGH route: override
  `C1-C4` `off` to a high row. It is reachable by Hook or an advanced combo, plus ladder rungs `:`
  in C1 that drop when C4's lever is pulled (`ladder:C1`).
- C2: rest and technician. The `H` shutter at the C2-C7 door opens from C7's lever.
- C3: the Hook pickup `k`, with safe practice (anchors over a soft floor) and a walkable exit
  back. The arch hatch `u` leads to B3.
- C3 → C4: an obvious Hook gap (anchor `A` over a pit of 12+ tiles), with a demonstrable advanced
  bypass (for example pistol + double + sword, or a precise wall-jump line).
- C4: hanging rail (anchors in a line), a lever for the C1 ladder, and the `plate` module.
- C5: ledger stacks; C5-C6 and C5-C7.
- C6: brutal optional challenge (spikes, trackers, precise pogo), the conduit NPC and the
  `haste` module.
- C7: the lift unlock lever, the C2-shutter lever (two `l` in reading order: `lift:C7` first,
  then `shutter:C2`), a rest before the boss, and the freight lift `j` back to A7.
- C8: Registrar arena with 3 staggered platform tiers (the boss pressures them), plus the exit
  back to C7.

## Routes that must work

- Route **C-first**: A1-A2-A3-A4-C1-C2-C3 (Hook)-C4-C5-C7-C8, sword + Hook only.
- Route **B-first**: A1-A2-A3-A5 (pistol)-A7-B1-B2-B4-B7 or B5-B8-C5-C7-C8, sword + pistol.
- Neither route may need the machine gun, the RPG or the sniper.

## Report

When done, report:
- each room's intended path from each door;
- where the gates and bypasses are;
- any META `entries` you added;
- any concerns.
