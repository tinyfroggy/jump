// QA campaign 6 (tools): D6-1..D6-6 regressions for the dev server and the
// developer tools. Each test names the finding it pins; plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const run = (script, args = [], opts = {}) => spawnSync(process.execPath, [script, ...args],
  { cwd: ROOT, encoding: 'utf8', timeout: 60000, ...opts });
const out = r => `${r.stdout || ''}${r.stderr || ''}`;
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${s}`);

// --- dev server (D6-4, D6-5, D6-6) ---------------------------------------------------------------
const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
// R-ART-10: finite, load-tolerant dev-server waits (30 s requests, 400 readiness polls).
const HTTP_TIMEOUT_MS = 30000;
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = HTTP_TIMEOUT_MS } = {}) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path, method, headers }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: t }));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end(body);
});
function serveSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa6-serve-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  return dir;
}
async function spawnServe(env = {}, dir = ROOT) {
  const port = await freePort();
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port), ...env }, stdio: 'pipe' });
  let log = '';
  srv.stdout.on('data', d => log += d);
  srv.stderr.on('data', d => log += d);
  let up = false;
  for (let i = 0; i < 400 && !up && srv.exitCode === null; i++) {
    try { up = (await httpReq(port, '/__dev/ping', { timeoutMs: 1000 })).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  return { srv, port, up, log: () => log };
}

// D6-4: a URL containing %00 decodes to a NUL byte, which no filesystem call
// accepts (ERR_INVALID_ARG_VALUE) — that is a malformed client path (400),
// like the other undecodable encodings, not a 500.
// D6-6: static content types are keyed case-insensitively (UPPER.JS is JS).
test('tools QA6: dev server answers 400 for %00 paths and mime-types upper-case extensions (D6-4, D6-6)', async () => {
  const dir = serveSandbox();
  const { srv, port, up } = await spawnServe({}, dir);
  try {
    assert.ok(up, 'server starts');
    writeFileSync(join(dir, 'UPPER.JS'), 'console.log("upper");\n');
    writeFileSync(join(dir, 'STYLE.CSS'), 'body{}\n');
    for (const p of ['/foo%00bar', '/index.html%00.png', '/editor/rooms.html%00']) {
      const r = await httpReq(port, p);
      assert.equal(r.status, 400, `${p} -> ${r.status} (want 400 Bad request)`);
    }
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'server survives %00 paths');
    const js = await httpReq(port, '/UPPER.JS');
    assert.equal(js.status, 200, `UPPER.JS -> ${js.status}`);
    assert.match(js.headers['content-type'] || '', /^text\/javascript/, `UPPER.JS content-type: ${js.headers['content-type']}`);
    const css = await httpReq(port, '/STYLE.CSS');
    assert.match(css.headers['content-type'] || '', /^text\/css/, `STYLE.CSS content-type: ${css.headers['content-type']}`);
    assert.match((await httpReq(port, '/tools/serve.mjs')).headers['content-type'] || '', /^text\/javascript/, 'lower-case .mjs unchanged');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});

// D6-2: reach honours the --rooms=<x> equals form (an unknown room is named
// at once, not silently analysed as the whole world) and rejects an empty
// --rooms selection instead of writing a vacuous part-(b) report with exit 0.
test('tools QA6: reach --rooms= form is honoured and an empty selection is a usage error (D6-2)', () => {
  const reachJson = join(ROOT, 'dist/works/reach.json');
  const hadReach = existsSync(reachJson);
  const beforeReach = hadReach ? readFileSync(reachJson) : null;
  try {
    const eq = run('tools/works/reach.mjs', ['--rooms=ZZZ'], { timeout: 20000 });
    const eqOut = out(eq);
    assert.notEqual(eq.status, 0, `--rooms=ZZZ exits non-zero:\n${eqOut.slice(0, 400)}`);
    assert.match(eqOut, /reach: unknown room ZZZ/, `--rooms=ZZZ names the room:\n${eqOut.slice(0, 400)}`);
    noStack(eqOut);
    for (const args of [['--rooms', ','], ['--rooms='], ['--rooms', ''], ['--rooms=,']]) {
      const r = run('tools/works/reach.mjs', [...args, '--parts', 'b'], { timeout: 30000 });
      const s = out(r);
      assert.notEqual(r.status, 0, `reach ${args.join(' ')} exits non-zero:\n${s.slice(0, 400)}`);
      assert.match(s, /reach: --rooms needs (a value|at least one room)/, `reach ${args.join(' ')} names the empty selection:\n${s.slice(0, 400)}`);
      noStack(s);
    }
    if (hadReach) assert.ok(readFileSync(reachJson).equals(beforeReach), 'rejected reach runs do not overwrite dist/works/reach.json');
    else assert.equal(existsSync(reachJson), false, 'rejected reach runs write no report');
  } finally {
    if (hadReach) writeFileSync(reachJson, beforeReach); else rmSync(reachJson, { force: true });
  }
});

// D6-3: unknown/typo flags and extra positionals are a named usage error
// (exit 2, "unknown option") in every tool — never a silent run with
// defaults. The destructive case is foes-plan: --chek used to mean "write"
// and silently rewrote the hand-edited plan file with exit 0.
test('tools QA6: unknown flags and extra positionals are usage errors, not silent runs (D6-3)', () => {
  const badPw = { PLAYWRIGHT_CORE: '/nonexistent-qa6-pw' };
  const cases = [
    // [script, args, env, timeout, want]
    ['tools/works/door-audit.mjs', ['--bogus'], {}, 30000, /door-audit: unknown option "--bogus"/],
    ['tools/works/door-audit.mjs', ['A1'], {}, 30000, /door-audit: unknown option "A1"|door-audit: unexpected argument "A1"/],
    ['tools/works/door-audit.mjs', ['--json=x'], {}, 30000, /door-audit: unknown option "--json=x"/],
    ['tools/works/room-ids.mjs', ['--bogus'], {}, 30000, /unknown option "--bogus"/],
    ['tools/works/author-works.mjs', ['--check', '--bogus'], {}, 60000, /author-works: unknown option "--bogus"/],
    ['tools/works/perf.mjs', ['--bogus'], badPw, 30000, /perf: unknown option "--bogus"/],
    ['tools/works/perf.mjs', ['positional'], badPw, 30000, /perf: unknown option "positional"|perf: unexpected argument "positional"/],
    ['tools/works/spoiler-map.mjs', ['--bogus'], badPw, 30000, /spoiler-map: unknown option "--bogus"/],
    ['tools/works/browser-smoke.mjs', ['--bogus'], badPw, 30000, /browser-smoke: unknown option "--bogus"/],
    ['tools/works/gallery.mjs', ['--bogus'], badPw, 30000, /gallery: unknown option "--bogus"/],
    ['tools/works/record.mjs', ['--bogus'], badPw, 30000, /record: unknown option "--bogus"/],
    ['tools/works/run-routes.mjs', ['--bogus'], {}, 30000, /run-routes: unknown option "--bogus"/],
    ['tools/works/reach.mjs', ['--bogus'], {}, 30000, /reach: unknown option "--bogus"/],
    ['tools/works/art/ui-shots.mjs', ['--bogus'], badPw, 30000, /ui-shots: unknown option "--bogus"/],
  ];
  for (const [script, args, env, timeout, want] of cases) {
    const r = run(script, args, { timeout, env: { ...process.env, ...env } });
    const s = out(r);
    assert.equal(r.status, 2, `${script} ${args.join(' ')} exits 2 (usage):\n${s.slice(0, 400)}`);
    assert.match(s, want, `${script} ${args.join(' ')} names the bad option:\n${s.slice(0, 400)}`);
    assert.doesNotMatch(s, /playwright-core not found/, `${script} validates before any browser launch:\n${s.slice(0, 300)}`);
    noStack(s);
  }
  // spoiler-map's --scale=<x> equals form is honoured (reaches the browser
  // launch with a bad playwright-core, and a bad value is named as --scale).
  const eqGood = run('tools/works/spoiler-map.mjs', ['--scale=2'], { timeout: 30000, env: { ...process.env, ...badPw } });
  assert.match(out(eqGood), /playwright-core not found/, `--scale=2 reaches the browser launch (equals honoured):\n${out(eqGood).slice(0, 300)}`);
  const eqBad = run('tools/works/spoiler-map.mjs', ['--scale=abc'], { timeout: 30000, env: { ...process.env, ...badPw } });
  assert.notEqual(eqBad.status, 0, '--scale=abc exits non-zero');
  assert.match(out(eqBad), /spoiler-map: --scale needs/, `--scale=abc names --scale:\n${out(eqBad).slice(0, 300)}`);
  assert.doesNotMatch(out(eqBad), /playwright-core not found/, '--scale=abc is refused before the browser launch');
  // check.mjs: a typo'd flag must never burn the whole suite on HEAD.
  for (const args of [['--bogus-unknown-flag'], ['--bogus=1'], ['extra-positional']]) {
    const r = run('tools/check.mjs', args, { timeout: 20000 });
    const s = out(r);
    assert.equal(r.status, 2, `check ${args.join(' ')} exits 2 (usage):\n${s.slice(0, 400)}`);
    assert.match(s, /unknown option/, `check ${args.join(' ')} names the bad option:\n${s.slice(0, 400)}`);
    assert.doesNotMatch(s, /ok\s+test suite/, `check ${args.join(' ')} does not run the suite first:\n${s.slice(0, 400)}`);
    noStack(s);
  }
  // merge-pr: a second positional/flag typo is refused before any gh work.
  const mp = run('tools/merge-pr.mjs', ['57', '--bogus'], { timeout: 20000 });
  assert.equal(mp.status, 2, `merge-pr 57 --bogus exits 2:\n${out(mp).slice(0, 400)}`);
  assert.match(out(mp), /unknown option "--bogus"/, `merge-pr names the bad option:\n${out(mp).slice(0, 400)}`);
  noStack(out(mp));
});

test('tools QA6: foes-plan --chek writes nothing, merge-editor-data refuses a second file, catalog refuses flags (D6-3)', () => {
  // foes-plan in a sandbox copy with a hand-edit marker in the plan file.
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa6-foesplan-'));
  try {
    for (const d of ['js', 'tools']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
    const planFile = join(dir, 'tools/works/foes-added.mjs');
    const marked = readFileSync(planFile, 'utf8') + '// HAND EDIT MARKER keep me\n';
    writeFileSync(planFile, marked);
    for (const args of [['--chek'], ['extra'], ['--check', '--bogus']]) {
      const r = spawnSync(process.execPath, ['tools/works/foes-plan.mjs', ...args],
        { cwd: dir, encoding: 'utf8', timeout: 60000 });
      const s = out(r);
      assert.equal(r.status, 2, `foes-plan ${args.join(' ')} exits 2:\n${s.slice(0, 400)}`);
      assert.match(s, /foes-plan: unknown option/, `foes-plan ${args.join(' ')} names the bad option:\n${s.slice(0, 400)}`);
      assert.equal(readFileSync(planFile, 'utf8'), marked, `foes-plan ${args.join(' ')} wrote nothing (hand edit intact)`);
      noStack(s);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  // merge-editor-data: two work files — the second must be named, not ignored.
  const dir2 = mkdtempSync(join(tmpdir(), 'jump-qa6-merge-'));
  try {
    for (const d of ['js', 'tools', 'editor']) cpSync(join(ROOT, d), join(dir2, d), { recursive: true });
    const work1 = join(dir2, 'work1.json'), work2 = join(dir2, 'work2.json');
    const sprite = name => JSON.stringify({ version: 1, sprites: { [name]: { palette: { '.': null, a: '#ff0000' }, frames: [['aa']], fps: 6 } } });
    writeFileSync(work1, sprite('qa6one'));
    writeFileSync(work2, sprite('qa6two'));
    const dataFile = join(dir2, 'js/works/custom-data.js');
    const before = readFileSync(dataFile, 'utf8');
    const r = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', work1, work2, '--dry-run'],
      { cwd: dir2, encoding: 'utf8', timeout: 60000 });
    const s = out(r);
    assert.equal(r.status, 2, `merge-editor-data with two files exits 2:\n${s.slice(0, 400)}`);
    assert.match(s, /unexpected argument/, `merge-editor-data names the extra file:\n${s.slice(0, 400)}`);
    assert.equal(readFileSync(dataFile, 'utf8'), before, 'merge-editor-data wrote nothing');
    noStack(s);
  } finally { rmSync(dir2, { recursive: true, force: true }); }
  // enemy-trap-catalog: --help is not an output path; two outputs are refused.
  const dir3 = mkdtempSync(join(tmpdir(), 'jump-qa6-catalog-'));
  try {
    for (const args of [['--help'], ['--bogus'], ['a.html', 'b.html']]) {
      const r = spawnSync(process.execPath, [join(ROOT, 'tools/works/enemy-trap-catalog.mjs'), ...args],
        { cwd: dir3, encoding: 'utf8', timeout: 60000 });
      const s = out(r);
      assert.equal(r.status, 2, `enemy-trap-catalog ${args.join(' ')} exits 2:\n${s.slice(0, 400)}`);
      assert.match(s, /enemy-trap-catalog: (unknown option|unexpected argument)/, `catalog ${args.join(' ')} names the bad argument:\n${s.slice(0, 400)}`);
      noStack(s);
    }
    assert.equal(existsSync(join(dir3, '--help')), false, 'no file literally named --help was created');
    assert.equal(existsSync(join(dir3, 'a.html')), false, 'no catalog page was written');
  } finally { rmSync(dir3, { recursive: true, force: true }); }
  // author-works: an unknown room positional is named before anything is written.
  const dir4 = mkdtempSync(join(tmpdir(), 'jump-qa6-author-'));
  try {
    for (const d of ['js', 'tools']) cpSync(join(ROOT, d), join(dir4, d), { recursive: true });
    const mapsFile = join(dir4, 'js/works/room-maps.js');
    const beforeMaps = readFileSync(mapsFile, 'utf8');
    const r = spawnSync(process.execPath, ['tools/works/author-works.mjs', 'NOPE42'],
      { cwd: dir4, encoding: 'utf8', timeout: 60000 });
    const s = out(r);
    assert.equal(r.status, 2, `author-works NOPE42 exits 2:\n${s.slice(0, 400)}`);
    assert.match(s, /author-works: unknown room "NOPE42"/, `author-works names the room:\n${s.slice(0, 400)}`);
    assert.equal(readFileSync(mapsFile, 'utf8'), beforeMaps, 'author-works wrote no maps for an unknown room');
    noStack(s);
  } finally { rmSync(dir4, { recursive: true, force: true }); }
});

// D6-1: the gallery menus capture must reach the pause menu and the map.
// The awakening scene's last Enter only finishes the typewriter text, so a
// fixed three Enters leaves the scene open: Escape then closes the scene
// instead of opening pause, the "pause" shot is gameplay, and pick('Map')
// throws. Needs a real browser (skipped without PLAYWRIGHT_CORE, like QA3).
test('tools QA6: gallery menus capture reaches pause and map (D6-1)', async t => {
  if (!process.env.PLAYWRIGHT_CORE) { t.skip('PLAYWRIGHT_CORE not set'); return; }
  const shotsPath = join(ROOT, 'dist/works/gallery/shots.json');
  const hadShots = existsSync(shotsPath);
  const beforeShots = hadShots ? readFileSync(shotsPath) : null;
  const { srv, port, up } = await spawnServe({}, ROOT);
  try {
    assert.ok(up, 'server starts');
    const r = run('tools/works/gallery.mjs', ['--only', 'menus'], {
      timeout: 900000, env: { ...process.env, JUMP_URL: `http://127.0.0.1:${port}/` },
    });
    const s = out(r);
    // Lead with the child's status and last output lines so a failure reason (stderr is
    // appended after stdout) survives the reporter's short excerpt, then keep the tail.
    const tail = s.trimEnd().split('\n').slice(-5).join('\n');
    assert.equal(r.status, 0, `gallery --only menus completes (status=${r.status}, signal=${r.signal ?? 'none'}):\n${tail}\n--- tail ---\n${s.slice(-1200)}`);
    assert.match(s, /menus\/20-pause\.png/, 'the pause shot was taken');
    assert.match(s, /menus\/21-map-first-room\.png/, 'the map shot was taken');
    const shots = JSON.parse(readFileSync(shotsPath, 'utf8')).shots;
    assert.ok(shots.some(x => x.file === 'img/menus/20-pause.png'), 'shots.json lists the pause shot');
    assert.ok(shots.some(x => x.file === 'img/menus/21-map-first-room.png'), 'shots.json lists the map shot');
    noStack(s);
  } finally {
    srv.kill();
    if (hadShots) writeFileSync(shotsPath, beforeShots); else rmSync(shotsPath, { force: true });
  }
});

