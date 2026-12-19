// A one-file copy of the game to send to a friend: double-click JUMP.html, no install, no server.
//
//   node tools/pack-windows.mjs [ref=main] [--dev] [--esbuild /path/to/esbuild]
//
// --dev adds JUMP-dev/: the ref's source with the developer editors, tools and tests (no reports or
// media), and START-EDITOR.bat/.sh/.command/.desktop launchers (BEG-2: a no-terminal start on
// every OS), which run the dev server with Node.js (the player installs Node.js LTS; nothing is
// downloaded here) and open the game, whose title menu then has Editor.
//
// Takes the committed files of `ref` (git archive: no uncommitted work, no history), bundles
// js/main.js and its imports into one classic script with a local esbuild (MIT; not installed by
// this tool; found on PATH, in ~/node_modules/.bin or given with --esbuild), and inlines it with the
// sprite scripts into dist/share/JUMP-<ref>-<commit>/JUMP.html, plus README.txt and a ZIP.
// Browsers block ES modules on file:// pages, which is why the bundle is one classic script.
// The scene worker is skipped on file:// (js/env/env.js) and the game bakes rooms itself; the Works
// music renders on the page too (js/works/audio/engine.js). import.meta.url becomes the page's URL.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readlinkSync, writeFileSync, rmSync, readdirSync, lstatSync, realpathSync, existsSync, chmodSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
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
const DEV_PATHS = ['index.html', 'js', 'audio', 'editor', 'tools', 'tests', 'package.json', 'DEVELOPMENT.md', '.gitignore'];
const ref = args[0] || 'main';
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a]);
let commit;
try { commit = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', '--verify', `${ref}^{commit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
catch { console.error(`pack-windows: cannot resolve "${ref}" to a commit (pass a branch, tag or sha in this repository)`); process.exit(1); }

// A bundler given as a .js/.mjs/.cjs file runs through this node, so a script stand-in works on
// Windows too, where a file without .exe cannot be started directly.
const runEsbuild = (bin, argv, opts) => /\.[cm]?js$/i.test(bin)
  ? execFileSync(process.execPath, [bin, ...argv], { windowsHide: true, ...opts })
  : execFileSync(bin, argv, { windowsHide: true, ...opts });
function findEsbuild() {
  const tries = [esbuildArg, join(ROOT, 'node_modules/.bin/esbuild'), join(homedir(), 'node_modules/.bin/esbuild'), 'esbuild'].filter(Boolean);
  for (const t of tries) { try { runEsbuild(t, ['--version'], { stdio: 'ignore' }); return t; } catch {} }
  throw new Error('esbuild not found: pass --esbuild /path/to/esbuild');
}

// Extract `ref`'s files with argv only (no shell): a ref name or a checkout
// path is data, never a command (D4-1). The archive goes through a buffer.
function archiveInto(dest, paths) {
  mkdirSync(dest, { recursive: true });
  // A path the packed ref does not have (an older ref without audio/) is left out, not an error.
  paths = paths.filter(p => execFileSync('git', ['-C', ROOT, 'ls-tree', '--name-only', ref, '--', p]).toString().trim());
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

// A symlink anywhere in the extracted tree whose target leaves it (D7-4): the
// bundler would follow it and ship outside code, so refuse before any build —
// a link to a file inside the tree still packs fine (checked by real path).
function refuseEscapingLinks(base) {
  const baseReal = realpathSync(base);
  const walkLinks = d => {
    for (const n of readdirSync(d)) {
      const f = join(d, n), st = lstatSync(f);
      if (st.isSymbolicLink()) {
        let target;
        try { target = realpathSync(f); } catch { target = resolve(dirname(f), readlinkSync(f)); }
        const rel = relative(baseReal, target);
        if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel))
          throw new Error(`symlink "${f.slice(base.length)}" escapes the packed tree: refusing to bundle code from outside it`);
      } else if (st.isDirectory()) walkLinks(f);
    }
  };
  walkLinks(base);
}

