// R-ART-ACTORS-obs2: the dev-server tests used to pick a free port, release it and only then
// spawn tools/serve.mjs; another process could take the port in between (EADDRINUSE). This
// forces that race: the first picked port is held open by another listener, and the shared
// helper must retry on a fresh port until /__dev/ping answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freePort, startServe, MAX_ATTEMPTS } from '../support/serve-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const HTTP_TIMEOUT_MS = 180000;
const get = (port, path) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path, method: 'GET' }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(HTTP_TIMEOUT_MS, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end();
});

test('serve-kit: a port lost between pick and spawn is retried on a fresh port (R-ART-ACTORS-obs2)', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-serve-kit-race-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  const heldSockets = new Set();
  const holder = createServer(sock => {
    heldSockets.add(sock);
    sock.on('close', () => heldSockets.delete(sock));
    sock.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  });
  await new Promise((res, rej) => { holder.once('error', rej); holder.listen(0, '127.0.0.1', res); });
  const heldPort = holder.address().port;
  try {
    for (const stdio of ['pipe', 'ignore']) {
      let picks = 0, srv = null;
      const portPicker = async () => {
        picks++;
        return picks === 1 ? heldPort : await freePort();
      };
      try {
        const started = await startServe({ cwd: dir, stdio, portPicker });
        srv = started.srv;
        assert.equal(started.up, true, `${stdio}: helper starts despite the first port being held (${started.log().slice(0, 300)})`);
        // The contract is "retry on a fresh port until one works, bounded by MAX_ATTEMPTS", not
        // "exactly one retry": the picker's follow-up freePort() can itself lose the pick/spawn
        // race under load (that is the very race under test), so attempts may be more than 2.
        assert.ok(started.attempts >= 2, `${stdio}: helper retried after the EADDRINUSE exit (attempts=${started.attempts})`);
        assert.ok(started.attempts <= MAX_ATTEMPTS, `${stdio}: retries are bounded (attempts=${started.attempts} <= ${MAX_ATTEMPTS})`);
        assert.equal(picks, started.attempts, `${stdio}: the port picker was consulted once per attempt`);
        assert.notEqual(started.port, heldPort, `${stdio}: the server moved to another port`);
        assert.match(started.log(), /EADDRINUSE|address already in use/, `${stdio}: first attempt logged the listen failure`);
        const ping = await get(started.port, '/__dev/ping');
        assert.equal(ping.status, 200, `${stdio}: /__dev/ping answers on the retried port`);
      } finally {
        if (srv && srv.exitCode === null && srv.signalCode === null) srv.kill();
      }
    }
  } finally {
    for (const sock of heldSockets) sock.destroy();
    await new Promise(r => holder.close(r));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('serve-kit: a foreign server answering /__dev/ping on the lost port is not taken for ours', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-serve-kit-foreign-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  // Another test's dev server won the port: it answers the ping with 200 like ours would.
  const heldSockets = new Set();
  const foreign = createServer(sock => {
    heldSockets.add(sock);
    sock.on('close', () => heldSockets.delete(sock));
    sock.end('HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: 2\r\n\r\nok');
  });
  await new Promise((res, rej) => { foreign.once('error', rej); foreign.listen(0, '127.0.0.1', res); });
  const heldPort = foreign.address().port;
  try {
    for (const stdio of ['pipe', 'ignore']) {
      let picks = 0, srv = null;
      const portPicker = async () => (++picks === 1 ? heldPort : await freePort());
      try {
        const started = await startServe({ cwd: dir, stdio, portPicker });
        srv = started.srv;
        assert.notEqual(started.port, heldPort, `${stdio}: the helper did not settle on the foreign server's port`);
        assert.equal(started.up, true, `${stdio}: our own server came up on a fresh port (${started.log().slice(0, 300)})`);
        // Same bounded-retry contract as above: at least one retry, never more than the bound,
        // and one picker call per attempt (a follow-up pick can lose its own race under load).
        assert.ok(started.attempts >= 2, `${stdio}: retried after its own EADDRINUSE exit (attempts=${started.attempts})`);
        assert.ok(started.attempts <= MAX_ATTEMPTS, `${stdio}: retries are bounded (attempts=${started.attempts} <= ${MAX_ATTEMPTS})`);
        assert.equal(picks, started.attempts, `${stdio}: the port picker was consulted once per attempt`);
        assert.equal(srv.exitCode, null, `${stdio}: the returned child is the live server`);
      } finally {
        if (srv && srv.exitCode === null && srv.signalCode === null) srv.kill();
      }
    }
  } finally {
    for (const sock of heldSockets) sock.destroy();
    await new Promise(r => foreign.close(r));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('serve-kit: an output mode the helper cannot read is refused, so a foreign listener is never accepted (R-ART-ACTORS-1 r8)', async () => {
  // With 'inherit' (or an array or stream) the child's startup and EADDRINUSE lines never reach
  // the helper, so a 200 ping from another process on the picked port would count as ours.
  let picks = 0;
  const portPicker = async () => { picks++; return await freePort(); };
  for (const stdio of ['inherit', ['ignore', 'inherit', 'inherit'], 'overlapped']) {
    let result;
    try { result = await startServe({ cwd: ROOT, stdio, portPicker, attempts: 1, readyTries: 1 }); } catch (err) { result = err; }
    // A helper that wrongly accepts the mode must not leave its server running.
    if (result && result.srv && result.srv.exitCode === null && result.srv.signalCode === null) result.srv.kill();
    assert.ok(result instanceof TypeError, `${JSON.stringify(stdio)} is refused (got ${result && result.constructor && result.constructor.name})`);
    assert.match(result.message, /stdio must be 'pipe' or 'ignore'/);
  }
  assert.equal(picks, 0, 'refused before any port is picked or server spawned');
});

test('serve-kit: a child that never becomes ready is stopped before up:false is returned (R-ART-28)', { timeout: 60000 }, async () => {
  // A stand-in dev server that listens and answers the ping, but never prints the startup line.
  const dir = mkdtempSync(join(tmpdir(), 'jump-serve-kit-unready-'));
  mkdirSync(join(dir, 'tools'));
  writeFileSync(join(dir, 'tools/serve.mjs'), `import { createServer } from 'node:http';
const port = Number(process.env.PORT);
createServer((q, r) => r.end('ok')).listen(port, '127.0.0.1', () => console.log('Listening on http://127.0.0.1:' + port));
`);
  let started = null;
  try {
    started = await startServe({ cwd: dir, attempts: 1, readyTries: 3, pingTimeoutMs: 150 });
    assert.equal(started.up, false, 'never ready');
    assert.ok(started.srv.exitCode !== null || started.srv.signalCode !== null, 'the child was stopped before the helper returned');
    let refused = false;
    try { await get(started.port, '/__dev/ping'); } catch { refused = true; }
    assert.ok(refused, 'nothing listens on its port any more');
  } finally {
    if (started && started.srv && started.srv.exitCode === null && started.srv.signalCode === null) started.srv.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  }
});
