// Vertical reach per movement combination from standing (flat room, 120 Hz sim). Usage: node tools/bench/vert.mjs
import { makeSim, TILE } from '../../tests/support/harness.mjs';
function run(name, plan) {
  const s = makeSim('flat');
  s.place(20 * TILE, 36 * TILE); s.settle();
  const y0 = s.p.y; let rise = 0;
  s.input.hold('jump');
  for (let t = 0; t < 400; t++) { plan(s, t); s.step(1); rise = Math.max(rise, y0 - s.p.y); }
  console.log(name.padEnd(30), 'rise', rise.toFixed(0).padStart(4), 'px =', (rise / TILE).toFixed(1), 'tiles');
}
const at = (k, f) => (s, t) => { if (t === k) f(s); };
const all = (...fs) => (s, t) => fs.forEach(f => f(s, t));
const fire = (id, deg) => s => { s.select(id); s.aimDeg(deg); s.input.tap('fire'); };
const dj = s => s.input.tap('jump');
run('jump', () => {});
run('jump+double', at(40, dj));
run('jump+pistol down', at(30, fire('pistol', 90)));
run('jump+sniper down', at(30, fire('sniper', 90)));
run('jump+double+pistol down', all(at(40, dj), at(75, fire('pistol', 90))));
run('jump+double+sniper down', all(at(40, dj), at(75, fire('sniper', 90))));
run('jump+sword up', at(30, s => { s.aimDeg(-90); s.input.tap('sword'); }));
run('jump+double+sword up', all(at(40, dj), at(75, s => { s.aimDeg(-90); s.input.tap('sword'); })));
run('all: dj+pistol+sword', all(at(40, dj), at(75, fire('pistol', 90)), at(110, s => { s.aimDeg(-90); s.input.tap('sword'); })));
