// Running-start horizontal reach per movement combination (flat room, 120 Hz sim). Usage: node tools/bench/reach.mjs
import { makeSim, TILE } from '../../tests/support/harness.mjs';
// Max horizontal distance before dropping back to the take-off height, with a running start.
function run(name, plan) {
  const s = makeSim('flat');
  s.place(10 * TILE, 36 * TILE); s.settle();
  s.input.hold('right'); s.step(60); // reach max run
  const x0 = s.center().x, y0 = s.p.y;
  let t = 0, maxRise = 0;
  s.input.hold('jump');
  for (; t < 600; t++) {
    plan(s, t);
    s.step(1);
    maxRise = Math.max(maxRise, y0 - s.p.y);
    if (t > 5 && s.p.y >= y0) break;
  }
  console.log(name.padEnd(34), 'dx', (s.center().x - x0).toFixed(0).padStart(4), 'px =', ((s.center().x - x0) / TILE).toFixed(1).padStart(5), 'tiles  rise', maxRise.toFixed(0));
}
const at = (k, f) => (s, t) => { if (t === k) f(s); };
const all = (...fs) => (s, t) => fs.forEach(f => f(s, t));
const fire = (id, deg) => s => { s.select(id); s.aimDeg(deg); s.input.tap('fire'); };
run('run jump', () => {});
run('run jump + double', at(40, s => { s.input.release('jump'); s.input.tap('jump'); s.input.hold('jump'); }));
for (const [id, deg] of [['pistol', 180], ['pistol', 160], ['pistol', 135], ['sniper', 180], ['sniper', 165], ['sniper', 150]])
  run(`jump + ${id} @${deg} t=.3`, all(at(36, fire(id, deg))));
run('jump + pistol 160 + double', all(at(36, fire('pistol', 160)), at(80, s => { s.input.tap('jump'); })));
run('jump + sniper 170 + double', all(at(36, fire('sniper', 170)), at(80, s => { s.input.tap('jump'); })));
run('jump + sword fwd', all(at(36, s => { s.aimDeg(0); s.input.tap('sword'); })));
run('jump + sword up-fwd', all(at(36, s => { s.aimDeg(-30); s.input.tap('sword'); })));
run('jump + sword + double', all(at(36, s => { s.aimDeg(-20); s.input.tap('sword'); }), at(70, s => s.input.tap('jump'))));
run('jump + pistol + sword + double', all(at(30, fire('pistol', 160)), at(70, s => { s.aimDeg(-20); s.input.tap('sword'); }), at(100, s => s.input.tap('jump'))));
run('jump + sniper + sword + double', all(at(30, fire('sniper', 170)), at(70, s => { s.aimDeg(-20); s.input.tap('sword'); }), at(100, s => s.input.tap('jump'))));
run('jump + mg horizontal hold', all(at(20, s => { s.select('machinegun'); s.aimDeg(180); s.input.hold('fire'); })));
