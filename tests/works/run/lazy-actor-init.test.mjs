// R-PLAY-5: lazy actor init must not derive module identity from import.meta.url or Error stacks.
// The single-file share bundle inlines and minifies every module under the page URL, so the old
// path/stack keys stopped matching and 8 foe modules (salvager, tracker, piston, carrier, choir,
// crier, flayer, hanged) never initialised: A2 rendered black with frame errors. These tests
// exercise the explicit module keys from an imported tree whose path does not contain
// /js/works/art/actors/ with stack traces disabled, and (when PLAYWRIGHT_CORE and esbuild are
// available) a real minified single-file bundle with import.meta.url=location.href in Chromium.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REAL_ROOMS } from '../../support/works-kit.mjs';
import { parseRoom } from '../../../js/works/run.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const FOE_KINDS = ['wk_salvager', 'wk_tracker', 'wk_piston', 'wk_carrier', 'wk_choir', 'wk_crier', 'wk_flayer', 'wk_hanged'];

const fakeG = () => new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});
const fakeFoe = () => ({
  x: 100, y: 100, w: 14, h: 16, vx: 0, vy: 0, dir: 1, animT: 0, t: 0,
  state: 'idle', sm: null, stunT: 0, hurtT: 0, spawnX: 100, fireT: 0, turnT: 0, clangT: 0,
});
const fakeWorld = { level: null, player: null, t: 0 };

