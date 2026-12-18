// V7-rooms-1 and V7-rooms-3 in the real Room editor (headless Chrome):
//  1. A manual Ctrl+S save keeps the undo history exactly like auto-save did. Before the
//     fix the manual save reloaded the page 500 ms after saving, and the footer went from
//     "undo 1" to "Nothing to undo" — the edit could no longer be undone. The saved file
//     itself must stay correct: the paint is in the file after Ctrl+S, and undoing after
//     the save changes only the editor (nothing is written until the next save).
//  2. A door buried under a raised floor (the painted floor rises over the whole doorway)
//     is not ticked "linked" on the Make-a-level checklist: the door step warns once,
//     naming the room, the edge, the rows, the neighbour and the cause. Clearing the tiles
//     in front of the door ticks it again. Strict checks refuse the buried room (no arrival
//     spot — see the unit tests in level-checklist.test.mjs); before this fix the checklist
//     ticked it anyway.
//
// Each test seeds its own dev-server sandbox (tests/support/serve-kit.mjs) with one new
// room A9 west of A1 with an editor door into it, auto-save off, so Ctrl+S is the manual
// path under test. Runs wherever a browser exists (PLAYWRIGHT_CORE set).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const HTTP_TIMEOUT_MS = 180000;
const pw = process.env.PLAYWRIGHT_CORE;
const skip = !pw && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install';

// A9 west of A1 (rects as in rooms-wayback.browser.test.mjs) with a plain start: rock
// border, floor from `floorTop` down, air above. The editor door to A1 is the default
// spec on A9's right edge: rows 12-15 (CH-5 .. CH-2), deep.
function seededWork(floorTop) {
  const map = Array.from({ length: 17 }, (_, r) =>
    Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= floorTop ? '#' : '.')).join(''));
  return {
    version: 1,
    rooms: { A9: { name: 'Annex', rects: [[0, 10, 1, 1]], map, params: {} } },
    overrides: {}, doors: [['A1', 'A9', {}]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
}

// V7BEGIN-1's tall shaft: two 1x4 rooms side by side far from the shipped map, doors in
// the top screen (rows 12-15), the west one's first plank at row 19 — the beginner shape
// whose top doors open over a drop.
function tallSeededWork() {
  const blankTall = extra => {
    const g = Array.from({ length: 68 }, (_, r) =>
      Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 66 ? '#' : '.')));
    for (const { c, r, ch } of extra) g[r][c] = ch;
    return g.map(l => l.join(''));
  };
  return {
    version: 1,
    rooms: {
      A9: { name: 'Deep Shaft', rects: [[40, 40, 1, 4]], map: blankTall([{ c: 1, r: 19, ch: '=' }, { c: 2, r: 19, ch: '=' }, { c: 3, r: 19, ch: '=' }]), params: {} },
      A10: { name: 'East Shaft', rects: [[41, 40, 1, 4]], map: blankTall([]), params: {} },
    },
    overrides: {}, doors: [['A9', 'A10', { cell: 0, off: 12, size: 4, deep: true }]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
}

// V7-BEG-1b's slab shape: the same tall pair, but the west room has a one-tile-wide rock
// slab standing just inside its top door (column 28, rows 15-65). The placed hero embeds
// in that tile and the physics push-out throws him away from the door; he falls past the
// opening. A one-tile feet-row check calls this a landing — the box model must not.
function tallSlabWork() {
  const blankTall = slab => Array.from({ length: 68 }, (_, r) =>
    Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 66 || (slab && c === 28 && r >= 15) ? '#' : '.')).join(''));
  return {
    version: 1,
    rooms: {
      A9: { name: 'Deep Shaft', rects: [[40, 40, 1, 4]], map: blankTall(true), params: {} },
      A10: { name: 'East Shaft', rects: [[41, 40, 1, 4]], map: blankTall(false), params: {} },
    },
    overrides: {}, doors: [['A9', 'A10', { cell: 0, off: 12, size: 4, deep: true }]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
}

// Poll a page predicate from Node every 250 ms until it holds or the shared 180 s bound
// expires — then fail with the page state that says WHICH phase never arrived (booted?
// guide steps? server line?) instead of a bare waitForFunction timeout (V9-FLAKE-1).
// Node-side polling does not depend on the page's requestAnimationFrame cadence, which
// the editor's own continuous draw loop and a starved host can both distort.
async function pollFor(page, fn, label) {
  const deadline = Date.now() + HTTP_TIMEOUT_MS;
  for (;;) {
    const v = await page.evaluate(fn).catch(() => null);
    if (v) return v;
    if (Date.now() >= deadline) {
      const state = await page.evaluate(() => ({
        booted: document.documentElement.dataset.booted || '',
        readyState: document.readyState,
        guideSteps: document.querySelectorAll('#levelGuide .lg-step').length,
        guideFirst: [...document.querySelectorAll('#levelGuide .lg-step')].slice(0, 2).map(e => (e.textContent || '').slice(0, 50)),
        server: document.querySelector('#server')?.textContent || '',
        hash: location.hash,
      })).catch(() => null);
      throw new Error(`${label} not seen within ${HTTP_TIMEOUT_MS / 1000} s (page state: ${JSON.stringify(state)})`);
    }
    await page.waitForTimeout(250);
  }
}

async function openSeededRoom(t, floorTop) {
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  const dir = gameSandbox('jump-save-buried-');
  mkdirSync(join(dir, 'tests/support'), { recursive: true });
  cpSync(join(ROOT, 'tests/support/harness.mjs'), join(dir, 'tests/support/harness.mjs'));
  const work = typeof floorTop === 'object' ? floorTop : seededWork(floorTop);
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(work)};\n`);
  const started = await startServe({ cwd: dir });
  t.after(() => { started.srv?.kill(); rmSync(dir, { recursive: true, force: true }); });
  assert.ok(started.up, 'dev server starts');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  await ctx.addInitScript(() => { localStorage.setItem('jump-editor-autosave', 'off'); });
  const page = await ctx.newPage();
  // One shared load-tolerant bound (R-ART-10) for every page/navigation wait: a smaller
  // Playwright default silently wins over the 180 s race around goto below and flaked at
  // load ~25 (V8-TST-3).
  page.setDefaultTimeout(HTTP_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(HTTP_TIMEOUT_MS);
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', d => d.accept().catch(() => {}));
  await Promise.race([
    page.goto(`http://127.0.0.1:${started.port}/editor/rooms/?solo#room=A9`, { waitUntil: 'load' }),
    new Promise((_, rej) => globalThis.setTimeout(() => rej(new Error('editor page load timed out')), HTTP_TIMEOUT_MS).unref()),
  ]);
  // Wait for the editor's own boot signal (V9-FLAKE-1): markBooted() fires at the end of
  // boot(), after openRoom()->renderGuide(), so the guide steps already exist when this
  // returns. Before, this helper returned on the static #view canvas + a fixed 2.5 s
  // settle, and each test's first guide wait carried the whole module-graph/boot time
  // inside one rAF-polled waitForFunction — at full-suite load that single 180 s expired
  // (V7-rooms-3) while the page was merely still booting. Boot now has its own 180 s
  // phase, polled from Node (see pollFor), starting as early as possible.
  await pollFor(page, () => document.documentElement.dataset.booted === '1', 'editor boot (markBooted)');
  const skipBtn = page.getByRole('button', { name: 'Skip' }).first();
  if (await skipBtn.count()) await skipBtn.click().catch(() => {});
  await page.waitForTimeout(400);
  return { page, dir, pageErrors };
}

