# M4.1 performance: M4 against M4.1

## Conditions (read this first)

- **Simulated, not physical.** All figures come from headless Chromium 159 with **SwiftShader** (software
  GL: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero))"), on a 12-core Linux desktop, 1920x1080
  viewport. No GPU, no physical display and no physical device was measured. SwiftShader runs 2D canvas
  on the CPU, so `drawImage`-heavy work costs more here than on a GPU-backed browser. Absolute numbers are
  therefore pessimistic. The comparison holds because both builds ran in the same browser, alternating.
  **Physical hardware performance: pending.**
- **Machine load.** Another project's test suite (bun, BEAM, postgres) was running throughout. Load average
  was 5.3 at the start and 3.4 at the end of the final runs (`validation/performance/load-final.log`). The
  noise is symmetric because the builds alternate run by run. It is visible in the `--dwell 3` set, where
  M4's own entry figures rose from 18.3 to 26.5 ms against the earlier set.
- **Method.** `tools/m41/perf.mjs`, 3 runs, builds alternating (M4 on :8081 from `ace80fb`, M4.1 on :8082).
  - **Frames.** 15 scenes (title, tutorial, training, r01, r03, r05–r09, r11–r13, s2, arena) × 240
    draw-only plus 240 step+draw frames × 3 runs. That is **n = 10 800 frames per build per figure**,
    timed one call per `requestAnimationFrame` after 60 warm-up steps and 30 warm-up frames.
  - **Entry.** A fresh page tours 18 rooms 3 times. Entry = `enterRoom` + first draw, **n = 54 per build**
    (18 rooms × 3 runs). "Cold" = first visit; "repeat" = second tour. The heap is read after a forced GC
    following each tour.
  - **Dwell.** `--dwell` is the number of step+draw frames spent in a room before the next one.
    - **3:** a dash through every room in 50 ms, far faster than play allows (a crossing takes seconds).
    - **60:** one second in each room, still faster than any real crossing.

## Frame times (n = 10 800 per build, ms)

| Set | Build | Draw median | p95 | p99 | worst | Step+draw median | p95 | p99 | worst | Frames > 8.3 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| dwell 60 (quiet) | M4 | 0.9 | 1.5 | 1.9 | 3.2 | 0.9 | 1.7 | 2.0 | 2.7 | 0 |
| dwell 60 (quiet) | M4.1 | 0.9 | 1.5 | 1.8 | 3.0 | 1.0 | 1.6 | 2.0 | 3.1 | 0 |
| dwell 3 (loaded) | M4 | 0.9 | 1.9 | 2.9 | 6.6 | 1.0 | 2.0 | 3.0 | 9.9 | 2 |
| dwell 3 (loaded) | M4.1 | 1.0 | 1.8 | 2.4 | 6.5 | 1.1 | 1.9 | 2.8 | 7.7 | 0 |

**Steady-state frame cost is unchanged.** All planes are baked once, and a frame is a handful of
`drawImage` calls plus sprites. Neither build comes near the 8.3 ms budget of a 120 Hz display, except two
M4 frames during the loaded set.

## Room entry (n = 54 per build, ms)

| Set | Build | Cold mean | median | p95 | p99/worst | Repeat mean | Repeat p95 | Repeat worst |
|---|---|---|---|---|---|---|---|---|
| dwell 60 | M4 | 16.6 | 16.8 | 33.6 | 35.5 | 13.3 | 19.3 | 25.0 |
| dwell 60 | **M4.1** | **9.7** | 9.4 | **16.5** | **19.7** | 10.8 | 50.8 | 58.1 |
| dwell 3 | M4 | 26.5 | 20.7 | 56.2 | 73.9 | 20.2 | 60.1 | 62.3 |
| dwell 3 | M4.1 | 34.1 | 11.2 | 107.6 | 125.9 | 26.8 | 80.3 | 108.0 |
| *before the fix* | *M4.1* | *75.7* | *66.9* | *155.4* | *259.6* | *69.6* | *131.6* | *156.8* |

How to read it:

- **At a one-second dwell, M4.1 enters rooms faster than M4.** The cold mean is 9.7 against 16.6 ms, and
  the worst case 19.7 against 35.5 ms. Only 2 of 54 entries went over 16.7 ms, against 27 for M4.
- **The M4.1 repeat worst (58 ms) is one room.** Of its 3 slow entries, all are r02, visited straight after
  the arena: the tour's own wrap-around jump. The arena does not border r02, so the prefetch cannot have it
  ready. Play reaches a non-adjacent room only through Continue, a checkpoint respawn into an evicted room,
  or `?room=`. Those happen behind a transition, not mid-run. Every other repeat entry was 4–13 ms.
- **At a 3-frame dwell the worker cannot keep up.** About a third of entries were baked synchronously (hits
  35/34/41 of 55 per run). The prefetch therefore lowers the median (11.2 ms) but not the tail. This dwell
  is not reachable in play; it is reported as the worst case of the method.
