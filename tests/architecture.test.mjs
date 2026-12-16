// The shape of the repository: where JS files and tests are allowed to live (js/README.md,
// tests/README.md). A new file in an unlisted place fails here with a message that says where it
// should go. This is the one test that pins a layout; it never pins counts of rooms, foes or tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const posix = p => p.split(sep).join('/');
const walk = (dir, out = []) => {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    statSync(join(ROOT, rel)).isDirectory() ? walk(rel, out) : out.push(rel);
  }
  return out;
};
const entries = dir => readdirSync(join(ROOT, dir)).sort();
const read = f => readFileSync(join(ROOT, f), 'utf8');

// --- imports -----------------------------------------------------------------------------------

test('every relative import in js, tests, tools and editor points at a file that exists', () => {
  const re = /(?:^|[\s;}])(?:import|export)\s*(?:[\w*${}\s,]*?\s*from\s*)?(['"])(\.{1,2}\/[^'"\n]+)\1|import\(\s*(['"])(\.{1,2}\/[^'"\n]+)\3\s*\)/g;
  const broken = [];
  for (const dir of ['js', 'tests', 'tools', 'editor']) {
    for (const f of walk(dir).filter(f => /\.m?js$/.test(f))) {
      for (const m of read(f).matchAll(re)) {
        const spec = (m[2] || m[4]).split('?')[0];
        // Two tests run small scripts from the repository root (strings starting ./js or ./tests): those count too.
        const embedded = f.startsWith('tests/') && /^\.\/(js|tests|tools)\//.test(spec) && existsSync(resolve(ROOT, spec));
        if (!embedded && !existsSync(resolve(ROOT, dirname(f), spec))) broken.push(`${f} imports ${spec}`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test('index.html and every editor page load files that exist', () => {
  const pages = ['index.html', ...walk('editor').filter(f => f.endsWith('.html'))];
  const missing = [];
  for (const page of pages) {
    for (const m of read(page).matchAll(/<(?:script|link)[^>]*\b(?:src|href)="([^"#?:]+)"/g)) {
      if (/^(https?:|\/)/.test(m[1])) continue;
      if (!existsSync(resolve(ROOT, dirname(page), m[1]))) missing.push(`${page} loads ${m[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every sprite script in js/sprites/ is loaded by index.html', () => {
  const html = read('index.html');
  // Not loaded by the game or anything else. Delete it, or load it: the owner decides.
  const unused = new Set(['hero-explore.js']);
  const notLoaded = entries('js/sprites').filter(f => !unused.has(f) && !html.includes(`js/sprites/${f}"`));
  assert.deepEqual(notLoaded, [], 'add a <script> tag for it in index.html, in dependency order');
});

// tests/support/harness.mjs is the Node simulation's copy of the classic sprite script list.
// index.html scripts it does not load must be named here with a reason, so adding a sprite script
// to one list (or removing one) fails until the other list is updated on purpose.
const HARNESS_SKIPPED_SPRITES = new Map([
  ['env-terrain.js', 'environment room art: the Node simulation does not draw rooms or environments'],
  ['env-layers.js', 'environment room art: the Node simulation does not draw rooms or environments'],
  ['env-arch.js', 'environment room art: the Node simulation does not draw rooms or environments'],
  ['env-story.js', 'environment room art: the Node simulation does not draw rooms or environments'],
  ['ui.js', 'title/menu/HUD sprites: not part of the js/game.js simulation'],
]);

test('harness sprite list matches index.html beyond the documented allow-list', () => {
  const html = read('index.html');
  const indexScripts = [...html.matchAll(/<script[^>]*\bsrc="js\/sprites\/([\w-]+\.js)"/g)].map(m => m[1]);
  const harness = read('tests/support/harness.mjs');
  const harnessScripts = [...harness.matchAll(/js\/sprites\/([\w-]+\.js)/g)].map(m => m[1]);
  const index = new Set(indexScripts), loaded = new Set(harnessScripts);
  const problems = [];
  for (const [file, reason] of HARNESS_SKIPPED_SPRITES) {
    if (!index.has(file)) problems.push(`allow-list names js/sprites/${file} (${reason}), but index.html does not load it`);
    if (loaded.has(file)) problems.push(`tests/support/harness.mjs now loads js/sprites/${file}; remove it from HARNESS_SKIPPED_SPRITES`);
  }
  for (const file of indexScripts) {
    if (!loaded.has(file) && !HARNESS_SKIPPED_SPRITES.has(file)) {
      problems.push(`index.html loads js/sprites/${file} but tests/support/harness.mjs does not: load it there (in order) or add it to HARNESS_SKIPPED_SPRITES with a reason`);
    }
  }
  for (const file of harnessScripts) {
    if (!index.has(file)) problems.push(`tests/support/harness.mjs loads js/sprites/${file}, but index.html does not: add the <script> tag to index.html in dependency order`);
  }
  assert.deepEqual(problems, []);
});

// --- js/ ---------------------------------------------------------------------------------------

const JS_TOP = ['README.md', 'abilities', 'chapter', 'config.js', 'core', 'entities', 'env', 'game.js', 'levels', 'main.js',
  'render', 'sprites', 'tuning.js', 'ui', 'weapons', 'works', 'world'];
const WORKS_TOP = ['abilities', 'art', 'audio', 'b3', 'bosses', 'custom', 'custom-data.js', 'foes', 'lore.js',
  'playdata', 'room-maps.js', 'rooms.js', 'run.js', 'save.js', 'view', 'world'];

test('js/ holds only the folders listed in js/README.md', () => {
  assert.deepEqual(entries('js'), [...JS_TOP].sort(), 'a new top-level js/ folder needs a line in js/README.md and here');
});

test('js/works/ holds only its folders and the files the editors and tools depend on', () => {
  assert.deepEqual(entries('js/works'), [...WORKS_TOP].sort(),
    'put a new Works file in the folder for its job (bosses, foes, abilities, world, view, custom, playdata)');
});

test('the engine imports from js/works only in the places listed in js/README.md', () => {
  const allowed = new Set(['js/main.js', 'js/chapter/render.js', 'js/render/renderer.js', 'js/ui/chrome.js', 'js/ui/menu.js', 'js/ui/pages.js']);
  const re = /(?:from\s*|import\s*\(?\s*)(['"])(\.{1,2}\/[^'"\n]+)\1/g;
  const offenders = [];
  for (const f of walk('js').filter(f => /\.js$/.test(f) && !f.startsWith('js/works/') && !allowed.has(f))) {
    for (const m of read(f).matchAll(re)) {
      if (posix(relative(ROOT, resolve(ROOT, dirname(f), m[2]))).startsWith('js/works/')) offenders.push(`${f} imports ${m[2]}`);
    }
  }
  assert.deepEqual(offenders, [], 'the engine must not depend on the Works; pass what it needs in from the Works instead');
});

// --- tests/ ------------------------------------------------------------------------------------

const TESTS_TOP = ['README.md', 'architecture.test.mjs', 'editor', 'engine', 'support', 'works'];
const TESTS_WORKS = ['abilities', 'art', 'audio', 'bosses', 'custom', 'foes', 'run', 'view', 'world'];

test('tests/ holds only the folders listed in tests/README.md', () => {
  assert.deepEqual(entries('tests'), [...TESTS_TOP].sort(), 'put a new test in engine/, editor/ or works/<area>/');
  assert.deepEqual(entries('tests/works'), [...TESTS_WORKS].sort(), 'put a new Works test in the folder for the thing it tests');
});

test('test files end in .test.mjs and shared helpers live only in tests/support/', () => {
  const files = walk('tests');
  const wrong = files.filter(f => {
    if (/^tests\/(README\.md|architecture\.test\.mjs)$/.test(f)) return false;
    const isTest = f.endsWith('.test.mjs');
    const inSupport = f.startsWith('tests/support/');
    return isTest === inSupport;
  });
  assert.deepEqual(wrong, [], 'helpers go in tests/support/, tests end in .test.mjs and live elsewhere');
});