test('R-PLAY-5: actor lazy init uses explicit module keys (no source path or stack text)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-actor-keys-'));
  try {
    // Copy the game modules under a path without the /js/works/art/actors/ marker and hide the
    // call stack, like the minified single-file bundle does.
    cpSync(join(ROOT, 'js'), join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}\n');
    const prevLimit = Error.stackTraceLimit;
    Error.stackTraceLimit = 0;
    let actors;
    try {
      actors = await import(pathToFileURL(join(dir, 'src/works/art/actors.js')).href);
      await import(pathToFileURL(join(dir, 'src/works/art/actors/index.js')).href);
    } finally { Error.stackTraceLimit = prevLimit; }
    actors.initActors();
    for (const kind of FOE_KINDS) {
      const sh = actors.SHEETS[kind];
      assert.ok(sh, `${kind} sheet registered`);
      const [state, count] = Object.entries(sh.states).find(([, n]) => n > 0);
      let cv;
      assert.doesNotThrow(() => { cv = sh.frame(state, 0); }, `${kind} sheet frame triggers its module init`);
      assert.ok(cv && cv.width > 0 && cv.height > 0, `${kind} baked a frame canvas`);
      assert.ok(count >= 1);
      let drawn;
      assert.doesNotThrow(() => {
        drawn = actors.FOES[kind](fakeG(), fakeFoe(), fakeWorld, 0.1, { deadT: Infinity, bornT: Infinity });
      }, `${kind} draw hook triggers its module init`);
      assert.equal(drawn, true, `${kind} draw hook ran after init`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function findEsbuild() {
  const home = homedir();
  const candidates = [process.env.JUMP_ESBUILD, join(home, 'node_modules/.bin/esbuild'), 'esbuild'].filter(Boolean);
  const cache = join(home, '.bun/install/cache');
  if (existsSync(cache)) {
    try {
      for (const a of readdirSync(cache)) {
        const pa = join(cache, a);
        let st;
        try { st = statSync(pa); } catch { continue; }
        if (!st.isDirectory()) continue;
        if (a.startsWith('@')) for (const b of readdirSync(pa)) candidates.push(join(pa, b, 'bin/esbuild'));
        else candidates.push(join(pa, 'bin/esbuild'));
      }
    } catch { /* no readable bun cache */ }
  }
  for (const c of candidates) {
    try { if (spawnSync(c, ['--version'], { encoding: 'utf8' }).status === 0) return c; } catch { /* next */ }
  }
  return null;
}

function buildCleanBundle(dir, esbuild) {
  const src = join(dir, 'src');
  mkdirSync(src, { recursive: true });
  const tar = execFileSync('git', ['-C', ROOT, 'archive', 'HEAD'], { maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', src], { input: tar });
  const html = readFileSync(join(src, 'index.html'), 'utf8');
  const classic = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const entry = /<script type="module" src="([^"]+)"><\/script>/.exec(html)[1];
  const build = file => {
    const out = join(src, `.bundle-${file.replace(/[^\w]/g, '_')}.js`);
    execFileSync(esbuild, [join(src, file), '--bundle', '--format=iife', '--target=es2020', '--minify', '--log-level=error',
      '--legal-comments=none', '--define:import.meta.url=location.href', `--outfile=${out}`], { maxBuffer: 64 << 20 });
    return readFileSync(out, 'utf8');
  };
  const bundle = build(entry);
  const workers = {};
  for (const [name, file] of [['audio', 'js/works/audio/worker.js'], ['scene', 'js/env/scene-worker.js']]) {
    if (existsSync(join(src, file))) workers[name] = build(file);
  }
  const safe = s => s.replace(/<\/script/gi, '<\\/script');
  let out = html
    .replace(/<title>[^<]*<\/title>/, '<title>JUMP</title>')
    .replace(/\s*<div id="file-notice">[\s\S]*?<\/div>\n?/, '\n')
    .replace(/\s*<script>\s*if \(location\.protocol === 'file:'\)[\s\S]*?<\/script>/, '');
  for (const s of classic) out = out.replace(`<script src="${s}"></script>`, () => `<script>${safe(readFileSync(join(src, s), 'utf8'))}</script>`);
  out = out.replace(`<script type="module" src="${entry}"></script>`, () => `<script>globalThis.JUMP_WORKERS = ${safe(JSON.stringify(workers))};</script>\n<script>${safe(bundle)}</script>`);
  const file = join(dir, 'JUMP.html');
  writeFileSync(file, out);
  return pathToFileURL(file).href;
}

const roomsWithTargets = []; // the 8 onInit foes, discovered from the real room tables
for (const id of REAL_ROOMS) {
  const info = parseRoom(id);
  if (!info) continue;
  if (info.ents.some(e => e.type === 'enemy' && FOE_KINDS.includes(e.spawn.kind))) roomsWithTargets.push(id);
}

// A room is ready in about a second; a machine under heavy load (the full check beside other
// work) took over 15 s once (R-PLAY-22, re-audit 8). Generous, finite, and the same for every room.
// It follows the shared 180 s load-tolerant bound (R-ART-10 / V9-tests-2): a smaller explicit
// wait expires while the page is merely slow, not wrong.
const ROOM_READY_MS = 180000;

test('R-PLAY-5: a minified single-file bundle initialises the 8 foes and renders A2 and every room with them', { timeout: 600000 }, async t => {
  if (!process.env.PLAYWRIGHT_CORE) { t.skip('PLAYWRIGHT_CORE not set'); return; }
  const esbuild = findEsbuild();
  if (!esbuild) { t.skip('esbuild not found (set JUMP_ESBUILD or install esbuild)'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'jump-clean-bundle-'));
  let browser = null;
  try {
    const url = buildCleanBundle(dir, esbuild);
    const PW = process.env.PLAYWRIGHT_CORE;
    const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(ROOM_READY_MS);
    page.setDefaultNavigationTimeout(ROOM_READY_MS);
    const errors = [];
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    const rooms = ['A2', ...roomsWithTargets.filter(id => id !== 'A2')];
    assert.ok(rooms.length >= 8, `rooms with the target foes discovered (${rooms.length})`);
    for (const room of rooms) {
      errors.length = 0;
      await page.goto(`${url}?works=new&noscene&room=${room}`);
      await page.waitForFunction(r => window.JUMP && window.JUMP.world && window.JUMP.world.works && window.JUMP.world.works.roomId === r, room, { timeout: ROOM_READY_MS });
      await page.waitForTimeout(700);
      const state = await page.evaluate(() => {
        const c = document.getElementById('screen');
        const g = c.getContext('2d');
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4 * 97) sum += d[i] + d[i + 1] + d[i + 2];
        return {
          foes: (window.JUMP.world.enemies || []).length,
          lastError: localStorage.getItem('jump-mv:lastError'),
          pixel: sum,
        };
      });
      assert.equal(state.lastError, null, `${room}: no frame error (${state.lastError})`);
      assert.ok(state.pixel > 500, `${room}: room and actors drew pixels (${state.pixel})`);
      assert.deepEqual(errors, [], `${room}: no page or console errors:\n${errors.join('\n')}`);
    }
  } finally {
    if (browser) await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