- **Prefetch counters** (`perf*.json` → `prefetch`):
  - dwell 60: 52 hits, 3 synchronous bakes and 0 errors per run;
  - dwell 3: 34–41 hits, 14–21 synchronous bakes and 0 errors per run.

## What M4's 14.6 ms average first entry and 26.7 ms spike were

M4 reported a 14.6 ms average first entry with a 26.7 ms spike. Splitting entry into the `enterRoom` call
and the first draw shows:

- `enterRoom` (simulation, level build): 2.6 ms mean, 4.4 ms worst, the same in both builds.
- **The first draw is the cost:** 14.0 ms mean and 27.6 ms worst for M4 at dwell 60. The worst is r14,
  then r05, r07 and r11.

A CPU profile of M4's r14 first entry (43 ms total under the profiler) attributes it to the room's
**back-cache bake**:

| Share | Work |
|---|---|
| 18.1 ms | `drawImage`: stamping every composed kit prop into a room-sized canvas, CPU-rasterised under SwiftShader |
| 9.1 ms | `buildBack` JavaScript |
| 4.4 ms | `putImageData` |
| ~3 ms | `composeRoom` analysis |

The spike rooms are the large ones with the most props. It is a one-off per room: the cache is reused
until the 3-room LRU evicts it. On a GPU-backed browser, `drawImage` is far cheaper, so the figure is
mainly an artefact of software rendering. M4.1 keeps that bake, with fewer props in authored-scene rooms.
The remaining 7 ms M4.1 first draw is that bake plus the rim light and the interior mask.

## The M4.1 regression and its fix

The first M4.1 build baked each room's authored scene on its first draw:

- four planes;
- banded lighting over every pixel for every light;
- phase overlays in the arena.

That made entry 75.7 ms mean and 259.6 ms worst (r08 186 ms cold), a visible hitch on every room
change. It was fixed in two steps, both presentation-only:

1. **Same bytes, less work** (`js/env/scene.js`).
   - The light pass now runs light-major: each light visits only its own bounding box (`lightBox`).
     Previously every pixel visited every light. A packed colour lookup table replaces per-pixel string
     colour lookups.
   - Verified byte-identical: 96 plane hashes covering 19 rooms × 4 settings, plus the competition
     variants (`cmp` of before/after hashes).
   - Bake time fell about 40%, e.g. r08 130 → 70 ms.
2. **Off the main thread** (`js/env/scene-worker.js`, `js/env/env.js`).
   - When a room is entered, a module Web Worker bakes the scenes of the rooms its doors lead to.
   - The main thread only copies the finished RGBA into canvases. The copy happens when the worker
     answers, not on entry.
   - Up to 6 prebuilt rooms are held. The key includes direction, detail, contrast and parallax, so a
     settings change never serves a stale scene.
   - Without `Worker`, on `file://`, or with `?prefetch=0`, the game falls back to the synchronous bake.
   - Verified two ways:
     - **In the browser:** all 19 rooms × 4 settings, entered from a neighbour, were worker hits with
       byte-identical planes (76/76).
     - **In Node:** `tests/m41.test.mjs` runs the worker's message handler and checks that its output is
       cloneable and byte-identical to a main-thread build.

Neither step touches the simulation: `npm test`, the framerate-identity runs and the route bots are in
`validation/`.

## Memory

| Build | Heap after load → tour 1 → tour 2 → tour 3 (MB, dwell 60, 3 runs) | Growth tour 2 → 3 |
|---|---|---|
| M4 | 3.7–3.8 → 4.6 → 4.7 → 4.7 | ≤ 0.05 MB |
| M4.1 | 4.1–9.3 → 5.0 → 5.1 → 5.1–5.2 | ≤ 0.1 MB |

- No growth across repeat tours in either build: no leak signal.
- M4.1 holds about 0.4–0.5 MB more JS heap: scene tables and light lists.
- The 9.3 MB load reading (1 run of 3 at dwell 60, and every run at dwell 3) is transient at page load,
  before the first GC settles. It falls to 5.0 MB after one tour.
- Canvas backing stores, including prebuilt scenes, live outside the JS heap and are **not** in these
  figures. The worst case is 6 prebuilt rooms plus 3 cached ones. Each has 4 planes the size of the room
  plus the parallax margin, roughly 1–3 MB of RGBA per room.

## Limits of this measurement

- SwiftShader only; no GPU and no physical device (see Conditions).
- The machine was shared with another project's workload.
- 3 runs per build; n = 54 entries per build per set.
- Worker timing depends on core count: on a single-core device, prefetch competes with the main thread.
- First page load (module fetch and title bake) is not in the entry figures. The title-scene draw is in
  the frame table (room "title").

Raw files:

- `validation/performance/perf-dwell60.{json,log}` and `perf.{json,log}` (dwell 3);
- `perf-pre-optimisation.{json,log}` (before the fix);
- `load.log` and `load-final.log`.
