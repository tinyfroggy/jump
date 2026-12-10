# M2 — Game Feel, Input Responsiveness & Movement Refinement

Branch `movement-evolution`. Commits from `2642420` to the report commit; nothing is pushed or merged.
**Phase 2 (contextual sword deflection without dash) was cancelled by the designer.** The M1 Dash + Slash + Deflect behaviour is unchanged (see [04](04-sword-deflection.md)).

| # | Document | What it covers |
|---|---|---|
| 01 | [Executive summary](01-executive-summary.md) | Results, recommendations, and what still needs a human |
| 02 | [Implementation and architecture](02-implementation-architecture.md) | Every change, file by file, and how the experiment switches work |
| 03 | [Controller audit](03-controller-audit.md) | Stick pipeline before/after, device arbitration. **Physical pad validation is pending.** |
| 04 | [Sword deflection](04-sword-deflection.md) | Phase 2 cancelled; evidence that M1 behaviour is preserved |
| 05 | [Training dummy](05-training-dummy.md) | Target capability, station I, counters |
| 06 | [MG comparison](06-mg-comparison.md) | current / support / ground-effect modes |
| 07 | [Camera comparison](07-camera-comparison.md) | Modes A–E, measurements, recommendation |
| 08 | [HUD modes](08-hud-modes.md) | A / B / C screenshots and evaluation |
| 09 | [Weapon sequence](09-weapon-sequence.md) | Manual / Assisted / Sequence, rules, integrity, course results |
| 10 | [Test results](10-test-results.md) | 184 tests, M1 benchmarks, frame-rate validation |
| 11 | [Designer playtest guide](11-designer-playtest-guide.md) | What to try and what to answer, per system |
| 12 | [Limitations and decisions](12-limitations-and-decisions.md) | Open decisions with recommendations |

## Launch

```sh
npm start                      # node tools/serve.mjs -> http://127.0.0.1:8080/
```

Open `http://127.0.0.1:8080/?level=test&debug` to start in the sandbox with the debug overlay on.
Press `` ` `` (Backquote) to toggle the overlay. The dev keys below work only while it is open.

| Experiment | Dev key (overlay open) | URL parameter | Values (default first) |
|---|---|---|---|
| Camera mode | `V` cycles | `?cam=` | `A` (M1) · `B` · `C` · `D` (480×270) · `E` (rooms, station K) |
| HUD mode | `U` cycles | `?hud=` | `A` (M1 full) · `B` · `C` |
| Weapon switching | `O` cycles (also *Weapon switching* in the menu) | `?switch=sequence` | Manual / Assisted come from the saved preference · Sequence is session-only |
| Sequence MG rule | — | `?mgseq=` | `empty` · `release` |
| MG air mode | `N` cycles | `?mg=` | `current` (M1) · `support` · `ground` |
| Controller page | `P` (then `-` `=` deadzone, `K` hysteresis, `X` axes, `L` legacy A/B, `0` reset) | — | — |
| Stations | `[` `]` previous / next | `?level=test` | A–L |
| Other | `B` hitboxes · `G` refill · `T` turrets · `Y` reset target counters · `C` cooldown mode · `M` dash momentum | — | — |

Example: `http://127.0.0.1:8080/?level=test&debug&cam=C&hud=C&switch=sequence&mgseq=release`.

New sandbox stations: **I** training dummies, **J** MG ground effect, **K** camera rooms, **L** switching course.

## Evidence and labelling

- Every recording and screenshot here comes from **scripted input** driving the real game in headless Chromium. Each file is labelled that way. None of it is human gameplay.
- No physical gamepad was available. Controller results come from **mocked input** (tests and benches). Physical validation is **pending** ([03](03-controller-audit.md)).
- Large media is kept out of git (`.gitignore`): camera comparison videos (`media/*.mp4`) and their contact sheets (`media/camera-*.png`). They are in the external review archive `reports/m2-game-feel-review.zip` (also gitignored). The HUD screenshots (`media/hud/`, 0.9 MB) are committed.
- Raw data is in `data/`. Every number in these documents comes from a file there, and every file can be regenerated with the command in its header.
