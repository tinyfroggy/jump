// Persistence lane, server side (PER-3/5/6/7/12): real dev-server runs in throwaway
// copies — duplicate keys refused, a >8 MiB save lands, a History-restore-shaped merged
// save cannot wipe work saved meanwhile, the data/maps pair stamp is healed at startup,
// a locked JUMP_WORK folder warns and loses nothing at restart, and the merge CLI
// validates before it writes (stamped pair, duplicate-key files refused untouched).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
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

    // V1-PER-4: a duplicate ~60 levels deep (inside the shape gate's depth-100 allowance)
    // is refused as a duplicate, not saved last-wins.
    let deep = '{"dup":1,"dup":2}';
    for (let i = 0; i < 60; i++) deep = `{"n":${deep}}`;
    const deepBody = `{"sections":{"sprites":{"deep_one":{"palette":{".":null,"a":"#112233"},"frames":[["aa"]],"fps":6,"extra":${deep}}}},"base":{"sprites":{}},"check":false}`;
    const deepRes = await post(port, deepBody, true);
    assert.equal(deepRes.status, 400, `deep duplicate refused: ${deepRes.status} ${deepRes.body.slice(0, 300)}`);
    assert.match((deepRes.json.errors || []).join('\n'), /appears twice|repeated/, 'the deep refusal names the duplicate');
    assert.equal(diskOf(dir).sprites.deep_one, undefined, 'the deep duplicate save wrote nothing');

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
    // V1-PER-1: also delete jw_one while locked — that deletion must survive the restart
    // too (the stale outside copy still holds jw_one).
    chmodSync(work, 0o555);
    let locked, lockedDelete;
    try {
      locked = await saveSprite('jw_two');
      const cur = diskOf(dir);
      const without = { ...cur.sprites }; delete without.jw_one;
      const delRes = await post(port, { sections: { sprites: without }, base: { sprites: cur.sprites }, check: false });
      assert.equal(delRes.status, 200, delRes.body.slice(0, 200));
      lockedDelete = delRes;
    } finally { chmodSync(work, 0o755); }
    assert.equal(locked.json.saved, true, 'the save still lands in this copy');
    assert.ok(diskOf(dir).sprites.jw_two, 'the second drawing is in this copy');
    assert.equal(diskOf(dir).sprites.jw_one, undefined, 'the deletion landed in this copy');
    for (const [label, r] of [['locked save', locked], ['locked delete', lockedDelete]]) {
      const warnings = r.json.warnings || [];
      assert.ok(warnings.some(w => /outside the game/.test(w)), `${label}: the answer warns about the outside copy: ${JSON.stringify(warnings)}`);
      assert.ok(warnings.every(w => !w.includes(dir)), `${label}: no warning leaks an absolute path of this copy`);
    }
    const stale = JSON.parse(readFileSync(join(work, 'my-work.json'), 'utf8'));
    assert.equal(stale.sprites.jw_two, undefined, 'setup check: the outside copy really did miss the locked save');
    assert.ok(stale.sprites.jw_one, 'setup check: the outside copy is stale the other way too (still holds the deleted entry)');

    // Restart with the same JUMP_WORK: the on-disk entry the work file missed survives,
    // and the entry deleted on disk does NOT come back from the stale work file.
    await stop(srv);
    ({ srv, port } = await start(dir, { JUMP_WORK: work }));
    const after = diskOf(dir);
    assert.ok(after.sprites.jw_two, 'PER-3 union: the entry the stale work file missed survives the restart');
    assert.equal(after.sprites.jw_one, undefined, 'V1-PER-1: an entry deleted while the keep was failing must not resurrect at restart');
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

