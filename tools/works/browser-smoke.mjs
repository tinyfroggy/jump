// Browser smoke test of The Unending Works, driven with real key presses (and a MOCKED gamepad) in
// headless Chromium, the page as a player gets it at http://127.0.0.1:8080/ (no URL parameters for
// the main flow):
//   fresh profile -> title (New Game first, no Continue) -> New Game -> awakening scene paged with
//   Enter -> A1 walked with real keys (D, Space, Shift + mouse aim to cut the cracked wall) -> A2
//   -> pause (Esc) -> Map from the pause menu -> map key (M) -> reload: title offers Continue,
//   Continue resumes -> New Game over the save asks first (cursor on No) -> rest menu (dev entry to
//   A4, walk to the rest, S) -> mocked gamepad: A starts, stick moves, Start pauses, B resumes,
//   D-pad up opens the map.
// Fails on any page error or console error. Storage: legacy records of earlier builds are seeded
// first (sentinels) and must read back byte-identical; every localStorage write, remove and clear
// the page makes is logged and must use the 'jump-mv:' namespace (no clear at all).
//
//   PORT=8080 node tools/serve.mjs &
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/browser-smoke.mjs [--json dist/works/evidence/smoke.json]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, openPage, ready, BASE, LEGACY, out, ROOT } from './browser-kit.mjs';
import { guardCli } from './cli.mjs';

