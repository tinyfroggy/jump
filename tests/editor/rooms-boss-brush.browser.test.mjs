// The Room editor's Bosses group with real mouse events: every game boss and mini boss is a
// brush; one click in a room of your own puts that boss there (rooms[id].boss) with its Boss
// anchor (K) on the clicked tile, as one undo step; another boss replaces it (one fight per
// room, one anchor); the game's own rooms refuse it. And the Make a level guide can be closed
// and brought back, remembered across a reload.
//
// Seeds its own dev-server sandbox with one new room A9 (like rooms-tools.browser.test.mjs).
// Runs wherever a browser exists (PLAYWRIGHT_CORE set); without one it skips by name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';
import { buildTemplate } from '../../editor/rooms/room-templates.js';
import { topInset, wholeZoom, centredAt } from '../../editor/rooms/fit-area.js';
import { GAME_BOSSES } from '../../editor/shared/game-things.js';
import { GAME_FOE_GLYPHS } from '../../js/works/foes/glyphs.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const HTTP_TIMEOUT_MS = 180000; // R-ART-10
const pw = process.env.PLAYWRIGHT_CORE;
const skip = !pw && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install';

const CW = 30, CH = 17, T = 16;
const DOOR_R = [{ side: 'R', wall: CW - 1, a: CH - 5, b: CH - 2, deep: true }]; // A9's door to A1: wall col 29, rows 12-15
const INNER = [28, 14], WALL = [29, 14]; // the tile just inside the door, and the door's wall tile

function seededData() {
  return {
    version: 1,
    rooms: { A9: { name: 'Coming-Back Annex', rects: [[0, 10, 1, 1]], map: buildTemplate('hub', { w: 1, h: 1, doors: DOOR_R }), params: {} } },
    overrides: {}, doors: [['A1', 'A9', {}]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
}

async function openSeededRoom(t) {
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  const dir = gameSandbox('jump-rooms-boss-');
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(seededData())};\n`);
  const started = await startServe({ cwd: dir });
  t.after(() => { started.srv?.kill(); rmSync(dir, { recursive: true, force: true }); });
  assert.ok(started.up, 'dev server starts');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await ctx.addInitScript(() => { localStorage.setItem('jump-editor-autosave', 'off'); });
  const page = await ctx.newPage();
  // One shared load-tolerant bound (R-ART-10) for every page/navigation wait: a smaller
  // Playwright default silently wins over the 180 s race around goto below and flaked at
  // load ~25 (V8-TST-3).
  page.setDefaultTimeout(HTTP_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(HTTP_TIMEOUT_MS);
  page.on('dialog', d => d.accept());
  await Promise.race([
    page.goto(`http://127.0.0.1:${started.port}/editor/rooms/?solo#room=A9`, { waitUntil: 'load' }),
    new Promise((_, rej) => globalThis.setTimeout(() => rej(new Error('editor page load timed out')), HTTP_TIMEOUT_MS).unref()),
  ]);
  await page.locator('.tool.on').waitFor();
  await page.waitForFunction(() => /A9 ·/.test(document.querySelector('#mapSel')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  return page;
}

// Client point at the centre of tile (c, r): the fit prediction rooms.js
// itself uses, corrected by the footer's tile readout until they agree.
async function tilePoint(page, c, r) {
  const meas = await page.evaluate(() => {
    const cv = document.querySelector('#view').getBoundingClientRect();
    const st = document.querySelector('#stage').getBoundingClientRect();
    const bar = document.querySelector('.viewbar')?.getBoundingClientRect();
    const m = /(\d+) × (\d+) tiles/.exec(document.querySelector('#mapSel')?.textContent || ''); // both test rooms are one screen: CW x CH fallback
    return { cv: { x: cv.x, y: cv.y }, st: { w: st.width, h: st.height, top: st.top, bottom: bar?.bottom }, cols: m ? +m[1] : 30, rows: m ? +m[2] : 17 };
  });
  const top = topInset(meas.st.top, meas.st.bottom);
  const zoom = Math.max(0.75, Math.min(4, wholeZoom(meas.st.w, meas.st.h, top, meas.cols * T, meas.rows * T)));
  const org = centredAt(meas.st.w, meas.st.h, top, meas.cols * T * zoom, meas.rows * T * zoom);
  const px = T * zoom;
  let x = meas.cv.x + org.x + (c + 0.5) * px, y = meas.cv.y + org.y + (r + 0.5) * px;
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(x, y);
    const m = /tile (\d+), (\d+)/.exec(await page.locator('#at').textContent() || '');
    if (!m) break;
    const dc = c - +m[1], dr = r - +m[2];
    if (!dc && !dr) break;
    x += dc * px; y += dr * px;
  }
  return { x, y };
}