test('V1-PER-3: merge CLI and live dev server in one copy never clobber each other\'s acknowledged writes', { timeout: 420000 }, async () => {
  const dir = sandbox();
  let srv = null, port = null;
  try {
    ({ srv, port } = await start(dir));
    const goodFile = join(dir, 'cli-race-work.json');
    writeFileSync(goodFile, JSON.stringify({ version: 1, sprites: { cli_one: art('#334455') } }));
    const cli = spawn(process.execPath, ['tools/works/merge-editor-data.mjs', goodFile], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    let cliOut = ''; cli.stdout.on('data', d => { cliOut += d; }); cli.stderr.on('data', d => { cliOut += d; });
    const cliDone = new Promise(r => cli.once('close', code => r(code)));
    // Deterministic interleaving: wait until the CLI has read its base and entered
    // validation (its throwaway copy exists), freeze it there, save through the live
    // server (acknowledged), then let the CLI finish. Timing-only races pass by luck
    // on an idle machine; this one cannot.
    const { readdirSync } = await import('node:fs');
    const { tmpdir: osTmp } = await import('node:os');
    const probeDir = process.env.TMPDIR || osTmp();
    const deadline = Date.now() + 60000;
    let validating = false;
    while (Date.now() < deadline && !validating) {
      try { validating = readdirSync(probeDir).some(n => n.startsWith('jump-merge-')); } catch { /* probe dir not ready */ }
      if (!validating) await new Promise(r => setTimeout(r, 100));
    }
    assert.ok(validating, 'CLI reached its validation copy');
    cli.kill('SIGSTOP');
    const cur = diskOf(dir);
    const race = await post(port, { sections: { sprites: { ...cur.sprites, cli_race: art('#654321') } }, base: { sprites: cur.sprites }, check: false });
    assert.equal(race.status, 200, `server save during CLI validation: ${race.body.slice(0, 200)}`);
    assert.equal(race.json.saved, true, 'server save acknowledged while the CLI was validating');
    cli.kill('SIGCONT');
    const code = await cliDone;
    const after = diskOf(dir);
    assert.ok(after.sprites.cli_race, 'the acknowledged server save survived whatever the CLI then wrote');
    if (code !== 0) {
      // A plain abort is acceptable only with nothing acknowledged lost: rerunning the
      // CLI on top of the newest data must then land its drawing too.
      assert.match(cliOut, /saved while|changed since|run me again/i, `CLI abort is plain about the race: ${cliOut.slice(0, 300)}`);
      const rerun = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', goodFile], { cwd: dir, encoding: 'utf8', timeout: 240000 });
      assert.equal(rerun.status, 0, `CLI rerun after abort: ${rerun.stdout} ${rerun.stderr}`);
    }
    const final = diskOf(dir);
    assert.ok(final.sprites.cli_one, 'the CLI drawing landed (in its merge or its rerun)');
    assert.ok(final.sprites.cli_race, 'the server drawing is still there at the end');
    const dg = genOf(readFileSync(join(dir, 'js/works/custom-data.js'), 'utf8'));
    const mg = genOf(readFileSync(join(dir, 'js/works/room-maps.js'), 'utf8'));
    assert.ok(dg && dg === mg, 'pair stamps equal at the end (no half-written pair)');
  } finally {
    await stop(srv);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('V2-PER-1: entries re-created or re-modified while the JUMP_WORK keep fails survive the restart (tombstones are revised, not accumulated)', { timeout: 420000 }, async (t) => {
  if (typeof process.geteuid === 'function' && process.geteuid() === 0) return t.skip('root ignores folder permissions');
  const dir = sandbox();
  const work = join(dir, 'work-outside');
  mkdirSync(work, { recursive: true });
  let srv = null, port = null;
  const postSections = async sections => {
    const cur = diskOf(dir);
    const base = {};
    for (const k of Object.keys(sections)) base[k] = cur[k];
    const r = await post(port, { sections, base, check: false });
    assert.equal(r.status, 200, `${JSON.stringify(r.body).slice(0, 200)}`);
    return r;
  };
  try {
    ({ srv, port } = await start(dir, { JUMP_WORK: work }));
    await postSections({ sprites: { ...diskOf(dir).sprites, tw_one: art('#111111') } });
    const shippedFoe1 = clone(diskOf(dir).foes['1']);
    assert.ok(shippedFoe1, 'baseline shipped-custom foe 1 exists');
    await postSections({ foes: { ...diskOf(dir).foes, 1: { ...shippedFoe1, name: 'Modified One' } } });

    chmodSync(work, 0o555);
    try {
      // Delete then RECREATE tw_one with a new drawing, still locked (both acked).
      const without = { ...diskOf(dir).sprites }; delete without.tw_one;
      await postSections({ sprites: without });
      assert.equal(diskOf(dir).sprites.tw_one, undefined, 'deletion acked while locked');
      await postSections({ sprites: { ...diskOf(dir).sprites, tw_one: art('#999999') } });
      assert.equal(diskOf(dir).sprites.tw_one.palette.a, '#999999', 'recreated drawing acked while locked');
      // Revert shipped foe 1 to shipped, then modify it AGAIN, still locked (both acked).
      await postSections({ foes: { ...diskOf(dir).foes, 1: shippedFoe1 } });
      await postSections({ foes: { ...diskOf(dir).foes, 1: { ...shippedFoe1, name: 'Modified Two' } } });
      assert.equal(diskOf(dir).foes['1'].name, 'Modified Two', 'second modification acked while locked');
    } finally { chmodSync(work, 0o755); }

    await stop(srv);
    ({ srv, port } = await start(dir, { JUMP_WORK: work }));
    const after = diskOf(dir);
    assert.equal(after.sprites.tw_one && after.sprites.tw_one.palette.a, '#999999', 'recreated entry survives restart with its NEW value (stale tombstone must not delete it)');
    assert.equal(after.foes['1'].name, 'Modified Two', 'latest modification survives restart (stale tombstone must not reset it to shipped)');
  } finally {
    try { chmodSync(work, 0o755); } catch { /* already unlocked */ }
    await stop(srv);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('V2-PER-1 (CLI): an entry re-added by the merge CLI after a locked deletion survives the next startup', { timeout: 600000 }, async (t) => {
  if (typeof process.geteuid === 'function' && process.geteuid() === 0) return t.skip('root ignores folder permissions');
  const dir = sandbox();
  const work = join(dir, 'work-outside');
  mkdirSync(work, { recursive: true });
  let srv = null, port = null;
  try {
    ({ srv, port } = await start(dir, { JUMP_WORK: work }));
    const cur0 = diskOf(dir);
    let r = await post(port, { sections: { sprites: { ...cur0.sprites, twcli_one: art('#111111') } }, base: { sprites: cur0.sprites }, check: false });
    assert.equal(r.status, 200, r.body.slice(0, 200));
    chmodSync(work, 0o555);
    try {
      const cur = diskOf(dir);
      const without = { ...cur.sprites }; delete without.twcli_one;
      r = await post(port, { sections: { sprites: without }, base: { sprites: cur.sprites }, check: false });
      assert.equal(r.status, 200, `locked delete acked: ${r.body.slice(0, 200)}`);
    } finally { chmodSync(work, 0o755); }
    await stop(srv); srv = null;
    const goodFile = join(dir, 'cli-readd.json');
    writeFileSync(goodFile, JSON.stringify({ version: 1, sprites: { twcli_one: art('#777777') } }));
    const cli = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', goodFile], { cwd: dir, encoding: 'utf8', timeout: 240000 });
    assert.equal(cli.status, 0, `CLI re-add: ${cli.stdout} ${cli.stderr}`);
    assert.equal(diskOf(dir).sprites.twcli_one.palette.a, '#777777', 'CLI re-added drawing on disk');
    ({ srv, port } = await start(dir, { JUMP_WORK: work }));
    const after = diskOf(dir).sprites.twcli_one;
    assert.ok(after && after.palette.a === '#777777', 'entry re-added by the CLI after a locked deletion survives startup (no server save recomputed the sidecar)');
  } finally {
    try { chmodSync(work, 0o755); } catch { /* already unlocked */ }
    await stop(srv);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('V2-PER-2: erase-and-delete racing a meanwhile placement — pair stays consistent, both sides told in plain words', { timeout: 420000 }, async () => {
  const dir = sandbox();
  let srv = null, port = null;
  const borderedMap = glyphAt => {
    const rows = Array.from({ length: 17 }, () => '.'.repeat(30).split(''));
    for (let c = 0; c < 30; c++) { rows[0][c] = '#'; rows[16][c] = '#'; }
    for (let rr = 0; rr < 17; rr++) { rows[rr][0] = '#'; rows[rr][29] = '#'; }
    for (const [r, c, ch] of glyphAt) rows[r][c] = ch;
    return rows.map(r => r.join(''));
  };
  try {
    const shipped = diskOf(dir);
    const baseline = {
      version: 1, rooms: {}, overrides: {}, doors: [],
      foes: { ...(shipped.foes || {}), 2: { name: 'V2 Foe', base: 'crawler', hp: 5, sprite: 'foe2_art', air: false } },
      sprites: { ...(shipped.sprites || {}), foe2_art: art('#123456') },
      scenery: {}, blocks: {}, reskins: {},
    };
    baseline.rooms.A9 = { name: 'Room A9', rects: [[20, 20, 1, 1]], map: borderedMap([[8, 5, '2']]) };
    baseline.rooms.B9 = { name: 'Room B9', rects: [[21, 20, 1, 1]], map: borderedMap([]) };
    writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(baseline, null, 1)};\n`);
    ({ srv, port } = await start(dir));
    const fresh = diskOf(dir);
    // Rooms meanwhile places glyph 2 in untouched B9 and saves (acknowledged).
    const placedRooms = clone(fresh.rooms);
    const b9rows = placedRooms.B9.map.map(r => [...r]); b9rows[8][6] = '2';
    placedRooms.B9 = { ...placedRooms.B9, map: b9rows.map(r => r.join('')) };
    const placeSave = await post(port, { sections: { rooms: placedRooms }, base: { rooms: fresh.rooms }, check: false });
    assert.equal(placeSave.status, 200, `meanwhile placement acked: ${placeSave.body.slice(0, 200)}`);

    // Enemies erase-and-delete from its fresh load (predates the B9 placement).
    const sentRooms = clone(fresh.rooms);
    const a9rows = sentRooms.A9.map.map(r => [...r]); a9rows[8][5] = '.';
    sentRooms.A9 = { ...sentRooms.A9, map: a9rows.map(r => r.join('')) };
    const sentFoes = { ...fresh.foes }; delete sentFoes['2'];
    const erase = await post(port, { sections: { foes: sentFoes, rooms: sentRooms }, base: { foes: fresh.foes, rooms: fresh.rooms }, check: false });
    assert.equal(erase.status, 200, `erase accepted as a consistent pair (not a gate refusal): ${erase.body.slice(0, 300)}`);
    const after = diskOf(dir);
    assert.equal(after.foes['2'], undefined, 'foe definition deleted');
    assert.ok(!(after.rooms.B9.map || []).some(row => row.includes('2')), 'meanwhile B9 placement erased too — no dangling glyph');
    assert.ok((erase.json.conflicts || []).some(c => c.key === 'B9' && c.erased === '2'), `deleter told about the erased meanwhile placement: ${JSON.stringify(erase.json.conflicts)}`);

    // Placer's next save, room untouched since their base: told via an erased conflict.
    const placerBase = { foes: fresh.foes, rooms: placedRooms };
    const placerSave = await post(port, { sections: { rooms: clone(placedRooms) }, base: placerBase, check: false });
    assert.equal(placerSave.status, 200, `placer save: ${placerSave.body.slice(0, 200)}`);
    assert.ok((placerSave.json.conflicts || []).some(c => c.key === 'B9' && c.erased === '2'), `placer told on next save: ${JSON.stringify(placerSave.json.conflicts)}`);

    // Placer edits the room (keeps the glyph) and saves: the merge re-applies the erase
    // to their room, their other edits land, and the loss is reported — no retry needed,
    // no gate jargon. (A save the re-apply cannot reach still gets the plain-words
    // translation of the gate refusal in devApi.)
    const editedRooms = clone(placedRooms);
    editedRooms.B9 = { ...editedRooms.B9, params: { ...(editedRooms.B9.params || {}), note: ['hi'] } };
    const editedSave = await post(port, { sections: { rooms: editedRooms }, base: placerBase, check: false });
    assert.equal(editedSave.status, 200, `edited placer save lands with the glyph erased: ${editedSave.status} ${editedSave.body.slice(0, 200)}`);
    const afterEdited = diskOf(dir);
    assert.ok(!(afterEdited.rooms.B9.map || []).some(row => row.includes('2')), 'glyph erased from the edited room too — pair consistent');
    assert.deepEqual(afterEdited.rooms.B9.params && afterEdited.rooms.B9.params.note, ['hi'], 'the placer’s other edit to the room survives');
    assert.ok((editedSave.json.conflicts || []).some(c => c.key === 'B9' && c.erased === '2'), `placer told on the edited save too: ${JSON.stringify(editedSave.json.conflicts)}`);
    assert.doesNotMatch((editedSave.json.errors || []).join('\n'), /unknown tile/, 'no gate jargon reaches the user');
  } finally {
    await stop(srv);
    rmSync(dir, { recursive: true, force: true });
  }
});
