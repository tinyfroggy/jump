// M4 performance: per-frame cost of drawing (and of one fixed step plus drawing) on the real page,
// before (M3 main) and after (M4), in the same headless Chromium (software GL), room by room.
//
//   PLAYWRIGHT_CORE=... node tools/m4/perf.mjs --before http://127.0.0.1:8080/ --after http://127.0.0.1:8081/ [--json out.json]
//
// Method: the page is put in manual mode (its own frame loop adds nothing), warmed up, then for
// each room 240 frames are timed in-page with performance.now(), one call per animation frame:
// "draw" = render only (no step, JUMP.advance(0)), "frame" = one fixed step + render (JUMP.advance(1)). Results are wall-clock
// milliseconds on this machine and only meaningful relative to each other.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const builds = { before: arg('--before', 'http://127.0.0.1:8080/'), after: arg('--after', 'http://127.0.0.1:8081/') };
const jsonOut = arg('--json', null);
const ROOMS = ['title', 'tutorial', 'test', 'r01', 'r05', 'r07', 'r11', 'r13', 'arena'];
const N = 240;

const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const results = {};
for (const [name, base] of Object.entries(builds)) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  results[name] = {};
  for (const room of ROOMS) {
    const q = room === 'title' ? '' : room === 'tutorial' || room === 'test' ? `?level=${room}` : `?trial=new&room=${room}`;
    await page.goto(base + q);
    await page.evaluate(() => localStorage.removeItem('jump.trial.v1'));
    await page.waitForFunction(() => window.JUMP && window.JUMP.world);
    const r = await page.evaluate(async n => {
      const J = window.JUMP;
      J.manual = true;
      J.advance(60); // warm the caches
      const raf = () => new Promise(res => requestAnimationFrame(res));
      for (let i = 0; i < 30; i++) { await raf(); J.advance(1); }
      const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
      const stat = a => {
        a.sort((x, y) => x - y);
        return { median: +q(a, 0.5).toFixed(3), p95: +q(a, 0.95).toFixed(3), p99: +q(a, 0.99).toFixed(3), max: +a[a.length - 1].toFixed(3), over8: a.filter(v => v > 8.33).length, over16: a.filter(v => v > 16.7).length };
      };
      const draw = [], frame = [];
      // One timed call per animation frame, so the browser presents between samples (a tight
      // synchronous loop backs up the GPU process and measures its queue, not a frame).
      for (let i = 0; i < n; i++) { await raf(); const t = performance.now(); J.advance(0); draw.push(performance.now() - t); }
      for (let i = 0; i < n; i++) { await raf(); const t = performance.now(); J.advance(1); frame.push(performance.now() - t); }
      return { draw: stat(draw), frame: stat(frame) };
    }, N);
    results[name][room] = r;
    const f = o => `med ${o.median} p95 ${o.p95} p99 ${o.p99} max ${o.max} >8.3ms ${o.over8}`;
    console.log(`${name.padEnd(6)} ${room.padEnd(8)} draw ${f(r.draw)} | step+draw ${f(r.frame)}`);
  }
  // Room entry: the one-off cost of entering a room for the first time (terrain bake, M4 back and
  // front plane bake, parallax layers), measured on the transition frame.
  await page.goto(base + '?trial=new&room=r01');
  await page.evaluate(() => localStorage.removeItem('jump.trial.v1'));
  await page.waitForFunction(() => window.JUMP && window.JUMP.world);
  results[name].entry = await page.evaluate(async () => {
    const J = window.JUMP;
    J.manual = true;
    const raf = () => new Promise(res => requestAnimationFrame(res));
    const out = {};
    for (const id of ['r02', 'r03', 'r04', 'r05', 'r06', 'r07', 'r08', 'r09', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15', 'arena']) {
      await raf();
      const t = performance.now(); J.enterRoom(id); J.advance(0); out[id] = +(performance.now() - t).toFixed(2);
    }
    return out;
  });
  const e = Object.values(results[name].entry);
  console.log(`${name.padEnd(6)} room entry  mean ${(e.reduce((a, b) => a + b, 0) / e.length).toFixed(2)} max ${Math.max(...e)} ms  ${JSON.stringify(results[name].entry)}`);
  await page.close();
}
await browser.close();
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ method: 'in-page performance.now(), headless Chromium + SwiftShader, 1920x1080 viewport, 240 frames per room, one timed call per requestAnimationFrame, after 60 warm-up steps and 30 warm-up frames', results }, null, 1));
