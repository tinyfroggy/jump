// R-ART-17 / R-ANIM-20 / R-DEVX-21 / R-GAMEPLAY-13 / R-PLAY-11: tests for the shared JS lexer
// (tests/support/js-scan.mjs) used by the unused-import and hero-warm source guards. Regex vs
// division must follow template/brace stack context and statement-vs-expression `}` context;
// property names after `.`/`?.` are values, not keywords.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

test('R-DEVX-27: bare contextual identifiers named of divide (variable, arrow/function parameter, for clauses) while for-of still reads its regex head', () => {
  const divisionCases = [
    ['bare of variable', "const of = 4; const q = of / 1; const zzOfUse = q + 1;", ['of / 1', 'const zzOfUse = q + 1;']],
    ['arrow parameter of', "const f = of => of / 2; const zzOfUse = f(4) + 1;", ['of => of / 2', 'const zzOfUse = f(4) + 1;']],
    ['function parameter of', "function f(of){ const q = of / 2; return q + zzOfUse; }", ['of / 2', 'return q + zzOfUse;']],
    ['object method parameter of', "const q = { m(of){ return of / 2; } }.m(4); const z = y + q;", ['of / 2', 'y + q;']],
    ['arrow block parameter of', "const f = of => { return of / 2; }; const z = y + f(4);", ['of / 2', 'y + f(4);']],
    ['newline before division', "const of = 4;\nconst q = of\n/ 2;\nconst z = y + q;", ['/ 2;', 'const z = y + q;']],
    ['compound division assignment', "const of = 4; of /= 2; const q = y + of;", ['of /= 2', 'y + of;']],
    ['for test clause of division', "for (let i = 0; i < of / 2; i++) { y += i; }", ['i < of / 2;', 'y += i;']],
    ['for binding named of', "for (let of = 4; of / 2 < 1; of++) { y += of; }", ['of = 4; of / 2 < 1;', 'y += of;']],
    ['for init of division', "for (var x = of / 2; x < 1; x++) { y += x; }", ['var x = of / 2;', 'y += x;']],
    ['for-of right hand side variable of', "const of = 4; for (const x of of / 2) { y += x; }", ['of of / 2', 'y += x;']],
    ['property .of still divides', "const q = obj.of / x / 2; const z = y + q;", ['obj.of / x / 2', 'y + q;']],
  ];
  for (const [label, src, needles] of divisionCases) {
    const { code, noComments } = scanJs(src);
    assert.equal(code.length, src.length, `${label}: length preserved`);
    assert.equal(noComments, src, `${label}: comments/literals kept`);
    for (const needle of needles) assert.ok(code.includes(needle), `${label}: code lost ${JSON.stringify(needle)}: ${JSON.stringify(code)}`);
  }
  const regexHeads = [
    ['for-of const regex', "for (const x of /zzHiddenA/.exec(s)) { y += x; }", 'zzHiddenA', 'y += x;'],
    ['for-of assignment regex', "let x; for (x of /zzHiddenB/.test(s)) y += x;", 'zzHiddenB', 'y += x;'],
    ['for-await-of regex', "async function f(){ for await (const x of /zzHiddenC/.exec(s)) { y += x; } }", 'zzHiddenC', 'y += x;'],
    ['for-of array pattern regex', "for (const [a, b] of /zzHiddenD/.exec(s)) { y += a + b; }", 'zzHiddenD', 'y += a + b;'],
    ['for-of object pattern regex', "for (const { a } of /zzHiddenE/.exec(s)) { y += a; }", 'zzHiddenE', 'y += a;'],
    ['for-of binding named of regex', "for (const of of /zzHiddenF/.exec(s)) { y += of; }", 'zzHiddenF', 'y += of;'],
    ['generator yield regex', "function* g(){ yield /zzHiddenG/.test(s); }", 'zzHiddenG', 'yield'],
    ['generator method yield regex', "const o = { *g(){ yield /zzHiddenH/.test(s); } };", 'zzHiddenH', 'yield'],
    ['async function await regex', "async function f(){ await /zzHiddenI/.test(s); }", 'zzHiddenI', 'await'],
    ['async method await regex', "class A { static async f(){ await /zzHiddenJ/.test(s); } }", 'zzHiddenJ', 'await'],
    ['async generator method yield and await regex', "class A { async *g(){ yield /zzHiddenK/.test(s); await /zzHiddenL/.test(s); } }", ['zzHiddenK', 'zzHiddenL'], 'await'],
    ['async arrow block await regex', "const f = async () => { await /zzHiddenM/.test(s); };", 'zzHiddenM', 'await'],
    ['async arrow expression await regex', "const f = async x => await /zzHiddenN/.test(s);", 'zzHiddenN', 'await'],
  ];
  for (const [label, src, hidden, kept] of regexHeads) {
    const { code, noComments } = scanJs(src);
    assert.equal(code.length, src.length, `${label}: length preserved`);
    assert.equal(noComments, src, `${label}: comments/literals kept`);
    for (const h of [].concat(hidden)) assert.ok(!code.includes(h), `${label}: regex mention survived in code: ${JSON.stringify(code)}`);
    assert.ok(code.includes(kept), `${label}: code lost ${JSON.stringify(kept)}: ${JSON.stringify(code)}`);
  }
  // A real use on the same line after `of /` is not blanked away, and a dead import is still found.
  const live = "import { readFileSync } from 'node:fs';\nconst of = 4; const q = of / 1; const use = readFileSync(name) + q;\n";
  assert.deepEqual(unusedImports(live), [], 'real use after of division stays readable');
  const dead = "import { deadName } from './x.js';\nconst of = 4; const q = of / 1; const use = q + 1;\n";
  assert.deepEqual(unusedImports(dead), ['unused import deadName from ./x.js'], 'dead import is still caught');
  const hiddenDead = "import { zzHiddenA } from './x.js';\nfor (const x of /zzHiddenA/.exec(s)) { y += x; }\n";
  assert.deepEqual(unusedImports(hiddenDead), ['unused import zzHiddenA from ./x.js'], 'for-of regex mention is not a use');
});

