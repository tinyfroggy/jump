// Camera mode comparison (M2 phase 5) on identical scripted inputs.
// Usage: node tools/bench/camera.mjs > reports/m2-game-feel/data/camera.txt
//
// The course and the metric definitions live in tests/support/camcourse.mjs (shared with
// tests/engine/camera.test.mjs). Player inputs are identical in every mode, so the player path is
// identical and only the camera differs. All numbers are from the headless simulation.
import { SCENARIOS, runScenario, metrics, setMode, EDGE_X, EDGE_Y } from '../../tests/support/camcourse.mjs';
import { CAMERA, CAMERA_MODES } from '../../js/config.js';
import { SANDBOX } from '../../js/levels/test-room.js';

const f = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
const pad = (s, n) => String(s).padStart(n);
const out = [];
const log = (...a) => out.push(a.join(' '));

log('# Camera comparison (scripted inputs, headless simulation, 120 Hz steps, 60 Hz display frames)');
log(`# Parameters: ${JSON.stringify(CAMERA)}`);
log(`# Course: ${SCENARIOS.map(s => s.id).join(', ')} (tests/support/camcourse.mjs)`);
log('');
log('## Whole course, per mode');
log('Columns:');
log('  offX/offY   mean |player - view centre| (px), max in brackets');
log(`  edge%      share of steps with the player centre within ${EDGE_X}px (x) / ${EDGE_Y}px (y) of the view edge`);
log('  ahead      mean / min distance from the player to the view edge in the direction of travel when |vx| > 100 px/s');
log('  below      mean / min distance to the bottom edge when falling faster than 250 px/s');
log('  vel        mean / max camera speed (px/s); acc p95 / max (px/s^2); dirX = horizontal camera reversals');
log('  shimmer    1-px back-and-forth of the rounded view within 3 frames');
log('  slip       mean / p95 view movement per 60 Hz frame (px): how far a still cursor slides over the world');
log('  aimErr     mean / p95 angle between the intended aim and the aim of a cursor held still on screen (deg)');
log('  shotErr    same, sampled at fire/sword presses: mean / max (deg)');
log('');
log(['mode', 'offX', 'offY', 'edge%', 'ahead', 'below', 'vel', 'acc', 'dirX', 'shimmer', 'slip', 'aimErr', 'shotErr'].map((s, i) => i ? pad(s, 14) : s.padEnd(4)).join(''));
const all = {};
for (const mode of CAMERA_MODES) {
  const runs = SCENARIOS.map(sc => runScenario(mode, sc));
  const m = all[mode] = metrics(runs);
  log([
    mode.padEnd(4),
    pad(`${f(m.meanOffX)} (${f(m.maxOffX, 0)})`, 14), pad(`${f(m.meanOffY)} (${f(m.maxOffY, 0)})`, 14),
    pad(f(m.nearEdgePct), 14), pad(`${f(m.aheadMean, 0)} / ${f(m.aheadMin, 0)}`, 14), pad(`${f(m.belowMean, 0)} / ${f(m.belowMin, 0)}`, 14),
    pad(`${f(m.velMean, 0)} / ${f(m.velMax, 0)}`, 14), pad(`${f(m.accP95, 0)} / ${f(m.accMax, 0)}`, 14), pad(m.dirChanges, 14),
    pad(m.shimmer, 14), pad(`${f(m.slipMean, 2)} / ${f(m.slipP95, 1)}`, 14), pad(`${f(m.aimErrMean)} / ${f(m.aimErrP95)}`, 14),
    pad(`${f(m.shotErrMean)} / ${f(m.shotErrMax)}`, 14),
  ].join(''));
}
log('');
log('Note: the cam_lab course has no camera rooms, so E behaves exactly like B there (its fallback).');
log('      D uses the same follow logic as C with a 480x270 view, so its distances are larger by design.');

log('');
log('## Per scenario: distance ahead (mean px) / aim error (mean deg) / max camera acceleration (px/s^2)');
log(['scenario'.padEnd(12), ...CAMERA_MODES.filter(m => m !== 'E').map(m => pad(m, 22))].join(''));
for (const sc of SCENARIOS) {
  const cells = CAMERA_MODES.filter(m => m !== 'E').map(mode => {
    const m = metrics([runScenario(mode, sc)]);
    return pad(`${f(m.aheadMean, 0)} / ${f(m.aimErrMean)} / ${f(m.accMax, 0)}`, 22);
  });
  log([sc.id.padEnd(12), ...cells].join(''));
}

// Fixed-room demo: walk from sandbox room 2 into the tall room 3 (station K).
log('');
log('## Station K (camera rooms): walk from room 2 into the tall room 3');
const K = SANDBOX.BAYS.K;
const rooms = { id: 'rooms', dur: 3.5, ev: [[0, 'hold', 'right'], [2.6, 'release', 'right']] };
log(['mode', 'view x at start', 'view x at end', 'max px/step', 'player-off max', 'aimErr'].map((s, i) => i ? pad(s, 18) : s.padEnd(4)).join(''));
for (const mode of CAMERA_MODES) {
  const r = runScenario(mode, rooms, { level: 'test', col: K + 40, row: SANDBOX.FLOOR });
  let maxStep = 0;
  for (let i = 1; i < r.steps.length; i++) maxStep = Math.max(maxStep, Math.abs(r.steps[i].cx - r.steps[i - 1].cx));
  const m = metrics([r]);
  log([mode.padEnd(4), pad(f(r.steps[0].cx), 18), pad(f(r.steps[r.steps.length - 1].cx), 18), pad(f(maxStep, 2), 18),
    pad(f(m.maxOffX), 18), pad(f(m.aimErrMean), 18)].join(''));
}
setMode('A');
console.log(out.join('\n'));
