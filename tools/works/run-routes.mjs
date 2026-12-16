#!/usr/bin/env node
// Real-input route runs for The Unending Works (tools/works/routes.mjs) from a fresh save:
// keyboard-style ScriptInput only, no teleports. Writes one trace per run to dist/works/routes/.
//
//   node tools/works/run-routes.mjs                      all routes + boss, pad segment, frame rates
//   node tools/works/run-routes.mjs --routes C-first     one route (C-first | B-first | skip-guns)
//   node tools/works/run-routes.mjs --no-boss            stop at the C8 entrance
//   node tools/works/run-routes.mjs --no-pad --no-rates  skip the controller / frame-rate variants
//   node tools/works/run-routes.mjs --adv                allow the analyzer's advanced moves
//   node tools/works/run-routes.mjs --verbose            every move, landing and room change
//
// Boss fights use the scripted bots of tests/works/bosses/bosses.test.mjs through tools/works/boss-bots.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runRoute, ROUTE_PLANS } from './routes.mjs';
import { guardCli } from './cli.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
guardCli('run-routes', ROOT);
const OUT = ROOT + 'dist/works/routes/';
const argv = process.argv.slice(2);
// --routes=value reaches the spaced form (D5-14), never silently all routes.
for (let i = argv.length - 1; i >= 0; i--) {
  const a = argv[i];
  if (a.startsWith('--routes=')) argv.splice(i, 1, '--routes', a.slice('--routes='.length));
}
// Unknown flags and stray positionals are a usage error up front, never a
// silent full route run (D6-3 sibling).
{
  const bools = new Set(['--no-boss', '--no-pad', '--no-rates', '--adv', '--verbose']);
  let routesSeen = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--routes') {
      if (routesSeen) {
        console.error('run-routes: --routes given more than once (usage: run-routes [--routes a,b] [--no-boss] [--no-pad] [--no-rates] [--adv] [--verbose])');
        process.exit(2);
      }
      routesSeen = true;
      i++; continue;
    }
    if (bools.has(a)) continue;
    console.error(`run-routes: unknown option "${a}" (usage: run-routes [--routes a,b] [--no-boss] [--no-pad] [--no-rates] [--adv] [--verbose])`);
    process.exit(2);
  }
}
const flag = f => argv.includes(f);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d; };
const verbose = flag('--verbose'), adv = flag('--adv');
// A valueless --routes or an unknown route name is a usage error up front,
// never a stack trace from inside the route runner (D4-9).
for (const f of ['--routes']) {
  const i = argv.indexOf(f);
  if (i >= 0 && (argv[i + 1] === undefined || argv[i + 1].startsWith('--'))) {
    console.error(`run-routes: ${f} needs a value (for example ${f} ${Object.keys(ROUTE_PLANS).join(',')})`);
    process.exit(1);
  }
}
const routes = val('--routes', Object.keys(ROUTE_PLANS).join(',')).split(',').map(s => s.trim()).filter(Boolean);
for (const r of routes) if (!ROUTE_PLANS[r]) {
  console.error(`run-routes: unknown route ${r} (routes: ${Object.keys(ROUTE_PLANS).join(', ')})`);
  process.exit(1);
}
if (!routes.length) { console.error('run-routes: --routes needs at least one route name'); process.exit(1); }
const log = m => console.log(m);

let fightBoss = null;
if (!flag('--no-boss')) {
  const bots = await import('./boss-bots.mjs');
  fightBoss = async (sim) => {
    const r = bots.playToWin(sim, 'registrar', bots.registrarBot(sim), 400);
    return { boss: 'registrar', won: r.won, fightSteps: r.fight, fightSec: r.fight === null ? null : +(r.fight / 120).toFixed(1), deaths: r.deaths, hits: r.hits, sword: r.taps, jumps: r.jumps };
  };
}

