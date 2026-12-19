// The World › Rooms layout with a real browser: one Play button (the Room editor's own: the
// Studio's top bar has none), the Library inside World, the room drawn with the game's own art
// while painting (Real look, on by default), the kind chips over the brushes, the Selected card
// for the brush, and the four tabs on the right (a room of your own opens on its checklist).
//
// Seeds its own dev-server sandbox with one new room A9. Runs wherever a browser exists
// (PLAYWRIGHT_CORE set); without one it skips by name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';
import { buildTemplate } from '../../editor/rooms/room-templates.js';

const HTTP_TIMEOUT_MS = 180000; // R-ART-10
const pw = process.env.PLAYWRIGHT_CORE;
const skip = !pw && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install';

// Every goto races a finite timer, so a stuck dev server fails the test instead of hanging it.
const go = (page, url) => Promise.race([
  page.goto(url, { waitUntil: 'load' }),
  new Promise((_, rej) => globalThis.setTimeout(() => rej(new Error(`page load timed out: ${url}`)), HTTP_TIMEOUT_MS).unref()),
]);

function seededData() {
  const DOOR_R = [{ side: 'R', wall: 29, a: 12, b: 15, deep: true }];
  return {
    version: 1,
    rooms: { A9: { name: 'Coming-Back Annex', rects: [[0, 10, 1, 1]], map: buildTemplate('hub', { w: 1, h: 1, doors: DOOR_R }), params: {} } },
    overrides: {}, doors: [['A1', 'A9', {}]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
}

async function start(t) {
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  const dir = gameSandbox('jump-rooms-layout-');
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(seededData())};\n`);
  const started = await startServe({ cwd: dir });
  t.after(() => { started.srv?.kill(); rmSync(dir, { recursive: true, force: true }); });
  assert.ok(started.up, 'dev server starts');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 } });
  await ctx.addInitScript(() => { localStorage.setItem('jump-editor-autosave', 'off'); localStorage.setItem('jump-editor:tour', 'done'); }); // the first-visit tour would take the first Esc
  const page = await ctx.newPage();
  page.setDefaultTimeout(HTTP_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(HTTP_TIMEOUT_MS);
  page.on('dialog', d => d.accept());
  return { page, base: `http://127.0.0.1:${started.port}` };
}

test('World › Rooms: one Play, the Library under World, real look, kind chips, Selected card, tabs', { skip }, async t => {
  const { page, base } = await start(t);
  // The Studio: no Play button in the top bar, and the Library is a World view, not a rail item.
  await go(page, `${base}/editor/#rooms/room=A9`);
  await page.locator('.rail-item').first().waitFor();
  assert.equal(await page.locator('#playBtn').count(), 0, 'the Studio top bar has no Play button');
  const rail = await page.locator('.rail-item').allTextContents();
  assert.ok(!rail.some(x => /Library/.test(x)), `no Library in the rail: ${rail.join(' | ')}`);
  await page.locator('#viewTabs button').first().waitFor();
  assert.ok(/Library/.test(await page.locator('#viewTabs').textContent()), 'World shows a Library view next to Rooms');

  await go(page, `${base}/editor/rooms/?solo#room=A9`);
  await page.waitForFunction(() => /A9 ·/.test(document.querySelector('#mapSel')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  assert.ok(await page.locator('#play').isVisible(), 'the Room editor keeps its own Play');

  // A room of your own, no tab picked yet: the right side opens on its checklist.
  await page.locator('#levelGuide .lg-step').first().waitFor();
  assert.equal(await page.locator('#rtabs [data-tab="checks"]').getAttribute('aria-selected'), 'true');
  assert.ok(/\d/.test(await page.locator('#rtabs [data-tab="checks"] .tab-n').textContent()), 'Checks shows how many steps are left');

  // Real look: on by default, and the room is drawn from the game's baked art.
  assert.equal(await page.locator('#realLook').isChecked(), true);
  await page.waitForFunction(() => !!document.querySelector('#view'), null, { timeout: HTTP_TIMEOUT_MS });
  const shot = async () => page.locator('#view').screenshot();
  await page.waitForTimeout(1500); // the bake lands
  const real = await shot();
  await page.locator('label:has(#realLook)').click();
  assert.equal(await page.locator('#realLook').isChecked(), false);
  await page.waitForTimeout(300);
  const plain = await shot();
  assert.ok(!real.equals(plain), 'Real look and plain tiles draw the room differently');
  await page.locator('label:has(#realLook)').click();

  // The kind chips: Bosses shows only boss brushes; the chip is remembered.
  await page.locator('#brushCats [data-cat="boss"]').click();
  const chs = await page.locator('#brushes .brush').evaluateAll(els => els.map(e => e.dataset.ch));
  assert.ok(chs.length && chs.every(c => c.startsWith('boss:')), `only bosses: ${chs.join(' ')}`);
  assert.equal(await page.locator('#pieces').isVisible(), false, 'pieces only under All and Pieces');
  // A search looks through every kind.
  await page.locator('#brushSearch').fill('rock');
  assert.ok(await page.locator('#brushes [data-ch="#"]').isVisible(), 'search finds Rock from the Bosses chip');
  await page.locator('#brushSearch').fill('');

  // Picking a brush shows its card in Selected.
  await page.locator('#brushCats [data-cat="mini"]').click();
  await page.locator('#brushes [data-ch="boss:clerk"]').click();
  assert.equal(await page.locator('#rtabs [data-tab="sel"]').getAttribute('aria-selected'), 'true', 'picking a brush shows Selected');
  assert.match(await page.locator('#brushCard').textContent(), /Clerk/);
  assert.match(await page.locator('#brushCard').textContent(), /one boss per room/);

  // The tabs: each shows its own part.
  await page.locator('#rtabs [data-tab="doors"]').click();
  assert.ok(await page.locator('#doors').isVisible());
  assert.equal(await page.locator('#props').isVisible(), false);
  await page.locator('#rtabs [data-tab="room"]').click();
  assert.ok(await page.locator('#props').isVisible());
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => /A9 ·/.test(document.querySelector('#mapSel')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  assert.equal(await page.locator('#rtabs [data-tab="room"]').getAttribute('aria-selected'), 'true', 'the picked tab is remembered');
  assert.equal(await page.locator('#brushCats [data-cat="mini"]').getAttribute('aria-selected'), 'true', 'the kind chip is remembered');

  // The world map folds away and comes back.
  assert.ok(await page.locator('#map').isVisible());
  await page.locator('#mapToggle').click();
  assert.equal(await page.locator('#map').isVisible(), false);
  await page.locator('#mapToggle').click();
  assert.ok(await page.locator('#map').isVisible());
});

test('World › Rooms: the search box does anything — "new map" makes a map, a room id opens it, a switch flips, in either mode', { skip }, async t => {
  const { page, base } = await start(t);
  await go(page, `${base}/editor/rooms/?solo#room=A9`);
  await page.waitForFunction(() => /A9 ·/.test(document.querySelector('#mapSel')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  const search = page.locator('#brushSearch');

  // "new map": the top thing to do, and Enter opens the New map dialog.
  await search.fill('new map');
  assert.equal(await page.locator('#found .found-row').first().getAttribute('data-id'), 'new-map');
  assert.equal(await page.locator('#found .found-row.enter').getAttribute('data-id'), 'new-map', 'Enter is marked on New map');
  await search.press('Enter');
  await page.locator('dialog[open] h3', { hasText: 'New map' }).waitFor();
  assert.equal(await search.inputValue(), '', 'doing it clears the search');
  await page.locator('dialog[open] button', { hasText: 'Cancel' }).click();
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: HTTP_TIMEOUT_MS });

  // A room id opens that room; Enter over a brush name paints with the brush.
  await search.fill('c4');
  await search.press('Enter');
  await page.waitForFunction(() => /C4 ·/.test(document.querySelector('#mapSel')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  await search.fill('rock');
  assert.ok(await page.locator('#brushes [data-ch="#"].enter').isVisible(), 'Rock is the best match, marked for Enter');
  assert.equal(await page.locator('#found').isVisible(), true, 'the things to do still show above');

  // Art mode: Ctrl+F reaches the search, and a switch flips from it.
  await page.locator('#mArt').click();
  await search.fill('');
  await page.locator('#view').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+f');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'brushSearch', 'Ctrl+F focuses the search');
  const grid = await page.locator('#grid').isChecked();
  await page.keyboard.type('grid');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#grid').isChecked(), !grid, 'the grid switched');

  // The arrows walk the list; Esc clears it.
  await search.fill('door');
  await search.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.id), 'tab-doors');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#rtabs [data-tab="doors"]').getAttribute('aria-selected'), 'true', 'Doors opened');
  await search.fill('zzzz-nothing');
  await search.press('Escape');
  assert.equal(await search.inputValue(), '');
  assert.equal(await page.locator('#found').isVisible(), false);
});
