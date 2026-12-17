// R-ART-17 / R-ANIM-20 / R-DEVX-21 / R-GAMEPLAY-13 / R-PLAY-11: tests for the shared JS lexer
// (tests/support/js-scan.mjs) used by the unused-import and hero-warm source guards. Regex vs
// division must follow template/brace stack context and statement-vs-expression `}` context;
// property names after `.`/`?.` are values, not keywords.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanJs, stripCode } from '../../support/js-scan.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

// Same import-name extraction and unused-import check as the whole-tree guard, so these cases
// prove what the guard reports without depending on the guard's own test file.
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
    if (!clause) continue;
    for (const name of importedNames(clause)) {
      const re = new RegExp(`(?<![\\w$])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`);
      if (!re.test(code)) problems.push(`unused import ${name} from ${m[2]}`);
    }
  }
  return problems;
}

test('R-ART-17 / R-DEVX-21 / R-ANIM-20 / R-GAMEPLAY-13 / R-PLAY-11: regex mentions in templates, tagged templates and after blocks never survive in code', () => {
  const source = name => `import { ${name} } from 'node:fs';\n`;
  const hidden = [
    ['tagged String.raw template regex', "const s = String.raw`${ /readFileSync/.test('x') }`;"],
    ['method-tagged template regex', "const s = console.log`a${ /readFileSync/g.test('x') }b`;"],
    ['second template interpolation regex', "const s = `a${1}${/readFileSync/.test('x')}`;"],
    ['nested template interpolation regex', "const s = `a${ `b${/readFileSync/.test('x')}` }`;"],
    ['repeated template interpolations regex', "const s = `${1}${2}${/readFileSync/.test('x')}${3}`;"],
    ['template after await', "async function f(){ const s = `${ await /readFileSync/.test('x') }`; }"],
    ['template after ternary', "const s = `${ true ? /readFileSync/ : 1 }`;"],
    ['arrow regex inside template', "const s = `${ (() => { if (x) /readFileSync/.test('x'); })() }`;"],
    ['regex after function declaration', "function f(){}\n/readFileSync/.test('x');"],
    ['regex after async function declaration', "async function f(){}\n/readFileSync/.test('x');"],
    ['regex after generator declaration', "function* f(){}\n/readFileSync/.test('x');"],
    ['regex after class declaration', "class Holder {}\n/readFileSync/.test('x');"],
    ['regex after arrow block statement', "() => {}\n/readFileSync/.test('x');"],
    ['regex after identifier arrow block statement', "x => {}\n/readFileSync/.test('x');"],
    ['regex after async arrow block statement', "async () => {}\n/readFileSync/.test('x');"],
    ['regex after if block', "if (true) {}\n/readFileSync/.test('x');"],
    ['regex after control paren', "if (true) /readFileSync/.test('x');"],
  ];
  for (const [label, src] of hidden) {
    const full = source('readFileSync') + src + '\n';
    const { code, noComments } = scanJs(full);
    assert.equal(code.length, full.length, `${label}: code length preserved`);
    assert.equal(noComments.length, full.length, `${label}: noComments length preserved`);
    const body = scanJs(src).code;
    assert.ok(!body.includes('readFileSync'), `${label}: regex mention survived in code: ${JSON.stringify(body)}`);
    assert.deepEqual(unusedImports(full), ['unused import readFileSync from node:fs'], `${label}: dead import is caught`);
  }
});

test('R-ART-17 / R-DEVX-21: the tear replay token minimal case leaves no regex mention in code', () => {
  // tear replay token tpbt1_VFBCVAEA8lOcDuTKNYIDAAMAAAcAAAQABAAAAwQAAwMAAQMBAev63Jc
  const token = 'tpbt1_VFBCVAEA8lOcDuTKNYIDAAMAAAcAAAQABAAAAwQAAwMAAQMBAev63Jc';
  const src = "const s = `a${1}${/zzProbeName/.test('x')}`;";
  const { code, noComments } = scanJs(src);
  assert.equal(code.length, src.length, 'length preserved');
  assert.equal(noComments, src, 'noComments keeps literals as written');
  assert.ok(!code.includes('zzProbeName'), `${token}: regex mention survived in code: ${JSON.stringify(code)}`);
  const full = `import { zzProbeName } from './x.js';\n${src}\n`;
  assert.deepEqual(unusedImports(full), ['unused import zzProbeName from ./x.js'], `${token}: dead import is caught`);
});

