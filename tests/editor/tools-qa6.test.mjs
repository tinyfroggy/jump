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
const httpReq = (port, path, { method = 'GET', body = null, headers = {}, timeoutMs = 5000 } = {}) => new Promise((res, rej) => {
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
  for (let i = 0; i < 80 && !up && srv.exitCode === null; i++) {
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
