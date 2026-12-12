# The Unending Works · MV-04 art bible

Owner: the visual lead. Everyone who draws for MV-04 reads this first; the audio engineer reads
§6 (each room's *sonic signature*). B3 ("The Lower Jaw", `js/works/b3/`) is the quality bar and a
protected asset, never a template.

Contents: 1 Three glances · 2 Pixel language · 3 The horror · 4 District arcs · 5 District recipes ·
6 Room plan (24 rooms) · 7 B6 staging plan · 8 Geometry proposals · 9 Painter interface ·
10 Accent and value table.

---

## 1. Read the room in three glances

1. The uninterrupted lip of a safe floor and the points of what will hurt you.
2. One impossible job at human scale (the room's landmark: a person and the task imposed on them).
3. Its architecture repeated absurdly far away.

Test at 480 × 270, in grey, with the HUD. Leave the top 40 rows of a cell free of indispensable
storytelling (hearts, weapons and banners live there). A camera window needs a resting patch at
least as wide as two jumps. Never centre a bright opening behind a telegraph.

## 2. Pixel language

- Outline moving silhouettes and play-plane masses with one pixel of ink `#171931`, double on the
  underside of a great mass.
- 2–5 px facets, stepped diagonals, connected shadow. A single lit pixel needs a reason (a nail, a
  wet corner, a pupil). Keep the bright side narrow.
- **Far** objects share their sky's middle values without ink. **Middle** objects have a dark key and
  two modelling tones. **Near** masonry has a nearly black core, a crisp return and a continuous
  bright top. **Foreground** is cut paper in the deepest two values.
- To suggest scale, repeat a recognisable detail at two or three sizes (a jaw, a horn, a rib, a
  page).
- Skies are *banded*: flat bands of 3–6 values separated by 1-px dither rows. No smooth gradients,
  no tinted overlays, no uniform grain, no free-floating wires, no rows of identical heads.
- Accents: gold `#ffca42` and milk `#fffbd5` go on touchable objects and footing. Fire `#ff4c26`
  marks active danger. Ice `#88fffa` belongs to the player and openings they can exploit. Never spend
  them on decoration (see §10).
- Actors need negative space between working limbs, an ink silhouette through anticipation and
  recovery, and a readable change of shape even with the sound off.
- HUD plates: ink, recessed metal, cream type, district edge colour. Keep the centre free in combat.

## 3. The horror

The horror is a job still being done. For each room start with **the person**, **the industrial task
imposed on them**, **how the body adapted** and **the small human behaviour that remains**. Draw where
force enters, where it leaves, and one gesture the job cannot explain. One intimate detail is
stronger than equal amounts of exposed flesh everywhere: a ring on a finger, a flinching eyelid, a
coat hung up neatly. Give the act time to end, and treat the pause as part of the sound and the
animation. Not every room is loud: a silent empty span can carry more dread than a crowded wall.
Each district has quiet, escalation, surprise and aftermath (§4).

---

## 4. District arcs

| | Quiet | Escalation | Surprise | Aftermath |
|---|---|---|---|---|
| **Intake / The Discard** | A1 cradle, A4 lamp | A2 sorter, A5 range, A3 split | A6 hoppers (the comb is fed), A7 the warm light of B through the lift shaft | A8 the sealed bin, strata of the discarded |
| **Vertebrae / The Bellows** | B1 spine overlook | B2 bellows gallery, B7 teeth, B8 shutters | B4 the porter *is* the lift | B3 repair bay, B5 sluice |
| **Registry / The Living Assembly** | C1 window, C3 hook cradle | C4 rail, C5 stacks, C6 throat | C2 the shift-call horn (the being's own voice) | C7 the clasp, C8 the open ledger |

Value and loudness rise and fall with the arc. A quiet room is darker in the far plane and nearly
still; an escalation room has the most motion and contrast; an aftermath room is the dullest in
saturation, with one sharp intimate detail.

## 5. District recipes

Palettes live in `palette.js` (`intake`, `vertebrae`, `registry`: `metal`, `far`, `tissue`, plus
`sky`, `accent` per district). Ramps run from shadow to light.

### The Intake · The Discard ("Where material is received")

- Iron `#242a40 #343e54 #536479 #849096`. Distance `#44566d #627b89 #91a8a7 #c9c4aa`. Living
  material `#34283e #67384a #a85d5a #da916d #efbc8b`.
- Cold daylight `#c9c4aa` leaks through the missing exterior wall. Far descending pylons and
  suspended causeways lose their feet in green-grey air. Middle weigh pans, return rails, cut-off
  shift numbers and slumped bundles interrupt that gulf.
- **Motif: the receiving horn.** Brass-less, cold horns and funnels that take things in: ears,
  hoppers, chutes. Material arrives from above and leaves downward.
- **Play plane: folded sheet.** A continuous 1 px silver return on every walkable top, a 3 px rolled
  fold beneath, a long blue face, an inset vent in occasional panels, groups of plain panels. Seams
  every 2–3 tiles, hashed, never a grid.
- **Near:** loose black apron ends or broken scale arms, entering only from solid soffits. Leave a
  gap at the end of each torn strip.
- **Sound family:** wind through an absent wall, distant falls that never land, cold metal ticks.

### The Vertebrae · The Bellows ("The spine that carries the load")

- Cast iron `#2d253b #473043 #754353 #ae6b57`. Distance `#533247 #844451 #ba6150 #ed9d64`. Living
  material `#321c33 #6a253f #ac4145 #e77c4e #f6b46c`.
- Heat `#ed9d64` rises from vents below. Far chimney banks, thin hoist lines and luminous vertical
  slots count out bays. Middle extensors, thrust plates, bowed ribs, collars and split pulleys carry
  the load into the ceiling.
- **Motif: the vertebra.** Stacked rings with a spinous process, repeated at three scales: as a
  rivet boss on a casting, as a carriage collar, as a whole bay.
- **Play plane: hollow castings.** A recessed 2 px flange, alternating dark webs and 3 px projecting
  ribs, a narrow reflected copper line underneath. One-way grates show air between their feet.
- **Near:** black brake jaws and pressure vanes stay inside walls or overlap the top edge of a vista
  by a few pixels.
- **Sound family:** compulsory rhythm. Exhaust timed to the release of a load, then a smaller knock.

### The Registry · The Living Assembly ("Every body is written down")

- Binding `#212839 #303e4a #45615e #7a9282`. Distance `#36515b #52776f #83a58a #c7c792`. Living
  material `#302038 #642842 #a0475b #db8072 #efb792`.
- Transmitted light `#c7c792` through membranes stretched across archive windows. Far shelves
  dissolve into close ruled lines and narrow slots. Middle book blocks, index tabs, stitched vessels
  and knuckle hinges converge on the point where flesh becomes paper.
- **Motif: the binding.** Stitches that are tendons, clasps that are knuckles, pages that are skin.
  Draw nails as a light plate one pixel inside a dark cuticle. Tendons branch at joints and run
  into actual clasps.
- **Play plane: compressed folios in metal shoes.** Fine paired horizontal leaf edges stop 2 px
  before a broad vertical binding; a single green-grey bevel on the fore edge.
- **Near:** overlapping page corners and ragged seals at closed corners. No horizontal floating
  scraps that could read as planks.
- **Sound family:** friction and sibilants that slowly acquire vowel resonances.

---

## 6. Room plan

Cells are named `gx,gy` from the room's top-left, as the shots tool names them (`cell-gx-gy`).
"Sonic" is written for the audio engineer: it is a direction, not a mix sheet. Tempos and periods
are suggestions; nothing in the simulation depends on them.

### The Intake

**A1 · Wake Cradle** (30×17, cell 0,0)
- *Composition:* one cell. The 4×4 block at cols 12–15 is the cradle itself: a lidded casting whose
  lid stands open toward the player, the stamp `0417` legible inside as three pale clusters (not
  text the player must read). Cold light falls from the two ceiling slots (cols 9–11, 16–20) in
  hard bands onto the lid. The left third is the quiet start; the cracked wall (col 23) and the
  lore plate frame the right third.
- *Landmark:* the open cradle; behind it, in the far plane, a receding conveyor of closed cradles,
  each a different size, the furthest one lit.
- *Purpose:* units are cast and delivered in cradles; this one jammed at the receiving end.
- *Human trace:* short tally scratches on the inside of the lid, made from inside.
- *Danger:* none. The cracked wall keeps hairline cracks and one brighter chip at eye height.
- *Sonic:* near-silence; the room is a held breath. Very far above, a machine counts: dry irregular
  clicks around 0.6 Hz with a long cold tail, the only "rhythm" in the room. The lid settles with
  tiny metallic ticks. Thin air hisses through the two ceiling slots.

**A2 · Sorting Floor** (60×17, cells 0,0 and 1,0) — *slice room*
- *Composition:* left cell: four receiving horns hang from the ceiling teeth (cols 8, 14–15, 20–21,
  26–27) and end just above head height, each a different length and bore. Right cell: the open
  hall under the B5 ceiling door, with the chain ladder; the dais (cols 39–49) is the sorter's
  station. The gap at cols 24–27 is the drop to A6, read as a chute mouth with a black throat.
- *Landmark:* **the Voice Sorter.** A seated worker, huge (about 9 tiles tall), behind the dais. The
  head is sealed into the narrow end of a receiving horn; the horn's bell opens up into the ceiling.
  The jaw is clamped open; the tongue is drawn out over rollers that split into two belts, **Line
  One** (down, left, into the floor) and **Line Two** (up, right, into the wall). One eyelid is free
  and flinches every few seconds. The hands rest on two sorting levers, palms up.
- *Purpose:* voices are assessed by ear. Bodies with voices go to Line Two, bodies without to Line
  One (the lore plate's words). The sorter has to listen to everything that passes.
- *Human trace:* cut-off shift numbers painted on the back wall (`2`, a half `1`), a tin cup on the
  dais rail, chalk tallies on the Line Two housing.
- *Danger:* the crawler on the left platform; keep the wall behind it mid-value and calm. The A6
  chute reads as an exit, not a pit: lit rim, black throat.
- *Sonic:* the sorter listens. A low breathy vowel drone filtered through a horn resonance (a
  formant near 500–700 Hz), stuttering when a bundle passes the rollers: a soft wet roller squeak,
  then a clunk as the belt diverts. Line One thuds dully, Line Two rattles brightly; their loops run
  at 3:2 so they drift in and out of phase. Behind it all, big exterior wind through the missing
  wall, with very long tails.

**A3 · Split Shaft** (30×34, cells 0,0 and 0,1)
- *Composition:* upper cell: two parallel shafts come down from the ceiling (cols 10–14, 20–24) and
  merge into the open middle. A great hinged **splitter flap** hangs from the divider (cols 15–19)
  and is tilted toward the right route (A4). Lower cell: the left platforms and the floor door to
  A5. The far plane shows the shaft continuing below the room's floor without end: tiny work lights
  at three diminishing scales.
- *Landmark:* the splitter flap, a hinged plate the size of a room, worn bright at its lip.
- *Purpose:* a gravity splitter for falling material: right to the Keeper's weigh station, down to
  the Proving Lane.
- *Human trace:* a knotted rope tied to a rung on the left wall, cut halfway down.
- *Danger:* the Palm/Lookout (B3, col 8 row 13). Keep the shaft behind it dark; no bright slot
  within 3 tiles of it.
- *Sonic:* wind falls down the shaft with a slow pitch drift. Every 20–30 s something drops: a long
  falling whistle that never lands (impossible distance; the absence of an impact is the sound).
  The flap's hinge groans on an 11 s cycle.

**A4 · Keeper's Alcove** (30×17)
- *Composition:* a closed, warm pocket. The keeper's booth is built against the left wall around
  the rest lamp (col 6); the planks above step up to the open ceiling door to C1, where a narrow
  band of the Registry's green-grey light falls in (first hint of C).
- *Landmark:* the lamp, on a hand-cranked post, and the booth: a former weigh-station office of
  folded sheet with one glazed window.
- *Purpose:* incoming material was weighed and logged here; the keeper never stopped keeping the
  lamp.
- *Human trace:* the strongest in the Intake: a cot made from an upturned weigh pan, a folded
  blanket, the crank handle worn bright. One thing, not ten.
- *Danger:* none; nothing hostile in view.
- *Sonic:* the quietest room in the Intake and the warmest. A lamp hum (two soft tones beating
  slowly near 110 Hz), the occasional ratchet of the crank, irregular drips into a tin pan. The
  exterior wind is muffled. From the ceiling shaft, a faint papery rustle: the Registry above.

**A5 · Proving Lane** (60×17)
- *Composition:* a long horizontal range. The pistol and sign sit on a safe stand mid-room; the
  right cell holds the target end. The far plane is the same lane repeated at three diminishing
  scales into impossible distance.
- *Landmark:* **the targets:** work suits stuffed with sorted remains, hung on a return rail; each
  plate is pocked through. One target has its arms raised, as if it learned what the range is for.
- *Purpose:* inspectors' sidearms were proved on rejected material.
- *Human trace:* an inspector's stool and a tray of spent casings; ear defenders on a hook.
- *Danger:* no foes; the demonstration spot is clear of anything that could be mistaken for a threat.
- *Sonic:* hard parallel walls: a long slapback echo on everything. Every ~9 s a target carriage
  squeals out along the return rail and its echo returns late from the far end. Distant rivet-gun
  ticks that sound almost like shots.

**A6 · Hopper Gallery** (60×17)
- *Composition:* left cell: the spike bed between cols 6–20 is the **comb** under a hopper; two
  carriers hang on hopper chains above it. Right cell: three inverted hoppers hang from the ceiling
  teeth (cols 31–37, 41–45, 51–57); the cracked column at col 46 hides the route on.
- *Landmark:* the hoppers, cold iron funnels with fleshy rubber skirts that ripple when they breathe.
- *Purpose:* the hoppers meter discarded material into the comb, which shreds it for the bin below.
- *Human trace:* a coat hung neatly on a hook beside the module alcove, as if someone meant to come
  back for it.
- *Danger:* the comb's teeth are fire-tipped and stand out from a dark bed; carriers hang in front of
  a calm mid-value wall, never a busy one.
- *Sonic:* the hoppers breathe: a slow intake rush rising, then a release falling, with a granular
  rattle like gravel and teeth. The comb grinds below with a catch each revolution (~1.3 s). By the
  module alcove it is quiet: a coat hanger taps.

**A7 · Freight Lift** (30×51, cells 0,0–0,2)
- *Composition:* a tall shaft. The lift cage sits at the bottom (locked until C7); its cables rise
  through all three cells. The upper cell opens east toward B1 and the first warm light of the
  Vertebrae (`#ed9d64`) spills in as hard bands.
- *Landmark:* the cage and its counterweight chain disappearing upward.
- *Purpose:* hauls sorted material up to the Vertebrae.
- *Human trace:* the operator's call board, numbered bell pulls, a lunch tin left on the cage floor.
- *Danger:* none; falls must read clearly (lit plank tops, dark gaps).
- *Sonic:* the cables sing: long, slowly beating, inharmonic metal tones excited by wind. A bell
  signal rings far above (three strikes, a pause), too far to answer. The brake ticks. At the top
  cell, the Vertebrae's bellows rhythm begins faintly: the district crossfade.

**A8 · Sealed Bin** (60×17)
- *Composition:* the bottom of everything. The back wall is strata of compressed bundles: bands of
  sheet, cloth and bodies in dull Intake values, one hand at human scale near the hidden nest. The
  slag pool (cols 9–18) is an incinerator mouth; the long spike run (cols 24–42) is a pressing comb.
  The lid of the bin above lets a sliver of daylight in.
- *Landmark:* the strata wall and the sealed lid.
- *Purpose:* where rejected material is sealed and rendered.
- *Human trace:* behind the cracked wall, the sniper's nest: a crate rest and day tallies scratched
  in rows of five.
- *Danger:* slag and spikes at maximum contrast; the hard, sword-only path is lit along its lips.
- *Sonic:* closed, dead acoustics with a short dark reverb. The slag pops low with pitched-down
  sizzles. Every ~20 s everything drops out except one faint, slow thump in the strata, which
  could be the machine or could be someone.

### The Vertebrae

**B1 · Overlook Spine** (bottom corridor 60×17 + shaft 30×170)
- *Composition:* the bottom corridor is the overlook: look up into the spine. The shaft is the
  inside of a colossal vertebral column; each camera cell is one vertebra, its bowed ribs arching
  out from both walls, numbered on cast plates. The hoist lines run up the core. The shutter to B8
  is a vertebral foramen with a lid.
- *Landmark:* the spine itself, ten vertebrae high.
- *Purpose:* the structural spine that carries the load of the Works.
- *Human trace:* climbing pegs hammered between the ribs; a helmet tied to a peg as a memorial;
  chalk height marks.
- *Danger:* the tracker drifts in front of calm dark ribs; crumble blocks show their seams; every
  anchor has a full ring with a dark centre against warm walls.
- *Sonic:* huge vertical reverb. The hoist lines thrum to the district's compulsory cycle (inhale,
  hold, exhale, knock, about 36 per minute), heard as the spine flexing: deep creaks of loaded
  metal and bone. Climbing, the low end thins and a high whistle of the lines grows.

**B2 · Long Gallery** (210×17, seven cells)
- *Composition:* seven bays, each a different state of the same machine. Bays 0–1 quiet (bellows at
  rest), 2–4 escalation (full teams, the first Runner), bay 5 surprise (the bellows is a ribcage,
  the team inside it), bay 6 aftermath (a torn bellows and a slumped team).
- *Landmark:* **the bellows bank:** huge leather lungs along the back wall, pumped by chained teams.
- *Purpose:* the forced-air gallery that feeds the furnaces.
- *Human trace:* a bench polished by sitting; a work song scratched as rhythm marks.
- *Danger:* the Runners and the spike runs: keep the bellows behind them darker than the play plane.
- *Sonic:* the district metronome: inhale-exhale about every 2.4 s, slightly out of phase from bay to
  bay, so walking the gallery walks through a phasing rhythm. Leather creaks, valve flaps slap. In
  the torn bay the rhythm stumbles: a missing beat, then silence.

**B3 · Repair Bay** (60×17)
- *Composition:* a workshop between two heavier bays: a gantry over the middle block (cols 21–32),
  the gun on the floor beneath it, the cracked wall (cols 45–46) leading to the module, the hatch to
  C3 at the right end.
- *Landmark:* **the jig:** a worker held on a turntable while replacement parts are fitted.
- *Purpose:* the labour force is maintained as equipment.
- *Human trace:* a sleeve mended with careful stitches; a drawing taped inside a toolbox lid.
- *Danger:* the cracked wall stays discoverable with hairline cracks.
- *Sonic:* a workshop: intermittent weld crackle with a pitched hum, ratchet clicks, a hanging chain
  tinkling, cooling metal ticking. After each weld a ringing silence. By the hatch, a draught of
  papery Registry air.

**B4 · Vertebral Lift** (60×34, cells 0,0 1,0 0,1 1,1) — *slice room*
- *Composition:* the plank column at cols 13–16 (one plank every three rows from row 4 to row 28) is
  the lift's stack of carriages. Behind it runs **the porter's spine**, cols 13–16, from the ceiling
  to the floor; every plank is braced by one of the porter's ribs. The porter's head is bowed at the
  top under the ceiling beam; the arms come down the left wall; at the bottom one huge hand grips
  the sill of the landing by the rest lamp. The right half (cols 37–59) is the working shaft: hoist
  lines, split pulleys and the staggered landings.
- *Landmark:* the porter, as tall as the room.
- *Purpose:* the lift carries ore, tools and workers ("these categories are interchangeable"); the
  porter keeps it upright.
- *Human trace:* the attendant's stool and bell; a thin ring on the porter's gripping finger.
- *Danger:* none hostile. The planks must read as surfaces in front of the spine: bright lips, ink
  undersides, dark gaps between ribs.
- *Sonic:* the porter's breath is the lift: whenever anything moves, a deep strained exhale through
  teeth and a cascade of 8–12 vertebral clicks falling in pitch. Between, a slow two-note groan of
  loaded bone (about 60 Hz with an inharmonic overtone). By the rest, the attendant's bell: one small
  clean tone. The district rhythm is held here: the porter must not move.

**B5 · Chute Sluice** (30×119, seven cells)
- *Composition:* a vertical chute lined with sluice gates. Temperature changes by bands: the top
  cells (under A2) are cold Intake grey; the bottom cells glow. Behind thick glass in the far plane a
  cascade of rendered material falls the whole height. The lever stands at the bottom.
- *Landmark:* the sluice gates, numbered, stacked up the walls.
- *Purpose:* flushes rendered material down from the Sorting Floor into the furnaces.
- *Human trace:* a sluice-keeper's handholds worn bright; a glove caught in a gate.
- *Danger:* crumble and cracked blocks show seams and hairlines; landings read against the cascade.
- *Sonic:* thick liquid in a pipe (low-passed noise with slow gloopy modulation), louder going down.
  Every ~14 s the gates clank shut in sequence from far above to below: five descending strikes. At
  the top, A2's wind returns.

**B6 · Counterweight Pit** (protected B3) — see §7.
- *Sonic:* the protected chamber: the eclipse sky, the seated colossus. Before the fight a deep
  tidal creak of the weight on its tendons; the six district faces in the arches breathe in turn.

**B7 · Gear Teeth** (150×17, five cells)
- *Composition:* the floor is the rim of a colossal gear sunk in the floor; its teeth are the spike
  runs, set in a dark gum-rubber belt. Ceiling columns carry the anchors. Each cell shows a
  different section of the drive: a split pulley, the belt crossing, a broken tooth, the module ledge.
- *Landmark:* the gear rim, rising out of the floor at the room's two ends.
- *Purpose:* the main transmission that drives the bellows.
- *Human trace:* a boot caught in the belt long ago; a charm tied to an anchor ring.
- *Danger:* spikes everywhere: they must be unmistakable from the gum (fire tips, milk points, ink
  outline). Carriers hang in front of calm dark ceiling, never in front of teeth.
- *Sonic:* enormous gear mesh: each tooth engaging is a deep clunk (~1.5 s), with smaller gears
  ticking at four times the rate: the district's meter. Under it, an enamel grind (a high, filtered
  scrape). Carriers' chains squeak as they swing.

**B8 · Shutter Works** (150×17, five cells)
- *Composition:* banks of louvre shutters along the back wall open and close in waves like eyelids;
  behind some, an eye. The lever (col 133) is a tendon pull; the B1 shutter is at the far right.
- *Landmark:* the shutter banks.
- *Purpose:* distributes heat and air through the district.
- *Human trace:* the operator's chalked schedule; a stool by the lever.
- *Danger:* Runner, tracker. No eye opens directly behind a foe.
- *Sonic:* louvres clatter open and shut in waves rolling from left to right; heat whooshes through
  the open ones; under each close, a subtle wet blink. When the lever is pulled, the far shutter
  answers with a deep boom.

### The Registry

**C1 · Rail Window** (30×17)
- *Composition:* a membrane window fills the middle of the cell (around the pillar at cols 11–14).
  Behind it the hanging rail of C4 passes in silhouette, backlit by `#c7c792`. The rung ladder on
  the left and the high door at the top right frame it.
- *Landmark:* the window and the shadows passing behind it.
- *Purpose:* an inspection window where clerks watched the rail traffic.
- *Human trace:* a hand smear and a breath mark on the membrane, at a child's height and an adult's.
- *Danger:* none.
- *Sonic:* first sibilance. The membrane breathes with a soft low flutter as the rail passes; the
  rail's wheels squeal faintly, muffled through skin. B's meter is gone: ticks are irregular.

**C2 · Technician's Post** (30×34)
- *Composition:* the rest, the technician and their bench at the bottom left; the plank climb above;
  the C7 shutter on the right wall.
- *Landmark:* **the shift-call horn:** a brass-less speaking horn on a bracket with a lever labelled
  by a single worn mark. The being used to call the shift changes through it.
- *Purpose:* the technical post that maintains the index machines.
- *Human trace:* the strongest in the Registry: a kettle, a cot, a note pinned under the horn.
- *Danger:* none near the rest.
- *Sonic:* warm and close. The rest lamp hum, bursts of typewriter-like clatter with a carriage
  bell. When the player lands near the horn it resonates faintly on a vowel: the being's own voice,
  remembered.

**C3 · Hook Cradle** (30×17)
- *Composition:* a mirror of A1. The Hook rests in a cradle (col 25) like a relic; anchors hang from
  the ceiling columns over the spike pit (a page press, cols 7–18); the practice floor is soft and
  dark; the hatch to B3 is beside the cradle.
- *Landmark:* the cradle and the Hook.
- *Purpose:* a tool crib where cutting equipment and its operators were stored together.
- *Human trace:* the Hook's grip wrapped with cloth worn to the shape of a hand.
- *Danger:* the press teeth are fire-tipped; anchors are full rings.
- *Sonic:* a held breath: the quietest Registry room. One high resonant ring (the Hook's metal)
  decays slowly and is faintly re-excited as the player approaches. Distant paper.

**C4 · Hanging Rail** (30×68, four cells)
- *Composition:* the anchors in a line at col 19 are the rail's file hooks. Bodies bound like files
  hang from the rail in the back plane, as silhouettes against transmitted light, at three scales.
  The lever and the module sit on side landings.
- *Landmark:* the rail and its files.
- *Purpose:* a vertical filing rail that carries registered bodies to the stacks.
- *Human trace:* one tag with handwriting added under the typed entry.
- *Danger:* the eye, tracker and carrier each sit before a calm, dark part of the wall; every anchor
  is visible.
- *Sonic:* rail wheels click over joints, irregular, decelerating; chains creak. Each hanging file
  sways and creaks at its own period (three or four slow overlapping creaks). The tracker's hum cuts
  through.

**C5 · Ledger Stacks** (90×17, three cells) — *slice room*
- *Composition:* left cell: shelving and the entry from C4; centre cell: the **Ledger**, an open
  book on the central lectern (the stepped block at cols 36–53), its pages rising up the back wall;
  right cell: the stacks run on, emptier, toward C6 and C7.
- *Landmark:* **the bound clerk.** A clerk forced to keep the page open has grown into the binding:
  the forearm is sewn into the gutter of the book, the tendons run out as the binding stitches into
  real clasps. One finger is lifted at the page corner, still trying to turn it.
- *Purpose:* every body is written down here; the ledger is open because the clerk cannot let go.
- *Human trace:* a pair of spectacles folded on the lectern; the lifted finger.
- *Danger:* the Choir bulwark stands on the lectern in front of the page's darker half, never in
  front of the bright fore edge.
- *Sonic:* the stacks rustle: many pages turning far away in irregular waves. Every ~7 s the great
  page lifts a little and falls back: a slow heavy flap with a faint wet sound of skin. The
  sibilants carry vowel formants ("sss" bending toward "ooh"). The Choir adds a low cluster hum.

**C6 · Conduit Throat** (30×34)
- *Composition:* the room is a throat: cartilage rings band the walls; conduit pipes become
  vessels; the spike rows are hard papillae. The Voice sits in a pipe niche at the bottom right.
- *Landmark:* the throat rings and the speaking pipe.
- *Purpose:* overflow from the lists was poured into the pipes.
- *Human trace:* hands pressed against the inside of a translucent conduit.
- *Danger:* brutal: every spike row reads at first glance; trackers sit before dark rings.
- *Sonic:* wet and organic. A deep swallow every ~11 s (a pressure drop and a glottal click), air
  moving through the rings with whistling formants. By the Voice: a murmuring babble of many voices
  pressed into one pipe, never intelligible. The spike runs are dry and tense.

**C7 · Archive Gate** (30×34)
- *Composition:* the gate to C8 at the top is a great clasp of interlocked fingers; the levers and
  the lift on the left landing; the rest at the bottom right; the C2 shutter at the bottom left.
- *Landmark:* the clasp.
- *Purpose:* entries are sealed here before the Registrar.
- *Human trace:* a wax seal with a thumbprint in it.
- *Danger:* none hostile; this is the rest before the boss.
- *Sonic:* anticipation. A muffled double thump from above (the Registrar), the clasp creaking, the
  rest lamp. As the player climbs toward the C8 door, layers drop away one by one.

**C8 · Registrar Hall** (60×34, boss)
- *Composition:* the hall is the inside of a book's spine: the walls are page blocks, the platform
  tiers are page edges, the ceiling columns are binding stitches. The arena is broad and calm behind
  the play plane so the boss and its pressure read.
- *Landmark:* the Registrar (actors), framed by the open binding.
- *Purpose:* final classification; appeals "in person".
- *Human trace:* a single chair before the Registrar, for the appellant.
- *Danger:* platform tiers read as surfaces; the background stays low in contrast during the fight.
- *Sonic:* a cathedral of paper, vast and dry. Before the fight: near silence, a page turning far
  off, a slow quill scratch. The Registrar's voice is a formant chord (the music carries the fight).

---

## 7. B6 staging plan

B6 is protected: its terrain, backdrop, the Counterweight, the foreman and the gate/spike frames are
drawn by `js/works/b3/` and must not change. Everything below is staging: new drawing outside
`js/works/b3/` (in `rooms/B6.js` layers or the HUD), never an edit of the approved drawings. Only the
integrator edits `rooms/B6.js` and the HUD; the current test keeps B6 pixel-identical, so each item
below needs that test narrowed to "the protected drawings are unchanged" (see the request in
`dist/mv04/notes/lead.md`).

1. **Cropped operator.** The grounded camera excludes the foreman for most of the floor fight, and
   camera logic may not change. Stage him where the camera *is*: a `world()` layer draws his
   **cast shadow** on the back wall (the pit's lamps are above him): a flat silhouette in the
   deepest backdrop value, offset down and to the side, that follows `st.bx, st.by` and his frame
   state (arms raised, drop, stuck). It reads as dread rather than as a second boss and keeps his
   posture legible when he is off screen. Also extend the two **tendons** downward with a short
   dark guide below the view's top edge so the player can see where he hangs.
2. **Faces under the HUD.** The shared boss bar and the title card sit over the colossus heads. HUD
   proposal for the integrator: in B6 only, the boss bar keeps its information but moves to a
   compact plate at the bottom edge (y 252–264), where B3's hero locator already compensates, and
   the name card shows for 2 s at the bottom third instead of the centre top. If the bar must stay
   on top, shorten it to the right 60% of the width so the left heads stay clear.
3. **Repeated heads.** Six cheek-arch heads share one skull stamp. Without editing them, a
   world-anchored overlay drawn with the same parallax transform as B3's near plane (`x * 0.75`,
   mirrored) differentiates them: one hooded with a sack, one with a jaw strap, one with a ledger tag
   pinned to the brow, one whose arch is empty (only the bolts remain), two untouched. Same values
   as the colossus, no ink, so they sit in the plane.
4. **Heavy supports reduce vertical scale.** The near-plane bearer piers are so massive that the pit
   feels short. Restore the scale ladder rather than thinning them: draw two smaller echoes of the
   bearer in the gallery plane (`x * 0.35`) at about 40% size, and a row of tiny ones in the
   distance plane, so the figure appears at three sizes (§2). Add one hoist line from above the
   view through the gap between the piers to show that the ceiling is far higher than the frame.
5. **Mirrored backdrop alignment.** `drawBack(…, mirror)` maps the camera as
   `level.width - 480 - cam.x`, which places the colossus' axis about 10 px left of the boss anchor
   (col 30). In `rooms/B6.js`, translate the context by the measured offset before calling
   `B3.drawBack` (`g.translate(dx, 0)`), and widen nothing else. The approved drawing is untouched;
   only its placement moves.

## 8. Geometry proposals

Visual solutions first. None of these is needed for the slices; all are optional and each must
pass the challenge-equivalence check before anyone edits `room-maps.js`.

- **A2, ceiling above the sorter (cells 1,0; cols 34–54, rows 0–1).** Not needed: the ear trumpet's bell
  turns up toward the B5 hole just under the ceiling (done in the slice). No geometry change.
- **B4, the left wall (cols 1–12, rows 1–8).** The porter's left arm would read better with two more
  tiles of non-playable depth left of col 1. Not needed; the arm is drawn on the back wall instead.
- **C5, the lectern (cols 36–53, rows 12–15).** A one-tile notch at cols 44–45, row 12 would let the
  book's gutter sit lower. Rejected for now: the Choir's patrol and the jump arc onto the lectern
  depend on that row.

## 9. Painter interface

The district painters live in `districts/` (`common.js`, `intake.js`, `vertebrae.js`,
`registry.js`). Each file documents its API at the top; this is the summary.

```js
import * as D from '../districts/intake.js';     // or vertebrae.js, registry.js
export default D.room({
  far(g, P) {},      // optional: distance plane (k ≈ 0.12–0.2). Replaces the district vista.
  mid(g, P) {},      // optional: middle plane (k ≈ 0.45–0.6).
  wall(g, P) {},     // optional: back wall at k = 1, world pixels, behind the terrain: the landmark.
  near(g, P) {},     // optional: cut-paper foreground at k = 1, drawn after actors. Sparse.
  live: { back(g, f, S) {}, world(g, f, S) {}, front(g, f, S) {} },  // optional per-frame motion
  tiles: { ... },    // optional per-room overrides of the district terrain (see common.js)
});
```

Two more spec keys: `terrain(g, T)` runs after every terrain pass (draw things that must sit *over*
the terrain, such as B4's fingers on the sill; it is cached with the terrain, so nothing live), and
`k: { far: [kx, ky], mid: [kx, ky] }` overrides the district's parallax factors. `live.light`
replaces the district light.

`P` is the plane helper: `P.w, P.h` (canvas size), `P.kx, P.ky` (factors), `P.x(worldX)`,
`P.y(worldY)` (where a world point appears in this plane when the camera is centred on it),
`P.margin`, `P.W, P.H` (room size), `P.f` (the frame context), `P.grid`, `P.pal`, `P.open(x, y, w, h)`.
Primitives come from `common.js`: `box`, `line`, `poly`, `oval`, `ring`, `stamp`, `band`, `dither`,
`hash`, `mix`, `plate`, plus `at(cam, k, wx, wy)`, `still(f)` and `time(f)` for live motion. `room()`
returns a complete room module (`bake`, `terrain`, `back`, `light`, `world`, `front`, `sceneArt`)
honouring `opts.parallax`, `reduceMotion`, `highContrast` and `detail` (`low` skips mid and near).

District helpers (full signatures at the top of each file):

- `intake.js`: `horn` (receiving horn; colours may add a mouth colour), `bundle` (a body sewn in a
  sheet), `pylons`, `causeway` (`step` spaces the hangers), `ribs`, `sky`, `far`.
- `vertebrae.js`: `vertebra` (the motif, any scale), `BONE` ramp, `chimneys`, `hoist`, `pulley`,
  `sky`, `far`. Planks are grates; tops are hollow castings with a recessed flange.
- `registry.js`: `membrane` (veined skin window lit from behind), `shelf`, `spines` (keep them low in
  value behind planks: see C5's `SPINE`), `stitches`, `PAGE` ramp, `sky`, `far`.

Rules learned in the slices: a figure's skin is a local ramp (A2 cold grey, B4 heat-lit from below,
C5 grey-violet), never the raw `tissue` ramp, which is for wounds, tongues and living material.
Paint landmarks on `wall`; anything over the terrain goes in `terrain`; anything that must pass
behind a hall wall in `live.back` needs a clip (see A2). Keep the authored ladder and shutter
columns clear of detail: the default props draw over them.

## 10. Accent and value table

| Use | Colour | Never |
|---|---|---|
| Walkable lip, interactable | gold `#ffca42`, milk `#fffbd5` | on backdrop decoration |
| Active danger, telegraph, spike tips, slag surface | fire `#ff4c26` | on a landmark's skin or lights |
| Player side, exploitable openings | ice `#88fffa` | anywhere in room art except an opening the player can use |
| Ink | `#171931` | on far-plane objects |

The play plane is lighter and crisper than the backdrop. Backdrops sit back in value and
saturation; in `highContrast` they drop one more step.
