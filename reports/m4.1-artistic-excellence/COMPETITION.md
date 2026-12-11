# M4.1 competitions: competing treatments, compared in-engine

All candidates are real in-engine scenes, not paintings. They stay in the code, so every rejected
option can be re-run on the current build:

- R08 (repetitive forge room): `?trial=new&room=r08&scene=monolith|vista|bays|hall`
- R06 (vertical room): `?trial=new&room=r06&scene=trunks|tank|lift`
- Home screen: `?home=threshold|overlook|gantry`

Method: each candidate was rendered at native 480×270 (viewed at ×2, integer) at the cameras a
player actually uses (entry, middle and exit spans). It was also checked in motion by scrolling
the camera through the room, in the scripted depth videos. The gallery (`gallery/index.html`,
"Competitions" section) shows the native-size frames side by side. The decision was made by me
(the implementing agent), not by players. The independent reviewers saw only the winners.

## R08, the quench hall over the slag lake (priority room)

Function: a long horizontal hall whose job is to be *the* forge room. It is the one room where the
furnace itself is seen whole and taller than the screen. R09, next door, has a different function:
a broken wall opening onto the outside loading line, with a suspended crucible as its landmark.

| Candidate | Idea | Verdict | Reason |
|---|---|---|---|
| **Hall** | Three bays. Cool lancet windows on the left as counter-light, a huge furnace in a dark recess between the slag pillars, a low dark arch on the right as the way on | **Selected** | One landmark, one direction. The furnace is world-anchored on the wall plane, so it cannot drift against the lake under vertical parallax. Warm (furnace and lake) and cool (windows) are separated left and right |
| Monolith | Colossal furnace in the mid plane, seen through a ragged breach | Rejected | The breach's stepped brick edge reads as stairs over the lake. A mid-plane furnace slides relative to the lake when the camera moves vertically, so it floats. The pier and breach compete with the furnace |
| Vista | Back wall gone, the forge complex glowing below the horizon | Rejected | It makes R08 another exterior crossing like R01, R03 and R12, which breaks the indoor/outdoor rhythm (Dead Cells: confined interiors vs release). The broken pier stumps at mixed heights read as pillars to stand on |
| Bays | Hall with a smaller furnace under an arch | Rejected as is, merged | The furnace is smaller than the screen and loses the monumental scale. The arch rim reads as a ledge. Its bay structure was kept and the Monolith's scale moved into it, which produced Hall |

Correction after review (pass 2): the piers were pushed dark, because at full value one continued
the real pillar to the ceiling. The windows were made taller (ty 2→12) so the cool bay appears in
the entry camera, and the glass was capped below the pickups. **Rejected inside pass 2:**
floor-to-ceiling lancets. In motion the pale strips read as columns.

## R06, the pressure-trunk shaft (vertical room)

Brief: the pipe must differ from the one-way planks in shape, edge and value.

| Candidate | Verdict | Reason |
|---|---|---|
| **Trunks**: two two-tile-wide vertical trunks, valve wheels, a cool pressure gauge between them, manifold against the ceiling | **Selected** | Everything is vertical, round and cool iron. The planks are flat, warm timber, and no horizontal pipe crosses the plank rows (26–34). The gauge is grey and large, so it is never read as an orange pickup ring |
| Tank: one giant riveted tank behind the climb | Rejected | Its horizontal hoop bands cross the shaft at ledge heights, the same shape language as the planks. The pale cylinder became the brightest thing in the shaft, above the pickups |
| Lift: a goods lift and counterweight in the depth, string courses at each storey | Rejected | The storey string courses are lit horizontals in open air (ledge mimicry). The lift in the mid plane is too faint to identify the room |

Correction after review (pass 2): the recognition reviewer called the first Trunks build "two
pipes with valves" (weak landmark). The trunks were doubled in width and the gauge was added.

## Home screen

Eye path required: hero → logo → selection. It must work with motion off.

| Candidate | Verdict | Reason |
|---|---|---|
| **Threshold**: the hero at the foot of the gatehouse arch, framed against the lit sky over the foundry; furnaces and steam in the middle distance; portcullis raised overhead | **Selected** | The arch is a frame that points to the hero, the logo sits in the dark upper left, and the menu sits in the quiet right. Steam is stateless (a function of time), and frozen under Reduce Motion |
| Overlook: the hero on a balustrade over the whole works | Rejected | Cluttered. The hero is lost among skyline shapes, and the balustrade bars compete with the menu |
| Gantry: the hero on a gantry beside a central stack | Rejected | The central stack splits the frame and competes with both logo and menu. The truss pattern is busy behind the text |

## Smaller in-place competitions recorded during the work

| Where | Tried | Kept | Why |
|---|---|---|---|
| Arena (Heart) | A crucible set piece above the boss | **Heart porthole** (mandorla around the boss home) | The crucible sat off the camera most of the fight. The porthole is centred on the boss home, so every camera frames the boss with it |
| S2 storeroom racks | (1) Shelf boards with ingot rows; (2) a solid staggered ingot stack | **Cross-braced iron racks** | (1) read as a ladder of fake ledges (A/B critique); (2) read as terrain brick; (3) uses only verticals and diagonals |
| Light cone | Hard triangular cone | **Soft teardrop cone, dimmer than the shrine** | The hard cone read as a solid pyramid or tent (A/B critique). R10's cone was replaced by light rising from the heap |
| Slag | Cobble-like crust | **Pour strata**: wavy layers, glassy skin, shrinkage cracks, bright lip | The cobble crust read as dirt, and the brief requires cooled industrial crust |
| Title hero | 16×18 game sprite scaled | **40×56 portrait sprite** (Codex) | At 16×18 the hero was too small to lead the eye path |