const bossSel = page => page.locator('#roomBoss').inputValue();
const lastToast = page => page.evaluate(() => [...document.querySelectorAll('.toast, #toast')].map(e => e.textContent).pop() || '');

test('Room editor: every game boss is a brush; a click places it with its anchor, one per room (real mouse)', { skip }, async t => {
  const page = await openSeededRoom(t);
  for (const k of GAME_BOSSES) assert.equal(await page.locator(`#brushes [data-ch="boss:${k}"]`).count(), 1, `${k} is a brush`);
  // Every game enemy too, the Foe Lab's included, each with a picture drawn by the game's art.
  for (const ch of GAME_FOE_GLYPHS) assert.equal(await page.locator(`#brushes [data-ch="${ch}"]`).count(), 1, `${ch} is a brush`);
  await page.waitForFunction(() => { const c = document.querySelector('#brushes [data-ch="boss:vesper"] canvas'); if (!c) return false;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }, null, { timeout: HTTP_TIMEOUT_MS });

  await page.locator('#brushes [data-ch="boss:matron"]').click();
  let p = await tilePoint(page, 10, 12);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
  assert.equal(await bossSel(page), 'matron', 'the clicked boss now fights in this room');
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  assert.match(await page.locator('#what').textContent(), /anchor/i, 'its Boss anchor is on the clicked tile');

  await page.locator('#brushes [data-ch="boss:weighmaster"]').click();
  p = await tilePoint(page, 20, 12);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
  assert.equal(await bossSel(page), 'weighmaster', 'a second boss replaces the first');
  assert.match(await lastToast(page), /replaces The Stitch Matron/);
  const old = await tilePoint(page, 10, 12); await page.mouse.move(old.x, old.y); await page.waitForTimeout(100);
  assert.doesNotMatch(await page.locator('#what').textContent(), /anchor/i, 'the old anchor moved: one anchor per room');

  await page.keyboard.press('Control+z'); await page.waitForTimeout(250);
  assert.equal(await bossSel(page), 'matron', 'one undo puts the first boss back');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250);
  assert.equal(await bossSel(page), '', 'and the next undo leaves the room with no boss');

  // A game room keeps its own boss.
  await page.locator('#room').selectOption('A1');
  await page.waitForFunction(() => /A1 ·/.test(document.querySelector('#mapSel')?.textContent || ''));
  await page.locator('#brushes [data-ch="boss:clerk"]').click();
  p = await tilePoint(page, 10, 10);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
  assert.match(await lastToast(page), /room of your own/);
});

test('Room editor: the Make a level guide closes, comes back, and is remembered', { skip }, async t => {
  const page = await openSeededRoom(t);
  await page.locator('#levelGuideBox').waitFor();
  assert.equal(await page.locator('#levelGuideShow').isVisible(), false, 'no Show guide button while the guide is open');
  await page.locator('#levelGuideClose').click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#levelGuideBox').isVisible(), false, 'closed');
  assert.equal(await page.locator('#levelGuideShow').isVisible(), true, 'Show guide is offered');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => /A9 ·/.test(document.querySelector('#mapSel')?.textContent || ''));
  await page.waitForTimeout(300);
  await page.locator('#rtabs [data-tab="checks"]').click(); // the guide lives in the Checks tab
  assert.equal(await page.locator('#levelGuideBox').isVisible(), false, 'still closed after a reload');
  await page.locator('#levelGuideShow').click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#levelGuideBox').isVisible(), true, 'Show guide brings it back');
  assert.equal(await page.locator('#levelGuideShow').isVisible(), false);
});
