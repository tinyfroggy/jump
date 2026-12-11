# Provenance and licences

**All M4.1 art is original.** It contains no copied, traced, sampled or licensed third-party artwork, sprite, font, texture or sound.

| Material | Made by | How |
|---|---|---|
| Room scenes, light, depth planes, arena phase overlays, title scene background (`js/env/*.js`, `js/ui/home-scene.js`) | Claude (code) | Procedural painting in code: rectangles, polygons, dithers and value ramps over the M4 indexed palette. No image files. |
| Hero sprites (`js/sprites-hero.js`), title hero portrait (`js/sprites-hero-title.js`), slag strata terrain tiles | Codex (gpt-6.2-sol), from written briefs | Pixel grids typed as data, in the project's own palette. No reference images were given or used. |
| M4 hero (kept for `?hero=m4`), palette, UI, HUD, fonts, audio | M4 and earlier milestones | Unchanged. See the M4 provenance. |
| Gallery page and video labels | Claude (code) | The gallery is plain HTML and CSS with inline JS, no external code. The burned-in video labels use the capture machine's default sans font (Noto Sans, SIL Open Font License) through ffmpeg. That font is rendered into the video pixels only and is not shipped as a file. |

## Research references

The five games in `research.md` were studied through public articles and developer talks. Only lessons were taken: principles of value, light, layering and silhouette. No image from them is in the game, the archive or the gallery. Where a lesson was applied is recorded in `research.md` and `DECISIONS.md`.

## Tools (development only, not shipped in `playable/`)
- **Node.js:** runs the test runner and the static server.
- **Playwright-core with headless Chromium:** captures and browser checks. It is used from a local install and is not a project dependency.
- **ffmpeg / ffprobe:** video encoding and checks.
- **ImageMagick:** contact sheets during review.

M4.1 added no package dependency: `package.json` has no dependencies. The game uses no network and no external service.
