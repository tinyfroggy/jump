// Test reliability: no test server writes the checkout under test, a server start does not
// rewrite an editor data pair that is already consistent, tree copies are not tripped by an
// in-flight atomic write, and a dev server stopped from outside is reported as such.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { freePort, gameSandbox, startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const HTTP_TIMEOUT_MS = 180000;
const DATA = 'js/works/custom-data.js';
const MAPS = 'js/works/room-maps.js';
const GEN = /\/\/ jump-generation: ([0-9a-f-]{36})/;
const genOf = text => GEN.exec(text)?.[1] ?? null;
const unstamped = text => text.replace(new RegExp(`${GEN.source}\n`, 'g'), '');
const OTHER = '11111111-1111-4111-8111-111111111111';

const post = (port, body) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path: '/__dev/custom', method: 'POST', headers: { 'Content-Type': 'application/json' } }, r => {
    let t = ''; r.on('data', d => { t += d; }); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error('request timed out: /__dev/custom')));
  q.on('error', rej);
  q.end(JSON.stringify(body));
});

// A copy whose pair is unstamped data beside freshly authored maps, whatever the checkout holds.
function authoredSandbox() {
  const dir = gameSandbox('jump-live-');
  writeFileSync(join(dir, DATA), unstamped(readFileSync(join(dir, DATA), 'utf8')));
  execFileSync(process.execPath, ['tools/works/author-works.mjs'], { cwd: dir, stdio: 'pipe' });
  return dir;
}
const pairOf = dir => ({ data: readFileSync(join(dir, DATA), 'utf8'), maps: readFileSync(join(dir, MAPS), 'utf8') });

async function startStop(dir) {
  const s = await startServe({ cwd: dir });
  try {
    assert.ok(s.up, `server starts (log: ${s.log().slice(0, 300)})`);
    return s.log();
  } finally { if (s.srv) s.srv.kill(); }
}

test('the committed editor data and room maps are in step (both stamped alike, or neither)', () => {
  const { data, maps } = pairOf(ROOT);
  assert.equal(genOf(maps), genOf(data), 'a one-sided or differing stamp makes every dev-server start rewrite both files');
});

