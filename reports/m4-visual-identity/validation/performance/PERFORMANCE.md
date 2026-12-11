# Performance: M3 (before) vs M4 (after)

**Machine:** 12th Gen Intel Core i5-12450H (12 threads).

**Browser:** headless Chromium with **SwiftShader** (software GL). There is no GPU in this
environment. Every number is CPU-bound and pessimistic compared with a desktop browser that has
hardware acceleration. Compare the two columns with each other; don't read the absolute values
as targets.

Raw data is in `perf.json` (tool: `tools/m4/perf.mjs`) and `framerate-*.txt` (tool:
`tools/chapter/framerate-chapter.mjs`).

## 1. Per-frame cost

Viewport 1920×1080. Each room was warmed up first (60 steps, then 30 frames). Then 240 frames
were timed, one call per `requestAnimationFrame`, using in-page `performance.now()`, which is
coarsened to 0.1 ms.
- **Draw:** render only.
- **Step + draw:** one fixed 1/120 s simulation step plus the render.

The final run (run 3 of 3, machine load average 1.9) is in `perf.json`:

| Room | Draw median, M3 → M4 (ms) | Draw p99, M3 → M4 (ms) | Draw max, M3 → M4 (ms) | Step + draw p99, M3 → M4 (ms) |
|---|---|---|---|---|
| Title / home scene | 0.4 → 0.4 | 0.9 → 0.8 | 1.1 → 0.9 | 0.9 → 1.1 |
| Tutorial | 0.3 → 0.8 | 0.6 → 1.8 | 0.9 → 1.9 | 0.6 → 1.9 |
| Training Room | 0.3 → 0.8 | 0.5 → 2.0 | 0.7 → 2.2 | 1.0 → 1.2 |
| R01 Gatehouse | 0.3 → 0.7 | 0.8 → 1.8 | 0.9 → 2.1 | 1.0 → 1.7 |
| R05 Bellows | 0.3 → 0.7 | 0.8 → 1.6 | 0.8 → 1.9 | 1.1 → 1.6 |
| R07 Forge | 0.4 → 0.8 | 0.9 → 1.6 | 1.0 → 1.7 | 1.2 → 1.7 |
| R11 Slag | 0.4 → 0.8 | 1.0 → 1.6 | 1.0 → 1.8 | 0.9 → 1.9 |
| R13 Spire | 0.3 → 1.0 | 0.8 → 1.9 | 0.9 → 2.0 | 1.0 → 1.6 |
| Arena | 0.3 → 0.8 | 0.9 → 1.5 | 1.0 → 1.6 | 0.9 → 1.5 |

In software GL, M4 roughly doubles to triples the CPU cost of a frame: the median goes from
0.3–0.4 ms to 0.7–1.0 ms. The worst frame in the final run was 2.2 ms. No frame went over 8.3 ms,
the 120 Hz budget; the 144 Hz budget is 6.9 ms.

The three runs agree on the medians. Run 2 had a single 26.7 ms draw frame in R07, out of the
2 160 M4 frames timed in that run. Runs 1 and 3 had none, and step + draw in the same room
stayed at 2 ms or less, so it looks like an outside stall (garbage collection or the machine's
other load) rather than a steady cost. It is still recorded here.

## 2. Entering a room for the first time

Entering a room runs one frame that does the one-off work. M3 bakes the terrain. M4 also
composes the room, bakes the back and front planes, and uploads those canvases for the first time.
The table shows that frame for 15 room entries (R02–R15 and the arena):

| Run (load average) | M3 mean | M3 max | M4 mean | M4 max |
|---|---|---|---|---|
| 1 (4.5) | 11.9 ms | 17.6 ms | 14.9 ms | 21.0 ms |
| 2 (3.5) | 6.2 ms | 9.0 ms | 18.7 ms | 27.0 ms |
| 3 (1.9, in `perf.json`) | 7.6 ms | 10.8 ms | 14.6 ms | 20.2 ms |

On the quietest run, a first room entry costs about **2× M3** (about +7 ms). The worst entry was
about 20 ms, which is one missed frame at 60 Hz.

Optimisations made during M4. Both produce pixel-identical output: the indexed-sprite bake was
compared on 14 rooms, and the edge pass on 19 rooms × 3 directions.
- **Indexed sprites** are recoloured with one `putImageData` per sprite instead of one
  `fillRect` per pixel. This cut the mean entry cost by about 12 %.
- **The ruined-edge pass** of the back plane now collects its pixel operations in a mask and
  applies them as two blits. Before, it made thousands of 1 px canvas calls. In an interleaved
  A/B run, `buildBack` went from 20.9 to 14.2 ms mean and from 43.4 to 29.3 ms max, about 32 %
  faster, under heavy machine load.

What remains is mostly building the back plane and the first draw of the new room-sized canvas
(a texture upload in software GL).

**Effect on play:** the worst case can miss one 60 Hz frame on the frame where a new room is
entered. The simulation is unaffected, because the fixed-step accumulator catches up. Rooms
already in the 3-room cache cost nothing. One follow-up is to pre-bake neighbouring rooms in idle
frames ([known limitations](../known-limitations/KNOWN-LIMITATIONS.md)).

## 3. Whole-chapter replay at different display rates

The determinism harness plays the complete chapter in the real page as recorded input (three
routes). It runs at 30 Hz, 60 Hz, native `requestAnimationFrame`, 144 Hz, and with irregular
frame timing (4–49 ms jitter), and compares each run with the Node simulation by checksum.

| Route (steps) | Hash (same as M3) | 30 Hz | 60 Hz | native RAF | 144 Hz | jittered |
|---|---|---|---|---|---|---|
| Assisted, full (24 353) | `c063411f` | IDENTICAL, 28.8 fps | IDENTICAL, 56.6 fps | IDENTICAL, 60 fps | IDENTICAL, 132.4 fps | IDENTICAL, 35.9 fps |
| Manual, full 100 % (23 932) | `ae66d05` | IDENTICAL, 28.5 fps | IDENTICAL, 55.6 fps | IDENTICAL, 59.9 fps | IDENTICAL, 127.7 fps | IDENTICAL, 35.5 fps |
| Sequence, full (39 191) | `afb41e0f` | IDENTICAL, 28.8 fps | IDENTICAL, 56.8 fps | IDENTICAL, 60 fps | IDENTICAL, 133.2 fps | IDENTICAL, 35.9 fps |

On the same harness, M3 reached 29.4 / 59.0–59.2 / 60 / 145.8–146.4 / 36.9–37.0 fps. The M4
runs had other load on the machine; all five clocks run at once, and media encoding overlapped
the sequence run. So the M4 figures are a pessimistic, rough comparison:
- about 2–6 % fewer frames at 30 and 60 Hz;
- 9–13 % fewer at 144 Hz;
- the same under native RAF.

The simulation result is identical at every rate.

The "longest frame" values (80–240 ms) appear in both M3 and M4 logs. They come from the
headless harness (page start-up, the hash probe) and are not frames a player sees.

## 4. Settings that reduce cost

- **Background detail Low:** composition density × 0.55.
- **Background parallax Off/Reduced:** skips or simplifies the layer draws.
- **Particles Reduced/Off:** draws fewer ambient particles. Gameplay particles are unchanged.
- **Vignette Off.**

None of these settings changes the simulation; `tests/m4.test.mjs` asserts this.
