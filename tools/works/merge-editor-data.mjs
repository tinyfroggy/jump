// Add someone's editor work to the editor data in this copy, without a browser: the same safe merge
// as Room editor › Import › "Add it to my work" (editor/shared/merge.js), for agents and for git conflicts.
//
//   node tools/works/merge-editor-data.mjs <work>                  add <work> on top of this copy's data
//   node tools/works/merge-editor-data.mjs <work> --prefer-added   rooms changed on both sides: take <work>'s
//   node tools/works/merge-editor-data.mjs <work> --dry-run        only report what would happen
//
// <work> is any of: a custom-data.js (for example `git show my-branch:js/works/custom-data.js > ../mine.js`),
// a my-work.json from Documents\JUMP-work, an editor export (jump-editor-data.json), or a shared
// map (.jump-map.json, unwrapped as Home unwraps it). Anything else is refused, nothing written.
//
// The data already in js/works/custom-data.js is the base and is never lost. New things from <work>
// are added. A clashing drawing name, enemy digit or new room id from <work> is renamed, and
// everything that refers to it follows. A room changed on both sides keeps the base version unless
// --prefer-added (listed either way). Then tools/works/author-works.mjs checks the result in a
// throwaway copy (PER-6: the live files are never written before the check passes, and never
// truncated in place). On success both files are swapped in by rename with the same generation
// stamp tools/serve.mjs writes; on any failure nothing is changed and the exit code is 1.
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { guardCli, plainMessage } from './cli.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
// The plain-line guard is registered BEFORE the editor/game modules load
// (D6-13): static imports resolve before any handler can run, so a missing
// depended-on file (custom-data.js, reached through custom.js) used to die
// with a full Node stack trace naming absolute paths.
guardCli('merge-editor-data', ROOT);
let mergeWork, parseShareFile, validateShareData, RECTS, duplicateJsonKeys;
try {
  ({ mergeWork } = await import('../../editor/shared/merge.js'));
  ({ parseShareFile, validateShareData } = await import('../../editor/shared/share.js'));
  ({ duplicateJsonKeys } = await import('../../editor/shared/json-keys.js'));
  ({ RECTS } = await import('../../js/works/world/layout.js'));
} catch (e) {
  console.error(`merge-editor-data: ${plainMessage(e, ROOT)}`);
  process.exit(1);
}
const DATA = join(ROOT, 'js/works/custom-data.js'), MAPS = join(ROOT, 'js/works/room-maps.js');
// The exact layout tools/serve.mjs writes, so the editors and this tool produce identical files.
const HEAD = '// The developer editors\' data (editor/). Written by the dev server (tools/serve.mjs, POST /__dev/custom)\n' +
  '// as plain JSON after `export default`; edit with the editors, not by hand. Empty = the shipped game.\n';
const KEYS = ['version', 'rooms', 'overrides', 'doors', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];

const args = process.argv.slice(2);
// Unknown flags are refused before anything is read or written (D5-11): a
// typo'd --dryrun used to merge for real.
const KNOWN_FLAGS = new Set(['--prefer-added', '--dry-run', '--help']);
for (const a of args) if (a.startsWith('--') && !KNOWN_FLAGS.has(a)) {
  console.error(`merge-editor-data: unknown option "${a}" (try --help)`);
  process.exit(2);
}
const positional = args.filter(a => !a.startsWith('--'));
// One work file only (E6-2, D6-3): a second positional used to be silently ignored, so a
// merge could appear to accept both files while adding only the first.
if (positional.length > 1) {
  console.error(`merge-editor-data: unexpected argument "${positional[1]}" (only one work file can be added at a time; run it once per file. Usage: merge-editor-data <work> [--prefer-added] [--dry-run])`);
  process.exit(2);
}
const file = positional[0];
if (!file || args.includes('--help')) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
  process.exit(file ? 0 : 2);
}
const parse = text => {
  const t = String(text).replace(/^\uFEFF/, '').trim();
  if (t.startsWith('{')) return JSON.parse(t);
  const at = t.indexOf('export default');
  if (at < 0) throw new Error('neither JSON nor a custom-data.js');
  return JSON.parse(t.slice(t.indexOf('{', at), t.lastIndexOf('}') + 1));
};
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

