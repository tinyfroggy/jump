// Frame-rate independence check (BIT-TASKS 7.4) in the real browser game.
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core [JUMP_QUERY='cam=C'] node tools/capture/framerate.mjs [out.json]
//
// The page's requestAnimationFrame is replaced by a timer at 30, 60 or 144 Hz, or by
// jittered 4-49 ms frames (plus one run with the browser's own RAF). The game loop
// itself is untouched: the normal accumulator turns real frame time into fixed
// 1/120 s steps. The same input script (indexed by simulation step, entering through
// the game's real keyboard/mouse input object) runs at every rate. The run compares
// the player state after 360 steps, the simulated vs wall-clock time, and the steps
// run per rendered frame.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
// Extra page parameters for every run, e.g. JUMP_QUERY='cam=C' or 'switch=sequence&hud=C'.
const EXTRA = process.env.JUMP_QUERY ? `&${process.env.JUMP_QUERY}` : '';
const OUT = process.argv[2];
const RUNS = [['native RAF', ''], ['30 Hz', 'hz=30'], ['60 Hz', 'hz=60'], ['144 Hz', 'hz=144'], ['jittered 4-49 ms', 'jitter=1']];
const N = 360;

function initScript() {
  const q = new URLSearchParams(location.search);
  const hz = +q.get('hz'), jitter = q.has('jitter');
  window.__frames = [];
  const native = window.requestAnimationFrame.bind(window);
  let seed = 7;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  window.requestAnimationFrame = cb => {
    const run = now => { window.__frames.push({ t: now, steps: window.__steps || 0 }); cb(now); };
    if (!hz && !jitter) return native(run);
    return setTimeout(() => run(performance.now()), jitter ? 4 + rnd() * 45 : 1000 / hz);
  };
}

function pageScript(N) {
  const J = window.JUMP;
  const CODES = { right: 'KeyD', jump: 'Space', sword: 'ShiftLeft', fire: 'Mouse0', pistol: 'Digit3', sniper: 'Digit4' };
  let i = -1, aim = null, taps = [], t0 = 0, hash = 0;
  const snaps = {};
  const hold = a => J.input.press(CODES[a]);
  const release = a => J.input.down.delete(CODES[a]);
  const tap = a => { J.input.press(CODES[a]); taps.push(CODES[a]); };
  const setAim = deg => { aim = { x: Math.cos(deg * Math.PI / 180), y: Math.sin(deg * Math.PI / 180) }; };
  const SCRIPT = {
    0: () => hold('right'),
    20: () => hold('jump'),
    44: () => setAim(-20), 45: () => tap('sword'),
    60: () => release('jump'),
    79: () => { setAim(160); tap('pistol'); }, 81: () => tap('fire'),
    112: () => hold('jump'), 150: () => release('jump'),
    170: () => { setAim(170); tap('sniper'); }, 172: () => tap('fire'),
    230: () => { setAim(-60); tap('sword'); },
    300: () => release('right'),
  };
  return new Promise(resolve => {
    J.onStep = (world, input) => {
      for (const c of taps) input.down.delete(c);
      taps = [];
      i++;
      window.__steps = i;
      if (i === 0) t0 = performance.now();
      { const p = world.player; // FNV-style checksum over the whole per-step trajectory
        for (const v of [p.x, p.y, p.vx, p.vy]) hash = Math.imul(hash ^ Math.round(v * 1000), 16777619) >>> 0;
        if (i % 60 === 0) snaps[i] = [+p.x.toFixed(2), +p.y.toFixed(2)]; }
      if (SCRIPT[i]) SCRIPT[i]();
      if (aim) {
        const p = world.player, s = J.screen, dpr = devicePixelRatio;
        const wx = p.x + p.w / 2 + p.facing + aim.x * 60, wy = p.y + 6 + aim.y * 60;
        input.padActive = false;
        input.mouseX = ((wx - world.cam.x) * s.scale + s.offX) / dpr;
        input.mouseY = ((wy - world.cam.y) * s.scale + s.offY) / dpr;
      }
      if (i === N) {
        const p = world.player, wall = (performance.now() - t0) / 1000;
        J.onStep = null;
        input.down.clear();
        const fr = window.__frames.filter(f => f.t >= t0);
        const per = fr.slice(1).map((f, k) => f.steps - fr[k].steps);
        const gaps = fr.slice(1).map((f, k) => f.t - fr[k].t);
        resolve({
          state: { x: +p.x.toFixed(4), y: +p.y.toFixed(4), vx: +p.vx.toFixed(4), vy: +p.vy.toFixed(4), grounded: p.grounded, airJumps: p.airJumps, swordActivations: world.sword.activations, trajectoryHash: hash.toString(16), every60Steps: snaps },
          simSeconds: N / 120, wallSeconds: +wall.toFixed(3), ratio: +(N / 120 / wall).toFixed(3),
          frames: fr.length, fps: +(fr.length / wall).toFixed(1),
          stepsPerFrame: { min: Math.min(...per), max: Math.max(...per), mean: +(per.reduce((a, b) => a + b, 0) / per.length).toFixed(2) },
          longestFrameMs: +Math.max(...gaps).toFixed(1),
        });
      }
    };
  });
}

const browser = await chromium.launch({ headless: true });
const results = [];
for (const [label, query] of RUNS) {
  const ctx = await browser.newContext({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(initScript);
  await page.goto(`${BASE}?level=test${EXTRA}${query ? '&' + query : ''}`);
  await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.player.grounded);
  await page.waitForTimeout(500);
  const r = await page.evaluate(pageScript, N);
  results.push({ label, ...r, errors });
  console.log(label.padEnd(18), 'hash', r.state.trajectoryHash, JSON.stringify(r.state.every60Steps), `sim/wall ${r.ratio}`, `fps ${r.fps}`, `steps/frame ${r.stepsPerFrame.min}-${r.stepsPerFrame.max} (mean ${r.stepsPerFrame.mean})`, `longest frame ${r.longestFrameMs} ms`, errors.length ? errors : '');
  await ctx.close();
}
await browser.close();
const same = results.every(r => JSON.stringify(r.state) === JSON.stringify(results[0].state));
console.log(same ? 'IDENTICAL trajectory (all 360 steps) at every frame rate' : 'STATE DIFFERS between frame rates');
if (OUT) writeFileSync(OUT, JSON.stringify({ steps: N, identical: same, runs: results }, null, 1));
