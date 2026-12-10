// Records the §7.3 demonstrations from the real game in headless Chromium.
//
//   npm start                                  # serve the game on :8080
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/capture/capture.mjs [outDir] [id...]
//
// The game runs in manual mode: each video frame advances the simulation exactly 2 fixed steps
// (2 x 1/120 s), is rendered by the game's own renderer at 1152x648 (3x pixel scale), and is
// encoded at 60 fps with ffmpeg. Playback speed is therefore real gameplay speed regardless of
// how fast the headless browser renders. Also writes screenshots, per-scenario event logs, a
// combined reel and a real-time frame-rate sample.
import { mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const args = process.argv.slice(2);
const OUT = resolve(args[0] || 'reports/jump-movement-evolution/media');
const only = args.slice(1);
const TAIL = 30; // frames after a script finishes
// CAP_SCENARIOS: alternate scenario module (e.g. ./m21-scenarios.js; UI screenshots are skipped).
// CAP_VIEWPORT: WxH (default 1152x648). JUMP_QUERY: extra page parameters.
// CAP_REEL: file name of a combined reel to build from an alternate scenario module.
const ALT = process.env.CAP_SCENARIOS || '';
const [VW, VH] = (process.env.CAP_VIEWPORT || '1152x648').split('x').map(Number);
const EXTRA = process.env.JUMP_QUERY ? `&${process.env.JUMP_QUERY}` : '';
const REEL = process.env.CAP_REEL || (ALT ? '' : '00-showcase-reel.mp4');

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', e => consoleErrors.push(`pageerror: ${e.message}`));

await page.goto(`${BASE}?level=test${EXTRA}`);
await page.waitForFunction(() => window.JUMP && window.JUMP.world);
await page.evaluate(async alt => {
  if (alt) window.CAP_SCENARIOS = alt;
  await import('/tools/capture/browser-driver.js');
}, ALT);

// Real-time frame-rate sample (normal RAF loop, nothing scripted).
const fps = await page.evaluate(() => new Promise(res => {
  const t0 = performance.now(), s0 = window.JUMP.world.time ?? 0;
  let frames = 0;
  const tick = now => {
    frames++;
    if (now - t0 < 3000) requestAnimationFrame(tick);
    else res({ frames, seconds: (now - t0) / 1000, fps: frames / ((now - t0) / 1000), simTime0: s0 });
  };
  requestAnimationFrame(tick);
}));

const list = (await page.evaluate(() => window.CAP.list())).filter(s => !only.length || only.some(o => s.id.startsWith(o)));
const results = [];
const tmp = join(OUT, '.frames');
for (const sc of list) {
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  await page.evaluate(id => window.CAP.start(id), sc.id);
  let n = 0, tail = 0;
  const t0 = Date.now();
  while (tail < TAIL && n < 60 * sc.maxSeconds) {
    const f = await page.evaluate(() => window.CAP.frame());
    writeFileSync(join(tmp, `f${String(n).padStart(5, '0')}.png`), Buffer.from(f.png.split(',')[1], 'base64'));
    if (n === 45) writeFileSync(join(OUT, `${sc.id}.png`), Buffer.from(f.png.split(',')[1], 'base64'));
    n++;
    if (f.done) tail++;
  }
  const res = await page.evaluate(() => window.CAP.result());
  await page.evaluate(() => window.CAP.idle());
  const mp4 = join(OUT, `${sc.id}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', join(tmp, 'f%05d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-r', '60', mp4]);
  results.push({ ...sc, frames: n, seconds: +(n / 60).toFixed(2), captureWallSeconds: (Date.now() - t0) / 1000, ...res });
  console.log(`${sc.id}: ${n} frames (${(n / 60).toFixed(2)} s at 60 fps) stats ${JSON.stringify(res.stats)}`);
}
rmSync(tmp, { recursive: true, force: true });

// Combined reel (all clips in order, same encoding so they concatenate losslessly).
if (!only.length && REEL && results.length > 1) {
  const listFile = join(OUT, '.concat.txt');
  writeFileSync(listFile, results.map(r => `file '${join(OUT, `${r.id}.mp4`)}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', join(OUT, REEL)]);
  rmSync(listFile);
}

// Screenshots of UI states.
const shots = {};
async function shot(name, setup) {
  await page.evaluate(setup);
  await page.evaluate(() => window.JUMP.advance(2));
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  shots[name] = `${name}.png`;
}
if (!only.length && !ALT) {
  await shot('ui-hud-cooldowns', () => {
    const J = window.JUMP;
    J.goToStation(1);
    J.advance(60);
    J.switchWeapon(2);
    J.fire();
    J.switchWeapon(3);
    J.advance(8);
  });
  await shot('ui-debug-overlay', () => {
    const J = window.JUMP;
    J.world.debug.on = true;
    J.goToStation(6);
    J.advance(240);
  });
  // Menus are driven with real key presses, one per step.
  await page.evaluate(() => {
    window.KEY = code => {
      window.JUMP.input.press(code);
      window.JUMP.advance(1);
      window.JUMP.input.down.delete(code);
      window.JUMP.advance(1);
    };
  });
  await shot('ui-pause-menu', () => {
    window.JUMP.world.debug.on = false;
    window.KEY('Escape');
  });
  await shot('ui-station-menu', () => {
    window.KEY('KeyS');
    window.KEY('KeyS');
    window.KEY('Enter');
    window.KEY('KeyS');
    window.KEY('KeyS');
  });
  await shot('ui-station-toast', () => {
    window.KEY('Enter');
    window.JUMP.advance(30);
  });
}

writeFileSync(join(OUT, 'capture-log.json'), JSON.stringify({
  url: `${BASE}?level=test${EXTRA}`,
  viewport: `${VW}x${VH} (pixel scale ${await page.evaluate(() => window.JUMP.screen.scale)})`,
  scenarioModule: ALT || './scenarios.js',
  input: 'SCRIPTED (generator scripts pressing real game keys and pointing the real mouse); not human gameplay',
  method: 'manual stepping: 2 fixed steps (1/120 s) per frame, encoded at 60 fps',
  realtimeFrameRateSample: fps,
  consoleErrors,
  scenarios: results,
  screenshots: shots,
}, null, 1));
console.log(`real-time RAF sample: ${fps.fps.toFixed(1)} fps over ${fps.seconds.toFixed(1)} s`);
console.log(`console errors/warnings: ${consoleErrors.length}`);
for (const e of consoleErrors) console.log('  ' + e);
await browser.close();
console.log(readdirSync(OUT).join('\n'));
