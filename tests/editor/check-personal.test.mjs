// QA campaign 2 (D2-8, D2-9, D2-12): the "no generated or personal files" gate in
// tools/check.mjs (via tools/works/personal.mjs) and the share-pack scrubber in
// tools/pack-windows.mjs (same module). The pattern lists are exercised directly, and
// personalInCommit runs against crafted commits in a disposable clone (probe14's cases).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { badAddedFile, isPersonalLine, personalInCommit, scrubPersonal } from '../../tools/works/personal.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const WIN = 'C:\\Users\\alice\\wins.txt';

test('tools QA2: generated-file names are caught nested, in reports content paths and any case (D2-8)', () => {
  for (const f of [
    'screenshot.png', 'clip.gif', 'movie.MP4', 'photo.JPG', 'sub/pack.zip', 'dist/out.txt',
    'sub/BIT-TASKS.md', 'a/b/MASTER-PLAN.md', 'js/works/custom-data.shipped.json', 'x.mov', 'x.webm',
    'js/works/.custom-data-renames.json', 'nested/js/works/.custom-data-renames.json',
  ]) assert.equal(badAddedFile(f), true, `${f} must be flagged`);
  for (const f of [
    'notes.txt', 'js/main.js', 'tools/check.mjs', 'reports/summary.md', 'reports/media/shot.png',
    'editor/index.html', 'M4-notes.md',
  ]) assert.equal(badAddedFile(f), false, `${f} must not be flagged`);
});

test('tools QA2: personal content lines are caught (emails, unix/mac/windows paths, bare home) (D2-8)', () => {
  for (const line of [
    'contact alice@example.com for details',
    'see /Users/alice/secret/file.txt',
    'see C:/Users/alice/file.txt',
    `see ${WIN}`,
    'see /home/alice/file.txt',
    'see /home/alice', // no trailing slash
    'x = "/home/bob-2/notes"',
  ]) assert.equal(isPersonalLine(line), true, `must flag: ${line}`);
  for (const line of [
    'nothing personal here',
    'use ~/notes or /path/to/file',
    'see /home/<name>/file for the pattern in AGENTS.md',
    'mail the noreply@anthropic.com bot address', // the repo's one public allowlisted address
  ]) assert.equal(isPersonalLine(line), false, `must not flag: ${line}`);
});

test('tools QA2: scrubPersonal removes every personal shape the pack could ship (D2-12)', () => {
  const cases = [
    ['"/home/alice/secret.txt"', '"~/"'],
    ['"/home/alice"', '"~/"'],
    ['"alice@example.com"', '"[email]"'],
    [`"${WIN}"`, '"~/"'],
    ['"C:/Users/alice/fwd.txt"', '"~/"'],
    ['"/Users/alice/mac.txt"', '"~/"'],
    ['see /home/alice in prose', 'see ~/ in prose'],
  ];
  for (const [input, want] of cases) {
    const out = scrubPersonal(input);
    assert.equal(out, want, `${input} -> ${out}`);
  }
  assert.equal(scrubPersonal('const u = "https://example.com/home/page"'), 'const u = "https://example.com/home/page"', 'URLs are not home paths');
  assert.equal(scrubPersonal('press Home for help'), 'press Home for help', 'ordinary text untouched');
});

test('tools QA3: scrubPersonal removes home paths in file URLs, glued paths and spaced paths (D3-2)', () => {
  const cases = [
    'file:///home/bob/secret.txt',
    'file:/home/bob/secret.txt',
    'file:///Users/bob/secret.txt',
    'x/home/bob/secret.txt',
    'a/home/bob',
    '"a/home/bob"',
    '/home/bob smith/secret.txt',
    'C:\\Users\\bob smith\\secret.txt',
    'C:/Users/bob smith/secret.txt',
    'see /Users/bob smith/jr/secret.txt end',
  ];
  for (const input of cases) {
    const scrubbed = scrubPersonal(input);
    assert.equal(isPersonalLine(scrubbed), false, `${JSON.stringify(input)} -> ${JSON.stringify(scrubbed)} is still personal`);
    assert.doesNotMatch(scrubbed, /bob|smith|secret\.txt/, `${JSON.stringify(input)} -> ${JSON.stringify(scrubbed)} leaves a tail`);
  }
  // The spaced-path tail must not eat ordinary prose after a bare home dir.
  assert.equal(scrubPersonal('see /home/alice in prose'), 'see ~/ in prose');
  assert.equal(scrubPersonal('x = "/home/<name>/file"'), 'x = "/home/<name>/file"', 'the documented placeholder is left alone');
});

