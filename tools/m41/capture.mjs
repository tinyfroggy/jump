// M4.1 review videos rendered by the real game in headless Chromium: the hero reel, the title
// scene, and depth in motion.
//
//   PLAYWRIGHT_CORE=... JUMP_URL=http://127.0.0.1:8082/ node tools/m41/capture.mjs <outDir> [clip ...]
//   clips: hero  title  depth
//
// Time is virtual: performance.now() and requestAnimationFrame are replaced (init script) by a clock
// the driver advances 1/30 s per video frame. The game's own frame loop then runs once and the frame
// is saved. Playback is therefore real speed however slow the capture machine is.
//  - hero:  scripted keyboard input in the Training Room. A 160x90 window around the hero, cut from
//           the 480x270 view, scaled x6 (nearest). It runs twice, once with the M4 hero (?hero=m4),
//           and the two are stacked side by side (M4 left, M4.1 right). Same input, same frames.
//  - title: the home scene on a fresh profile with menu cursor moves, then the same with Reduce Motion.
//  - depth: no input, a scripted camera pan through rooms (presentation only: the camera is set
//           directly, the simulation steps 4 x 1/120 s per frame). Then the same pans with parallax off.
// Every encoded frame carries a label that says what drove it. None of this is human play.
import { mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8082/';
const args = process.argv.slice(2);
const OUT = resolve(args[0] || 'reports/m4.1-artistic-excellence/media/clips');
const want = args.slice(1).length ? args.slice(1) : ['hero', 'title', 'depth'];
const FPS = 30;
const TMP = join(tmpdir(), `m41-cap-${process.pid}`);
mkdirSync(OUT, { recursive: true }); mkdirSync(TMP, { recursive: true });

const CLOCK = () => {
  let t = 1000;
  const cbs = [];
  Object.defineProperty(performance, 'now', { value: () => t, configurable: true });
  window.requestAnimationFrame = cb => { cbs.push(cb); return cbs.length; };
  window.__vt = { tick(ms) { t += ms; for (const cb of cbs.splice(0)) cb(t); } };
};
let textN = 0;
const textFile = s => { const f = join(TMP, `t${textN++}.txt`); writeFileSync(f, s); return f; };
const draw = (s, pos, size) => `drawtext=textfile='${textFile(s)}':fontcolor=white@0.9:fontsize=${size}:box=1:boxcolor=black@0.6:boxborderw=8:${pos}`;
const ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-an', '-movflags', '+faststart'];
const png = url => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
const index = [];

async function context(browser, { w = 1440, h = 810, settings } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(CLOCK);
  if (settings) await ctx.addInitScript(v => localStorage.setItem('jump.settings.v1', JSON.stringify({ v: 1, values: JSON.parse(v) })), JSON.stringify(settings));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  return { ctx, page, errors };
}
function frames(name) { const d = join(TMP, name); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); let n = 0; return { dir: d, save: b => writeFileSync(join(d, `f${String(n++).padStart(6, '0')}.png`), b), count: () => n }; }
function encode(dir, vf, out) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(dir, 'f%06d.png'), '-vf', vf, ...ENC, out]);
}
const dur = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim();

