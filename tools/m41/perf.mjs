// M4.1 performance: M4 vs M4.1 under identical conditions (same machine, same headless Chromium +
// SwiftShader software GL, same viewport, same rooms, same sample counts, builds run alternately).
//
//   PLAYWRIGHT_CORE=... node tools/m41/perf.mjs --before http://127.0.0.1:8081/ --after http://127.0.0.1:8082/ [--runs 3] [--json out.json]
//
// Per room: N frames, one timed call per requestAnimationFrame (draw only = JUMP.advance(0); step +
// draw = JUMP.advance(1)), after warm-up. Reported: median, p95, p99, worst, frames over 8.3 / 16.7 ms.
// Room entry: the transition frame (JUMP.enterRoom + first draw), split into the enterRoom call and
// the first draw, for the FIRST visit in a fresh page (cold: scene bake) and a REPEAT visit (cached).
// Memory: JS heap (performance.memory, precise mode) after a forced GC, at load, after one tour of
// every room, and after a second and third tour (growth across repeat tours = leak signal).
// Values are wall-clock ms on this machine and software rendering; compare builds, not absolutes.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = require(PW.startsWith('/') ? join(PW, 'index.js') : PW);
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const builds = { M4: arg('--before', 'http://127.0.0.1:8081/'), 'M4.1': arg('--after', 'http://127.0.0.1:8082/') };
const RUNS = +arg('--runs', 3), N = +arg('--frames', 240), jsonOut = arg('--json', null);
// --dwell: step+draw frames spent in each room after entry before the next (3 = a dash through
// every room, far faster than play allows; 60 = one second, time for M4.1's prefetch worker).
const DWELL = +arg('--dwell', 3);
const ROOMS = ['title', 'tutorial', 'test', 'r01', 'r03', 'r05', 'r06', 'r07', 'r08', 'r09', 'r11', 'r12', 'r13', 's2', 'arena'];
const TOUR = ['r02', 'r03', 's1', 'r04', 'r05', 'r06', 'r07', 's2', 'r08', 'r09', 'r10', 'r11', 'r12', 'r13', 'r14', 's3', 'r15', 'arena'];

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const gpu = await (async () => {
  const p = await browser.newPage(); await p.goto(builds.M4);
  const r = await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); const d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  await p.close(); return r;
})();
console.log('renderer:', gpu, '| browser', browser.version());

const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
function stat(a) {
  a = [...a].sort((x, y) => x - y);
  return { n: a.length, median: +q(a, 0.5).toFixed(3), p95: +q(a, 0.95).toFixed(3), p99: +q(a, 0.99).toFixed(3), max: +a[a.length - 1].toFixed(3), over8: a.filter(v => v > 8.33).length, over16: a.filter(v => v > 16.7).length };
}
const open = async (page, base, room) => {
  const qs = room === 'title' ? '' : room === 'tutorial' || room === 'test' ? `?level=${room}` : `?trial=new&room=${room}`;
  await page.goto(base + qs);
  await page.evaluate(() => localStorage.removeItem('jump.trial.v1'));
  await page.waitForFunction(() => window.JUMP && window.JUMP.world);
};

const raw = { M4: { draw: {}, frame: {}, entryCold: {}, entryRepeat: {}, entrySplit: {}, mem: [] }, 'M4.1': { draw: {}, frame: {}, entryCold: {}, entryRepeat: {}, entrySplit: {}, mem: [] } };
for (let run = 0; run < RUNS; run++) {
  for (const [name, base] of Object.entries(builds)) { // builds alternate inside each run
    const R = raw[name];
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    for (const room of ROOMS) {
      await open(page, base, room);
      const r = await page.evaluate(async n => {
        const J = window.JUMP; J.manual = true; J.advance(60);
        const raf = () => new Promise(res => requestAnimationFrame(res));
        for (let i = 0; i < 30; i++) { await raf(); J.advance(1); }
        const draw = [], frame = [];
        for (let i = 0; i < n; i++) { await raf(); const t = performance.now(); J.advance(0); draw.push(performance.now() - t); }
        for (let i = 0; i < n; i++) { await raf(); const t = performance.now(); J.advance(1); frame.push(performance.now() - t); }
        return { draw, frame };
      }, N);
      (R.draw[room] ||= []).push(...r.draw); (R.frame[room] ||= []).push(...r.frame);
    }
    // Entry, cold then repeat, in a fresh page; memory across three tours.
    await page.close();
    const p2 = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await open(p2, base, 'r01');
    const e = await p2.evaluate(async ([tour, DWELL]) => {
      const J = window.JUMP; J.manual = true;
      const raf = () => new Promise(res => requestAnimationFrame(res));
      const heap = async () => { for (let i = 0; i < 3; i++) { window.gc && window.gc(); await raf(); } return performance.memory ? performance.memory.usedJSHeapSize : null; };
      const mem = [await heap()];
      const cold = {}, repeat = {}, split = {};
      for (let pass = 0; pass < 3; pass++) {
        for (const id of tour) {
          await raf();
          const t0 = performance.now(); J.enterRoom(id); const t1 = performance.now(); J.advance(0); const t2 = performance.now();
          if (pass === 0) { cold[id] = t2 - t0; split[id] = [t1 - t0, t2 - t1]; } else if (pass === 1) repeat[id] = t2 - t0;
          for (let i = 0; i < DWELL; i++) { await raf(); J.advance(1); }
        }
        mem.push(await heap());
      }
      const st = J.env.sceneStats;
      return { cold, repeat, split, mem, prefetch: st ? { hits: st.hits, sync: st.sync, built: st.built, errors: st.errors } : null };
    }, [TOUR, DWELL]);
    for (const id of TOUR) { (R.entryCold[id] ||= []).push(e.cold[id]); (R.entryRepeat[id] ||= []).push(e.repeat[id]); (R.entrySplit[id] ||= []).push(e.split[id]); }
    R.mem.push(e.mem); (R.prefetch ||= []).push(e.prefetch);
    await p2.close();
    console.log(`run ${run + 1}/${RUNS} ${name} done`);
  }
}
await browser.close();

