// Chooses the style run's flourishes (tools/m41/style-routes.mjs) greedily, slot by slot in run
// order. A slot is a room start or a room end; each candidate (flourish list x lead-in pause) is
// kept only if the whole run, boss included, still finishes in strict mode (no hit, no death).
// Writes tools/m41/style-plan.json.
//   node tools/m41/style-build.mjs
import { writeFileSync } from 'node:fs';
import { makeSim, resetStorage, arsenal } from '../../tests/support/harness.mjs';
import { createBot, seedRandom } from '../chapter/bot.mjs';
import { styleRoutes, STYLE_ORDER } from './style-routes.mjs';
const ch = await import('../../js/chapter/chapter.js');

function run(style) {
  resetStorage();
  const sim = makeSim('flat');
  arsenal.setSwitchMode(sim.world, 'assisted', { save: false });
  seedRandom(7);
  ch.startChapter(sim.world, 'new');
  const b = createBot(sim, { strict: true });
  b.wait(30);
  const routes = styleRoutes(style);
  try {
    for (const id of STYLE_ORDER) { const r = routes[id]; b.expectRoom(r.from, 900); r.run(b); }
    b.until(() => b.world.chapter.finished, 600, 'results');
    return { ok: true, steps: sim.steps, styled: b.log.filter(l => l.includes('style ')).length };
  } catch (e) { return { ok: false, err: e.message }; }
}

// Slots in run order. [kind, room, candidates]; a candidate is { at, do }.
const S = (at, ...d) => ({ at, do: d });
const SLOTS = [
  ['start', 'r01', [S(3.5, 'sky', 'plunge'), S(3.5, 'sky'), S(3.5, 'plunge')]],
  ['end', 'r01', [S(null, 'sky', 'plunge'), S(null, 'sky')]],
  ['start', 'r02', [S(4, 'sky', 'swing:1'), S(4, 'sky'), S(4, 'plunge')]],
  ['end', 'r02', [S(null, 'pistol', 'sky'), S(null, 'pistol'), S(null, 'sky')]],
  ['start', 'r03', [S(3.5, 'pistol', 'plunge'), S(3.5, 'pistol'), S(3.5, 'sky')]],
  ['end', 'r05', [S(null, 'sky', 'pistol'), S(null, 'sky')]],
  ['start', 'r06', [S(4, 'pistol', 'sky'), S(4, 'sky'), S(3, 'plunge')]],
  ['end', 'r06', [S(null, 'sky', 'plunge'), S(null, 'sky')]],
  ['start', 'r07', [S(4, 'sky', 'plunge'), S(4, 'pistol'), S(4, 'sky')]],
  ['end', 'r07', [S(null, 'pistol', 'arc:1'), S(null, 'sky'), S(null, 'plunge')]],
  ['end', 's2', [S(null, 'rocket', 'arc:-1', 'sky'), S(null, 'rocket', 'sky'), S(null, 'rocket'), S(null, 'sky')]],
  ['start', 'r08', [S(4, 'rocket', 'arc:1'), S(4, 'rocket'), S(4, 'sky')]],
  ['end', 'r08', [S(null, 'hover', 'sky'), S(null, 'sky'), S(null, 'hover')]],
  ['start', 'r09', [S(4, 'rocket', 'sky'), S(4, 'sky'), S(4, 'plunge')]],
  ['end', 'r09', [S(null, 'rocket', 'arc:-1', 'pistol', 'sky'), S(null, 'rocket', 'arc:-1'), S(null, 'sky')]],
  ['start', 'r10', [S(4, 'hover', 'plunge'), S(4, 'sky'), S(4, 'plunge')]],
  ['end', 'r10', [S(null, 'rocket', 'sky'), S(null, 'sky'), S(null, 'arc:-1')]],
  ['start', 'r11', [S(4, 'sky', 'arc:1'), S(4, 'sky'), S(4, 'plunge')]],
  ['end', 'r11', [S(null, 'hover', 'plunge'), S(null, 'sky'), S(null, 'plunge')]],
  ['start', 'r12', [S(4, 'rocket', 'sky'), S(4, 'sky'), S(4, 'plunge')]],
  ['end', 'r12', [S(null, 'sky', 'plunge'), S(null, 'sky')]],
  ['start', 'r13', [S(4, 'pistol', 'arc:1'), S(4, 'sky'), S(4, 'plunge')]],
  ['end', 'r13', [S(null, 'snipe', 'rocket', 'sky'), S(null, 'snipe', 'sky'), S(null, 'snipe')]],
  ['start', 'r14', [S(3, 'plunge'), S(3, 'sky')]],
  ['end', 's3', [S(null, 'rocket', 'arc:-1', 'snipe'), S(null, 'rocket', 'sky'), S(null, 'sky')]],
  ['end', 'r15', [S(15, 'sky', 'rocket', 'hover', 'arc:-1', 'snipe', 'pistol', 'plunge'), S(12, 'sky', 'rocket', 'hover', 'arc:-1', 'snipe', 'pistol', 'plunge'), S(15, 'sky', 'rocket', 'hover', 'snipe'), S(null, 'sky', 'rocket', 'hover', 'arc:-1', 'snipe', 'pistol', 'plunge')]],
  ['start', 'arena', [S(4, 'sky', 'plunge'), S(4, 'sky')]],
];
const PAUSES = [0, 11, 23, 37, 53, 71];

const plan = { start: {}, end: {} };
const base = run(plan);
if (!base.ok) { console.log('base run fails:', base.err); process.exit(1); }
console.log(`base: ${base.steps} steps`);
for (const [kind, room, cands] of SLOTS) {
  let pick = null, tries = 0;
  outer: for (const c of cands) for (const p of PAUSES) {
    const item = { ...c, do: p ? [`pause:${p}`, ...c.do] : c.do };
    plan[kind][room] = [item];
    tries++;
    const r = run(plan);
    if (r.ok) { pick = item; break outer; }
  }
  if (!pick) delete plan[kind][room];
  console.log(`${kind.padEnd(5)} ${room.padEnd(5)} ${pick ? pick.do.join(' ') : '(none fits)'}  [${tries} tries]`);
}
const fin = run(plan);
console.log(`final: ${fin.ok ? 'PASS' : 'FAIL ' + fin.err}, ${fin.steps} steps (${(fin.steps / 120).toFixed(1)} s), ${fin.styled} flourishes`);
if (fin.ok) writeFileSync(new URL('./style-plan.json', import.meta.url), JSON.stringify(plan, null, 1) + '\n');
