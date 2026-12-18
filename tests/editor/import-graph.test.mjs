// Static import-graph check (wave 6): every tracked editor/ and js/ module's named imports
// must exist as exports of the target file, and every relative specifier must resolve to a
// real file. This catches the class a browser-only failure hides behind: a renamed export or
// a bad path that Node tests never import (editor pages are exercised in the browser, where a
// missing export is a dead page, not a red test). Dynamic template imports are checked for
// file existence only (their names are runtime values).
// Skipped by design (other lanes own them this wave): editor/shared/draft.js,
// editor/art/art-history.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SKIP = new Set(['editor/shared/draft.js', 'editor/art/art-history.js']);
const files = execFileSync('git', ['ls-files', 'editor', 'js'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(f => f.endsWith('.js') && !SKIP.has(f)).sort();

const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');
const namesOf = inner => inner.split(',').map(s => s.trim()).filter(Boolean)
  .map(s => s.replace(/^type\s+/, '')).map(s => s.split(/\s+as\s+/)[0].trim()).filter(n => /^[A-Za-z_$][\w$]*$/.test(n));

function resolveSpec(fromFile, spec) {
  if (!spec.startsWith('.')) return null; // bare specifier: not this repo's shape (flagged below)
  const base = resolve(join(ROOT, dirname(fromFile)), spec.split('?')[0]);
  for (const cand of [base, `${base}.js`, join(base, 'index.js')]) if (existsSync(cand)) return cand;
  return base; // unresolved: report the would-be path
}
const relOf = abs => relative(ROOT, abs);

const exportCache = new Map();
function exportsOf(abs, seen = new Set()) {
  if (exportCache.has(abs) && !seen.size) return exportCache.get(abs);
  const out = new Set();
  if (seen.has(abs) || !existsSync(abs)) return out;
  seen.add(abs);
  const src = readFileSync(abs, 'utf8');
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function|class)\s*\*?\s*([A-Za-z_$][\w$]*)/g)) out.add(m[1]);
  for (const m of src.matchAll(/export\s+(?:const|let|var)\s+([^;]+)/g)) {
    // every declarator in the statement: `export const A = 1, B = {..}, { c, d } = e;`
    let depth = 0;
    for (const part of m[1].split(/,(?![^[]*\])(?![^{(]*\})/)) {
      const t = part.trim().replace(/^\{([^}]*)\}.*$/s, '$1');
      for (const seg of t.split(',')) { const n = /^([A-Za-z_$][\w$]*)/.exec(seg.trim()); if (n) out.add(n[1]); }
    }
  }
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
      const as = part.split(/\s+as\s+/);
      out.add((as[1] || as[0]).trim().replace(/^type\s+/, ''));
    }
  }
  for (const m of src.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) {
    const target = resolveSpec(relOf(abs), m[1]);
    if (target) for (const n of exportsOf(target, seen)) out.add(n);
  }
  if (!seen.size) exportCache.set(abs, out);
  return out;
}

test('import graph: every named import in editor/ and js/ exists as an export of its target', () => {
  const bad = [];
  for (const file of files) {
    const src = srcOf(file);
    const checkImport = (inner, spec, kind) => {
      if (!spec.startsWith('.')) { bad.push(`${file}: bare specifier '${spec}' (${kind}) — this repo has no packages`); return; }
      const target = resolveSpec(file, spec);
      if (!existsSync(target)) { bad.push(`${file}: ${kind} '${spec}' does not resolve (${relOf(target)})`); return; }
      if (inner === null) return;
      const have = exportsOf(target);
      for (const name of namesOf(inner)) if (!have.has(name)) bad.push(`${file}: imports { ${name} } from '${spec}' but ${relOf(target)} does not export it`);
    };
    for (const m of src.matchAll(/^[ \t]*import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/gm)) checkImport(m[1], m[2], 'import');
    for (const m of src.matchAll(/^[ \t]*export\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/gm)) checkImport(m[1], m[2], 're-export');
    for (const m of src.matchAll(/^[ \t]*import\s*['"]([^'"]+)['"]/gm)) checkImport(null, m[1], 'side-effect import');
    for (const m of src.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) checkImport(null, m[1], 'dynamic import');
    for (const m of src.matchAll(/\bimport\s*\(\s*`([^`]+)`\s*\)/g)) {
      if (m[1].includes('${')) continue; // runtime-composed path (loadData cache-busting): existence is the loader's job
      checkImport(null, m[1], 'dynamic import');
    }
  }
  assert.deepEqual(bad.sort(), [], `broken imports:\n${bad.sort().join('\n')}`);
});
