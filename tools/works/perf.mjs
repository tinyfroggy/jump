// The Unending Works: per-room frame cost and display-rate independence, in headless Chromium.
//
//   PORT=8080 node tools/serve.mjs &
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/perf.mjs [--runs 2] [--frames 240]
//       [--clips a5-pistol,b6-counterweight] [--no-rates] [--no-rooms] [--json path] [--md path]
//
// 1. Rooms (method of tools/m41/perf.mjs): Chromium + SwiftShader software GL, 1920x1080 viewport,
//    manual mode. Every room is entered through the developer entry (JUMP.works.enter,
//    a dev run that never touches the save) in one fresh page per run; after 60 warm-up steps and
//    30 warm-up frames, N frames timed one per requestAnimationFrame: draw only (JUMP.advance(0))
//    and step + draw (JUMP.advance(1)). The hero stands at the room's default entry (foes are live).
//    Reported per room: median (p50), p95, p99, worst, frames over 8.3 / 16.7 ms. Room entry: the
//    enter call + first draw, cold (first visit in the page) and repeat (second tour). JS heap after
//    a forced GC at load and after each of three tours (growth tour 2 -> 3 = leak signal).
//    Values are wall-clock ms on this machine with software rendering: compare, not absolutes.
// 2. Display rates (method of tools/chapter/framerate-chapter.mjs): scripted-input recordings from
//    the Node simulation (tools/works/clip-scripts.mjs) replayed by the real page's own frame loop
//    with requestAnimationFrame replaced by 30 Hz, 60 Hz, 144 Hz or jittered 4-49 ms timers, plus
//    the browser's native RAF; all at once. Each must match the Node run: the per-step position /
//    velocity checksum, the room sequence and the end state (room, HP, deaths, boss flags).
// Writes dist/works/evidence/perf.json and perf.md.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, out, BASE, ROOT } from './browser-kit.mjs';
import { recordWorks, installWorksReplay, ACTIONS } from './replay.mjs';
import { CLIPS } from './clip-scripts.mjs';
import { ROOM_ORDER as ROOM_IDS } from '../../js/works/rooms.js';
import { guardCli } from './cli.mjs';

guardCli('perf', ROOT);
const args = process.argv.slice(2);
// --flag=value reaches the spaced form (D5-14), never silently the default.
for (let i = args.length - 1; i >= 0; i--) {
  const a = args[i], eq = a.indexOf('=');
  if (eq > 0 && ['--runs', '--frames', '--clips', '--json', '--md'].includes(a.slice(0, eq))) args.splice(i, 1, a.slice(0, eq), a.slice(eq + 1));
}
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
// Unknown flags and stray positionals are a usage error before any browser
// launch — --bogus used to sail through to the playwright check (D6-3).
{
  const valued = new Set(['--runs', '--frames', '--clips', '--json', '--md']);
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (valued.has(a)) {
      if (seen.has(a)) {
        console.error(`perf: ${a} given more than once (usage: perf [--runs n] [--frames n] [--clips a,b] [--json path] [--md path] [--no-rooms] [--no-rates])`);
        process.exit(2);
      }
      seen.add(a);
      i++; continue;
    }
    if (a === '--no-rates' || a === '--no-rooms') continue;
    console.error(`perf: unknown option "${a}" (usage: perf [--runs n] [--frames n] [--clips a,b] [--json path] [--md path] [--no-rooms] [--no-rates])`);
    process.exit(2);
  }
}
// --runs abc used to run zero tours and crash inside stat() on an empty sample (D3-11).
for (const [k, d] of [['runs', 2], ['frames', 240]]) {
  const v = opt(k, d);
  if (v === true || !/^\d+$/.test(String(v)) || +v < 1 || +v > 1000) {
    console.error(`perf: --${k} needs a whole number from 1 to 1000 (got ${JSON.stringify(v === true ? 'no value' : v)})`);
    process.exit(1);
  }
}
// --json/--md/--clips are valued flags too: a valueless one used to burn the
// whole rooms tour and die writing `true` as a path at the end (D4-12).
for (const k of ['json', 'md', 'clips']) {
  if (opt(k) === true) {
    console.error(`perf: --${k} needs a value (for example --${k} ${k === 'clips' ? 'a5-pistol,b6-counterweight' : 'dist/works/evidence/perf.' + k})`);
    process.exit(1);
  }
}
const RUNS = +opt('runs', 2), N = +opt('frames', 240);
const CLIP_NAMES = String(opt('clips', 'a5-pistol,b6-counterweight')).split(',').filter(Boolean);
for (const name of CLIP_NAMES) if (!CLIPS[name]) {
  console.error(`perf: unknown clip ${name} (clips: ${Object.keys(CLIPS).join(', ')})`);
  process.exit(1);
}
// An empty selection (`--clips ,`) ran zero clips and passed vacuously (D5-10).
if (opt('clips') !== null && !CLIP_NAMES.length) {
  console.error('perf: --clips needs at least one clip name (for example --clips a5-pistol,b6-counterweight)');
  process.exit(1);
}
// Both sections off (--no-rooms --no-rates) used to write an empty report
// and exit 0, indistinguishable from a real run (D6-12) -- like an empty
// --clips selection, it is a usage error, caught before the browser loads.
if (opt('no-rooms') && opt('no-rates')) {
  console.error('perf: --no-rooms and --no-rates together leave nothing to run (omit one of them)');
  process.exit(1);
}
const JSON_OUT = opt('json', join(out('evidence'), 'perf.json'));
const MD_OUT = opt('md', join(out('evidence'), 'perf.md'));
const ROOMS = ROOM_IDS;
const C = await chromium();

