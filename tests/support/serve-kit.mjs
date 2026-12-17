// Start the dev server (tools/serve.mjs) on a fresh loopback port that only the child binds.
// Picking a port with listen(0), closing it and then spawning the server leaves a race: under
// the full parallel suite (or a concurrent check) another process can take the port between
// close and spawn, and the child exits with EADDRINUSE. This helper retries on that listen
// failure with a new port until /__dev/ping answers, up to a finite number of attempts. When it
// gives up (up: false) no child it started is left running.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';

export const MAX_ATTEMPTS = 8;
export const READY_TRIES = 400;
const READY_DELAY_MS = 100;
const PING_TIMEOUT_MS = 1000;
const PING_PATH = '/__dev/ping';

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
    if (up) return { srv, port, up, attempts: attempt, log: () => allLog };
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
