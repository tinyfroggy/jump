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
  const armedFile = join(dir, 'runner.armed');
  const stdoutFile = join(dir, 'runner.out');
  const wrapper = join(dir, 'wrapper.mjs');
  writeFileSync(wrapper, `
import { spawn } from 'node:child_process';
import { openSync, readFileSync, writeFileSync } from 'node:fs';
// The child's stdout goes straight to the file by inherited fd, not through this wrapper:
// the test kills this wrapper, and a finished child's verdicts piped through a dead wrapper
// would write nowhere — letting a natural finish pass for a watched stop (plant-proven).
const child = spawn(process.execPath, ['--no-warnings', ${JSON.stringify(runner)}], { stdio: ['pipe', openSync(${JSON.stringify(stdoutFile)}, 'w'), 'inherit'] });
writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));
// The child captures its parent pid and arms its vanishing watch before it reads stdin, so
// hold stdin open until the child is parked in that read — /proc shows it sleeping with its
// CPU time frozen. Ending stdin at spawn raced the capture under load: a parent killed
// while the child was still loading modules left it watching the reaper's pid, so it never
// stopped (probed: ppid had changed, child still judging 43 s later; V8-FLAKE-1).
const cpuState = () => {
  try {
    const s = readFileSync('/proc/' + child.pid + '/stat', 'utf8');
    const rest = s.slice(s.lastIndexOf(')') + 2).split(' ');
    return { state: rest[0], ticks: Number(rest[11]) + Number(rest[12]) };
  } catch { return null; }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
if (cpuState()) {
  let prev = null, stable = 0;
  while (stable < 8 && child.exitCode === null) {
    await sleep(250);
    const now = cpuState();
    if (now && prev && now.state === 'S' && now.ticks === prev.ticks) stable++; else stable = 0;
    prev = now;
  }
} else {
  await sleep(2000); // no /proc (non-Linux): give the child its loading moment, as before
}
writeFileSync(${JSON.stringify(armedFile)}, '');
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
  // Wall-clock waits for CPU-starved stages (wrapper boot, child module load): finite and
  // load-tolerant like the R-ART-10 bounds. The stop wait stays below the child's own
  // 120 s cap, so a child that merely outlives the cap cannot pass for one that watched.
  const WAIT_MS = 180000;
  const STOP_WAIT_MS = 90000;
  const waitForFile = async (file, what) => {
    const end = Date.now() + WAIT_MS;
    while (!existsSync(file) && Date.now() < end) await sleep(100);
    assert.ok(existsSync(file), what);
  };
  await waitForFile(pidFile, 'the wrapper reported the simulation child pid');
  childPid = Number(readFileSync(pidFile, 'utf8')) || null;
  assert.ok(childPid && alive(childPid), 'the simulation child is running');
  await waitForFile(armedFile, 'the simulation child armed its vanishing watch');
  assert.ok(alive(childPid), 'the simulation child is judging when its builder vanishes');
  parent.kill('SIGKILL'); // the builder is stopped hard, exactly as a server timeout does
  const deadline = Date.now() + STOP_WAIT_MS;
  while (alive(childPid) && Date.now() < deadline) await sleep(200);
  assert.equal(alive(childPid), false, 'the simulation child stopped itself once its parent vanished (it was still judging rooms when the parent died)');
  assert.equal(readFileSync(stdoutFile, 'utf8').trim(), '', 'the child stopped itself instead of finishing all 60 rooms (a finished child writes its verdicts)');
});