const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
function stat(a) {
  a = [...a].sort((x, y) => x - y);
  return { n: a.length, median: +q(a, 0.5).toFixed(3), p95: +q(a, 0.95).toFixed(3), p99: +q(a, 0.99).toFixed(3), max: +a[a.length - 1].toFixed(3), over8: a.filter(v => v > 8.33).length, over16: a.filter(v => v > 16.7).length };
}
const mean = a => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
const result = { base: BASE, generated: new Date().toISOString() };

// ---------- 1. Rooms ----------
if (!opt('no-rooms')) {
  const browser = await C.launch({ args: ['--use-gl=swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const raw = { draw: {}, frame: {}, cold: {}, repeat: {}, after: {}, mem: [] };
  let renderer = 'unknown';
  for (let run = 0; run < RUNS; run++) {
    // A fresh context (no shared storage) per run; nothing is seeded, the dev entry never saves.
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${BASE}?works=new&noscene&room=A1`);
    await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.works);
    if (run === 0) renderer = await page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); const d = c && c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
    const r = await page.evaluate(async ([rooms, n]) => {
      const J = window.JUMP; J.manual = true;
      const raf = () => new Promise(res => requestAnimationFrame(res));
      const heap = async () => { for (let i = 0; i < 3; i++) { window.gc && window.gc(); await raf(); } return performance.memory ? performance.memory.usedJSHeapSize : null; };
      const res = { rooms: {}, cold: {}, repeat: {}, mem: [await heap()] };
      // Tour 1: entry cold + per-room frame cost.
      for (const id of rooms) {
        await raf();
        const t0 = performance.now(); J.works.enter(id); J.advance(0); res.cold[id] = performance.now() - t0;
        J.advance(60);
        for (let i = 0; i < 30; i++) { await raf(); J.advance(1); }
        const draw = [], frame = [];
        for (let i = 0; i < n; i++) { await raf(); const t = performance.now(); J.advance(0); draw.push(performance.now() - t); }
        for (let i = 0; i < n; i++) { await raf(); const t = performance.now(); J.advance(1); frame.push(performance.now() - t); }
        const w = J.world.works;
        res.rooms[id] = { draw, frame, after: { room: w.roomId, hp: w.hp, deaths: w.deaths, fade: w.fade && w.fade.kind, foes: J.world.enemies.filter(e => !e.dead).length } };
      }
      res.mem.push(await heap());
      // Tours 2 and 3: repeat entries (3 frames in each room), heap after each.
      for (let pass = 0; pass < 2; pass++) {
        for (const id of rooms) {
          await raf();
          const t0 = performance.now(); J.works.enter(id); J.advance(0);
          if (pass === 0) res.repeat[id] = performance.now() - t0;
          for (let i = 0; i < 3; i++) { await raf(); J.advance(1); }
        }
        res.mem.push(await heap());
      }
      return res;
    }, [ROOMS, N]);
    for (const id of ROOMS) {
      (raw.draw[id] ||= []).push(...r.rooms[id].draw); (raw.frame[id] ||= []).push(...r.rooms[id].frame);
      (raw.cold[id] ||= []).push(r.cold[id]); (raw.repeat[id] ||= []).push(r.repeat[id]); (raw.after[id] ||= []).push(r.rooms[id].after);
    }
    raw.mem.push(r.mem); (raw.errors ||= []).push(...errors);
    await ctx.close();
    console.log(`rooms run ${run + 1}/${RUNS} done${errors.length ? ` (page errors: ${errors.join(' | ')})` : ''}`);
  }
  await browser.close();
  const rooms = {};
  for (const id of ROOMS) rooms[id] = { draw: stat(raw.draw[id]), frame: stat(raw.frame[id]), entryCold: mean(raw.cold[id]), entryRepeat: mean(raw.repeat[id]), after: raw.after[id] };
  const cold = ROOMS.flatMap(id => raw.cold[id]), rep = ROOMS.flatMap(id => raw.repeat[id]);
  result.rooms = {
    renderer, browser: (await (async () => { const b = await C.launch(); const v = b.version(); await b.close(); return v; })()),
    method: `in-page performance.now(), headless Chromium + SwiftShader (software GL), 1920x1080 viewport, manual mode; per room ${N} draw-only + ${N} step+draw frames per run, ${RUNS} runs (fresh context each), one timed call per requestAnimationFrame after 60 warm-up steps and 30 warm-up frames; hero idle at the room's default entry, foes live; entry = JUMP.works.enter + first draw (cold = first visit in the page, repeat = second tour); heap after forced GC`,
    perRoom: rooms,
    ALL: { draw: stat(ROOMS.flatMap(id => raw.draw[id])), frame: stat(ROOMS.flatMap(id => raw.frame[id])) },
    entry: { cold: { ...stat(cold), mean: mean(cold) }, repeat: { ...stat(rep), mean: mean(rep) } },
    memory: raw.mem.map(m => ({ load: m[0], tour1: m[1], tour2: m[2], tour3: m[3], growth2to3: m[3] != null ? m[3] - m[2] : null })),
    pageErrors: raw.errors,
  };
  const A = result.rooms.ALL;
  console.log(`ALL rooms: draw p50 ${A.draw.median} p95 ${A.draw.p95} max ${A.draw.max} | step+draw p50 ${A.frame.median} p95 ${A.frame.p95} max ${A.frame.max} ms (n=${A.frame.n})`);
}

// ---------- 2. Display rates ----------
const RATES = [['native RAF', ''], ['30 Hz', 'hz=30'], ['60 Hz', 'hz=60'], ['144 Hz', 'hz=144'], ['jittered 4-49 ms', 'jitter=1']];
function rateInit() {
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
if (!opt('no-rates')) {
  const browser = await C.launch({ headless: true });
  result.rates = { method: 'the real page frame loop (fixed 120 Hz steps, accumulator) replaying a Node scripted-input recording; requestAnimationFrame replaced by timers; all rates and clips run concurrently in fresh contexts; compared to Node: checksum, room sequence, end state', clips: [] };
  const recs = CLIP_NAMES.map(name => {
    const s = CLIPS[name]; if (!s) throw new Error(`unknown clip ${name}`);
    const R = recordWorks({ name, start: s.start, script: s.script, tail: 60 });
    console.log(`recorded ${name}: ${R.steps} steps (${(R.steps / 120).toFixed(1)} s), hash ${R.hash}, rooms ${R.rooms.join('>')}`);
    return R;
  });
  const endState = () => { const w = window.JUMP.world.works; return { room: w.roomId, hp: w.hp, deaths: w.deaths, hits: w.hits, flags: [...w.flags].sort() }; };
  const jobs = recs.flatMap(R => RATES.map(([label, query]) => ({ R, label, query })));
  const runs = await Promise.all(jobs.map(async ({ R, label, query }) => {
    const ctx = await browser.newContext({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(rateInit);
    await page.goto(`${BASE}?works=new&noscene${query ? '&' + query : ''}`);
    await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.works);
    await page.waitForTimeout(300);
    const t0 = await page.evaluate(() => performance.now());
    await page.evaluate(installWorksReplay, { rec: R.rec, actions: ACTIONS, start: R.start, seed: R.seed, switchMode: R.switchMode });
    await page.waitForFunction(() => window.__replay.done, null, { timeout: (R.steps / 120 * 4 + 300) * 1000, polling: 500 });
    const r = await page.evaluate(([t0, endSrc]) => {
      const J = window.JUMP, ctl = window.__replay, wall = (performance.now() - t0) / 1000;
      J.onStep = null;
      const fr = window.__frames.filter(f => f.t >= t0);
      const per = fr.slice(1).map((f, k) => [f.steps, f.steps - fr[k].steps]).filter(([s]) => s > 0 && s < ctl.i()).map(([, d]) => d);
      const gaps = fr.slice(1).map((f, k) => f.t - fr[k].t);
      return {
        hash: ctl.finalHash, rooms: ctl.rooms, end: (0, eval)(`(${endSrc})`)(),
        wallSeconds: +wall.toFixed(2), frames: fr.length, fps: +(fr.length / wall).toFixed(1),
        stepsPerFrame: { min: Math.min(...per), max: Math.max(...per), mean: +(per.reduce((a, b) => a + b, 0) / per.length).toFixed(2) },
        longestFrameMs: +Math.max(...gaps).toFixed(1),
      };
    }, [t0, endState.toString()]);
    await ctx.close();
    // The end state is read after the replay's last step (the page may run a few idle steps after
    // it; room / HP / deaths / flags are settled by the recording's 60-step tail).
    const nodeEnd = { room: R.final.room, hp: R.final.hp, deaths: R.final.deaths, hits: R.final.hits, flags: R.final.flags };
    const same = r.hash === R.hash && JSON.stringify(r.rooms) === JSON.stringify(R.rooms) && JSON.stringify(r.end) === JSON.stringify(nodeEnd);
    console.log(`${R.name.padEnd(17)} ${label.padEnd(17)} ${same ? 'IDENTICAL' : 'DIFFERS  '} hash ${r.hash} rooms ${r.rooms.join('>')} wall ${r.wallSeconds} s fps ${r.fps} steps/frame ${r.stepsPerFrame.min}-${r.stepsPerFrame.max} (mean ${r.stepsPerFrame.mean}) longest ${r.longestFrameMs} ms${errors.length ? ' ERRORS ' + errors.join(' | ') : ''}`);
    return { clip: R.name, label, identicalToNode: same, ...r, errors };
  }));
  await browser.close();
  for (const R of recs) result.rates.clips.push({
    clip: R.name, node: { steps: R.steps, hash: R.hash, rooms: R.rooms, end: { room: R.final.room, hp: R.final.hp, deaths: R.final.deaths, hits: R.final.hits, flags: R.final.flags } },
    runs: runs.filter(r => r.clip === R.name).map(({ clip, ...r }) => r),
  });
  result.rates.pass = runs.every(r => r.identicalToNode && !r.errors.length);
  console.log(result.rates.pass ? 'display rates: PASS (identical to Node at every rate)' : 'display rates: FAIL');
}

writeFileSync(JSON_OUT, JSON.stringify(result, null, 1));

// ---------- markdown ----------
const md = ['# The Unending Works: performance', '', `Generated ${result.generated} by \`tools/works/perf.mjs\` against ${BASE}.`, ''];
if (result.rooms) {
  const R = result.rooms;
  md.push('## Frame cost per room', '', `${R.method}.`, '', `Renderer: ${R.renderer}; Chromium ${R.browser}. Milliseconds; frame budget 8.3 ms at 120 Hz, 16.7 ms at 60 Hz.`, '',
    '| Room | draw p50 | draw p95 | draw max | step+draw p50 | step+draw p95 | step+draw max | >16.7 ms | entry cold | entry repeat | note |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|');
  for (const id of ROOMS) {
    const r = R.perRoom[id];
    const moved = r.after.filter(a => a.room !== id || a.deaths || a.fade);
    const note = moved.length ? moved.map(a => `ended ${a.room}${a.deaths ? ' after a death' : ''}${a.fade ? ` (${a.fade} fade)` : ''}`).join('; ') : '';
    md.push(`| ${id} | ${r.draw.median} | ${r.draw.p95} | ${r.draw.max} | ${r.frame.median} | ${r.frame.p95} | ${r.frame.max} | ${r.frame.over16 + r.draw.over16} | ${r.entryCold} | ${r.entryRepeat} | ${note} |`);
  }
  md.push(`| **all** | ${R.ALL.draw.median} | ${R.ALL.draw.p95} | ${R.ALL.draw.max} | ${R.ALL.frame.median} | ${R.ALL.frame.p95} | ${R.ALL.frame.max} | ${R.ALL.frame.over16 + R.ALL.draw.over16} | ${R.entry.cold.mean} | ${R.entry.repeat.mean} | |`, '');
  md.push(`Heap after forced GC (MB), load → tour 1 → tour 2 → tour 3: ${R.memory.map(m => [m.load, m.tour1, m.tour2, m.tour3].map(v => v == null ? '-' : (v / 1048576).toFixed(1)).join(' → ')).join('; ')}.`, '');
  if (R.pageErrors.length) md.push(`Page errors: ${R.pageErrors.join('; ')}`, '');
}
if (result.rates) {
  md.push('## Display rates', '', `${result.rates.method}.`, '', '| Clip | Rate | Identical to Node | fps | steps/frame | longest frame ms | wall s |', '|---|---|---|---:|---|---:|---:|');
  for (const c of result.rates.clips) for (const r of c.runs) md.push(`| ${c.clip} (${c.node.steps} steps, hash ${c.node.hash}) | ${r.label} | ${r.identicalToNode ? 'yes' : '**NO**'} | ${r.fps} | ${r.stepsPerFrame.min}-${r.stepsPerFrame.max} (mean ${r.stepsPerFrame.mean}) | ${r.longestFrameMs} | ${r.wallSeconds} |`);
  md.push('', result.rates.pass ? '**PASS**: identical to the Node simulation at every display rate.' : '**FAIL**: a display rate differs or the page threw.', '');
}
writeFileSync(MD_OUT, md.join('\n'));
console.log(`wrote ${JSON_OUT} and ${MD_OUT}`);
if (result.rates && !result.rates.pass) process.exitCode = 1;
