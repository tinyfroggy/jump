// QA campaign 6 (tools): D6-7..D6-13 regressions for the dev server and the
// developer tools. Each test names the finding it pins; plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditRoom } from '../../tools/works/door-audit.mjs';
import { badAddedFile, isPersonalLine, scrubPersonal } from '../../tools/works/personal.mjs';
import { stripPersonal } from '../../editor/shared/share.js';
import { needsOnWindows } from '../support/platform.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const out = r => `${r.stdout || ''}${r.stderr || ''}`;
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${s}`);

// D6-7: non-ASCII (precomposed and combining), quoted-local and
// underscore-domain addresses are personal; the scrubber removes them whole
// (no Unicode prefix fragment left behind). Apostrophe surnames and a spaced
// surname at the end of a path are removed too, while ordinary prose after a
// bare home dir is still kept (D3-2).
test('tools QA6: personal shapes catch unicode/quoted/underscore e-mail and apostrophe/spaced surnames (D6-7)', { skip: needsOnWindows('python3') }, () => {
  const lines = [
    'contact josé@example.com',
    'contact jose\u0301@example.com',
    '"bob smith"@example.com',
    'bob@exam_ple.com',
    'mail zqxusér@example.com',
    "see /home/o'brien/notes.txt",
    'see /home/bob smith',
    'C:\\Users\\bob smith',
    "mail o'brien@example.com",
  ];
  for (const line of lines) {
    assert.equal(isPersonalLine(line), true, `flags: ${line}`);
    const scrubbed = scrubPersonal(line);
    assert.equal(isPersonalLine(scrubbed), false, `scrubbed clean: ${line} -> ${scrubbed}`);
    assert.doesNotMatch(scrubbed, /josé|jose|bob|smith|exam_ple|zqxus|brien|o'brien/i, `no fragment left: ${line} -> ${scrubbed}`);
  }
  // Prose after a bare home dir is not eaten (kept from D3-2).
  assert.equal(scrubPersonal('see /home/alice in prose'), 'see ~/ in prose');
  assert.equal(isPersonalLine('noreply@anthropic.com'), false, 'public bot address still passes');
  assert.equal(isPersonalLine('a@b.c'), false, 'one-letter suffix is not an address');

  // Siblings with the same shapes: the share-file stripper and the Python
  // delivery packer.
  const stripped = stripPersonal('mail josé@example.com and "bob smith"@example.com and bob@exam_ple.com end');
  assert.doesNotMatch(stripped, /josé|bob|smith|exam_ple|zqxus/i, `share stripper removes the addresses: ${stripped}`);
  const py = spawnSync('python3', ['-c',
    'import importlib.util; s=importlib.util.spec_from_file_location("pkg", "tools/works/package.py"); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(m.scrub(b"mail jos\\xc3\\xa9@example.com \\"bob smith\\"@example.com bob@exam_ple.com /home/o\'brien/notes.txt").decode())'],
    { cwd: ROOT, encoding: 'utf8', timeout: 30000, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(py.status, 0, `package.py scrub runs: ${py.stderr}`);
  assert.doesNotMatch(py.stdout, /jos|bob|smith|exam_ple|brien/i, `package.py removes the same shapes: ${py.stdout}`);
});

// D6-8: generated-media extensions cover modern image/audio formats and
// logs, and a trailing space cannot defeat the extension check.
test('tools QA6: badAddedFile catches webp/avif/bmp/tiff/audio/log and trailing-space names (D6-8)', () => {
  for (const f of [
    'a.webp', 'a.avif', 'a.bmp', 'a.tiff', 'a.tif', 'a.mp3', 'a.wav', 'a.ogg', 'a.log',
    'capture.WEBP', 'sub/session.MP3', 'frame.png ', 'movie.mp4\t', 'play.log ',
  ]) assert.equal(badAddedFile(f), true, `bad file: ${JSON.stringify(f)}`);
  for (const f of ['notes.txt', 'js/main.js', 'M4-notes.md', 'reports/media/clip.webp', 'reports/media/session.mp3']) {
    assert.equal(badAddedFile(f), false, `good file: ${f}`);
  }
});

// D6-9: the pre-push hook refuses deleting the shared pr-pictures branch
// (AGENTS.md: add files only, never delete), while ordinary picture pushes
// to it still skip the check.
test('tools QA6: pre-push refuses deleting pr-pictures but allows picture pushes (D6-9)', { skip: needsOnWindows('sh') }, () => {
  const hook = refs => spawnSync('sh', [join(ROOT, '.githooks/pre-push')], { cwd: ROOT, input: refs, encoding: 'utf8', timeout: 30000 });
  const zero = '0'.repeat(40), sha = 'a'.repeat(40);
  const del = hook(`refs/heads/topic ${zero} refs/heads/pr-pictures ${sha}\n`);
  assert.notEqual(del.status, 0, `deleting pr-pictures is refused:\n${out(del).slice(0, 400)}`);
  assert.match(out(del), /pr-pictures/, `refusal names the branch:\n${out(del).slice(0, 400)}`);
  const push = hook(`refs/heads/topic ${sha} refs/heads/pr-pictures ${zero}\n`);
  assert.equal(push.status, 0, `picture push to pr-pictures still skips the check:\n${out(push).slice(0, 400)}`);
  const delTopic = hook(`refs/heads/topic ${zero} refs/heads/topic-x ${sha}\n`);
  assert.equal(delTopic.status, 0, `deleting an ordinary topic branch is still allowed:\n${out(delTopic).slice(0, 400)}`);
});

// D6-11: a shutter door in a room with no G/H tiles at all is reported, not
// silently skipped by the early return.
test('tools QA6: door audit reports a shutter door with no closer tiles anywhere (D6-11)', () => {
  const noH = [
    '############',
    '..........K#',
    '..........#',
    '..........#',
    '############',
  ];
  const r = auditRoom('T1', noH, [{ to: 'X', side: 'L', wall: 0, a: 1, b: 2, shutter: true }]);
  assert.ok(r, 'room is audited, not skipped');
  assert.ok(r.issues.some(i => /no closer/.test(i.what)), `shutter door with no closer flagged: ${JSON.stringify(r.issues)}`);
  // Fast path preserved: no closers and no shutter door still returns null.
  assert.equal(auditRoom('T1', noH, [{ to: 'X', side: 'L', wall: 0, a: 1, b: 2 }]), null);
});

// D6-12: perf with both sections disabled is a usage error up front, and
// writes no vacuous evidence files.
test('tools QA6: perf --no-rooms --no-rates is a usage error, not an empty success (D6-12)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa6-perf-'));
  try {
    const json = join(dir, 'perf.json'), md = join(dir, 'perf.md');
    const r = spawnSync(process.execPath, ['tools/works/perf.mjs', '--no-rooms', '--no-rates', '--json', json, '--md', md],
      { cwd: ROOT, encoding: 'utf8', timeout: 60000, env: { ...process.env, PLAYWRIGHT_CORE: '/nonexistent-qa6-pw' } });
    const s = out(r);
    assert.notEqual(r.status, 0, `exits non-zero:\n${s.slice(0, 400)}`);
    assert.match(s, /perf:.*(--no-rooms.*--no-rates|nothing)/i, `names the empty selection:\n${s.slice(0, 400)}`);
    assert.equal(existsSync(json), false, 'no vacuous JSON written');
    assert.equal(existsSync(md), false, 'no vacuous MD written');
    noStack(s);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// --- dev server JUMP_WORK backups (D6-10) -------------------------------------------------------
const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
const httpReq = (port, path) => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path, method: 'GET' }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res({ status: r.statusCode, body: t }));
  });
  q.setTimeout(5000, () => q.destroy(new Error(`request timed out: ${path}`)));
  q.on('error', rej);
  q.end();
});
function serveSandbox6() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa6-serve-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  return dir;
}
async function spawnServe6(env = {}, dir = ROOT) {
  const port = await freePort();
  const srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port), ...env }, stdio: 'pipe' });
  let log = '';
  srv.stdout.on('data', d => log += d);
  srv.stderr.on('data', d => log += d);
  let up = false;
  for (let i = 0; i < 80 && !up && srv.exitCode === null; i++) {
    try { up = (await httpReq(port, '/__dev/ping')).status === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  return { srv, port, up, log: () => log };
}
const backupsIn = dir => existsSync(dir) ? readdirSync(dir).sort() : [];

// D6-10: the "a copy is kept in backups" claim is made only after a verified
// copy (a directory my-work.json makes no 0-byte backup; a JUMP_WORK that is
// a plain file makes no claim at all), and a tagged backup prunes plain
// backups to the promised newest 30, not 29.
test('tools QA6: JUMP_WORK backup claim follows a verified copy and plain pruning keeps 30 (D6-10)', async () => {
  const dir = serveSandbox6();
  try {
    // S3 shape: my-work.json is a directory.
    const workDir = join(mkdtempSync(join(tmpdir(), 'jump-qa6-work-')), 'work');
    mkdirSync(join(workDir, 'my-work.json'), { recursive: true });
    const s1 = await spawnServe6({ JUMP_WORK: workDir }, dir);
    try {
      assert.ok(s1.up, 'server starts with a directory my-work.json');
      assert.doesNotMatch(s1.log(), /a copy is kept in backups/, `no false backup claim:\n${s1.log().slice(0, 600)}`);
      const names = backupsIn(join(workDir, 'backups'));
      const empty = names.filter(n => statSync(join(workDir, 'backups', n)).size === 0);
      assert.deepEqual(empty, [], `no 0-byte backup files: ${names.join(', ')}`);
    } finally { s1.srv.kill(); }
    rmSync(join(workDir, '..'), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });

    // S7 shape: 35 plain + 35 tagged backups, one did-not-fit restart.
    const work2 = join(mkdtempSync(join(tmpdir(), 'jump-qa6-work7-')), 'work');
    mkdirSync(join(work2, 'backups'), { recursive: true });
    for (let i = 1; i <= 35; i++) {
      const s = String(i).padStart(6, '0');
      writeFileSync(join(work2, 'backups', `my-work-20260101-${s}.json`), '{}');
      writeFileSync(join(work2, 'backups', `my-work-20260101-${s}-did-not-fit.json`), '{}');
    }
    writeFileSync(join(work2, 'my-work.json'), '{"version":1,"sprites":{"__proto__":{"x":1}}}');
    // Reset the sandbox game data the first scenario may have touched.
    cpSync(join(ROOT, 'js/works/custom-data.js'), join(dir, 'js/works/custom-data.js'));
    cpSync(join(ROOT, 'js/works/room-maps.js'), join(dir, 'js/works/room-maps.js'));
    rmSync(join(dir, 'js/works/custom-data.shipped.json'), { force: true });
    const s2 = await spawnServe6({ JUMP_WORK: work2 }, dir);
    try {
      assert.ok(s2.up, 'server starts for the pruning scenario');
      const names = backupsIn(join(work2, 'backups'));
      const plain = names.filter(n => /^my-work-\d{8}-\d{6}\.json$/.test(n));
      const tagged = names.filter(n => n.endsWith('-did-not-fit.json'));
      assert.equal(plain.length, 30, `plain backups pruned to the newest 30: ${plain.length}`);
      assert.equal(tagged.length, 30, `tagged backups pruned to the newest 30: ${tagged.length}`);
    } finally { s2.srv.kill(); }
    rmSync(join(work2, '..'), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });

    // S4 shape: JUMP_WORK points at a regular file.
    const holder = mkdtempSync(join(tmpdir(), 'jump-qa6-workfile-'));
    const workFile = join(holder, 'jw-file');
    writeFileSync(workFile, 'not a folder\n');
    const s3 = await spawnServe6({ JUMP_WORK: workFile }, dir);
    try {
      assert.ok(s3.up, 'server starts despite JUMP_WORK being a file');
      assert.doesNotMatch(s3.log(), /a copy is kept in backups/, `no false backup claim for a file JUMP_WORK:\n${s3.log().slice(0, 600)}`);
    } finally {
      s3.srv.kill();
      rmSync(holder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    }
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

// D6-13: a missing depended-on file is one plain named line (no stack, no
// absolute checkout path), for foes-plan and merge-editor-data alike.
test('tools QA6: missing depended-on files give one plain named line, no stack (D6-13)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa6-cli-'));
  try {
    for (const d of ['js', 'tools', 'editor']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });

    rmSync(join(dir, 'tools/works/foes-added.mjs'));
    const fp = spawnSync(process.execPath, ['tools/works/foes-plan.mjs', '--check'],
      { cwd: dir, encoding: 'utf8', timeout: 60000 });
    const s1 = out(fp);
    assert.notEqual(fp.status, 0, `foes-plan exits non-zero:\n${s1.slice(0, 400)}`);
    assert.match(s1, /^foes-plan: .*foes-added\.mjs/m, `foes-plan plain line names the missing file:\n${s1.slice(0, 400)}`);
    assert.doesNotMatch(s1, new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no absolute checkout path');
    noStack(s1);

    cpSync(join(ROOT, 'tools/works/foes-added.mjs'), join(dir, 'tools/works/foes-added.mjs'));
    rmSync(join(dir, 'js/works/custom-data.js'));
    const work = join(dir, 'work.json');
    writeFileSync(work, JSON.stringify({
      version: 1,
      sprites: { qa6drawing: { palette: { '.': null, a: '#ff0000' }, frames: [['aa', 'aa']], fps: 6 } },
    }));
    const mg = spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', work, '--dry-run'],
      { cwd: dir, encoding: 'utf8', timeout: 60000 });
    const s2 = out(mg);
    assert.notEqual(mg.status, 0, `merge-editor-data exits non-zero:\n${s2.slice(0, 400)}`);
    assert.match(s2, /^merge-editor-data: .*custom-data\.js/m, `merge plain line names the missing file:\n${s2.slice(0, 400)}`);
    assert.doesNotMatch(s2, new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no absolute checkout path');
    noStack(s2);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});
