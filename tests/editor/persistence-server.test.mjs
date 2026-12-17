// Persistence lane, server side (PER-3/5/6/7/12): real dev-server runs in throwaway
// copies — duplicate keys refused, a >8 MiB save lands, a History-restore-shaped merged
// save cannot wipe work saved meanwhile, the data/maps pair stamp is healed at startup,
// a locked JUMP_WORK folder warns and loses nothing at restart, and the merge CLI
// validates before it writes (stamped pair, duplicate-key files refused untouched).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServe } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const clone = o => JSON.parse(JSON.stringify(o));
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const genOf = t => { const m = /\/\/ jump-generation: ([0-9a-f-]{36})/.exec(t || ''); return m && m[1]; };
const art = c => ({ palette: { '.': null, a: c }, frames: [['aa']], fps: 6 });

const HTTP_TIMEOUT_MS = 180000; // finite and load-tolerant (R-ART-10): big saves validate in a sandbox copy
const httpReq = (port, path, { method = 'GET', body = null, headers = {} } = {}) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => { t += d; }); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});
const post = (port, body, raw = false) => httpReq(port, '/__dev/custom', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw ? body : JSON.stringify(body),
}).then(r => ({ ...r, json: JSON.parse(r.body) }));

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-per-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  cpSync(join(ROOT, 'editor/shared'), join(dir, 'editor/shared'), { recursive: true });
  return dir;
}
async function start(dir, env = {}) {
  const { srv, port, up } = await startServe({ cwd: dir, env, stdio: 'ignore' });
  assert.ok(up, 'server starts');
  return { srv, port };
}
const stop = srv => new Promise(r => {
  if (!srv || srv.exitCode !== null || srv.signalCode !== null) return r();
  srv.once('exit', r); srv.kill('SIGTERM');
});
const diskOf = dir => parseData(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));