// --- hero ---------------------------------------------------------------------------------------
const CW = 160, CH = 90, CS = 6;
async function heroRun(browser, q) {
  const { ctx, page, errors } = await context(browser, { w: 960, h: 540 });
  await page.goto(BASE + '?level=test' + q);
  await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.level && window.__vt);
  await page.evaluate(() => { window.JUMP.noHud = true; });
  const F = frames('hero' + q.replace(/\W/g, ''));
  // Crop window centred on the hero (eased), cut from the native 480x270 view.
  const grab = async () => F.save(png(await page.evaluate(([CW, CH, CS]) => {
    window.__vt.tick(1000 / 30);
    const J = window.JUMP, p = J.world.player, cam = J.world.cam, v = J.screen.view;
    const tx = p.x + p.w / 2 - cam.x - CW / 2, ty = p.y + p.h - cam.y - CH * 0.62;
    const c = window.__crop || (window.__crop = { x: tx, y: ty });
    c.x += (tx - c.x) * 0.25; c.y += (ty - c.y) * 0.25;
    const x = Math.round(Math.max(0, Math.min(v.width - CW, c.x))), y = Math.round(Math.max(0, Math.min(v.height - CH, c.y)));
    const o = document.createElement('canvas'); o.width = CW * CS; o.height = CH * CS;
    const g = o.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(v, x, y, CW, CH, 0, 0, CW * CS, CH * CS);
    return o.toDataURL('image/png');
  }, [CW, CH, CS])));
  const wait = async s => { for (let i = 0, n = Math.round(s * FPS); i < n; i++) await grab(); };
  const K = page.keyboard;
  const tap = async (k, after = 0.25) => { await K.down(k); await grab(); await grab(); await K.up(k); await wait(after); };
  const hold = async (keys, s) => { for (const k of keys) await K.down(k); await wait(s); for (const k of keys) await K.up(k); };
  // Script: idle, run, jump, air jump, land, sword, switch and fire, dash, run back, idle.
  await wait(1.2);
  await hold(['KeyD'], 1.2);
  await K.down('KeyD'); await tap('Space', 0.35); await tap('Space', 0.6); await K.up('KeyD');
  await wait(0.5);
  await tap('KeyF', 0.45); await tap('KeyF', 0.6);
  await tap('KeyE', 0.4); await tap('KeyF', 0.6);
  await tap('KeyE', 0.4); await tap('KeyF', 0.6);
  await K.down('KeyA'); await wait(0.5); await tap('ShiftLeft', 0.5); await K.up('KeyA');
  await wait(0.4);
  await K.down('KeyA'); await tap('Space', 0.7); await K.up('KeyA');
  await hold(['KeyD'], 0.8);
  await wait(1.2);
  if (errors.length) throw new Error('hero: page errors: ' + errors.join('; '));
  await ctx.close();
  return F;
}
async function hero(browser) {
  const a = await heroRun(browser, '&hero=m4'), b = await heroRun(browser, '');
  const out = join(OUT, 'hero-reel.mp4');
  const L = 'SCRIPTED INPUT - not human play';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(a.dir, 'f%06d.png'), '-framerate', String(FPS), '-i', join(b.dir, 'f%06d.png'),
    '-filter_complex', `[0:v]${draw('M4 hero', 'x=16:y=14', 24)}[l];[1:v]${draw('M4.1 hero', 'x=16:y=14', 24)}[r];[l][r]hstack=inputs=2,pad=iw+8:ih:4:0:color=black,${draw(L, 'x=w-tw-16:y=h-th-14', 18)}`,
    ...ENC, out]);
  index.push({ file: 'clips/hero-reel.mp4', what: 'Hero reel: M4 hero (left) and M4.1 hero (right), same scripted input in the Training Room: idle, run, jump, air jump, sword, weapon switch and fire, dash. 160x90 game pixels around the hero at x6', seconds: dur(out), input: 'scripted keyboard (Playwright), virtual 30 fps clock' });
}

// --- title --------------------------------------------------------------------------------------
async function titleRun(browser, settings, name, script) {
  const { ctx, page, errors } = await context(browser, { settings });
  await page.goto(BASE);
  await page.waitForFunction(() => window.JUMP && window.JUMP.menu && window.JUMP.menu.open && window.__vt);
  const F = frames(name);
  const grab = async () => F.save(png(await page.evaluate(() => { window.__vt.tick(1000 / 30); return document.querySelector('canvas').toDataURL('image/png'); })));
  const wait = async s => { for (let i = 0, n = Math.round(s * FPS); i < n; i++) await grab(); };
  const tap = async (k, after) => { await page.keyboard.down(k); await grab(); await grab(); await page.keyboard.up(k); await wait(after); };
  await script(wait, tap);
  if (errors.length) throw new Error(name + ': page errors: ' + errors.join('; '));
  await ctx.close();
  return F;
}
async function title(browser) {
  const L = 'SCRIPTED INPUT - not human play';
  const a = await titleRun(browser, null, 'title', async (wait, tap) => {
    await wait(5); for (let i = 0; i < 3; i++) await tap('ArrowDown', 0.7); for (let i = 0; i < 3; i++) await tap('ArrowUp', 0.5); await wait(3);
  });
  encode(a.dir, draw(L, 'x=w-tw-16:y=h-th-14', 18), join(OUT, 'title-scene.mp4'));
  index.push({ file: 'clips/title-scene.mp4', what: 'Title scene on a fresh profile (no save): the hero on the forge overlook, steam and machinery; the cursor moves down three rows and back', seconds: dur(join(OUT, 'title-scene.mp4')), input: 'scripted keyboard (Playwright), virtual 30 fps clock' });
  const b = await titleRun(browser, { reduceMotion: true }, 'title-rm', async wait => { await wait(6); });
  encode(b.dir, [draw('Reduce Motion on', 'x=16:y=14', 22), draw('NO INPUT - not human play', 'x=w-tw-16:y=h-th-14', 18)].join(','), join(OUT, 'title-reduced-motion.mp4'));
  index.push({ file: 'clips/title-reduced-motion.mp4', what: 'Title scene with Reduce Motion on (fresh profile): the machinery and the hero hold still, the ambience is slowed', seconds: dur(join(OUT, 'title-reduced-motion.mp4')), input: 'none (idle title screen)' });
}