// The added work must actually be editor work. A shared-map file (.jump-map.json) is unwrapped
// exactly as Home unwraps it; anything else goes through the same structural checks, so
// unrelated JSON, wrong-typed sections and "__proto__" ids are refused (exit 2, nothing
// written) instead of merging nothing while reporting success.
const readAdded = text => {
  const body = String(text).replace(/^\uFEFF/, '');
  // PER-12 as in the editors and the dev server: a repeated key would silently lose work.
  const jsonText = body.trimStart().startsWith('{') ? body : body.slice(body.indexOf('{'));
  const dupes = jsonText.length ? duplicateJsonKeys(jsonText) : [];
  if (dupes.length) throw new Error(dupes.join('\n'));
  // The shipped rooms and this copy's own rooms are known here, so doors, overrides and art
  // layers naming rooms that are neither are refused up front (E3-11), not at save time.
  const shippedTrue = Object.keys(RECTS).filter(id => !(base.rooms || {})[id]);
  // What this copy already has (E6-1): added work may place this copy's own enemies or add
  // rooms to a separate map this copy already started, exactly as the browser imports in
  // the Room and Home editors allow. The merged result is checked by the author tool below.
  const knownFoes = Object.keys(base.foes || {});
  const knownWorldStarts = Object.values(base.rooms || {}).filter(r => r && r.start === true && typeof r.world === 'string' && r.world !== 'main').map(r => r.world);
  const knownOpts = { shippedRooms: shippedTrue, knownRooms: [...shippedTrue, ...Object.keys(base.rooms || {})], knownSprites: Object.keys(base.sprites || {}), knownBlocks: Object.keys(base.blocks || {}), knownFoes, knownWorldStarts };
  const knownCheck = candidate => {
    const errs = validateShareData(candidate, knownOpts);
    if (errs.length) throw new Error(errs.join('\n'));
  };
  // A shared-map wrapper is validated with the same known context (E6-1 sibling): without
  // it parseShareFile itself would refuse a valid wrapped file before knownCheck sees it.
  const shared = parseShareFile(body, knownOpts);
  if (shared.ok) { knownCheck(shared.data); return shared.data; }
  let parsed;
  try { parsed = parse(body); } catch (e) { throw new Error(e.message); }
  const wrapper = isObj(parsed) && (parsed.kind !== undefined || parsed.format !== undefined || 'data' in parsed || 'header' in parsed);
  if (wrapper) throw new Error(shared.errors.join('\n'));
  const hasSection = isObj(parsed) && (KEYS.slice(1).some(k => k in parsed));
  if (!hasSection) throw new Error('that is not editor data: it has no rooms, drawings, enemies, blocks or doors to add');
  if (parsed.version !== undefined && parsed.version !== 1) throw new Error(shared.errors[0] || 'that file version is broken');
  const errors = validateShareData(parsed, { knownBlocks: Object.keys(base.blocks || {}), knownFoes, knownWorldStarts });
  if (errors.length) throw new Error(errors.join('\n'));
  // Sections present but holding nothing ({"rooms":{}}) add no work: refuse them plainly
  // instead of reporting a successful empty merge (E3-11), as parseShareFile does.
  const count = KEYS.slice(1).reduce((n, k) => n + (k === 'doors' ? (Array.isArray(parsed[k]) ? parsed[k].length : 0) : (isObj(parsed[k]) ? Object.keys(parsed[k]).length : 0)), 0);
  if (!count) throw new Error('that file holds no editor work (no rooms, drawings, enemies or blocks), so nothing was added');
  knownCheck(parsed);
  return parsed;
};

const beforeData = readFileSync(DATA, 'utf8'), beforeMaps = readFileSync(MAPS, 'utf8');
const base = parse(beforeData);
let added;
try { added = readAdded(readFileSync(file, 'utf8')); } catch (e) { console.error(`Cannot read ${file}: ${e.message}`); process.exit(2); }

const shippedOf = b => Object.keys(RECTS).filter(id => !((b && b.rooms) || {})[id]);
let m;
try { m = mergeWork(base, added, { shipped: shippedOf(base), takeTheirs: args.includes('--prefer-added') }); }
catch (e) { console.error(`That work could not be added: ${e.message}. Nothing was changed.`); process.exit(2); }
if (args.includes('--dry-run')) {
  for (const n of m.notes) console.log(`- ${n}`);
  if (m.conflicts.length) console.log(`Rooms changed on both sides (${args.includes('--prefer-added') ? 'took the added work' : 'kept the base'}): ${m.conflicts.join(', ')}`);
  console.log('Dry run: nothing written.');
  process.exit(0);
}