// Aim at room tile (c, r) on the #view canvas using the footer's position readout, the
// way a person would (calibrated from the page itself, viewport-independent).
async function aim(page, c, r) {
  const box = await page.locator('#view').boundingBox();
  let x = box.x + box.width / 2, y = box.y + box.height / 2;
  for (let i = 0; i < 25; i++) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(30);
    const at = await page.locator('#at').innerText().catch(() => '');
    const m = /(-?\d+),\s*(-?\d+)\s*$/.exec(at);
    if (!m) { x = box.x + box.width / 2; y = box.y + box.height / 2; await page.keyboard.press('0'); continue; }
    const dc = c - +m[1], dr = r - +m[2];
    if (!dc && !dr) return { x, y, ok: true };
    const zv = await page.locator('#zoomv').innerText().catch(() => '100%');
    const z = parseInt(zv.replace(/\D/g, ''), 10) / 100 || 1;
    x += dc * 16 * z; y += dr * 16 * z;
  }
  return { x, y, ok: false };
}

async function paint(page, c0, r0, c1, r1) {
  const a = await aim(page, c0, r0);
  assert.ok(a.ok, `aimed at ${c0},${r0}`);
  await page.mouse.down();
  const b = await aim(page, c1, r1);
  assert.ok(b.ok, `aimed at ${c1},${r1}`);
  await page.mouse.up();
  await page.waitForTimeout(300);
}

async function brush(page, ch) {
  const ok = await page.evaluate(cc => {
    document.activeElement?.blur();
    const btn = document.querySelector(`#brushes .brush[data-ch="${CSS.escape(cc)}"]`);
    if (btn) { btn.click(); return true; }
    return false;
  }, ch);
  assert.ok(ok, `brush ${ch} exists`);
  await page.waitForTimeout(150);
}