// --- depth --------------------------------------------------------------------------------------
const PANS = [
  ['r03', 'R03 Rampart Walk: skyline, aqueduct, rampart'],
  ['r06', 'R06 Pressure Lift (vertical)'],
  ['r08', 'R08 Quench Pools: the furnace'],
  ['r09', 'R09 Anvil Hall: the hanging crucible'],
  ['r15', "R15 The Examiner's Door"],
];
async function depthRun(browser, settings, name, rooms, secs) {
  const { ctx, page, errors } = await context(browser, { settings });
  const F = frames(name), cuts = [];
  for (const [room] of rooms) {
    await page.goto(BASE + `?trial=new&room=${room}`);
    await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.level && window.__vt);
    const n = Math.round(secs * FPS);
    cuts.push(F.count());
    for (let i = 0; i < n; i++) {
      F.save(png(await page.evaluate(([i, n]) => {
        const J = window.JUMP, w = J.world;
        J.manual = true; J.noHud = true; if (w.chapter) w.chapter.banner = null;
        window.__vt.tick(1000 / 30); J.advance(4);
        const W = w.level.cols * 16, H = w.level.rows * 16;
        const u = i / (n - 1), e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); // ease in-out
        // Horizontal rooms pan left to right; tall rooms pan bottom to top.
        if (H - 270 > W - 480) { w.cam.x = Math.round((W - 480) / 2); w.cam.y = Math.round((H - 270) * (1 - e)); }
        else { w.cam.x = Math.round((W - 480) * e); w.cam.y = Math.round((H - 270) * 0.5); }
        J.renderView();
        return document.querySelector('canvas').toDataURL('image/png');
      }, [i, n])));
    }
  }
  if (errors.length) throw new Error(name + ': page errors: ' + errors.join('; '));
  await ctx.close();
  return { F, cuts };
}
async function depth(browser) {
  const L = 'SCRIPTED CAMERA PAN - no input, not gameplay';
  const secs = 5;
  for (const [settings, name, file, tag] of [[null, 'depth', 'depth-in-motion.mp4', 'parallax full'], [{ parallax: 'off' }, 'depth-off', 'depth-parallax-off.mp4', 'parallax OFF']]) {
    const rooms = settings ? PANS.filter(([r]) => r === 'r03' || r === 'r06' || r === 'r09') : PANS;
    const { F } = await depthRun(browser, settings, name, rooms, secs);
    const caps = rooms.map(([, t], k) => draw(`${t} (${tag})`, `x=16:y=14:enable='between(t,${k * secs},${(k + 1) * secs - 0.01})'`, 22));
    encode(F.dir, [...caps, draw(L, 'x=w-tw-16:y=h-th-14', 18)].join(','), join(OUT, file));
    index.push({ file: `clips/${file}`, what: `Depth in motion (${tag}): ${rooms.map(r => r[0].toUpperCase()).join(', ')}, a ${secs} s camera pan each`, seconds: dur(join(OUT, file)), input: 'none: camera set directly per frame, simulation stepped 4 x 1/120 s per frame' });
  }
}

const CLIPS = { hero, title, depth };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
for (const c of want) { const t0 = Date.now(); await CLIPS[c](browser); console.log(`${c} done in ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
await browser.close();
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ clips: index }, null, 1) + '\n');
rmSync(TMP, { recursive: true, force: true });
