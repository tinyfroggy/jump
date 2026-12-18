// Two dev-server cleanups found by re-audit round 7:
// R-ART-20: with JUMP_WORK, an app-copy rename history from before the history moved beside
//   my-work.json was only read as a fallback and never copied into JUMP_WORK, so a fresh app copy
//   using the same JUMP_WORK lost it, and a stale save that still names the old drawing failed.
// R-ART-21: a signal while a save is being validated removed the validation sandbox but left the
//   running map author child (author-works.mjs) alive in the deleted folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe } from '../support/serve-kit.mjs';
import { aliasLogJson, parseAliasLog } from '../../tools/works/rename-log.mjs';
import { createGens, gensJson } from '../../tools/works/name-gens.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const LOG = '.custom-data-renames.json';
const HTTP_TIMEOUT_MS = 180000; // finite and load-tolerant (R-ART-10 guard)
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => { t += d; }); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const dataFile = d => `// editor data\nexport default ${JSON.stringify(d, null, 1)};\n`;
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
function appCopy(base, data) {
  const dir = join(base, `app-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(dir);
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared'), join(dir, 'editor/shared'), { recursive: true });
  cpSync(join(ROOT, 'editor/art'), join(dir, 'editor/art'), { recursive: true });
  rmSync(join(dir, 'js/works', LOG), { force: true });
  if (data) writeFileSync(join(dir, 'js/works/custom-data.js'), dataFile(data));
  return dir;
}
async function start(dir, env = {}) {
  const { srv, port, up } = await startServe({ cwd: dir, env, stdio: 'ignore' });
  assert.ok(up, 'server starts');
  return { srv, port };
}
const stop = srv => new Promise(r => { if (srv.exitCode !== null || srv.signalCode !== null) return r(); srv.once('exit', r); srv.kill('SIGTERM'); });
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('R-ART-20: JUMP_WORK takes over an app-copy rename history at start-up', { timeout: 300000 }, async () => {
  const base = mkdtempSync(join(tmpdir(), 'jump-r20-'));
  const work = join(base, 'work'); mkdirSync(work);
  const renamed = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: { ren_b: art('#aabbcc') }, scenery: {}, blocks: {}, reskins: {} };
  try {
    const dir = appCopy(base, renamed);
    // The history an older server kept beside the app copy: ren_a was renamed to ren_b.
    writeFileSync(join(dir, 'js/works', LOG), JSON.stringify({ version: 1, drawings: { ren_a: 'ren_b' }, blocks: {} }));
    const { srv } = await start(dir, { JUMP_WORK: work });
    await stop(srv);
    assert.ok(existsSync(join(work, LOG)), 'the history now lives beside my-work.json');
    const saved = JSON.parse(readFileSync(join(work, LOG), 'utf8'));
    assert.equal(saved.drawings.ren_a, 'ren_b', 'the rename link is kept');

    // A fresh app copy (no app log) with the same JUMP_WORK still knows the rename: a stale save
    // that adds a drawing and still has ren_a in its base and sections follows it to ren_b.
    const fresh = appCopy(base, renamed);
    const { srv: srv2, port } = await start(fresh, { JUMP_WORK: work });
    try {
      const staleBase = { sprites: { ren_a: art('#aabbcc') } };
      const staleSections = { sprites: { ren_a: art('#aabbcc'), extra_one: art('#112233') } };
      const r = await httpReq(port, '/__dev/custom', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sections: staleSections, base: staleBase, check: false }),
      });
      assert.equal(r.status, 200, `stale save after the move succeeds: ${r.body.slice(0, 300)}`);
      const disk = parseData(readFileSync(join(fresh, 'js/works/custom-data.js'), 'utf8'));
      assert.ok(disk.sprites.ren_b && disk.sprites.extra_one, 'ren_b kept and the new drawing saved');
      assert.equal(disk.sprites.ren_a, undefined, 'the renamed drawing is not brought back under its old name');
    } finally { await stop(srv2); }
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('R-ROOMDATA-19 (r8): an up-to-date app-copy log (fingerprints and identity) is still moved into JUMP_WORK', { timeout: 300000 }, async () => {
  // The R-ART-20 case above uses a legacy log, which the server rewrites anyway (it adds
  // fingerprints and identity numbers). A log already in the current format has nothing to
  // rewrite, so only the migration itself makes the work log appear.
  const base = mkdtempSync(join(tmpdir(), 'jump-r19-'));
  const work = join(base, 'work'); mkdirSync(work);
  const renamed = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: { ren_b: art('#aabbcc') }, scenery: {}, blocks: {}, reskins: {} };
  try {
    const dir = appCopy(base, renamed);
    const existing = { sprites: renamed.sprites, blocks: {} };
    const current = aliasLogJson(parseAliasLog({ version: 1, drawings: { ren_a: 'ren_b' }, blocks: {} }, existing));
    assert.ok(current.prints.drawings.ren_b, 'the app log carries a fingerprint (current format)');
    const appLog = { ...current, identity: gensJson(createGens(existing)) };
    writeFileSync(join(dir, 'js/works', LOG), JSON.stringify(appLog));
    const { srv } = await start(dir, { JUMP_WORK: work });
    await stop(srv);
    assert.ok(existsSync(join(work, LOG)), 'the current-format history now lives beside my-work.json');
    const saved = JSON.parse(readFileSync(join(work, LOG), 'utf8'));
    assert.equal(saved.drawings.ren_a, 'ren_b', 'the rename link is kept');
    assert.deepEqual(saved.identity, appLog.identity, 'the identity numbers move with it unchanged');
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test('R-ART-21: a signal during save validation stops the map author child too', { timeout: 300000 }, async () => {
  const base = mkdtempSync(join(tmpdir(), 'jump-r21-'));
  try {
    const dir = appCopy(base, null);
    const author = join(dir, 'tools/works/author-works.mjs');
    const pidFile = join(base, 'author.pid');
    // A slow map author that records its pid and then blocks, so the signal arrives mid-save.
    writeFileSync(author, `import { writeFileSync as __w } from 'node:fs';\n__w(${JSON.stringify(pidFile)}, String(process.pid));\n` +
      `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000);\n${readFileSync(author, 'utf8')}`);
    const { srv, port } = await start(dir);
    const disk = parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
    const b = { sprites: disk.sprites };
    const save = httpReq(port, '/__dev/custom', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sections: { sprites: { ...disk.sprites, slow_one: art('#000000') } }, base: b, check: false }),
    }).catch(() => null);
    const deadline = Date.now() + 120000;
    while (!existsSync(pidFile) && Date.now() < deadline) await new Promise(r => setTimeout(r, 50));
    assert.ok(existsSync(pidFile), 'the map author started');
    const pid = Number(readFileSync(pidFile, 'utf8'));
    assert.ok(alive(pid), 'the map author is running');
    await stop(srv);
    await save;
    let gone = false;
    for (let i = 0; i < 100 && !gone; i++) { gone = !alive(pid); if (!gone) await new Promise(r => setTimeout(r, 50)); }
    if (!gone) { try { process.kill(pid, 'SIGKILL'); } catch { /* raced */ } }
    assert.ok(gone, `the map author child (pid ${pid}) was stopped with the server`);
  } finally { rmSync(base, { recursive: true, force: true }); }
});