test('R-ANIM-20 / R-DEVX-21 / R-PLAY-11: division after keyword-named properties and function/arrow/class expression blocks leaves the rest of the line readable', () => {
  const divisionCases = [
    ['property .return', "const q = obj.return / 2; const z = y + q;", ['obj.return / 2', 'y + q']],
    ['property .in', "const q = obj.in / 2; const z = y + q;", ['obj.in / 2', 'y + q']],
    ['property .case', "const q = obj.case / 2; const z = y + q;", ['obj.case / 2', 'y + q']],
    ['property .delete', "const q = obj.delete / 2; const z = y + q;", ['obj.delete / 2', 'y + q']],
    ['property .of', "const q = obj.of / x / 2; const z = y + q;", ['obj.of / x / 2', 'y + q']],
    ['optional property .return', "const q = obj?.return / 2; const z = y + q;", ['obj?.return / 2', 'y + q']],
    ['optional property .of', "const q = obj?.of / x / 2; const z = y + q;", ['obj?.of / x / 2', 'y + q']],
    ['property then identifier division', "const q = obj.return / readFileSync / 2; const z = y + q;", ['obj.return / readFileSync / 2', 'y + q']],
    ['function expression block', "const q = function() {} / 2; const z = y + q;", ['function() {} / 2', 'y + q']],
    ['named function expression block', "const q = function f() {} / 2; const z = y + q;", ['function f() {} / 2', 'y + q']],
    ['async function expression block', "const q = async function() {} / 2; const z = y + q;", ['async function() {} / 2', 'y + q']],
    ['generator function expression block', "const q = function*() {} / 2; const z = y + q;", ['function*() {} / 2', 'y + q']],
    ['async generator expression block', "const q = async function*() {} / 2; const z = y + q;", ['async function*() {} / 2', 'y + q']],
    ['bare arrow block expression', "const q = () => {} / 2; const z = y + q;", ['() => {} / 2', 'y + q']],
    ['async arrow block expression', "const q = async () => {} / 2; const z = y + q;", ['async () => {} / 2', 'y + q']],
    ['object literal block', "const q = { a: 4 }.a / 2; const z = y + q;", ['{ a: 4 }.a / 2', 'y + q']],
    ['class expression block', "const q = class {} / 2; const z = y + q;", ['class {} / 2', 'y + q']],
    ['parenthesized arrow expression', "const q = (() => {}) / 2; const z = y + q;", ['(() => {}) / 2', 'y + q']],
    ['normal numbers', "const q = 4 / 2; const z = y + q;", ['4 / 2', 'y + q']],
    ['method call', "const q = a.b() / 2; const z = y + q;", ['a.b() / 2', 'y + q']],
    ['array index', "const q = a[0] / 2; const z = y + q;", ['a[0] / 2', 'y + q']],
    ['postfix increment', "const q = i++ / 2; const z = y + q;", ['i++ / 2', 'y + q']],
    ['string value', "const q = '4' / 2; const z = y + q;", ['/ 2', 'y + q']],
    ['template value', "const q = `4` / 2; const z = y + q;", ['/ 2', 'y + q']],
    ['regex literal value', "const r = /x/ / 2; const z = y + r;", ['/ 2', 'y + r']],
    ['compound division assignment', "a /= b; const z = y + a;", ['/= b', 'y + a']],
  ];
  for (const [label, src, needles] of divisionCases) {
    const { code } = scanJs(src);
    assert.equal(code.length, src.length, `${label}: length preserved`);
    for (const needle of needles) {
      assert.ok(code.includes(needle), `${label}: code lost ${JSON.stringify(needle)}: ${JSON.stringify(code)}`);
    }
    assert.deepEqual(unusedImports(`import { y } from './x.js';\n${src}\n`), [], `${label}: real use y is kept`);
  }
  // The playtest row-215 plant: a dead import hidden in a template regex after an arrow block
  // and a property keyword division still fails the guard.
  const planted = "import { statSync } from 'node:fs';\nconst __plantTpl = (a, s) => `${a}${/statSync/.test(s)}`;\nconst q = obj.of / 2; export const z = q;\n";
  assert.deepEqual(unusedImports(planted), ['unused import statSync from node:fs']);
});

