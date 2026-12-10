// Runs The First Trial routes with scripted input (tools/chapter/bot.mjs, tools/chapter/routes.mjs).
//
//   node tools/chapter/run-routes.mjs --room r03 [--trace 10] [--mode assisted]
//        one room from its route entry, with the weapons the route expects (developer grant,
//        flagged 'dev': a design check, not a legitimate run)
//   node tools/chapter/run-routes.mjs --full [--mode manual|assisted|sequence] [--json out.json]
//        a legitimate run from a fresh save: title -> New run -> every room -> boss -> results,
//        using only player inputs (no grants, teleports, flags or invulnerability)
//   node tools/chapter/run-routes.mjs --full100 [--mode ...]
//        the same legitimate run with all three secret detours (every relic)
//   node tools/chapter/run-routes.mjs --secrets [--mode ...]
//        the three secret detours, validated separately from their parent room's entry
//        (developer entry with the weapons the detour expects; flagged 'dev')
import { writeFileSync } from 'node:fs';
import { makeSim, resetStorage, arsenal } from '../../tests/harness.mjs';
import { createBot, seedRandom, RouteFail } from './bot.mjs';
import { ROUTES, FULL_ORDER, FULL_ORDER_100, SECRET_ROUTES } from './routes.mjs';

const ch = await import('../../js/chapter/chapter.js');
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const mode = opt('mode') || 'assisted';

function fresh() {
  resetStorage();
  seedRandom(7);
  const sim = makeSim('flat');
  arsenal.setSwitchMode(sim.world, mode, { save: false });
  return sim;
}

function runRoom(id) {
  const r = ROUTES[id];
  if (!r) throw new Error(`no route for ${id}`);
  const sim = fresh();
  ch.startChapter(sim.world, 'new');
  ch.devEnterRoom(sim.world, id, r.entry || null, r.owned || []);
  arsenal.setSwitchMode(sim.world, mode, { save: false });
  const bot = createBot(sim, { trace: +(opt('trace') || 0), landings: !!opt('land'), strict: !opt('loose') });
  bot.wait(30);
  const t0 = sim.steps;
  try {
    r.run(bot);
    if (r.next) bot.expectRoom(r.next);
    console.log(`PASS ${id} -> ${r.next || '(end)'} in ${((sim.steps - t0) / 120).toFixed(2)} s`);
    return true;
  } catch (e) {
    if (!(e instanceof RouteFail)) throw e;
    console.log(`FAIL ${id}: ${e.message}`);
    bot.log.forEach(l => console.log('   ', l));
    const live = sim.world.enemies.filter(en => !en.dead).map(en => `${en.kind}@${(en.x / 16).toFixed(1)},${((en.y + en.h) / 16).toFixed(1)} hp${en.hp}${en.state ? ' ' + en.state : ''}`);
    if (live.length) console.log('    enemies:', live.join(' | '));
    return false;
  }
}

// A legitimate run: fresh storage, the title menu's New run (startChapter 'new'), then every
// main-path route in order, chained by the doors the routes leave through. No developer entry,
// no grants: every weapon comes from its pickup. Fails on any damage unless --loose.
function runFull(order = FULL_ORDER, label = 'full') {
  const sim = fresh();
  ch.startChapter(sim.world, 'new');
  const bot = createBot(sim, { trace: +(opt('trace') || 0), landings: !!opt('land'), strict: !opt('loose') });
  const run = () => sim.world.chapter;
  const t0 = sim.steps, splits = [];
  let at = null;
  try {
    bot.wait(30);
    for (const id of order) {
      at = id;
      const r = ROUTES[id] || SECRET_ROUTES[id];
      bot.expectRoom(r.from || id, 900);
      const s0 = sim.steps;
      r.run(bot);
      splits.push({ room: id, s: +((sim.steps - s0) / 120).toFixed(2) });
    }
    bot.until(() => run().finished, 600, 'results screen');
  } catch (e) {
    if (!(e instanceof RouteFail)) throw e;
    console.log(`FAIL ${label} (${mode}) in ${at}: ${e.message}`);
    bot.log.forEach(l => console.log('   ', l));
    return { ok: false, mode, failedIn: at, error: e.message, splits };
  }
  const r = run(), f = r.finished;
  const out = {
    ok: true, mode, label, steps: sim.steps - t0, simSeconds: +((sim.steps - t0) / 120).toFixed(2),
    chapterTime: +f.time.toFixed(2), deaths: f.deaths, hits: f.hits, relics: f.relics, owned: [...r.owned],
    devFlag: r.flags.has('dev'), bossDone: r.bossDone, complete: r.complete, splits,
    stats: { autoSwitches: sim.world.stats.autoSwitches || 0, manualSwitches: sim.world.stats.manualSwitches || 0, blockedSwitches: sim.world.stats.blockedSwitches || 0 },
  };
  if (out.devFlag) { console.log('FAIL: run carries the developer flag'); out.ok = false; }
  console.log(`${out.ok ? 'PASS' : 'FAIL'} ${label} (${mode}): ${out.simSeconds} s sim, chapter time ${out.chapterTime} s, deaths ${out.deaths}, hits ${out.hits}, relics ${out.relics}, weapons ${out.owned.join(' ')}`);
  return out;
}

// A secret detour on its own: enter its parent room, run it, and check the relic count went up
// by one, the run ends in the expected room, and no damage was taken.
function runSecret(id) {
  const r = SECRET_ROUTES[id];
  const sim = fresh();
  ch.startChapter(sim.world, 'new');
  ch.devEnterRoom(sim.world, r.from, r.entry, r.owned);
  arsenal.setSwitchMode(sim.world, mode, { save: false });
  const bot = createBot(sim, { trace: +(opt('trace') || 0), landings: !!opt('land'), strict: !opt('loose') });
  bot.wait(30);
  const run = sim.world.chapter, relics0 = run.relics.size, t0 = sim.steps;
  try {
    r.run(bot);
    bot.expectRoom(r.next, 900);
    const got = run.relics.size - relics0;
    if (got !== 1) throw new RouteFail(`expected one relic, got ${got}`);
    if (!run.visited.has(id)) throw new RouteFail(`never entered ${id}`);
    console.log(`PASS ${id}: ${r.from} -> ${id} -> ${r.next} in ${((sim.steps - t0) / 120).toFixed(2)} s, relic ${[...run.relics].join(' ')}, hits ${run.hits}`);
    return true;
  } catch (e) {
    if (!(e instanceof RouteFail)) throw e;
    console.log(`FAIL ${id}: ${e.message}`);
    bot.log.forEach(l => console.log('   ', l));
    return false;
  }
}

if (opt('secrets')) {
  const list = Object.keys(SECRET_ROUTES);
  let ok = 0;
  for (const id of list) if (runSecret(id)) ok++;
  console.log(`${ok}/${list.length} secrets pass (${mode})`);
  process.exit(ok === list.length ? 0 : 1);
}

if (opt('full') || opt('full100')) {
  const res = opt('full100') ? runFull(FULL_ORDER_100, 'full100') : runFull();
  if (typeof opt('json') === 'string') writeFileSync(opt('json'), JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

if (opt('room')) {
  const list = opt('room') === 'all' ? Object.keys(ROUTES) : String(opt('room')).split(',');
  let ok = 0;
  for (const id of list) if (runRoom(id)) ok++;
  console.log(`${ok}/${list.length} rooms pass (${mode})`);
  process.exit(ok === list.length ? 0 : 1);
}
