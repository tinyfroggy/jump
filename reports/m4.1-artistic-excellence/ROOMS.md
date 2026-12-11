# M4.1 rooms: room-by-room record

Every room, secret room, the arena, the Tutorial and the Training Room has one authored scene
(`js/env/scenes.js`, `js/env/scenes-rooms.js`). The gameplay map, collision, hazards, pickups,
enemies, camera and route are untouched. Only the planes behind and in front of the terrain changed.

**Secrets:** the three secret rooms are described by their interiors only. Nothing in any scene
marks, frames or lights a secret entrance. The foreground plane is masked to plain `#` terrain, so
cracked secret walls (`X`/`Y`), crumbles, anchors and gates never host a silhouette; this is
guarded by a test.

**Before/after:** for each room, the gallery (`gallery/index.html`) shows the matched M4 and M4.1
frames at identical cameras. The section id is the room id, for example `#r08`. Review pass 2
frames are the M4.1 side.

**Recognition** is from the blind test (one AI reviewer, titles and HUD hidden, 42 images in
random order; scored against a key it never saw). It is evidence about the art, not a player
study. Format: "M4.1 / M4 — would recognise again?"

Legend: *Sightline*, what the room lets you see beyond it (compression or release). *Repetition
risk*, what could make it look like its neighbours, and what prevents that.

## Gate (stone, cool)

| Room | Landmark (function) | Composition | Sightline | Repetition risk | Recognition |
|---|---|---|---|---|---|
| **R01** Outer Gate | Twin-towered gatehouse, portcullis lowered; dawn over the works behind the curtain wall | Wide: skyline band above, curtain wall in the mid plane, gatehouse mass on the right as the goal | Release: the first view of the whole facility and the Spire | Shares the skyline with R03, the Tutorial and R09. Here it is dawn-lit with banners; the gatehouse is unique | yes / maybe |
| **R02** Bell Court | A giant bell in its timber frame, belfry arches open on the right | Vertical-ish court. Bell enlarged in pass 2 to fill the upper left quarter, rope to the floor so every camera crosses it | Compression with two cool openings | Plain ashlar. Pass 2 fix: bell ×1.8, dark lip (no lit edge in air) | maybe / no (before pass 2) |
| **R03** Rampart Walk | Exposed rampart over the works, broken aqueduct between | Low horizon (62%), aqueduct in the mid plane, spike pits in the foreground | Strongest release on the route (exposed crossing) | Skyline shared, see R01. Pass 2 removed the wall-plane posts that stood in the spike pits | yes / no |
| **S1** (secret) | Low burial vaults: arched niches with slabs, one candle | Five-bay arcade at the floor, vault ribs above, one warm cone | Total compression | Arcade also used in R14. Here it is low, round-arched and grey-cool | yes / no |

## Bellows (iron, blue-grey)

| Room | Landmark | Composition | Sightline | Repetition risk | Recognition |
|---|---|---|---|---|---|
| **R04** Bellows Shaft | A giant bellows in the depth of the shaft behind a full-height opening | Vertical: two iron columns frame the opening, the bellows in the mid plane, a tank lower right | Into the machine (machine larger than the screen) | Reviewer named it a "great wooden gate". It is recognisable, but the bellows itself is not read as bellows (open defect D-12) | yes / no |
| **R05** Chain Gallery | Colossal winding wheel in its headframe, chains to the pit | Wheel hub lowered to ty 8 so typical cameras see it; headframe legs converge | Vast machine (larger than the screen) | Wheel also used in the arena ring. Different colour family and scale | yes / no |
| **R06** Pressure Lift | Two two-tile-wide pressure trunks, valve wheels, a pressure gauge between | Two verticals frame the climb; manifold against the ceiling | Compression, cool light from above | Pass 2: the trunks were doubled and the gauge added after a weak recognition result. Planks remain the only warm horizontals | maybe / no (before pass 2) |

## Forge (brick, warm)

| Room | Landmark | Composition | Sightline | Repetition risk | Recognition |
|---|---|---|---|---|---|
| **R07** Forge Floor | Two trip hammers over their anvils, cam wheels, hearth glow | Two diagonal hammer helves rhyme across the hall; glow rises from the floor | Interior, warm floor light | Pass 2: anvils darkened (one sat at a pit edge and looked standable) | yes / maybe |
| **S2** (secret) | Storeroom: tall cross-braced ingot racks, one lantern | Three dark rack bays, a lamp cone between | Total compression | Pass 2: racks rebuilt (were a ladder of fake ledges) | yes / maybe |
| **R08** Quench Pools | One huge furnace rising out of the slag lake, taller than the screen | Three bays: cool lancets (counter-light), furnace in a dark recess, low dark arch on (the way out) | Interior; the furnace leaves the top of the frame | The central competition room (COMPETITION.md). Pass 2: windows into the entry camera, piers recede | maybe / no (before pass 2) |
| **R09** Anvil Hall | A crucible hanging in front of a broken wall; through the breach the loading line works in the yard | Breach across the upper wall, crucible suspended against it, loading line in the mid plane | Release (a window to the outside), unlike R08's closed hall | Skyline in red, shared with R01/R03. The crucible and loading line are unique | yes / no |

