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

// tools/works/headless.mjs (re-exported by tests/support/harness.mjs) is the Node
// simulation's copy of the classic sprite script list. index.html scripts it does
// not load must be named here with a reason, so adding a sprite script to one list
// (or removing one) fails until the other list is updated on purpose.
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
  const harness = read('tools/works/headless.mjs');
  const harnessScripts = [...harness.matchAll(/js\/sprites\/([\w-]+\.js)/g)].map(m => m[1]);
  const index = new Set(indexScripts), loaded = new Set(harnessScripts);
  const problems = [];
  for (const [file, reason] of HARNESS_SKIPPED_SPRITES) {
    if (!index.has(file)) problems.push(`allow-list names js/sprites/${file} (${reason}), but index.html does not load it`);
    if (loaded.has(file)) problems.push(`tools/works/headless.mjs now loads js/sprites/${file}; remove it from HARNESS_SKIPPED_SPRITES`);
  }
  for (const file of indexScripts) {
    if (!loaded.has(file) && !HARNESS_SKIPPED_SPRITES.has(file)) {
      problems.push(`index.html loads js/sprites/${file} but tools/works/headless.mjs does not: load it there (in order) or add it to HARNESS_SKIPPED_SPRITES with a reason`);
    }
  }
  for (const file of harnessScripts) {
    if (!index.has(file)) problems.push(`tools/works/headless.mjs loads js/sprites/${file}, but index.html does not: add the <script> tag to index.html in dependency order`);
  }
  assert.deepEqual(problems, []);
});

// --- js/ ---------------------------------------------------------------------------------------

const JS_TOP = ['README.md', 'abilities', 'chapter', 'config.js', 'core', 'entities', 'env', 'game.js', 'levels', 'main.js',
  'render', 'sprites', 'tuning.js', 'ui', 'weapons', 'works', 'world'];
const WORKS_TOP = ['abilities', 'art', 'audio', 'b3', 'bosses', 'custom', 'custom-data.js', 'foes', 'lore.js',
  'playdata', 'room-maps.js', 'rooms.js', 'run', 'run.js', 'save.js', 'view', 'world'];

test('js/ holds only the folders listed in js/README.md', () => {
  assert.deepEqual(entries('js'), [...JS_TOP].sort(), 'a new top-level js/ folder needs a line in js/README.md and here');
});

// Generated sidecars the dev server writes beside js/works/custom-data.js at runtime
// (tools/serve.mjs): never committed (both names are in .gitignore, asserted below), and
// allowed to exist here so a folder where a browser has saved does not fail the suite.
// Anything else new in js/works/ still fails.
const WORKS_SIDECARS = new Map([
  ['.custom-data-renames.json', 'the dev server rename history for stale editor saves (tools/serve.mjs)'],
  ['.custom-data-deletions.json', 'deletions recorded while the outside work copy was unwritable (tools/serve.mjs)'],
]);

test('js/works/ holds only its folders and the files the editors and tools depend on', () => {
  const problems = [];
  for (const name of WORKS_SIDECARS.keys()) {
    if (WORKS_TOP.includes(name)) problems.push(`sidecar ${name} is listed as a committed Works file; it is generated at runtime and must stay gitignored`);
    if (!read('.gitignore').split('\n').includes(`js/works/${name}`)) problems.push(`sidecar ${name} is missing from .gitignore; a browser save in this folder must never be committable`);
  }
  const actual = entries('js/works').filter(f => !WORKS_SIDECARS.has(f));
  assert.deepEqual(problems, []);
  assert.deepEqual(actual, [...WORKS_TOP].sort(),
    'put a new Works file in the folder for its job (bosses, foes, abilities, world, view, custom, playdata)');
});

