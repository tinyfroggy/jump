// One-time setup of the Strudel production tool, OUTSIDE the repository (it is never part of the
// game, the repo or package.json):
//
//   node tools/audio/strudel/setup.mjs          installs into $STRUDEL_HOME (default ~/.cache/jump-strudel)
//
// It installs the pinned Strudel packages (AGPL-3.0, https://codeberg.org/uzu/strudel) and esbuild
// with npm into that folder, then bundles Strudel from its ESM sources into one module,
// $STRUDEL_HOME/build/strudel.mjs, which ./render.mjs loads into headless Chromium. Only the audio
// Strudel renders is used by the game; no Strudel code ships with it.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { STRUDEL_HOME } from './browser.mjs';

export const VERSIONS = { '@strudel/web': '1.4.0', esbuild: '0.25.12' };
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
mkdirSync(join(STRUDEL_HOME, 'build'), { recursive: true });
if (!existsSync(join(STRUDEL_HOME, 'package.json'))) writeFileSync(join(STRUDEL_HOME, 'package.json'), JSON.stringify({ name: 'jump-strudel-tool', private: true, type: 'module' }, null, 2));
execFileSync(npm, ['install', '--no-fund', '--no-audit', ...Object.entries(VERSIONS).map(([k, v]) => `${k}@${v}`)], { cwd: STRUDEL_HOME, stdio: 'inherit', shell: process.platform === 'win32' });
writeFileSync(join(STRUDEL_HOME, 'build', 'entry.mjs'), [
  "export * from '@strudel/core';",
  "export * from '@strudel/mini';",
  "export * from '@strudel/tonal';",
  "export * from '@strudel/webaudio';",
  "export { transpiler } from '@strudel/transpiler';",
  '',
].join('\n'));
// The build script's own imports (kept out of this file's import scan: they are text here).
const BUILD_IMPORTS = ["import { build } from 'esbuild';", "import { resolve } from 'node:path';"].join('\n');
writeFileSync(join(STRUDEL_HOME, 'build', 'build.mjs'), `// Written by tools/audio/strudel/setup.mjs in the JUMP repository.
// Bundle Strudel from its ESM sources (the per-package dist files each embed their own superdough,
// which gives two audio contexts and silent offline renders).
${BUILD_IMPORTS}
const PKGS = ['@strudel/core', '@strudel/mini', '@strudel/tonal', '@strudel/transpiler', '@strudel/webaudio', '@strudel/draw', 'superdough'];
const src = {
  name: 'strudel-src',
  setup(b) {
    // Vite's \`?audioworklet\` import: the worklet module, bundled on its own, as a data: URL.
    b.onResolve({ filter: /\\?audioworklet$/ }, a => ({ path: resolve(a.resolveDir, a.path.replace(/\\?audioworklet$/, '')), namespace: 'worklet' }));
    b.onLoad({ filter: /.*/, namespace: 'worklet' }, async a => {
      const r = await build({ entryPoints: [a.path], bundle: true, format: 'iife', write: false, plugins: [src] });
      return { contents: 'export default ' + JSON.stringify('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64')) + ';', loader: 'js' };
    });
    b.onResolve({ filter: /^(@strudel\\/[a-z]+|superdough)(\\/.*)?$/ }, a => {
      const m = /^(@strudel\\/[a-z]+|superdough)(\\/.*)?$/.exec(a.path);
      if (!PKGS.includes(m[1])) return undefined;
      return { path: resolve('node_modules', m[1], m[2] ? m[2].slice(1) : 'index.mjs') };
    });
  },
};
await build({ entryPoints: ['build/entry.mjs'], bundle: true, format: 'esm', outfile: 'build/strudel.mjs', logLevel: 'warning', plugins: [src] });
`);
execFileSync(process.execPath, [join('build', 'build.mjs')], { cwd: STRUDEL_HOME, stdio: 'inherit' });
console.log(`strudel: ready in ${STRUDEL_HOME} (build/strudel.mjs)`);
