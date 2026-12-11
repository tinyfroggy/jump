#!/usr/bin/env bash
# Node-side validation sweep for The First Trial. Writes every log to $1
# (default reports/m3-first-trial/validation/node) and prints a one-line verdict per check.
# The browser checks (framerate-chapter.mjs, browser-smoke.mjs) need a static server and Playwright;
# see engineering/REPRODUCE.md.
set -u
cd "$(dirname "$0")/../.."
OUT=${1:-reports/m3-first-trial/validation/node}
mkdir -p "$OUT"
: > "$OUT/SUMMARY.txt"
run() { # name, command...   (runs in background subshells too, so verdicts go to SUMMARY.txt)
  local name=$1; shift
  if "$@" > "$OUT/$name.txt" 2>&1; then echo "PASS  $name" | tee -a "$OUT/SUMMARY.txt"
  else echo "FAIL  $name (see $OUT/$name.txt)" | tee -a "$OUT/SUMMARY.txt"; fi
}
run npm-test npm test
run measure npm run measure
for m in assisted manual sequence; do
  run "rooms-$m" node tools/chapter/run-routes.mjs --room all --mode $m &
  run "secrets-$m" node tools/chapter/run-routes.mjs --secrets --mode $m &
  run "shortcuts-$m" node tools/chapter/run-routes.mjs --shortcuts --mode $m &
  wait
  run "full-$m" node tools/chapter/run-routes.mjs --full --mode $m --json "$OUT/full-$m.json" &
  run "full100-$m" node tools/chapter/run-routes.mjs --full100 --mode $m --json "$OUT/full100-$m.json" --analytics "$OUT/analytics-export-full100-$m.json" &
  run "shortcut-run-$m" node tools/chapter/run-routes.mjs --shortcut --mode $m --json "$OUT/shortcut-run-$m.json" &
  wait
done
for m in assisted manual sequence; do
  run "robustness-$m" node tools/chapter/run-routes.mjs --robust --trials 10 --mode $m --json "$OUT/robustness-$m.json" &
done
wait
! grep -q "^FAIL" "$OUT/SUMMARY.txt"
