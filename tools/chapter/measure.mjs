// Movement reach for room design: how high and how far each move combination carries the
// player, measured in the real simulation (fixed 1/120 s step) with the same scripted input the
// route bot uses. Distances in tiles (16 px), measured at the feet.
//   node tools/chapter/measure.mjs [--json out.json]
// Horizontal: start at full run speed, take off from flat ground, land on the same level;
// "across" is the take-off-to-landing distance. Vertical: from standing; "up" is the highest
// the feet get above the take-off floor.
import { writeFileSync } from 'node:fs';
import { makeSim, resetStorage, arsenal, defineLevel } from '../../tests/support/harness.mjs';
import { createBot, seedRandom } from './bot.mjs';
import { MOVE } from '../../js/config.js';
import * as TUNING from '../../js/tuning.js';

const T = 16;
defineLevel('m3_reach', {
  cols: 260, rows: 80,
  solids: [[0, 0, 259, 0], [0, 0, 0, 79], [259, 0, 259, 79], [0, 76, 259, 79]],
  spawn: { x: 10 * T, bottom: 76 * T },
});

function measure(name, owned, script, o = {}) {
  resetStorage();
  seedRandom(7);
  const sim = makeSim('m3_reach');
  arsenal.setSwitchMode(sim.world, 'manual', { save: false });
  sim.world.arsenal = arsenal.createArsenal(sim.world.player, owned);
  sim.settle();
  const b = createBot(sim, { strict: false });
  if (o.runUp !== false) b.hold('right').wait(60); // full run speed
  const p = sim.world.player, x0 = (p.x + p.w / 2) / T, f0 = (p.y + p.h) / T;
  let top = f0;
  const step1 = sim.step.bind(sim);
  sim.step = (n = 1, each) => { for (let i = 0; i < n; i++) { step1(1, each); top = Math.min(top, (p.y + p.h) / T); } return sim; };
  script(b);
  b.land(1200);
  b.stop();
  const x1 = (p.x + p.w / 2) / T;
  return { name, across: +(x1 - x0).toFixed(2), up: +(f0 - top).toFixed(2), weapons: owned.join(' ') || 'sword only' };
}

const lp = (plan, o = {}) => b => b.leap(o.dir === undefined ? 'right' : o.dir, plan, { release: true, pogo: false, spikes: false, ...o });
const H = [
  ['run jump', [], lp([])],
  ['run jump + double jump', [], lp([{ at: 'apex', do: 'jump' }])],
  ['run jump + double jump + sword dash', [], lp([{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' }])],
  ['run jump + sword dash + double jump', [], lp([{ at: 'apex', do: 'slash:-10' }, { at: 'apex', do: 'jump' }])],
  ['run jump + pistol (down-back) + double jump + sword dash', ['pistol'], lp([{ at: 'apex', do: 'fire:pistol:150' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' }])],
  ['run jump + double jump + sniper (backwards)', ['sniper'], lp([{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'fire:sniper:180' }])],
  ['run jump + double jump + machine gun float (down-back)', ['machinegun'], lp([{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'hold:machinegun:120' }])],
  ['run jump + rocket (down-back) + double jump + sword dash', ['rpg'], lp([{ at: 2, do: 'fire:rpg:135' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' }])],
];
const V = [
  ['jump', [], lp([], { dir: null })],
  ['jump + double jump', [], lp([{ at: 'apex', do: 'jump' }], { dir: null })],
  ['jump + double jump + sword up', [], lp([{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-90' }], { dir: null })],
  ['jump + double jump + pistol down', ['pistol'], lp([{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'fire:pistol:90' }], { dir: null })],
  ['jump + double jump + pistol down + sword up', ['pistol'], lp([{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'fire:pistol:90' }, { at: 'apex', do: 'slash:-90' }], { dir: null })],
  ['rocket jump (floor)', ['rpg'], lp([{ at: 2, do: 'fire:rpg:90' }], { dir: null })],
  ['rocket jump + double jump', ['rpg'], lp([{ at: 2, do: 'fire:rpg:90' }, { at: 'apex', do: 'jump' }], { dir: null })],
  ['rocket jump + double jump + sword up', ['rpg'], lp([{ at: 2, do: 'fire:rpg:90' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-90' }], { dir: null })],
  ['rocket jump + double jump + pistol down + sword up', ['rpg', 'pistol'], lp([{ at: 2, do: 'fire:rpg:90' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'fire:pistol:90' }, { at: 'apex', do: 'slash:-90' }], { dir: null })],
];

const rows = [
  ...H.map(([n, w, s]) => ({ kind: 'horizontal', ...measure(n, w, s) })),
  ...V.map(([n, w, s]) => ({ kind: 'vertical', ...measure(n, w, s, { runUp: false }) })),
];
console.log('kind        across   up    combination (weapons)');
for (const r of rows) console.log(`${r.kind.padEnd(10)} ${String(r.across).padStart(7)} ${String(r.up).padStart(6)}   ${r.name} (${r.weapons})`);
const meta = { generated: new Date().toISOString(), tile: T, step: '1/120 s', move: { maxRun: MOVE.maxRun, gravity: MOVE.gravity, jumpV: MOVE.jumpV }, sword: TUNING.SWORD, hookRange: TUNING.HOOK && TUNING.HOOK.range };
const out = process.argv.indexOf('--json');
if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify({ meta, rows }, null, 1));