// Deterministic random mixes of the reported constructs: valid JS programs combining template
// interpolations/tagged templates, property-keyword division, function/class expression blocks,
// declarations followed by regex statements and ordinary division. Every hidden probe must be
// blanked from code, every real use must survive, and the generated source must parse.
test('R-ANIM-20 / R-DEVX-21 / R-ART-17: randomized template/brace/division mixes keep code and blank literals', () => {
  let seed = 0x51a7c0de >>> 0;
  const rnd = () => {
    seed ^= seed << 13; seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5; seed >>>= 0;
    return seed / 0x100000000;
  };
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const keywords = ['return', 'in', 'case', 'delete', 'void', 'typeof', 'instanceof', 'new', 'of', 'yield', 'await', 'do', 'else', 'throw'];
  const expressions = ['1', "'a'", 'x', '`inner`', '(1)', 'y + 1'];
  for (let n = 0; n < 240; n++) {
    const hidden = [];
    const uses = [];
    const fragments = [];
    const count = 1 + Math.floor(rnd() * 4);
    for (let f = 0; f < count; f++) {
      const id = `${n}_${f}`;
      const probe = `zzHidden_${id}`;
      const use = `zzUse_${id}`;
      uses.push(use);
      const pad = rnd() < 0.3 ? '/* pad */ ' : '';
      const kind = Math.floor(rnd() * 6);
      if (kind === 0) {
        const kw = pick(keywords);
        const prop = rnd() < 0.5 ? '.' : '?.';
        fragments.push(`${pad}const q${id} = obj${prop}${kw} / 2; const u${id} = ${use} + q${id};`);
      } else if (kind === 1) {
        hidden.push(probe);
        const head = pick(expressions);
        const style = Math.floor(rnd() * 3);
        const re = `/${probe}/.test('x')`;
        if (style === 0) fragments.push(`${pad}const s${id} = \`a\${${head}}\${${re}}\`; const u${id} = ${use};`);
        else if (style === 1) fragments.push(`${pad}const s${id} = String.raw\`a\${ ${re} }b\`; const u${id} = ${use};`);
        else fragments.push(`${pad}const s${id} = \`a\${ \`b\${${re}}\` }\`; const u${id} = ${use};`);
      } else if (kind === 2) {
        const fn = pick(['function() {}', 'function named() {}', 'async function() {}', 'function*() {}', 'async function*() {}']);
        fragments.push(`${pad}const f${id} = ${fn} / 2; const u${id} = ${use} + f${id};`);
      } else if (kind === 3) {
        fragments.push(`${pad}const c${id} = class {} / 2; const u${id} = ${use} + c${id};`);
      } else if (kind === 4) {
        hidden.push(probe);
        const decl = pick([
          `function d${id}() {}`,
          `async function d${id}() {}`,
          `function* d${id}() {}`,
          `class D${id} {}`,
          'if (true) {}',
          'try {} finally {}',
          'switch (1) { case 1: {} }',
        ]);
        fragments.push(`${pad}${decl}\n/${probe}/.test('x');\nconst u${id} = ${use};`);
      } else {
        const expr = pick([
          '4 / 2',
          'a.b() / 2',
          'a[0] / 2',
          "'4' / 2",
          '`4` / 2',
          '(() => {}) / 2',
          'function() {} / 2',
          '{ a: 4 }.a / 2',
          'class {} / 2',
          'i++ / 2',
        ]);
        fragments.push(`${pad}const v${id} = ${expr}; const u${id} = ${use} + v${id};`);
      }
    }
    const src = fragments.join('\n') + '\n';
    assert.doesNotThrow(() => new Function(src), `generated valid JS parses: ${src}`);
    const { code, noComments } = scanJs(src);
    assert.equal(code.length, src.length, `length preserved for ${src}`);
    assert.equal(noComments.length, src.length, `noComments length preserved for ${src}`);
    for (const probe of hidden) {
      assert.ok(src.includes(probe), `source has hidden probe ${probe}`);
      assert.ok(noComments.includes(probe), `noComments keeps literal probe ${probe}`);
      assert.ok(!code.includes(probe), `regex mention ${probe} survived in code: ${JSON.stringify(code)} from ${JSON.stringify(src)}`);
    }
    for (const use of uses) {
      assert.ok(code.includes(use), `real use ${use} lost from code: ${JSON.stringify(code)} from ${JSON.stringify(src)}`);
    }
  }
});

