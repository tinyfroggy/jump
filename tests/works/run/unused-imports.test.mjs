// R-DEVX-4 + R-DEVX-8 + NEW-s6-1: after the run.js / render.js splits, the round-1 pose
// extraction and editor/tool cleanups, unused named imports were left behind. Guard every
// hand-written js, editor and tools module so a dead binding cannot creep back in anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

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

// R-ANIM-12 / R-ART-12 / R-DEVX-15: before looking for identifier uses, blank out comments and the
// contents of string, template and regex literals with a small JS scanner. A mention such as
// `// readFileSync` or `'readFileSync'` is not a use; a template expression `${name}` is real code
// and stays. This keeps the guard from passing an unused import just because a doc comment or a
// regex literal names it.
// A regex can follow a control-flow `)` (`if (x) /re/.test(y)`) or a statement block `}` (`{} /re/`),
// while a normal call `)` or object literal `}` leaves a value for division (`foo() / 2`). Track the
// kind of each parenthesis and brace so both cases are told apart.
function stripCode(source) {
  let out = '';
  let i = 0;
  const space = ch => (ch === '\n' ? '\n' : ' ');
  const CONTROL_KEYWORDS = /^(if|while|for|with|switch|catch)$/;
  const REGEX_WORDS = /^(return|throw|case|delete|void|typeof|instanceof|in|of|new|yield|await|else|do)$/;
  const BLOCK_PREFIX_WORDS = /^(else|do|try|finally|catch)$/;
  function scan(stopAtBrace) {
    let brace = 0;
    let last = ''; // '', 'value', 'op', 'word'
    let lastWord = '';
    let lastPunct = ''; // last punctuation/operator token, for brace classification
    let pendingControl = false; // the last word was if/while/for/with/switch/catch
    const parens = []; // true when this '(' opens a control-flow condition
    const braces = []; // 'block' or 'expr' for each open '{'
    const regexOk = () => last === '' || last === 'op' ||
      (last === 'word' && REGEX_WORDS.test(lastWord));
    while (i < source.length) {
      const c = source[i], c2 = source[i + 1];
      if (stopAtBrace && c === '}' && brace === 0) { i++; return; }
      if (c === '/' && c2 === '/') {
        while (i < source.length && source[i] !== '\n') { out += ' '; i++; }
        continue;
      }
      if (c === '/' && c2 === '*') {
        out += '  '; i += 2;
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) { out += space(source[i]); i++; }
        if (i < source.length) { out += '  '; i += 2; }
        continue;
      }
      if (c === "'" || c === '"') {
        const q = c; out += ' '; i++;
        while (i < source.length) {
          if (source[i] === '\\') { out += '  '; i += 2; continue; }
          if (source[i] === q) { out += ' '; i++; break; }
          out += space(source[i]); i++;
        }
        last = 'value'; lastWord = ''; lastPunct = '';
        continue;
      }
      if (c === '`') {
        out += ' '; i++;
        while (i < source.length) {
          if (source[i] === '\\') { out += '  '; i += 2; continue; }
          if (source[i] === '`') { out += ' '; i++; break; }
          if (source[i] === '$' && source[i + 1] === '{') { out += '  '; i += 2; scan(true); out += ' '; continue; }
          out += space(source[i]); i++;
        }
        last = 'value'; lastWord = ''; lastPunct = '';
        continue;
      }
      if (c === '/' && regexOk()) {
        out += ' '; i++;
        let inClass = false;
        while (i < source.length) {
          const r = source[i];
          if (r === '\\') { out += '  '; i += 2; continue; }
          if (r === '[') inClass = true;
          else if (r === ']') inClass = false;
          else if (r === '/' && !inClass) { out += ' '; i++; break; }
          else if (r === '\n') break;
          out += space(r); i++;
        }
        while (i < source.length && /[a-z]/i.test(source[i])) { out += space(source[i]); i++; }
        last = 'value'; lastWord = ''; lastPunct = '';
        continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        let w = '';
        while (i < source.length && /[\w$]/.test(source[i])) { w += source[i]; out += source[i]; i++; }
        // A keyword after `.` is a property name, not a control statement.
        pendingControl = lastPunct !== '.' && CONTROL_KEYWORDS.test(w);
        last = 'word'; lastWord = w; lastPunct = '';
        continue;
      }
      if (/[0-9]/.test(c)) {
        while (i < source.length && /[\w.]/.test(source[i])) { out += source[i]; i++; }
        last = 'value'; lastWord = ''; lastPunct = '';
        continue;
      }
      if ((c === '+' || c === '-') && c2 === c) {
        // Postfix ++/-- still leaves a value before a following `/`, so it is not a regex start.
        out += c + c2; i += 2;
        last = (last === 'value' || last === 'word') ? 'value' : 'op'; lastWord = ''; lastPunct = c + c2;
        continue;
      }
      if (c === '=' && c2 === '>') {
        out += '=>'; i += 2;
        last = 'op'; lastWord = ''; lastPunct = '=>';
        continue;
      }
      if (c === '(') {
        parens.push(pendingControl);
        pendingControl = false;
        out += c; i++;
        last = 'op'; lastWord = ''; lastPunct = '(';
        continue;
      }
      if (c === ')') {
        const control = parens.length ? parens.pop() : false;
        out += c; i++;
        // After an if/while/for condition a `/` starts a regex statement; after a call it divides.
        last = control ? 'op' : 'value'; lastWord = ''; lastPunct = ')';
        continue;
      }
      if (c === '{') {
        brace++;
        const block = last === '' ||
          lastPunct === ';' || lastPunct === '{' || lastPunct === '}' || lastPunct === ')' || lastPunct === '=>' ||
          (last === 'word' && BLOCK_PREFIX_WORDS.test(lastWord));
        braces.push(block ? 'block' : 'expr');
        pendingControl = false;
        out += c; i++;
        last = 'op'; lastWord = ''; lastPunct = '{';
        continue;
      }
      if (c === '}') {
        brace--;
        const kind = braces.length ? braces.pop() : 'block';
        out += c; i++;
        // A closed statement block can be followed by a regex; an object literal is a value.
        last = kind === 'block' ? 'op' : 'value'; lastWord = ''; lastPunct = '}';
        continue;
      }
      if (/\s/.test(c)) { out += c; i++; continue; }
      out += c; i++;
      last = /[)\]]/.test(c) ? 'value' : 'op'; lastWord = '';
      lastPunct = c;
    }
  }
  scan(false);
  return out;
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
  assert.deepEqual(unusedImports("import { y } from './x.js';\nconst q = 4 / 2; export const z = y + q;\n"), []);
  assert.deepEqual(unusedImports("import { y } from './x.js';\nfunction foo() { return 4; }\nconst q = foo() / 2; export const z = y + q;\n"), []);
});
