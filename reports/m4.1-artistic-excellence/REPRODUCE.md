# Reproducing the M4.1 evidence

Run everything from the repository root (`source/` in the archive).

**Requirements**
- Node 20 or later.
- ffmpeg.
- Python 3 (packaging only).
- Playwright-core with Chromium, given by path. Example: `export PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core`.

All captures use disposable browser profiles and synthetic state. They never read a real save.

## Servers
Serve the M4 build (`m4-visual-identity` @ ace80fb) and the M4.1 build side by side:
```sh
(cd ../jump-m4 && PORT=8081 node tools/serve.mjs &)
PORT=8082 node tools/serve.mjs &
```

## Tests and gameplay validation
```sh
npm test                                                  # node:test suites (includes tests/m41.test.mjs)
tools/chapter/validate-all.sh dist/m41/validate-m41b      # always pass an output dir
dist/m41/browser2/run.sh                                  # browser chain (see validation/browser/)
```

The browser chain runs these scripts:
- `tools/chapter/browser-smoke.mjs`
- `tools/m4/browser-m4.mjs`
- `tools/m4/save-compat.mjs`: an M4 save made on :8081, loaded on :8082
- `tools/chapter/framerate-chapter.mjs`: once per switching mode

## Performance
```sh
node tools/m41/perf.mjs --before http://127.0.0.1:8081/ --after http://127.0.0.1:8082/ --runs 3 --dwell 3 --json dist/m41/perf/perf.json
node tools/m41/perf.mjs --before http://127.0.0.1:8081/ --after http://127.0.0.1:8082/ --runs 3 --dwell 60 --json dist/m41/perf/perf-dwell60.json
```

Identity of the entry-hitch fix (same bytes before and after; prefetched = synchronous):
```sh
node tools/m41/plane-hash.mjs dist/m41/hash-a.json   # run on two builds or commits, then: cmp hash-a.json hash-b.json
node tools/m41/prefetch-check.mjs dist/m41/hash-a.json   # 76 room/setting checks: worker hit, same bytes
```

## Stills, gallery, videos
```sh
tools/m41/gallery-sources.sh dist/m41/gal-src             # every still, both builds
node tools/m41/capture.mjs reports/m4.1-artistic-excellence/media/clips              # hero, title, depth
JUMP_URL=http://127.0.0.1:8082/ node tools/chapter/capture-chapter.mjs reports/m4.1-artistic-excellence/media/gameplay \
    --mode assisted --order full100 --name gameplay-100pct-assisted
node tools/m41/cut-media.mjs ../jump-m4/reports/m4-visual-identity/media/gameplay/gameplay-100pct-assisted.mp4 \
    reports/m4.1-artistic-excellence/media/gameplay/gameplay-100pct-assisted.mp4 reports/m4.1-artistic-excellence/media/clips
node tools/m41/gallery.mjs dist/m41/gal-src dist/m41/gallery reports/m4.1-artistic-excellence/media/clips
```

Single views:
- `node tools/m41/shot.mjs <out> r08 --nohud --spans 2` renders one room's camera spans.
- `--cam X,Y` sets an explicit camera.
- `--boss 2|3|done` sets the arena phase state.
- `--settings '{"parallax":"off"}'` applies player settings.

## Package
```sh
python3 tools/m41/package.py && python3 tools/m41/verify-package.py
```