function cloneJump() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-personal-clone-'));
  execFileSync('git', ['clone', '-q', '--no-local', ROOT, dir], { encoding: 'utf8' });
  execFileSync('git', ['-C', dir, 'config', 'user.email', 'ci@example.invalid']);
  execFileSync('git', ['-C', dir, 'config', 'user.name', 'Probe']);
  // The clone's origin/main comes from the source's branches: a source with no local
  // main (a topic-branch clone) yields none, and every personalInCommit case then fails
  // with "origin/main not found" (V6-tests-5). Point it at the cloned HEAD — the base
  // these probes commit on top of — so the fixture never depends on the source's refs.
  const head = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  execFileSync('git', ['-C', dir, 'update-ref', 'refs/remotes/origin/main', head]);
  return dir;
}
const gitIn = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim();

test('tools QA2: personalInCommit flags crafted commits and passes clean ones (D2-8)', () => {
  const dir = cloneJump();
  try {
    const base = gitIn(dir, 'rev-parse', 'HEAD');
    const cases = [
      ['email', { 'notes.txt': 'contact alice@example.com\n' }, true],
      ['mac path', { 'notes.txt': 'see /Users/alice/secret/file.txt\n' }, true],
      ['win fwd', { 'notes.txt': 'see C:/Users/alice/file.txt\n' }, true],
      ['win backslash', { 'notes.txt': `see ${WIN}\n` }, true],
      ['report with home path', { 'reports/newreport.md': 'see /home/alice/file.txt\n' }, true],
      ['nested planning note', { 'sub/BIT-TASKS.md': 'x\n' }, true],
      ['screenshot png', { 'screenshot.png': 'PNGDATA\n' }, true],
      ['upper-case MP4', { 'movie.MP4': 'VID\n' }, true],
      ['clean file', { 'notes.txt': 'nothing personal here\n' }, false],
      ['clean report media', { 'reports/media/shot.png': 'PNGDATA\n' }, false],
      // Game sound files are compressed bytes, not text: a run of them that looks like a path is not one.
      ['game sound bytes', { 'audio/game/sfx/probe-0.ogg': 'OggS\u0000 /home/alice/x\n' }, false],
      ['text beside the game sounds', { 'audio/game/sfx/notes.txt': 'see /home/alice/file.txt\n' }, true],
      ['sound outside audio/game', { 'audio/probe-0.ogg': 'OggS\n' }, true],
    ];
    for (const [label, files, wantBad] of cases) {
      gitIn(dir, 'checkout', '-q', '-f', base);
      gitIn(dir, 'clean', '-fdxq');
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(join(dir, path, '..'), { recursive: true });
        writeFileSync(join(dir, path), content);
      }
      gitIn(dir, 'add', '-A');
      gitIn(dir, 'commit', '-qm', 'probe');
      const sha = gitIn(dir, 'rev-parse', 'HEAD');
      const r = personalInCommit(dir, sha);
      assert.equal(r.ok, !wantBad, `${label}: ${JSON.stringify(r).slice(0, 300)}`);
    }
    // A local rename history force-added past .gitignore is still a generated file.
    gitIn(dir, 'checkout', '-q', '-f', base);
    gitIn(dir, 'clean', '-fdxq');
    mkdirSync(join(dir, 'js/works'), { recursive: true });
    writeFileSync(join(dir, 'js/works/.custom-data-renames.json'), '{"version":1,"drawings":{},"blocks":{}}\n');
    gitIn(dir, 'add', '-f', 'js/works/.custom-data-renames.json');
    gitIn(dir, 'commit', '-qm', 'probe force-added rename log');
    const logCheck = personalInCommit(dir, gitIn(dir, 'rev-parse', 'HEAD'));
    assert.equal(logCheck.ok, false, 'force-added rename log fails the guard');
    assert.ok(logCheck.bad.includes('js/works/.custom-data-renames.json'),
      `flags the forced rename log by name: ${JSON.stringify(logCheck.bad)}`);
    // Missing origin/main: a named failure result, never a throw (D2-9).
    gitIn(dir, 'update-ref', '-d', 'refs/remotes/origin/main');
    const r = personalInCommit(dir, gitIn(dir, 'rev-parse', 'HEAD'));
    assert.equal(r.ok, false, 'missing origin/main fails the step');
    assert.match(r.error || '', /origin\/main/, `names the missing ref: ${JSON.stringify(r)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});

test('tools QA2: check --at with a bad sha fails cleanly, no stack trace (D2-9)', () => {
  const r = spawnSync(process.execPath, ['tools/check.mjs', '--at', 'does-not-exist-sha'], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  assert.notEqual(r.status, 0, `exits non-zero:\n${out}`);
  assert.doesNotMatch(out, /Error: Command failed|^\s+at .*:\d+:\d+/m, `no stack trace:\n${out}`);
  assert.match(out, /does-not-exist-sha|FAIL|check:/, `names the problem:\n${out}`);
});

test('tools QA2: pack-windows ships no personal strings in JUMP.html or JUMP-dev (D2-12)', () => {
  const dir = cloneJump();
  try {
    gitIn(dir, 'checkout', '-q', '-b', 'probe-pack');
    // Pack with this working tree's packer, not the clone's committed one: the clone is a
    // copy of HEAD, which may predate the fix under test when the suite runs mid-change.
    cpSync(join(ROOT, 'tools/pack-windows.mjs'), join(dir, 'tools/pack-windows.mjs'));
    cpSync(join(ROOT, 'tools/works/personal.mjs'), join(dir, 'tools/works/personal.mjs'));
    writeFileSync(join(dir, 'js/probe-personal.js'), [
      'const p1 = "/home/alice/secret.txt";',
      'const p2 = "alice@example.com";',
      `const p3 = "${WIN.replaceAll('\\', '\\\\')}";`,
      'const p4 = "C:/Users/alice/fwd.txt";',
      'const p5 = "/Users/alice/mac.txt";',
      '',
    ].join('\n'));
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    writeFileSync(join(dir, 'index.html'), html.replace(
      '<script type="module" src="js/main.js"></script>',
      '<script src="js/probe-personal.js"></script>\n  <script type="module" src="js/main.js"></script>'));
    writeFileSync(join(dir, 'editor/probe-data.txt'), [
      'unix: /home/alice/secret.txt',
      'unix-bare: /home/alice',
      'email: alice@example.com',
      `win-back: ${WIN}`,
      'win-fwd: C:/Users/alice/fwd.txt',
      'mac: /Users/alice/mac.txt',
      '',
    ].join('\n'));
    writeFileSync(join(dir, 'editor/probe-art.svg'), '<svg><text>/home/alice/inside.svg alice@example.com</text></svg>\n');
    mkdirSync(join(dir, 'js/works'), { recursive: true });
    writeFileSync(join(dir, 'js/works/.custom-data-renames.json'), '{"version":1,"drawings":{"old":"new"},"blocks":{}}\n');
    gitIn(dir, 'add', 'index.html', 'js/probe-personal.js', 'editor/probe-data.txt', 'editor/probe-art.svg', 'tools/pack-windows.mjs', 'tools/works/personal.mjs');
    gitIn(dir, 'add', '-f', 'js/works/.custom-data-renames.json');
    gitIn(dir, 'commit', '-qm', 'probe: personal strings for pack test');
    const stubDir = mkdtempSync(join(tmpdir(), 'jump-esbuild-stub-'));
    // A .mjs stand-in: pack-windows runs it through node, so it works on Windows too.
    const stub = join(stubDir, 'esbuild-stub.mjs');
    writeFileSync(stub, "if (process.argv[2] === '--version') { console.log('0.0.0-stub'); process.exit(0); }\nconsole.log('const s = \"/home/alice/bundle-secret.txt\"; const m = \"alice@example.com\";');\n");
    try {
      execFileSync(process.execPath, ['tools/pack-windows.mjs', 'probe-pack', '--dev', '--esbuild', stub], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
    } finally {
      rmSync(stubDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    }
    const share = join(dir, 'dist/share');
    const built = readdirSync(share).find(n => n.startsWith('JUMP-probe-pack-') && !n.endsWith('.zip'));
    assert.ok(built, `pack output exists (${readdirSync(share).join(', ')})`);
    const banned = [/\/home\/alice/, /alice@example\.com/, /Users[\\/]alice/, /Users\/alice/];
    const filesToCheck = [
      join(share, built, 'JUMP.html'),
      join(share, built, 'JUMP-dev/js/probe-personal.js'),
      join(share, built, 'JUMP-dev/editor/probe-data.txt'),
      join(share, built, 'JUMP-dev/editor/probe-art.svg'),
    ];
    for (const f of filesToCheck) {
      assert.ok(existsSync(f), `${f} exists`);
      const text = readFileSync(f, 'utf8');
      for (const pat of banned) assert.doesNotMatch(text, pat, `${f} must not contain ${pat}`);
    }
    assert.equal(existsSync(join(share, built, 'JUMP-dev/js/works/.custom-data-renames.json')), false,
      'the local rename log never ships in the JUMP-dev pack');
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
});