test('R-DEVX-27: keyword-named private fields are names, never keywords, and other contextual keywords are checked', () => {
  const privateNames = ['return', 'of', 'in', 'typeof', 'delete', 'new', 'void', 'instanceof', 'if', 'case',
    'else', 'do', 'throw', 'yield', 'await', 'let', 'static', 'get', 'set', 'async', 'as', 'from'];
  for (const name of privateNames) {
    const src = `class A { #${name} = 4; f(){ return this.#${name} / 2; } }\nconst q = new A().f() / 2; const z = y + q;\n`;
    const { code, noComments } = scanJs(src);
    assert.equal(code.length, src.length, `#${name}: length preserved`);
    assert.equal(noComments, src, `#${name}: code kept as written`);
    assert.ok(code.includes(`this.#${name} / 2`), `#${name}: division after private field stays readable: ${JSON.stringify(code)}`);
    assert.ok(code.includes('new A().f() / 2; const z = y + q;'), `#${name}: rest of line stays readable: ${JSON.stringify(code)}`);
  }
  for (const [label, src, kept] of [
    ['static private brand and division', "class A { #return = 4; static #in = 2; f(){ return A.#return / this.#in; } }", 'A.#return / this.#in; } }'],
    ['private brand check in', "class A { #of = 4; f(){ return #of in this ? this.#of / 2 : 0; } }", '#of in this ? this.#of / 2 : 0; } }'],
    ['private method call division', "class A { #get(){ return 1; } f(){ return this.#get() / 2; } }", 'this.#get() / 2; } }'],
    ['chained private field division', "class A { #else = 8; f(){ return this.#else / 2 / 2; } }", 'this.#else / 2 / 2; } }'],
  ]) {
    const { code } = scanJs(src);
    assert.equal(code.length, src.length, `${label}: length preserved`);
    assert.ok(code.includes(kept), `${label}: code lost ${JSON.stringify(kept)}: ${JSON.stringify(code)}`);
  }
  const livePrivate = "import { readFileSync } from 'node:fs';\nclass A { #return = 4; f(){ return this.#return / 2 + readFileSync(name); } }\n";
  assert.deepEqual(unusedImports(livePrivate), [], 'real use after a private-field division stays readable');
  const deadPrivate = "import { deadName } from './x.js';\nclass A { #return = 4; f(){ return this.#return / 2; } }\n";
  assert.deepEqual(unusedImports(deadPrivate), ['unused import deadName from ./x.js'], 'dead import after private-field division is still caught');

  const contextual = [
    ['async variable', "const async = 4; const q = async / 2; const z = y + q;", 'async / 2', 'y + q;'],
    ['get variable', "const get = 4; const q = get / 2; const z = y + q;", 'get / 2', 'y + q;'],
    ['set variable', "const set = 4; const q = set / 2; const z = y + q;", 'set / 2', 'y + q;'],
    ['as variable', "const as = 4; const q = as / 2; const z = y + q;", 'as / 2', 'y + q;'],
    ['from variable', "const from = 4; const q = from / 2; const z = y + q;", 'from / 2', 'y + q;'],
    ['sloppy let variable', "function f(){ var let = 4; return let / 2; }", 'let / 2; }', 'return let / 2;'],
    ['sloppy static variable', "function f(){ var static = 4; return static / 2; }", 'static / 2; }', 'return static / 2;'],
    ['yield property', "const q = obj.yield / 2; const z = y + q;", 'obj.yield / 2', 'y + q;'],
    ['await property', "const q = obj.await / 2; const z = y + q;", 'obj.await / 2', 'y + q;'],
    ['sloppy yield variable divides', "var yield = 4; var q = yield / 2; const z = y + q;", 'yield / 2', 'const z = y + q;'],
    ['sloppy await variable divides', "var await = 4; var q = await / 2; const z = y + q;", 'await / 2', 'const z = y + q;'],
    ['function parameters named yield and await divide', "function f(yield, await){ return yield / await; }", 'yield / await; }', 'return yield / await;'],
    ['non-async function await variable divides', "function f(){ var await = 4; return await / 2; }", 'await / 2; }', 'return await / 2;'],
    ['nested normal function await in async divides', "async function f(){ function g(){ var await = 4; return await / 2; } return g(); }", 'await / 2; }', 'return g(); }'],
    ['nested normal function yield in generator divides', "function* g(){ function h(){ var yield = 4; return yield / 2; } return h(); }", 'yield / 2; }', 'return h(); }'],
    ['method named async takes await variable', "class A { async(){ var await = 4; return await / 2; } }", 'await / 2; } }', 'return await / 2;'],
    ['async arrow parameter named async divides', "const f = async => async / 2; const z = y + f(4);", 'async / 2', 'y + f(4);'],
  ];
  for (const [label, src, needle, kept] of contextual) {
    const { code, noComments } = scanJs(src);
    assert.equal(code.length, src.length, `${label}: length preserved`);
    assert.equal(noComments, src, `${label}: code kept as written`);
    assert.ok(code.includes(needle), `${label}: code lost ${JSON.stringify(needle)}: ${JSON.stringify(code)}`);
    assert.ok(code.includes(kept), `${label}: code lost ${JSON.stringify(kept)}: ${JSON.stringify(code)}`);
  }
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
    // Tokens from a full parse: the parser knows statement context, so a regex after
    // `for await (...)` or `export default function() {}` is labelled as one. The standalone
    // tokenizer guesses from the previous token alone and would false-fail valid code
    // (R-PLAY-18). A file that parses neither as a module nor as a classic script falls back to
    // the tokenizer.
    let toks = null;
    for (const sourceType of ['module', 'script']) {
      const tokens = [], found = [];
      try {
        acorn.parse(src, { ecmaVersion: 'latest', sourceType, allowHashBang: true, onToken: tokens, onComment: found });
        toks = tokens.filter(t => t.type.label !== 'eof');
        comments.push(...found);
        break;
      } catch { /* try the next mode */ }
    }
    if (!toks) {
      try {
        toks = [...acorn.tokenizer(src, {
          ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true,
          onComment: comments,
        })];
      } catch (err) {
        problems.push(`${rel}: reference tokenizer failed: ${err.message}`);
        continue;
      }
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

test('R-PLAY-15: a regex statement on the line after an arrow block is a regex; same-line and parenthesized forms still divide', () => {
  const regexCases = [
    ['arrow block, next line', 'const f = () => {}\n/readFileSync/.test(x);'],
    ['async arrow block, next line', 'const f = async () => {}\n/readFileSync/g.exec(x);'],
    ['arrow with parameter, comment between', 'const f = x => { return x; } // done\n/readFileSync/.test(f);'],
    ['arrow block, block comment with a line break', 'const f = () => {} /* a\n b */ /readFileSync/.test(x);'],
  ];
  for (const [label, src] of regexCases) {
    const { code } = scanJs(src);
    assert.equal(code.length, src.length, `${label}: length preserved`);
    assert.ok(!code.includes('readFileSync'), `${label}: regex body blanked: ${JSON.stringify(code)}`);
    assert.doesNotThrow(() => new Function(src), `${label}: the fixture is valid JavaScript`);
  }
  const divisionCases = [
    ['parenthesized arrow', 'const q = (() => {}) / readFileSync / 2;'],
    ['arrow as an argument', 'f(() => {}, a / readFileSync / 2);'],
    ['arrow in an object', 'const o = { f: () => {}, g: 2 / readFileSync / 3 };'],
    ['arrow then same-line slash (a syntax error, read as division)', 'const q = () => {} / readFileSync / 2;'],
  ];
  for (const [label, src] of divisionCases) {
    assert.ok(scanJs(src).code.includes('readFileSync'), `${label}: still division`);
  }
  // The playtest plant: a dead import used only in that next-line regex fails the guard.
  const planted = "import { readFileSync } from 'node:fs';\nexport const f = () => {}\n/readFileSync/.test(String(f));\n";
  assert.deepEqual(unusedImports(planted), ['unused import readFileSync from node:fs']);
});

test('R-PLAY-18: the reference check reads regex tokens in parser context (for await, export default function/class, arrow block)', { timeout: 60000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-js-scan-ref-'));
  try {
    mkdirSync(join(dir, 'tests/support'), { recursive: true });
    copyFileSync(join(ROOT, 'tests/support/js-scan.mjs'), join(dir, 'tests/support/js-scan.mjs'));
    // Valid code where the standalone tokenizer would call the `/` a division.
    writeFileSync(join(dir, 'a.mjs'), [
      'const o = [];',
      'for await (const k of o) /zzForAwait/.test(k);',
      'const f = () => {}',
      '/zzArrow/.test(String(f));',
      'export default function () {}',
      '/zzDefaultFn/.test("x");',
      '',
    ].join('\n'));
    writeFileSync(join(dir, 'b.mjs'), 'export default class {}\n/zzDefaultClass/.test("x");\n');
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['add', '.'], { cwd: dir });
    const res = spawnSync(process.execPath, [
      '--expose-internals', '--input-type=module', '-e',
      `const report = await (${referenceScanChild.toString()})(); console.log(JSON.stringify(report));`,
    ], { env: { ...process.env, JS_SCAN_ROOT: dir }, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    assert.equal(res.status, 0, `reference scan child failed: ${res.stderr || res.stdout}`);
    const report = JSON.parse(res.stdout.trim());
    assert.equal(report.error, undefined, report.error);
    assert.equal(report.files, 3, 'scanned js-scan.mjs and both fixtures');
    assert.deepEqual(report.problems, [], `reference and scanner disagree:\n${report.problems.join('\n')}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Round 8 (R-ART-25, R-DEVX-29, R-GAMEPLAY-16): `await`/`yield` context in concise async arrow
// bodies, module top-level code and methods with private/string/number/computed names;
// `export default /re/`; and every line terminator after an arrow block or ending a line comment.
const R8_REGEX = [
  ['module top-level await', "import x from 'y';\nconst a = await /zzHide/.test(x);\n"],
  ['concise async arrow, after an operator', 'const f = async () => 1 + await /zzHide/.test(x);'],
  ['concise async arrow, in a template', 'const f = async () => `${await /zzHide/}`;'],
  ['concise async arrow with a parameter list', 'const f = async (x) => x + await /zzHide/;'],
  ['concise async arrow with a bare parameter', 'const f = async x => x + await /zzHide/;'],
  ['concise async arrow, in parens', 'const f = async () => (await /zzHide/);'],
  ['concise async arrow, in an array', 'const f = async () => [await /zzHide/];'],
  ['concise async arrow, in a ternary', 'const f = async () => c ? await /zzHide/ : 0;'],
  ['private async method', 'class A { async #m(){ await /zzHide/.test(s); } }'],
  ['private generator method', 'class A { *#g(){ yield /zzHide/.test(s); } }'],
  ['static async private method', 'class A { static async #m(){ await /zzHide/.test(s); } }'],
  ['async private method after a field', 'class A { x = 1; async #m(){ await /zzHide/.test(s); } }'],
  ['computed async method', 'class A { async [k](){ await /zzHide/.test(s); } }'],
  ['string-named async method', 'class A { async "x"(){ await /zzHide/.test(s); } }'],
  ['number-named async method', 'class A { async 0(){ await /zzHide/.test(s); } }'],
  ['string-named async object method', "const o = { async 'm'(){ await /zzHide/.test(x); } };"],
  ['computed generator object method', 'const o = { *[m](){ yield /zzHide/; } };'],
  ['string-named generator method', 'class A { *"m"(){ yield /zzHide/; } }'],
  ['number-named async object method', 'const o = { async 1(){ await /zzHide/ } };'],
  ['async generator with a computed name', 'class A { async *[Symbol.iterator](){ yield /zzHide/; await /zzHide/; } }'],
  ['export default regex', 'export default /zzHide/;\n'],
  ['arrow block, then CR', 'const f = () => {}\r/zzHide/.test(x);'],
  ['arrow block, then U+2028', 'const f = () => {}\u2028/zzHide/.test(x);'],
  ['arrow block, then U+2029', 'const f = () => {}\u2029/zzHide/.test(x);'],
  ['line comment ended by U+2028', 'const f = () => {} // c\u2028/zzHide/.test(x);'],
  ['generator, a concise arrow ended by a new line', 'function* g(){ const f = () => 1\n yield /zzHide/.test(s); }'],
  ['async function, a concise arrow ended by a comma', 'async function g(){ const f = () => 1, h = await /zzHide/; }'],
];
// Module-only sources (V8's `new Function` reads scripts), and the cases Node's bundled Acorn cannot
// parse at all (`yield /re/` in a generator *method*; V8 parses them), checked by V8 instead.
const R8_MODULE = new Set(['module top-level await', 'export default regex']);
const R8_ACORN_GAP = new Set(['private generator method', 'computed generator object method', 'string-named generator method', 'async generator with a computed name']);
const R8_DIVISION = [
  ['sloppy await variable', 'var await = 4; var q = await / zzKeep / 2;'],
  ['concise non-async arrow in a script', 'function f(){ var await = 1; const g = () => await / zzKeep; }'],
  ['concise async arrow ended by a comma', 'function f(){ var await = 1; const g = async () => 1, q = await / zzKeep; }'],
  ['concise async arrow ended by a ternary colon', 'function f(){ var await = 1; const g = c ? async () => 1 : await / zzKeep; }'],
  ['concise async arrow ended by its call paren', 'function f(){ var await = 1; h(async () => 1); return await / zzKeep; }'],
  ['string key, not a method', "const o = { 'a': x / zzKeep / 2 };"],
  ['computed field', 'class A { [k] = x / zzKeep / 2; }'],
  ['private field', 'class A { #x = a / zzKeep / 2; }'],
  ['dynamic import keeps a script a script', "var await = 2; import('x'); var q = await / zzKeep;"],
  ['default property', 'const q = x.default / zzKeep / 2;'],
];

test('R-ART-25 / R-DEVX-29 / R-GAMEPLAY-16: regex after await/yield in arrow bodies, module code and any method name; export default and all line terminators', () => {
  for (const [label, src] of R8_REGEX) {
    if (!R8_MODULE.has(label)) assert.doesNotThrow(() => new Function(src), `${label}: the fixture is a valid script`);
    const { code } = scanJs(src);
    assert.equal(code.length, src.length, `${label}: length preserved`);
    assert.ok(!code.includes('zzHide'), `${label}: regex body blanked: ${JSON.stringify(code)}`);
  }
  for (const [label, src] of R8_DIVISION) {
    assert.doesNotThrow(() => new Function(src), `${label}: the fixture is a valid script`);
    assert.ok(scanJs(src).code.includes('zzKeep'), `${label}: still division`);
  }
  // A module without import/export is ambiguous; the caller can say which it is.
  assert.ok(!scanJs('const a = await /zzHide/.test(x);', { module: true }).code.includes('zzHide'), 'module: top-level await regex');
  assert.ok(scanJs('var await = 4; var q = await / zzKeep;', { module: false }).code.includes('zzKeep'), 'script: await divides');
  // The guard plants: a dead import used only in such a regex is reported.
  const plants = [
    "import { readFileSync as zzDead } from 'node:fs';\nclass P { async #m() { await /zzDead/.test('x'); } }\nexport { P };\n",
    "import { readFileSync as zzDead } from 'node:fs';\nexport const f = async () => 1 + await /zzDead/.test('x');\n",
    "import { readFileSync as zzDead } from 'node:fs';\nexport const a = await /zzDead/.test('x');\n",
    "import { readFileSync as zzDead } from 'node:fs';\nexport default /zzDead/;\n",
  ];
  for (const p of plants) assert.deepEqual(unusedImports(p), ['unused import zzDead from node:fs'], p);
});

test('R-ART-25 / R-DEVX-29 / R-GAMEPLAY-16: the round-8 cases agree with the full-parse reference', { timeout: 60000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-js-scan-r8-'));
  try {
    mkdirSync(join(dir, 'tests/support'), { recursive: true });
    copyFileSync(join(ROOT, 'tests/support/js-scan.mjs'), join(dir, 'tests/support/js-scan.mjs'));
    const all = [...R8_REGEX.filter(([label]) => !R8_ACORN_GAP.has(label)), ...R8_DIVISION];
    all.forEach(([, src], k) => writeFileSync(join(dir, `case${k}.js`), src));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['add', '.'], { cwd: dir });
    const res = spawnSync(process.execPath, [
      '--expose-internals', '--input-type=module', '-e',
      `const report = await (${referenceScanChild.toString()})(); console.log(JSON.stringify(report));`,
    ], { env: { ...process.env, JS_SCAN_ROOT: dir }, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    assert.equal(res.status, 0, `reference scan child failed: ${res.stderr || res.stdout}`);
    const report = JSON.parse(res.stdout.trim());
    assert.equal(report.error, undefined, report.error);
    assert.equal(report.files, all.length + 1, 'scanned js-scan.mjs and every case');
    assert.deepEqual(report.problems, [], `reference and scanner disagree:\n${report.problems.join('\n')}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
