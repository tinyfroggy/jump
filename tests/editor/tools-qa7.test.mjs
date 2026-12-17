// QA campaign 7 (tools): D7-1..D7-7 regressions for the dev server and the
// developer tools. Each test names the finding it pins; plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { needsOnWindows } from '../support/platform.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const out = r => `${r.stdout || ''}${r.stderr || ''}`;
const noStack = s => assert.doesNotMatch(s, /\n\s+at\s+\S+.*:\d+:\d+/, `no stack trace:\n${s}`);
const run = (script, args = [], opts = {}) => spawnSync(process.execPath, [script, ...args],
  { cwd: ROOT, encoding: 'utf8', timeout: 30000, ...opts });

// --- D7-1: dev server JUMP_WORK backups -------------------------------------
const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.once('error', rej);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); });
});
const httpReq = port => new Promise((res, rej) => {
  const q = request({ host: '127.0.0.1', port, path: '/__dev/ping', method: 'GET' }, r => {
    let t = ''; r.on('data', d => t += d); r.on('end', () => res(r.statusCode));
  });
  q.setTimeout(5000, () => q.destroy(new Error('request timed out')));
  q.on('error', rej);
  q.end();
});
const stampOf = d => d.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

test('tools QA7: same-second tagged JUMP_WORK backups do not overwrite each other (D7-1)', { timeout: 90000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa7-serve-'));
  let srv = null, workRoot = null;
  try {
    cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
    cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
    workRoot = mkdtempSync(join(tmpdir(), 'jump-qa7-work-'));
    const work = join(workRoot, 'work');
    const backups = join(work, 'backups');
    mkdirSync(backups, { recursive: true });
    // Pre-seed an -unread backup for each of the next seconds, so the restart
    // below collides with one of them whatever second it lands in.
    for (let i = 0; i < 10; i++) {
      writeFileSync(join(backups, `my-work-${stampOf(new Date(Date.now() + i * 1000))}-unread.json`), `sentinel-${i}`);
    }
    writeFileSync(join(work, 'my-work.json'), '{"version":2,"rooms":{}}');
    const port = await freePort();
    srv = spawn(process.execPath, ['tools/serve.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port), JUMP_WORK: work }, stdio: 'pipe' });
    let up = false;
    for (let i = 0; i < 80 && !up && srv.exitCode === null; i++) {
      try { up = (await httpReq(port)) === 200; } catch { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, 'server starts with the unreadable my-work.json');
    srv.kill();
    srv = null;
    const contents = readdirSync(backups).map(n => readFileSync(join(backups, n), 'utf8'));
    for (let i = 0; i < 10; i++) {
      assert.ok(contents.some(c => c === `sentinel-${i}`), `seeded backup sentinel-${i} survives: ${readdirSync(backups).join(', ')}`);
    }
    assert.ok(contents.some(c => c.includes('"version":2')), 'the unreadable work itself is kept in a backup');
  } finally {
    if (srv) srv.kill();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    if (workRoot) rmSync(workRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

// --- D7-2: pre-push hook pr-pictures add-only --------------------------------
test('tools QA7: pre-push refuses rewriting pr-pictures, allows fast-forward and new (D7-2)', { skip: needsOnWindows('sh') }, () => {
  const sha = (rev) => {
    const r = spawnSync('git', ['-C', ROOT, 'rev-parse', rev], { encoding: 'utf8' });
    assert.equal(r.status, 0, `git rev-parse ${rev}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const head = sha('HEAD'), parent = sha('HEAD~1');
  const zero = '0'.repeat(40), fake = '1'.repeat(40);
  const hook = refs => spawnSync('sh', [join(ROOT, '.githooks/pre-push')], { cwd: ROOT, input: refs, encoding: 'utf8', timeout: 30000 });
  const rewrite = hook(`refs/heads/x ${parent} refs/heads/pr-pictures ${head}\n`);
  assert.notEqual(rewrite.status, 0, `rewriting pr-pictures backwards is refused:\n${out(rewrite).slice(0, 400)}`);
  assert.match(out(rewrite), /pr-pictures/, 'refusal names the branch');
  const fakeRewrite = hook(`refs/heads/x ${head} refs/heads/pr-pictures ${fake}\n`);
  assert.notEqual(fakeRewrite.status, 0, `unrelated pr-pictures rewrite is refused:\n${out(fakeRewrite).slice(0, 400)}`);
  assert.match(out(fakeRewrite), /pr-pictures/, 'refusal names the branch');
  const ff = hook(`refs/heads/x ${head} refs/heads/pr-pictures ${parent}\n`);
  assert.equal(ff.status, 0, `fast-forward picture push still allowed:\n${out(ff).slice(0, 400)}`);
  const fresh = hook(`refs/heads/x ${head} refs/heads/pr-pictures ${zero}\n`);
  assert.equal(fresh.status, 0, `new pr-pictures branch still allowed:\n${out(fresh).slice(0, 400)}`);
});

// --- D7-3: CLI valued-flag duplicates, PR 0, --esbuild swallowing a flag -----
test('tools QA7: duplicate valued flags and PR 0 are usage errors named at once (D7-3)', () => {
  const bogusPw = { env: { ...process.env, PLAYWRIGHT_CORE: '/nonexistent-qa7-pw' } };
  const cases = [
    // [script, args, opts, status, pattern]
    ['tools/check.mjs', ['--at', 'HEAD', '--at', 'no-such-sha-xyz'], { timeout: 15000 }, null, /--at.*more than once/],
    ['tools/check.mjs', ['--at=HEAD', '--at=HEAD'], { timeout: 15000 }, null, /--at.*more than once/],
    ['tools/check.mjs', ['--pr', '1', '--pr', '2'], { timeout: 15000 }, null, /--pr.*more than once/],
    ['tools/works/room-ids.mjs', ['--pr', '1', '--pr', '2'], {}, 2, /--pr.*more than once/],
    ['tools/works/perf.mjs', ['--runs', '1', '--runs', '2'], bogusPw, 2, /--runs.*more than once/],
    ['tools/works/browser-smoke.mjs', ['--json', 'a.json', '--json', 'b.json'], bogusPw, 2, /--json.*more than once/],
    ['tools/merge-pr.mjs', ['0'], {}, 2, /usage:/],
    ['tools/merge-pr.mjs', ['57', '--dry-run', '--dry-run'], {}, 2, /--dry-run.*more than once/],
    ['tools/pack-windows.mjs', ['--esbuild', '--dev'], {}, 2, /--esbuild needs a path/],
    ['tools/pack-windows.mjs', ['--esbuild', 'a', '--esbuild', 'b'], {}, 2, /--esbuild.*more than once/],
    ['tools/pack-windows.mjs', ['main', '--dev', '--dev'], {}, 2, /--dev.*more than once/],
    // Siblings with the same scan-and-skip-value parser shape.
    ['tools/works/gallery.mjs', ['--only', 'rooms', '--only', 'menus'], bogusPw, 2, /--only.*more than once/],
    ['tools/works/record.mjs', ['--jobs', '1', '--jobs', '2'], bogusPw, 2, /--jobs.*more than once/],
    ['tools/works/run-routes.mjs', ['--routes', 'a', '--routes', 'b'], bogusPw, 2, /--routes.*more than once/],
    ['tools/works/reach.mjs', ['--rooms', 'A1', '--rooms', 'A2'], { timeout: 15000 }, 2, /--rooms.*more than once/],
    ['tools/works/spoiler-map.mjs', ['--scale', '2', '--scale', '3'], bogusPw, 2, /--scale.*more than once/],
    ['tools/works/art/ui-shots.mjs', ['--round', 'a', '--round', 'b'], bogusPw, 2, /--round.*more than once/],
  ];
  for (const [script, args, opts, status, want] of cases) {
    const r = run(script, args, opts);
    const s = out(r);
    if (status != null) assert.equal(r.status, status, `${script} ${args.join(' ')} exits ${status}:\n${s.slice(0, 400)}`);
    else assert.notEqual(r.status, 0, `${script} ${args.join(' ')} exits non-zero:\n${s.slice(0, 400)}`);
    assert.match(s, want, `${script} ${args.join(' ')} names the duplicate:\n${s.slice(0, 400)}`);
    assert.doesNotMatch(s, /ok\s+test suite/, `${script} ${args.join(' ')} never starts the suite:`);
    assert.doesNotMatch(s, /no pull requests found/, `${script} ${args.join(' ')} is a usage error, not a gh error:`);
    noStack(s);
  }
});

// --- pack fixtures (D7-4, D7-5, D7-6) -----------------------------------------
function makePackRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa7-pack-'));
  const repo = join(dir, 'repo');
  try {
    mkdirSync(join(repo, 'tools/works'), { recursive: true });
    mkdirSync(join(repo, 'js/works'), { recursive: true });
    mkdirSync(join(repo, 'editor'), { recursive: true });
    mkdirSync(join(repo, 'tests'), { recursive: true });
    cpSync(join(ROOT, 'tools/pack-windows.mjs'), join(repo, 'tools/pack-windows.mjs'));
    cpSync(join(ROOT, 'tools/works/personal.mjs'), join(repo, 'tools/works/personal.mjs'));
  } catch (e) { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); throw e; }
  const git = (...a) => spawnSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
  const ok = (...a) => { const r = git(...a); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  return { dir, repo, git, ok, commit: () => { ok('add', '-A'); ok('commit', '-qm', 'fixture'); },
    cleanup: () => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) };
}
// Stand-ins are .mjs files: pack-windows runs a .js/.mjs bundler through node, so they
// work on Windows too, where a shell script cannot be started.
function shellStub(dir) {
  const stub = join(dir, 'esbuild-stub.mjs');
  writeFileSync(stub, "if (process.argv[2] === '--version') { console.log('0.0.0-stub'); process.exit(0); }\nconsole.log('console.log(\"stub-bundle\");');\n");
  return stub;
}
// Windows refuses symlinks without Developer Mode (EPE{ recursive: true, force: true, maxRetries: 10, retryDelay: 100 }): those cases skip, by name.
function linkOrSkip(t, target, path) {
  try { symlinkSync(target, path); return true; }
  catch (e) { if (process.platform !== 'win32') throw e; t.skip(`symlinks unavailable here (${e.code || e.message})`); return false; }
}
// An esbuild stand-in that really follows relative imports (symlinks included),
// like the real bundler, and reports a metafile when asked for one.
function followingStub(dir) {
  const stub = join(dir, 'esbuild-following.mjs');
  writeFileSync(stub, `#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
const args = process.argv.slice(2);
if (args[0] === '--version') { console.log('0.0.0-stub'); process.exit(0); }
const entry = args.find(a => !a.startsWith('--'));
const meta = args.find(a => a.startsWith('--metafile='));
const seen = [], parts = [];
function walk(file) {
  const key = join(file);
  if (seen.includes(key)) return;
  seen.push(key);
  const text = readFileSync(file, 'utf8');
  parts.push(text);
  for (const m of text.matchAll(/(?:from|import)\\s*\\(?\\s*['"](\\.[^'"]+)['"]/g)) {
    const target = join(dirname(file), m[1]);
    if (existsSync(target)) walk(target);
  }
}
walk(entry);
console.log(parts.join('\\n'));
if (meta) writeFileSync(meta.slice('--metafile='.length), JSON.stringify({ inputs: Object.fromEntries(seen.map(f => [f, {}])) }));
`);
  return stub;
}
function packRun(repo, stub, ...a) {
  return spawnSync(process.execPath, ['tools/pack-windows.mjs', ...a, '--esbuild', stub],
    { cwd: repo, encoding: 'utf8', timeout: 60000 });
}
function shareFiles(repo) {
  const share = join(repo, 'dist/share');
  const found = [];
  const walk = d => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, n.name);
      if (n.isDirectory()) walk(p);
      else found.push(p);
    }
  };
  walk(share);
  return found;
}

test('tools QA7: pack refuses imports that reach outside the packed tree (D7-4)', (t) => {
  // Case A: a committed symlink imported by the entry point.
  const a = makePackRepo();
  try {
    const outside = join(a.dir, 'outside-secret.js');
    writeFileSync(outside, 'globalThis.SECRET_OUTSIDE_QA7 = "outside-content-do-not-ship";\n');
    writeFileSync(join(a.repo, 'index.html'), '<!doctype html><html><head><title>x</title></head><body><script type="module" src="js/main.js"></script></body></html>\n');
    writeFileSync(join(a.repo, 'js/main.js'), "import './linked.js';\nglobalThis.MAIN_OK = 1;\n");
    if (linkOrSkip(t, outside, join(a.repo, 'js/linked.js'))) {
    writeFileSync(join(a.repo, 'js/works/custom-data.js'), 'export default {"version":1};\n');
    a.ok('init', '-q', '-b', 'main'); a.ok('config', 'user.email', 'qa7@example.invalid'); a.ok('config', 'user.name', 'QA7');
    a.commit();
    const r = packRun(a.repo, followingStub(a.dir));
    const s = out(r);
    assert.notEqual(r.status, 0, `symlinked import refused:\n${s.slice(0, 400)}`);
    assert.match(s, /outside|escapes/i, `refusal names the escape:\n${s.slice(0, 400)}`);
    for (const f of shareFiles(a.repo)) {
      assert.doesNotMatch(readFileSync(f, 'utf8'), /SECRET_OUTSIDE_QA7/, `secret not in ${f}`);
    }
    }
  } finally { a.cleanup(); }

  // Case B: a plain ../ import that leaves the extracted tree. The packer
  // extracts into a temp folder under tmpdir(), so ../../ from js/main.js
  // lands in tmpdir() itself — the outside file lives there, uniquely named.
  const b = makePackRepo();
  const lexicalName = `jump-qa7-lexical-${process.pid}-${Date.now()}.js`;
  const lexical = join(tmpdir(), lexicalName);
  try {
    writeFileSync(lexical, 'globalThis.SECRET_LEXICAL_QA7 = 1;\n');
    writeFileSync(join(b.repo, 'index.html'), '<!doctype html><html><head><title>x</title></head><body><script type="module" src="js/main.js"></script></body></html>\n');
    writeFileSync(join(b.repo, 'js/main.js'), `import '../../${lexicalName}';\nglobalThis.MAIN_OK = 1;\n`);
    writeFileSync(join(b.repo, 'js/works/custom-data.js'), 'export default {"version":1};\n');
    b.ok('init', '-q', '-b', 'main'); b.ok('config', 'user.email', 'qa7@example.invalid'); b.ok('config', 'user.name', 'QA7');
    b.commit();
    const r = packRun(b.repo, followingStub(b.dir));
    const s = out(r);
    assert.notEqual(r.status, 0, `lexical outside import refused:\n${s.slice(0, 400)}`);
    assert.match(s, /outside|escapes/i, `refusal names the escape:\n${s.slice(0, 400)}`);
    for (const f of shareFiles(b.repo)) {
      assert.doesNotMatch(readFileSync(f, 'utf8'), /SECRET_LEXICAL_QA7/, `secret not in ${f}`);
    }
  } finally { b.cleanup(); rmSync(lexical, { force: true, maxRetries: 10, retryDelay: 100 }); }
});

test('tools QA7: pack --dev scrubs personal strings in yaml/xml/csv/toml files too (D7-5)', () => {
  const fx = makePackRepo();
  try {
    writeFileSync(join(fx.repo, 'index.html'), '<!doctype html><html><head><title>x</title></head><body><script type="module" src="js/main.js"></script></body></html>\n');
    writeFileSync(join(fx.repo, 'js/main.js'), 'globalThis.MAIN_OK = 1;\n');
    writeFileSync(join(fx.repo, 'js/works/custom-data.js'), 'export default {"version":1};\n');
    writeFileSync(join(fx.repo, 'tools/config.yaml'), 'home: /home/victimname/secret.yaml\nemail: victimname@example.com\n');
    writeFileSync(join(fx.repo, 'tools/notes.xml'), '<x>/home/victimname/secret.xml</x>\n');
    writeFileSync(join(fx.repo, 'tools/data.csv'), '/home/victimname/secret.csv\n');
    writeFileSync(join(fx.repo, 'tools/conf.toml'), 'p = "/home/victimname/secret.toml"\n');
    writeFileSync(join(fx.repo, 'tools/readme.md'), 'see /home/victimname/secret.md and victimname@example.com\n');
    writeFileSync(join(fx.repo, 'package.json'), '{"name":"x"}\n');
    writeFileSync(join(fx.repo, 'DEVELOPMENT.md'), '# dev\n');
    writeFileSync(join(fx.repo, '.gitignore'), 'dist/\n');
    writeFileSync(join(fx.repo, 'editor/dummy.txt'), 'e\n');
    writeFileSync(join(fx.repo, 'tests/dummy.txt'), 't\n');
    fx.ok('init', '-q', '-b', 'main'); fx.ok('config', 'user.email', 'qa7@example.invalid'); fx.ok('config', 'user.name', 'QA7');
    fx.commit();
    const r = packRun(fx.repo, shellStub(fx.dir), '--dev');
    assert.equal(r.status, 0, `pack succeeds:\n${out(r).slice(0, 400)}`);
    const devTools = shareFiles(fx.repo).filter(f => f.replaceAll('\\', '/').includes('/JUMP-dev/tools/'));
    assert.ok(devTools.length >= 5, `dev tools packed: ${devTools.map(f => dirname(f)).join(', ')}`);
    for (const f of devTools) {
      assert.doesNotMatch(readFileSync(f, 'utf8'), /victimname/, `${f} scrubbed of the home path and email`);
    }
  } finally { fx.cleanup(); }
});

test('tools QA7: pack --dev refuses a symlinked custom-data.js without leaving its contents behind (D7-6)', (t) => {
  const fx = makePackRepo();
  try {
    const outside = join(fx.dir, 'outside-data.json');
    writeFileSync(outside, '{"note":"OUTSIDE_SECRET_TOKEN_QA7","version":1}');
    writeFileSync(join(fx.repo, 'index.html'), '<!doctype html><html><head><title>x</title></head><body><script type="module" src="js/main.js"></script></body></html>\n');
    writeFileSync(join(fx.repo, 'js/main.js'), 'globalThis.MAIN_OK = 1;\n');
    if (!linkOrSkip(t, outside, join(fx.repo, 'js/works/custom-data.js'))) return;
    writeFileSync(join(fx.repo, 'package.json'), '{"name":"x"}\n');
    writeFileSync(join(fx.repo, 'DEVELOPMENT.md'), '# d\n');
    writeFileSync(join(fx.repo, '.gitignore'), '\n');
    writeFileSync(join(fx.repo, 'editor/dummy.txt'), 'e\n');
    writeFileSync(join(fx.repo, 'tests/dummy.txt'), 't\n');
    fx.ok('init', '-q', '-b', 'main'); fx.ok('config', 'user.email', 'qa7@example.invalid'); fx.ok('config', 'user.name', 'QA7');
    fx.commit();
    const r = packRun(fx.repo, shellStub(fx.dir), '--dev');
    const s = out(r);
    assert.notEqual(r.status, 0, `symlinked custom-data refused:\n${s.slice(0, 400)}`);
    assert.match(s, /symlink/i, `refusal names the symlink:\n${s.slice(0, 400)}`);
    for (const f of shareFiles(fx.repo)) {
      assert.doesNotMatch(readFileSync(f, 'utf8'), /OUTSIDE_SECRET_TOKEN_QA7/, `outside contents left nowhere in the share output (${f})`);
    }
  } finally { fx.cleanup(); }
});

// --- D7-7: sprite checkers give one plain line -------------------------------
test('tools QA7: sprite checkers report failures as one plain line, no stack or absolute path (D7-7)', () => {
  // sprite-check-works in a sandbox with only the tool and its sprite file.
  const dir = mkdtempSync(join(tmpdir(), 'jump-qa7-sprite-'));
  try {
    mkdirSync(join(dir, 'js/sprites'), { recursive: true });
    mkdirSync(join(dir, 'tools/works'), { recursive: true });
    cpSync(join(ROOT, 'tools/works/sprite-check-works.mjs'), join(dir, 'tools/works/sprite-check-works.mjs'));
    const runCheck = () => spawnSync(process.execPath, ['tools/works/sprite-check-works.mjs'], { cwd: dir, encoding: 'utf8' });
    const missing = runCheck();
    const s1 = out(missing);
    assert.notEqual(missing.status, 0, `missing works.js refused:\n${s1.slice(0, 400)}`);
    assert.match(s1, /^sprite-check-works: .*works\.js/m, `one plain named line:\n${s1.slice(0, 400)}`);
    assert.doesNotMatch(s1, new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no absolute checkout path');
    noStack(s1);

    cpSync(join(ROOT, 'js/sprites/works.js'), join(dir, 'js/sprites/works.js'));
    const good = runCheck();
    assert.equal(good.status, 0, `checker still passes on the real sprites:\n${out(good).slice(0, 400)}`);
    const file = join(dir, 'js/sprites/works.js');
    writeFileSync(file, `${readFileSync(file, 'utf8')}\nwindow.SPRITES.wk_qa7_broken = { palette: { '.': null }, frames: [['abc', 'x']] };\n`);
    const broken = runCheck();
    const s2 = out(broken);
    assert.notEqual(broken.status, 0, 'malformed sprite refused');
    assert.match(s2, /^sprite-check-works: /m, `plain line for an assert failure:\n${s2.slice(0, 400)}`);
    assert.doesNotMatch(s2, new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no absolute checkout path');
    noStack(s2);
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }

  // sprite-sheet with chapter.js missing, then present.
  const dir2 = mkdtempSync(join(tmpdir(), 'jump-qa7-sheet-'));
  try {
    mkdirSync(join(dir2, 'js/sprites'), { recursive: true });
    mkdirSync(join(dir2, 'tools'), { recursive: true });
    cpSync(join(ROOT, 'tools/sprite-sheet.mjs'), join(dir2, 'tools/sprite-sheet.mjs'));
    cpSync(join(ROOT, 'js/sprites/base.js'), join(dir2, 'js/sprites/base.js'));
    const runSheet = () => spawnSync(process.execPath, ['tools/sprite-sheet.mjs'], { cwd: dir2, encoding: 'utf8' });
    const missing = runSheet();
    const s3 = out(missing);
    assert.notEqual(missing.status, 0, `missing chapter.js refused:\n${s3.slice(0, 400)}`);
    assert.match(s3, /^sprite-sheet: .*chapter\.js/m, `one plain named line:\n${s3.slice(0, 400)}`);
    assert.doesNotMatch(s3, new RegExp(dir2.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'no absolute checkout path');
    noStack(s3);

    cpSync(join(ROOT, 'js/sprites/chapter.js'), join(dir2, 'js/sprites/chapter.js'));
    const good = runSheet();
    assert.equal(good.status, 0, `sheet still builds with both files:\n${out(good).slice(0, 400)}`);
  } finally { rmSync(dir2, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
});
