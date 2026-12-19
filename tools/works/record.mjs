// Gameplay clips of The Unending Works from legitimate scripted-input runs, rendered by the real
// game in headless Chromium.
//
//   PORT=8080 node tools/serve.mjs &
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/record.mjs [clip ...] [--list]
//       [--out dist/works/clips] [--mp4] [--gif] [--jobs 2]
//   --gif also writes <clip>.gif (480 px wide, 15 fps, nearest neighbour) with the built-in GIF
//   encoder; ffmpeg is still needed for the .webm (and .mp4) video — the tool fails fast with the
//   install hint if ffmpeg is missing.
//
// Every clip (tools/works/clip-scripts.mjs) is recorded in the Node simulation (tools/works/replay.mjs:
// held / pressed actions and the aim per fixed step, seeded Math.random) and replayed in a fresh
// browser context in manual mode: every video frame advances exactly 4 fixed steps (4 x 1/120 s) and
// is encoded at 30 fps, so playback is real gameplay speed. The replay must reproduce the recording
// (same per-step position / velocity checksum, same room sequence) or the clip is marked failed.
// Every frame carries the clip title and a "SCRIPTED INPUT" label: these are bot runs, not human play.
// Writes <clip>.webm (VP9), <clip>.json (marks with step and video time, checks) and index.json.
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { recordWorks, installWorksReplay, ACTIONS } from './replay.mjs';
import { CLIPS } from './clip-scripts.mjs';
import { chromium, openPage, ready, BASE, DIST, ROOT } from './browser-kit.mjs';
import { encodeGif } from './art/gif.mjs';
import { decodePng } from './art/png.mjs';
import { guardCli } from './cli.mjs';

guardCli('record', ROOT);

const args = process.argv.slice(2);
// --flag=value reaches the spaced form (D5-14), never silently the default.
for (let i = args.length - 1; i >= 0; i--) {
  const a = args[i], eq = a.indexOf('=');
  if (eq > 0 && ['--out', '--jobs'].includes(a.slice(0, eq))) args.splice(i, 1, a.slice(0, eq), a.slice(eq + 1));
}
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
// Unknown flags are a usage error before anything is recorded (D6-3 sibling);
// positional clip names stay validated by the unknown-clip check below.
{
  const valued = new Set(['--out', '--jobs']);
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (valued.has(a)) {
      if (seen.has(a)) {
        console.error(`record: ${a} given more than once (usage: record [clip ...] [--list] [--out path] [--mp4] [--gif] [--jobs n])`);
        process.exit(2);
      }
      seen.add(a);
      i++; continue;
    }
    if (a === '--list' || a === '--mp4' || a === '--gif' || !a.startsWith('--')) continue;
    console.error(`record: unknown option "${a}" (usage: record [clip ...] [--list] [--out path] [--mp4] [--gif] [--jobs n])`);
    process.exit(2);
  }
}
if (opt('list')) { for (const [k, c] of Object.entries(CLIPS)) console.log(`${k.padEnd(18)} ${c.title}`); process.exit(0); }
// --jobs 0/-5 used to spawn no workers, record nothing and exit 0 claiming
// success; a valueless --out died later on a boolean path (D4-12).
for (const k of ['out', 'jobs']) if (opt(k) === true) {
  console.error(`record: --${k} needs a value (for example --${k} ${k === 'jobs' ? '2' : 'dist/works/clips'})`);
  process.exit(1);
}
if (opt('jobs') !== null && (!/^\d+$/.test(String(opt('jobs'))) || +opt('jobs') < 1 || +opt('jobs') > 16)) {
  console.error(`record: --jobs needs a whole number from 1 to 16 (got ${JSON.stringify(opt('jobs'))})`);
  process.exit(1);
}
const OUT = resolve(opt('out') || join(DIST, 'clips'));
const JOBS = +opt('jobs') || 2;
const MP4 = !!opt('mp4');
const GIF = !!opt('gif');
const valued = new Set(['out', 'jobs']);
const names = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1].slice(2))));
for (const n of names) if (!CLIPS[n]) throw new Error(`unknown clip ${n} (try --list)`);
const todo = names.length ? names : Object.keys(CLIPS);
// Video encoding needs ffmpeg: fail fast with a clear install line before any recording starts
// (DEVX-9), instead of dying after the clip has already been captured.
{
  const probe = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (probe.error || probe.status !== 0) {
    console.error('record: ffmpeg not found (needed for .webm/.mp4 video). Install ffmpeg first — Windows: winget install Gyan.FFmpeg; macOS: brew install ffmpeg; Linux: apt install ffmpeg — or use tools/works/art/sprite-sheet.mjs for GIF previews without ffmpeg.');
    process.exit(1);
  }
}
const SPF = 4, FPS = 30, STEP_HZ = 120;
const LABEL = 'SCRIPTED INPUT (bot) - assisted switching - not human play';
const VIEW = { width: 1280, height: 720 };
const FONT = ['/usr/share/fonts/TTF/DejaVuSansMono.ttf', '/usr/share/fonts/noto/NotoSansMono-Regular.ttf'].find(existsSync);