// D6-5: the dev API gates are uniform — ping is GET-only and analytics
// demands the same application/json media type custom already demands
// (415 "send JSON"), including the no-body/no-Content-Type forms.
test('tools QA6: ping is GET-only and analytics requires application/json (D6-5)', async () => {
  const dir = serveSandbox();
  const work = mkdtempSync(join(tmpdir(), 'jump-qa6-work-'));
  const { srv, port, up } = await spawnServe({ JUMP_WORK: work }, dir);
  try {
    assert.ok(up, 'server starts');
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'GET ping control');
    for (const method of ['DELETE', 'PUT', 'POST', 'PATCH', 'OPTIONS', 'HEAD']) {
      const r = await httpReq(port, '/__dev/ping', { method });
      assert.equal(r.status, 405, `${method} /__dev/ping -> ${r.status} (want 405)`);
    }
    const payload = JSON.stringify({ kind: 'game', data: { created: 1, events: [{ i: 1 }] } });
    for (const [label, headers] of [
      ['text/plain', { 'Content-Type': 'text/plain' }],
      ['no content type', {}],
      ['application/jsonx', { 'Content-Type': 'application/jsonx' }],
    ]) {
      const r = await httpReq(port, '/__dev/analytics', { method: 'POST', headers, body: payload });
      assert.equal(r.status, 415, `analytics ${label} -> ${r.status} (want 415)`);
      assert.match(r.body, /send JSON/, `analytics ${label} names the media type: ${r.body.slice(0, 200)}`);
    }
    const good = await httpReq(port, '/__dev/analytics', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload,
    });
    assert.equal(good.status, 200, `analytics application/json control -> ${good.status} ${good.body.slice(0, 200)}`);
    assert.match(good.body, /"saved":true/, 'valid analytics still saves');
    const goodParams = await httpReq(port, '/__dev/analytics', {
      method: 'POST', headers: { 'Content-Type': 'Application/JSON; charset=utf-8' }, body: payload,
    });
    assert.equal(goodParams.status, 200, 'analytics media-type parameters/case tolerated, like custom');
  } finally {
    srv.kill();
    rmSync(dir, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
  }
});
