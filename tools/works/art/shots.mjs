// MV-04 art preview: what the real game draws for a room, for artists and reviewers.
//
//   PORT=8081 node tools/serve.mjs &
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/art/shots.mjs A1,A2 [--out DIR]
//       [--hud] [--steps 60] [--t 3.5] [--whole-only] [--cells-only]
//
// For each room (developer room entry, hero at the room's spawn / first entry, foes live):
//   <out>/<ID>/cell-<gx>-<gy>.png      native 480x270 view of every camera cell (world only: no HUD
//                                      unless --hud, then a 1440x810 screenshot with the HUD)
//   <out>/<ID>/cell-<gx>-<gy>@3x.png   the same, nearest-neighbour x3
//   <out>/<ID>/whole.png               the room stitched at native scale from camera windows (each
//                                      window keeps its own parallax: seams between windows are
//                                      expected and are not a defect of the art)
//   <out>/<ID>/whole-hero.png          ... with the hero standing at the spawn, for scale
// Default out: dist/mv04/shots. Nothing is written to the game's storage beyond a dev run.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, openPage, ready, BASE, ROOT } from '../browser-kit.mjs';
import { RECTS, CW, CH, roomBox } from '../../../js/works/world/layout.js';
import { ROOM_ORDER } from '../../../js/works/rooms.js';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const valued = new Set(['out', 'steps', 't']);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1].slice(2))));
const rooms = pos.length ? pos.join(',').split(',').filter(Boolean) : ROOM_ORDER;
const OUT = resolve(opt('out') || join(ROOT, 'dist/mv04/shots'));
// Simulation time at the shot: --t, else the steps advanced (never the page's load time, which varies).
const HUD = !!opt('hud'), STEPS = +opt('steps') || 60, AT = opt('t') ? +opt('t') : STEPS / 120;

function cellsOf(id) {
  const box = roomBox(id), cells = [];
  for (const [rx, ry, rw, rh] of RECTS[id]) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) cells.push({ cx: (x - box.x) * CW, cy: (y - box.y) * CH, gx: x - box.x, gy: y - box.y });
  return cells;
}

const browser = await (await chromium()).launch();
// Seeded Math.random (the game's particles and some foes draw from it): identical runs give
// identical pixels, so before/after comparisons show only real changes. It is reseeded as each room
// is entered, so a shot never depends on how many real-time frames ran while the page loaded.
function seedInit() { window.__reseed = () => { let s = 0x9e3779b9; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }; window.__reseed(); }
const P = await openPage(browser, { viewport: { width: 1440, height: 810 }, legacy: {}, init: [seedInit] });
const { page } = P;
await page.goto(`${BASE}?works=new&noscene&room=${rooms[0]}`);
await ready(page, 'window.JUMP.world.works');
await page.evaluate(() => { window.JUMP.manual = true; window.JUMP.noHud = true; });

const png = async (js) => {
  const url = await page.evaluate(js);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
};
// Native view (480x270) and the x3 enlargement, straight from the game's low-res canvas.
const nativePair = () => png(`(() => { const v = window.JUMP.screen.view; return v.toDataURL('image/png'); })()`);
const x3 = () => png(`(() => { const v = window.JUMP.screen.view, c = document.createElement('canvas'); c.width = v.width * 3; c.height = v.height * 3; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(v, 0, 0, c.width, c.height); return c.toDataURL('image/png'); })()`);

// One retry per room (a transient page error reloads the page first).
for (const id of rooms) {
  try { await shoot(id); } catch (err) {
    console.log(`${id}: ${err.message.split('\n')[0]}; reloading and retrying once`);
    await page.goto(`${BASE}?works=new&noscene&room=${id}`);
    await ready(page, 'window.JUMP.world.works');
    await page.evaluate(() => { window.JUMP.manual = true; window.JUMP.noHud = true; });
    await shoot(id);
  }
}

async function shoot(id) {
  const dir = join(OUT, id);
  mkdirSync(dir, { recursive: true });
  await page.evaluate(({ id, steps, at, hud }) => {
    const J = window.JUMP;
    J.noHud = !hud;
    window.__reseed();
    J.works.enter(id);
    J.advance(steps);
    if (at != null) J.world.t = at;
    J.world.works.banner = null;
  }, { id, steps: STEPS, at: AT, hud: HUD });
  const cells = cellsOf(id);
  const dims = await page.evaluate(() => ({ w: window.JUMP.world.level.width, h: window.JUMP.world.level.height, vw: window.JUMP.screen.view.width, vh: window.JUMP.screen.view.height }));
  const frame = async (x, y) => page.evaluate(({ x, y }) => {
    const J = window.JUMP, w = J.world, L = w.level, vw = J.screen.view.width, vh = J.screen.view.height;
    w.cam.x = Math.max(0, Math.min(L.width - vw, x));
    w.cam.y = Math.max(0, Math.min(L.height - vh, y));
    J.renderView();
    return { x: w.cam.x, y: w.cam.y };
  }, { x, y });
  if (!opt('whole-only')) {
    for (const c of cells) {
      await frame(c.cx * 16 + (480 - dims.vw) / 2, c.cy * 16 + (272 - dims.vh) / 2);
      const name = `cell-${c.gx}-${c.gy}`;
      if (HUD) writeFileSync(join(dir, `${name}-hud.png`), await page.screenshot());
      writeFileSync(join(dir, `${name}.png`), await nativePair());
      writeFileSync(join(dir, `${name}@3x.png`), await x3());
    }
  }
  if (!opt('cells-only')) {
    // Stitch: camera windows of the view size, pasted at their world position.
    for (const [hero, file] of [[false, 'whole.png'], [true, 'whole-hero.png']]) {
      await page.evaluate(({ w, h, hero }) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        window.__stitch = c;
        window.__hero = hero;
      }, { w: dims.w, h: dims.h, hero });
      for (let y = 0; y < dims.h; y += dims.vh) for (let x = 0; x < dims.w; x += dims.vw) {
        await page.evaluate(({ x, y }) => {
          const J = window.JUMP, w = J.world, L = w.level, vw = J.screen.view.width, vh = J.screen.view.height;
          const p = w.player, keep = { x: p.x, y: p.y };
          if (!window.__hero) { p.x = -999; p.y = -999; }
          w.cam.x = Math.max(0, Math.min(L.width - vw, x));
          w.cam.y = Math.max(0, Math.min(L.height - vh, y));
          J.renderView();
          p.x = keep.x; p.y = keep.y;
          window.__stitch.getContext('2d').drawImage(J.screen.view, w.cam.x, w.cam.y);
        }, { x, y });
      }
      writeFileSync(join(dir, file), await png(`window.__stitch.toDataURL('image/png')`));
    }
  }
  console.log(`${id}: ${cells.length} cells, ${dims.w}x${dims.h} -> ${dir}`);
}
if (P.errors.length) { console.error('PAGE ERRORS:\n' + P.errors.join('\n')); process.exitCode = 1; }
await browser.close();
