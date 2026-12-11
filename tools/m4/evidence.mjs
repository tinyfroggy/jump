// M4 before/after evidence: matching-state stills of the real page in headless Chromium.
//
//   node tools/serve.mjs                         (in the build to capture; PORT= to change)
//   PLAYWRIGHT_CORE=... JUMP_URL=http://127.0.0.1:8080/ node tools/m4/evidence.mjs <outDir> [--only replay|scenes]
//
// 1. Replay pass: the 100% scripted route (all 19 rooms, every weapon, boss) is recorded in the
//    Node simulation and replayed in the page step by step (tools/chapter/record.mjs). The
//    checksum proves the page ran the identical simulation, so stills taken at the same step
//    show the same game state in every build. Stills: two per room, every pickup (just before),
//    each boss phase, the defeat and the results screen. One full-room overview map per room
//    (stitched native-resolution views; the parallax layer is sampled per tile of the stitch).
// 2. Scene pass: title (fresh / saved run), New-run confirmation, pause, weapon switching,
//    loadout, sandbox, tutorial, death fade, and M4-only screens when the build has them.
// Writes <outDir>/*.png and <outDir>/evidence.json. Labelled SCRIPTED INPUT where relevant.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { recordRun, installReplay, ACTIONS, SEED } from '../chapter/record.mjs';

const args = process.argv.slice(2);
const OUT = resolve(args[0] || 'evidence');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
mkdirSync(OUT, { recursive: true });
const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const VIEWPORT = { width: 960, height: 540 }; // 480x270 view at x2
const report = { base: BASE, shots: [], errors: [] };

const browser = await chromium.launch({ headless: true });
async function newPage(storage = null) {
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  if (storage) await ctx.addInitScript(s => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, storage);
  const page = await ctx.newPage();
  page.on('pageerror', e => report.errors.push(e.message));
  return page;
}
const save = async (page, name, note = '') => {
  const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  report.shots.push({ name, note });
  console.log('  shot', name);
};

// --- 1. replay ------------------------------------------------------------------------------
if (only !== 'scenes') {
  const R = recordRun({ mode: 'assisted', order: 'full100', tail: 240 });
  console.log(`recorded full100: ${R.steps} steps, hash ${R.hash}`);
  const wanted = new Map(); // step -> [names]
  const want = (step, name) => { step = Math.max(1, Math.min(R.steps, Math.round(step))); (wanted.get(step) || wanted.set(step, []).get(step)).push(name); };
  const roomMarks = R.marks.filter(m => m.type === 'room');
  const seen = new Set();
  roomMarks.forEach((m, i) => {
    const end = (roomMarks[i + 1] || { step: R.steps }).step, dur = end - m.step;
    if (seen.has(m.room)) return; // first visit only (rooms revisited later keep their first stills)
    seen.add(m.room);
    want(m.step + Math.min(420, dur * 0.45), `room-${m.room}-a`);
    want(m.step + dur * 0.8, `room-${m.room}-b`);
    want(m.step + Math.min(420, dur * 0.45), `map-${m.room}`);
  });
  for (const m of R.marks) {
    if (m.type === 'pickup') want(m.step - 45, `pickup-${m.weapon}`);
    if (m.type === 'boss_start') want(m.step + 160, 'boss-phase1');
    if (m.type === 'boss_phase' && m.phase > 1) { want(m.step + 60, `boss-phase${m.phase}-transition`); want(m.step + 420, `boss-phase${m.phase}`); }
    if (m.type === 'boss_defeated') want(m.step + 150, 'boss-defeated');
    if (m.type === 'results') want(m.step + 200, 'results');
  }
  const page = await newPage();
  await page.goto(`${BASE}?trial=new`);
  await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter);
  await page.evaluate(() => { window.JUMP.manual = true; });
  await page.waitForTimeout(200);
  await page.evaluate(installReplay, { rec: R.rec, actions: ACTIONS, mode: 'assisted', seed: SEED });
  let at = 0;
  for (const step of [...wanted.keys()].sort((a, b) => a - b)) {
    await page.evaluate(n => window.JUMP.advance(n), step - at);
    at = step;
    for (const name of wanted.get(step)) {
      if (name.startsWith('map-')) await overview(page, name);
      else await save(page, name, `scripted replay step ${step}`);
    }
  }
  await page.evaluate(n => window.JUMP.advance(n), R.steps + 1 - at);
  const check = await page.evaluate(() => ({ hash: window.__replay.finalHash, rooms: window.__replay.rooms }));
  report.replay = { steps: R.steps, recordingHash: R.hash, browserHash: check.hash, hashMatch: check.hash === R.hash, roomsMatch: JSON.stringify(check.rooms) === JSON.stringify(R.rooms) };
  console.log('replay', report.replay);
  await page.close();
}