guardCli('browser-smoke', ROOT);
const args = process.argv.slice(2);
// --json=value reaches the spaced form (D5-14).
for (let i = args.length - 1; i >= 0; i--) {
  const a = args[i];
  if (a.startsWith('--json=')) args.splice(i, 1, '--json', a.slice('--json='.length));
}
// A following flag is a missing value too (D5-9): it used to become a file
// literally named like the flag, written after the whole smoke run.
if (args.includes('--json') && (!args[args.indexOf('--json') + 1] || args[args.indexOf('--json') + 1].startsWith('-'))) {
  console.error('browser-smoke: --json needs a path (for example --json dist/works/evidence/smoke.json)');
  process.exit(1);
}
// Unknown flags and stray positionals are a usage error before any browser
// launch (D6-3 sibling of perf/gallery).
let jsonSeen = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--json') {
    if (jsonSeen) {
      console.error('browser-smoke: --json given more than once (usage: browser-smoke [--json path])');
      process.exit(2);
    }
    jsonSeen = true;
    i++; continue;
  }
  console.error(`browser-smoke: unknown option "${a}" (usage: browser-smoke [--json path])`);
  process.exit(2);
}
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : join(out('evidence'), 'smoke.json');
const checks = [], pages = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : ''}`); };

const Chromium = await chromium();
const browser = await Chromium.launch({ headless: true });

const st = page => page.evaluate(() => {
  const J = window.JUMP, w = J && J.world, r = w && w.works, p = w && w.player;
  return {
    menuOpen: !!(J && J.menu && J.menu.open), screen: J && J.menu && J.menu.screen, cursor: J && J.menu && J.menu.cursor,
    root: J && J.menu && J.menu.root, labels: J && J.menuLabels ? J.menuLabels() : [],
    works: !!r, room: r && r.roomId, ui: r && r.ui && r.ui.kind, uiId: r && r.ui && r.ui.id,
    fade: r && r.fade && r.fade.kind, dev: !!(r && r.dev), hp: r && r.hp,
    x: p && +((p.x + p.w / 2) / 16).toFixed(2), y: p && +((p.y + p.h) / 16).toFixed(2), grounded: p && p.grounded,
  };
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Poll the page state until a predicate holds (bounded), instead of a fixed sleep: the title
// and menu become interactive a variable time after a reload on a loaded machine (GAMEPLAY-3).
async function waitState(page, pred, timeout = 8000, gap = 40) {
  const end = Date.now() + timeout;
  let s = await st(page);
  while (!pred(s) && Date.now() < end) { await sleep(gap); s = await st(page); }
  return s;
}
// Press a key and poll until the page reaches the expected state, retrying the press if the
// first one arrived before the menu or scene was ready.
async function pressUntil(page, keyName, pred, { attempts = 5, gap = 120, timeout = 4000 } = {}) {
  for (let i = 0; i < attempts; i++) {
    await page.keyboard.press(keyName);
    const s = await waitState(page, pred, timeout);
    if (pred(s)) return s;
  }
  return st(page);
}
const key = async (page, k, n = 1, gap = 110) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await sleep(gap); } };
const pick = async (page, label) => {
  const { labels, cursor } = await page.evaluate(() => ({ labels: window.JUMP.menuLabels(), cursor: window.JUMP.menu.cursor }));
  const i = labels.indexOf(label);
  if (i < 0) { check(`menu offers "${label}"`, false, labels.join(', ')); return false; }
  const n = labels.length, down = (i - cursor + n) % n;
  if (down <= n - down) await key(page, 'ArrowDown', down); else await key(page, 'ArrowUp', n - down);
  return true;
};
// Mouse to a point in the world (px), through the page's own camera and canvas rectangle.
const mouseAtWorld = async (page, dx, dy) => {
  const pt = await page.evaluate(([dx, dy]) => {
    const J = window.JUMP, w = J.world, p = w.player, c = document.querySelector('canvas').getBoundingClientRect(), v = J.screen.view;
    const sx = (p.x + p.w / 2 + dx - w.cam.x) / v.width, sy = (p.y + 6 + dy - w.cam.y) / v.height;
    return { x: c.left + sx * c.width, y: c.top + sy * c.height };
  }, [dx, dy]);
  await page.mouse.move(pt.x, pt.y, { steps: 4 });
};

// Real-time closed loop: hold D, jump when blocked (double jump at the apex), sword-dash at the
// cracked wall with the mouse to the right. Real key events only; the page is read for feedback.
async function walkA1toA2(page) {
  const K = page.keyboard;
  await K.down('KeyD');
  let state = 'walk', t0 = 0, lastX = null, stuckSince = null, swings = 0;
  const start = Date.now();
  while (Date.now() - start < 25000) {
    const s = await page.evaluate(() => {
      const w = window.JUMP.world, p = w.player;
      return { room: w.works.roomId, c: (p.x + p.w / 2) / 16, x: p.x, vy: p.vy, g: p.grounded, wall: w.level.cracked.some(x => !x.broken), cd: w.sword.cooldown, fade: !!w.works.fade };
    });
    if (s.room !== 'A1') break;
    const now = Date.now();
    if (lastX !== null && Math.abs(s.x - lastX) < 0.3) stuckSince ??= now; else stuckSince = null;
    lastX = s.x;
    if (s.wall && s.c > 20.5 && s.cd <= 0) { await mouseAtWorld(page, 60, 4); await K.press('ShiftLeft'); swings++; await sleep(60); }
    else if (state === 'walk' && s.g && stuckSince && now - stuckSince > 60) { await K.down('Space'); state = 'up'; t0 = now; }
    else if (state === 'up' && now - t0 > 90 && s.vy > -40) { await K.up('Space'); await sleep(20); await K.down('Space'); state = 'dbl'; t0 = Date.now(); }
    else if (state === 'dbl' && now - t0 > 120) { await K.up('Space'); state = 'air'; }
    else if (state === 'air' && s.g) state = 'walk';
    await sleep(12);
  }
  await K.up('KeyD'); await K.up('Space');
  return { swings, ms: Date.now() - start };
}

async function finish(name, P) {
  const storage = await P.page.evaluate(() => {
    const all = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all[k] = localStorage.getItem(k); }
    return { log: window.__storageLog, all };
  });
  pages.push({ name, errors: P.errors, consoleErrors: P.consoleErrors, storage });
  await P.ctx.close();
}

// --- 1. keyboard: title, New Game, scene, A1 -> A2, pause, map ---------------------------------------
{
  const P = await openPage(browser), { page } = P;
  await page.goto(BASE); await ready(page);
  let s = await waitState(page, x => x.menuOpen && x.screen === 'title' && x.root === 'works' && !x.works && x.labels.length > 0);
  check('fresh profile opens the whole-game title (The Unending Works root)', s.menuOpen && s.screen === 'title' && s.root === 'works' && !s.works, s);
  check('fresh title offers New Game first and no Continue', s.labels[0] === 'New Game' && !s.labels.includes('Continue'), s.labels.join(', '));
  check('title lists Training, Settings and Credits', ['Training', 'Settings', 'Credits'].every(l => s.labels.includes(l)), s.labels.join(', '));
  s = await pressUntil(page, 'Enter', x => !x.menuOpen && x.works && x.room === 'A1' && x.ui === 'scene');
  check('New Game starts the Works in A1 with the awakening scene', !s.menuOpen && s.works && s.room === 'A1' && s.ui === 'scene' && s.uiId === 'awakening' && !s.dev && s.hp === 3, s);
  for (let i = 0; i < 8; i++) {
    s = await st(page);
    if (!(s.ui === 'scene')) break;
    await page.keyboard.press('Enter');
    await sleep(150);
  }
  s = await waitState(page, x => !x.ui && !x.menuOpen && x.room === 'A1', 4000);
  check('the scene pages with Enter and closes into play', !s.ui && !s.menuOpen && s.room === 'A1', s);
  const walk = await walkA1toA2(page);
  s = await st(page);
  check('real keys walk A1 -> A2 (jump, double jump, sword dash through the cracked wall)', s.room === 'A2' && s.hp === 3, `${s.room} after ${walk.ms} ms, ${walk.swings} sword press(es)`);
  await sleep(300);
  await key(page, 'Escape');
  s = await st(page);
  check('Esc opens the pause menu with Map and Return to last rest', s.menuOpen && s.screen === 'main' && s.labels.includes('Map') && s.labels.includes('Return to last rest'), s.labels.join(', '));
  await pick(page, 'Map'); await key(page, 'Enter'); await sleep(200);
  s = await st(page);
  check('pause > Map opens the map screen', !s.menuOpen && s.ui === 'map', s);
  await key(page, 'KeyM', 1, 250);
  s = await st(page);
  check('M closes the map', !s.ui && !s.menuOpen, s);
  await key(page, 'KeyM', 1, 250);
  s = await st(page);
  check('M opens the map from play', s.ui === 'map', s);
  await key(page, 'Escape', 1, 250);
  s = await st(page);
  check('Esc closes the map (no pause menu behind it)', !s.ui && !s.menuOpen, s);
  await key(page, 'Escape'); await pick(page, 'Resume'); await key(page, 'Enter');
  s = await st(page);
  check('pause > Resume returns to play', !s.menuOpen && !s.ui, s);

  // --- 2. reload: Continue, New Game confirmation ---------------------------------------------------
  await page.goto(BASE); await ready(page);
  // GAMEPLAY-3: poll the reloaded title until its state reports Continue first and the menu is
  // interactive; a fixed 400 ms sleep + one Enter could be consumed before the menu was ready.
  s = await waitState(page, x => x.menuOpen && x.screen === 'title' && x.labels.length > 0 && x.labels.includes('Continue'));
  check('after a session the title offers Continue first', s.labels[0] === 'Continue' && s.labels.includes('New Game'), s.labels.join(', '));
  s = await pressUntil(page, 'Enter', x => x.works && !x.menuOpen && !x.dev && !x.ui && !!x.room);
  check('Continue resumes the saved journey (no scene, not dev)', s.works && !s.menuOpen && !s.dev && !s.ui && !!s.room, s);
  s = await pressUntil(page, 'Escape', x => x.menuOpen && x.screen === 'main');
  if (s.menuOpen && s.screen === 'main') {
    await pick(page, 'Return to title');
    s = await pressUntil(page, 'Enter', x => x.menuOpen && x.screen === 'title' && !x.works);
  }
  check('pause > Return to title shows the title again', s.menuOpen && s.screen === 'title' && !s.works, s);
  if (s.menuOpen && s.screen === 'title') {
    await pick(page, 'New Game');
    s = await pressUntil(page, 'Enter', x => x.menuOpen && x.screen === 'confirm');
  }
  check('New Game over a save asks first, cursor on No', s.menuOpen && s.screen === 'confirm' && s.cursor === 1, s);
  s = await pressUntil(page, 'Enter', x => x.screen === 'title');
  check('answering No keeps the title and the save', s.screen === 'title' && s.labels[0] === 'Continue', s.labels.join(', '));
  if (s.screen === 'title') {
    await pick(page, 'Training');
    s = await pressUntil(page, 'Enter', x => x.screen === 'training');
  }
  check('Training lists the earlier modes', s.screen === 'training' && s.labels.includes('Tutorial') && s.labels.includes('Sandbox'), s.labels.join(', '));
  s = await pressUntil(page, 'Escape', x => x.screen === 'title');
  if (s.screen === 'title') {
    await pick(page, 'Settings');
    s = await pressUntil(page, 'Enter', x => x.screen === 'opts');
  }
  check('Settings opens', s.screen === 'opts', s.labels.join(', '));
  s = await pressUntil(page, 'Escape', x => x.screen === 'title');
  if (s.screen === 'title') {
    await pick(page, 'Credits');
    s = await pressUntil(page, 'Enter', x => x.screen === 'opts');
  }
  check('Credits opens', s.screen === 'opts', s.labels.slice(0, 3).join(', '));
  await pressUntil(page, 'Escape', x => x.screen === 'title');

  // --- 3. rest menu (developer entry to A4; walks to the rest and presses S) ------------------------
  await page.goto(BASE + '?works=new&noscene&room=A4'); await ready(page, 'window.JUMP.world.works');
  s = await waitState(page, x => x.works && x.room === 'A4' && !x.menuOpen && !x.ui);
  await sleep(100);
  const rest = await page.evaluate(() => { const r = window.JUMP.world.works.props.rests[0]; return r && r.x / 16; });
  const K = page.keyboard;
  for (let i = 0; i < 400; i++) {
    s = await st(page);
    const d = rest - s.x;
    if (Math.abs(d) < 0.6 && s.grounded) break;
    const k = d > 0 ? 'KeyD' : 'KeyA';
    await K.down(k); await sleep(Math.min(120, Math.abs(d) * 40)); await K.up(k); await sleep(30);
  }
  await sleep(200);
  await key(page, 'KeyS', 1, 300);
  s = await st(page);
  check('S at a rest opens the rest / module menu (dev entry A4)', s.ui === 'rest' && s.dev, s);
  const opts = await page.evaluate(() => window.JUMP.world.works.ui && window.JUMP.world.works.ui.sel);
  await key(page, 'ArrowDown'); await key(page, 'ArrowUp');
  await key(page, 'Escape', 1, 250);
  s = await st(page);
  check('Esc rises from the rest', !s.ui && !s.menuOpen, { sel: opts, ...s });
  await finish('keyboard', P);
}

// --- 4. mocked gamepad --------------------------------------------------------------------------------
{
  const P = await openPage(browser, { pad: true }), { page } = P;
  let s;
  const btn = async (i, hold = 90) => {
    await page.evaluate(k => { window.__pad.buttons[k] = { pressed: true, value: 1 }; window.__pad.timestamp++; }, i);
    await sleep(hold);
    await page.evaluate(k => { window.__pad.buttons[k] = { pressed: false, value: 0 }; window.__pad.timestamp++; }, i);
    await sleep(120);
  };
  await page.goto(BASE); await ready(page);
  s = await waitState(page, x => x.menuOpen && x.screen === 'title' && x.labels.length > 0);
  await btn(0); // A: New Game
  s = await waitState(page, x => x.works && !x.menuOpen, 4000);
  check('pad A on the title starts New Game', s.works && s.room === 'A1' && s.ui === 'scene', s);
  for (let i = 0; i < 8; i++) {
    s = await st(page);
    if (s.ui !== 'scene') break;
    await btn(0, 90);
  }
  s = await waitState(page, x => !x.ui, 4000);
  check('pad A pages the scene', !s.ui, s);
  const x0 = s.x;
  await page.evaluate(() => { window.__pad.axes[0] = 1; window.__pad.timestamp++; });
  await sleep(500);
  await page.evaluate(() => { window.__pad.axes[0] = 0; window.__pad.timestamp++; });
  s = await waitState(page, x => x.x - x0 > 2, 3000);
  check('left stick moves the hero', s.x - x0 > 2, `x ${x0} -> ${s.x} tiles`);
  await btn(9); // Start
  s = await st(page);
  check('pad Start opens the pause menu', s.menuOpen && s.screen === 'main', s);
  await btn(13); await btn(0); await sleep(150); // D-pad down to Map, A
  s = await st(page);
  check('pad D-pad + A picks Map from the pause menu', s.ui === 'map' && !s.menuOpen, s);
  await btn(1); // B closes
  s = await st(page);
  check('pad B closes the map', !s.ui && !s.menuOpen, s);
  await btn(12); // D-pad up: map
  s = await st(page);
  check('pad D-pad up opens the map in play', s.ui === 'map', s);
  await btn(12);
  s = await st(page);
  check('pad D-pad up closes it', !s.ui, s);
  await btn(9); await btn(1);
  s = await st(page);
  check('pad Start then B resumes', !s.menuOpen, s);
  await finish('gamepad (mocked)', P);
}
await browser.close();

// --- errors and storage ---------------------------------------------------------------------------------
const errs = pages.flatMap(p => p.errors.map(e => `${p.name}: ${e}`));
const cerrs = pages.flatMap(p => p.consoleErrors.map(e => `${p.name}: ${e}`));
check('no page errors', errs.length === 0, errs.join(' | '));
check('no console errors', cerrs.length === 0, cerrs.join(' | '));
for (const p of pages) {
  const L = p.storage.log;
  const foreign = [...L.set, ...L.remove].filter(k => !k.startsWith('jump-mv:'));
  check(`${p.name}: every localStorage write / remove uses jump-mv: (${L.set.length} writes, ${L.remove.length} removes)`, foreign.length === 0, foreign.join(', '));
  check(`${p.name}: localStorage.clear() never called`, L.clear === 0, `${L.clear}`);
  const changed = Object.entries(LEGACY).filter(([k, v]) => p.storage.all[k] !== v).map(([k]) => k);
  check(`${p.name}: all ${Object.keys(LEGACY).length} legacy sentinel records unchanged`, changed.length === 0, changed.join(', '));
  const other = Object.keys(p.storage.all).filter(k => !k.startsWith('jump-mv:') && !(k in LEGACY));
  check(`${p.name}: no other keys appeared`, other.length === 0, other.join(', '));
}
const ok = checks.every(c => c.ok);
console.log(`${ok ? 'PASS' : 'FAIL'}: ${checks.filter(c => c.ok).length}/${checks.length} browser checks`);
writeFileSync(jsonOut, JSON.stringify({
  ok, url: BASE, when: new Date().toISOString(), input: 'real Playwright keyboard / mouse events and a MOCKED standard gamepad (navigator.getGamepads); fresh browser profile per context',
  checks, pages: pages.map(p => ({ name: p.name, errors: p.errors, consoleErrors: p.consoleErrors, writes: [...new Set(p.storage.log.set)].sort(), removes: [...new Set(p.storage.log.remove)].sort(), clears: p.storage.log.clear, keysAfter: Object.keys(p.storage.all).sort() })),
}, null, 1));
console.log('wrote', jsonOut);
process.exit(ok ? 0 : 1);
