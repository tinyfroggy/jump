// V8-persistence-1/2 in a real browser (auditor probes browser-erase-warnings.mjs and
// browser-rooms-absorb.mjs, tear-kit/v8-persistence/):
//   - PER-1: erase-and-delete is a page's FIRST save and the server answers it with a fresh
//     warning (an unsealed boss gate in C90). The warning must stay readable in the
//     "deleted… Saved." toast in Enemies, Bosses and Art — before the fix saveSections
//     toasted it alone, the handler's plain toast covered it in the same tick, and the
//     once-per-page marker was already spent, so no later save on the page showed it either.
//   - PER-2: in the Room editor, Ctrl+S inside the auto-save debounce must send ONE save
//     (absorb the pending auto-save) and never overlap a save in flight (shared queue).
//     The author is slowed 6 s in the sandbox so an overlap would be visible.
// Runs wherever a browser exists (PLAYWRIGHT_CORE set), like studio-wave8.browser.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';
import baseData from '../../js/works/custom-data.js';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { buildTemplate } from '../../editor/rooms/room-templates.js';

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
  return {
    ...base,
    rooms: {
      ...base.rooms,
      C90: { name: 'Gate room', rects: [[x, y, 1, 1]], map: bordered([[10, 12, 'G'], [11, 11, '2']]), params: {} },
      C91: { name: 'Next room', rects: [[x + 1, y, 1, 1]], map: bordered([]), params: {} },
    },
    doors: [...(base.doors || []), ['C90', 'C91', {}]],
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
    const { page, saved, isSavePost } = await openEditor(t, {
      seed: seedWithGate(leg.foe), path: `/editor/${leg.editor}/?solo`, ready: leg.ready,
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
      seen.some(x => /erased from C90/.test(x) && /does not seal/.test(x)),
      `the deleted… Saved toast carries the warning where a person can read it (saw: ${JSON.stringify(seen.map(x => x.slice(0, 120)))})`,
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
  await aimClick(5, 5); await aimClick(6, 5); await aimClick(7, 5);
  await page.waitForTimeout(400);
  const state = await page.evaluate(() => document.querySelector('#state')?.textContent || '');
  assert.match(state, /unsaved/, `painting dirtied the room (#state: ${state})`);
  const firstSave = page.waitForResponse(isSavePost, { timeout: HTTP_TIMEOUT_MS });
  await page.keyboard.press('Control+s');
  const resp = await firstSave;
  assert.equal(resp.status(), 200);
  // Past the 2.5 s debounce and the 6 s slowed author: a duplicate save would have started by now.
  await page.waitForTimeout(12000);
  assert.equal(starts.length, 1, `Ctrl+S inside the debounce sent exactly one save (starts: ${starts.length})`);
  assert.equal(ends.length, 1, 'the one save answered');
  assert.ok(starts[1] === undefined || starts[1] >= ends[0] - 250, 'no second save overlapped the first');
  const msg = await page.evaluate(() => document.querySelector('#msg')?.textContent || '');
  assert.match(msg, /Saved into the game/, `the manual save landed (${msg.slice(0, 120)})`);
  assert.ok(saved().overrides?.A1?.map, 'the painted edit reached the file');
});
