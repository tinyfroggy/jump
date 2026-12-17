// BEG-17: a real-browser test of the Home-card press flows (BEG-1). Clicking "Make a level" /
// "New enemy" on a FRESH frame must reach the target page's new-thing dialog/form — the old
// press-on-existence code clicked the static #new button before the page module bound its
// handler, and the click vanished (button-existence unit tests in studio.test.mjs cannot see
// that race).
//
// Browser tests do not run in the plain suite (no server, no Chromium there): this file skips
// unless both are provided. Run it with, e.g.:
//   PORT=8317 node tools/serve.mjs &
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core JUMP_URL=http://127.0.0.1:8317/ \
//     node --test tests/editor/studio-press.browser.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const url = process.env.JUMP_URL;
const pw = process.env.PLAYWRIGHT_CORE;
const run = !!url && !!pw;

async function freshHome(t) {
  const { join } = await import('node:path');
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const ctx = await browser.newContext();
  t.after(() => ctx.close());
  const page = await ctx.newPage();
  await page.goto(`${url.replace(/\/$/, '')}/editor/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => f.src.includes('/editor/home')));
  return page;
}

async function clickHomeCard(page, label) {
  const handles = await page.$$('iframe.page');
  for (const h of handles) {
    const frame = await h.contentFrame();
    if (frame && frame.url().includes('/editor/home')) {
      await frame.getByText(label, { exact: false }).first().click();
      return true;
    }
  }
  return false;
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

test('BEG-1: Home "Make a level" opens the new-room dialog on a fresh frame', { skip: !run && 'needs JUMP_URL + PLAYWRIGHT_CORE (see header)' }, async t => {
  const page = await freshHome(t);
  assert.equal(await clickHomeCard(page, 'Make a level'), true, 'the Make a level card is there');
  await page.waitForTimeout(5000);
  const dlg = await visibleFrameState(page, '#dlg');
  assert.deepEqual(dlg.open, true, `the new-room dialog opened (hash ${await page.evaluate(() => location.hash)}, dlg=${JSON.stringify(dlg)})`);
});

test('BEG-1: Home "New enemy" starts a new enemy on a fresh frame', { skip: !run && 'needs JUMP_URL + PLAYWRIGHT_CORE (see header)' }, async t => {
  const page = await freshHome(t);
  assert.equal(await clickHomeCard(page, 'New enemy'), true, 'the New enemy card is there');
  await page.waitForTimeout(5000);
  const hash = await page.evaluate(() => location.hash);
  assert.match(hash, /#enemies/, `the Enemies view opened (hash ${hash})`);
  const made = await page.evaluate(() => {
    for (const f of document.querySelectorAll('iframe.page.on')) {
      try {
        const doc = f.contentDocument;
        const name = doc && doc.querySelector('#name');
        const list = doc && doc.querySelector('#enemyList');
        return { name: name ? name.value : null, listText: list ? list.textContent.slice(0, 200) : '' };
      } catch { /* next frame */ }
    }
    return {};
  });
  // A new enemy starts selected, named "Enemy 2" on a fresh copy (the shipped custom foe is
  // number 1): the form the card press started, not the enemy that was already there.
  assert.ok(/Enemy 2/.test(made.name || '') || /Enemy 2/.test(made.listText || ''),
    `a new enemy form started (name=${JSON.stringify(made.name)}, list=${JSON.stringify(made.listText)})`);
});
