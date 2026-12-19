// Start the dev server (tools/serve.mjs) on a fresh loopback port that only the child binds.
// Picking a port with listen(0), closing it and then spawning the server leaves a race: under
// the full parallel suite (or a concurrent check) another process can take the port between
// close and spawn, and the child exits with EADDRINUSE. This helper retries on that listen
// failure with a new port until /__dev/ping answers, up to a finite number of attempts. When it
// gives up (up: false) no child it started is left running.
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, realpathSync } from 'node:fs';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_ATTEMPTS = 8;
// The limits only catch a hang. Before it listens, the server rebuilds maps that do not match the
// data (several tests write such a pair), which took longer than 40 s on a loaded machine.
export const READY_TRIES = 3000;
const READY_DELAY_MS = 100;
const PING_TIMEOUT_MS = 1000;
const PING_PATH = '/__dev/ping';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));

// A dev server writes into its own tree (saves, and repairs at startup), so a test server must
// never run on the checkout under test: its writes race the tests that copy that tree and leave
// the developer's editor data files modified. Use this throwaway copy of the game instead; the
// caller removes it.
export function gameSandbox(prefix = 'jump-game-') {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  for (const name of ['index.html', 'editor', 'js', 'tools']) {
    cpSync(join(REPO_ROOT, name), join(dir, name), { recursive: true, filter: src => !src.endsWith('.tmp') });
  }
  return dir;
}

// Real paths, so a sandbox whose js/ or tools/ is only a link back to the checkout counts too.
const realOrNull = file => { try { return realpathSync(file); } catch { return null; } };
const usesCheckout = cwd => ['tools/serve.mjs', 'js/works/custom-data.js'].some(file => {
  const theirs = realOrNull(join(cwd, file));
  return theirs !== null && theirs === realOrNull(join(REPO_ROOT, file));
});

// A server that ends without its test stopping it was stopped from outside (another process's
// `pkill -f serve.mjs`, the OS) or crashed: every request after that fails with "socket hang up"
// or ECONNREFUSED, so say what really happened next to those failures.
const reportUnexpectedExit = (srv, log) => srv.once('exit', (code, signal) => {
  if (srv.killed) return;
  process.stderr.write(`serve-kit: the test's dev server (pid ${srv.pid}) ended without the test stopping it: ` +
    `code ${code}, signal ${signal}. Its last output:\n${log().slice(-600)}\n`);
});

// R-ART-10: finite, load-tolerant defaults; tests keep their own request timeouts too.
export const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});

const ping = (port, timeoutMs) => new Promise((res, rej) => {
  const q = httpRequest({ host: '127.0.0.1', port, path: PING_PATH, method: 'GET' }, r => {
    r.resume();
    r.on('end', () => res(r.statusCode));
  });
  q.setTimeout(timeoutMs, () => q.destroy(new Error(`request timed out: ${PING_PATH}`)));
  q.on('error', rej);
  q.end();
});

const listenFailed = log => /EADDRINUSE|address already in use/i.test(log);
// tools/serve.mjs prints this from its listen callback. A 200 ping on the picked port only
// counts once our own child has printed it: when another process won the port, that process
// may answer the ping while our child is still on its way to an EADDRINUSE exit.
const LISTENING = /Jump running at /;

export async function startServe({
  cwd = process.cwd(),
  env = {},
  stdio = 'pipe',
  portPicker = freePort,
  attempts = MAX_ATTEMPTS,
  readyTries = READY_TRIES,
  pingTimeoutMs = PING_TIMEOUT_MS,
} = {}) {
  // The helper must read the child's own output in every mode: its startup line is what tells
  // our server from another process answering the ping on the picked port, and its EADDRINUSE
  // line is what triggers a retry. 'ignore' uses a drained pipe that never reaches the test's
  // output. Any other mode ('inherit', an array, a stream) would hide both lines, so it is
  // refused rather than silently accepting any listener (R-ART-ACTORS-1 r8).
  if (stdio !== 'pipe' && stdio !== 'ignore') {
    throw new TypeError(`startServe: stdio must be 'pipe' or 'ignore' (got ${JSON.stringify(stdio)})`);
  }
  if (usesCheckout(cwd)) {
    throw new Error('startServe: the server would run on the checkout under test and can rewrite its editor data files; pass cwd: gameSandbox()');
  }
  let allLog = '';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const port = await portPicker();
    const srv = spawn(process.execPath, ['tools/serve.mjs'], {
      cwd,
      env: { ...process.env, ...env, PORT: String(port) },
      stdio: 'pipe',
    });
    let log = '';
    srv.stdout.on('data', d => { log += d; allLog += d; });
    srv.stderr.on('data', d => { log += d; allLog += d; });
    const closed = new Promise(r => srv.once('close', r));
    let up = false;
    for (let i = 0; i < readyTries && !up && srv.exitCode === null && srv.signalCode === null; i++) {
      let answered = false;
      try { answered = (await ping(port, pingTimeoutMs)) === 200; } catch { answered = false; }
      up = answered && LISTENING.test(log);
      if (!up) await new Promise(r => setTimeout(r, READY_DELAY_MS));
    }
    if (up) {
      reportUnexpectedExit(srv, () => log);
      return { srv, port, up, attempts: attempt, log: () => allLog };
    }
    const alive = srv.exitCode === null && srv.signalCode === null;
    if (!alive) {
      await closed;
      if (listenFailed(log) && attempt < attempts) continue;
    } else {
      // R-ART-28: a child that runs but never became ready (no startup line, no ping) is stopped
      // here: the caller only gets up:false and would otherwise leave it listening.
      srv.kill('SIGKILL');
      await closed;
    }
    return { srv, port, up: false, attempts: attempt, log: () => allLog };
  }
  return { srv: null, port: null, up: false, attempts, log: () => allLog };
}