// The tile at (c, r) in room A9 as the editor holds it, read through its reload draft.
async function draftTile(page, c, r) {
  return page.evaluate(([cc, rr]) => {
    const d = JSON.parse(localStorage.getItem('jump-editor:room-draft:rooms') || 'null');
    const g = d && ((d.sections.rooms.A9 || d.sections.overrides.A9 || {}).map || null);
    return g ? String(g[rr]).charAt(cc) : null;
  }, [c, r]);
}

const undoDepth = page => page.locator('#undoDepth').innerText().catch(() => '');

test('V7-rooms-1: Ctrl+S keeps undo history, and the saved file stays correct', { skip }, async t => {
  const { page, dir, pageErrors } = await openSeededRoom(t, 15);
  await brush(page, '#');
  await paint(page, 12, 10, 12, 10);
  await pollFor(page, () => document.querySelector('#undoDepth')?.textContent.includes('undo 1'), 'undo depth 1');
  await pollFor(page, () => {
    const d = JSON.parse(localStorage.getItem('jump-editor:room-draft:rooms') || 'null');
    const g = d && ((d.sections.rooms.A9 || {}).map || null);
    return g && String(g[10]).charAt(12) === '#';
  }, 'paint in reload draft');
  assert.equal(await draftTile(page, 12, 10), '#', 'the paint is in the editor');

  await page.keyboard.press('Control+s');
  // Exactly 'saved' (the unsaved label "● unsaved changes" contains "saved" as a substring).
  await pollFor(page, () => document.querySelector('#state')?.textContent.trim() === 'saved', 'saved state');
  await page.waitForTimeout(2500); // the old reload fired 500 ms after the save landed
  assert.match(await undoDepth(page), /undo 1/, 'undo history survives a manual save (no reload)');
  assert.match(await page.locator('#undo').getAttribute('title'), /Undo: paint/, 'the same undo step is still there');

  // The saved file holds the paint exactly as saved (poll: under full-suite load the
  // server's write can lag the editor's 'saved' state).
  let importN = 0;
  const savedTile = async () => {
    try {
      const data = (await import(join(dir, 'js/works/custom-data.js') + `?v=${Date.now()}-${importN++}`)).default;
      const row = data.rooms.A9.map[10];
      return Array.isArray(row) ? row[12] : row.charAt(12);
    } catch { return null; }
  };
  const deadline = Date.now() + HTTP_TIMEOUT_MS;
  while ((await savedTile()) !== '#' && Date.now() < deadline) await page.waitForTimeout(500);
  assert.equal(await savedTile(), '#', 'the saved room has the painted tile');

  // Undo after the save restores the pre-edit tile in the editor, and writes nothing:
  // the file still holds the saved paint until the next save.
  await page.keyboard.press('Control+z');
  await pollFor(page, () => {
    const d = JSON.parse(localStorage.getItem('jump-editor:room-draft:rooms') || 'null');
    const g = d && ((d.sections.rooms.A9 || {}).map || null);
    return g && String(g[10]).charAt(12) === '.';
  }, 'undo in reload draft');
  assert.match(await undoDepth(page), /redo 1/, 'the undone step is redoable');
  assert.deepEqual(pageErrors, [], 'no page errors');
});

test('V7-rooms-3: a buried door is not ticked; clearing the tiles in front of it ticks it', { skip }, async t => {
  const { page, pageErrors } = await openSeededRoom(t, 11); // floor raised over the doorway (rows 12-15)
  const doorStep = () => page.evaluate(() => {
    const steps = [...document.querySelectorAll('#levelGuide .lg-step')];
    const el = steps.find(s => /Link it with a door/.test(s.textContent || ''));
    return el ? { text: el.textContent || '', cls: el.className || '', title: el.title || '' } : null;
  });
  await pollFor(page, () => [...document.querySelectorAll('#levelGuide .lg-step')].some(s => /Link it with a door/.test(s.textContent || '')), 'door guide step');
  await page.waitForTimeout(800);
  let s = await doorStep();
  assert.match(s.cls, /warn/, 'the door step warns instead of ticking');
  assert.doesNotMatch(s.text, /✓/, 'a buried door is not ticked as linked');
  assert.match(s.text, /the floor covers this door/);
  assert.match(s.text, /right edge of A9, rows 12–15 \(door to A1\)/, 'names the room, edge, rows and neighbour');

  // Clear the tiles in front of the door (two columns just inside it, rows 11-15):
  // the doorway can be walked through again, so the tick comes back.
  await brush(page, '.');
  await paint(page, 27, 11, 28, 15);
  await pollFor(page, () => {
    const steps = [...document.querySelectorAll('#levelGuide .lg-step')];
    const el = steps.find(x => /Link it with a door/.test(x.textContent || ''));
    return el && /✓/.test(el.textContent || '');
  }, 'door step ticked');
  s = await doorStep();
  assert.doesNotMatch(s.cls, /warn/, 'the warning clears when the doorway is clear');
  assert.deepEqual(pageErrors, [], 'no page errors');
});

