# M4.1 restart point

Branch `m4.1-artistic-excellence` from `ace80fb` (M4), worktree `~/dev/jump-m41`. Nothing merged or pushed.
Reference servers: `PORT=8081` serves `~/dev/jump-m4` (M4), `PORT=8082` serves this worktree
(`PORT=… nohup node tools/serve.mjs &`). Playwright: `PLAYWRIGHT_CORE=/home/mrfrog1/dev/afk/node_modules/playwright-core`.
Generated media lives in `dist/m41/` (gitignored).

## Done
- Baseline on M4 code before edits: npm test 246/246, validate-all 23/23 (copied to `dist/m41/baseline-validate/`),
  evidence stills 105 shots `dist/m41/baseline-m4/`. NOTE: always pass an explicit OUT dir to
  `tools/chapter/validate-all.sh` (default writes into tracked `reports/m3-first-trial/...`).
- Scene system: `js/env/paint.js`, `arch.js`, `scene.js` (planes far/mid/wall/fg, banded light with a
  dithered first step, rim light, fg mask, phase overlays), `scene-kit.js`, `scenes-rooms.js` (every room,
  secret, arena, tutorial, training), `scenes.js` (R08 competition + registry). Wired in `env.js`, `compose.js`.
- Competitions decided: R08 hall (monolith/vista/bays rejected), R06 trunks (tank/lift rejected),
  home threshold (overlook/gantry rejected). `?scene=` and `?home=` pick variants (never saved).
- Hero (Codex): `js/sprites-hero.js` 16x18 wired via `art.js` (`?hero=m4` shows the M4 hero);
  title portrait `js/sprites-hero-title.js` 40x56 on the home scene.
- Slag: palette desaturated; wall painter `crust` = pour strata; terrain tiles redrawn as strata (Codex).
- Arena: Heart porthole frames the boss; overlays p2/p3/done (render-only).
- Tools: `tools/m41/shot.mjs` (`--nohud --cam X,Y --boss 2|3|done --q`), `title-shot.mjs`, `hero-sheet.mjs`.

- Docs: research, COMPETITION, DECISIONS, ROOMS, DEFECTS (register D-01..D-31), REVIEW (AI reviewers only;
  no human validation), PROVENANCE, REPRODUCE.
- Review pass 1 + pass 2 corrections committed (79f6586).
- Room-entry hitch fixed: light-major banded light with per-light bounding boxes + colour LUT (identical bytes,
  96 plane hashes), then a module worker (`js/env/scene-worker.js`) prefetches neighbouring rooms' scenes
  (76 room/setting checks byte-identical; first draw 70-190 ms -> 4-12 ms). `?prefetch=0` disables it.
- Media/packaging tools: `tools/m41/{capture,cut-media,gallery,package,verify-package,perf}.mjs|py`,
  `gallery-sources.sh`.

- Final validation on 6ed4a73: npm test 255/255; validate-all 23/23 identical to M4 (dist/m41/validate-m41b);
  browser smoke 19/19, browser-m4 10/10, save-compat 13/13, framerate 15/15 identical (dist/m41/browser2).
- Perf: dist/m41/perf/{perf.json (dwell 3), perf-dwell60.json, perf-pre-optimisation.json}.
- Media: gameplay recording hash c677a055 = M4; clips in reports/m4.1-artistic-excellence/media/clips (9);
  stills dist/m41/gal-src (pairs with HUD on both builds); gallery dist/m41/gallery.
- Docs complete: START-HERE, EXECUTIVE-SUMMARY, REGRESSIONS, PERFORMANCE, LIMITATIONS (+ earlier docs).

## Status: delivered (not merged, not pushed)
Packaged with `python3 tools/m41/package.py` and verified with `verify-package.py` (clean extract, launch,
smoke 19/19, M4 checks 10/10, offline gallery with spoiler-free entry, video playback, npm test 255/255,
privacy). Size and SHA-256 are in `dist/JUMP-M4.1-ARTISTIC-EXCELLENCE-FINAL.zip.verify.txt`, written outside the
archive because the archive cannot contain its own hash.
To rebuild: rerun those two commands. Pending items are listed in LIMITATIONS.md: human validation, physical
hardware, physical controller. Next is the user's merge decision; M5 is not started.
Never commit M4.md / MASTER-PLAN.md / BIT-TASKS.md / JUMP-CURRENT-STATE.md / the brief / media / ZIP.
