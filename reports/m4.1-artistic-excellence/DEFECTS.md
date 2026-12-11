# M4.1 defect register

Sources:
- **AB**: the independent blind A/B critique (`review/ab-critique.md`).
- **RT**: the blind recognition test (`review/recognition.md`).
- **SELF**: my own review passes.
- **TEST**: automated tests.

Severity: H = misleads play or breaks a brief requirement; M = hurts readability or identity; L = polish.
Status: **fixed** (with the commit), **open**, **won't fix** (with the reason).

| ID | Where | Defect | Src | Sev | Status |
|---|---|---|---|---|---|
| D-01 | R03 | Capped wall posts stood in the spike pits like safe footholds | AB | H | fixed 79f6586: wall-plane posts removed |
| D-02 | R13 | Pier plinths over the spike strip looked like stepping stones | AB | H | fixed 79f6586: piers run into the floor, no cap or base |
| D-03 | S2 | Ingot racks formed a ladder of fake ledges at jump spacing | AB | H | fixed 79f6586: cross-braced racks with only verticals and diagonals (two intermediate attempts rejected, see COMPETITION.md) |
| D-04 | S1 | Burial slabs at single-jump height read as ledges | AB | H | fixed 79f6586: slabs sunk to R1 with a dark top |
| D-05 | S3 | Shelf boards read as ledges; yellow and magenta book spines echoed pickup and hostile colours | AB | H | fixed 79f6586: boards dark, spines from the muted ramp only |
| D-06 | R04 | Bellows saturated, read as a wall or door that swallows the platform | AB | H | fixed before review (dark iron bellows, v2). The pair the critic saw predates that. The RT still calls it a "gate": see D-12 |
| D-07 | R08 | Background pier continued the real pillar to the ceiling; the way over looked walled off | AB | H | fixed 79f6586: piers at v1, no lit edge, no base |
| D-08 | R15 | Statue's flat clasped-hands block sat level with the start ledge (a step) | AB | M-H | fixed 79f6586: peaked hands, dark crossguard |
| D-09 | R12 | Pier capitals at platform height read as ledges | AB | M-H | fixed 79f6586: wall piers removed |
| D-10 | R07 | Anvil at the pit edge looked standable | AB | M-H | fixed 79f6586: anvil body and top pushed dark |
| D-11 | R12 | Slag lake band read as "mud river" | RT, AB | M | **open**: the strata texture reads as crust in close-up, but at the far plane scale the colour is too close to earth. Needs a zone-palette pass on the slag haze |
| D-12 | R04 | Bellows recognised as "a great wooden gate", not a bellows | RT | M | **open**: the room is recognisable (identity met), but the machine's function does not read. A visible nozzle or the rocker arm in the typical camera would fix it |
| D-13 | R10 | The ladle landmark is out of most camera spans | SELF, RT | M | **open** |
| D-14 | R11 | Flue walls plain; weakest room for recognition | RT | M | partly fixed 79f6586 (iron hoops show the drum's curvature); still the weakest room |
| D-15 | Training Room | No identity ("dark red shaft"); "numbered bays" were not actually numbered | RT, SELF | M | fixed 79f6586: stencilled bay numbers. Still plain between them |
| D-16 | Settings | High Contrast darkens the background but does not raise the player or pickups | AB | M | **won't fix in M4.1**: settings behaviour was in the keep list; recorded as a suggestion for a later milestone |
| D-17 | Reduce Motion | Embers still drawn under Reduce Motion | AB | L | **won't fix**: by design since M4 (slower, fewer embers; the title scene and machinery freeze). The static capture could not show the slowdown |
| D-18 | R08, R13 | Window glass was the brightest element in a forge room, above the pickup | AB | M | fixed 79f6586 for R08 (glass capped at W1). R13's stained glass is within the reserved-colour rule but still bright: **open (L)** |
| D-19 | S2, S3 | Light cones brighter than the shrine; no visible source | AB | M | fixed 79f6586: cone k 1.0 → 0.6; the lantern is drawn at the apex |
| D-20 | Hero | Legs nearly black, vanished on dark walls | AB | M | fixed 79f6586 (Codex): lower body lightened (#362b46 → #675771, #584965 → #85748c) |
| D-21 | Hero | Run cycle had no vertical bob; one frame read as a stumble | AB | L | fixed 79f6586 (Codex): one-pixel bob, scarf motion |
| D-22 | Hero | Teal hood close in hue to the blue-grey Gate stone | AB | L | **open**: separation is by value (the hood is lighter) and outline; hue is not changed, to keep the signature colour |
| D-23 | R05 | Hanging chains could read as climbable | AB | L | **won't fix**: the game has no climbing, the chains are background and dim |
| D-24 | Tutorial | Flat pale "window" square read as a placeholder | AB | L | fixed 79f6586: small dim twin panes |
| D-25 | Tutorial, R09 | Crane beam directly under a target reads as its perch | AB | M | **open**: far-plane crane arms are placed procedurally; a placement check against interactables is not implemented |
| D-26 | R09 | Stepped brick edge of the breach reads as stairs; dither band reads as mud | AB | M | **open** |
| D-27 | R01, R03, R09, Tutorial | One skyline (with the Spire) repeats across four rooms | RT | M | **open (accepted)**: the Spire as a constant compass point is intentional; the rooms differ by their foreground landmark (RT recognised all four) |
| D-28 | Arena | Orange rim highlight at platform height | AB | M | fixed 79f6586: the lower half of the rim highlight is dark |
| D-29 | R02 | Belfry arch sill under the top-right platform read as a ledge | AB | M | fixed 79f6586: no sill. Window sills are now off by default everywhere |
| D-30 | R08 | Furnace hoops and tuyere pipes are horizontal lit runs of 32–65 px over the lake | TEST (diagnostic) | L | **accepted**: inside the furnace's silhouette, read as part of the object; the tuyeres were dimmed |
| D-31 | r01, r08, r13 | Earlier: lit parapet (r01), hearth step (r08), arena orange too close to slag (L2/E) | TEST | H | fixed 934a989 (the tests found them) |
| D-32 | All rooms | Room entry hitched 70–260 ms: the authored scene was baked on the first draw (M4: ~15 ms) | TEST (perf) | H | fixed 5189156: bounded light pass (identical bytes) + neighbour prefetch worker; cold entry 9.7 ms mean (PERFORMANCE.md) |
| D-33 | Gallery | Room pairs showed M4's HUD but not M4.1's (M4 has no HUD-off switch), an unequal comparison | SELF | L | fixed: pairs captured with HUD C on in both builds. The blind recognition set had the HUD strip cropped from both, so it was not affected |
