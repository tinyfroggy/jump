# Jump: Movement Evolution, Report Index

Implementation of `BIT-TASKS.md` on branch `movement-evolution`.

**Quick start:** `npm start`, then open `http://127.0.0.1:8080/?level=test&debug`.

| # | Document | Contents |
|---|---|---|
| 01 | [Executive Summary](01-executive-summary.md) | What was built, what changed, what was preserved, what is experimental, open issues |
| 02 | [Implementation Report](02-implementation-report.md) | Files, architecture, sword ability, resources, cooldowns, deflection, movement ownership, save migration |
| 03 | [Final Tuning Reference](03-tuning-reference.md) | Every value: original → proposed → final, with reasons |
| 04 | [Movement Benchmark](04-movement-benchmark.md) | Before/after table with conditions for each row, experiment toggles, combination reach, methodology |
| 05 | [Interaction Matrix](05-interaction-matrix.md) | What cancels, interrupts, preserves, consumes and restores what |
| 06 | [Test Report](06-test-report.md) | 112/112 tests, regression results, stability (7.4), frame-rate check, limitations, manual validation |
| 07 | [Designer Playtest Guide](07-designer-playtest-guide.md) | Launch, controls, stations, diagnostics, live tuning, cooldown experiment, combos, what to watch |
| 08 | [Visual Evidence](08-visual-evidence.md) | 11 real-speed 60 fps recordings, showcase reel, stills, UI screenshots |
| 09 | [Open Design Questions](09-open-design-questions.md) | Q1 deflect window, Q2 ground-dash charge, Q3 dash momentum, Q4 MG drift |

## Data and media

**[`data/`](data/)**

| File | Contents |
|---|---|
| `baseline.json` | Original build, measured |
| `after.json` | This build, measured |
| `after-momentum-fixed.json` | Experiment toggle: fixed dash momentum |
| `after-cooldown-shared.json` | Experiment toggle: shared cooldown |
| `reach.txt` | Combination reach |
| `momentum.txt` | Dash momentum cases |
| `ground-dash.txt` | Ground-dash charge comparison |
| `framerate.json` | Frame-rate check |
| `scenario-traces.json` | Per-step traces of the demonstration routes |
| `test-output.txt` | Full test run output |

**[`media/`](media/)**

- [`00-showcase-reel.mp4`](media/00-showcase-reel.mp4)
- 11 scenario videos with stills
- UI screenshots
- `capture-log.json`

The archive [`../jump-movement-evolution.zip`](../jump-movement-evolution.zip) contains this whole directory, for external review.

- It is built locally and not committed, so the media is not stored in git twice.
- To rebuild it: `cd reports && zip -r jump-movement-evolution.zip jump-movement-evolution`.

## Reproduce everything

All commands are run from the repo root.

```sh
npm test                                   # 112 tests
npm run measure                            # 7.2 metrics (--json, --set GROUP.key=value)
node tools/bench/reach.mjs                 # horizontal reach
node tools/bench/vert.mjs                  # vertical reach
node tools/bench/momentum.mjs              # dash momentum, 9 cases, fixed vs aware
node tools/bench/ground-dash.mjs           # shared vs free ground-dash charge
node tools/capture/trace.mjs               # scenario traces (headless)
npm start &                                # browser tools need the server
PLAYWRIGHT_CORE=/path/to/playwright-core node tools/capture/capture.mjs      # recordings and screenshots
PLAYWRIGHT_CORE=/path/to/playwright-core node tools/capture/framerate.mjs    # frame-rate independence
```
