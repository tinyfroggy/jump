// V8-persistence-1/2 in a real browser (auditor probes browser-erase-warnings.mjs and
// browser-rooms-absorb.mjs, tear-kit/v8-persistence/):
//   - PER-1: erase-and-delete is a page's FIRST save and the server answers it with a fresh
//     warning (an unsealed boss gate in C90). The warning must stay readable in the
//     "deleted… Saved." toast in Enemies, Bosses and Art — before the fix saveSections
//     toasted it alone, the handler's plain toast covered it in the same tick, and the
//     once-per-page marker was already spent, so no later save on the page showed it either.
//   - PER-2: in the Room editor, Ctrl+S inside the auto-save debounce must send ONE save
//     (absorb the pending auto-save) and never overlap a save in flight (shared queue).
//     The author is slowed 6 s in the sandbox so an overlap would be visible. "Inside the
//     debounce" is made true by construction (V9-FLAKE-2): the test holds the mouse down
//     (the auto-saver never sends while held) after a fresh paint, instead of racing the
//     2.5 s timer with sleeps/evaluates that full-suite load can stretch past it.
// Runs wherever a browser exists (PLAYWRIGHT_CORE set), like studio-wave8.browser.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';
import baseData from '../../js/works/custom-data.js';
import { MAPS } from '../../js/works/room-maps.js';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { buildTemplate } from '../../editor/rooms/room-templates.js';
import { allMaps, roomsUsingGlyph } from '../../editor/shared/foe-core.js';

const HTTP_TIMEOUT_MS = 180000; // R-ART-10
const pw = process.env.PLAYWRIGHT_CORE;
const skip = !pw && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install';

// A free horizontal pair of room slots, as in the auditor's diff-prop (no shipped rect there).
const cells = Object.values(RECTS).flat();
const free = (x, y) => !cells.some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h);
const SPOT = (() => {
  for (let y = 30; y < 60; y++) for (let x = 30; x < 60; x++) if (free(x, y) && free(x + 1, y)) return [x, y];
  throw new Error('no free room spot');
})();

function seedWithGate(foe) {
  const [x, y] = SPOT;
  const bordered = extra => {
    const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) => (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2) ? '#' : '.'));
    for (const [c, r, ch] of extra) g[r][c] = ch;
    return g.map(l => l.join(''));
  };
  // A boss gate 'G' ringed by air does not seal: the author warns about it on every save.
  const base = structuredClone(baseData);
  // A controlled world (V9-BEG-1): this copy's own data is the test's starting point, and a
  // beginner's first enemy (glyph 2) is legitimately painted in their rooms — inherited
  // placements would put their rooms in the erase toast ("erased from A10, C90"), which a
  // literal `/erased from C90/` can never match. Strip glyph-2 placements (and their
  // tunings) from every inherited room/override so C90 is the only room placing foe 2, and
  // guarantee the bell_flayed drawing the legs' foe is drawn with (a beginner may have
  // renamed or deleted the shipped drawing in their copy).
  const stripGlyph2 = section => {
    for (const room of Object.values(section || {})) {
      if (!room || typeof room !== 'object') continue;
      if (Array.isArray(room.map)) room.map = room.map.map(row => Array.isArray(row) ? row.map(ch => ch === '2' ? '.' : ch) : String(row).split('2').join('.'));
      if (room.foeParams && typeof room.foeParams === 'object') {
        delete room.foeParams['2'];
        if (!Object.keys(room.foeParams).length) delete room.foeParams;
      }
    }
  };
  stripGlyph2(base.rooms);
  stripGlyph2(base.overrides);
  if (!base.sprites?.bell_flayed) {
    const anyDrawing = Object.values(base.sprites || {})[0];
    base.sprites = {
      ...(base.sprites || {}),
      bell_flayed: anyDrawing ? structuredClone(anyDrawing) : { palette: { '.': null, a: '#171931', b: '#ffca42' }, kind: 'enemy', fps: 6, facesLeft: true, frames: [['aaaa', 'abba', 'abba', 'aaaa']] },
    };
  }
  return {
    ...base,
    rooms: {
      ...base.rooms,
      C90: { name: 'Gate room', rects: [[x, y, 1, 1]], map: bordered([[10, 12, 'G'], [11, 11, '2']]), params: {} },
      C91: { name: 'Next room', rects: [[x + 1, y, 1, 1]], map: bordered([]), params: {} },
    },
    doors: [...(base.doors || []).filter(d => !(Array.isArray(d) && ((d[0] === 'C90' && d[1] === 'C91') || (d[0] === 'C91' && d[1] === 'C90')))), ['C90', 'C91', {}]],
    foes: { ...base.foes, 2: foe },
  };
}

