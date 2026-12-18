// V7BEGIN-3/4 with real mouse events in the real Room editor: (3) a paste in
// progress and the Select tool must not survive a room switch — the next
// room opens on the last painting tool and paint drags paint; (4) with a
// paint tool active, a press starting on the tile just inside a door paints
// that tile, while the door still moves by its wall tile.
//
// Each test seeds its own dev-server sandbox with one new room A9 west of
// shipped A1 (an editor door A1<->A9), like rooms-wayback.browser.test.mjs.
// Tile coordinates are found from the same pure fit helpers rooms.js uses,
// then corrected against the footer's tile readout after a real mouse move.
//
// Runs wherever a browser exists (PLAYWRIGHT_CORE set, as in
// rooms-wayback.browser.test.mjs); without one it skips by name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';
import { buildTemplate } from '../../editor/rooms/room-templates.js';
import { topInset, wholeZoom, centredAt } from '../../editor/rooms/fit-area.js';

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
  const dir = gameSandbox('jump-rooms-tools-');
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

async function dragTiles(page, a, b) {
  const pa = await tilePoint(page, ...a), pb = await tilePoint(page, ...b);
  await page.mouse.move(pa.x, pa.y);
  await page.mouse.down();
  await page.mouse.move(pb.x, pb.y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

async function hoverTile(page, c, r) {
  const p = await tilePoint(page, c, r);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(150);
  return page.evaluate(() => ({
    at: document.querySelector('#at')?.textContent,
    what: document.querySelector('#what')?.textContent,
    cursor: document.querySelector('#view')?.style.cursor,
    toolOn: document.querySelector('.tool.on')?.dataset.t,
    pieces: document.querySelector('#pieces')?.textContent?.replace(/\s+/g, ' ') || '',
  }));
}

test('V7BEGIN-3: switching rooms ends a paste and Select — the next drag paints (real mouse)', { skip }, async t => {
  const page = await openSeededRoom(t);
  // Paint with Rect last, then select + copy + start a paste in A9.
  await page.locator('.tool[data-t="rect"]').click();
  await page.locator('.tool[data-t="select"]').click();
  await dragTiles(page, [5, 5], [9, 6]);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(300);
  const pasting = await hoverTile(page, 15, 5);
  assert.match(pasting.what || '', /click to paste/, 'the paste ghost is live in A9 before the switch');
  assert.equal(pasting.toolOn, 'select', 'Select is on while pasting');

  await page.selectOption('#room', 'A1');
  await page.waitForFunction(() => document.querySelector('#room')?.value === 'A1');
  await page.waitForTimeout(400);
  const switched = await page.evaluate(() => ({
    toolOn: document.querySelector('.tool.on')?.dataset.t,
    pieces: document.querySelector('#pieces')?.textContent?.replace(/\s+/g, ' ') || '',
  }));
  assert.equal(switched.toolOn, 'rect', 'the room switch returns to the last painting tool (Rect), not Select');
  assert.doesNotMatch(switched.pieces, /\d+ areas?, \d+ tiles/, 'no selection from A9 is shown in A1');

  // V9-BEG-2: the footer must not still promise a paste the switch just ended.
  // No mouse move has happened since the switch (selectOption moves nothing),
  // so a stale "click to paste" here is the bug, caught before the next move
  // would hide it.
  const footAfterSwitch = await page.evaluate(() => ({
    what: document.querySelector('#what')?.textContent || '',
    toast: document.querySelector('#toast')?.textContent || '',
  }));
  assert.match(footAfterSwitch.toast, /Back to painting with the Rect in A1/, 'the switch says the paste ended and painting is back');
  assert.doesNotMatch(footAfterSwitch.what, /click to paste/, `the footer drops the paste hint as soon as the tool changes: ${footAfterSwitch.what}`);

  // The beginner's next action: pick Rock and drag — it must paint, and must
  // not drop the A9 paste or make a selection.
  await page.locator('#brushes .brush[data-ch="#"]').first().click();
  await dragTiles(page, [8, 10], [10, 10]);
  const painted = await hoverTile(page, 9, 10); // '.' in shipped A1
  assert.match(painted.what || '', /Rock/, 'the drag painted rock in A1 (tile 9,10 was air)');
  assert.doesNotMatch(painted.pieces, /\d+ areas?, \d+ tiles/, 'the paint drag made no selection');

  // Same trap, same room: Select on, pick the Rock brush, drag must paint.
  await page.locator('.tool[data-t="select"]').click();
  await dragTiles(page, [8, 5], [10, 6]);
  await page.locator('#brushes .brush[data-ch="#"]').first().click();
  const afterBrush = await page.evaluate(() => document.querySelector('.tool.on')?.dataset.t);
  assert.equal(afterBrush, 'rect', 'picking a brush leaves Select for the last painting tool');
  await dragTiles(page, [8, 12], [10, 12]);
  const painted2 = await hoverTile(page, 9, 12); // '.' in shipped A1
  assert.match(painted2.what || '', /Rock/, 'after picking Rock, the drag paints instead of selecting');

  // V9-BEG-2, same stale footer, the other two ways a paste ends: Esc cancels
  // it and a click drops it. Neither may leave "click to paste" behind — read
  // the footer before any further mouse move in both cases. (A first-visit
  // tour, if it is up, eats the first Escape for itself — send that one first.)
  if (await page.locator('#tourBubble').count()) await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+v');
  const pastingAgain = await hoverTile(page, 15, 5);
  assert.match(pastingAgain.what || '', /click to paste/, 'the copied piece pastes again in A1 (the clipboard carried over)');
  await page.evaluate(() => document.activeElement?.blur()); // as when the pointer user works on the canvas: plain keys reach it (a focused select swallows Esc by design)
  await page.keyboard.press('Escape');
  const afterEsc = await page.evaluate(() => document.querySelector('#what')?.textContent || '');
  assert.doesNotMatch(afterEsc, /click to paste/, `Esc ends the paste and the footer says so at once: ${afterEsc}`);

  await page.keyboard.press('Control+v');
  const pastingDrop = await hoverTile(page, 15, 5);
  assert.match(pastingDrop.what || '', /click to paste/, 'pasting once more, ready to drop');
  const dropPt = await tilePoint(page, 15, 5);
  await page.mouse.click(dropPt.x, dropPt.y); // the drop itself; no move after it
  const afterDrop = await page.evaluate(() => document.querySelector('#what')?.textContent || '');
  assert.doesNotMatch(afterDrop, /click to paste/, `dropping the piece ends the paste hint at once: ${afterDrop}`);
});

test('V7BEGIN-4: a paint stroke can start on the tile just inside a door; the wall tile still moves it (real mouse)', { skip }, async t => {
  const page = await openSeededRoom(t);
  await page.locator('.tool[data-t="pencil"]').click();
  await page.locator('#brushes .brush[data-ch="#"]').first().click();

  const innerHover = await hoverTile(page, ...INNER);
  assert.notEqual(innerHover.cursor, 'grab', 'the inside tile does not offer a door grab to a paint tool');
  assert.match(innerHover.what || '', /Air/, 'the inside tile starts as air');
  assert.match(innerHover.what || '', /painting here paints/, 'the footer says the inside tile paints');
  assert.match(innerHover.what || '', /wall tile/, 'the footer says where the door itself is grabbed');

  const wallHover = await hoverTile(page, ...WALL);
  assert.equal(wallHover.cursor, 'grab', 'the door wall tile still offers the grab cursor');
  assert.match(wallHover.what || '', /door to A1: drag to move/, 'the footer still promises the door drag on its wall tile');
  assert.match(wallHover.what || '', /just inside/, '...and says the inside tile paints');

  await dragTiles(page, INNER, [26, 14]);
  const neighbour = await hoverTile(page, 26, 14);
  assert.match(neighbour.what || '', /Rock/, 'the stroke starting inside the door painted along the row');
  const innerAfter = await hoverTile(page, ...INNER);
  assert.match(innerAfter.what || '', /Rock/, 'the inside tile itself — where the stroke started — is now rock');

  // Door dragging stays discoverable and working: grab the wall tile, drag up.
  const pw2 = await tilePoint(page, ...WALL), pup = await tilePoint(page, 29, 13);
  await page.mouse.move(pw2.x, pw2.y);
  await page.mouse.down();
  await page.mouse.move(pup.x, pup.y, { steps: 10 });
  const during = await page.evaluate(() => document.querySelector('#what')?.textContent);
  assert.match(during || '', /door to A1: drag to move/, 'dragging the wall tile moves the door');
  await page.mouse.up();
  await page.waitForTimeout(300);
  const doorInputs = await page.evaluate(() => [...document.querySelectorAll('#doors input')].map(i => i.value));
  assert.ok(doorInputs.includes('11'), `the door moved up one tile (panel From top = 11, got ${JSON.stringify(doorInputs)})`);
});
