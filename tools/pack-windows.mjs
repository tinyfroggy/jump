// A one-file copy of the game to send to a friend: double-click JUMP.html, no install, no server.
//
//   node tools/pack-windows.mjs [ref=main] [--dev] [--esbuild /path/to/esbuild]
//
// --dev adds JUMP-dev/: the ref's source with the developer editors, tools and tests (no reports or
// media), and START-EDITOR.bat, which runs the dev server with Node.js (the player installs Node.js
// LTS; nothing is downloaded here) and opens the game, whose title menu then has Editor.
//
// Takes the committed files of `ref` (git archive: no uncommitted work, no history), bundles
// js/main.js and its imports into one classic script with a local esbuild (MIT; not installed by
// this tool; found on PATH, in ~/node_modules/.bin or given with --esbuild), and inlines it with the
// sprite scripts into dist/share/JUMP-<ref>-<commit>/JUMP.html, plus README.txt and a ZIP.
// Browsers block ES modules on file:// pages, which is why the bundle is one classic script.
// The scene worker is skipped on file:// (js/env/env.js) and the game bakes rooms itself; the Works
// music renders on the page too (js/works/audio/engine.js). import.meta.url becomes the page's URL.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, lstatSync, realpathSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, extname, isAbsolute, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scrubPersonal } from './works/personal.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// One plain named line for an operator error, never a stack trace (D3-11). Inlined here
// (not tools/works/cli.mjs) so this tool only ever needs personal.mjs beside it.
const plain = e => {
  const s = e && e.stderr ? String(e.stderr).trim() : String((e && e.message) || e);
  const l = s.split('\n').filter(x => x.trim() && !/^\s+at\s/.test(x) && !/^Command failed:/.test(x));
  return ((l[0] || 'internal error').split(ROOT).join('').trim()) || 'internal error';
};
const guardFail = e => { console.error(`pack-windows: ${plain(e)}`); process.exit(1); };
process.on('uncaughtException', guardFail);
process.on('unhandledRejection', guardFail);
const args = process.argv.slice(2);
const usage = msg => { console.error(`pack-windows: ${msg}\nusage: node tools/pack-windows.mjs [ref] [--dev] [--esbuild <path>]`); process.exit(2); };
// A repeated flag used to be silently dropped, and `--esbuild --dev` consumed
// --dev as the esbuild path without a word (D7-3): both are usage errors here.
for (const f of ['--esbuild', '--dev']) if (args.filter(a => a === f).length > 1) usage(`${f} given more than once`);
if (args.includes('--esbuild') && (!args[args.indexOf('--esbuild') + 1] || args[args.indexOf('--esbuild') + 1].startsWith('-'))) usage('--esbuild needs a path');
const flag = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const esbuildArg = flag('--esbuild');
const devAt = args.indexOf('--dev'), dev = devAt >= 0;
if (dev) args.splice(devAt, 1);
for (const a of args) if (a.startsWith('-')) usage(`unknown option "${a}"`);
if (args.length > 1) usage('expected at most one ref');
const DEV_PATHS = ['index.html', 'js', 'editor', 'tools', 'tests', 'package.json', 'DEVELOPMENT.md', '.gitignore'];
const TEXT = /\.(m?js|json|html|css|md|txt|py|sh|svg|bat)$/i;
const ref = args[0] || 'main';
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a]);
let commit;
try { commit = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', '--verify', `${ref}^{commit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
catch { console.error(`pack-windows: cannot resolve "${ref}" to a commit (pass a branch, tag or sha in this repository)`); process.exit(1); }

function findEsbuild() {
  const tries = [esbuildArg, join(ROOT, 'node_modules/.bin/esbuild'), join(homedir(), 'node_modules/.bin/esbuild'), 'esbuild'].filter(Boolean);
  for (const t of tries) { try { execFileSync(t, ['--version'], { stdio: 'ignore' }); return t; } catch {} }
  throw new Error('esbuild not found: pass --esbuild /path/to/esbuild');
}

// Extract `ref`'s files with argv only (no shell): a ref name or a checkout
// path is data, never a command (D4-1). The archive goes through a buffer.
function archiveInto(dest, paths) {
  mkdirSync(dest, { recursive: true });
  const tarData = execFileSync('git', ['-C', ROOT, 'archive', '--format=tar', ref, ...paths], { maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', dest], { input: tarData });
}

// A file inside an extracted tree: its real path must stay under the tree's
// real path. A script src that escapes (D5-2) or a walked file that does so
// (D5-1) is refused by name, never read or written through.
function insideTree(base, p, label) {
  let real;
  try { real = realpathSync(p); } catch { throw new Error(`${label} is not in the packed tree: ${p}`); }
  const rel = relative(realpathSync(base), real);
  if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) throw new Error(`${label} escapes the packed tree: ${p}`);
  return real;
}

// The source for the editors, with home folders in text files written as ~/ (the copy is shared).
function packDev(dir) {
  const into = join(dir, 'JUMP-dev');
  mkdirSync(into, { recursive: true });
  archiveInto(into, DEV_PATHS);
  // lstat (never stat): a symlink in the tree is refused outright instead of
  // being followed — following it read and rewrote files outside the repo,
  // and a broken or looping link died with a mangled path (D5-1).
  const walk = d => readdirSync(d).flatMap(n => {
    const f = join(d, n), st = lstatSync(f);
    if (st.isSymbolicLink()) throw new Error(`symlink in the packed tree (${f.slice(into.length)}): refusing to pack a link that could point outside it`);
    if (st.isDirectory()) return walk(f);
    return st.isFile() ? [f] : [];
  });
  // The copy's own editor data: the dev server compares your work with it (tools/serve.mjs, JUMP_WORK).
  const own = readFileSync(join(into, 'js/works/custom-data.js'), 'utf8');
  writeFileSync(join(into, 'js/works/custom-data.shipped.json'), JSON.stringify(JSON.parse(own.slice(own.indexOf('{', own.indexOf('export default')), own.lastIndexOf('}') + 1)), null, 1));
  // Extensionless text files (`.gitignore` and kin) are scrubbed too: shipped
  // and unscanned/unscrubbed is how a personal path would ride along.
  for (const f of walk(into)) if (TEXT.test(f) || !extname(f)) {
    const real = insideTree(into, f, `file ${f.slice(into.length)}`);
    const t = readFileSync(real, 'utf8'), u = scrubPersonal(t);
    if (u !== t) writeFileSync(real, u);
  }
  writeFileSync(join(dir, 'START-EDITOR.bat'), [
    '@echo off',
    'title JUMP dev server',
    'cd /d "%~dp0JUMP-dev"',
    'where node >nul 2>nul',
    'if errorlevel 1 (',
    '  echo Node.js is needed for the editors. Install the LTS version from https://nodejs.org',
    '  echo then double-click START-EDITOR.bat again.',
    '  start "" https://nodejs.org/',
    '  pause',
    '  exit /b 1',
    ')',
    'set PORT=8080',
    'set "JUMP_WORK=%USERPROFILE%\\Documents\\JUMP-work"',
    'echo JUMP with the editors: http://127.0.0.1:8080/   (Editor is in the title menu)',
    'echo Keep this window open while you play or edit. Close it to stop.',
    'echo Your work and play logs are kept in Documents\\JUMP-work',
    'start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 1; Start-Process \'http://127.0.0.1:8080/\'"',
    'node tools\\serve.mjs',
    'echo.',
    'echo The server stopped. If it says the address is in use, another program has port 8080.',
    'pause',
    '',
  ].join('\r\n'));
}

const tmp = mkdtempSync(join(tmpdir(), 'jump-pack-'));
try {
  archiveInto(tmp, ['index.html', 'js']);
  const html = readFileSync(join(tmp, 'index.html'), 'utf8');
  const classic = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const entry = /<script type="module" src="([^"]+)"><\/script>/.exec(html)[1];
  const build = file => execFileSync(findEsbuild(), [insideTree(tmp, join(tmp, file), `script "${file}"`), '--bundle', '--format=iife', '--target=es2020', '--minify', '--log-level=error', '--legal-comments=none', '--define:import.meta.url=location.href'], { maxBuffer: 64 << 20 }).toString();
  const bundle = build(entry);
  const safe = s => s.replace(/<\/script/gi, '<\\/script');
  // Workers: a page opened from a file cannot load a worker file, so their code goes in as text and
  // runs from a blob: URL (js/core/inline-worker.js). Without them the music is made on the game's
  // own thread and stutters.
  const workers = {};
  for (const [name, file] of [['audio', 'js/works/audio/worker.js'], ['scene', 'js/env/scene-worker.js']]) if (existsSync(join(tmp, file))) workers[name] = build(file);
  let out = html
    .replace(/<title>[^<]*<\/title>/, '<title>JUMP</title>')
    .replace(/\s*<div id="file-notice">[\s\S]*?<\/div>\n?/, '\n')
    .replace(/\s*<script>\s*if \(location\.protocol === 'file:'\)[\s\S]*?<\/script>/, '');
  for (const src of classic) out = out.replace(`<script src="${src}"></script>`, () => `<script>${safe(readFileSync(insideTree(tmp, join(tmp, src), `script src "${src}"`), 'utf8'))}</script>`);
  out = out.replace(`<script type="module" src="${entry}"></script>`, () => `<script>globalThis.JUMP_WORKERS = ${safe(JSON.stringify(workers))};</script>\n<script>${safe(bundle)}</script>`);
  if (/<script[^>]+src=/.test(out)) throw new Error('a script was not inlined');
  // The one-file copy is shared too: the inlined classic scripts and the bundle get the
  // same scrub as the dev copy (home paths and emails out), never a personal string.
  out = scrubPersonal(out);

  const name = `JUMP-${ref.replace(/[^\w.-]/g, '_')}-${commit}`;
  const dir = join(ROOT, 'dist/share', name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'JUMP.html'), out);
  writeFileSync(join(dir, 'README.txt'), [
    'JUMP',
    '',
    'How to play:',
    '  1. Unzip this folder (right-click the ZIP > Extract All).',
    '  2. Double-click JUMP.html. It opens in your browser (Edge, Chrome or Firefox).',
    '  3. Click once inside the game so it gets the keyboard and sound.',
    '',
    'Nothing to install. Works offline. Saves stay in this browser on this computer.',
    'A controller works too (Xbox / PlayStation, plug it in before you start).',
    'Press H in the game to see the controls.',
    '',
    'A new version: unzip it anywhere and play as before. Your save carries over when you',
    'use the same browser (Edge or Chrome are safest). Old folders can be deleted.',
    '',
    'The game keeps a small play log in your browser (rooms, deaths, time, settings; no',
    'personal data) so the developer can see how it plays. Nothing is sent by itself. To send',
    'it: title menu > Export play data, then send the downloaded file.',
    '',
    ...(dev ? [
      'The editors (build rooms, draw art, enemies and bosses):',
      '  1. Install Node.js once: https://nodejs.org (the LTS button, then Next, Next, Install).',
      '  2. Double-click START-EDITOR.bat. A black window opens (keep it open while you work)',
      '     and the game opens in your browser. Choose Editor in the title menu.',
      '     If Windows warns about the file: More info > Run anyway.',
      '  3. Everything you make is saved by itself into your Documents\\JUMP-work folder:',
      '       my-work.json   your rooms, drawings, enemies, blocks and art layers',
      '       backups\\       older copies of my-work.json (one every 10 minutes)',
      '       play-data\\     the play and editor logs (copied there every minute)',
      '  Close the black window to stop. More: JUMP-dev\\DEVELOPMENT.md',
      '',
      'When your map (or anything else) is ready:',
      '  Right-click Documents\\JUMP-work > Send to > Compressed (zipped) folder, and send that',
      '  ZIP. It has your work and your play logs. (Only the work: send my-work.json.)',
      '',
      'A new version with the editors: unzip it anywhere, close the old black window and',
      'double-click the new START-EDITOR.bat. Your work in Documents\\JUMP-work is put back',
      'into the new version by itself, and the game played through START-EDITOR.bat keeps its',
      'save (it is a different save from JUMP.html). If your work no longer fits the new',
      'version, the window says so and keeps it safe in JUMP-work\\backups.',
      '',
    ] : []),
    `Build: ${ref} ${commit}`,
    '',
  ].join('\r\n'));
  if (dev) packDev(dir);
  const zip = join(ROOT, 'dist/share', `${name}.zip`);
  rmSync(zip, { force: true });
  execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2], sys.argv[3])', zip.slice(0, -4), join(ROOT, 'dist/share'), name]);
  console.log(`${dir}/JUMP.html (${(out.length / 1024).toFixed(0)} KB)\n${zip}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