const out = { renderer: gpu, method: `in-page performance.now(), headless Chromium + SwiftShader (software GL), 1920x1080 viewport, ${N} draw + ${N} step+draw frames per room per run, ${RUNS} runs with builds alternating, one timed call per requestAnimationFrame after 60 warm-up steps and 30 warm-up frames; entry = enterRoom + first draw, cold = first visit in a fresh page, repeat = second visit (the 3-room scene cache has evicted it by then, so a repeat visit is a rebuild unless prefetched); ${DWELL} step+draw frames in each room before the next; heap after forced GC`, dwellFrames: DWELL, rooms: {}, entry: {}, memory: {} };
for (const name of Object.keys(builds)) {
  const R = raw[name];
  out.rooms[name] = Object.fromEntries(ROOMS.map(r => [r, { draw: stat(R.draw[r]), frame: stat(R.frame[r]) }]));
  const allDraw = ROOMS.flatMap(r => R.draw[r]), allFrame = ROOMS.flatMap(r => R.frame[r]);
  out.rooms[name].ALL = { draw: stat(allDraw), frame: stat(allFrame) };
  const cold = TOUR.flatMap(id => R.entryCold[id]), rep = TOUR.flatMap(id => R.entryRepeat[id]);
  const mean = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
  out.entry[name] = {
    cold: { ...stat(cold), mean: mean(cold) }, repeat: { ...stat(rep), mean: mean(rep) },
    perRoomCold: Object.fromEntries(TOUR.map(id => [id, { mean: mean(R.entryCold[id]), max: +Math.max(...R.entryCold[id]).toFixed(2), enterRoom: mean(R.entrySplit[id].map(s => s[0])), firstDraw: mean(R.entrySplit[id].map(s => s[1])) }])),
    perRoomRepeat: Object.fromEntries(TOUR.map(id => [id, mean(R.entryRepeat[id])])),
  };
  out.prefetch = out.prefetch || {}; out.prefetch[name] = R.prefetch;
  out.memory[name] = R.mem.map(m => ({ load: m[0], tour1: m[1], tour2: m[2], tour3: m[3], growth2to3: m[3] != null ? m[3] - m[2] : null }));
}
for (const name of Object.keys(builds)) {
  const A = out.rooms[name].ALL, E = out.entry[name];
  console.log(`${name.padEnd(5)} ALL draw med ${A.draw.median} p95 ${A.draw.p95} p99 ${A.draw.p99} max ${A.draw.max} (n=${A.draw.n}) | step+draw med ${A.frame.median} p95 ${A.frame.p95} p99 ${A.frame.p99} max ${A.frame.max}`);
  console.log(`${name.padEnd(5)} entry cold mean ${E.cold.mean} p95 ${E.cold.p95} max ${E.cold.max} (n=${E.cold.n}) | repeat mean ${E.repeat.mean} p95 ${E.repeat.p95} max ${E.repeat.max}`);
  console.log(`${name.padEnd(5)} heap MB`, out.memory[name].map(m => [m.load, m.tour1, m.tour2, m.tour3].map(v => v == null ? '-' : (v / 1048576).toFixed(1)).join(' → ')).join(' | '));
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(out, null, 1));