test('dev server start leaves a consistent pair alone, and still rebuilds maps that do not match the data', { timeout: 300000 }, async () => {
  const dir = authoredSandbox();
  try {
    const good = pairOf(dir);
    assert.equal(genOf(good.data), null);
    assert.equal(genOf(good.maps), null);

    // Only the maps carry a stamp, and they are what the data generates: nothing to repair.
    const stamped = `${good.maps.replace(/\n*$/, '\n')}// jump-generation: ${OTHER}\n`;
    writeFileSync(join(dir, MAPS), stamped);
    const quiet = await startStop(dir);
    assert.deepEqual(pairOf(dir), { data: good.data, maps: stamped }, 'neither file was rewritten');
    assert.doesNotMatch(quiet, /rebuilt/, quiet);

    // The same with Windows line endings (git autocrlf) in the maps.
    const crlf = stamped.replace(/\n/g, '\r\n');
    writeFileSync(join(dir, MAPS), crlf);
    await startStop(dir);
    assert.deepEqual(pairOf(dir), { data: good.data, maps: crlf }, 'CRLF maps were not rewritten');

    // Maps that do not match the data are still rebuilt and both files stamped alike.
    writeFileSync(join(dir, MAPS), stamped.replace('export const DOORS', '// stale\nexport const DOORS'));
    const rebuilt = await startStop(dir);
    assert.match(rebuilt, /room maps were rebuilt/);
    const healed = pairOf(dir);
    assert.doesNotMatch(healed.maps, /\/\/ stale/);
    assert.ok(genOf(healed.data) && genOf(healed.data) === genOf(healed.maps), 'both stamped alike');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('dev server validation copy leaves in-flight .tmp files out', { timeout: 300000 }, async () => {
  const dir = authoredSandbox();
  const scratch = mkdtempSync(join(tmpdir(), 'jump-live-tmp-'));
  const planted = ['js/works/.room-maps.js.1-x.tmp', 'tools/works/.probe.1-x.tmp'];
  for (const f of planted) writeFileSync(join(dir, f), 'half written');
  const s = await startServe({ cwd: dir, env: { TMPDIR: scratch, TEMP: scratch, TMP: scratch } });
  try {
    assert.ok(s.up, `server starts (log: ${s.log().slice(0, 300)})`);
    const r = await post(s.port, { data: {}, check: true });
    assert.equal(r.status, 200, r.body.slice(0, 200));
    const copy = readdirSync(scratch).find(n => n.startsWith('jump-custom-'));
    assert.ok(copy, 'the validation copy exists');
    const files = readdirSync(join(scratch, copy), { recursive: true }).map(f => f.replace(/\\/g, '/'));
    assert.ok(files.includes('js/works/custom-data.js'), 'the real files were copied');
    assert.deepEqual(files.filter(f => f.endsWith('.tmp')), []);
  } finally {
    if (s.srv) s.srv.kill();
    rmSync(dir, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('merge-editor-data is not tripped by a .tmp file it cannot copy', { timeout: 300000 }, t => {
  if (process.platform === 'win32' || process.geteuid?.() === 0) return t.skip('needs file permissions that bind this user');
  const dir = authoredSandbox();
  try {
    // An unreadable file cannot be copied, so a copy that does not leave .tmp files out fails
    // here the way it fails when a dev server renames its .tmp away in the middle of the copy.
    writeFileSync(join(dir, 'js/works/.custom-data.js.1-x.tmp'), 'half written', { mode: 0 });
    const work = join(dir, 'work.json');
    writeFileSync(work, JSON.stringify({ version: 1, sprites: { live_tree_probe: { palette: { '.': null, a: '#334455' }, frames: [['aa']], fps: 6 } } }));
    const r = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', work], { cwd: dir, encoding: 'utf8', timeout: 240000 });
    assert.equal(r.status, 0, `merge succeeds: ${r.stdout} ${r.stderr}`);
    assert.match(pairOf(dir).data, /live_tree_probe/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('serve-kit refuses to run a server on the checkout under test, directly or through links', async () => {
  const linked = mkdtempSync(join(tmpdir(), 'jump-live-link-'));
  // Junctions need no special rights on Windows; rmSync removes a link, never its target.
  for (const name of ['js', 'tools']) symlinkSync(join(ROOT, name), join(linked, name), 'junction');
  let picks = 0;
  const portPicker = async () => { picks++; return await freePort(); };
  try {
    for (const cwd of [ROOT, linked]) {
      let result;
      try { result = await startServe({ cwd, portPicker, attempts: 1, readyTries: 100 }); } catch (e) { result = e; }
      if (result?.srv) result.srv.kill();
      assert.match(String(result?.message), /checkout under test/, cwd === ROOT ? 'the checkout itself' : 'links into the checkout');
    }
    assert.equal(picks, 0, 'refused before any port is picked or server spawned');
  } finally {
    for (const name of ['js', 'tools']) unlinkSync(join(linked, name));
    rmSync(linked, { recursive: true, force: true });
  }
});

test('serve-kit says when a dev server ends without its test stopping it, and only then', { timeout: 300000 }, () => {
  const kit = pathToFileURL(join(ROOT, 'tests/support/serve-kit.mjs')).href;
  const run = stop => spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { rmSync } from 'node:fs';
    import { gameSandbox, startServe } from ${JSON.stringify(kit)};
    const dir = gameSandbox('jump-live-kill-');
    const { srv, up } = await startServe({ cwd: dir });
    if (!up) throw new Error('not up');
    const gone = new Promise(r => srv.once('close', r));
    ${stop};
    await gone;
    rmSync(dir, { recursive: true, force: true });
  `], { encoding: 'utf8', timeout: 240000 });
  // Killed by pid, as another process's pkill would: the helper never saw a stop request.
  const outside = run("process.kill(srv.pid, 'SIGKILL')");
  assert.equal(outside.status, 0, outside.stderr);
  assert.match(outside.stderr, /ended without the test stopping it/);
  const own = run('srv.kill()');
  assert.equal(own.status, 0, own.stderr);
  assert.doesNotMatch(own.stderr, /ended without/);
});
