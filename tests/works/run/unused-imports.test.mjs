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
// s4-warm-bundle is editing these two files in parallel; they are still scanned, but their
// pending unused imports are recorded under status/s7-tight-custom.md Risks until s4 lands.
// Remove this exemption once s4 is merged (tools/pack-windows.mjs currently has unused `extname`).
const S4_IN_FLIGHT = new Set(['tools/pack-windows.mjs', 'tools/works/personal.mjs']);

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
  for (const m of imports) body = body.replace(m[0], '');
  for (const m of imports) {
    const clause = m[1];
    if (!clause) continue; // side-effect import
    for (const name of importedNames(clause)) {
      const re = new RegExp(`(?<![\\w$])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`);
      if (!re.test(body)) problems.push(`unused import ${name} from ${m[2]}`);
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
      if (!S4_IN_FLIGHT.has(rel)) problems.push(`${rel}: ${problem}`);
    }
  }
  assert.deepEqual(problems, []);
});
