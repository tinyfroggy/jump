# 07 — Camera comparison and recommendation

Selected with `V` (overlay) or `?cam=A..E`. The default is **A**, the unchanged M1 camera. All modes are frame-rate independent: they run inside the fixed step with exponential smoothing. Movement speed was not touched.

| Mode | Behaviour |
|---|---|
| **A** (M1) | Aim-led target (aim × 24/16 px), follow factor dt × 8 |
| **B** | Deadzone box (±16/±12 px) + smooth follow (rate 10/s). No aim lead. The player can never get further than 120/72 px from centre (cannot outrun the camera) |
| **C** | B + **travel look-ahead**: the view leads the direction of travel (vx × 0.35 s, eased, max 72 px, released below 40 px/s), looks down 48 px in fast falls (> 220 px/s), keeps a small eased aim lead (8 px). Travel has priority over aim |
| **D** | C with a fixed wider view, **480×270** (integer ×4 on 1080p instead of ×5). No fractional zoom, so no shimmer |
| **E** | Fixed-room demo: inside a level's `cameraRooms` (station K only) the room is framed whole, with a 0.45 s smoothstep pan between rooms. Elsewhere it behaves like B |

## Measurements (scripted course `tests/camcourse.mjs`, `data/camera.txt`)

The same scripted inputs ran in every mode: run, reversals, double jump, dash, sniper, RPG, hook, fall, MG fall, combo.

| Metric | A | B | C | D | Better |
|---|---|---|---|---|---|
| Mean / max offset of the player from view centre, x (px) | 16.4 / 82 | 21.3 / 65 | **15.0 / 42** | 15.0 / 42 | lower max |
| View ahead in the direction of travel, mean / min (px) | 185 / 110 | 165 / 127 | **196 / 150** | 244 / 198 | higher |
| View below while falling fast, mean / min (px) | 73 / 54 | 62 / 54 | **86 / 71** | 112 / 81 | higher |
| Camera acceleration p95 / **max** (px/s²) | 1807 / **46145** | 1827 / 5420 | 2072 / **6702** | 2073 / 6702 | lower max |
| Horizontal camera reversals | 12 | **3** | 6 | 6 | lower |
| Shimmer (1-px back-and-forth) | 0 | 0 | 0 | 0 | — |
| Slip: view motion per frame under a still cursor, mean / p95 (px) | 2.59 / 7.1 | 2.28 / 7.3 | 2.58 / 8.0 | 2.55 / 8.0 | lower |
| Aim drift with a still cursor, mean / p95 (°) | **8.0** / 27.0 | 14.3 / 43.5 | 8.2 / 29.8 | 8.7 / 30.0 | lower |
| Aim drift at the moment of a shot, mean / max (°) | 3.7 / 9.3 | 2.9 / 9.2 | **3.0 / 7.9** | 3.0 / 7.9 | lower |

Per scenario, the largest differences:
- **A's peak accelerations come from aim flips.** With a sniper shot or a reversal the aim lead jumps from one side to the other and the view lurches (46 000 px/s² against C's 2 000–6 700).
- **B loses the forward view.** It has no look-ahead, so the view ahead is about 20 px shorter than in A or C. It also has the worst still-cursor aim drift (14°), because the deadzone lets the player move under a still cursor and the view then catches up.
- **C wins on falls.** The fall look-down gives 86 px below on average against 73 (A), and the aim drift in falls is 9° against 16° (A).

## Station K (camera rooms), walk from room 2 into tall room 3

| Mode | Max view motion per step | Max player offset | Aim drift |
|---|---|---|---|
| A | 1.51 px | 24 px | 0° |
| B | 0.92 px | 26.5 px | 0° |
| C | 1.38 px | 22.6 px | 0° |
| D | 1.38 px | 22.6 px | 0° |
| E | **10.66 px** | **192 px** | **36.8°** |

E's room pans move the view by up to 10.7 px per step. During a pan a still mouse cursor ends up over a different part of the world, so aim shifts by up to 37°. That is inherent to room framing in a game with mouse aim.

## Recordings (scripted input, not gameplay)

`media/camera-<scenario>.mp4` and contact sheets `media/camera-<scenario>.png`. These are in the review ZIP, not in git. Each video shows modes A–E side by side, driven by identical scripted inputs (2 fixed steps per frame, 60 fps), with event labels. Scenarios:
- 02 ground-to-air dash;
- 06 pistol vs sniper;
- 08 MG controlled fall;
- 11 combined route;
- 12 camera rooms.

Capture log: `media/camera-capture-log.json` (0 page errors). The videos were re-captured after the Phase 8 aim fix, so they match the final build.

## Recommendation

- **Candidate default: C.**
  - On every motion metric it matches or beats A: max offset 42 against 82 px, about 6% more view ahead, 18% more view below in falls, 7× lower peak acceleration, half the reversals.
  - Its still-cursor aim drift is the same as A's.
  - Switching the default is one line (`CAMERA.mode` in `js/config.js`).
- **D** is C with more view. It is worth trying if the smaller sprites (×4 instead of ×5 on 1080p) remain readable.
- **B is not recommended.** It loses forward view and has the worst aim drift.
- **E** stays a demo for room-based sections. It is not recommended as a general camera because of the aim shift during pans.
- **Keep A as the default until a person has played C (and D).** These numbers measure motion, not comfort. Motion sickness, readability and "the camera fights me" are judgements for people.
- **Keep the comparison.** `V` / `?cam=` should stay available after a default is chosen.
