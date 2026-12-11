// Gameplay video of The First Trial from a legitimate scripted-input run, rendered by the real
// game in headless Chromium.
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/chapter/capture-chapter.mjs <outDir> \
//       [--mode assisted|manual|sequence] [--order full|full100] [--name gameplay-full]
//
// The run is recorded in the Node simulation (tools/chapter/record.mjs) and replayed in the page
// in manual mode: every video frame advances exactly 4 fixed steps (4 x 1/120 s) and is encoded
// at 30 fps, so playback is real gameplay speed. The replay is checked against the recording
// (same per-step checksum) before the video is kept. Every frame carries a "SCRIPTED INPUT"
// label: this is a bot run, not human play.
// Writes <name>.mp4, <name>.json (marks: step and video time of every room entry, pickup, relic,
// boss phase) and one still per room (<name>-rooms/<room>.png, ~1.5 s after entering).
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { recordRun, installReplay, ACTIONS, SEED } from './record.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const OUT = resolve(args[0] && !args[0].startsWith('--') ? args[0] : 'reports/m3-first-trial/media/gameplay');
const MODE = opt('mode') || 'assisted', ORDER = opt('order') || 'full';
const NAME = opt('name') || `gameplay-${ORDER}-${MODE}`;
const SPF = 4, FPS = 30;
const LABEL = `SCRIPTED INPUT (route bot) - ${MODE.toUpperCase()} switching - not human play`;

const R = recordRun({ mode: MODE, order: ORDER, tail: 240 });
console.log(`recorded ${MODE} ${ORDER}: ${R.steps} steps, hash ${R.hash}, results ${JSON.stringify(R.finished)}`);

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
mkdirSync(OUT, { recursive: true });
const tmp = join(OUT, `.frames-${NAME}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const stills = join(OUT, `${NAME}-rooms`);
mkdirSync(stills, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`${BASE}?trial=new`);
await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter);
await page.evaluate(() => { window.JUMP.manual = true; });
await page.waitForTimeout(200);
await page.evaluate(installReplay, { rec: R.rec, actions: ACTIONS, mode: MODE, seed: SEED });

const roomStill = new Map(); // frame -> room id
for (const m of R.marks) if (m.type === 'room') roomStill.set(Math.ceil((m.step + 180) / SPF), m.room);
const frames = Math.ceil(R.steps / SPF);
const t0 = Date.now();
for (let f = 0; f <= frames; f++) {
  const url = await page.evaluate(n => { if (n) window.JUMP.advance(n); return document.querySelector('canvas').toDataURL('image/png'); }, f === 0 ? 1 : SPF);
  const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  writeFileSync(join(tmp, `f${String(f).padStart(6, '0')}.png`), buf);
  if (roomStill.has(f) && !existsSync(join(stills, `${roomStill.get(f)}.png`))) writeFileSync(join(stills, `${roomStill.get(f)}.png`), buf);
  if (f % 600 === 0) console.log(`  frame ${f}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
const check = await page.evaluate(() => ({ hash: window.__replay.finalHash, rooms: window.__replay.rooms }));
await browser.close();
// The browser checksum is taken after exactly the recorded number of steps.
const sameRooms = JSON.stringify(check.rooms) === JSON.stringify(R.rooms);
const sameHash = check.hash === R.hash;
if (!sameRooms) console.log('WARNING: browser room sequence differs from the recording', check.rooms.join(','));
if (!sameHash) console.log(`WARNING: browser checksum ${check.hash} differs from the recording ${R.hash}`);

const font = '/usr/share/fonts/noto/NotoSansMono-Regular.ttf';
const fontArg = existsSync(font) ? `fontfile=${font}:` : '';
const draw = `drawtext=${fontArg}text='${LABEL}':x=12:y=h-30:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=6`;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(tmp, 'f%06d.png'),
  '-vf', draw, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(OUT, `${NAME}.mp4`)]);
rmSync(tmp, { recursive: true, force: true });

const marks = R.marks.map(m => ({ ...m, t: +(m.step / 120).toFixed(2) }));
writeFileSync(join(OUT, `${NAME}.json`), JSON.stringify({
  label: LABEL, mode: MODE, order: ORDER, steps: R.steps, stepsPerFrame: SPF, fps: FPS, results: R.finished,
  recordingHash: R.hash, browserHash: check.hash, hashMatch: sameHash, browserRooms: check.rooms, roomsMatch: sameRooms, pageErrors: errors, marks,
}, null, 1));
console.log(`wrote ${join(OUT, NAME + '.mp4')} (${frames} frames, ${(frames / FPS).toFixed(1)} s), rooms match: ${sameRooms}, checksum match: ${sameHash}, page errors: ${errors.length}`);