## Slag Works (crust, ochre)

| Room | Landmark | Composition | Sightline | Repetition risk | Recognition |
|---|---|---|---|---|---|
| **R10** Ash Vault | A tipped ladle high on the left; its pour froze into the crust heap | Diagonal from ladle to heap; strata wall | Interior | The ladle is not in every camera (open defect D-13) | maybe / no |
| **R11** Kiln Chimney | Inside a flue: a round sooted drum lit from the open top, slag glowing below | Vertical drum, cool from the top, warm from the bottom. Pass 2 added sagging iron hoops to show curvature | Up the flue to the sky | Weakest room: the shaft walls are plain (open defect D-14) | no / no (before pass 2) |
| **R12** Slag Sluice | An aqueduct striding across the works on tall arches, the lake lighting it from beneath | Arcade in the mid plane across the whole room; crust mass below | Exposed crossing | Reviewer called the slag "a mud river" (open defect D-11) | yes / no |

## Spire (violet, cool)

| Room | Landmark | Composition | Sightline | Repetition risk | Recognition |
|---|---|---|---|---|---|
| **R13** Sight Line | A rose window on the axis of the central block; stained lancets between piers | Symmetric bays from the rose axis; spire windows sit on the pier grid | Interior, cool rose light | Pass 2: piers run into the floor (plinths looked like stepping stones over spikes) | yes / no |
| **R14** The Gauntlet | Nave arcade with candles; one bay collapsed to the sky | Long low arcade, the breach as a single release | Release in one bay | Arcade shared with S1. Here gothic and violet, with candles | maybe / no |
| **S3** (secret) | The keeper's study: bookcases to the ceiling, a reading lamp, one high window | Two bookcases frame the room, lamp on the axis | Total compression | Pass 2: books muted (yellow and magenta spines echoed pickups and enemies), shelf boards dark | yes / no |
| **R15** The Examiner's Door | Two hooded colossi with swords point down, either side of a tall window onto the Heart | Symmetric; colossi taller than the screen | Vast scale (statues), the window as a promise of the Heart | Pass 2: the clasped hands are a peaked shape (a flat block read as a step) | yes / no |
| **Arena** The Crucible Heart | A colossal furnace porthole frames the boss; its glass fills with metal phase by phase | Mandorla centred on the boss home, wider than the screen is tall | Monumental | Phase response is render-only (see below) | yes / yes (M4's idol was also recognisable) |

### Arena phase response (render-only)
- **Phase 1:** dark glass, with a molten seam along the bottom of the rim.
- **Phase 2:** molten metal fills the lower panes (a level line), and a pour runs down the far wall.
- **Phase 3:** every pane glows and the rim cracks open.
- **Defeated:** the glass goes dead and a cool shaft falls through the roof.

The overlay is chosen by a pure read of `world.chapter.boss` (tested). Attacks, timing, hitboxes
and sound are unchanged. The glow stays in the low warm light steps, so the boss and its attacks
keep the peak contrast.

## Tutorial and Training Room

| Room | Landmark | Composition | Recognition |
|---|---|---|---|
| **Tutorial** (Foundry yard) | An open yard below the facility, sheds and a gate, the Spire on the horizon all the way | Long skyline; battlements low; shed windows small and dim (pass 2: a flat pale square read as a placeholder) | yes / maybe |
| **Training Room** (Testing hall) | A long hall of numbered bays between iron frames | Pass 2 added stencilled bay numbers. The hall is 651 tiles long and the numbers give it a distance scale | no / no (before pass 2) |

## Camera spans
Every room was captured across its camera span: x and y from minimum to maximum, 2–3 steps per
axis plus the explicit entry cameras (`dist/m41/pairs/*`, review pass 2 captures). Spans checked
for:
- seams: none. Planes are baked with a 24 px margin.
- landmark presence: R02, R08 and R10 had gaps, and R02 and R08 were fixed.
- foreground covering gameplay: none, by construction (the fg is masked to terrain interiors).
