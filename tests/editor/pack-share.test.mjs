// R-PLAY-4: the share-build scrubber and the editor's share-file stripper must remove only
// real e-mails and home paths. Audio score velocity tokens put digits before and after the
// at-sign (for example 8@0.55); the old e-mail regex matched them, so every packed JUMP.html had its score rewritten
// to [email] and crashed before the title screen. These tests exercise the real game source, the
// editor share stripper, and a real packed build (byte-identical to an unscrubbed build, and it
// boots to the title and into A2 in Chromium when PLAYWRIGHT_CORE is set).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { scrubPersonal, isPersonalLine } from '../../tools/works/personal.mjs';
import { stripPersonal } from '../../editor/shared/share.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// One shared finite, load-tolerant bound (R-ART-10) for every clone/pack/browser step here.
// The boot test used to allow 120 s in total while its own steps (clone, pack, two browser
// boots waited on at 15 s each) each needed only healthy-but-slow seconds alone — under
// full-suite load the total expired even though every step was merely slow (V8-FLAKE-1).
// The test's own timeout is a wider outer bound (600 s): a genuinely hung step still fails
// first at its own 180 s bound below.
const BOOT_TIMEOUT_MS = 180000;

const walk = d => readdirSync(d).flatMap(n => {
  const f = join(d, n);
  return statSync(f).isDirectory() ? walk(f) : [f];
});