// Every module the entry points and workers reach must stay inside the
// extracted tree (D7-4): esbuild follows relative imports — symlinked or
// written with ../ — out of the tree unless something checks. This walk is
// the pre-build guard (it also stops a bundler that ignores --metafile);
// checkMetafile below re-checks esbuild's own resolution after a real build.
function checkImportGraph(base, entries) {
  const baseReal = realpathSync(base);
  const inside = p => { const rel = relative(baseReal, p); return !!rel && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel); };
  const queue = [...entries], seen = new Set();
  while (queue.length) {
    const file = queue.pop();
    let real;
    try { real = realpathSync(file); } catch { continue; }
    if (seen.has(real)) continue;
    seen.add(real);
    if (!inside(real)) throw new Error(`script "${file.slice(base.length)}" escapes the packed tree: refusing to bundle code from outside it`);
    const text = readFileSync(real, 'utf8');
    for (const m of text.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const spec = m[1] || m[2] || m[3] || m[4];
      if (!spec || (!spec.startsWith('.') && !isAbsolute(spec))) continue;
      const wanted = isAbsolute(spec) ? spec : resolve(dirname(real), spec);
      let found = null;
      for (const c of [wanted, `${wanted}.js`, `${wanted}.mjs`, `${wanted}.json`, join(wanted, 'index.js')]) {
        try { lstatSync(c); found = c; break; } catch {}
      }
      if (!found) continue; // a missing import is the bundler's own error to name
      let freal;
      try { freal = realpathSync(found); } catch { freal = found; }
      if (!inside(freal)) throw new Error(`script "${file.slice(base.length)}" imports "${spec}", which escapes the packed tree: refusing to bundle code from outside it`);
      if (!/\.(m?js)$/i.test(found)) continue;
      queue.push(found);
    }
  }
}

