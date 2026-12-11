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

## Next (in order)
1. Per-camera pass all rooms (full / reduced / off parallax, high contrast); room notes in ROOMS.md.
2. Docs: research.md, COMPETITION.md, DECISIONS.md, ROOMS.md, DEFECTS.md.
3. Independent review → correction pass → defect register.
4. New tests; npm test; validate-all (explicit OUT); perf M4 vs M4.1; gallery; videos (scripted-input labels); ZIP; verify.
5. Commit with pathspec only. Never commit M4.md / MASTER-PLAN.md / BIT-TASKS.md / JUMP-CURRENT-STATE.md / brief.
