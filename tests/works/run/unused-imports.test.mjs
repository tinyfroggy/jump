// R-DEVX-4 + R-DEVX-8 + NEW-s6-1: after the run.js / render.js splits, the round-1 pose
// extraction and editor/tool cleanups, unused named imports were left behind. Guard every
// hand-written js, editor and tools module so a dead binding cannot creep back in anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripCode } from '../../support/js-scan.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SOURCE_ROOTS = ['js', 'editor', 'tools'];

function sourceFiles(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (name.endsWith('.js') || name.endsWith('.mjs')) out.push(full);
  }
  return out;
}

// Matches one whole import declaration at the start of a line, including multi-line named import
// lists and side-effect imports (`import './x.js';`, which have no binding clause).
const IMPORT_RE = /^import\s+(?:([^'"]+?)\s+from\s+)?['"]([^'"]+)['"]\s*;?/gm;

function importedNames(clause) {
  const names = [];
  const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/^\s*\/\/.*$/gm, '');
  const braced = /\{([\s\S]*?)\}/.exec(clause);
  if (braced) {
    for (const raw of stripComments(braced[1]).split(',')) {
      const t = raw.trim();
      if (!t) continue;
      const n = t.split(/\s+as\s+/).pop().trim();
      if (/^[A-Za-z_$][\w$]*$/.test(n)) names.push(n);
    }
  }
  const star = /\*\s+as\s+([A-Za-z_$][\w$]*)/.exec(clause);
  if (star) names.push(star[1]);
  const rest = clause.replace(/\{[\s\S]*?\}/, '').replace(/\*\s+as\s+[A-Za-z_$][\w$]*/, '').trim().replace(/,$/, '').trim();
  if (rest && /^[A-Za-z_$][\w$]*$/.test(rest)) names.push(rest);
  return names;
}

function unusedImports(source) {
  const problems = [];
  let body = source;
  const imports = [];
  for (const m of source.matchAll(IMPORT_RE)) imports.push(m);
  for (const m of imports) body = body.replace(m[0], '\n');
  const code = stripCode(body);
  for (const m of imports) {
    const clause = m[1];
    if (!clause) continue; // side-effect import
    for (const name of importedNames(clause)) {
      const re = new RegExp(`(?<![\\w$])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`);
      if (!re.test(code)) problems.push(`unused import ${name} from ${m[2]}`);
    }
  }
  return problems;
}

test('R-DEVX-4 / R-DEVX-8 / NEW-s6-1: every js, editor and tools module has no unused named imports', () => {
  const files = SOURCE_ROOTS.flatMap(dir => sourceFiles(join(ROOT, dir)));
  assert.ok(files.length > 0, 'found source modules to scan');
  const problems = [];
  for (const file of files) {
    const rel = relative(ROOT, file);
    const source = readFileSync(file, 'utf8');
    for (const problem of unusedImports(source)) {
      problems.push(`${rel}: ${problem}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('R-ANIM-12 / R-ART-12 / R-DEVX-15: the unused-import guard ignores comments, strings and regex mentions', () => {
  const one = `unused import readFileSync from node:fs`;
  for (const src of [
    "import { readFileSync } from 'node:fs';\n// readFileSync\n",
    "import { readFileSync } from 'node:fs';\n/* readFileSync */\n",
    "import { readFileSync } from 'node:fs';\nconst s = 'readFileSync';\n",
    'import { readFileSync } from "node:fs";\nconst s = "readFileSync";\n',
    'import { readFileSync } from "node:fs";\nconst s = `readFileSync`;\n',
    "import { readFileSync } from 'node:fs';\nconst r = /readFileSync/;\n",
    // R-ART-12 / R-DEVX-15: a regex statement after a control-flow `)` or a closed block is a
    // regex, not division; the name inside it is not a use.
    "import { readFileSync } from 'node:fs';\nif (true) /readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nif (globalThis) /readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nwhile (false) /readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nfor (let i = 0; i < 1; i++) /readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nfunction f() {}\n/readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nif (true) {}\n/readFileSync/.test('x');\n",
    // R-DEVX-18 / R-ART-15: class bodies (declarations, extends clauses, default export),
    // labelled blocks and switch-case blocks end a statement block, so a following `/` is a
    // regex; `for await (...)` is still a control-flow paren.
    "import { readFileSync } from 'node:fs';\nclass Holder {}\n/readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nclass Holder extends Base { method() { return 1; } }\n/readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nexport default class {}\n/readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nlabel: {}\n/readFileSync/.test('x');\n",
    "import { readFileSync } from 'node:fs';\nif (true) { foo: { } /readFileSync/.test('x'); }\n",
    "import { readFileSync } from 'node:fs';\nswitch (1) { case 1: { } /readFileSync/.test('x'); break; }\n",
    "import { readFileSync } from 'node:fs';\nswitch (1) { default: { } /readFileSync/.test('x'); }\n",
    "import { readFileSync } from 'node:fs';\nasync function f(){ for await (const x of y) /readFileSync/.test(x); }\n",
    "import { readFileSync } from 'node:fs';\nconst r = true ? /readFileSync/ : /x/;\n",
    // R-ART-17 / R-DEVX-21 / R-GAMEPLAY-13 / R-PLAY-11: regexes inside template `${...}`
    // (including tagged and nested templates) are literals, not division, so their names are not uses.
    "import { readFileSync } from 'node:fs';\nconst s = String.raw`${ /readFileSync/.test('x') }`;\n",
    "import { readFileSync } from 'node:fs';\nconst s = console.log`a${ /readFileSync/g.test('x') }b`;\n",
    "import { readFileSync } from 'node:fs';\nconst s = `a${1}${/readFileSync/.test('x')}`;\n",
    "import { readFileSync } from 'node:fs';\nconst s = `a${ `b${/readFileSync/.test('x')}` }`;\n",
    "import { readFileSync } from 'node:fs';\nconst s = `${1}${2}${/readFileSync/.test('x')}${3}`;\n",
    "import { readFileSync } from 'node:fs';\nasync function f(){ const s = `${ await /readFileSync/.test('x') }`; }\n",
    "import { readFileSync } from 'node:fs';\n() => {}\n/readFileSync/.test('x');\n",
  ]) assert.deepEqual(unusedImports(src), [one], `comment/literal mention is not a use: ${src}`);
  // Real code uses still count, including inside a template expression and after postfix ++.
  for (const src of [
    "import { join } from 'node:path';\nexport const p = join('a', 'b');\n",
    "import { name } from './x.js';\nconst s = `${name}`;\n",
    "import { x } from './x.js';\nlet i = 0; const r = i++ / 2;\nexport { x, r };\n",
    "import { x } from './x.js';\nif (true) { x(); }\n",
    "import { x } from './x.js';\nfor (const n of [1]) { x(n); }\n",
  ]) assert.deepEqual(unusedImports(src), [], `real use counts: ${src}`);
  // A slash that is division must not swallow the rest of the line: after a call `)` or a numeric
  // expression, `/` divides.
  for (const src of [
    "import { y } from './x.js';\nconst q = 4 / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nfunction foo() { return 4; }\nconst q = foo() / 2; export const z = y + q;\n",
    // Division after an expression value: object literal, array index, class expression, string
    // and template literal, and after a ternary whose branch is an object literal (a `:` in an
    // object / ternary must not be mistaken for a label colon).
    "import { y } from './x.js';\nconst q = { a: 4 }.a / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst a = [4]; const q = a[0] / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = class {} / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = true ? 1 : { a: 4 }.a / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = true ? { a: 4 }.a : 2 / 2; export const z = y + q;\n",
    // R-ANIM-20 / R-DEVX-21 / R-PLAY-11: property names after `.`/`?.` are never keywords, and
    // function/arrow expression blocks close as values, so `/` divides and the line stays code.
    "import { y } from './x.js';\nconst q = obj.return / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = obj.of / x / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = obj?.return / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = function() {} / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = async function() {} / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = function*() {} / 2; export const z = y + q;\n",
    "import { y } from './x.js';\nconst q = () => {} / 2; export const z = y + q;\n",
  ]) assert.deepEqual(unusedImports(src), [], `division leaves following code readable: ${src}`);
});