mkdirSync(OUT, { recursive: true });
const C = await chromium();
const browser = await C.launch({ headless: true });

// Nearest-neighbour downscale to the review width (GIF frames stay crisp, no smoothing).
function gifScale(img, targetW = 480) {
  const W = Math.min(targetW, img.width), scale = W / img.width, H = Math.max(1, Math.round(img.height * scale));
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.min(img.width - 1, Math.floor(x / scale)), sy = Math.min(img.height - 1, Math.floor(y / scale));
    const s = (sy * img.width + sx) * 4, d = (y * W + x) * 4;
    out[d] = img.data[s]; out[d + 1] = img.data[s + 1]; out[d + 2] = img.data[s + 2]; out[d + 3] = img.data[s + 3];
  }
  return { width: W, height: H, data: out };
}

async function clip(name) {
  const spec = CLIPS[name], t0 = Date.now();
  const R = recordWorks({ name, start: spec.start, script: spec.script, tail: spec.tail ?? 60 });
  console.log(`${name}: recorded ${R.steps} steps (${(R.steps / STEP_HZ).toFixed(1)} s), hash ${R.hash}, rooms ${R.rooms.join('>')}`);
  const tmp = join(OUT, `.frames-${name}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  // A fresh context per clip; no legacy keys are seeded (the replay starts its own run).
  const P = await openPage(browser, { viewport: VIEW, legacy: {} });
  const { page } = P;
  await page.goto(`${BASE}?works=new&noscene`);
  await ready(page, 'window.JUMP && window.JUMP.world && window.JUMP.world.works');
  await page.evaluate(() => { window.JUMP.manual = true; });
  await page.evaluate(installWorksReplay, { rec: R.rec, actions: ACTIONS, start: R.start, seed: R.seed, switchMode: R.switchMode });
  const frames = Math.ceil(R.steps / SPF);
  for (let f = 0; f <= frames; f++) {
    // Frame 0 runs step 0 (the replay's own start); frame f shows the state after 4f steps.
    const url = await page.evaluate(n => { window.JUMP.advance(n); return document.querySelector('canvas').toDataURL('image/png'); }, f === 0 ? 1 : SPF);
    writeFileSync(join(tmp, `f${String(f).padStart(6, '0')}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  }
  // advance() can run past the recording (the last frame); the controller fixed the hash at its end.
  const check = await page.evaluate(() => ({ hash: window.__replay.finalHash, rooms: window.__replay.rooms }));
  await P.ctx.close();
  let gifWritten = false;
  if (GIF) {
    const gifFrames = [];
    for (let f = 0; f <= frames; f += 2) {
      const img = decodePng(readFileSync(join(tmp, `f${String(f).padStart(6, '0')}.png`)));
      const small = gifScale(img, 480);
      gifFrames.push({ data: small.data, delay: 1000 / 15 });
    }
    const first = decodePng(readFileSync(join(tmp, `f${String(0).padStart(6, '0')}.png`)));
    const dims = gifScale(first, 480);
    writeFileSync(join(OUT, `${name}.gif`), encodeGif({ width: dims.width, height: dims.height, frames: gifFrames, loop: 0 }).bytes);
    gifWritten = true;
  }
  const hashMatch = check.hash === R.hash;
  const roomsMatch = JSON.stringify(check.rooms) === JSON.stringify(R.rooms);

  // Captions from text files (no drawtext escaping of titles).
  writeFileSync(join(tmp, 'title.txt'), spec.title);
  writeFileSync(join(tmp, 'label.txt'), LABEL);
  const font = FONT ? `fontfile=${FONT}:` : '';
  const box = 'fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=8';
  const vf = [
    `drawtext=${font}textfile=${join(tmp, 'title.txt')}:x=14:y=14:fontsize=20:${box}`,
    `drawtext=${font}textfile=${join(tmp, 'label.txt')}:x=14:y=h-34:fontsize=18:${box}`,
  ].join(',');
  const input = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(tmp, 'f%06d.png'), '-vf', vf];
  execFileSync('ffmpeg', [...input, '-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1', '-pix_fmt', 'yuv420p', join(OUT, `${name}.webm`)]);
  if (MP4) execFileSync('ffmpeg', [...input, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(OUT, `${name}.mp4`)]);
  rmSync(tmp, { recursive: true, force: true });

  const marks = R.marks.map(m => ({ ...m, t: +(m.step / STEP_HZ).toFixed(2) }));
  const meta = {
    clip: name, title: spec.title, label: LABEL, file: `${name}.webm`, ...(MP4 ? { mp4: `${name}.mp4` } : {}), ...(gifWritten ? { gif: `${name}.gif` } : {}),
    start: R.start, seed: R.seed, switchMode: R.switchMode, steps: R.steps, stepsPerFrame: SPF, fps: FPS,
    duration: +(frames / FPS).toFixed(2), viewport: VIEW,
    recordingHash: R.hash, browserHash: check.hash, hashMatch, rooms: R.rooms, browserRooms: check.rooms, roomsMatch,
    pageErrors: P.errors, consoleErrors: P.consoleErrors, final: R.final, marks,
  };
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify(meta, null, 1));
  const ok = hashMatch && roomsMatch && !P.errors.length;
  console.log(`${name}: ${ok ? 'OK' : 'FAIL'} ${frames} frames, ${meta.duration} s, checksum ${hashMatch ? 'match' : `MISMATCH ${check.hash}`}, rooms ${roomsMatch ? 'match' : `MISMATCH ${check.rooms.join('>')}`}, page errors ${P.errors.length} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  return { clip: name, title: spec.title, file: meta.file, ...(gifWritten ? { gif: meta.gif } : {}), duration: meta.duration, steps: R.steps, rooms: R.rooms, hashMatch, roomsMatch, pageErrors: P.errors.length, ok };
}

const results = [];
let failed = false;
const queue = [...todo];
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
  while (queue.length) {
    const n = queue.shift();
    try { results.push(await clip(n)); } catch (e) { failed = true; console.log(`${n}: FAIL ${e.message}`); results.push({ clip: n, ok: false, error: e.message }); }
  }
}));
await browser.close();

// index.json covers every clip present in the folder (merging earlier runs of other clips).
const idxPath = join(OUT, 'index.json');
let prev = [];
try { prev = JSON.parse((await import('node:fs')).readFileSync(idxPath, 'utf8')).clips || []; } catch {}
const byName = new Map(prev.map(c => [c.clip, c]));
for (const r of results) byName.set(r.clip, r);
const order = Object.keys(CLIPS);
const clips = [...byName.values()].sort((a, b) => order.indexOf(a.clip) - order.indexOf(b.clip));
writeFileSync(idxPath, JSON.stringify({ label: LABEL, generated: new Date().toISOString(), base: BASE, clips }, null, 1));
console.log(`${results.filter(r => r.ok).length}/${results.length} clips OK -> ${OUT}`);
if (failed || results.some(r => !r.ok)) process.exitCode = 1;
