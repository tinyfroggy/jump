// QA campaign 3 (tools): D3-1..D3-12 regressions for the dev server and the
// developer tools. Each test names the finding it pins; plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, connect } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const run = (script, args = [], env = {}) => spawnSync(process.execPath, [script, ...args],
  { cwd: ROOT, encoding: 'utf8', timeout: 120000, env: { ...process.env, ...env } });
const out = r => `${r.stdout || ''}${r.stderr || ''}`;
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${s}`);

// D3-1: a tool invoked through a symlink (or a path needing URL encoding) must
// run its main block, not import silently and exit 0.
test('tools QA3: tools run when invoked via a symlink or an encoded path (D3-1)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-main-'));
  try {
    const spaced = join(dir, 'space dir #1');
    mkdirSync(spaced, { recursive: true });
    const doorLink = join(spaced, 'door-audit-link.mjs');
    symlinkSync(join(ROOT, 'tools/works/door-audit.mjs'), doorLink);
    const door = run(doorLink);
    assert.equal(door.status, 0, `door-audit via symlink runs:\n${out(door).slice(0, 400)}`);
    assert.match(out(door), /gate|shutter/, 'door-audit printed its audit through the symlink');

    const analyzeLink = join(dir, 'analyze-link.mjs');
    symlinkSync(join(ROOT, 'tools/works/audio/analyze.mjs'), analyzeLink);
    const analyze = run(analyzeLink, [join(dir, 'no-such.wav')]);
    assert.notEqual(analyze.status, 0, 'analyze via symlink runs (and fails on the missing file)');
    assert.match(out(analyze), /no audio files/, `analyze named the problem:\n${out(analyze)}`);

    const traceLink = join(dir, 'trace-link.mjs');
    symlinkSync(join(ROOT, 'tools/capture/trace.mjs'), traceLink);
    const trace = run(traceLink, ['--json', '01-sword']);
    assert.equal(trace.status, 0, `trace via symlink runs:\n${out(trace).slice(0, 400)}`);
    assert.match(out(trace), /01-sword-independent/, 'trace printed the scenario through the symlink');

    // spoiler-map's main launches a browser; with a bogus PLAYWRIGHT_CORE it must
    // at least attempt that (a named playwright error) instead of exiting 0 silently.
    const spoilerLink = join(dir, 'spoiler-link.mjs');
    symlinkSync(join(ROOT, 'tools/works/spoiler-map.mjs'), spoilerLink);
    const spoiler = run(spoilerLink, [], { PLAYWRIGHT_CORE: '/nonexistent-playwright-core-qa3' });
    assert.notEqual(spoiler.status, 0, 'spoiler-map via symlink attempts its main block');
    assert.match(out(spoiler), /playwright-core not found/, `spoiler-map attempted chromium:\n${out(spoiler).slice(0, 400)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- dev server (D3-3..D3-7, D3-9, and the serve.mjs part of D3-11) -------------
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
// A raw-socket request, for targets http.request would normalise away (//, absolute-form).
const rawReq = (port, requestLine, headers = {}) => new Promise((res, rej) => {
  const sock = connect({ host: '127.0.0.1', port }, () => {
    const hs = Object.entries({ Host: `127.0.0.1:${port}`, Connection: 'close', ...headers }).map(([k, v]) => `${k}: ${v}`).join('\r\n');
    sock.write(`${requestLine}\r\n${hs}\r\n\r\n`); // not end(): the server answers then closes (Connection: close)
  });
  sock.setTimeout(HTTP_TIMEOUT_MS, () => sock.destroy(new Error(`raw request timed out: ${requestLine}`)));
  let t = '';
  sock.on('data', d => t += d);
  sock.on('end', () => res({ status: Number((t.match(/^HTTP\/1\.[01] (\d+)/) || [])[1]), body: t }));
  sock.on('error', rej);
});
function serveSandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa3-serve-'));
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

test('tools QA3: dev server refuses version != 1 (D3-3), deep JSON is a JSON 400 (D3-4), // is not a 500 (D3-5), static methods are 405 (D3-6), foreign Host is 403 (D3-7)', async () => {
  const { srv, port, up } = await spawnServe();
  const customFile = join(ROOT, 'js/works/custom-data.js');
  const beforeBytes = readFileSync(customFile);
  const post = (body, headers = {}) => httpReq(port, '/__dev/custom', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  try {
    assert.ok(up, 'server starts');
    // D3-3: any finite number used to pass, and a real save wrote version 999 to disk,
    // which the merge/import tools refuse. A string still gets the old type message.
    for (const v of [999, 0, -5, 1.5, 2]) {
      const r = await post({ data: { version: v }, check: true });
      assert.equal(r.status, 400, `version ${v} -> ${r.status} ${r.body.slice(0, 160)}`);
      assert.match(r.body, /version must be 1/, `version ${v} message`);
    }
    const str = await post({ data: { version: '1' }, check: true });
    assert.equal(str.status, 400, `version "1" -> ${str.status}`);
    assert.match(str.body, /data\.version must be a number/);
    assert.equal((await post({ data: { version: 1 }, check: true })).status, 200, 'version 1 still checks');
    // D3-4: 5000-deep nesting must be a JSON 400, never a plaintext 500 stack overflow.
    const deep = `{"check":true,"data":{"rooms":{"A9":${'{"a":'.repeat(5000)}1${'}'.repeat(5000)}}}}`;
    const dr = await post(deep);
    assert.equal(dr.status, 400, `deep nesting -> ${dr.status} ${dr.body.slice(0, 160)}`);
    assert.match(dr.headers['content-type'] || '', /application\/json/, 'deep answer is JSON');
    assert.match(dr.body, /nested too deeply|too deep/i, `deep message: ${dr.body.slice(0, 160)}`);
    assert.equal((await httpReq(port, '/__dev/ping')).status, 200, 'server survives deep nesting');
    // D3-5: // and /// used to throw Invalid URL -> plaintext 500.
    for (const target of ['//', '///']) {
      const r = await rawReq(port, `GET ${target} HTTP/1.1`);
      assert.notEqual(r.status, 500, `${target} -> ${r.status} ${r.body.slice(0, 120)}`);
      assert.ok(r.status === 200 || r.status === 400, `${target} -> ${r.status}`);
    }
    const idx = await rawReq(port, 'GET //index.html HTTP/1.1');
    assert.equal(idx.status, 200, `//index.html -> ${idx.status}`);
    // D3-6: non-GET/HEAD methods on static paths used to return 200 with the body.
    for (const m of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
      const r = await httpReq(port, '/index.html', { method: m, body: m === 'POST' ? 'x' : null });
      assert.equal(r.status, 405, `${m} /index.html -> ${r.status}`);
      assert.doesNotMatch(r.body, /<!doctype/i, `${m} must not return the file body`);
    }
    assert.equal((await httpReq(port, '/index.html')).status, 200, 'GET still serves');
    const head = await httpReq(port, '/index.html', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.body, '', 'HEAD still has no body');
    // D3-7: a foreign Host (DNS rebinding) must not read the tree or the dev API.
    for (const [path, headers] of [
      ['/', { Host: 'evil.example' }],
      ['/', { Host: `evil.example:${port}` }],
      ['/js/works/custom-data.js', { Host: 'evil.example' }],
      ['/__dev/ping', { Host: 'evil.example' }],
      ['/', { Host: `127.0.0.1:${port + 1}` }],
    ]) {
      const r = await httpReq(port, path, { headers });
      assert.equal(r.status, 403, `${path} Host=${headers.Host} -> ${r.status}`);
    }
    const abs = await rawReq(port, 'GET http://evil.example/ HTTP/1.1');
    assert.equal(abs.status, 403, `absolute-form evil host -> ${abs.status}`);
    assert.equal((await httpReq(port, '/__dev/ping', { headers: { Host: `localhost:${port}` } })).status, 200, 'localhost Host still works');
  } finally {
    srv.kill();
    if (!readFileSync(customFile).equals(beforeBytes)) writeFileSync(customFile, beforeBytes);
  }
});

test('tools QA3: JUMP_WORK reload refuses version != 1 and analytics rotation never overwrites a log (D3-3, D3-9)', async () => {
  const work = mkdtempSync(join(tmpdir(), 'jump-qa3-work-'));
  const sandboxDir = serveSandbox();
  writeFileSync(join(work, 'my-work.json'), JSON.stringify({
    version: 999,
    sprites: { MAGICQA3SPRITE: { palette: { '.': null, a: '#ff0000' }, frames: [['aa', 'a.']] } },
  }));
  const { srv, port, up, log } = await spawnServe({ JUMP_WORK: work }, sandboxDir);
  try {
    assert.ok(up, `server starts (log: ${log().slice(0, 300)})`);
    assert.doesNotMatch(log(), /editor work is back in/, 'version 999 work is not loaded back in');
    assert.match(log(), /version 999|could not be read/, `plain version message:\n${log()}`);
    noStack(log());
    assert.doesNotMatch(readFileSync(join(sandboxDir, 'js/works/custom-data.js'), 'utf8'), /MAGICQA3SPRITE/, 'version 999 work was not applied to the copy');
    assert.ok(existsSync(join(work, 'backups')) && readdirSync(join(work, 'backups')).some(f => f.endsWith('-unread.json')), 'the refused work file is kept as a backup');
    // D3-9: three created values with the same digit tag must all survive rotation.
    const post = (created, marker) => httpReq(port, '/__dev/analytics', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'game', data: { created, events: [{ marker }] } }),
    });
    for (const [created, marker] of [['2026-01-01T01', 'AAA111'], ['2026-01-01 01', 'BBB222'], ['2026/01/01 01', 'CCC333']]) {
      assert.equal((await post(created, marker)).status, 200, `analytics ${marker}`);
    }
    const all = readdirSync(join(work, 'play-data')).map(f => readFileSync(join(work, 'play-data', f), 'utf8')).join('\n');
    for (const marker of ['AAA111', 'BBB222', 'CCC333']) assert.match(all, new RegExp(marker), `${marker} preserved after rotation`);
  } finally {
    srv.kill();
    rmSync(work, { recursive: true, force: true });
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test('tools QA3: the map author refuses custom data with version != 1 (D3-3 sibling)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa3-author-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  try {
    const empty = { version: 999, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
    writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(empty)};\n`);
    const r = spawnSync(process.execPath, ['tools/works/author-works.mjs', '--check'], { cwd: dir, encoding: 'utf8', timeout: 60000 });
    const s = out(r);
    assert.notEqual(r.status, 0, `version 999 refused:\n${s}`);
    assert.match(s, /version/, `message names the version:\n${s}`);
    noStack(s);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tools QA3: pre-push runs the pushed commit\'s checker, and refuses loudly when it has none (D3-10)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa3-hook-'));
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, 'tools'), { recursive: true });
  const marker = join(dir, 'marker.txt');
  const checker = verdict => `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(marker)}, ${JSON.stringify(verdict)} + ' ' + process.argv.slice(2).join(' '));\nprocess.exit(${verdict === 'COMMITTED' ? 0 : 9});\n`;
  const git = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
  const hook = refs => spawnSync('sh', [join(ROOT, '.githooks/pre-push')], { cwd: repo, input: refs, encoding: 'utf8', timeout: 60000 });
  const ZERO = '0'.repeat(40);
  try {
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 'qa3@example.invalid');
    git('config', 'user.name', 'QA3');
    writeFileSync(join(repo, 'tools/check.mjs'), checker('COMMITTED'));
    git('add', 'tools/check.mjs');
    git('commit', '-qm', 'with checker');
    const sha = git('rev-parse', 'HEAD').stdout.trim();
    const ref = `refs/heads/fix/x ${sha} refs/heads/fix/x ${ZERO}\n`;

    // Checker deleted from the working tree (uncommitted): the push must still be
    // checked with the pushed commit's checker, not silently skipped.
    rmSync(join(repo, 'tools/check.mjs'));
    let r = hook(ref);
    assert.equal(r.status, 0, `deleted working-tree checker does not skip the check:\n${r.stdout}${r.stderr}`);
    assert.match(readFileSync(marker, 'utf8'), /^COMMITTED/, 'the committed checker ran');

    // Checker weakened in the working tree (uncommitted, would fail): the pushed
    // commit's checker is still the one that runs.
    writeFileSync(join(repo, 'tools/check.mjs'), checker('WORKINGTREE'));
    r = hook(ref);
    assert.equal(r.status, 0, `working-tree checker edits do not weaken the gate:\n${r.stdout}${r.stderr}`);
    assert.match(readFileSync(marker, 'utf8'), /^COMMITTED/, 'the committed checker ran, not the working-tree one');

    // A commit with no checker at all: refuse loudly, never a silent pass.
    git('checkout', '-q', '--', 'tools/check.mjs');
    git('rm', '-q', 'tools/check.mjs');
    writeFileSync(join(repo, 'file.txt'), 'no checker here\n');
    git('add', 'file.txt');
    git('commit', '-qm', 'drop checker');
    const bareSha = git('rev-parse', 'HEAD').stdout.trim();
    r = hook(`refs/heads/fix/y ${bareSha} refs/heads/fix/y ${ZERO}\n`);
    assert.notEqual(r.status, 0, `a commit without the checker is not pushed unchecked:\n${r.stdout}${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /check\.mjs/, 'the refusal names the missing checker');

    // Pushing to main stays blocked even with no checker anywhere.
    r = hook(`refs/heads/fix/y ${bareSha} refs/heads/main ${ZERO}\n`);
    assert.equal(r.status, 1, 'main target blocked');
    assert.match(`${r.stdout}${r.stderr}`, /not allowed/, 'main refusal is named');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tools QA3: common operator errors are one plain named line, no stack (D3-11)', async t => {
  const cases = [
    // [label, script, args, env, want]
    ['walk unknown room', 'tools/works/walk.mjs', ['NOPE42'], {}, /walk: unknown room NOPE42/],
    ['reach --parts with no value', 'tools/works/reach.mjs', ['--parts'], {}, /reach: --parts needs a value/],
    ['reach --rooms unknown room', 'tools/works/reach.mjs', ['--parts', 'b', '--rooms', 'NOPE42'], {}, /reach: unknown room NOPE42/],
    ['perf --runs abc', 'tools/works/perf.mjs', ['--runs', 'abc'], {}, /perf: --runs/],
    ['record unknown clip', 'tools/works/record.mjs', ['nope-clip'], {}, /record: unknown clip nope-clip/],
    ['spoiler-map --scale -3', 'tools/works/spoiler-map.mjs', ['--scale', '-3'], {}, /spoiler-map: --scale/],
    ['pack-windows bad ref', 'tools/pack-windows.mjs', ['no-such-ref-qa3'], {}, /pack-windows: (cannot resolve|unknown)/],
    ['pack-windows unknown flag', 'tools/pack-windows.mjs', ['--unknown-flag'], {}, /pack-windows: unknown option/],
  ];
  for (const [label, script, args, env, want] of cases) {
    const r = run(join(ROOT, script), args, env);
    const s = out(r);
    assert.notEqual(r.status, 0, `${label}: exits non-zero:\n${s.slice(0, 300)}`);
    assert.match(s, want, `${label}:\n${s.slice(0, 400)}`);
    noStack(s);
    assert.doesNotMatch(s, /Command failed:/, `${label}: no exec wrapper noise:\n${s.slice(0, 300)}`);
  }
  // Bogus PLAYWRIGHT_CORE: the wrapped message must not carry a stack or an absolute path.
  const spoiler = run(join(ROOT, 'tools/works/spoiler-map.mjs'), [], { PLAYWRIGHT_CORE: '/nonexistent-playwright-core-qa3' });
  assert.notEqual(spoiler.status, 0, 'spoiler-map with bogus playwright-core exits non-zero');
  assert.match(out(spoiler), /spoiler-map: playwright-core not found/, `spoiler-map:\n${out(spoiler).slice(0, 400)}`);
  noStack(out(spoiler));
  // merge-pr with no gh on PATH: one plain line (the PR-number path needs the network,
  // so this pins the reporting, not GitHub).
  const noGh = run(join(ROOT, 'tools/merge-pr.mjs'), ['999999'], { PATH: '/nonexistent-qa3' });
  assert.notEqual(noGh.status, 0, 'merge-pr without gh exits non-zero');
  assert.match(out(noGh), /merge-pr:/, `merge-pr:\n${out(noGh).slice(0, 400)}`);
  noStack(out(noGh));
  // gallery with a corrupt shots.json (dist/ is gitignored; restored below).
  const shotsPath = join(ROOT, 'dist/works/gallery/shots.json');
  const hadShots = existsSync(shotsPath);
  const beforeShots = hadShots ? readFileSync(shotsPath) : null;
  mkdirSync(join(ROOT, 'dist/works/gallery'), { recursive: true });
  writeFileSync(shotsPath, '{corrupt qa3');
  try {
    const g = run(join(ROOT, 'tools/works/gallery.mjs'), []);
    assert.notEqual(g.status, 0, 'gallery exits non-zero on corrupt shots.json');
    assert.match(out(g), /gallery: .*shots\.json/, `gallery:\n${out(g).slice(0, 400)}`);
    noStack(out(g));
  } finally {
    if (hadShots) writeFileSync(shotsPath, beforeShots); else rmSync(shotsPath, { force: true });
  }
  // browser-smoke with the server down (needs a real playwright-core to get that far).
  if (!process.env.PLAYWRIGHT_CORE) { t.skip('PLAYWRIGHT_CORE not set'); return; }
  const deadPort = await freePort();
  const smoke = run(join(ROOT, 'tools/works/browser-smoke.mjs'), [], { JUMP_URL: `http://127.0.0.1:${deadPort}/` });
  assert.notEqual(smoke.status, 0, 'browser-smoke exits non-zero with the server down');
  assert.match(out(smoke), /browser-smoke: .*ERR_CONNECTION_REFUSED|browser-smoke: .*refused/, `browser-smoke:\n${out(smoke).slice(0, 600)}`);
  noStack(out(smoke));
});

test('tools QA3: a dev server that cannot listen says so in one plain line, no stack (D3-11 serve)', async () => {
  const port = await freePort();
  const holder = createServer();
  await new Promise(res => holder.listen(port, '127.0.0.1', res));
  try {
    const r = spawnSync(process.execPath, ['tools/serve.mjs'], {
      cwd: ROOT, encoding: 'utf8', timeout: 30000, env: { ...process.env, PORT: String(port) },
    });
    const s = out(r);
    assert.notEqual(r.status, 0, `second server exits non-zero:\n${s}`);
    assert.match(s, /EADDRINUSE|address already in use/, `names the listen failure:\n${s}`);
    assert.doesNotMatch(s, /\n\s+at\s/, `no stack trace:\n${s}`);
  } finally {
    await new Promise(res => holder.close(res));
  }
});

