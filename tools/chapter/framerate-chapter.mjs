// The First Trial at different display rates, in a real browser.
//
//   npm start   (or any static server on JUMP_URL)
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/chapter/framerate-chapter.mjs \
//       [--mode assisted|manual|sequence] [--order full|full100] [--json out.json]
//
// 1. Node: a legitimate scripted-input run (fresh save, New run, every room, the boss, results;
//    tools/chapter/routes.mjs) is played in the headless simulation and its input recorded per
//    fixed step (tools/chapter/record.mjs).
// 2. Browser (Chromium via playwright-core): the real game page (js/main.js with its real frame
//    loop and accumulator) replays that input through its input object, with
//    requestAnimationFrame replaced by 30 Hz, 60 Hz, 144 Hz or jittered 4-49 ms timers (plus one
//    run on the browser's own RAF). All five run at the same time.
// Compared with the Node run: a checksum over the player's position and velocity after every
// step, the room sequence and the results screen.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { recordRun, installReplay, ACTIONS, SEED } from './record.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const MODE = opt('mode') || 'assisted', ORDER = opt('order') || 'full';
const RATES = [['native RAF', ''], ['30 Hz', 'hz=30'], ['60 Hz', 'hz=60'], ['144 Hz', 'hz=144'], ['jittered 4-49 ms', 'jitter=1']];

function initScript() {
  const q = new URLSearchParams(location.search);
  const hz = +q.get('hz'), jitter = q.has('jitter');
  window.__frames = [];
  const native = window.requestAnimationFrame.bind(window);
  let seed = 11;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  window.requestAnimationFrame = cb => {
    const run = now => { window.__frames.push({ t: now, steps: window.__replay ? Math.max(0, window.__replay.i()) : 0 }); cb(now); };
    if (!hz && !jitter) return native(run);
    return setTimeout(() => run(performance.now()), jitter ? 4 + rnd() * 45 : 1000 / hz);
  };
}

const t = Date.now();
const R = recordRun({ mode: MODE, order: ORDER });
console.log(`recorded ${MODE} ${ORDER}: ${R.steps} steps (${(R.steps / 120).toFixed(1)} s sim), hash ${R.hash}, rooms ${R.rooms.length}, results ${JSON.stringify(R.finished)} [${((Date.now() - t) / 1000).toFixed(1)} s]`);

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const browser = await chromium.launch({ headless: true });
const results = await Promise.all(RATES.map(async ([label, query]) => {
  const ctx = await browser.newContext({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(initScript);
  await page.goto(`${BASE}?trial=new${query ? '&' + query : ''}`);
  await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter);
  await page.waitForTimeout(300);
  const t0 = await page.evaluate(() => performance.now());
  await page.evaluate(installReplay, { rec: R.rec, actions: ACTIONS, mode: MODE, seed: SEED });
  await page.waitForFunction(() => window.__replay.done, null, { timeout: (R.steps / 120 + 300) * 1000, polling: 1000 });
  const r = await page.evaluate(t0 => {
    const J = window.JUMP, ctl = window.__replay, wall = (performance.now() - t0) / 1000;
    J.onStep = null;
    const fr = window.__frames.filter(f => f.t >= t0);
    // Frames before the replay's first step and after its last are left out of the per-frame stats.
    const per = fr.slice(1).map((f, k) => [f.steps, f.steps - fr[k].steps]).filter(([s]) => s > 0 && s < ctl.i()).map(([, d]) => d);
    const gaps = fr.slice(1).map((f, k) => f.t - fr[k].t);
    const f = J.world.chapter && J.world.chapter.finished;
    return {
      hash: ctl.finalHash, rooms: ctl.rooms,
      finished: f ? { time: +f.time.toFixed(4), deaths: f.deaths, hits: f.hits, relics: f.relics } : null,
      wallSeconds: +wall.toFixed(2), frames: fr.length, fps: +(fr.length / wall).toFixed(1),
      stepsPerFrame: { min: Math.min(...per), max: Math.max(...per), mean: +(per.reduce((a, b) => a + b, 0) / per.length).toFixed(2) },
      longestFrameMs: +Math.max(...gaps).toFixed(1),
    };
  }, t0);
  await ctx.close();
  const same = r.hash === R.hash && JSON.stringify(r.rooms) === JSON.stringify(R.rooms) && JSON.stringify(r.finished) === JSON.stringify(R.finished);
  console.log(`${label.padEnd(18)} ${same ? 'IDENTICAL' : 'DIFFERS  '} hash ${r.hash} rooms ${r.rooms.length} results ${JSON.stringify(r.finished)} wall ${r.wallSeconds} s fps ${r.fps} steps/frame ${r.stepsPerFrame.min}-${r.stepsPerFrame.max} (mean ${r.stepsPerFrame.mean}) longest frame ${r.longestFrameMs} ms ${errors.length ? 'ERRORS ' + errors.join(' | ') : ''}`);
  return { label, identicalToNode: same, ...r, errors };
}));
await browser.close();
const all = results.every(r => r.identicalToNode && !r.errors.length);
console.log(all ? `PASS: identical to the Node run at every display rate (${MODE} ${ORDER}, ${R.steps} steps)` : 'FAIL: a display rate differs or the page threw');
if (typeof opt('json') === 'string') {
  writeFileSync(opt('json'), JSON.stringify({ mode: MODE, order: ORDER, node: { steps: R.steps, hash: R.hash, rooms: R.rooms, finished: R.finished }, runs: results }, null, 1));
}
process.exit(all ? 0 : 1);
