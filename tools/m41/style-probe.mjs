// Probe for the style run (tools/m41/style-routes.mjs): plays the 100% route up to a route, tries
// one flourish sequence in it, plays on to the end of the chapter (strict) and reports pass / fail,
// how far the flourish moved the hero and how long it took.
//   node tools/m41/style-probe.mjs <route> <flourish[,flourish...]> [col] [--end <room>]
//     route: route id in the 100% order (r01, s1, ...). Default: at the route's start, after walking
//     to col. --end <room>: instead, just before the route leaves <room> through a side door.
//   node tools/m41/style-probe.mjs --run          (the whole style run as configured, strict)
import { makeSim, resetStorage, arsenal } from '../../tests/support/harness.mjs';
import { createBot, seedRandom } from '../chapter/bot.mjs';
import { ROUTES, SECRET_ROUTES, FULL_ORDER_100 } from '../chapter/routes.mjs';
import { FLOURISH, STYLE_ROUTES, STYLE_ORDER, styleBot } from './style-routes.mjs';
const ch = await import('../../js/chapter/chapter.js');

function start() {
  resetStorage();
  const sim = makeSim('flat');
  arsenal.setSwitchMode(sim.world, 'assisted', { save: false });
  seedRandom(7);
  ch.startChapter(sim.world, 'new');
  const b = createBot(sim, { strict: true });
  b.wait(30);
  return b;
}
const [room, list, col] = process.argv.slice(2);
if (room === '--run') {
  const b = start();
  const t0 = b.sim.steps;
  try {
    for (const id of STYLE_ORDER) { const r = STYLE_ROUTES[id]; b.expectRoom(r.from, 900); r.run(b); }
    b.until(() => b.world.chapter.finished, 600, 'results');
    console.log(`PASS style run: ${b.sim.steps - t0} steps (${((b.sim.steps - t0) / 120).toFixed(1)} s)`);
  } catch (e) { console.log('FAIL', e.message); console.log(b.log.slice(-6).join('\n')); process.exitCode = 1; }
} else {
  const args = process.argv.slice(2), ei = args.indexOf('--end'), endRoom = ei < 0 ? null : args[ei + 1];
  const col = args[2] && !args[2].startsWith('--') ? +args[2] : null;
  const items = [{ at: col, do: list.split(',') }];
  const b = start();
  let i = 0;
  for (; i < FULL_ORDER_100.length; i++) {
    const id = FULL_ORDER_100[i], r = ROUTES[id] || SECRET_ROUTES[id];
    b.expectRoom(r.from || id, 900);
    if (id === room) break;
    r.run(b);
  }
  const x0 = b.x, s0 = b.sim.steps;
  let dx = null, dt = null;
  const measure = (fn) => { const xa = b.x, sa = b.sim.steps, ra = b.room; fn(); if (b.room !== ra) b.fail('flourish left the room'); dx = b.x - xa; dt = (b.sim.steps - sa) / 120; };
  try {
    if (endRoom) {
      const leave = b.leave; let done = false;
      b.leave = (d, m) => { if (!done && b.room === endRoom) { done = true; measure(() => { if (col != null) b.walk(col, 0.2); for (const f of items[0].do) { const [n, a] = f.split(':'); FLOURISH[n](b, a == null ? undefined : +a); } }); } return leave(d, m); };
    } else measure(() => { if (col != null) b.walk(col, 0.2); for (const f of items[0].do) { const [n, a] = f.split(':'); FLOURISH[n](b, a == null ? undefined : +a); } });
    for (; i < FULL_ORDER_100.length; i++) { const id = FULL_ORDER_100[i], r = ROUTES[id] || SECRET_ROUTES[id]; if (id !== room) b.expectRoom(r.from || id, 900); r.run(b); }
    b.until(() => b.world.chapter.finished, 600, 'results');
    if (dx == null) throw new Error('flourish never ran');
    console.log(`PASS ${room}${endRoom ? ' end ' + endRoom : ''} ${list} @${col ?? 'start'}: moved ${dx.toFixed(2)} tiles, ${dt.toFixed(1)} s`);
  } catch (e) { console.log(`FAIL ${room}${endRoom ? ' end ' + endRoom : ''} ${list} @${col ?? 'start'}: ${e.message}`); }
}
