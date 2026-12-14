// Shared vs free ground dash charge (SWORD.groundDashUsesCharge): vertical reach from standing.
// Usage: node tools/bench/ground-dash.mjs
import { makeSim, TILE } from '../../tests/support/harness.mjs';
import { SWORD } from '../../js/tuning.js';
function run(free, plan, label) {
  SWORD.groundDashUsesCharge = !free;
  const s = makeSim('flat'); s.place(20 * TILE, 36 * TILE); s.settle();
  const y0 = s.p.y; let rise = 0, dashes = 0, last = s.world.sword.activations;
  for (let t = 0; t < 360; t++) { plan(s, t); s.step(1); rise = Math.max(rise, y0 - s.p.y);
    if (s.p.ability && s.p.ability.kind === 'swordDash' && s.world.sword.activations !== last) { dashes++; last = s.world.sword.activations; } }
  console.log(label.padEnd(46), free ? 'free ground dash ' : 'shared charge    ', 'rise', (rise / TILE).toFixed(1), 'tiles, dashes that moved', dashes);
}
const up = s => { s.aimDeg(-90); s.input.tap('sword'); };
// ground dash up, jump (air jump) near its top, then sword up again as soon as the cooldown allows
const plan = (s, t) => { if (t === 0) up(s); if (t === 17) s.input.hold('jump'); if (t === 49) up(s); };
const plan2 = (s, t) => { if (t === 0) s.input.hold('jump'); if (t === 30) up(s); if (t === 70) { s.input.release('jump'); } if (t === 71) s.input.hold('jump'); };
for (const free of [false, true]) { run(free, plan, 'ground dash up -> air jump -> sword up @0.4 s'); }
for (const free of [false, true]) { run(free, plan2, 'reference: jump + sword up + double'); }
SWORD.groundDashUsesCharge = true;
