# Movement capability reference (measured)

Every number here comes from the simulation, never from estimates.

**Sources**
- `tools/chapter/measure.mjs` produces the reach envelope. Output: [reach-measurements.txt](reach-measurements.txt) and [reach-measurements.json](reach-measurements.json).
- `npm run measure` (`tests/measure.mjs`) produces the single-move metrics. Output: [measure.txt](../validation/node/measure.txt).

**Method.** Simulation step 1/120 s, tiles of 16 px. "Across" and "up" are the best landing displacement found by scanning input timings and aim angles from a running start on flat ground. A route needs at least a 1-tile margin under these numbers; see [DIFFICULTY.md](DIFFICULTY.md).

## Reach envelope (tiles)

| Combination | Weapons | Across | Up |
|---|---|---|---|
| run jump | sword only | 4.7 | 3.0 |
| run jump + double jump | sword only | 7.9 | 5.7 |
| run jump + double jump + sword dash | sword only | 13.8 | 6.4 |
| run jump + pistol (down-back) + double jump + sword dash | pistol | 21.8 | 8.1 |
| run jump + double jump + machine-gun float (down-back) | machine gun | 18.2 | 5.7 |
| run jump + double jump + sniper (backwards) | sniper | 25.3 | 5.7 |
| run jump + rocket (down-back) + double jump + sword dash | rocket | 34.2 | 18.3 |
| jump + double jump + sword up | sword only | 0 | 10.7 |
| jump + double jump + pistol down | pistol | 0 | 11.2 |
| jump + double jump + pistol down + sword up | pistol | 0 | 16.3 |
| rocket jump (floor) | rocket | 0 | 25.1 |
| rocket jump + double jump + sword up | rocket | 0 | 32.7 |
| rocket jump + double jump + pistol down + sword up | rocket, pistol | 0 | 38.3 |

## Other measured facts used by the room design

These are comments in `tools/chapter/author-rooms.mjs`, checked against the measurements above.

- **Wall jumps.** Two walls 5 or fewer tiles apart can be wall-jumped forever; 6 or more apart cannot. Required climbs therefore never use narrow shafts; the r11 chimney is 14 wide.
- **Machine-gun skim.** It holds you about 10 tiles over 1-deep slag, because the ground effect needs stone within 60 px. It does not work over deep slag.
- **Sword dash.** About 61 px (3.8 tiles) in 150 ms. Charges refill only after about 0.9 s on the ground, which is why r04 needs a different tool for each step.
- **Hook pull.** 224 px in 825 ms (average 266 px/s). Jumping during the pull keeps the horizontal speed and adds lift (vy −148 → −224).
- **Deflect window.** 225 ms against a 150 px/s orb and 175 ms against a 260 px/s orb.
- **Input latency.** Manual weapon switching takes effect in 0 steps; a sword press produces movement in 1 step.

## Room gates derived from these numbers

| Room | Gate | Why it holds |
|---|---|---|
| r02 | a 12-tile rise, then 6 more | sword-only vertical reach is 10.7, with the pistol 16.3 |
| r04 | a 35-tile climb in steps | no single tool climbs it; the dash recharge forces a different tool per step |
| r05 | a spike gallery under an unreachable ceiling | only hook anchors bridge it |
| r10, r11 | 14-tile steps, reinforced floors and walls | the rocket alone gives 25 tiles vertical and breaks Y walls |
| r13 | gaps of 22 and 29 tiles | beyond the pistol (21.8) and the machine gun (18.2); the sniper is intended (25.3 + sword). A rocket line may also work (34.2 measured; unverified per room) |