// V7BEGIN-1: the tall shaft's top door opens over a drop (first plank at row 19, feet row
// 16 bare): the checklist must warn once, naming the door and the ledge, instead of
// ticking it — doors.test.mjs refuses this crossing in `npm run check`. Painting the
// ledge plank at row 16 just inside the door ticks it again.
test('V7BEGIN-1: a tall room door over a drop warns to add a ledge; painting the ledge ticks it', { skip }, async t => {
  const { page, pageErrors } = await openSeededRoom(t, tallSeededWork());
  const doorStep = () => page.evaluate(() => {
    const steps = [...document.querySelectorAll('#levelGuide .lg-step')];
    const el = steps.find(s => /Link it with a door/.test(s.textContent || ''));
    return el ? { text: el.textContent || '', cls: el.className || '', title: el.title || '' } : null;
  });
  await pollFor(page, () => [...document.querySelectorAll('#levelGuide .lg-step')].some(s => /Link it with a door/.test(s.textContent || '')), 'door guide step');
  await page.waitForTimeout(800);
  let s = await doorStep();
  assert.match(s.cls, /warn/, 'the door step warns instead of ticking');
  assert.doesNotMatch(s.text, /✓/, 'a door over a drop is not ticked as linked');
  assert.match(s.text, /opens over a drop/);
  assert.match(s.text, /right edge of A9, rows 12–15 \(door to A10\)/, 'names the room, edge, rows and neighbour');
  assert.match(s.text, /Add a ledge under this door/);
  assert.match(s.text, /at row 16/, 'names the feet row for the ledge');

  // Paint the ledge: planks at row 16 just inside the door (cols 26-28; the inside tile
  // is 28). Dragging in from inside the room paints into the door frame's inner column.
  await brush(page, '=');
  await paint(page, 26, 16, 28, 16);
  await pollFor(page, () => {
    const steps = [...document.querySelectorAll('#levelGuide .lg-step')];
    const el = steps.find(x => /Link it with a door/.test(x.textContent || ''));
    return el && /✓/.test(el.textContent || '');
  }, 'door step ticked');
  s = await doorStep();
  assert.doesNotMatch(s.cls, /warn/, 'the warning clears when the ledge is painted');
  assert.deepEqual(pageErrors, [], 'no page errors');
});

// V7-BEG-1b: a one-tile-wide rock slab standing just inside the door (its top tile is the
// opening's bottom row) embeds the hero placed there; the physics push-out throws him
// away from the door and he falls past the opening (doors.test refuses the crossing).
// The feet tile below the slab is rock, so a one-tile check called this a landing.
// Clearing the slab's top tile lets the hero walk through: the tick comes back.
test('V7-BEG-1b: a thin slab inside the door warns like the crossing check; clearing its top tile ticks it', { skip }, async t => {
  const { page, pageErrors } = await openSeededRoom(t, tallSlabWork());
  const doorStep = () => page.evaluate(() => {
    const steps = [...document.querySelectorAll('#levelGuide .lg-step')];
    const el = steps.find(s => /Link it with a door/.test(s.textContent || ''));
    return el ? { text: el.textContent || '', cls: el.className || '', title: el.title || '' } : null;
  });
  await pollFor(page, () => [...document.querySelectorAll('#levelGuide .lg-step')].some(s => /Link it with a door/.test(s.textContent || '')), 'door guide step');
  await page.waitForTimeout(800);
  let s = await doorStep();
  assert.match(s.cls, /warn/, 'the door step warns instead of ticking');
  assert.doesNotMatch(s.text, /✓/, 'a slabbed door is not ticked as linked');
  assert.match(s.text, /opens over a drop/);
  assert.match(s.text, /right edge of A9, rows 12–15 \(door to A10\)/);

  // Clear the slab's top tile (28,15) — drag into the door frame's inner column from inside.
  await brush(page, '.');
  await paint(page, 27, 15, 28, 15);
  await pollFor(page, () => {
    const steps = [...document.querySelectorAll('#levelGuide .lg-step')];
    const el = steps.find(x => /Link it with a door/.test(x.textContent || ''));
    return el && /✓/.test(el.textContent || '');
  }, 'door step ticked');
  s = await doorStep();
  assert.doesNotMatch(s.cls, /warn/, 'the warning clears when the slab top is cleared');
  assert.deepEqual(pageErrors, [], 'no page errors');
});
