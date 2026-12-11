// M4.1 quick room shots: native 480x270 views across a room's camera span (and a stitched map).
//   PLAYWRIGHT_CORE=... node tools/m41/shot.mjs <outDir> <room[:variant]>... [--url U] [--map] [--spans N] [--hero m4]
// Each shot sets the camera directly and redraws without stepping (presentation only). The player
// stands at the room's spawn.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const args = process.argv.slice(2);
const opt = (k, d) => args.includes(k) ? args[args.indexOf(k) + 1] : d;
const OUT = resolve(args[0]); mkdirSync(OUT, { recursive: true });
const BASE = opt('--url', 'http://127.0.0.1:8082/');
const spans = +opt('--spans', 3), doMap = args.includes('--map'), extra = opt('--q', ''), boss = opt('--boss', '');
// --boss 2|3|done: arena phase state for the phase-specific scene overlays (presentation only).
const FLAGS = new Set(['--map', '--nohud', '--page']);
const rooms = [];
for (let i = 1; i < args.length; i++) { if (FLAGS.has(args[i])) continue; if (args[i].startsWith('--')) { i++; continue; } rooms.push(args[i]); }
// explicit cameras: --cam X,Y (repeatable); replaces the span grid
const cams = args.flatMap((a, i) => a === '--cam' ? [args[i + 1].split(',').map(Number)] : []);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
// --vp WxH: browser viewport (720p / 1080p views; use with --page to capture what the window shows).
// --settings JSON: player settings for this disposable profile, e.g. '{"parallax":"off","highContrast":true}'.
const [VW, VH] = opt('--vp', '960x540').split('x').map(Number), pageShot = args.includes('--page');
const settingsJson = opt('--settings', '');
const page = await browser.newPage({ viewport: { width: VW, height: VH } });
if (settingsJson) await page.addInitScript(v => localStorage.setItem('jump.settings.v1', JSON.stringify({ v: 1, values: JSON.parse(v) })), settingsJson);
const tag = opt('--tag', '');
page.on('pageerror', e => console.log('PAGE ERROR', e.message));
for (const spec of rooms) {
  const [room, variant] = spec.split(':');
  const q = room === 'tutorial' || room === 'test' ? `?level=${room}` : `?trial=new&room=${room}`;
  await page.goto(BASE + q + (variant ? `&scene=${variant}` : '') + extra);
  await page.evaluate((nh) => { localStorage.removeItem('jump.trial.v1'); window.__noHud = nh; }, args.includes('--nohud'));
  await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.level);
  const shots = await page.evaluate(async ({ spans, doMap, cams, boss }) => {
    const J = window.JUMP, w = J.world; J.manual = true; J.advance(2);
    const B = w.chapter && w.chapter.boss;
    if (boss && B) { if (boss === 'done') B.defeated = true; else B.phase = +boss; }
    if (boss && !B) console.log('no boss state in this room');
    if (w.chapter) w.chapter.banner = null; // capture page only: no room/zone banner over the view
    J.noHud = !!window.__noHud;
    const lv = w.level, W = lv.cols * 16, H = lv.rows * 16, out = [];
    const grab = () => document.querySelector('canvas').toDataURL('image/png');
    const xs = [], ys = [];
    for (let i = 0; i < spans; i++) xs.push(Math.round((W - 480) * (spans === 1 ? 0.5 : i / (spans - 1))));
    for (let i = 0; i < Math.max(1, Math.min(spans, Math.ceil((H - 270) / 135) + 1)); i++) ys.push(Math.round((H - 270) * (ys.length ? 1 : 0) * 0 + (H - 270) * (i / Math.max(1, Math.min(spans, Math.ceil((H - 270) / 135) + 1) - 1 || 1))));
    J.menu.open = false;
    const list = cams.length ? cams.map(([x, y]) => [Math.max(0, Math.min(W - 480, x)), Math.max(0, Math.min(H - 270, y))]) : [...new Set(ys)].flatMap(y => xs.map(x => [x, y]));
    for (const [x, y] of list) { w.cam.x = x; w.cam.y = y; J.renderView(); out.push({ name: `x${x}-y${y}`, url: grab(), cam: [x, y] }); }
    if (doMap) {
      // Stitched overview at native scale (each tile drawn with its own camera).
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      const src = J.screen.view || J.screen.low || null;
      for (let y = 0; y < H; y += 270) for (let x = 0; x < W; x += 480) {
        w.cam.x = Math.min(x, W - 480); w.cam.y = Math.min(y, H - 270); J.renderView();
        const cv = document.querySelector('canvas');
        g.drawImage(cv, 0, 0, cv.width, cv.height, w.cam.x, w.cam.y, 480, 270);
      }
      out.push({ name: 'map', url: c.toDataURL('image/png') });
    }
    return out;
  }, { spans, doMap, cams, boss });
  for (const s of shots) {
    const file = join(OUT, `${room}${variant ? '-' + variant : ''}${boss ? '-p' + boss : ''}${tag ? '-' + tag : ''}-${s.name}.png`);
    if (pageShot && s.cam) {
      await page.evaluate(([x, y]) => { const J = window.JUMP; J.world.cam.x = x; J.world.cam.y = y; J.renderView(); }, s.cam);
      await page.screenshot({ path: file });
    } else writeFileSync(file, Buffer.from(s.url.split(',')[1], 'base64'));
  }
  console.log(spec, shots.length, 'shots');
}
await browser.close();
