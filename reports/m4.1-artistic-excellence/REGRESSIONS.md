# M4.1 regressions: gameplay, routes, saves, menus, training isolation, framerate

M4.1 is meant to change the art only, so the check is whether anything else moved. The same suites ran
on M4 (`ace80fb`, before any M4.1 edit) and on the final M4.1 code. The outputs were compared file by
file. Raw logs are in the archive:

| Folder | Contents |
|---|---|
| `validation/baseline-m4/` | M4 |
| `validation/node/` | M4.1, Node |
| `validation/browser/` | M4.1, browser |

## Summary

| Check | M4 | M4.1 | Same? |
|---|---|---|---|
| `npm test` | 246/246 | **255/255** (the 9 new tests are M4.1 rendering-risk tests) | Every M4 test still passes |
| `validate-all` (measure, routes, secrets, shortcuts, full, full100, robustness × 3 switching modes) | 23/23 | **23/23** | Identical output: every route JSON, step count, sim time, death and hit count, relic and weapon list, and all movement measurements |
| Full 100% scripted run, recorded in the browser (assisted, full100) | hash `c677a055`, 24 135 steps | hash `c677a055`, 24 135 steps, rooms match, checksum match, 0 page errors | Identical |
| Browser smoke (title, New Run, pause, retry, Continue, export, corrupt save, Tutorial, Training, dev entry) | 19/19 | **19/19** | — |
| M4 browser checks (settings persistence, corrupt settings, Training isolation, dev tuning never persisted, pause freezes simulation, accessibility modes render) | 10/10 | **10/10** | — |
| Save compatibility M4 ↔ M4.1 (byte-identical saves and records for the same input, Continue, rollback) | — | **13/13** | — |
| Framerate identity: 30, 60 and 144 Hz, jittered 4–49 ms, native RAF; assisted, manual and sequence switching | Identical at every rate | **15/15 identical** | Same assisted hash as M4 (`c063411f`) |

## How "identical" was established

- **Node routes.** Each JSON from `validate-all` was compared with M4's after removing timing keys (wall
  clock, durations, generation dates). All 12 route JSON files were equal.
- **Text logs.** These were compared after stripping millisecond figures. The only differences are:
  - the 9 added test lines in `npm-test.txt`;
  - the order in which parallel jobs finished in `SUMMARY.txt`.
- **Movement measurements.** `measure.txt` (jump heights, air decay, every weapon's impulse) is
  identical apart from its generation timestamp.
- **Recording hash.** The gameplay recording replays the Node route bot's recorded input in the real
  page. `recordingHash` covers the input and `hashMatch` the per-step player state. Both builds give
  the same hash, so the M4 and M4.1 videos show the same play.

## Framerate identity (browser)

`tools/chapter/framerate-chapter.mjs` works as follows:

- It plays a route in Node and records the input per fixed step.
- It replays that input in the real game page, with `requestAnimationFrame` replaced by 30, 60 and
  144 Hz timers, jittered 4–49 ms timers, and the browser's own RAF. The five pages run at once.
- It compares a checksum over the player's position and velocity after every step, the room sequence,
  and the results screen.

| Mode | Route | Steps | Hash | 30 Hz | 60 Hz | 144 Hz | jittered 4–49 ms | native RAF | Longest frame (ms) |
|---|---|---|---|---|---|---|---|---|---|
| assisted | full | 24353 | `c063411f` | identical | identical | identical | identical | identical | 127–149 |
| manual | full | 24324 | `bd2c741c` | identical | identical | identical | identical | identical | 183–227 |
| sequence | full | 39191 | `afb41e0f` | identical | identical | identical | identical | identical | 150–218 |

All 15 runs: **identical** to the Node run (per-step checksum, room sequence, results). The assisted hash `c063411f` is the same as M4's own framerate record.

**The "longest frame" column is not a performance measurement.** Five pages run on one CPU at once,
under SwiftShader, while another project's test suite and this milestone's own capture jobs were also running (the manual and sequence runs overlapped the still and video captures). The figure is reported only
to show that very long frames (up to 12 steps of catch-up) still give identical results. M4's
equivalent run had 83–131 ms. For frame-time comparisons under controlled conditions, see
PERFORMANCE.md.

## Things that changed on purpose (not regressions)

- **Presentation only:**
  - the room scenes, the light, the hero sprites, the title scene and the arena phase overlays;
  - the slag terrain tiles (same tile size and collision).
- **The test harness** loads the hero sprite sets, as `index.html` does. Without this, Node runs
  printed "Using placeholders for: player_dash, hero_title". That was cosmetic: no simulation code
  reads sprite sizes.
- **Dev-only switches:** `?hero=m4`, `?scene=…`, `?home=…` and `?prefetch=0`. None of them is saved.
- **`JUMP.noHud`:** a capture-tooling flag that hides the HUD. It is never set by the game.

## Isolation

The following were checked and found unchanged:

- **Training Room and developer tools** write no save, records, analytics or settings. Leaving the
  Training Room restores the approved tuning (browser-m4).
- **Analytics stay local:** the export is a downloaded file and nothing is sent anywhere (browser-smoke).
- **Settings** are stored under the M4 key `jump.settings.v1` with the same schema.
- **Saves and settings across builds.** The save-compatibility tool ran with BEFORE = M4 and AFTER =
  M4.1; its messages still say "M3" and "M4" from the milestone it was written for. It shows:
  - M4.1 continues an M4 save;
  - M4 resumes an M4.1-written save (rollback);
  - the older build ignores the newer settings record without errors.
- **The scene prefetch worker** only bakes pixels. It receives a copy of the map and never sees the
  world, so it cannot affect the simulation. When it is unavailable, the game falls back to the
  synchronous bake, which produces the same bytes.
