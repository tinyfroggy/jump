// Shared browser plumbing for The Unending Works evidence tools (tools/works/browser-smoke.mjs,
// perf.mjs, gallery.mjs, record.mjs). Not a tool itself.
//
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core   (Chromium via playwright-core, by path)
//   JUMP_URL=http://127.0.0.1:8080/                           (default; same as npm start: PORT=8080 node tools/serve.mjs)
//
// Every run gets a fresh browser context (a new, empty profile). Nothing here ever calls
// localStorage.clear(): the only storage a tool touches is its own throwaway profile.
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const DIST = resolve(ROOT, 'dist/works');
export const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
export const out = (...p) => { const d = join(DIST, ...p); mkdirSync(d, { recursive: true }); return d; };

export async function chromium() {
  const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
  try {
    return (await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW)).chromium;
  } catch (e) {
    // One plain line: the import error's own detail, without its "imported from <abs path>" tail.
    const detail = String(e.message).split('\n')[0].replace(/\s+imported from \S+$/, '');
    throw new Error(`playwright-core not found (${PW}); set PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core (${detail})`);
  }
}

// Legacy records of earlier builds (same set as tests/works/run/storage.test.mjs). Seeded into a fresh
// profile before the game loads; they must read back byte-identical after any Works session.
export const LEGACY = {
  'jump.trial.v1': '{"v":1,"room":"T3","sentinel":"trial-save é☃"}',
  'jump.trial.records.v1': '{"v":1,"best":123.456,"sentinel":true}',
  'jump.trial.analytics.v1': '{"v":1,"created":1,"events":[{"t":"sentinel"}]}',
  'jump.settings.v1': '{"v":1,"values":{"master":3,"music":2,"largeText":true},"controls":{}}',
  'jump.loadout': '["sniper","pistol","rpg","machinegun"]',
  'jump.switchMode': 'manual',
  'jump.autoSwap': '0',
  'jump.stick': '{"dead":0.31,"sentinel":1}',
  'jump.tutorialDone': '1',
};

// Init script: seeds the legacy sentinels (only where absent, so reloads never rewrite them) and
// wraps the Storage methods to log every write, remove and clear the PAGE makes (window.__storageLog).
function storageInit(legacy) {
  const S = Storage.prototype, set = S.setItem, rem = S.removeItem, clr = S.clear;
  for (const [k, v] of Object.entries(legacy || {})) if (localStorage.getItem(k) === null) set.call(localStorage, k, v);
  const log = window.__storageLog = { set: [], remove: [], clear: 0 };
  S.setItem = function (k, v) { if (this === localStorage) log.set.push(String(k)); return set.call(this, k, v); };
  S.removeItem = function (k) { if (this === localStorage) log.remove.push(String(k)); return rem.call(this, k); };
  S.clear = function () { if (this === localStorage) log.clear++; return clr.call(this); };
}

// Init script: a MOCKED standard-mapping gamepad driven by window.__pad (software path only; no
// physical controller). Same mock as tools/capture/m21-checks.mjs.
function padInit() {
  const pad = { id: 'Synthetic Pad (mock)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad;
  navigator.getGamepads = () => [pad];
}

// Init script: virtual time. performance.now() and requestAnimationFrame are replaced by a clock the
// driver advances (window.__vt.tick(ms)), so captures play back at real speed however slow the
// machine is (tools/m41/capture.mjs).
export function clockInit() {
  let t = 1000;
  const cbs = [];
  Object.defineProperty(performance, 'now', { value: () => t, configurable: true });
  window.requestAnimationFrame = cb => { cbs.push(cb); return cbs.length; };
  window.__vt = { tick(ms) { t += ms; for (const cb of cbs.splice(0)) cb(t); } };
}

// One plain line naming the URL tried and the remedy (JUMP_URL / PORT) when the page cannot load.
export function connectionMessage(url, err, base = BASE) {
  let port = '';
  try { port = new URL(base).port || (new URL(base).protocol === 'https:' ? '443' : '80'); } catch { port = '8080'; }
  const first = String((err && err.message) || err || 'connection failed').split('\n').map(s => s.trim()).filter(Boolean)[0] || 'connection failed';
  return `cannot open ${url} (is the game running? start: PORT=${port} node tools/serve.mjs; or set JUMP_URL): ${first}`;
}
// Wrap page.goto so a refused connection names the URL and the PORT/JUMP_URL remedy, not just
// "executable is missing"/playwright internals.
export function wrapPageGoto(page, base = BASE) {
  const orig = page.goto.bind(page);
  page.goto = async (url, opts) => {
    try { return await orig(url, opts); }
    catch (e) { throw new Error(connectionMessage(url, e, base)); }
  };
  return page;
}

// A fresh profile + page. Collects page errors and console errors.
export async function openPage(browser, { viewport = { width: 960, height: 540 }, legacy = LEGACY, pad = false, clock = false, init = [] } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.addInitScript(storageInit, legacy);
  if (pad) await ctx.addInitScript(padInit);
  if (clock) await ctx.addInitScript(clockInit);
  for (const s of init) await ctx.addInitScript(...(Array.isArray(s) ? s : [s]));
  const page = await ctx.newPage();
  wrapPageGoto(page);
  const errors = [], consoleErrors = [];
  page.on('pageerror', e => errors.push(e.stack || e.message));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  return { ctx, page, errors, consoleErrors };
}

export const ready = (page, pred = '') => page.waitForFunction(`window.JUMP && window.JUMP.world && window.JUMP.menu ${pred ? '&& (' + pred + ')' : ''}`);

// The game canvas as PNG bytes (exactly what the game drew, no page chrome).
export async function canvasPng(page, js = '') {
  const url = await page.evaluate(`(() => { ${js}; return document.querySelector('canvas').toDataURL('image/png'); })()`);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}