// The source for the editors, with home folders in text files written as ~/ (the copy is shared).
function packDev(dir) {
  const into = join(dir, 'JUMP-dev');
  mkdirSync(into, { recursive: true });
  archiveInto(into, DEV_PATHS);
  // The local rename history is per-copy and never shipped, even if it was force-added.
  rmSync(join(into, 'js/works/.custom-data-renames.json'), { force: true });
  // lstat (never stat): a symlink in the tree is refused outright instead of
  // being followed — following it read and rewrote files outside the repo,
  // and a broken or looping link died with a mangled path (D5-1).
  const walk = d => readdirSync(d).flatMap(n => {
    const f = join(d, n), st = lstatSync(f);
    if (st.isSymbolicLink()) throw new Error(`symlink in the packed tree (${f.slice(into.length)}): refusing to pack a link that could point outside it`);
    if (st.isDirectory()) return walk(f);
    return st.isFile() ? [f] : [];
  });
  // Run the refusing walk BEFORE reading anything from the tree (D7-6):
  // defining it does not execute it, and reading the snapshot source first
  // followed a symlinked custom-data.js and left outside-derived output behind.
  const files = walk(into);
  // The copy's own editor data: the dev server compares your work with it (tools/serve.mjs, JUMP_WORK).
  const own = readFileSync(join(into, 'js/works/custom-data.js'), 'utf8');
  const shipped = join(into, 'js/works/custom-data.shipped.json');
  writeFileSync(shipped, JSON.stringify(JSON.parse(own.slice(own.indexOf('{', own.indexOf('export default')), own.lastIndexOf('}') + 1)), null, 1));
  // Every file that decodes as text is scrubbed (D7-5) — an extension allowlist
  // shipped .yaml/.xml/.csv and friends unscanned, home paths and all. Binary
  // files (undecodable, or holding a NUL byte) are left exactly as packed.
  for (const f of [...files, shipped]) {
    const real = insideTree(into, f, `file ${f.slice(into.length)}`);
    const buf = readFileSync(real);
    if (buf.includes(0)) continue;
    let t;
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { continue; }
    const u = scrubPersonal(t);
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
    'if not defined PORT set PORT=8080',
    'set "JUMP_WORK=%USERPROFILE%\\Documents\\JUMP-work"',
    'echo JUMP with the editors: http://127.0.0.1:%PORT%/   (Editor is in the title menu)',
    'echo Keep this window open while you play or edit. Close it to stop.',
    'echo Your work and play logs are kept in Documents\\JUMP-work',
    'echo If another program already uses port %PORT%, set PORT=8090 and double-click again.',
    'start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 1; Start-Process \'http://127.0.0.1:%PORT%/\'"',
    'node tools\\serve.mjs',
    'echo.',
    'echo The server stopped. If it says the address is in use, another program has port %PORT%.',
    'pause',
    '',
  ].join('\r\n'));
  // The same no-terminal start on macOS/Linux (BEG-2): .sh and .command are one script under
  // two names (macOS double-clicks .command), plus a .desktop entry for Linux desktops. The
  // executable bits are set so they survive the ZIP (python's zipfile keeps st_mode).
  const shLauncher = [
    '#!/bin/sh',
    '# JUMP with the editors — double-click START-EDITOR.command (macOS) or run ./START-EDITOR.sh.',
    '# Starts the dev server inside JUMP-dev and opens the game (Editor is in its title menu).',
    '# Keep this window open while you play or edit; close it to stop.',
    '',
    'if ! command -v node >/dev/null 2>&1; then',
    '  echo "Node.js is needed for the editors. Install the LTS version from https://nodejs.org"',
    '  echo "then double-click START-EDITOR.sh again."',
    '  case "$(uname -s 2>/dev/null)" in',
    '    Darwin) command -v open >/dev/null 2>&1 && open https://nodejs.org/ ;;',
    '    *) command -v xdg-open >/dev/null 2>&1 && xdg-open https://nodejs.org/ ;;',
    '  esac',
    '  exit 1',
    'fi',
    '',
    'DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)',
    'cd "$DIR/JUMP-dev" || exit 1',
    'PORT=${PORT:-8080}',
    'export PORT',
    'if [ -z "${JUMP_WORK:-}" ]; then JUMP_WORK=~/Documents/JUMP-work; fi',
    'export JUMP_WORK',
    'echo "JUMP with the editors: http://127.0.0.1:$PORT/   (Editor is in the title menu)"',
    'echo "Keep this window open while you play or edit. Close it to stop."',
    'echo "Your work and play logs are kept in Documents/JUMP-work"',
    'echo "If another program already uses port $PORT, run PORT=8090 ./START-EDITOR.sh instead."',
    '(sleep 1',
    'case "$(uname -s 2>/dev/null)" in',
    '  Darwin) command -v open >/dev/null 2>&1 && open "http://127.0.0.1:$PORT/" ;;',
    '  *) command -v xdg-open >/dev/null 2>&1 && xdg-open "http://127.0.0.1:$PORT/" ;;',
    'esac) >/dev/null 2>&1 &',
    'exec node tools/serve.mjs',
    '',
  ].join('\n');
  writeFileSync(join(dir, 'START-EDITOR.sh'), shLauncher);
  writeFileSync(join(dir, 'START-EDITOR.command'), shLauncher);
  writeFileSync(join(dir, 'START-EDITOR.desktop'), [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Start JUMP Editors',
    'GenericName=JUMP game editors',
    'Comment=Start the JUMP editors (game, rooms, art). A server window stays open while you work.',
    'Exec=bash -c "cd \\"$(dirname \\"%k\\")\\" && ./START-EDITOR.sh"',
    'Icon=utilities-terminal',
    'Terminal=true',
    'Categories=Development;Game;',
    'StartupNotify=false',
    '',
  ].join('\n'));
  chmodSync(join(dir, 'START-EDITOR.sh'), 0o755);
  chmodSync(join(dir, 'START-EDITOR.command'), 0o755);
  chmodSync(join(dir, 'START-EDITOR.desktop'), 0o755);
}

