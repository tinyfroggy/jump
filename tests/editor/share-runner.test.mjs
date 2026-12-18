// V7-persistence-5: the playability simulation child (tools/works/share-rules-run.mjs,
// spawned by the map author under --check/--strict) must never outlive the builder.
// The builder used to give it a 300 s cap while the dev server stops the builder at
// 150 s, so a stopped builder left a CPU-burning orphan simulation behind. Now the
// child's cap sits below the server's builder cap, and the child stops itself when
// its parent vanishes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../../js/works/room-maps.js';
import { DOOR_TABLE } from '../../js/works/rooms.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('V7-persistence-5: the share-check child cap sits below the dev server builder cap', () => {
  const serve = readFileSync(join(ROOT, 'tools/serve.mjs'), 'utf8');
  const serverCap = Number(/const AUTHOR_TIMEOUT_MS = (\d+);/.exec(serve)?.[1]);
  assert.ok(serverCap > 0, 'the server builder cap is found');
  const author = readFileSync(join(ROOT, 'tools/works/author-works.mjs'), 'utf8');
  const childCap = Number(/const SHARE_CHECK_TIMEOUT_MS = (\d+);/.exec(author)?.[1]);
  assert.ok(childCap > 0, 'the author child cap is found');
  assert.ok(childCap < serverCap, `child cap ${childCap} ms must be below the server builder cap ${serverCap} ms, so no simulation outlives a stopped builder`);
  const runner = readFileSync(join(ROOT, 'tools/works/share-rules-run.mjs'), 'utf8');
  assert.match(runner, /process\.ppid !== PARENT_PID/, 'the runner stops itself when its parent vanishes');
  assert.equal(Number(/const CAP_MS = (\d+);/.exec(runner)?.[1]), childCap, 'the runner cap matches the author child cap');
});

test('V7-persistence-5: the simulation child stops itself when the builder vanishes', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-share-runner-'));
  const runner = join(ROOT, 'tools/works/share-rules-run.mjs');
  // Enough copies of a real room that the simulation runs for tens of seconds:
  // killing the parent must stop the child long before the copies are judged.
  const room = { id: 'A2', lines: MAPS.A2, doors: DOOR_TABLE.A2 };
  const roomsJson = join(dir, 'rooms.json');
  writeFileSync(roomsJson, JSON.stringify({ rooms: Array.from({ length: 60 }, () => room) }));
  const pidFile = join(dir, 'runner.pid');
  const wrapper = join(dir, 'wrapper.mjs');
  writeFileSync(wrapper, `
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const child = spawn(process.execPath, ['--no-warnings', ${JSON.stringify(runner)}], { stdio: ['pipe', 'inherit', 'inherit'] });
writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));
child.stdin.end(readFileSync(${JSON.stringify(roomsJson)}, 'utf8'));
setInterval(() => {}, 1000);
`);
  const parent = spawn(process.execPath, [wrapper], { stdio: 'ignore' });
  let childPid = null;
  t.after(async () => {
    try { parent.kill('SIGKILL'); } catch { /* already gone */ }
    if (childPid && alive(childPid)) { try { process.kill(childPid, 'SIGKILL'); } catch { /* already gone */ } }
    rmSync(dir, { recursive: true, force: true });
  });
  for (let i = 0; i < 200 && !childPid; i++) {
    await sleep(100);
    if (existsSync(pidFile)) childPid = Number(readFileSync(pidFile, 'utf8')) || null;
  }
  assert.ok(childPid && alive(childPid), 'the simulation child is running');
  await sleep(1000); // well inside the simulation (60 rooms take far longer)
  parent.kill('SIGKILL'); // the builder is stopped hard, exactly as a server timeout does
  const deadline = Date.now() + 30000;
  while (alive(childPid) && Date.now() < deadline) await sleep(200);
  assert.equal(alive(childPid), false, 'the simulation child stopped itself once its parent vanished (it was still judging rooms when the parent died)');
});
