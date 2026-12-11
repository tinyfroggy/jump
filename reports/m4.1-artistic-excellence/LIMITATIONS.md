# M4.1 known limitations

## Validation that has not happened

- **No human validation.** The A/B review and the room-recognition test (REVIEW.md) were run by AI agents
  working from screenshots and videos. They are not players and not a substitute for a playtest. Human
  playtesting of M4.1's art is **pending**.
- **Recognition was not repeated after correction pass 2.** The 14/5/2 recognition result predates the
  pass-2 corrections, which touched R04, R11, the Training Room and the fake-ledge defects. Whether
  recognition improved is unmeasured.
- **Physical hardware: pending.** Every measurement ran in headless Chromium with SwiftShader software GL
  (PERFORMANCE.md). No GPU-backed browser, phone, handheld or high-refresh physical display was used.
- **The 30, 60 and 144 Hz and irregular-timing runs are emulated display rates.** Headless Chromium
  replaces `requestAnimationFrame` with 30, 60 and 144 Hz timers, jittered 4–49 ms timers, and the
  browser's own RAF (validation/browser/framerate-*.txt). The runs show that the simulation is
  identical across those timings. They are not a test of real displays.
- **Physical controller validation: pending.** No gamepad was attached. Gamepad paths are covered only by
  mocked-input tests, which are not physical gamepad testing.

## Art defects still open (DEFECTS.md)

| ID | Where | Issue |
|---|---|---|
| D-11 | R12 | At far-plane scale, the slag lake's colour sits too close to earth: "mud river" to one reviewer |
| D-12 | R04 | The bellows reads as a gate. The room is recognisable, but the machine's function is not |
| D-13 | R10 | The ladle landmark is outside most camera spans |
| D-14 | R11 | Weakest room for recognition. The flue walls are still plain between the new hoops |
| D-18 | R13 | Stained glass is within the reserved-colour rule, but bright for a forge room |
| D-22 | Hero | The teal hood is close in hue to the blue-grey Gate stone; it separates by value only |
| D-25 | Tutorial, R09 | Procedurally placed far-plane crane arms can sit directly under a target and read as its perch |
| D-26 | R09 | The breach's stepped brick edge reads as stairs, and its dither band reads as mud |
| D-27 | R01, R03, R09, Tutorial | One skyline repeats. This is accepted: the Spire is a deliberate compass point |

Won't fix in M4.1:

- **D-16:** High Contrast darkens the background but does not raise the player or pickups. Settings
  behaviour was in the keep list.
- **D-17:** embers still drift under Reduce Motion (slower, as designed since M4).
- **D-23:** the R05 chains could read as climbable, but there is no climbing and they are dim.

## Engineering

- **Room entry after a non-adjacent jump.** Continue, checkpoint respawn into an evicted room, or `?room=`
  still bakes the scene synchronously: up to about 60 ms under SwiftShader. Neighbouring rooms are
  prefetched by a worker. Without `Worker`, on `file://`, or with `?prefetch=0`, every new room bakes
  synchronously, as in the pre-fix figures (PERFORMANCE.md).
- **Canvas memory.** Prebuilt and cached scenes (up to 6 + 3 rooms) hold several MB of canvas backing
  store outside the JS heap. This was not measured on a memory-constrained device.
- **The home screen keeps the threshold composition.** It shows the hero on an industrial overlook, but
  the competition's literal overlook variant was rejected (COMPETITION.md). The title scene freezes under
  Reduce Motion; the embers slow down but stay.
- **The game must be served over http.** Opening `index.html` from `file://` fails, as in M4, because ES
  modules are blocked there; `playable/` includes `node tools/serve.mjs`.
- **The gallery covers what the capture tools frame.** Room pairs use fixed camera spans, so a room's
  landmark can fall outside them (D-13). Videos are scripted input or scripted camera pans, never human
  play.

## Scope not attempted (by the brief)

The following are unchanged by design and were not revisited:

- gameplay, collision, physics, the room graph, hazards, enemies and boss patterns;
- the HUD design (HUD C), settings behaviour and save format.