// Full-room map: the view is moved over the room (camera restored afterwards, exactly) and the
// native-resolution view canvas is stitched. Render only: no simulation step runs.
async function overview(page, name) {
  const url = await page.evaluate(() => {
    const J = window.JUMP, w = J.world, L = w.level, sc = J.screen;
    const keep = { x: w.cam.x, y: w.cam.y };
    const out = document.createElement('canvas');
    out.width = L.width; out.height = L.height;
    const o = out.getContext('2d');
    const vw = sc.view.width, vh = sc.view.height;
    const menuStub = { open: false };
    for (let y = 0; y < L.height; y += vh) for (let x = 0; x < L.width; x += vw) {
      w.cam.x = Math.min(x, Math.max(0, L.width - vw));
      w.cam.y = Math.min(y, Math.max(0, L.height - vh));
      const shake = w.effects.shake; w.effects.shake = 0;
      J.renderView ? J.renderView(menuStub) : J.advance(0);
      w.effects.shake = shake;
      o.drawImage(sc.view, w.cam.x, w.cam.y);
    }
    w.cam.x = keep.x; w.cam.y = keep.y;
    J.advance(0);
    return out.toDataURL('image/png');
  });
  writeFileSync(join(OUT, `${name}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  report.shots.push({ name, note: 'room overview (stitched views)' });
  console.log('  map', name);
}

// --- 2. scenes ------------------------------------------------------------------------------
const SAVED = JSON.stringify({
  v: 1, checkpoint: { room: 'r07', x: 72, bottom: 400, key: 'r07:L0' }, owned: ['pistol', 'hook', 'machinegun'],
  relics: [], broken: [], bells: [], pedestals: [], visited: ['r01', 'r02', 'r03', 'r04', 'r05', 'r06', 'r07'], flags: [],
  time: 412.37, deaths: 2, hits: 5, bossDone: false, complete: false,
});
const key = async (page, k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await page.waitForTimeout(90); } };
const ready = page => page.waitForFunction(() => window.JUMP && window.JUMP.menu);
if (only !== 'replay') {
  let page = await newPage({});
  await page.goto(BASE); await ready(page); await page.waitForTimeout(700);
  await save(page, 'menu-title-fresh');
  const m4 = await page.evaluate(() => !!window.JUMP.m4);
  report.m4 = m4;
  if (m4) {
    for (const s of await page.evaluate(() => window.JUMP.m4.scenes())) {
      await page.evaluate(id => window.JUMP.m4.scene(id), s);
      await page.waitForTimeout(450);
      await save(page, `menu-${s}`);
    }
  }
  await page.close();

  page = await newPage({ 'jump.trial.v1': SAVED });
  await page.goto(BASE); await ready(page); await page.waitForTimeout(700);
  await save(page, 'menu-title-saved');
  // Title: Continue, New run (confirm). Same key presses in M3 and M4 (New run is second).
  await key(page, 'ArrowDown'); await key(page, 'Enter'); await page.waitForTimeout(300);
  await save(page, 'menu-confirm-new-run');
  await key(page, 'Escape');
  await page.close();

  page = await newPage({ 'jump.trial.v1': SAVED });
  await page.goto(`${BASE}?trial=continue`);
  await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter);
  await page.waitForTimeout(4200);
  await save(page, 'hud-trial-r07');
  await key(page, 'Escape'); await page.waitForTimeout(300);
  await save(page, 'menu-pause');
  if (!m4) {
    await key(page, 'ArrowDown', 3); await key(page, 'Enter'); await page.waitForTimeout(300);
    await save(page, 'menu-switching');
    await key(page, 'Escape'); await page.waitForTimeout(150);
    await key(page, 'ArrowUp', 2); await key(page, 'Enter'); await page.waitForTimeout(300);
    await save(page, 'menu-loadout');
    await key(page, 'Escape'); await key(page, 'Escape');
  } else { // M4 pause: find items by label
    const pick = async label => {
      const { labels, cursor } = await page.evaluate(() => ({ labels: window.JUMP.menuLabels(), cursor: window.JUMP.menu.cursor }));
      const i = labels.indexOf(label);
      if (i > cursor) await key(page, 'ArrowDown', i - cursor); else if (i < cursor) await key(page, 'ArrowUp', cursor - i);
    };
    await pick('Weapon switching'); await key(page, 'Enter'); await page.waitForTimeout(300);
    await save(page, 'menu-switching');
    await key(page, 'Escape'); await page.waitForTimeout(150);
    await pick('Loadout'); await key(page, 'Enter'); await page.waitForTimeout(300);
    await save(page, 'menu-loadout');
    await key(page, 'Escape'); await key(page, 'Escape');
  }
  await page.waitForTimeout(300);
  await page.evaluate(() => { const r = window.JUMP.world.chapter; r.hp = 1; r.fade = { kind: 'death', t: 0.35, mid: 0.6, end: 1.2, hide: true, act: () => {} }; window.JUMP.manual = true; window.JUMP.advance(0); });
  await page.waitForTimeout(200);
  await save(page, 'death-fade', 'fade state set directly for the still');
  await page.close();

  page = await newPage({ 'jump.tutorialDone': '1' });
  await page.goto(`${BASE}?level=test`); await ready(page); await page.waitForTimeout(900);
  await save(page, 'sandbox');
  if (report.m4) { // Training Room pause and Developer tools (M4)
    await key(page, 'Escape'); await page.waitForTimeout(200);
    await save(page, 'menu-training-pause');
    const labels = await page.evaluate(() => window.JUMP.menuLabels());
    await key(page, 'ArrowDown', labels.indexOf('Developer tools')); await key(page, 'Enter'); await page.waitForTimeout(300);
    await save(page, 'menu-devtools');
  }
  await page.close();
  page = await newPage({});
  await page.goto(`${BASE}?level=tutorial`); await ready(page); await page.waitForTimeout(900);
  await save(page, 'tutorial');
  await page.close();
}

// --- 3. every room from its entry (developer room select, seeded randomness, no input) -------
if (only !== 'replay' && only !== 'scenes') {
  const ids = ['r01', 'r02', 'r03', 'r04', 'r05', 'r06', 'r07', 'r08', 'r09', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15', 'arena', 's1', 's2', 's3'];
  const page = await newPage({});
  await page.addInitScript(() => {
    let a = 99;
    Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  for (const id of ids) {
    await page.goto(`${BASE}?trial=new&room=${id}`);
    await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter);
    await page.evaluate(() => { window.JUMP.manual = true; window.JUMP.advance(400); });
    await save(page, `entry-${id}`, 'developer room entry, no input, 400 steps');
    if (!report.shots.some(s => s.name === `map-${id}`)) await overview(page, `map-${id}`);
  }
  await page.close();
}

await browser.close();
writeFileSync(join(OUT, 'evidence.json'), JSON.stringify(report, null, 1));
console.log(`done: ${report.shots.length} shots, page errors ${report.errors.length}`);
if (report.errors.length) console.log(report.errors.join('\n'));
