// V6-tests-4: the way-back check's browser wiring end to end — the Room editor asks a real
// Web Worker (editor/rooms/way-back-worker.js over editor/rooms/way-back.js, with the
// harness's browser branch loading the game headless), and the answer lands on the
// "Make a level" checklist. With that wiring broken (wayBack passed as null, the worker
// answering unavailable, the harness branch throwing) every Node test still passed: the
// pure check and the checklist were covered, the browser path between them was not.
//
// Each test seeds its own dev-server sandbox with one new room west of A1 (A9, with an
// editor door into A1, so the editor derives a right-hand doorway near the floor) — the
// hub template room, and the trapped variant from room-templates-wayback.test.mjs (legs
// closing a box under the middle platform that you can jump into and never leave).
//
// Runs wherever a browser exists (PLAYWRIGHT_CORE set, as in studio-wave8.browser.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';
import { buildTemplate } from '../../editor/rooms/room-templates.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

// Finite, load-tolerant limits (the dev-server readiness scanner pins this shape).
const HTTP_TIMEOUT_MS = 180000; // R-ART-10
const pw = process.env.PLAYWRIGHT_CORE;
const skip = !pw && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install';

const CW = 30, CH = 17;
// The doorway the editor derives for A9 (west of A1): right wall, near the floor.
const DOOR_R = [{ side: 'R', wall: CW - 1, a: CH - 5, b: CH - 2, deep: true }];

function seededRoom(trap) {
  const open = buildTemplate('hub', { w: 1, h: 1, doors: DOOR_R });
  let map = open;
  if (trap) {
    const mid = Math.floor(CH / 2), m0 = open[mid].indexOf('#', 1), m1 = open[mid].lastIndexOf('#', CW - 2);
    map = open.map((line, r) => (r < mid + 2 || r > mid + 4 ? line : [...line].map((ch, c) => (c === m0 || c === m0 + 1 || c === m1 - 1 || c === m1 ? '#' : ch)).join('')));
  }
  return {
    version: 1,
    rooms: { A9: { name: trap ? 'Trap Annex' : 'Coming-Back Annex', rects: [[0, 10, 1, 1]], map, params: {} } },
    overrides: {}, doors: [['A1', 'A9', {}]], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
}

async function openSeededRoom(t, trap) {
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  const dir = gameSandbox('jump-wayback-');
  // The worker loads the headless game through tests/support/harness.mjs in the browser,
  // and gameSandbox does not copy tests/ — without it the worker answers "unavailable"
  // and the step below never leaves its default state.
  mkdirSync(join(dir, 'tests/support'), { recursive: true });
  cpSync(join(ROOT, 'tests/support/harness.mjs'), join(dir, 'tests/support/harness.mjs'));
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(seededRoom(trap))};\n`);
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
  await page.locator('#levelGuide .lg-step').first().waitFor();
  return page;
}

// The checklist's way-back step as rendered: its label text, classes and title (a done
// step carries its hint in the title; a warning step shows the hint inline).
async function wayBackStep(page) {
  return page.evaluate(() => {
    const steps = [...document.querySelectorAll('#levelGuide .lg-step')];
    const el = steps.find(s => /way back|trap with no way back/.test(s.textContent || ''));
    return el ? { text: el.textContent || '', cls: el.className || '', title: el.title || '' } : null;
  });
}

// Poll for the expected terminal step, but fail fast on the terminal opposite answer: once the
// worker has answered for this (unedited) room, the step is settled — done for a clean room,
// warn for a trapped one — so the opposite terminal state will never flip on its own. Waiting out
// the full 180 s there only delays the diagnosis; the generous wait stays for slow-but-correct
// answers (still 'checking', or the not-yet-checked default step).
async function waitForWayBack(page, done, what, wrong) {
  let last = null;
  for (const end = Date.now() + HTTP_TIMEOUT_MS; Date.now() < end; last = await wayBackStep(page)) {
    if (last && done(last)) return last;
    if (last && wrong && wrong(last)) {
      assert.fail(`the way-back check reached the wrong terminal answer while waiting for ${what} (last step: ${JSON.stringify(last)})`);
    }
    await page.waitForTimeout(250);
  }
  assert.fail(`the way-back check never reached ${what} (last step: ${JSON.stringify(last)})`);
}

test('V6-tests-4: a room with a trap shows the way-back warning from the worker', { skip }, async t => {
  const page = await openSeededRoom(t, true);
  const step = await waitForWayBack(page,
    s => s.cls.includes('warn') && s.text.includes('Warning: a trap with no way back out'),
    'the trap warning',
    // Terminal wrong answer for a trapped room: checked-done, no warning.
    s => s.cls.includes('done') || s.title.includes('Checked: from every spot you can reach'));
  assert.match(step.text, /Add steps or platforms there/, 'the warning says how to fix it');
});

test('V6-tests-4: a room with no trap ticks the way-back step done, with no warning', { skip }, async t => {
  const page = await openSeededRoom(t, false);
  const step = await waitForWayBack(page,
    s => s.cls.includes('done') && s.title.includes('Checked: from every spot you can reach'),
    'the checked-done way-back step',
    // Terminal wrong answer for a clean room: the trap warning.
    s => s.cls.includes('warn') || s.text.includes('Warning: a trap with no way back out'));
  assert.doesNotMatch(step.text, /Warning: a trap/, 'no trap warning on a room you can leave');
  assert.equal(step.cls.includes('warn'), false, 'not shown as a warning');
});
