# Reproducing the build and the validation

The examples below run from `source/` in the ZIP, or from the repository root. Both have the same layout.

## Requirements

| Task | Needs |
|---|---|
| Play | Node ≥ 18 (for the bundled static server), or any static HTTP server. A modern desktop browser. |
| Node validation | Node ≥ 18 only. No npm install: the project has no dependencies. |
| Browser validation and capture | `playwright-core` plus a Chromium build. Point `PLAYWRIGHT_CORE` at the `playwright-core` package directory. Capture also needs `ffmpeg`. |

## Play

```sh
node tools/serve.mjs          # http://127.0.0.1:8080/ (PORT=… to change)
# then open the URL and choose "The First Trial: Begin"
```

ES modules do not load from `file://`, so a server is required. As an alternative, run `python3 -m http.server 8080` in the same folder.

URL options:
- `?trial=new`: jump straight into a new run.
- `?trial=continue`: resume the saved run.
- `?debug`: open the developer overlay.
- `?trial=continue&room=r07`: developer room entry. It is flagged `dev`, never saved, and never sets records.

## Node validation (about 25 s on a multi-core machine)

```sh
npm test                                   # 223 unit, regression and chapter tests
npm run measure                            # movement reach measurements
sh tools/chapter/validate-all.sh           # everything below, with a PASS/FAIL summary
```

`validate-all.sh` writes to `reports/m3-first-trial/validation/node/`. You can also run the pieces yourself:

```sh
node tools/chapter/run-routes.mjs --mode assisted --room all # every room and the boss
node tools/chapter/run-routes.mjs --mode assisted --secrets  # S1–S3 on their own
node tools/chapter/run-routes.mjs --mode assisted --shortcuts
node tools/chapter/run-routes.mjs --mode assisted --full     # fresh save, main path, start to results
node tools/chapter/run-routes.mjs --mode assisted --full100 --analytics out.json   # with all secrets, and the analytics export
node tools/chapter/run-routes.mjs --mode assisted --shortcut # secrets plus the k1 shortcut
node tools/chapter/run-routes.mjs --mode assisted --robust --trials 10
```

`--mode` takes `assisted`, `manual` or `sequence`.

## Browser validation

```sh
export PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core
PORT=8093 node tools/serve.mjs &
export JUMP_URL=http://127.0.0.1:8093/
node tools/chapter/browser-smoke.mjs --json smoke.json
node tools/chapter/framerate-chapter.mjs --mode assisted --order full --json fr.json   # about 5 min per rate set
```

## Media

```sh
node tools/chapter/capture-chapter.mjs out/ --mode assisted --order full100 --name gameplay-100pct-assisted
node tools/chapter/cut-media.mjs           # clips and stills from the four recordings (paths: see its header)
node tools/chapter/stills.mjs              # title, pause and HUD stills
node tools/chapter/world-map.mjs           # design/world-map.{dot,svg,png} (needs graphviz)
```

Every recording is made from scripted input, which is deterministic. Each is checksum-matched against the Node simulation, and none is human gameplay.