mkdirSync(OUT, { recursive: true });
const summary = [];
const line = (name, t) => {
  const b = t.boss && typeof t.boss === 'object' ? ` | boss ${t.boss.won ? 'WON' : 'lost'} in ${t.boss.fightSec}s (deaths ${t.boss.deaths}, hits ${t.boss.hits})` : '';
  return `${name.padEnd(30)} ${String(t.result).padEnd(9)} ${String(t.final.time).padStart(7)} s game, ${String(t.final.steps).padStart(6)} steps, ${String(t.moves).padStart(3)} moves, rooms ${t.rooms.length}, ` +
    `deaths ${t.final.deaths}, hits ${t.final.hits}, off-landings ${t.offLanding}, guns [${t.final.guns.join(' ')}] hook ${t.final.hook}${b}${t.skipped && t.skipped.length ? `\n  SKIPPED goals (detour ran out of moves, the bot moved on): ${t.skipped.join(', ')}` : ''}`;
};
async function go(name, goals, opts, file) {
  const t0 = Date.now();
  const { trace } = await runRoute(goals, { verbose, log, adv, ...opts });
  trace.name = name;
  trace.wallSec = +((Date.now() - t0) / 1000).toFixed(1);
  writeFileSync(OUT + file, JSON.stringify(trace, null, 1));
  console.log(line(name, trace));
  summary.push({ name, file, result: trace.result, time: trace.final.time, steps: trace.final.steps, moves: trace.moves, deaths: trace.final.deaths, hits: trace.final.hits, offLanding: trace.offLanding, boss: trace.boss, detours: trace.detours, skipped: trace.skipped || [], input: trace.input, rate: opts.rateName || '120 Hz fixed step', decide: opts.decide || 'step' });
  return trace;
}

console.log(`route runs (${adv ? 'advanced' : 'comfortable'} moves), traces in dist/works/routes/`);
const base = {};
for (const r of routes) base[r] = await go(r, r, { fightBoss }, `${r}.json`);

// controller variant: the first two segments with the mocked gamepad through js/core/input.js
if (!flag('--no-pad')) {
  await go('pad: A1>A2>A3 (gamepad)', ['A1>A2', 'A2>A3'], { input: 'pad' }, 'pad-A1-A3.json');
}

// frame rates: the C-first route (shortest) through the browser frame loop
if (!flag('--no-rates')) {
  const r = routes.includes('C-first') ? 'C-first' : routes[0];
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const RATES = { '30 Hz': () => 1 / 30, '60 Hz': () => 1 / 60, '144 Hz': () => 1 / 144, 'jitter 4-49 ms': () => 0.004 + rnd() * 0.045 };
  for (const decide of ['step', 'frame']) for (const [rateName, frame] of Object.entries(RATES)) {
    seed = 7;
    const t = await go(`${r} @ ${rateName} (${decide})`, r, { frame, decide, rateName, fightBoss: null }, `${r}-${rateName.split(' ')[0]}-${decide}.json`);
    if (decide === 'step' && base[r]) {
      // compare with the fixed-step run up to the C8 door (its boss fight is not replayed here)
      const a = base[r].arrival, same = JSON.stringify(t.arrival) === JSON.stringify(a) && JSON.stringify(t.steps) === JSON.stringify(base[r].steps.slice(0, a.events));
      t.sameAsFixed = same;
      summary[summary.length - 1].sameAsFixed = same;
      writeFileSync(OUT + summary[summary.length - 1].file, JSON.stringify(t, null, 1));
      console.log(`  ${same ? 'identical to' : 'DIFFERS from'} the 120 Hz fixed-step run up to the C8 door (step count, body position, every event)`);
    }
  }
}
writeFileSync(OUT + 'summary.json', JSON.stringify(summary, null, 1));
// the exit status covers the required runs: the routes, the pad segment, and step-indexed input
// giving the fixed-step run at every frame rate. Frame-decided runs (the bot reacting once per drawn
// frame, like a player) are reported, not required: they measure how timing-tight the routes are.
const bad = summary.filter(s => s.result !== 'reached'), req = s => s.decide !== 'frame';
const badReq = summary.filter(s => req(s) && (s.result !== 'reached' || s.sameAsFixed === false));
console.log(`${summary.length - bad.length}/${summary.length} runs reached their goal${bad.length ? `; not reached: ${bad.map(b => b.name).join(', ')}` : ''}`);
const skippedRuns = summary.filter(s => s.skipped.length);
if (skippedRuns.length) console.log(`goals skipped on the way (not failures of the run, but the planned route was not followed): ${skippedRuns.map(s => `${s.name} [${s.skipped.join(' ')}]`).join('; ')}`);
console.log(badReq.length ? `REQUIRED RUNS FAILED: ${badReq.map(b => b.name).join(', ')}` : 'all required runs passed (frame-decided runs are informational)');
process.exitCode = badReq.length ? 1 : 0;
