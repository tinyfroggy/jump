// A one-file copy of the game to send to a friend: double-click JUMP.html, no install, no server.
//
//   node tools/pack-windows.mjs [ref=main] [--esbuild /path/to/esbuild]
//
// Takes the committed files of `ref` (git archive: no uncommitted work, no history), bundles
// js/main.js and its imports into one classic script with a local esbuild (MIT; not installed by
// this tool; found on PATH, in ~/node_modules/.bin or given with --esbuild), and inlines it with the
// sprite scripts into dist/share/JUMP-<ref>-<commit>/JUMP.html, plus README.txt and a ZIP.
// Browsers block ES modules on file:// pages, which is why the bundle is one classic script.
// The scene worker is skipped on file:// (js/env/env.js) and the game bakes rooms itself.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const esbuildArg = flag('--esbuild');
const ref = args[0] || 'main';
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a]);
const commit = git('rev-parse', '--short', ref).toString().trim();

function findEsbuild() {
  const tries = [esbuildArg, join(ROOT, 'node_modules/.bin/esbuild'), join(homedir(), 'node_modules/.bin/esbuild'), 'esbuild'].filter(Boolean);
  for (const t of tries) { try { execFileSync(t, ['--version'], { stdio: 'ignore' }); return t; } catch {} }
  throw new Error('esbuild not found: pass --esbuild /path/to/esbuild');
}

const tmp = mkdtempSync(join(tmpdir(), 'jump-pack-'));
try {
  execFileSync('sh', ['-c', `git -C "${ROOT}" archive "${ref}" index.html js | tar -x -C "${tmp}"`]);
  const html = readFileSync(join(tmp, 'index.html'), 'utf8');
  const classic = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const entry = /<script type="module" src="([^"]+)"><\/script>/.exec(html)[1];
  const bundle = execFileSync(findEsbuild(), [join(tmp, entry), '--bundle', '--format=iife', '--target=es2020', '--minify', '--log-level=error', '--legal-comments=none'], { maxBuffer: 64 << 20 }).toString();
  const safe = s => s.replace(/<\/script/gi, '<\\/script');
  let out = html
    .replace(/<title>[^<]*<\/title>/, '<title>JUMP</title>')
    .replace(/\s*<div id="file-notice">[\s\S]*?<\/div>\n?/, '\n')
    .replace(/\s*<script>\s*if \(location\.protocol === 'file:'\)[\s\S]*?<\/script>/, '');
  for (const src of classic) out = out.replace(`<script src="${src}"></script>`, () => `<script>${safe(readFileSync(join(tmp, src), 'utf8'))}</script>`);
  out = out.replace(`<script type="module" src="${entry}"></script>`, () => `<script>${safe(bundle)}</script>`);
  if (/<script[^>]+src=/.test(out)) throw new Error('a script was not inlined');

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
    `Build: ${ref} ${commit}`,
    '',
  ].join('\r\n'));
  const zip = join(ROOT, 'dist/share', `${name}.zip`);
  rmSync(zip, { force: true });
  execFileSync('python3', ['-c', `import shutil; shutil.make_archive(${JSON.stringify(zip.slice(0, -4))}, 'zip', ${JSON.stringify(join(ROOT, 'dist/share'))}, ${JSON.stringify(name)})`]);
  console.log(`${dir}/JUMP.html (${(out.length / 1024).toFixed(0)} KB)\n${zip}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
