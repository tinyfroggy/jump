# Reproducing the M4 evidence

You need:
- Node 20 or newer;
- ffmpeg;
- a `playwright-core` install with Chromium.

The game itself has no dependencies. Every browser tool reads `PLAYWRIGHT_CORE`, the path to
`playwright-core`. The base URL comes from `JUMP_URL`, or from `BEFORE_URL` and `AFTER_URL` for
the tools that compare two builds.

```sh
# Serve the M4 build (after) and, for comparisons, an M3 checkout (before)
PORT=8081 node tools/serve.mjs                # in the M4 checkout
PORT=8080 node tools/serve.mjs                # in an M3 checkout (main at 7aff828)
export PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core
```

| What | Command | Output |
|---|---|---|
| Unit and simulation tests | `npm test` | 246 tests |
| Node validation sweep (routes, secrets, shortcuts, robustness) | `bash tools/chapter/validate-all.sh reports/m4-visual-identity/validation/gameplay-regressions/node` | 23 verdicts in `SUMMARY.txt` |
| Display-rate determinism | `JUMP_URL=http://127.0.0.1:8081/ node tools/chapter/framerate-chapter.mjs --mode assisted --order full` (also `manual --order full100` and `sequence --order full`) | IDENTICAL at 30 Hz, 60 Hz, 144 Hz, native and jittered timing |
| Browser smoke | `JUMP_URL=http://127.0.0.1:8081/ node tools/chapter/browser-smoke.mjs` | 19 checks |
| M4 browser checks | `JUMP_URL=http://127.0.0.1:8081/ node tools/m4/browser-m4.mjs` | 10 checks |
| Save compatibility M3 ↔ M4 | `BEFORE_URL=http://127.0.0.1:8080/ AFTER_URL=http://127.0.0.1:8081/ node tools/m4/save-compat.mjs` | 13 checks |
| Before evidence | `JUMP_URL=http://127.0.0.1:8080/ node tools/m4/evidence.mjs dist/m4-evidence/before` | Stills, replay checksum |
| After evidence | `JUMP_URL=http://127.0.0.1:8081/ node tools/m4/evidence.mjs dist/m4-evidence/after` | Stills, replay checksum `c677a055` |
| Performance | `node tools/m4/perf.mjs --before http://127.0.0.1:8080/ --after http://127.0.0.1:8081/` | `dist/m4-evidence/perf.json` |
| Gallery | `node tools/m4/gallery.mjs dist/m4-evidence dist/m4-gallery` | Offline `index.html` |
| Palette and asset sheets | `JUMP_URL=http://127.0.0.1:8081/ node tools/m4/art-sheets.mjs dist/m4-art` | PNG sheets, `sprites.json` |
| Menu videos | `JUMP_URL=http://127.0.0.1:8081/ node tools/m4/capture-ui.mjs reports/m4-visual-identity/media/menus` | 6 clips, 1440×810 |
| 100 % gameplay video | `JUMP_URL=http://127.0.0.1:8081/ node tools/chapter/capture-chapter.mjs reports/m4-visual-identity/media/gameplay --mode assisted --order full100 --name gameplay-100pct-assisted` | 201 s video and marks |
| Zone, boss and overview clips | `node tools/m4/cut-media.mjs` | `media/environments`, `media/boss`, `media/overview` |
| Final archive | `python3 tools/m4/package.py` then `PLAYWRIGHT_CORE=… python3 tools/m4/verify-package.py` | `dist/JUMP-M4-VISUAL-IDENTITY-FINAL.zip`, `.sha256` and `.verify.txt` |

## Scripted input

Every recording and replay is driven by scripted input:
- **Gameplay** uses the route bot (`tools/chapter/routes.mjs`), recorded step by step in the Node
  simulation and replayed in the page.
- **Menus** use scripted key presses (`tools/m4/capture-ui.mjs`).

Each video carries a burned-in "SCRIPTED INPUT" label. None of it is human play.

Capture speed never affects what is recorded:
- the gameplay capture advances exactly 4 fixed steps (1/30 s) per video frame;
- the menu capture installs a virtual clock in the page.

Each video is therefore smooth and repeatable, whatever the load on the machine.