test('PER-12/PER-7/PER-5/PER-6: duplicate keys refused, big save lands, restore merge keeps meanwhile work, pair stamps heal', { timeout: 300000 }, async () => {
  const dir = sandbox();
  let { srv, port } = await start(dir);
  try {
    // PER-12: a repeated drawing name in the save body is refused whole, disk untouched.
    const before = diskOf(dir);
    const dupBody = `{"sections":{"sprites":{"dup_one":${JSON.stringify(art('#111111'))},"dup_one":${JSON.stringify(art('#222222'))}}},"base":{"sprites":{}},"check":false}`;
    const dup = await post(port, dupBody, true);
    assert.equal(dup.status, 400, `duplicate-key save refused: ${dup.body.slice(0, 200)}`);
    assert.match(dup.json.errors.join('\n'), /repeated name|appears twice/);
    assert.equal(diskOf(dir).sprites.dup_one, undefined, 'nothing from the refused save landed');

    // PER-7: a save over the old ~8 MiB body cap (this body is ~9 MB) now lands.
    const frames = Array.from({ length: 34 }, () => Array.from({ length: 512 }, () => 'a'.repeat(512)));
    const bigBody = JSON.stringify({ sections: { sprites: { ...before.sprites, big_one: { palette: { '.': null, a: '#112233' }, frames, fps: 6 } } }, base: { sprites: before.sprites }, check: false });
    assert.ok(Buffer.byteLength(bigBody) > (8 << 20), 'the probe body really is over the old cap');
    const big = await post(port, bigBody, true);
    assert.equal(big.status, 200, `big save lands: ${big.body.slice(0, 300)}`);
    assert.equal(big.json.ok && big.json.saved, true);
    assert.ok(diskOf(dir).sprites.big_one, 'the big drawing is on disk');

    // PER-6 (stamp half): both files of the pair carry the same generation after a save.
    const dataText = readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8');
    const mapsText = readFileSync(join(dir, 'js/works/room-maps.js'), 'utf8');
    assert.ok(genOf(dataText), 'custom-data.js is generation-stamped');
    assert.equal(genOf(mapsText), genOf(dataText), 'room-maps.js carries the same generation');

    // PER-5: a restore-shaped merged save (target over newest-as-base) against work saved
    // after that base was read: the added drawing survives, the restored entry wins with
    // a reported conflict, instead of a whole-data replace wiping both.
    const setup = diskOf(dir);
    const raceBase = { sprites: { race_base: art('#111111') } };
    const setupSave = await post(port, { sections: { sprites: { ...setup.sprites, race_base: art('#111111') } }, base: { sprites: setup.sprites }, check: false });
    assert.equal(setupSave.status, 200, setupSave.body.slice(0, 200));
    const target = diskOf(dir); // the "old copy" a History restore would put back
    // A newer editor save changes the same drawing again: this is the newest the restore
    // dialog reads as its base (the copy being put back is genuinely older than it).
    const newer = diskOf(dir);
    const newerSave = await post(port, { sections: { sprites: { ...newer.sprites, race_base: art('#555555') } }, base: { sprites: newer.sprites }, check: false });
    assert.equal(newerSave.status, 200, newerSave.body.slice(0, 200));
    const newestRead = diskOf(dir);
    const meanwhile = diskOf(dir);
    const meanwhileSave = await post(port, {
      sections: { sprites: { ...meanwhile.sprites, race_base: art('#222222'), late_one: art('#333333') } },
      base: { sprites: meanwhile.sprites }, check: false,
    });
    assert.equal(meanwhileSave.status, 200, meanwhileSave.body.slice(0, 200));
    const restore = await post(port, { sections: { sprites: target.sprites }, base: { sprites: newestRead.sprites }, check: false });
    assert.equal(restore.status, 200, `restore lands: ${restore.body.slice(0, 300)}`);
    const afterRestore = diskOf(dir);
    assert.ok(afterRestore.sprites.late_one, 'a drawing added between the base read and the restore survives it');
    assert.equal(afterRestore.sprites.race_base.palette.a, '#111111', 'the restored copy wins the entry it meant to put back');
    assert.ok((restore.json.conflicts || []).some(c => c.key === 'race_base'), 'the both-changed entry is reported as a conflict');

    // PER-6 (heal half): simulate a crash between the two renames — new data stamp, old
    // maps stamp — and restart: startup regenerates the maps and re-stamps the pair.
    const mapsFile = join(dir, 'js/works/room-maps.js');
    const tampered = readFileSync(mapsFile, 'utf8').replace(genOf(mapsText), '00000000-0000-4000-8000-000000000000');
    writeFileSync(mapsFile, tampered);
    await stop(srv);
    ({ srv, port } = await start(dir));
    const healedData = readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8');
    const healedMaps = readFileSync(mapsFile, 'utf8');
    assert.ok(genOf(healedMaps) && genOf(healedMaps) === genOf(healedData), 'startup healed the mismatched pair stamps');
    assert.ok(diskOf(dir).sprites.late_one, 'the data file itself was not harmed by the heal');
  } finally {
    await stop(srv);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('PER-3: a locked JUMP_WORK folder warns on the save answer and loses nothing at the next startup', { timeout: 300000 }, async (t) => {
  if (typeof process.geteuid === 'function' && process.geteuid() === 0) return t.skip('root ignores folder permissions');
  const dir = sandbox();
  const work = join(dir, 'work-outside');
  mkdirSync(work, { recursive: true });
  let srv = null, port = null;
  const saveSprite = async name => {
    const cur = diskOf(dir);
    const r = await post(port, { sections: { sprites: { ...cur.sprites, [name]: art('#445566') } }, base: { sprites: cur.sprites }, check: false });
    assert.equal(r.status, 200, `save of ${name}: ${r.body.slice(0, 300)}`);
    return r;
  };
  try {
    ({ srv, port } = await start(dir, { JUMP_WORK: work }));
    await saveSprite('jw_one');
    const kept = JSON.parse(readFileSync(join(work, 'my-work.json'), 'utf8'));
    assert.ok(kept.sprites.jw_one, 'the first save was kept outside the game copy');

    // Lock the outside folder, then save again: in this copy it must land and warn.
    chmodSync(work, 0o555);
    let locked;
    try { locked = await saveSprite('jw_two'); } finally { chmodSync(work, 0o755); }
    assert.equal(locked.json.saved, true, 'the save still lands in this copy');
    assert.ok(diskOf(dir).sprites.jw_two, 'the second drawing is in this copy');
    const warnings = locked.json.warnings || [];
    assert.ok(warnings.some(w => /outside the game/.test(w)), `the answer warns about the outside copy: ${JSON.stringify(warnings)}`);
    assert.ok(warnings.every(w => !w.includes(dir)), 'no warning leaks an absolute path of this copy');
    const stale = JSON.parse(readFileSync(join(work, 'my-work.json'), 'utf8'));
    assert.equal(stale.sprites.jw_two, undefined, 'setup check: the outside copy really did miss the locked save');

    // Restart with the same JUMP_WORK: the on-disk entry the work file missed survives.
    await stop(srv);
    ({ srv, port } = await start(dir, { JUMP_WORK: work }));
    const after = diskOf(dir);
    assert.ok(after.sprites.jw_one && after.sprites.jw_two, 'both drawings survive the restart recomposition (nothing on disk dropped)');
  } finally {
    try { chmodSync(work, 0o755); } catch { /* already unlocked */ }
    await stop(srv);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('PER-6/PER-12 CLI: merge-editor-data validates before writing (stamped pair) and refuses duplicate-key files untouched', { timeout: 300000 }, () => {
  const dir = sandbox();
  try {
    const run = file => spawnSync(process.execPath, [join(dir, 'tools/works/merge-editor-data.mjs'), file], { cwd: dir, encoding: 'utf8', timeout: 240000 });
    const dataFile = join(dir, 'js/works/custom-data.js'), mapsFile = join(dir, 'js/works/room-maps.js');
    const beforeData = readFileSync(dataFile, 'utf8'), beforeMaps = readFileSync(mapsFile, 'utf8');

    const dupFile = join(dir, 'dup-work.json');
    writeFileSync(dupFile, `{"version":1,"sprites":{"cli_dup":${JSON.stringify(art('#111111'))},"cli_dup":${JSON.stringify(art('#222222'))}}}`);
    const dupRun = run(dupFile);
    assert.notEqual(dupRun.status, 0, `duplicate-key work refused: ${dupRun.stdout} ${dupRun.stderr}`);
    assert.equal(readFileSync(dataFile, 'utf8'), beforeData, 'data file untouched by the refused merge');
    assert.equal(readFileSync(mapsFile, 'utf8'), beforeMaps, 'maps file untouched by the refused merge');

    const goodFile = join(dir, 'good-work.json');
    writeFileSync(goodFile, JSON.stringify({ version: 1, sprites: { cli_one: art('#334455') } }));
    const goodRun = run(goodFile);
    assert.equal(goodRun.status, 0, `merge succeeds: ${goodRun.stdout} ${goodRun.stderr}`);
    assert.ok(diskOf(dir).sprites.cli_one, 'the merged drawing landed');
    const dg = genOf(readFileSync(dataFile, 'utf8')), mg = genOf(readFileSync(mapsFile, 'utf8'));
    assert.ok(dg && dg === mg, 'the CLI writes the same generation stamp into both files');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
