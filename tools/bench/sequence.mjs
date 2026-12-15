// M2 phase 7.5: switching-mode comparison on the standardized course (sandbox station L).
// Usage: node tools/bench/sequence.mjs [> reports/m2-game-feel/data/sequence.txt]
// Scripted player (tests/support/seqcourse.mjs), deterministic. Not human gameplay.
import { OBSTACLES, answers, runCourse } from '../../tests/support/seqcourse.mjs';
import { WEAPONS } from '../../js/weapons/arsenal.js';

const ids = WEAPONS.map(w => w.id);
const rotations = ids.map((_, i) => [...ids.slice(i), ...ids.slice(0, i)]);
const MODES = [['manual', {}], ['assisted', {}], ['sequence', { mgRule: 'empty' }], ['sequence', { mgRule: 'release' }]];
const label = (mode, o) => (mode === 'sequence' ? `sequence/${o.mgRule}` : mode);
const f = (x, d = 1) => (x == null ? '--' : x.toFixed(d));
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

const table = answers();
console.log('# Switching modes on the standardized course (station L) - scripted player, NOT human play');
console.log('Obstacles and the weapons that clear them (search over jump / double jump / sword dash + one weapon use,');
console.log('robust to a 4 px shift of the start). Movement alone ("none") clears none of them.');
for (const ob of OBSTACLES) {
  const ok = Object.entries(table[ob.id]).filter(([, t]) => t).map(([w]) => w);
  console.log(`  ${ob.id} ${ob.name.padEnd(22)} ${ok.join(', ') || '(none)'}`);
}
console.log('\nLoadout orders: all 5 rotations of the default order', JSON.stringify(ids));
console.log('Policy (same in every mode): use the held weapon if it clears the obstacle; manual/assisted may press');
console.log('a slot key for another one; sequence must spend a weapon that cannot (fire it straight up, standing).');

const rows = [];
for (const mistake of [false, true]) {
  console.log(`\n## ${mistake ? 'With one scripted mistake (first try at gap 2 fired the wrong way, fall, climb back)' : 'Clean run'}`);
  console.log('mode              | order (first)  | done | time s | moving | stops | inputs | switch inp | spent | spent s | waits | wait s | misses | recovery s | options/obstacle | weapons used');
  for (const [mode, o] of MODES) {
    const set = [];
    for (const order of rotations) {
      const m = runCourse(mode, { order, mistake, ...o });
      set.push(m);
      console.log([
        label(mode, o).padEnd(17), order[0].padEnd(14), (m.finished ? 'yes' : 'NO').padEnd(4), f(m.time).padStart(6),
        f(m.moving, 2).padStart(6), String(m.stops).padStart(5), String(m.inputs).padStart(6), String(m.switchInputs).padStart(10),
        String(m.burns).padStart(5), f(m.burnTime, 2).padStart(7), String(m.waits).padStart(5), f(m.waitTime, 2).padStart(6),
        String(m.misses).padStart(6), f(m.recoveryTime).padStart(10), f(mean(m.options), 2).padStart(16), m.used.join(' '),
      ].join(' | '));
    }
    rows.push({ mode: label(mode, o), mistake, set });
  }
}

console.log('\n## Means over the 5 orders');
console.log('mode              | run      | finished | time s | moving | inputs | switch inp | spent | spent s | wait s | recovery s | options | blocked | unavailable | predicted switches | surprises');
for (const { mode, mistake, set } of rows) {
  const g = k => mean(set.map(m => m[k] ?? 0));
  console.log([
    mode.padEnd(17), (mistake ? 'mistake' : 'clean').padEnd(8), `${set.filter(m => m.finished).length}/5`.padStart(8),
    f(g('time')).padStart(6), f(g('moving'), 2).padStart(6), f(g('inputs')).padStart(6), f(g('switchInputs')).padStart(10),
    f(g('burns')).padStart(5), f(g('burnTime'), 2).padStart(7), f(g('waitTime'), 2).padStart(6),
    (mistake ? f(mean(set.map(m => m.recoveryTime ?? NaN))) : '--').padStart(10),
    f(mean(set.map(m => mean(m.options))), 2).padStart(7),
    f(mean(set.map(m => m.stats.blockedSwitches || 0))).padStart(7), f(mean(set.map(m => m.stats.unavailable || 0))).padStart(11),
    String(set.reduce((a, m) => a + m.predictions, 0)).padStart(18), String(set.reduce((a, m) => a + m.surprises, 0)).padStart(9),
  ].join(' | '));
}
console.log('\nColumns: moving = share of the run airborne or running (>20 px/s); stops = standing still for 0.25 s+;');
console.log('inputs = jump/fire/sword/slot presses; spent = weapons fired uselessly to advance a sequence;');
console.log('options = weapons the mode lets you choose from at each obstacle that would clear it (sequence: 1 or 0);');
console.log('predicted switches / surprises = weapon changes the HUD C next-weapon prediction announced / got wrong.');
