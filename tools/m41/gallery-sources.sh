#!/usr/bin/env bash
# Captures every still the M4.1 gallery shows, from both builds under the same conditions:
# fresh disposable browser profiles, synthetic state, HUD off unless stated, 2x the 480x270 view.
#   M4_URL=http://127.0.0.1:8081/ M41_URL=http://127.0.0.1:8082/ PLAYWRIGHT_CORE=... \
#     tools/m41/gallery-sources.sh <outDir>
# Then: node tools/m41/gallery.mjs <outDir> <galleryDir>
set -euo pipefail
OUT=${1:?outDir}
M4=${M4_URL:-http://127.0.0.1:8081/}
M41=${M41_URL:-http://127.0.0.1:8082/}
S="node tools/m41/shot.mjs"
T="node tools/m41/title-shot.mjs"
ROOMS=(r01 r02 r03 r04 r05 r06 r07 r08 r09 r10 r11 r12 r13 r14 r15 s1 s2 s3 arena tutorial test)
mkdir -p "$OUT"

# Room pairs: two camera spans per axis (the room's corners). Same files in m4/ and m41/.
# The HUD stays on in both: M4 has no HUD-off switch (JUMP.noHud is M4.1 capture tooling), so
# hiding it on one side only would make the pair unequal. HUD C itself is unchanged.
$S "$OUT/pairs/m4" "${ROOMS[@]}" --spans 2 --url "$M4"
$S "$OUT/pairs/m41" "${ROOMS[@]}" --spans 2 --url "$M41"
# Boss phases: the same boss state forced in both builds (render-only overlays in M4.1).
for b in 2 3 done; do
  $S "$OUT/pairs/m4" arena --boss "$b" --spans 2 --url "$M4"
  $S "$OUT/pairs/m41" arena --boss "$b" --spans 2 --url "$M41"
done
# With the HUD (HUD C unchanged).
$S "$OUT/hud/m4" r01 r08 r13 arena --spans 1 --url "$M4"
$S "$OUT/hud/m41" r01 r08 r13 arena --spans 1 --url "$M41"

# Title (fresh profile), two moments of the ambient loop.
$T "$OUT/title/m4/title" --url "$M4" --times 0,3
$T "$OUT/title/m41/title" --url "$M41" --times 0,3

# Competitions (M4.1 build, ?scene= / ?home= variants, never saved).
$S "$OUT/competition" r08:hall r08:monolith r08:vista r08:bays r06:trunks r06:tank r06:lift --nohud --spans 2 --url "$M41"
for h in threshold overlook gantry; do $T "$OUT/competition/home-$h" --url "$M41" --q "home=$h" --times 0; done

# Accessibility views (M4.1): a scrolled camera, so parallax differences show.
declare -A SET=([default]='{}' [noparallax]='{"parallax":"off"}' [reducedparallax]='{"parallax":"reduced"}' [hicontrast]='{"highContrast":true}' [reducedmotion]='{"reduceMotion":true}')
for m in default noparallax reducedparallax hicontrast reducedmotion; do
  $S "$OUT/a11y" r03 --nohud --cam 336,25 --settings "${SET[$m]}" --tag "$m" --url "$M41"
  $S "$OUT/a11y" r06 --nohud --cam 48,217 --settings "${SET[$m]}" --tag "$m" --url "$M41"
  $S "$OUT/a11y" r08 --nohud --cam 320,57 --settings "${SET[$m]}" --tag "$m" --url "$M41"
  $S "$OUT/a11y" arena --nohud --cam 80,41 --settings "${SET[$m]}" --tag "$m" --url "$M41"
done

# Window sizes: what a 720p and a 1080p browser window shows (integer-scaled canvas, letterbox).
for vp in 1280x720 1920x1080; do
  $S "$OUT/res" r08 r15 arena --spans 1 --vp "$vp" --page --tag "${vp#*x}p" --url "$M41"
done

# Hero sheet: M4 hero (first column) and the M4.1 hero, colour / silhouette / grayscale.
mkdir -p "$OUT/hero"
node tools/m41/hero-sheet.mjs "$OUT/hero/hero-sheet.png" js/sprites-hero.js player_
echo "gallery sources -> $OUT"
