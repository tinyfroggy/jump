// Sword dash momentum: fixed vs aware (BIT-TASKS 1.8), the nine listed cases.
// For each case: speed along the dash direction just before the press, speed along it
// on the step the dash ends, and displacement along it in the 0.5 s after the press.
// Usage: node tools/bench/momentum.mjs
import { makeSim, TILE } from '../../tests/support/harness.mjs';
import { SWORD } from '../../js/tuning.js';

const rad = d => d * Math.PI / 180;
const airborne = s => { s.place(30 * TILE, 100 * TILE); s.p.grounded = false; s.p.vx = 0; s.p.vy = 0; };
const shot = (id, deg, after = 5) => s => { airborne(s); s.select(id); s.aimDeg(deg); s.input.tap('fire'); s.step(1 + after); };

const CASES = [
  ['stationary (air, at rest)', 'tall', airborne, () => 0],
  ['running (ground, 110 px/s)', 'flat', s => { s.settle(); s.input.hold('right'); s.step(60); }, () => 0],
  ['after pistol recoil', 'tall', shot('pistol', 180), () => 0],
  ['after sniper recoil', 'tall', shot('sniper', 180), () => 0],
  ['after RPG floor blast', 'flat', s => { s.settle(); s.select('rpg'); s.aimDeg(90); s.input.tap('fire'); s.until(x => x.p.vy < -300, 120); s.step(2); }, () => -90],
  ['during a fast fall (vy 430)', 'tall', s => { airborne(s); s.p.vy = 430; s.step(1); }, () => 90],
  ['after hook slingshot', 'm_hook2', s => {
    s.settle(); s.select('hook'); s.aimDeg(-20); s.input.tap('fire');
    s.until(x => x.p.ability, 200); s.step(20); s.input.tap('jump'); s.step(2);
  }, s => Math.atan2(s.p.vy, s.p.vx) * 180 / Math.PI],
  ['opposite (moving right at pistol speed)', 'tall', shot('pistol', 0 + 180), () => 180],
  ['perpendicular (moving right, dash up)', 'tall', shot('pistol', 180), () => -90],
];

import { defineLevel } from '../../tests/support/harness.mjs';
defineLevel('m_hook2', {
  cols: 80, rows: 40,
  solids: [[0, 0, 79, 0], [0, 0, 0, 39], [79, 0, 79, 39], [0, 36, 79, 39], [34, 5, 34, 35]],
  spawn: { x: 20 * TILE, bottom: 36 * TILE },
});

function run(level, setup, dirOf, mode) {
  SWORD.momentumMode = mode;
  const s = makeSim(level);
  setup(s);
  const deg = dirOf(s), d = { x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) };
  const along = () => s.p.vx * d.x + s.p.vy * d.y;
  const c0 = s.center(), before = along();
  s.aimDeg(deg); s.input.tap('sword');
  let exit = null;
  for (let i = 0; i < 60; i++) {
    s.step(1);
    if (exit === null && i > 0 && !s.p.ability) exit = along();
  }
  const c = s.center();
  return { deg, before, exit, dist: (c.x - c0.x) * d.x + (c.y - c0.y) * d.y };
}

const f = v => (v === null ? '-' : v.toFixed(0)).padStart(6);
console.log('case'.padEnd(42), 'dir°'.padStart(5), 'v_in'.padStart(6), '| fixed: v_exit  dist | aware: v_exit  dist');
for (const [name, level, setup, dirOf] of CASES) {
  const a = run(level, setup, dirOf, 'fixed'), b = run(level, setup, dirOf, 'aware');
  console.log(name.padEnd(42), a.deg.toFixed(0).padStart(5), f(a.before), '|      ', f(a.exit), f(a.dist), ' |      ', f(b.exit), f(b.dist));
}
SWORD.momentumMode = 'aware';