const tmp = mkdtempSync(join(tmpdir(), 'jump-pack-'));
try {
  archiveInto(tmp, ['index.html', 'js', 'audio/game']);
  const html = readFileSync(join(tmp, 'index.html'), 'utf8');
  const classic = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const entry = /<script type="module" src="([^"]+)"><\/script>/.exec(html)[1];
  const workerSpecs = [['audio', 'js/works/audio/worker.js'], ['scene', 'js/env/scene-worker.js']];
  // Nothing the bundler reaches may come from outside the extracted tree
  // (D7-4): escaping symlinks anywhere in it, and every import the entry
  // points and workers pull in, are refused before esbuild runs at all.
  refuseEscapingLinks(tmp);
  checkImportGraph(tmp, [entry, ...workerSpecs.map(([, f]) => f).filter(f => existsSync(join(tmp, f)))].map(f => join(tmp, f)));
  let buildN = 0;
  const build = file => {
    const n = buildN++;
    const metaPath = join(tmp, `.metafile-${process.pid}-${n}.json`);
    const outPath = join(tmp, `.bundle-${process.pid}-${n}.js`);
    try {
      // --outfile is required for --metafile (esbuild refuses a metafile with
      // stdout output); a stand-in bundler that ignores it keeps printing the
      // bundle to stdout, which is used when no outfile appears.
      const stdout = runEsbuild(findEsbuild(), [insideTree(tmp, join(tmp, file), `script "${file}"`), '--bundle', '--format=iife', '--target=es2020', '--minify', '--log-level=error', '--legal-comments=none', '--define:import.meta.url=location.href', `--metafile=${metaPath}`, `--outfile=${outPath}`], { maxBuffer: 64 << 20 }).toString();
      const bundled = existsSync(outPath) ? readFileSync(outPath, 'utf8') : stdout;
      // Re-check esbuild's own resolution (D7-4): every input it bundled must
      // really live inside the tree. A stand-in bundler that writes no metafile
      // is covered by the pre-build import walk above instead.
      if (existsSync(metaPath)) {
        const baseReal = realpathSync(tmp);
        for (const input of Object.keys(JSON.parse(readFileSync(metaPath, 'utf8')).inputs || {})) {
          let real;
          try { real = realpathSync(resolve(process.cwd(), input)); } catch { continue; }
          const rel = relative(baseReal, real);
          if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel))
            throw new Error(`script "${file}" imports a file outside the packed tree: ${input}`);
        }
      }
      return bundled;
    } finally { rmSync(metaPath, { force: true }); rmSync(outPath, { force: true }); }
  };
  const bundle = build(entry);
  const safe = s => s.replace(/<\/script/gi, '<\\/script');
  // Workers: a page opened from a file cannot load a worker file, so their code goes in as text and
  // runs from a blob: URL (js/core/inline-worker.js). Without them the music is made on the game's
  // own thread and stutters.
  const workers = {};
  for (const [name, file] of workerSpecs) if (existsSync(join(tmp, file))) workers[name] = build(file);
  let out = html
    .replace(/<title>[^<]*<\/title>/, '<title>JUMP</title>')
    .replace(/\s*<div id="file-notice">[\s\S]*?<\/div>\n?/, '\n')
    .replace(/\s*<script>\s*if \(location\.protocol === 'file:'\)[\s\S]*?<\/script>/, '');
  for (const src of classic) out = out.replace(`<script src="${src}"></script>`, () => `<script>${safe(readFileSync(insideTree(tmp, join(tmp, src), `script src "${src}"`), 'utf8'))}</script>`);
  // The game's sound files (audio/game/*.ogg): a page opened from a file cannot fetch them, so
  // they go in as base64 and the engine decodes them from there (js/works/audio/engine.js).
  const audioDir = join(tmp, 'audio/game'), sounds = {};
  if (existsSync(audioDir)) for (const d of readdirSync(audioDir).sort()) {
    if (!lstatSync(join(audioDir, d)).isDirectory()) continue;
    for (const n of readdirSync(join(audioDir, d)).sort()) if (/\.ogg$/i.test(n)) sounds[`${d}/${n}`] = readFileSync(insideTree(tmp, join(audioDir, d, n), `sound "${d}/${n}"`)).toString('base64');
  }
  out = out.replace(`<script type="module" src="${entry}"></script>`, () => `<script>globalThis.JUMP_WORKERS = ${safe(JSON.stringify(workers))};</script>\n<script>globalThis.JUMP_AUDIO_INLINE = ${JSON.stringify(sounds)};</script>\n<script>${safe(bundle)}</script>`);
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
      '  2. Double-click START-EDITOR.bat (Windows), START-EDITOR.command (macOS), or',
      '     START-EDITOR.sh / START-EDITOR.desktop (Linux; run chmod +x START-EDITOR.sh first',
      '     if your folder came by another route). A window opens (keep it open while you work)',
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
  // A refused --dev pack leaves no partial share folder behind to send by hand (D7-6).
  if (dev) { try { packDev(dir); } catch (e) { rmSync(dir, { recursive: true, force: true }); throw e; } }
  const zip = join(ROOT, 'dist/share', `${name}.zip`);
  rmSync(zip, { force: true });
  execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2], sys.argv[3])', zip.slice(0, -4), join(ROOT, 'dist/share'), name]);
  console.log(`${dir}/JUMP.html (${(out.length / 1024).toFixed(0)} KB)\n${zip}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