test('R-PLAY-4: personal scrubbers keep audio score velocity tokens and leave game code unchanged', () => {
  const score = readFileSync(join(ROOT, 'js/works/audio/score.js'), 'utf8');
  const tokens = [...score.matchAll(/[A-G][#b]?\d+(?:\+[A-G][#b]?\d+)*:\d+@0\.\d+/g)].map(m => m[0]);
  assert.ok(tokens.length > 50, `score has velocity tokens to protect (${tokens.length})`);
  for (const tok of tokens) {
    assert.equal(isPersonalLine(tok), false, `not personal line: ${tok}`);
    assert.equal(scrubPersonal(tok), tok, `scrubPersonal keeps token: ${tok}`);
  }
  assert.equal(isPersonalLine('D3+F3+A3:8@0.55'), false, 'a score token is not an e-mail');
  assert.equal(scrubPersonal("['base','reed','D3+F3+A3:8@0.55']"), "['base','reed','D3+F3+A3:8@0.55']");
  assert.equal(scrubPersonal(score), score, 'scrubPersonal changes nothing in the whole score file');
  // Every game source file is byte-identical after the scrubber (nothing in game code/data is personal).
  for (const f of walk(join(ROOT, 'js'))) {
    const text = readFileSync(f, 'utf8');
    assert.equal(scrubPersonal(text), text, `scrubPersonal leaves ${f.slice(ROOT.length + 1)} byte-identical`);
  }
  // Real addresses are still personal and still scrubbed.
  assert.equal(isPersonalLine('contact alice@example.com for details'), true);
  assert.equal(scrubPersonal('alice@example.com'), '[email]');
  assert.equal(scrubPersonal('josé@example.org'), '[email]');
  // The editor share-file stripper uses the same address shape; keep score-like data tokens there too.
  assert.equal(stripPersonal('tempo 8@0.55'), 'tempo 8@0.55', 'share stripper keeps score velocity tokens');
  assert.equal(stripPersonal('8@0.55 10@0.45'), '8@0.55 10@0.45');
  assert.equal(stripPersonal('by bob@example.com'), 'by', 'share stripper still removes real addresses');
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
        if (a.startsWith('@')) {
          for (const b of readdirSync(pa)) candidates.push(join(pa, b, 'bin/esbuild'));
        } else {
          candidates.push(join(pa, 'bin/esbuild'));
        }
      }
    } catch { /* no readable bun cache */ }
  }
  for (const c of candidates) {
    try {
      const r = spawnSync(c, ['--version'], { encoding: 'utf8' });
      if (r.status === 0) return c;
    } catch { /* try next */ }
  }
  return null;
}

function cloneHead() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-pack-share-'));
  const repo = join(dir, 'repo');
  // A local clone (hardlinked objects): this test needs a committed copy, not transport
  // semantics, and --no-local's pack-objects pass is the CPU-expensive part that blew the
  // old bounds under load (V8-FLAKE-1 clone kill, measured ~6x wall under load).
  execFileSync('git', ['clone', '-q', ROOT, repo], { encoding: 'utf8', timeout: BOOT_TIMEOUT_MS });
  // Pack with this working tree's packer/personal module, not a stale committed copy.
  cpSync(join(ROOT, 'tools/pack-windows.mjs'), join(repo, 'tools/pack-windows.mjs'));
  cpSync(join(ROOT, 'tools/works/personal.mjs'), join(repo, 'tools/works/personal.mjs'));
  return { dir, repo, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function pack(repo, esbuild) {
  execFileSync(process.execPath, ['tools/pack-windows.mjs', 'HEAD', '--esbuild', esbuild], {
    cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: BOOT_TIMEOUT_MS,
  });
  const share = join(repo, 'dist/share');
  const built = readdirSync(share).find(n => n.startsWith('JUMP-') && existsSync(join(share, n, 'JUMP.html')));
  assert.ok(built, `pack output exists (${readdirSync(share).join(', ')})`);
  const dir = join(share, built);
  return { dir, html: readFileSync(join(dir, 'JUMP.html'), 'utf8') };
}

test('R-PLAY-4: the packed JUMP.html is byte-identical to an unscrubbed build (no game code or data changed)', t => {
  const esbuild = findEsbuild();
  if (!esbuild) { t.skip('esbuild not found (set JUMP_ESBUILD or install esbuild)'); return; }
  const fx = cloneHead();
  try {
    const scrubbed = pack(fx.repo, esbuild);
    assert.match(scrubbed.html, /D3\+F3\+A3:8@0\.55/, 'packed score keeps its velocity tokens');
    assert.doesNotMatch(scrubbed.html, /D3\+F3\+A3:\[email\]/);
    assert.equal((scrubbed.html.match(/\[email\]/g) || []).length, 0, 'no [email] replacements in the packed build');
    // Pack a second time with scrubPersonal made an identity function: if the real scrubber only
    // removes personal spans (and the game has none), the two JUMP.html files are byte-identical.
    writeFileSync(join(fx.repo, 'tools/works/personal.mjs'), 'export function scrubPersonal(text) { return String(text); }\n');
    const clean = pack(fx.repo, esbuild);
    assert.equal(scrubbed.html.length, clean.html.length, 'same packed HTML length');
    assert.equal(scrubbed.html, clean.html, 'packed game code and data are byte-identical outside scrubbed personal spans');
  } finally { fx.cleanup(); }
});

async function sampleCanvas(page) {
  return page.evaluate(() => {
    const c = document.getElementById('screen');
    if (!c) return 0;
    const g = c.getContext('2d');
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4 * 97) sum += d[i] + d[i + 1] + d[i + 2];
    return sum;
  });
}

test('R-PLAY-4: the packed JUMP.html boots to the title and into A2 in Chromium', { timeout: 600000 }, async t => {
  if (!process.env.PLAYWRIGHT_CORE) { t.skip('PLAYWRIGHT_CORE not set'); return; }
  const esbuild = findEsbuild();
  if (!esbuild) { t.skip('esbuild not found (set JUMP_ESBUILD or install esbuild)'); return; }
  const fx = cloneHead();
  let browser = null;
  try {
    const { dir, html } = pack(fx.repo, esbuild);
    assert.match(html, /D3\+F3\+A3:8@0\.55/);
    const fileUrl = pathToFileURL(join(dir, 'JUMP.html')).href;
    const PW = process.env.PLAYWRIGHT_CORE;
    const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
    browser = await chromium.launch();
    const errors = [];
    const open = async url => {
      const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(BOOT_TIMEOUT_MS);
      page.setDefaultNavigationTimeout(BOOT_TIMEOUT_MS);
      page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
      page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
      await page.goto(url, { timeout: BOOT_TIMEOUT_MS });
      return page;
    };
    // Title screen (no URL query).
    const titlePage = await open(fileUrl);
    await titlePage.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.menu, null, { timeout: BOOT_TIMEOUT_MS });
    await titlePage.waitForTimeout(500);
    const title = await titlePage.evaluate(() => ({
      hasJump: !!window.JUMP,
      open: window.JUMP.menu.open,
      screen: window.JUMP.menu.screen,
    }));
    assert.equal(title.hasJump, true, 'window.JUMP exists on the title screen');
    assert.equal(title.open, true, 'the title menu is open');
    assert.equal(title.screen, 'title', 'the title screen is showing');
    assert.ok(await sampleCanvas(titlePage) > 0, 'the title screen drew pixels');
    await titlePage.close();
    // Into A2 (the room that was black when actor init failed). Snapshot the A2 state atomically
    // from waitForFunction: under heavy CPU load the first poll can arrive seconds of game time
    // after boot, and an idle hero is eventually hit by A2's Salvager. The boot check is that the
    // packed build entered A2 with its foes and drew it; it also stays in A2 (the doorway holds
    // hit knockback) and stores no frame error during the settle wait.
    const roomPage = await open(`${fileUrl}?works=new&noscene&room=A2`);
    const entered = await roomPage.waitForFunction(() => {
      const w = window.JUMP && window.JUMP.world;
      const run = w && w.works;
      if (!run || run.roomId !== 'A2' || !(w.enemies || []).length) return null;
      const c = document.getElementById('screen');
      if (!c) return null;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4 * 97) sum += d[i] + d[i + 1] + d[i + 2];
      if (sum <= 1000) return null;
      return { room: run.roomId, foes: w.enemies.length, drawn: sum, lastError: localStorage.getItem('jump-mv:lastError') };
    }, null, { timeout: BOOT_TIMEOUT_MS });
    const state = await entered.jsonValue();
    await roomPage.waitForTimeout(800);
    const after = await roomPage.evaluate(() => ({
      room: window.JUMP.world.works.roomId,
      foes: (window.JUMP.world.enemies || []).length,
      lastError: localStorage.getItem('jump-mv:lastError'),
    }));
    assert.equal(state.room, 'A2', 'entered A2');
    assert.ok(state.foes >= 1, `A2 has its foes (${state.foes})`);
    assert.ok(state.drawn > 1000, 'A2 drew its room and actors');
    assert.equal(state.lastError, null, `no frame error stored on entry: ${state.lastError}`);
    assert.equal(after.room, 'A2', 'still in A2 after the settle wait');
    assert.ok(after.foes >= 1, `A2 still has its foes (${after.foes})`);
    assert.equal(after.lastError, null, `no frame error stored: ${after.lastError}`);
    await roomPage.close();
    assert.deepEqual(errors, [], `no page or console errors in the packed build:\n${errors.join('\n')}`);
  } finally {
    if (browser) await browser.close();
    fx.cleanup();
  }
});