async function openEditor(t, { seed, path, ready, auto = false, slowAuthor = 0 }) {
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  const dir = gameSandbox('jump-v8per-');
  const file = join(dir, 'js/works/custom-data.js');
  writeFileSync(file, `export default ${JSON.stringify(seed)};\n`);
  if (slowAuthor) {
    const tool = join(dir, 'tools/works/author-works.mjs');
    writeFileSync(tool, 'await new Promise(r => setTimeout(r, 6000));\n' + readFileSync(tool, 'utf8').replace(/^#!.*\n/, ''));
  }
  const started = await startServe({ cwd: dir });
  t.after(() => { started.srv?.kill(); rmSync(dir, { recursive: true, force: true }); });
  assert.ok(started.up, 'dev server starts');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  await ctx.addInitScript(on => { localStorage.setItem('jump-editor-autosave', on ? 'on' : 'off'); }, auto);
  const page = await ctx.newPage();
  // One shared load-tolerant bound (R-ART-10) for every page/navigation wait: a smaller
  // Playwright default silently wins over the 180 s race around goto below (V8-TST-3).
  page.setDefaultTimeout(HTTP_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(HTTP_TIMEOUT_MS);
  page.on('dialog', d => d.accept());
  const url = `http://127.0.0.1:${started.port}${path}`;
  await Promise.race([
    page.goto(url, { waitUntil: 'load' }),
    new Promise((_, rej) => globalThis.setTimeout(() => rej(new Error('editor page load timed out')), HTTP_TIMEOUT_MS).unref()),
  ]);
  await page.locator(ready).first().waitFor();
  await page.waitForTimeout(600);
  const saved = () => { const t = readFileSync(file, 'utf8'); return JSON.parse(t.slice(t.indexOf('{', t.search(/^export default/m)), t.lastIndexOf('}') + 1)); };
  const isSavePost = r => {
    const req = typeof r.request === 'function' ? r.request() : r; // a Response wraps its Request; a Request is itself
    return req.url().includes('/__dev/custom') && req.method() === 'POST' && !(req.postData() || '').includes('"check":true');
  };
  return { page, saved, isSavePost };
}

// Poll the toast the way a reader could see it (the auditor collected at 120 ms).
async function collectToasts(page, ms) {
  const seen = [];
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const t = await page.evaluate(() => { const e = document.getElementById('toast'); return e && e.classList.contains('show') ? e.textContent : ''; }).catch(() => '');
    if (t && seen[seen.length - 1] !== t) seen.push(t);
    await page.waitForTimeout(150);
  }
  return seen;
}

const ERASE_LEGS = [
  {
    editor: 'enemies', foe: { name: 'Two', base: 'crawler', hp: 20, sprite: 'bell_flayed', air: false, size: 1 },
    ready: '#foeName',
    open: async page => {
      await page.getByText('Two', { exact: false }).first().click();
      await page.waitForFunction(() => (document.querySelector('#foeName')?.value || '').includes('Two'), null, { timeout: HTTP_TIMEOUT_MS });
      await page.locator('button[title="Remove this enemy from the game"]').click();
    },
    eraseButton: /Erase from .* and delete/,
  },
  {
    editor: 'bosses', foe: { name: 'Two Boss', base: 'bulwark', hp: 30, sprite: 'bell_flayed', tier: 'boss', boss: true, air: false, size: 1 },
    ready: '#bossName',
    open: async page => {
      await page.getByText('Two Boss', { exact: false }).first().click();
      await page.waitForTimeout(400);
      await page.locator('button[title="Delete this boss"]').click();
    },
    eraseButton: /Erase from .* and delete/,
  },
  {
    editor: 'art', foe: { name: 'Two', base: 'crawler', hp: 20, sprite: 'bell_flayed', air: false, size: 1 },
    ready: '#list',
    open: async page => {
      await page.locator('#list .item[title^="bell_flayed"]').first().click();
      await page.waitForFunction(() => /2 · Two/.test(document.querySelector('#foe')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
      // The Remove button is icon-only (its label is visually hidden), so click the real
      // button element directly instead of Playwright's visibility-gated click.
      await page.evaluate(() => {
        const row = [...document.querySelectorAll('#foe .row')].find(e => e.textContent.includes('2 · Two'));
        row?.querySelector('button[aria-label="Remove"]')?.click();
      });
    },
    eraseButton: /Erase from .* and remove/,
  },
];

for (const leg of ERASE_LEGS) {
  test(`V8-persistence-1: ${leg.editor} erase-and-delete keeps the server warning readable in its Saved toast`, { skip }, async t => {
    const seed = seedWithGate(leg.foe);
    // The rooms the erase must name, computed from the seed this test built (the product's
    // own placement rule over seed rooms/overrides on the shipped maps) — never a literal:
    // a beginner's world legitimately places glyph 2 in more rooms than C90 (V9-BEG-1).
    const erasedFrom = roomsUsingGlyph(allMaps(seed, MAPS), '2');
    assert.ok(erasedFrom.includes('C90'), `the fixture gate room places foe 2 (computed erased-from: ${erasedFrom.join(', ')})`);
    const { page, saved, isSavePost } = await openEditor(t, {
      seed, path: `/editor/${leg.editor}/?solo`, ready: leg.ready,
    });
    const respP = page.waitForResponse(isSavePost, { timeout: HTTP_TIMEOUT_MS });
    await leg.open(page);
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: leg.eraseButton }).click();
    const resp = await respP;
    const body = await resp.json().catch(() => ({}));
    assert.equal(resp.status(), 200);
    assert.equal(body.ok, true, `erase save lands: ${JSON.stringify(body.errors || [])}`);
    assert.ok((body.warnings || []).some(w => /does not seal/.test(w)), `the save carried the gate warning: ${JSON.stringify(body.warnings || [])}`);
    const seen = await collectToasts(page, 5000);
    assert.ok(
      seen.some(x => x.includes(`erased from ${erasedFrom.join(', ')}`) && /does not seal/.test(x)),
      `the deleted… Saved toast carries the warning where a person can read it (expected "erased from ${erasedFrom.join(', ')}" with the gate warning in the same toast; saw: ${JSON.stringify(seen.map(x => x.slice(0, 120)))})`,
    );
    assert.equal(saved().foes?.[2], undefined, 'foe 2 is gone on disk (no loss)');
  });
}

test('V9-COV-3: home, "Add it to my work" keeps the fresh server warning readable (not overwritten, no reload over it)', { skip }, async t => {
  const { page, saved, isSavePost } = await openEditor(t, {
    seed: seedWithGate({ name: 'Two', base: 'crawler', hp: 20, sprite: 'bell_flayed', air: false, size: 1 }),
    path: '/editor/home/?solo', ready: '#openShared',
  });
  const shared = {
    version: 1,
    rooms: { B9: { name: 'Friend Annex', rects: [[0, 10, 1, 1]], map: buildTemplate('hub', { w: 1, h: 1, doors: [{ side: 'R', wall: 29, a: 12, b: 15, deep: true }] }), params: {} } },
    overrides: {}, doors: [['A1', 'B9', {}]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
  const respP = page.waitForResponse(isSavePost, { timeout: HTTP_TIMEOUT_MS });
  const chooserP = page.waitForEvent('filechooser', { timeout: HTTP_TIMEOUT_MS });
  await page.locator('#openShared').click();
  const chooser = await chooserP;
  await chooser.setFiles({ name: 'friend.jump-map.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(shared)) });
  await page.locator('.share-preview button', { hasText: 'Add it to my work' }).click();
  const resp = await respP;
  const body = await resp.json().catch(() => ({}));
  assert.equal(body.ok, true, `the add save lands: ${JSON.stringify(body.errors || [])}`);
  assert.ok((body.warnings || []).some(w => /does not seal/.test(w)), `the save carried the gate warning: ${JSON.stringify(body.warnings || [])}`);
  assert.ok(saved().rooms?.B9, 'B9 landed in the saved work');
  // The page must not reload over the unread warning: still open past the old
  // 1.5 s reload point (checked first, so a reload-over-warning fails fast).
  await page.waitForTimeout(2500);
  assert.equal(await page.locator('.share-preview[open]').count(), 1, 'no reload over the unread warning');
  // The warning is readable in the dialog itself (persistent), and in the toast too —
  // the success toast must not overwrite it in the same tick (V9-COV-3).
  assert.match(await page.locator('.share-preview .msg').innerText(), /does not seal/, 'the dialog lists the fresh server warning');
  const toastText = await page.evaluate(() => document.querySelector('#toast')?.textContent || '');
  assert.match(toastText, /does not seal/, `the toast carries the warning, not just “Added…”: ${toastText}`);
});

test('V8-persistence-2: Rooms Ctrl+S inside the auto-save debounce sends once and never overlaps', { skip }, async t => {
  const { page, saved, isSavePost } = await openEditor(t, {
    seed: structuredClone(baseData), path: '/editor/rooms/?solo', ready: '#view', auto: true, slowAuthor: 6000,
  });
  await page.waitForTimeout(2000);
  assert.equal(await page.evaluate(() => document.querySelector('#autosave')?.checked), true, 'auto-save is on');
  const starts = [], ends = [];
  page.on('request', r => { if (isSavePost(r)) starts.push(Date.now()); });
  page.on('response', r => { if (isSavePost(r)) ends.push(Date.now()); });
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const brushed = await page.evaluate(() => { const b = document.querySelector('#brushes .brush[data-ch="#"]'); if (b) { b.click(); return true; } return false; });
  assert.equal(brushed, true, 'rock brush picked');
  await page.waitForTimeout(200);
  const aimClick = async (c, r) => {
    const box = await page.locator('#view').boundingBox();
    let x = box.x + box.width / 2, y = box.y + box.height / 2;
    for (let i = 0; i < 40; i++) {
      await page.mouse.move(x, y); await page.waitForTimeout(30);
      const t = await page.evaluate(() => document.querySelector('#at')?.textContent || '');
      const m = /(-?\d+),\s*(-?\d+)\s*$/.exec(t);
      if (!m) { await page.keyboard.press('0'); continue; }
      const dc = c - +m[1], dr = r - +m[2];
      if (!dc && !dr) break;
      const z = parseInt(((await page.evaluate(() => document.querySelector('#zoomv')?.textContent || '')) || '').replace(/\D/g, ''), 10) / 100 || 1;
      x += dc * 16 * z; y += dr * 16 * z;
    }
    await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up(); await page.waitForTimeout(150);
  };
  await aimClick(5, 5); await aimClick(6, 5);
  const state = await page.evaluate(() => document.querySelector('#state')?.textContent || '');
  assert.match(state, /unsaved/, `painting dirtied the room (#state: ${state})`);
  // Make "Ctrl+S inside the debounce" true by construction (V9-FLAKE-2) instead of racing
  // the 2.5 s auto-save timer with fixed sleeps and evaluates between the last paint and
  // Ctrl+S: under full-suite load those gaps alone could exceed the debounce, the auto-save
  // fired first, and the queued manual save legitimately became a second (serialized)
  // start — the queue behaved, the premise didn't. The auto-saver never sends while a
  // mouse button is held (it defers, common.js autoSaver), so: paint a fresh tile (a new
  // poke starts the debounce), immediately hold the mouse down with no sleeps in between,
  // and confirm no save started in that gap. If a save ever slips in before the hold
  // engages, release, let it land, and repaint a fresh tile on the next attempt — the
  // counted Ctrl+S below is always pressed while a poke is provably still pending.
  let tile = 7, held = false;
  for (let attempt = 0; attempt < 5 && !held; attempt++) {
    const baseStarts = starts.length;
    await aimClick(tile, 5); tile++;
    await page.mouse.down();
    await page.waitForTimeout(300); // let any already-sent save's request event reach the listeners
    if (starts.length === baseStarts) held = true;
    else {
      await page.mouse.up();
      const landDeadline = Date.now() + HTTP_TIMEOUT_MS;
      while (ends.length < starts.length && Date.now() < landDeadline) await page.waitForTimeout(250);
    }
  }
  assert.ok(held, 'the auto-save debounce was still pending when the mouse was held (no save had started)');
  const manualBase = starts.length;
  const firstSave = page.waitForResponse(isSavePost, { timeout: HTTP_TIMEOUT_MS });
  await page.keyboard.press('Control+s');
  const resp = await firstSave;
  assert.equal(resp.status(), 200);
  await page.mouse.up(); // release the hold only after the manual save landed (its absorb already cancelled the pending auto-save)
  // Past the 2.5 s debounce and the 6 s slowed author: a duplicate save would have started by now.
  await page.waitForTimeout(12000);
  assert.equal(starts.length, manualBase + 1, `Ctrl+S inside the debounce sent exactly one save (starts: ${starts.length}, before Ctrl+S: ${manualBase})`);
  assert.equal(ends.length, starts.length, 'every save answered');
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] >= ends[i - 1] - 250, `save ${i + 1} overlapped the previous one`);
  const msg = await page.evaluate(() => document.querySelector('#msg')?.textContent || '');
  assert.match(msg, /Saved into the game/, `the manual save landed (${msg.slice(0, 120)})`);
  assert.ok(saved().overrides?.A1?.map, 'the painted edit reached the file');
});
