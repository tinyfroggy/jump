// BEG-17: a real-browser test of the Home-card press flows (BEG-1). Clicking "Make a level" /
// "New enemy" on a FRESH frame must reach the target page's new-thing dialog/form — the old
// press-on-existence code clicked the static #new button before the page module bound its
// handler, and the click vanished (button-existence unit tests in studio.test.mjs cannot see
// that race).
//
// Browser tests run wherever a browser exists: with PLAYWRIGHT_CORE set this file
// starts its own dev server (or uses JUMP_URL when one is already running) and
// launches Chromium itself — no manual server needed. Without PLAYWRIGHT_CORE there
// is no browser to run against, and the tests say so as a skip (the plain suite on a
// machine with no browser still gates the wiring itself through the non-browser
// studio tests in tests/editor/studio.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Finite, load-tolerant limit for the browser navigation (the dev-server readiness
// scanner pins this shape in every serve-kit test).
const HTTP_TIMEOUT_MS = 180000; // R-ART-10: load-tolerant like every dev-server test (dev-server-readiness.test.mjs)
const pw = process.env.PLAYWRIGHT_CORE;
const run = !!pw;

async function freshHome(t) {
  const { join } = await import('node:path');
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  let url = process.env.JUMP_URL;
  if (!url) {
    // The dev server in a throwaway copy: clicking through the real editor saves
    // (a new enemy, a new room), and those saves must land in the copy, never in
    // this tree's own js/works/custom-data.js.
    const { cpSync, mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const dir = mkdtempSync(join(tmpdir(), 'jump-studio-press-'));
    for (const d of ['js', 'editor', 'tools']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
    cpSync(join(ROOT, 'index.html'), join(dir, 'index.html'));
    const started = await startServe({ cwd: dir });
    assert.ok(started.up, `dev server starts for the browser test${started.log && started.log() ? `: ${started.log().slice(0, 300)}` : ''}`);
    t.after(() => { started.srv.kill(); rmSync(dir, { recursive: true, force: true }); });
    url = `http://127.0.0.1:${started.port}/`;
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext();
  t.after(() => ctx.close());
  const page = await ctx.newPage();
  // A cleared timer: one left running kept the process alive for minutes after both tests passed.
  let limit;
  try {
    await Promise.race([
      page.goto(`${url.replace(/\/$/, '')}/editor/`, { waitUntil: 'domcontentloaded', timeout: HTTP_TIMEOUT_MS }),
      new Promise((_, rej) => { limit = globalThis.setTimeout(() => rej(new Error(`editor page load exceeded ${HTTP_TIMEOUT_MS} ms`)), HTTP_TIMEOUT_MS); }),
    ]);
  } finally { clearTimeout(limit); }
  return page;
}

// Click a Home card once Home has loaded in its frame and drawn it: the frame locator waits for
// both. The iframe's src attribute is set long before either.
async function clickHomeCard(page, label) {
  await page.frameLocator('iframe.page.on').locator('button.make-card', { hasText: label }).click({ timeout: HTTP_TIMEOUT_MS });
}

async function visibleFrameState(page, selector) {
  return page.evaluate(sel => {
    for (const f of document.querySelectorAll('iframe.page.on')) {
      try {
        const el = f.contentDocument && f.contentDocument.querySelector(sel);
        if (el) return { found: true, open: el.open === true, text: (el.textContent || '').trim().slice(0, 80) };
      } catch { /* next frame */ }
    }
    return { found: false };
  }, selector);
}

test('BEG-1: Home "Make a level" opens the new-room dialog on a fresh frame', { skip: !run && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install (no browser available here; the test starts its own dev server when JUMP_URL is unset)' }, async t => {
  const page = await freshHome(t);
  await clickHomeCard(page, 'Make a level');
  // Waits for the Rooms page to load, boot and take the queued press; the assert below reports.
  await page.frameLocator('iframe.page.on').locator('dialog#dlg[open]').waitFor({ timeout: HTTP_TIMEOUT_MS }).catch(() => {});
  const dlg = await visibleFrameState(page, '#dlg');
  assert.deepEqual(dlg.open, true, `the new-room dialog opened (hash ${await page.evaluate(() => location.hash)}, dlg=${JSON.stringify(dlg)})`);
});

test('BEG-1: Home "New enemy" starts a new enemy on a fresh frame', { skip: !run && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install (no browser available here; the test starts its own dev server when JUMP_URL is unset)' }, async t => {
  const page = await freshHome(t);
  // The enemies already there, by paint key: the press must add one that is none of these,
  // however many the game ships.
  const before = await page.evaluate(async () => Object.keys((await import(`/js/works/custom-data.js?before=${Date.now()}`)).default.foes || {}));
  await clickHomeCard(page, 'New enemy');
  // The Enemies view as it stands: the paint keys under Yours, the selected one and its name box.
  const readEnemies = () => page.evaluate(() => {
    const keyOf = item => /^Enemy (\S+) ·/.exec(item?.querySelector('.sub')?.textContent || '')?.[1] || null;
    for (const f of document.querySelectorAll('iframe.page.on')) {
      const doc = f.contentDocument, list = doc?.querySelector('#enemyList');
      if (list) return { yours: [...list.querySelectorAll('.item:not(.game)')].map(keyOf), selected: keyOf(list.querySelector('.item.on')), name: doc.querySelector('#foeName')?.value ?? null };
    }
    return { yours: [], selected: null, name: null };
  });
  const isNew = m => !!m.selected && !before.includes(m.selected);
  let made = await readEnemies();
  for (const end = Date.now() + HTTP_TIMEOUT_MS; !isNew(made) && Date.now() < end; made = await readEnemies()) await page.waitForTimeout(100);
  const hash = await page.evaluate(() => location.hash);
  assert.match(hash, /#enemies/, `the Enemies view opened (hash ${hash})`);
  // The form the card press started, not an enemy that was already there.
  assert.ok(isNew(made), `a new enemy is selected (before=${JSON.stringify(before)}, view=${JSON.stringify(made)})`);
  assert.deepEqual([...made.yours].sort(), [...before, made.selected].sort(), 'the list gained exactly that one');
  assert.equal(made.name, 'New enemy', 'its form is open');
});
