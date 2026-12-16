// DEVX-8: the Works browser tools share npm start's port 8080, and a failed page load names the
// URL tried plus the PORT / JUMP_URL remedy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { BASE, connectionMessage, wrapPageGoto } from '../../tools/works/browser-kit.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

test('browser kit: default URL is http://127.0.0.1:8080/ like npm start (DEVX-8)', () => {
  const env = { ...process.env };
  delete env.JUMP_URL;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e',
    "const m = await import('./tools/works/browser-kit.mjs'); console.log(m.BASE);"], { cwd: ROOT, encoding: 'utf8', env });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'http://127.0.0.1:8080/');
  // With JUMP_URL set, that URL wins (no hard-coded port left behind).
  const r2 = spawnSync(process.execPath, ['--input-type=module', '-e',
    "const m = await import('./tools/works/browser-kit.mjs'); console.log(m.BASE);"],
    { cwd: ROOT, encoding: 'utf8', env: { ...env, JUMP_URL: 'http://127.0.0.1:9123/' } });
  assert.equal(r2.stdout.trim(), 'http://127.0.0.1:9123/');
  assert.equal(BASE, process.env.JUMP_URL || 'http://127.0.0.1:8080/');
});

test('browser kit: failed navigation names the URL and the PORT/JUMP_URL remedy (DEVX-8)', async () => {
  const msg = connectionMessage('http://127.0.0.1:8080/?x', new Error('page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:8080/\nCall log:\n - opening page'), 'http://127.0.0.1:8080/');
  assert.match(msg, /cannot open http:\/\/127\.0\.0\.1:8080\/\?x/);
  assert.match(msg, /ERR_CONNECTION_REFUSED/);
  assert.match(msg, /PORT=8080 node tools\/serve\.mjs/);
  assert.match(msg, /set JUMP_URL/);
  assert.doesNotMatch(msg, /\n\s+at\s+/);
  const page = { goto: async () => { throw new Error('page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:9/'); } };
  wrapPageGoto(page, 'http://127.0.0.1:9/');
  await assert.rejects(() => page.goto('http://127.0.0.1:9/'), e => /cannot open http:\/\/127\.0\.0\.1:9\//.test(e.message) && /set JUMP_URL/.test(e.message));
  // Valid navigation still returns the original result untouched.
  const ok = { goto: async (u, o) => ({ u, o }) };
  wrapPageGoto(ok);
  assert.deepEqual(await ok.goto('/x', { waitUntil: 'load' }), { u: '/x', o: { waitUntil: 'load' } });
});