// PER-6: validate (and generate the maps) in a throwaway copy first, as the dev server
// does, so a failing merge — or a crash during the author run — never leaves half-written
// live files behind. Only a passing candidate is swapped in, by two renames carrying the
// server's generation stamp (on failure of the second, both files are put back).
// V1-PER-3: a live dev server in this copy may save while validation runs (seconds). The
// data file is re-read immediately before the renames; if it changed since the merge
// base, the merge is recomputed over the freshest data and validated again (up to 3
// tries), so neither writer's acknowledged work is ever clobbered by the other's renames.
const validateInCopy = text => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-merge-'));
  try {
    // A dev server saving beside this merge keeps a short-lived `.tmp` file in js/works; copying
    // one that is renamed away mid-copy would fail the merge with ENOENT.
    const notTmp = path => !path.endsWith('.tmp');
    cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true, filter: notTmp });
    cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true, filter: notTmp });
    writeFileSync(join(dir, 'js/works/custom-data.js'), text);
    // --strict: quality warnings (unsealed gates, boxed foes, over-cap health…) are
    // refusals on this sharing path, with the plain messages on stderr (LEAD-2).
    execFileSync(process.execPath, [join(dir, 'tools/works/author-works.mjs'), '--strict'], { cwd: dir, stdio: ['ignore', 'ignore', 'pipe'] });
    return readFileSync(join(dir, 'js/works/room-maps.js'), 'utf8');
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
const putAtomic = (file, content) => {
  const tmp = `${file}.${process.pid}-${randomUUID()}.tmp`;
  try { writeFileSync(tmp, content); renameSync(tmp, file); }
  catch (e) { try { rmSync(tmp, { force: true }); } catch { /* best effort */ } throw e; }
};
let baseText = beforeData, mapsBaseline = beforeMaps, finalM = m, written = false;
for (let attempt = 0; attempt < 3 && !written; attempt++) {
  const baseNow = parse(baseText);
  try { finalM = mergeWork(baseNow, added, { shipped: shippedOf(baseNow), takeTheirs: args.includes('--prefer-added') }); }
  catch (e) { console.error(`That work could not be added: ${e.message}. Nothing was changed.`); process.exit(2); }
  const full = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
  for (const k of KEYS) if (k in finalM.data) full[k] = finalM.data[k];
  const text = `${HEAD}export default ${JSON.stringify(full, null, 1)};\n`;
  let mapsText;
  try { mapsText = validateInCopy(text); }
  catch (e) {
    console.error(String(e.stderr || e.message).trim());
    console.error('The combined work does not pass the checks, so nothing was changed.');
    process.exit(1);
  }
  const nowText = readFileSync(DATA, 'utf8');
  if (nowText !== baseText) {
    if (attempt === 2) {
      console.error('The editors saved while I was checking, more than once, so nothing was written and no work was lost. Run me again to add your work on top of the newest data.');
      process.exit(1);
    }
    baseText = nowText;
    mapsBaseline = readFileSync(MAPS, 'utf8');
    continue;
  }
  const gen = randomUUID();
  const stamp = t => `${String(t).replace(/\n*$/, '\n')}// jump-generation: ${gen}\n`;
  try {
    putAtomic(DATA, stamp(text));
    putAtomic(MAPS, stamp(mapsText));
    written = true;
  } catch (e) {
    try { putAtomic(DATA, baseText); } catch { /* best effort */ }
    try { putAtomic(MAPS, mapsBaseline); } catch { /* best effort */ }
    console.error(`The merged work could not be written (${e.message}), so the files were put back as they were.`);
    process.exit(1);
  }
}
for (const n of finalM.notes) console.log(`- ${n}`);
if (finalM.conflicts.length) console.log(`Rooms changed on both sides (${args.includes('--prefer-added') ? 'took the added work' : 'kept the base'}): ${finalM.conflicts.join(', ')}`);
console.log('Merged and checked: js/works/custom-data.js and js/works/room-maps.js are updated. Commit both together.');
