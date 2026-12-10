// Side-by-side camera comparison videos (M2 phase 5). SCRIPTED INPUT, not human gameplay.
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/capture/camera-compare.mjs [outDir] [scenarioId...]
//
// Each scenario from tools/capture/scenarios.js is replayed in the real game once per camera mode
// (A-E) with identical scripted keyboard/mouse input. Every video frame advances exactly 2 fixed
// steps (1/60 s). The native-resolution world view (no HUD) is captured per mode and the five
// runs are tiled into one 3x2 video with ffmpeg (nearest-neighbour scaling to 768x432 panels; the
// non-integer factor for D's 480x270 view exists only in the video, not in the game).
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const args = process.argv.slice(2);
const OUT = resolve(args[0] || 'reports/m2-game-feel/media');
const IDS = args.length > 1 ? args.slice(1) : ['02-ground-to-air-dash', '06-pistol-vs-sniper', '08-mg-controlled-fall', '11-combined', '12-camera-rooms'];
const MODES = ['A', 'B', 'C', 'D', 'E'];
const NAMES = { A: 'A baseline (M1)', B: 'B deadzone + smooth', C: 'C travel look-ahead', D: 'D look-ahead + wide 480x270', E: 'E fixed rooms (K only)' };
const TAIL = 30;
const FONT = '/usr/share/fonts/TTF/DejaVuSansMono-Bold.ttf';

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`${BASE}?level=test`);
await page.waitForFunction(() => window.JUMP && window.JUMP.world);
await page.evaluate(async () => { await import('/tools/capture/browser-driver.js'); });

const log = [];
for (const id of IDS) {
  const tmp = join(OUT, '.cam', id);
  const counts = {};
  for (const mode of MODES) {
    const dir = join(tmp, mode);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    await page.evaluate(m => { window.JUMP.setCameraMode(m); }, mode);
    await page.evaluate(sid => window.CAP.start(sid), id);
    let n = 0, tail = 0;
    while (tail < TAIL && n < 60 * 40) {
      const f = await page.evaluate(() => window.CAP.viewFrame());
      writeFileSync(join(dir, `f${String(n).padStart(5, '0')}.png`), Buffer.from(f.png.split(',')[1], 'base64'));
      n++;
      if (f.done) tail++;
    }
    const res = await page.evaluate(() => window.CAP.result());
    await page.evaluate(() => window.CAP.idle());
    counts[mode] = { frames: n, events: res.events };
  }
  await page.evaluate(() => window.JUMP.setCameraMode('A'));
  // 3x2 grid: A B C / D E label.
  const inputs = [], filters = [];
  MODES.forEach((m, i) => {
    inputs.push('-framerate', '60', '-i', join(tmp, m, 'f%05d.png'));
    filters.push(`[${i}:v]scale=768:432:flags=neighbor,drawtext=fontfile=${FONT}:text='${NAMES[m]}':x=8:y=8:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=4[v${i}]`);
  });
  inputs.push('-f', 'lavfi', '-i', 'color=c=0x0d0a12:s=768x432:r=60');
  filters.push(`[5:v]drawtext=fontfile=${FONT}:text='SCRIPTED INPUT':x=24:y=40:fontsize=28:fontcolor=0xff6a6a,` +
    `drawtext=fontfile=${FONT}:text='not human gameplay':x=24:y=80:fontsize=22:fontcolor=white,` +
    `drawtext=fontfile=${FONT}:text='${id}':x=24:y=140:fontsize=22:fontcolor=0x7fe8ff,` +
    `drawtext=fontfile=${FONT}:text='same inputs in every panel':x=24:y=180:fontsize=20:fontcolor=white,` +
    `drawtext=fontfile=${FONT}:text='world view only (HUD hidden)':x=24:y=210:fontsize=20:fontcolor=white[v5]`);
  filters.push('[v0][v1][v2][v3][v4][v5]xstack=inputs=6:layout=0_0|w0_0|w0+w1_0|0_h0|w0_h0|w0+w1_h0:shortest=0[out]');
  const mp4 = join(OUT, `camera-${id}.mp4`);
  const longest = Math.max(...MODES.map(m => counts[m].frames));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]',
    '-frames:v', String(longest), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-r', '60', mp4]);
  // A still from the middle of the clip.
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String((longest / 2 / 60).toFixed(2)), '-i', mp4, '-frames:v', '1', join(OUT, `camera-${id}.png`)]);
  rmSync(tmp, { recursive: true, force: true });
  log.push({ id, frames: Object.fromEntries(MODES.map(m => [m, counts[m].frames])), events: counts.A.events });
  console.log(`${id}: ${MODES.map(m => `${m} ${counts[m].frames}`).join(', ')} frames`);
}
rmSync(join(OUT, '.cam'), { recursive: true, force: true });
writeFileSync(join(OUT, 'camera-capture-log.json'), JSON.stringify({
  note: 'SCRIPTED INPUT recordings (not human gameplay). Identical inputs per mode; 2 fixed steps per frame, 60 fps.',
  url: `${BASE}?level=test`, modes: NAMES, scenarios: log, pageErrors: errors,
}, null, 1));
await browser.close();
console.log(`page errors: ${errors.length}`);