// One definition of the reserved B3 accents (js/works/b3/README.md) lives in
// js/core/palette.js. Everything else imports them; a new const/let/var bound straight to one of
// the five hex strings is a duplicate definition. Returns [{ name, hex }] found in `source`.
const RESERVED_PALETTE_HEX = new Set(['#171931', '#ffca42', '#fffbd5', '#ff4c26', '#88fffa']);
function reservedPaletteDefinitions(source) {
  const tokens = [];
  for (let i = 0; i < source.length;) {
    const ch = source[i], next = source[i + 1];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '/' && next === '/') { const e = source.indexOf('\n', i); i = e < 0 ? source.length : e + 1; continue; }
    if (ch === '/' && next === '*') { const e = source.indexOf('*/', i + 2); i = e < 0 ? source.length : e + 2; continue; }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch; let j = i + 1, value = '';
      while (j < source.length) {
        const c = source[j];
        if (c === '\\') { value += source[j + 1]; j += 2; continue; }
        if (c === quote) break;
        value += c; j++;
      }
      tokens.push({ type: 'string', value });
      i = j + 1; continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1; while (j < source.length && /[\w$]/.test(source[j])) j++;
      tokens.push({ type: 'word', value: source.slice(i, j) }); i = j; continue;
    }
    tokens.push({ type: 'punct', value: ch }); i++;
  }
  const found = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'word' || !['const', 'let', 'var'].includes(tokens[i].value)) continue;
    let j = i + 1;
    while (j < tokens.length) {
      if (tokens[j].type !== 'word' || !tokens[j + 1] || tokens[j + 1].value !== '=') break;
      const name = tokens[j].value, val = tokens[j + 2];
      if (!val || val.type !== 'string') break;
      const hex = val.value.toLowerCase();
      if (RESERVED_PALETTE_HEX.has(hex)) found.push({ name, hex: val.value });
      j += 3;
      if (tokens[j] && tokens[j].value === ',') { j++; continue; }
      break;
    }
  }
  return found;
}

test('palette: reserved B3 accents are only defined in js/core/palette.js', () => {
  const palette = read('js/core/palette.js').toLowerCase();
  for (const hex of RESERVED_PALETTE_HEX) assert.ok(palette.includes(`'${hex}'`), `js/core/palette.js defines ${hex}`);
  const offenders = [];
  for (const f of walk('js').filter(f => f.endsWith('.js') && f !== 'js/core/palette.js')) {
    for (const hit of reservedPaletteDefinitions(read(f))) {
      offenders.push(`${f}: ${hit.name} = '${hit.hex}' (import it from js/core/palette.js instead)`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('palette lint catches a planted duplicate constant definition', () => {
  assert.deepEqual(reservedPaletteDefinitions("const INK = '#171931', ok = '#123456';"), [{ name: 'INK', hex: '#171931' }]);
  assert.deepEqual(reservedPaletteDefinitions("const ramp = ['#1a6a78', '#88fffa']; const label = 'good';"), []);
});

test('extra foes live one per file and extra.js is a thin registry', () => {
  const EXTRA_FOES = ['hanged', 'flayer', 'crier', 'cantor', 'veil', 'hound', 'mimic',
    'censer', 'spindle', 'reaver', 'moth', 'kiln', 'lantern'];
  const registry = read('js/works/foes/extra.js');
  const imports = [...registry.matchAll(/^import '\.\/([a-z0-9-]+)\.js';$/gm)].map(m => m[1]);
  assert.deepEqual(imports, EXTRA_FOES, 'extra.js imports every extra foe in stable one-per-line order');
  for (const stem of EXTRA_FOES) {
    const file = `js/works/foes/${stem}.js`;
    assert.ok(existsSync(join(ROOT, file)), `${file} exists`);
    const src = read(file);
    assert.match(src, new RegExp(`registerEnemyKind\\('wk_${stem}'`), `${file} registers wk_${stem}`);
    assert.match(src, /\.\.\.look\('wk_/, `${file} draws through the shared look() helper`);
  }
  assert.match(registry, /export function extraHurts\(e\)/, 'extra.js keeps the shared contact rule');
  assert.match(registry, /export \{ EXTRA \};/, 'extra.js still exports EXTRA for its callers');
});

test('no hand-written js module is over the line ceiling', () => {
  // DEVX-13: big modules are hard to read and edit. Keep every hand-written js/ file at or below
  // this ceiling (currently just above the largest remaining module, js/works/run.js). The
  // ceiling may only go down; split a file into focused modules instead of raising it.
  const CEILING = 1200;
  const allow = new Set([
    // Classic sprite scripts: loaded by index.html in order, data-heavy and not modules (js/README.md).
    ...entries('js/sprites').map(f => `js/sprites/${f}`),
    // Generated by tools/works/author-works.mjs from js/works/custom-data.js: never hand-edited.
    'js/works/room-maps.js',
    // Editor-written data (js/works/custom/custom.js): saved by the editors, never hand-edited.
    'js/works/custom-data.js',
  ]);
  const tooLong = [];
  for (const f of walk('js').filter(f => f.endsWith('.js') && !allow.has(f))) {
    const src = read(f);
    const lines = src.endsWith('\n') ? src.split('\n').length - 1 : src.split('\n').length;
    if (lines > CEILING) tooLong.push(`${f}: ${lines} lines (over ${CEILING}; split it into focused modules)`);
  }
  assert.deepEqual(tooLong, []);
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