// Reference parse: Node bundles Acorn; tokenize every repository .js/.mjs file with it and check
// the scanner agrees character-for-character on code (comments/string/template/regex blanked)
// and noComments (only comments blanked), including every regex-vs-division choice.
async function referenceScanChild() {
  const root = process.env.JS_SCAN_ROOT;
  const { createRequire } = await import('node:module');
  const { readFileSync, readdirSync, statSync } = await import('node:fs');
  const { join, relative } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const { scanJs } = await import(pathToFileURL(join(root, 'tests/support/js-scan.mjs')).href);
  const req = createRequire(join(root, 'package.json'));
  let acorn;
  try {
    acorn = req('internal/deps/acorn/acorn/dist/acorn');
  } catch (err) {
    return { error: `Node bundled Acorn tokenizer unavailable: ${err.message}` };
  }
  const skip = new Set(['.git', 'node_modules', 'dist']);
  const files = [];
  const walk = dir => {
    for (const name of readdirSync(dir).sort()) {
      if (skip.has(name)) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.m?js$/.test(name)) files.push(full);
    }
  };
  // Only files git tracks: a contributor's untracked notes, editor experiments or scratch copies
  // are not the repository's code and must not decide this test. Without git (an unpacked share
  // copy), fall back to walking the folder.
  const { execFileSync } = await import('node:child_process');
  let tracked = null;
  try {
    tracked = execFileSync('git', ['ls-files', '-z', '--', '*.js', '*.mjs'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0').filter(Boolean).sort().map(rel => join(root, rel));
  } catch { tracked = null; }
  if (tracked) files.push(...tracked);
  else walk(root);
  const blankChar = ch => (ch === '\n' ? '\n' : ' ');
  const problems = [];
  let regexTokens = 0, divisionTokens = 0;
  for (const file of files) {
    const rel = relative(root, file);
    const src = readFileSync(file, 'utf8');
    const comments = [];
    let toks;
    try {
      toks = [...acorn.tokenizer(src, {
        ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true,
        onComment: comments,
      })];
    } catch (err) {
      problems.push(`${rel}: reference tokenizer failed: ${err.message}`);
      continue;
    }
    if (src.startsWith('#!')) {
      const nl = src.indexOf('\n');
      comments.push({ start: 0, end: nl < 0 ? src.length : nl });
    }
    const blank = new Uint8Array(src.length);
    const mark = (a, b) => { for (let k = a; k < b; k++) blank[k] = 1; };
    for (const c of comments) mark(c.start, c.end);
    const stack = []; // open template literals: { state: 'content' | 'expr', braceDepth }
    for (const t of toks) {
      const label = t.type.label;
      if (label === 'regexp') { regexTokens++; mark(t.start, t.end); continue; }
      if (label === '/' || label === '/=') { divisionTokens++; continue; }
      if (label === 'string') { mark(t.start, t.end); continue; }
      if (label === '`') {
        mark(t.start, t.end);
        const top = stack[stack.length - 1];
        if (top && top.state === 'content') stack.pop();
        else stack.push({ state: 'content', braceDepth: 0 });
        continue;
      }
      if (label === 'template') { mark(t.start, t.end); continue; }
      if (label === '${') {
        mark(t.start, t.end);
        const top = stack[stack.length - 1];
        if (!top || top.state !== 'content') {
          problems.push(`${rel}:${t.start}: template substitution outside template content`);
        } else {
          top.state = 'expr';
          top.braceDepth = 0;
        }
        continue;
      }
      const top = stack[stack.length - 1];
      if (top && top.state === 'expr') {
        if (label === '{') top.braceDepth++;
        else if (label === '}') {
          if (top.braceDepth === 0) { mark(t.start, t.end); top.state = 'content'; }
          else top.braceDepth--;
        }
      }
    }
    if (stack.length) problems.push(`${rel}: reference template stack left open`);
    const commentMask = new Uint8Array(src.length);
    for (const c of comments) for (let k = c.start; k < c.end; k++) commentMask[k] = 1;
    const { code, noComments } = scanJs(src);
    if (code.length !== src.length || noComments.length !== src.length) {
      problems.push(`${rel}: length changed (${code.length}/${noComments.length} vs ${src.length})`);
      continue;
    }
    for (let k = 0; k < src.length; k++) {
      const expCode = blank[k] ? blankChar(src[k]) : src[k];
      if (code[k] !== expCode) {
        problems.push(`${rel}:${k}: code ${JSON.stringify(code.slice(Math.max(0, k - 24), k + 24))} expected ${JSON.stringify(src.slice(Math.max(0, k - 24), k + 24))}`);
        break;
      }
      const expNC = commentMask[k] ? blankChar(src[k]) : src[k];
      if (noComments[k] !== expNC) {
        problems.push(`${rel}:${k}: noComments ${JSON.stringify(noComments.slice(Math.max(0, k - 24), k + 24))} expected ${JSON.stringify(src.slice(Math.max(0, k - 24), k + 24))}`);
        break;
      }
    }
    if (problems.length >= 25) break;
  }
  return { files: files.length, regexTokens, divisionTokens, problems };
}

test('R-ART-17 / R-DEVX-21: scanner agrees with Node-bundled Acorn on every repo .js/.mjs file (zero misreads)', () => {
  const res = spawnSync(process.execPath, [
    '--expose-internals', '--input-type=module', '-e',
    `const report = await (${referenceScanChild.toString()})(); console.log(JSON.stringify(report));`,
  ], {
    env: { ...process.env, JS_SCAN_ROOT: ROOT },
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.equal(res.status, 0, `reference scan child failed: ${res.stderr || res.stdout}`);
  const report = JSON.parse(res.stdout.trim());
  assert.equal(report.error, undefined, report.error);
  assert.ok(report.files > 0, 'scanned repo files');
  assert.ok(report.regexTokens > 0 && report.divisionTokens > 0, 'saw both regex and division tokens');
  assert.deepEqual(report.problems, [], `scanner disagreed with reference parse:\n${report.problems.join('\n')}`);
});
