import { createServer } from 'node:http';
import { constants, existsSync, rmSync } from 'node:fs';
import { cp, lstat, mkdtemp, readFile, readlink, realpath, writeFile, mkdir, rename, copyFile, readdir, stat, unlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRAWING_NAME_RE, RENAME_LOG_NAME, aliasLogJson, composeRenames, continuedNames, nextAliasHistory, parseAliasLog, resolvedAliases, sameAliasHistory } from './works/rename-log.mjs';
import { checkSave, createGens, currentGens, gensAfterSave, gensJson, parseGens, syncGens } from './works/name-gens.mjs';
import { WORK_SECTIONS, advanceRecovered, authorUnfinished, changedEntries, entryName, setAsideClashes, unseenChanges, unseenRemedy } from './works/work-keeping.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// An invalid PORT is one plain line and an exit, never a stack trace (and never a silent
// fall-back to 8080, which would serve the game on a port the player did not ask for).
function envPort() {
  const raw = process.env.PORT;
  if (raw == null || raw === '') return 8080;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    console.error(`Invalid PORT "${raw}": expected a whole number from 1 to 65535 (for example PORT=8080).`);
    process.exit(1);
  }
  return n;
}
const PORT = envPort();
const HOST = process.env.HOST || '127.0.0.1';
const ROOT_REAL = await realpath(ROOT).catch(() => ROOT);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const ROOT_PREFIX = ROOT.endsWith(sep) ? ROOT : ROOT + sep;
// Throws URIError on malformed percent-encoding (the request handler answers 400); returns
// null for paths outside ROOT and for dot-paths (.git/…, .agents/…), which are never served.
function resolvePath(url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  // A decoded NUL (%00) can never name a file: refuse it as the malformed
  // encoding it is (400) instead of letting fs calls answer ERR_INVALID_ARG_VALUE (500, D6-4).
  if (pathname.includes('\0')) throw new URIError('path contains a NUL byte');
  const file = normalize(join(ROOT, pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  if (!file.startsWith(ROOT_PREFIX)) return null;
  if (file.slice(ROOT_PREFIX.length).split(sep).some(s => s.startsWith('.'))) return null;
  return file;
}
// The lexical check above is not enough: a symlink planted inside the game folder must not
// serve files outside ROOT (or inside a dot folder such as .git). Resolve the real path and
// re-check containment and dot-segments on it. A missing file keeps the lexical path, so the
// read below still answers 404 (or the folder redirect) exactly as before.
async function servedFile(file) {
  let real;
  try { real = await realpath(file); } catch {
    // Missing file, broken link or loop: containment is decided by the
    // nearest existing ancestor (and by a symlink's own target when the file
    // itself is a link), so a link to an outside directory is 403 even when
    // the requested index.html inside it does not exist, while a broken link
    // to a missing inside file stays a plain 404 (D5-16).
    try {
      const lst = await lstat(file).catch(() => null);
      if (lst?.isSymbolicLink()) {
        const target = resolve(dirname(file), await readlink(file));
        let treal;
        try { treal = await realpath(target); } catch { treal = target; }
        const trel = relative(ROOT_REAL, treal);
        if (!trel || trel === '..' || trel.startsWith('..' + sep) || isAbsolute(trel)) return null;
        if (trel.split(sep).some(s => s.startsWith('.'))) return null;
        return file;
      }
    } catch { /* fall through to the ancestor walk */ }
    let dir = dirname(file);
    for (;;) {
      try {
        const rdir = await realpath(dir);
        const rel = relative(ROOT_REAL, rdir);
        if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return null;
        if (rel && rel.split(sep).some(s => s.startsWith('.'))) return null;
        return file;
      } catch {
        const parent = dirname(dir);
        if (parent === dir) return file;
        dir = parent;
      }
    }
  }
  const rel = relative(ROOT_REAL, real);
  if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return null;
  if (rel.split(sep).some(s => s.startsWith('.'))) return null;
  // Non-regular files (FIFO, device, socket) are never read: readFile on a
  // FIFO blocks until a writer appears, pinning the connection (D5-16).
  try { const st = await stat(real); if (!st.isFile() && !st.isDirectory()) return null; } catch { return file; }
  return real;
}
// An error safe to show in the browser: no absolute path of this copy, no stack frames.
function cleanLines(text) {
  const lines = String(text).split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s+(at\s|\^+)/.test(l)) continue; // stack frames and carets
    const t = l.trim();
    // A pure location line (Node's `file://…:line:col` header over a syntax
    // error): drop it, plus the source line and caret under it when they
    // follow. Every other line is kept with its paths redacted (D5-7) —
    // dropping any line that merely mentions this checkout (and the two
    // after it) silently swallowed real author errors, once all of them.
    if (!/\s/.test(t) && /:\d+(?::\d+)?$/.test(t) && (t.startsWith('file://') || t.startsWith('/'))) {
      if (/^\s*\^+\s*$/.test(lines[i + 1] || '')) i += 1;
      else if (/^\s*\^+\s*$/.test(lines[i + 2] || '')) i += 2;
      continue;
    }
    // The throwaway validation copy (tmpdir()/jump-custom-…, authorInCopy below)
    // is not this checkout, but naming it leaks the editor user's temp folder
    // (on Windows: their profile path) into the browser error (D4-10).
    // WORK is replaced whole by a token (D5-7): hollowing it out turned
    // `<work>/backups` into a misleading absolute-looking `/backups`.
    let c = l;
    if (WORK) c = c.split(`file://${WORK}`).join('JUMP_WORK').split(WORK).join('JUMP_WORK');
    c = c.split(`file://${ROOT_PREFIX}`).join('').split(ROOT_PREFIX).join('').split(ROOT).join('')
      .replace(/[^\s"']*jump-custom-[A-Za-z0-9]+/g, '');
    if (c.trim() && !/^\d+ errors$/.test(c.trim()) && !/^Node\.js v/.test(c.trim())) out.push(c);
  }
  return out;
}
const publicError = e => cleanLines((e && e.message) || String(e)).join('\n') || 'internal error';

// --- developer editors (editor/) -----------------------------------------------------------------
// POST /__dev/custom { data, check }: writes js/works/custom-data.js and runs the map author tool
// (tools/works/author-works.mjs, which validates and regenerates js/works/room-maps.js). The
// candidate is validated in a throwaway copy first and swapped in atomically on success (see
// saveCustom), so a failed check changes nothing — not even while it runs. Loopback only, same
// origin only (a web page elsewhere cannot write here), one request at a time.
const CUSTOM_FILE = join(ROOT, 'js/works/custom-data.js');
const CUSTOM_KEYS = ['version', 'rooms', 'overrides', 'doors', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];
const HEAD = '// The developer editors\' data (editor/). Written by the dev server (tools/serve.mjs, POST /__dev/custom)\n' +
  '// as plain JSON after `export default`; edit with the editors, not by hand. Empty = the shipped game.\n';
let busy = Promise.resolve();
const dataFile = d => `${HEAD}export default ${JSON.stringify(d, null, 1)};\n`;
const parseData = text => JSON.parse(text.slice(text.indexOf('{', text.indexOf('export default')), text.lastIndexOf('}') + 1));
const MAPS_FILE = join(ROOT, 'js/works/room-maps.js');

// A failed check changes nothing — including while it runs. Candidate data is validated in a
// throwaway copy of js/ + tools/ (the author tool reads js/works/custom-data.js from its own
// tree), so the served file is the previous, known-good data for the whole validation window,
// and is only swapped for the validated candidate (with the maps the author generated from
// it) by atomic renames on success. A check-mode save touches no served file at all.
async function putFileAtomic(file, text) {
  const tmp = join(dirname(file), `.${basename(file)}.${process.pid}-${randomUUID()}.tmp`);
  try {
    await writeFile(tmp, text);
    await rename(tmp, file);
  } catch (e) { await unlink(tmp).catch(() => {}); throw e; }
}
// One persistent validation sandbox per server process: every save is serialized by `busy`
// below, so js/ + tools/ is copied once instead of on each save. Under heavy disk load the
// repeated full-tree copies made a single save take longer than the editor's HTTP timeout
// (R-ART-obs6 / R-DEVX-24). Only custom-data.js is rewritten per save; author-works.mjs
// regenerates room-maps.js itself and its result is read back only when it succeeds.
// The sandbox must validate against the code as it is NOW: a contributor may switch branch, pull,
// or add a room/enemy in js/ while the server keeps running. Each save compares a cheap stamp of
// js/ + tools/ (path, size, mtime of every file) with the one the sandbox was copied from and
// copies the tree afresh when anything changed. The editor data files this server writes itself
// (custom-data.js, room-maps.js, the local rename history) are left out of the stamp: they are
// rewritten on every save and the sandbox gets custom-data.js from the save itself.
let authorSandboxDir = null;
let authorSandboxReady = null;
let authorSandboxStamp = null;
// An atomic save (ours, or tools/works/merge-editor-data.mjs running beside the server) keeps a
// short-lived `.tmp` file next to its target until the rename. A tree copy that lists it and then
// finds it gone fails with ENOENT, so the copy and the change stamp leave `.tmp` files out. The
// copy is its own walk, not cp's `filter` option: a filter takes cp off its native path and made
// this copy many times slower, up to seconds on a busy machine.
const isTmp = name => name.endsWith('.tmp');
async function copyTree(from, to) {
  await mkdir(to, { recursive: true });
  const entries = (await readdir(from, { withFileTypes: true })).filter(e => !isTmp(e.name));
  await Promise.all(entries.map(e => {
    const src = join(from, e.name), dst = join(to, e.name);
    if (e.isDirectory()) return copyTree(src, dst);
    return e.isFile() ? copyFile(src, dst) : cp(src, dst, { recursive: true });
  }));
}
const STAMP_SKIP = new Set(['js/works/custom-data.js', 'js/works/room-maps.js']);
async function sourceStamp() {
  const parts = [];
  const walk = async rel => {
    let entries;
    try { entries = await readdir(join(ROOT, rel), { withFileTypes: true }); } catch { parts.push(`${rel}\0missing`); return; }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const ent of entries) {
      const r = `${rel}/${ent.name}`;
      if (ent.isDirectory()) { await walk(r); continue; }
      if (STAMP_SKIP.has(r) || /^js\/works\/\.custom-data/.test(r) || isTmp(r)) continue;
      try { const st = await lstat(join(ROOT, r)); parts.push(`${r}\0${st.size}\0${st.mtimeMs}`); } catch { parts.push(`${r}\0gone`); }
    }
  };
  await walk('js');
  await walk('tools');
  return parts.join('\n');
}
// R-ART-21: the map author children running in the sandbox are killed before it is removed, so a
// signal during a save never leaves an orphaned author-works.mjs running in a deleted folder.
const authorChildren = new Set();
function cleanAuthorSandbox() {
  for (const c of authorChildren) { try { c.kill('SIGKILL'); } catch { /* already gone */ } }
  authorChildren.clear();
  const dir = authorSandboxDir;
  authorSandboxDir = null;
  authorSandboxReady = null;
  authorSandboxStamp = null;
  if (dir) rmSync(dir, { recursive: true, force: true });
}
process.on('exit', () => { try { cleanAuthorSandbox(); } catch { /* best effort */ } });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    try { cleanAuthorSandbox(); } catch { /* best effort */ }
    process.removeAllListeners(sig);
    try { process.kill(process.pid, sig); } catch { process.exit(1); }
  });
}
function authorSandbox(stamp) {
  if (authorSandboxReady && authorSandboxStamp !== stamp) cleanAuthorSandbox(); // the code changed
  if (!authorSandboxReady) {
    authorSandboxStamp = stamp;
    const ready = (async () => {
      const dir = await mkdtemp(join(tmpdir(), 'jump-custom-'));
      authorSandboxDir = dir;
      try {
        await copyTree(join(ROOT, 'js'), join(dir, 'js'));
        await copyTree(join(ROOT, 'tools'), join(dir, 'tools'));
        return dir;
      } catch (e) {
        rmSync(dir, { recursive: true, force: true });
        if (authorSandboxDir === dir) authorSandboxDir = null;
        throw e;
      }
    })();
    authorSandboxReady = ready;
    ready.catch(() => { if (authorSandboxReady === ready) { authorSandboxReady = null; authorSandboxStamp = null; } });
  }
  return authorSandboxReady;
}
// The map builder is only stopped when it hangs: on a busy computer one run can take over a
// minute. The reason goes to the editor, which otherwise gets a refusal with nothing in it.
// The builder's own playability child caps at 120 s and stops itself when the builder
// vanishes (tools/works/share-rules-run.mjs), so this stop never orphans a simulation
// (V7-persistence-5).
const AUTHOR_TIMEOUT_MS = 150000;
async function authorInCopy(text, check) {
  const dir = await authorSandbox(await sourceStamp());
  await writeFile(join(dir, 'js/works/custom-data.js'), text);
  const r = await new Promise(done => {
    const c = execFile(process.execPath, ['tools/works/author-works.mjs', ...(check ? ['--check'] : [])],
      { cwd: dir, timeout: AUTHOR_TIMEOUT_MS }, (err, stdout, stderr) => {
        authorChildren.delete(c);
        const errors = cleanLines(stderr);
        // The time limit ends it with SIGTERM; our own cleanup uses SIGKILL.
        if (err?.killed && err.signal === 'SIGTERM') errors.push(`The map builder was stopped after ${AUTHOR_TIMEOUT_MS / 1000} s without finishing (is the computer very busy?). Nothing was saved: try again.`);
        // Quality warnings ride stdout as `warning: …` lines (LEAD-2): the build
        // succeeded, and the editors/save response show them — never a refusal.
        const outLines = String(stdout).split('\n');
        const warnings = outLines.filter(l => l.startsWith('warning: ')).map(l => l.slice('warning: '.length));
        done({ ok: !err, out: outLines.filter(l => !l.startsWith('warning: ')).join('\n'), errors, ...(warnings.length ? { warnings } : {}), ...(authorUnfinished(err, errors) ? { unfinished: true } : {}) });
      });
    authorChildren.add(c);
  });
  let maps = null;
  if (r.ok && !check) { try { maps = await readFile(join(dir, 'js/works/room-maps.js'), 'utf8'); } catch { /* handled below */ } }
  return { ...r, maps };
}
// The atomic three-way merge for POST /__dev/custom { sections, base, check } (R-ART-2): read the
// saved data and merge the editor's sections against it inside the save queue, so two editors
// saving at once can never overwrite one another's entries with a stale copy. Imported on
// demand: the playable package has no editor folder and never sends this request.
let saveMergeApi = null;
async function loadSaveMerge() {
  if (!saveMergeApi) saveMergeApi = await import(new URL('../editor/shared/save-merge.js', import.meta.url).href);
  return saveMergeApi;
}
// PER-12: duplicate-key scan for save bodies (editor/shared/json-keys.js, loaded on demand
// like save-merge above: the playable package has no editor folder).
let jsonKeysApi = null;
async function loadJsonKeys() {
  if (!jsonKeysApi) jsonKeysApi = await import(new URL('../editor/shared/json-keys.js', import.meta.url).href);
  return jsonKeysApi;
}
// R-ROOMDATA-7 / R-GAMEPLAY-10 / R-ROOMDATA-11..13: renaming a drawing/block must also reach
// saves from another editor that loaded its copy before the rename, including after a dev-server
// restart and across copies sharing JUMP_WORK. The rename save carries its maps (validated below),
// and successful renames are kept in a tiny gitignored log beside the data file it describes:
// js/works/.custom-data-renames.json, or <JUMP_WORK>/.custom-data-renames.json with my-work.json.
// The stored links are flat old -> live target links, pruned whenever a target is deleted or a
// source name is reused; tools/works/rename-log.mjs holds the pure history rules.
const APP_RENAME_LOG_FILE = join(ROOT, 'js/works', RENAME_LOG_NAME);
const RENAME_ALIASES = { drawings: new Map(), blocks: new Map() };
const renameLogFile = () => WORK ? join(WORK, RENAME_LOG_NAME) : APP_RENAME_LOG_FILE;
// R-ROOMDATA-15: true while the log on disk is behind RENAME_ALIASES (a write failed). Every later
// save retries the write until it lands, instead of only when the history changes again.
let renameLogDirty = false;
// PER-3: true while the JUMP_WORK copy is behind this copy's data file (a keep failed).
// Every real save re-keeps the whole work, so the next save retries automatically.
let workDirty = false;
// R-ROOMDATA-16/-17/-18: each drawing/block name's generation (tools/works/name-gens.mjs), kept in
// the same log. The editors load these and send them back with a save; a save that touches a name
// whose drawing changed identity since is refused unless its drawing can be followed to a free name.
let NAME_GENS = createGens({});
let writtenGens = JSON.stringify(gensJson(NAME_GENS));
async function saveRenameLog(aliases) {
  const file = renameLogFile();
  await mkdir(dirname(file), { recursive: true });
  const identity = gensJson(NAME_GENS);
  await putFileAtomic(file, `${JSON.stringify({ ...aliasLogJson(aliases), identity }, null, 1)}\n`);
  writtenGens = JSON.stringify(identity);
}
// Set the history and write it; a failed write leaves the log dirty for the next save to retry.
// Returns an error message, or null when the log is current.
async function keepRenameLog(next) {
  const changed = !sameAliasHistory(next.drawings, RENAME_ALIASES.drawings) || !sameAliasHistory(next.blocks, RENAME_ALIASES.blocks)
    || JSON.stringify(gensJson(NAME_GENS)) !== writtenGens;
  RENAME_ALIASES.drawings = next.drawings;
  RENAME_ALIASES.blocks = next.blocks;
  if (!changed && !renameLogDirty) return null;
  try {
    await saveRenameLog(RENAME_ALIASES);
    renameLogDirty = false;
    return null;
  } catch (e) {
    renameLogDirty = true;
    console.error(`Could not write rename history: ${e.message}`);
    // PER-11: warnings go to the browser, so no absolute paths in them.
    return `The rename history could not be written (${publicError(e)}): it is kept in memory and written again on the next save.`;
  }
}
// keepCurrentGens (V6-persistence-2): a re-read inside this process (loading held work) must not
// throw away the generations already handed to open editors when the log holds none — starting
// again from the clock made the next save look "replaced in another editor" when nothing had
// happened. A fresh start keeps the clock restart, so a rebuilt state after a lost log never
// hands out a generation a stale editor from before the restart may hold.
async function loadRenameLog(keepCurrentGens = false) {
  let file = renameLogFile();
  // R-ART-20: an app-copy log from before JUMP_WORK kept the history beside my-work.json is
  // migrated into JUMP_WORK at once. Reading it only as a fallback left the work log absent until
  // a rename save, so a fresh copy (no app log) lost the history a stale save needs.
  let migrate = false;
  if (WORK && !existsSync(file) && existsSync(APP_RENAME_LOG_FILE)) { file = APP_RENAME_LOG_FILE; migrate = true; }
  let saved = null;
  if (existsSync(file)) {
    try { saved = JSON.parse(await readFile(file, 'utf8')); } catch { saved = null; }
  }
  let existing = null;
  try {
    const data = parseData(await readFile(CUSTOM_FILE, 'utf8'));
    existing = {
      sprites: data.sprites && typeof data.sprites === 'object' && !Array.isArray(data.sprites) ? data.sprites : {},
      blocks: data.blocks && typeof data.blocks === 'object' && !Array.isArray(data.blocks) ? data.blocks : {},
    };
  } catch { existing = null; }
  const parsed = parseAliasLog(saved, existing);
  RENAME_ALIASES.drawings = parsed.drawings;
  RENAME_ALIASES.blocks = parsed.blocks;
  // Generations from the log, brought up to the data as it is now (changed while stopped: new
  // generations). A log without them (older, lost, unreadable) starts fresh from the clock.
  const savedGens = saved && typeof saved === 'object' ? parseGens(saved.identity) : null;
  NAME_GENS = savedGens ? syncGens(savedGens, existing || {})
    : keepCurrentGens ? syncGens(NAME_GENS, existing || {}) : createGens(existing || {});
  const gensChanged = !savedGens || JSON.stringify(gensJson(NAME_GENS)) !== JSON.stringify(saved.identity);
  // R-ROOMDATA-14: links dropped on load (a target replaced while the server was stopped) are
  // written back at once, so the stale link cannot return.
  const raw = parseAliasLog(saved, null);
  const pruned = !!saved && (!sameAliasHistory(raw.drawings, parsed.drawings) || !sameAliasHistory(raw.blocks, parsed.blocks));
  if (migrate || pruned || (saved && gensChanged)) {
    await saveRenameLog(RENAME_ALIASES).catch(e => { renameLogDirty = true; console.error(`Could not write rename history: ${e.message}`); });
  }
}
function renameMapError(label, map) {
  if (map === undefined || map === null) return null;
  if (!map || typeof map !== 'object' || Array.isArray(map)) return `${label} must be an object of old name -> new name`;
  for (const [k, v] of Object.entries(map)) {
    if (!DRAWING_NAME_RE.test(k)) return `${label}: invalid old name '${k}'`;
    if (typeof v !== 'string' || !DRAWING_NAME_RE.test(v)) return `${label}: invalid new name for '${k}'`;
  }
  // R-ART-23 / R-DEVX-31 (r8): a map whose names go round in a circle (a swap through a temporary
  // name in one save) cannot be read as a history of renames: every rename in the circle was
  // dropped, and the log with it. The Art editor saves between the steps of a swap; an editor
  // page from before that change is asked to reload.
  for (const k of Object.keys(map)) {
    const seen = new Set([k]);
    let cur = map[k];
    while (cur !== k && Object.hasOwn(map, cur) && map[cur] !== cur) {
      if (seen.has(cur)) break;
      seen.add(cur);
      cur = map[cur];
    }
    if (cur === k && map[k] !== k) return `${label}: '${k}' and '${map[k]}' swap names in one save, which cannot be followed. Reload the editor and rename again (it saves between the steps of a swap).`;
  }
  return null;
}
function clientGensError(g) {
  if (!g || typeof g !== 'object' || Array.isArray(g)) return 'gens must be an object of { drawings, blocks }';
  for (const label of ['drawings', 'blocks']) {
    if (g[label] === undefined) continue;
    const m = g[label];
    if (!m || typeof m !== 'object' || Array.isArray(m)) return `gens.${label} must be an object of name -> generation`;
    for (const [k, v] of Object.entries(m)) {
      if (!DRAWING_NAME_RE.test(k)) return `gens.${label}: invalid name '${k}'`;
      if (!Number.isSafeInteger(v) || v <= 0) return `gens.${label}: invalid generation for '${k}'`;
    }
  }
  return null;
}
const plainSection = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const isPlainObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isObjBase = v => isPlainObj(v) && isPlainObj(v.foes);
// V2-PER-2: glyph -> room ids whose placements an erase-and-delete in this process erased
// (see the placer-conflict pass in mergeSaved below).
const erasedPlacements = new Map();
async function mergeSaved(sections, base, renames, renamedBlocks, { gens = null, recreated = null } = {}) {
  // V1-PER-3: remember the exact text merged against, so saveCustom can re-check it at
  // rename time (an outside writer like the merge CLI may have saved meanwhile).
  let latestText = null;
  const latest = await readFile(CUSTOM_FILE, 'utf8').then(t => { latestText = t; return parseData(t); }, () => ({}));
  const api = await loadSaveMerge();
  syncGens(NAME_GENS, latest);
  // R-ROOMDATA-14: every save through here moves the fingerprints on, so a target whose entry in
  // the file no longer matches was replaced outside the server (a checkout, a merge tool, a
  // restore): its links are dropped before any stale save could follow them to the new drawing.
  await keepRenameLog({
    drawings: nextAliasHistory(RENAME_ALIASES.drawings, null, plainSection(latest.sprites)),
    blocks: nextAliasHistory(RENAME_ALIASES.blocks, null, plainSection(latest.blocks)),
  });
  if (base == null) return { sections, conflicts: [], latest, latestText };
  // Remembered aliases let a stale save follow renames already saved (even after a restart);
  // explicit maps from the editor doing the rename are applied too, so another editor stale for
  // an older rename still follows it.
  const hasExplicit = !!((renames && Object.keys(renames).length) || (renamedBlocks && Object.keys(renamedBlocks).length));
  const sprites = latest.sprites && typeof latest.sprites === 'object' && !Array.isArray(latest.sprites) ? latest.sprites : {};
  const blocks = latest.blocks && typeof latest.blocks === 'object' && !Array.isArray(latest.blocks) ? latest.blocks : {};
  const drawAliases = resolvedAliases(RENAME_ALIASES.drawings, sprites);
  const blockAliases = resolvedAliases(RENAME_ALIASES.blocks, blocks);
  // R-ROOMDATA-16/-17/-18: an editor that sent the generations it loaded is checked name by name.
  // A touched name whose drawing changed identity since is refused, unless its drawing moved to
  // another name and the loaded name is free (then the save follows it, as the history would).
  // Its routes replace the name-only history, which cannot tell swapped or identical drawings apart.
  let identityChecked = false;
  if (gens) {
    const touched = api.touchedNames(sections, base, { renames, renamedBlocks, recreated });
    const check = checkSave(NAME_GENS, gens, touched, { sprites, blocks });
    // Deleting a drawing another editor already deleted is no conflict: nothing is lost either way.
    const refused = check.refused.filter(c => {
      const sec = c.label === 'blocks' ? 'blocks' : 'sprites';
      const mine = sections && sections[sec], had = base && base[sec];
      const deletedHere = mine && typeof mine === 'object' && !Object.hasOwn(mine, c.name) && had && typeof had === 'object' && Object.hasOwn(had, c.name);
      return !(c.why === 'deleted' && deletedHere);
    });
    if (refused.length) return { identityConflicts: refused, latest };
    identityChecked = true;
    for (const k of Object.keys(drawAliases)) delete drawAliases[k];
    for (const k of Object.keys(blockAliases)) delete blockAliases[k];
    Object.assign(drawAliases, check.routes.drawings);
    Object.assign(blockAliases, check.routes.blocks);
  }
  const hasAliases = !!(Object.keys(drawAliases).length || Object.keys(blockAliases).length);
  let optsRenames = renames, optsBlocks = renamedBlocks;
  if (!hasExplicit && hasAliases) {
    optsRenames = drawAliases;
    // An explicit block map (possibly empty) keeps tiles on a block that did not move with
    // its drawing from following the drawing rename.
    optsBlocks = blockAliases;
  } else if (hasExplicit) {
    optsRenames = composeRenames(drawAliases, renames);
    if (renamedBlocks === undefined && !Object.keys(blockAliases).length) optsBlocks = undefined;
    else optsBlocks = composeRenames(blockAliases, renamedBlocks);
  }
  // R-DEVX-26: names renamed away and then given to a new entry; a stale rename of the old entry
  // must not move the new one.
  const reused = { sprites: [...(RENAME_ALIASES.drawings.reused || [])], blocks: [...(RENAME_ALIASES.blocks.reused || [])] };
  const mergedResult = api.mergeSections(latest, sections, base, { renames: optsRenames, renamedBlocks: optsBlocks, reused, identityChecked, erasedGlyphs: [...erasedPlacements.keys()] });
  // V2-PER-2 (placer side): remember placements erased by erase-and-delete saves this
  // process has handled, so the placing editor is TOLD on its next save (an `erased`
  // conflict its conflictText renders in plain words) instead of silently adopting the
  // erased room. Stateless detection is impossible here — a rooms-only saver's base has
  // no foes section — so the glyph→rooms memory lives in this process (a restart loses
  // it; the edited-room case is still told by the plain-words gate translation in devApi).
  const roomHas = (room, g) => !!room && typeof room === 'object' &&
    ((Array.isArray(room.map) && room.map.some(r => typeof r === 'string' && r.includes(g))) || (Array.isArray(room.glyphs) && room.glyphs.includes(g)));
  const deletedHere = isObjBase(base) && isPlainObj(sections.foes)
    ? Object.keys(base.foes).filter(g => !Object.hasOwn(sections.foes, g)) : [];
  if (deletedHere.length && (Object.hasOwn(sections, 'rooms') || Object.hasOwn(sections, 'overrides'))) {
    for (const g of deletedHere) {
      const rooms = new Set(erasedPlacements.get(g) || []);
      for (const sec of ['rooms', 'overrides']) for (const [id, room] of Object.entries(isPlainObj(latest[sec]) ? latest[sec] : {})) {
        if (roomHas(room, g)) rooms.add(id);
      }
      erasedPlacements.set(g, rooms);
    }
  }
  const placerConflicts = [];
  if (erasedPlacements.size && isPlainObj(sections)) {
    for (const [g, roomIds] of erasedPlacements) {
      for (const sec of ['rooms', 'overrides']) {
        const oursSec = isPlainObj(sections[sec]) ? sections[sec] : null;
        if (!oursSec) continue;
        for (const id of roomIds) {
          const oursRoom = oursSec[id];
          const baseRoom = isPlainObj(base) && isPlainObj(base[sec]) ? base[sec][id] : undefined;
          const latestRoom = isPlainObj(latest[sec]) ? latest[sec][id] : undefined;
          if (!oursRoom || !baseRoom || !latestRoom) continue;
          if (!api.sameValue(oursRoom, baseRoom)) continue;
          if (roomHas(oursRoom, g) && roomHas(baseRoom, g) && !roomHas(latestRoom, g)) placerConflicts.push({ section: sec, key: id, kept: 'theirs', erased: g });
        }
      }
    }
  }
  const conflicts = [...(mergedResult.conflicts || []),
    ...placerConflicts.filter(c => !(mergedResult.conflicts || []).some(s => s.section === c.section && s.key === c.key))];
  return { ...mergedResult, conflicts, latest, latestText,
    applied: { renames: optsRenames || null, renamedBlocks: optsBlocks === undefined ? (optsRenames || null) : optsBlocks } };
}
// PER-6: the custom-data.js / room-maps.js pair is written by two renames, so a crash
// between them can leave a new data file with stale maps. Both files carry the same
// `jump-generation` stamp; at startup, disagreeing stamps (one present) regenerate the maps
// from the data file (repairPairIfNeeded below). A legacy pair with no stamps at all is
// left alone until the next save stamps both.
const genOf = t => { const m = /\/\/ jump-generation: ([0-9a-f-]{36})/.exec(t || ''); return m && m[1]; };
const stampPair = (t, gen) => `${String(t).replace(/\n*$/, '\n')}// jump-generation: ${gen}\n`;
async function saveCustom(full, check, expectedText = null) {
  const text = dataFile(full);
  const r = await authorInCopy(text, check);
  if (!r.ok || check) return r;
  // V1-PER-3: re-check the exact data text this save merged against, at rename time. An
  // outside writer (the merge CLI) may have saved during the author run above; renaming
  // then would silently clobber its acknowledged work. The caller retries the merge over
  // the fresh text (merged saves) or fails plainly (whole-data saves).
  if (expectedText != null) {
    const nowText = await readFile(CUSTOM_FILE, 'utf8').catch(() => null);
    if (nowText !== expectedText) {
      const e = new Error('the editor data changed while this save was being checked (another writer saved meanwhile)');
      e.code = 'STALE_PAIR';
      throw e;
    }
  }
  const beforeData = await readFile(CUSTOM_FILE, 'utf8').catch(() => null);
  const beforeMaps = await readFile(MAPS_FILE, 'utf8').catch(() => null);
  const gen = randomUUID();
  try {
    if (r.maps == null) throw new Error('the map author produced no room maps');
    await putFileAtomic(CUSTOM_FILE, stampPair(text, gen));
    await putFileAtomic(MAPS_FILE, stampPair(r.maps, gen));
  } catch (e) {
    if (beforeData != null) await putFileAtomic(CUSTOM_FILE, beforeData).catch(() => {});
    if (beforeMaps != null) await putFileAtomic(MAPS_FILE, beforeMaps).catch(() => {});
    throw e;
  }
  return r;
}
// A map file the game cannot load (cut off, or left with git conflict markers).
async function mapsUnloadable(text) {
  try {
    const m = await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);
    return !(m.MAPS && m.DOORS && m.DOOR_TABLE && m.DOOR_GEOM);
  } catch { return true; }
}
// If the pair stamps disagree (a crash between the two renames, or maps regenerated by a
// standalone author run), or the maps cannot be loaded, rebuild the maps from the data file
// inside the validation sandbox and re-stamp both. Failure is one plain log line; the server
// still starts.
async function repairPairIfNeeded() {
  let dataText, mapsText;
  try {
    dataText = await readFile(CUSTOM_FILE, 'utf8');
    mapsText = await readFile(MAPS_FILE, 'utf8');
  } catch { return; }
  const dg = genOf(dataText), mg = genOf(mapsText);
  const broken = await mapsUnloadable(mapsText);
  if (!broken && ((dg && dg === mg) || (!dg && !mg))) return;
  const gen = dg || randomUUID();
  const r = await authorInCopy(dataText, false);
  if (!r.ok || r.maps == null) {
    console.error(`Your room maps did not match your editor data and could not be rebuilt (${(r.errors || []).join('\n') || 'the map author produced no room maps'}). Saving in an editor will show the problem; nothing else was changed.`);
    return;
  }
  for (const w of r.warnings || []) console.error(w);
  // Data without a stamp (a checkout, a tool) beside maps that already are what it generates
  // is not a half-finished save: rewriting two tracked files for that would only dirty them.
  if (!dg && stampPair(r.maps, mg) === mapsText.replace(/\r\n/g, '\n')) return;
  try {
    // A checkout with no stamps at all only needs its maps back, not two changed files.
    const unstamped = !dg && !mg;
    if (!dg && !unstamped) await putFileAtomic(CUSTOM_FILE, stampPair(dataText, gen));
    await putFileAtomic(MAPS_FILE, unstamped ? r.maps : stampPair(r.maps, gen));
    console.log(`Your room maps were rebuilt from your editor data (${broken ? 'the map file was damaged' : 'they had got out of step'}).`);
  } catch (e) {
    console.error(`Your room maps could not be rebuilt (${publicError(e)}). Saving in an editor will show the problem; nothing else was changed.`);
  }
}

// --- your work outside this copy (JUMP_WORK) ------------------------------------------------------
// With JUMP_WORK=<folder> (START-EDITOR.bat in a shared build sets it), what you make in the editors
// is also kept in <folder>/my-work.json, as the difference from the data this copy came with: your new
// and changed things, and the names of shipped things you removed. A newer copy of the game started
// with the same JUMP_WORK takes your work back in on start, on top of its own data. Older my-work.json
// files are kept in <folder>/backups (one every 10 minutes at most, the newest 30).
let WORK = process.env.JUMP_WORK ? resolve(process.env.JUMP_WORK) : null;
let WORK_FILE = WORK && join(WORK, 'my-work.json');
const SHIPPED_FILE = join(ROOT, 'js/works/custom-data.shipped.json');
const MAPS = WORK_SECTIONS;
let SHIPPED = null; // this copy's own data, before your work was added
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function workOf(data, base) {
  const out = { version: 1, doors: [], removed: {} };
  for (const k of MAPS) {
    out[k] = {};
    for (const [id, v] of Object.entries(data[k] || {})) if (!same(v, (base[k] || {})[id])) out[k][id] = v;
    const gone = Object.keys(base[k] || {}).filter(id => !(id in (data[k] || {})));
    if (gone.length) out.removed[k] = gone;
  }
  const had = new Set((base.doors || []).map(d => JSON.stringify(d))), now = new Set((data.doors || []).map(d => JSON.stringify(d)));
  out.doors = (data.doors || []).filter(d => !had.has(JSON.stringify(d)));
  const goneDoors = (base.doors || []).filter(d => !now.has(JSON.stringify(d)));
  if (goneDoors.length) out.removed.doors = goneDoors;
  return out;
}
function withWork(base, work) {
  const out = JSON.parse(JSON.stringify(base));
  for (const k of MAPS) {
    out[k] = { ...(out[k] || {}), ...(work[k] || {}) };
    for (const id of (work.removed || {})[k] || []) if (!(work[k] || {})[id]) delete out[k][id];
  }
  const gone = new Set(((work.removed || {}).doors || []).map(d => JSON.stringify(d)));
  const doors = (out.doors || []).filter(d => !gone.has(JSON.stringify(d)));
  for (const d of work.doors || []) if (!doors.some(e => same(e, d))) doors.push(d);
  out.doors = doors;
  return out;
}
// PER-3: union of two work diffs (the kept-outside work file and the diff of what this
// copy's data file already holds over its shipped data). Entries from both survive (the
// on-disk copy wins a same-name clash: it is what the last saves in this copy produced),
// removals from both are kept unless the name is back as an entry.
function unionWork(a, b) {
  const out = { version: 1, doors: [], removed: {} };
  const secOf = (w, k) => (w && w[k] && typeof w[k] === 'object' && !Array.isArray(w[k]) ? w[k] : {});
  const removedOf = (w, k) => (w && w.removed && Array.isArray(w.removed[k]) ? w.removed[k] : []);
  for (const k of MAPS) {
    out[k] = { ...secOf(a, k), ...secOf(b, k) };
    const gone = [...new Set([...removedOf(a, k), ...removedOf(b, k)])].filter(id => !Object.hasOwn(out[k], id));
    if (gone.length) out.removed[k] = gone;
  }
  const seen = new Set();
  for (const d of [...((a && a.doors) || []), ...((b && b.doors) || [])]) {
    const key = JSON.stringify(d);
    if (!seen.has(key)) { seen.add(key); out.doors.push(d); }
  }
  const goneDoors = [...new Map([...removedOf(a, 'doors'), ...removedOf(b, 'doors')]
    .filter(d => !out.doors.some(x => same(x, d))).map(d => [JSON.stringify(d), d])).values()];
  if (goneDoors.length) out.removed.doors = goneDoors;
  return out;
}
// V1-PER-1: deletions made while keeping the outside work copy was failing must survive
// the next startup. workOf cannot express "deleted a custom entry" (absent from both the
// data and SHIPPED), so the stale work file would union it back in. When a keep fails, the
// deletions relative to the last kept work are recorded in a gitignored sidecar beside the
// data file (this copy stays writable when JUMP_WORK is locked); the next startup applies
// them over the union and re-keeps, which clears the sidecar. A successful keep also clears
// it (deletions are then recorded by absence in the fresh work file).
const TOMBSTONE_FILE = join(ROOT, 'js/works', '.custom-data-deletions.json');
let lastKeptWork = null; // the work diff as last successfully written to WORK_FILE
let held = null; // { errors } while my-work.json could not be loaded: it is not written meanwhile
let recovered = []; // entries a later load brought in while editors may already have been open
let asideLeft = []; // set-aside files whose work is not in the editors
const tombstoneOf = (stale, full) => {
  const out = { sections: {}, doors: [] };
  if (!stale || !full) return out;
  for (const k of MAPS) {
    const ids = Object.keys(stale[k] || {}).filter(id => {
      const inFull = full[k] && Object.hasOwn(full[k], id);
      return !inFull || same(full[k][id], (SHIPPED[k] || {})[id]);
    });
    if (ids.length) out.sections[k] = ids;
  }
  out.doors = (stale.doors || []).filter(d => !(full.doors || []).some(x => same(x, d)));
  return out;
};
const tombstoneCount = t => (t ? MAPS.reduce((n, k) => n + (((t.sections || {})[k] || []).length), 0) + ((t.doors || []).length) : 0);
async function readTombstones() {
  try {
    const t = JSON.parse(await readFile(TOMBSTONE_FILE, 'utf8'));
    return t && typeof t === 'object' && !Array.isArray(t) ? t : null;
  } catch { return null; }
}
// V2-PER-1: tombstones are RECOMPUTED from the newest full data on every failed keep
// (lastKeptWork does not move while keeps fail), never union-accumulated: an entry
// re-created/re-modified after its deletion is simply no longer tombstoned. The CLI-while-
// server-down path has no server save to recompute with, so applyTombstones additionally
// refuses to tombstone an entry the union holds with a value that is neither the shipped
// one nor the stale work file's — a later acknowledged write supersedes the tombstone.
async function writeTombstones(full) {
  try {
    const out = tombstoneOf(lastKeptWork, full);
    if (tombstoneCount(out)) await putFileAtomic(TOMBSTONE_FILE, `${JSON.stringify(out, null, 1)}\n`);
    else { try { rmSync(TOMBSTONE_FILE, { force: true }); } catch { /* no sidecar to clear */ } }
  } catch (e) {
    console.error(`Could not record deletions made while the outside copy was unwritable (${publicError(e)}).`);
  }
}
function applyTombstones(merged, tomb, staleWork) {
  if (!tomb) return merged;
  const secs = tomb.sections && typeof tomb.sections === 'object' ? tomb.sections : {};
  for (const k of MAPS) for (const id of secs[k] || []) {
    const cur = merged[k] ? merged[k][id] : undefined;
    const shippedEntry = SHIPPED[k] ? SHIPPED[k][id] : undefined;
    const staleEntry = staleWork && staleWork[k] ? staleWork[k][id] : undefined;
    if (cur !== undefined && !same(cur, shippedEntry) && !same(cur, staleEntry)) continue; // re-created/modified after the deletion was recorded: the later write wins
    if (SHIPPED[k] && Object.hasOwn(SHIPPED[k], id)) merged[k][id] = JSON.parse(JSON.stringify(SHIPPED[k][id]));
    else delete merged[k][id];
  }
  const gone = new Set((tomb.doors || []).map(d => JSON.stringify(d)));
  if (gone.size) merged.doors = (merged.doors || []).filter(d => !gone.has(JSON.stringify(d)));
  return merged;
}
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
// Copies my-work.json into backups/ and returns true only when a verified
// copy landed there (D6-10): the log may claim "a copy is kept in backups"
// only on true. A directory where the file should be is never copied --
// copyFile on a directory leaves an empty destination on some platforms.
async function backup(tag = '') {
  const dir = join(WORK, 'backups');
  await mkdir(dir, { recursive: true });
  const old = (await readdir(dir)).filter(n => /^my-work-\d{8}-\d{6}(-\d+)?\.json$/.test(n)).sort(); // plain backups only; tagged ones are pruned per tag below
  if (!tag && old.length) { const last = await stat(join(dir, old[old.length - 1])); if (Date.now() - last.mtimeMs < 10 * 60e3) return false; }
  try {
    const src = await stat(WORK_FILE);
    if (!src.isFile()) return false;
    // Tagged backups are unthrottled, so two restarts in the same second must not
    // overwrite each other: suffix -2, -3, ... on a name collision (the same guard
    // the analytics rotator uses, D7-1), claimed exclusively so a race cannot slip past.
    const base = `my-work-${stamp()}${tag}`;
    let dest;
    for (let n = 1; ; n++) {
      dest = join(dir, n === 1 ? `${base}.json` : `${base}-${n}.json`);
      try { await copyFile(WORK_FILE, dest, constants.COPYFILE_EXCL); break; }
      catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
    if ((await stat(dest)).size !== src.size) { await unlink(dest).catch(() => {}); return false; }
  } catch (e) { if (e.code === 'ENOENT') return false; throw e; }
  // Plain retention is the newest 30: count the just-written file only when
  // it is plain (a tagged backup adds no plain file, D6-10).
  for (const n of old.slice(0, Math.max(0, (tag ? old.length : old.length + 1) - 30))) await unlink(join(dir, n)).catch(() => {});
  // Tagged backups (-unread / -did-not-fit) are kept like the plain ones: the newest 30
  // per tag, so a state that repeats every restart cannot accumulate without bound (E5-10).
  if (tag) {
    const tagged = (await readdir(dir)).filter(n => new RegExp(`^my-work-\\d{8}-\\d{6}${tag}(-\\d+)?\\.json$`).test(n)).sort();
    for (const n of tagged.slice(0, Math.max(0, tagged.length - 30))) await unlink(join(dir, n)).catch(() => {});
  }
  return true;
}
async function keepWork(data) {
  await mkdir(WORK, { recursive: true });
  await backup();
  const work = workOf(data, SHIPPED);
  const tmp = `${WORK_FILE}.${process.pid}-${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify(work, null, 1));
    await rename(tmp, WORK_FILE);
  } catch (e) { await unlink(tmp).catch(() => {}); throw e; }
  lastKeptWork = work;
  try { rmSync(TOMBSTONE_FILE, { force: true }); } catch { /* spent tombstones: absence in the work file now records them */ }
}
async function loadWork() {
  // This copy's own data: custom-data.shipped.json (written by tools/pack-windows.mjs, replaced with
  // each new copy), else the data file as it is on the first start with JUMP_WORK.
  try { SHIPPED = JSON.parse(await readFile(SHIPPED_FILE, 'utf8')); }
  catch { SHIPPED = parseData(await readFile(CUSTOM_FILE, 'utf8')); await putFileAtomic(SHIPPED_FILE, JSON.stringify(SHIPPED, null, 1)); }
  const here = parseData(await readFile(CUSTOM_FILE, 'utf8'));
  let work;
  try {
    work = JSON.parse(await readFile(WORK_FILE, 'utf8'));
    // A my-work.json from another file version (or not an object at all) is never loaded
    // back in: the merge/import tools refuse version != 1, and so does this copy (D3-3).
    // Thrown here, it takes the unread-file path below: kept in backups, editors start clean.
    if (!work || typeof work !== 'object' || Array.isArray(work)) throw new Error('that file does not hold editor work (it is not an object)');
    if (work.version !== undefined && work.version !== 1) throw new Error(`that file uses file version ${JSON.stringify(work.version)}, this copy understands version 1`);
  } catch (e) {
    const unreadable = e.code !== 'ENOENT';
    if (unreadable) { const kept = await backup('-unread'); console.error(`${WORK_FILE} could not be read (${e.message}): ${kept ? 'a copy is kept in backups.' : 'no copy could be kept in backups.'}`); }
    // No work file (yet): what this copy already holds beyond its own data becomes your work.
    // An unreadable file is rewritten with that valid work too (E5-10): leaving the garbage
    // in place in a shipped-equal copy added another -unread backup on every restart.
    if (unreadable || !same(here, SHIPPED)) await keepWork(here);
    console.log(`Your editor work is kept in ${WORK_FILE}`);
    return bringBackSetAside();
  }
  // The same shape gate as a POST save (E3-6): a "__proto__" sprite in my-work.json used to
  // sail through (saveCustom runs only the author check, which cannot even see the entry in
  // the generated object literal) and then silently vanish. Refuse it to the did-not-fit
  // fallback below, with the work kept in a backup.
  lastKeptWork = work;
  // PER-3: never drop what is already on disk in this copy. If keeping the outside copy
  // failed after a save (folder locked, disk full), the data file holds entries the work
  // file lacks; unioning this copy's own diff in keeps them at this startup recomposition.
  // V1-PER-1: deletions recorded while that keep was failing (tombstone sidecar) win over
  // the stale work file's copies, so they are not resurrected here.
  const tomb = await readTombstones();
  const merged = applyTombstones(withWork(SHIPPED, unionWork(work, workOf(here, SHIPPED))), tomb, work);
  const shapeError = customDataError(merged) || (badDataKey(work) ? `data contains the forbidden key "${badDataKey(work)}"` : null);
  let r;
  try { r = shapeError ? { ok: false, errors: [shapeError] } : await saveCustom(merged, false); }
  catch (e) { r = { ok: false, unfinished: true, errors: [publicError(e)] }; } // no room on the disk, a locked file
  if (r.ok) {
    held = null;
    // Refresh the outside copy from the recomposed data (records the tombstoned deletions
    // by absence and clears the sidecar). Still locked? The sidecar stays for next time.
    if (tombstoneCount(tomb)) await keepWork(merged).catch(e => console.error(`Your editor work is back in, but the copy kept outside the game could not be refreshed yet (${publicError(e)}).`));
    for (const w of r.warnings || []) console.error(w);
    console.log(`Your editor work is back in (from ${WORK_FILE}).`);
    return bringBackSetAside();
  }
  // The builder never got to judge the work: leave it exactly where it is (saves retry this load).
  if (r.unfinished) return holdWork(r.errors);
  // It does not fit this version (a room now overlaps, say): keep it safe and start from this copy's data.
  // Saving never writes the set-aside file, so later work cannot replace this work.
  let aside;
  try { aside = await setAside(shapeError ? await readFile(WORK_FILE, 'utf8') : JSON.stringify(workOf(merged, SHIPPED), null, 1)); }
  catch (e) { return holdWork([...r.errors, `It could not be copied aside (${publicError(e)}).`]); }
  // The failed candidate never touched the served files, so only the fallback needs saving.
  await saveCustom(SHIPPED, false).catch(() => {});
  const kept = await backup('-did-not-fit').catch(() => false);
  held = null;
  asideLeft = [aside];
  console.error(`Your editor work does not fit this version of the game, so the editors start from its own data.\n${r.errors.join('\n')}\nYour work is safe in ${join(WORK, aside)}: saving never changes that file, and it is tried again every time the game starts.${kept ? ` (A copy is also in ${join(WORK, 'backups')}, the file ending in -did-not-fit.)` : ''} Send it to the game's developer.`);
}
function holdWork(errors) {
  held = { errors };
  console.error(`Your saved editor work could not be loaded this time: ${errors.join('\n') || 'the map builder did not finish'}\nNothing is wrong with your work and ${WORK_FILE} has not been changed. Close this window and start again. Until your work is loaded, the editors do not save over it.`);
}
const ASIDE_NAME = /^my-work-set-aside(-\d+)?\.json$/;
const asideFiles = async () => (await readdir(WORK).catch(() => [])).filter(n => ASIDE_NAME.test(n)).sort();
// Writes `text` to a set-aside file of its own (never over an older one) and returns its name.
async function setAside(text) {
  for (const n of await asideFiles()) if (await readFile(join(WORK, n), 'utf8').catch(() => null) === text) return n;
  for (let n = 1; ; n++) {
    const name = n === 1 ? 'my-work-set-aside.json' : `my-work-set-aside-${n}.json`;
    try { await writeFile(join(WORK, name), text, { flag: 'wx' }); return name; }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
}
// Work set aside at an earlier start goes back in once it fits (a newer game, say) and nothing
// made since would be replaced by it. The file then moves to backups.
async function bringBackSetAside() {
  asideLeft = [];
  for (const name of await asideFiles()) {
    const file = join(WORK, name);
    try {
      const aside = JSON.parse(await readFile(file, 'utf8'));
      if (!aside || typeof aside !== 'object' || aside.version !== 1 || badDataKey(aside)) throw new Error('it cannot be read as editor work');
      const current = parseData(await readFile(CUSTOM_FILE, 'utf8'));
      const clashes = setAsideClashes(current, aside, SHIPPED);
      if (clashes.length) throw new Error(`you have made these again since: ${clashes.slice(0, 5).map(entryName).join(', ')}`);
      const candidate = withWork(current, aside);
      const error = customDataError(candidate);
      const r = error ? { ok: false, errors: [error] } : await saveCustom(candidate, false);
      if (!r.ok) throw new Error(r.errors.join('\n'));
      await keepWork(candidate);
      await mkdir(join(WORK, 'backups'), { recursive: true });
      await rename(file, join(WORK, 'backups', `my-work-${stamp()}-brought-back-${randomUUID().slice(0, 8)}.json`));
      console.log(`Earlier work that did not fit before is back in (from ${name}).`);
    } catch (e) {
      asideLeft.push(name);
      console.log(`Earlier work is still set aside in ${file} (${e.message}).`);
    }
  }
}
// A save while the work is not loaded tries to load it first: the computer may no longer be busy.
async function loadHeldWork() {
  const before = parseData(await readFile(CUSTOM_FILE, 'utf8'));
  await loadWork();
  if (held) return;
  recovered.push(...changedEntries(before, parseData(await readFile(CUSTOM_FILE, 'utf8'))));
  try { await loadRenameLog(true); } catch { /* unreadable history: keep what is loaded */ }
}
const HELD_NOTICE = 'Your saved work has not been loaded: the game could not finish checking it. It is safe and unchanged. Close the game window and start it again.';
const ASIDE_NOTICE = 'Some of your earlier work does not fit this version of the game, so it is not shown here. It is kept safe in a file that saving never changes (my-work-set-aside.json).';
// What an editor should tell the person when it opens, if anything.
const workNotice = () => (!WORK ? null : held ? HELD_NOTICE : asideLeft.length ? ASIDE_NOTICE : null);

// Host allowlist for every route, static tree included (D3-7): a page on another origin
// whose name resolves to loopback (DNS rebinding) must not read the served tree, and the
// dev API must not answer it either. Only the loopback names (and this HOST, if the server
// was bound to a specific name/address) with this server's port are accepted; an explicit
// HOST=0.0.0.0/:: bind is the operator opting into LAN serving, so any name with the right
// port is accepted there. An absolute-form target's own host is the authority.
const hostOk = req => {
  const bindsAll = HOST === '0.0.0.0' || HOST === '::';
  let host = req.headers.host || '';
  if (/^https?:\/\//i.test(req.url || '')) {
    try { host = new URL(req.url).host; } catch { return false; }
  }
  if (!host) return bindsAll;
  host = host.toLowerCase();
  let name = host, portPart = null;
  if (name.startsWith('[')) {
    const end = name.indexOf(']');
    if (end < 0) return false;
    if (name[end + 1] === ':') portPart = name.slice(end + 2);
    name = name.slice(1, end);
  } else if ((name.match(/:/g) || []).length === 1) {
    const i = name.lastIndexOf(':');
    portPart = name.slice(i + 1);
    name = name.slice(0, i);
  }
  name = name.replace(/\.$/, '');
  if (portPart != null && Number(portPart) !== PORT) return false;
  if (bindsAll) return true;
  if (portPart == null && PORT !== 80) return false;
  const bound = HOST.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return ['127.0.0.1', 'localhost', '::1', bound].includes(name);
};
const loopback = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const sameOrigin = req => !req.headers.origin || /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.origin) && req.headers.origin.endsWith(`:${PORT}`);
const json = (res, code, body, extra = {}) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra }).end(JSON.stringify(body));
// Strict media type shared by the JSON dev routes: parameters after ';' and case are fine
// ("application/json; charset=utf-8", "Application/JSON"); anything merely containing the substring is not.
const isJsonReq = req => (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() === 'application/json';

// Reads the whole body, discarding (not storing) anything past the limit so an oversized
// save is drained and answered 413 JSON instead of resetting the connection (E13).
// PER-7: the editor-data limit is 64 MiB (a merged save sends sections and base, so the old
// 8 MiB cap silently capped real editor data at ~4 MiB); the refusal names the limit and the
// remedy, and carries a `too-large` code the editors render in plain words.
function readBody(req, limit = 64 << 20) {
  return new Promise((ok, fail) => {
    let n = 0, tooLarge = false; const parts = [];
    req.on('data', b => { n += b.length; if (n > limit) tooLarge = true; else if (!tooLarge) parts.push(b); });
    req.on('end', () => {
      if (!tooLarge) return ok(Buffer.concat(parts).toString('utf8'));
      const e = new Error('too large'); e.code = 'TOO_LARGE'; e.limit = limit; e.seen = n; fail(e);
    });
    req.on('error', fail);
  });
}
const bodyError = e => e && e.code === 'TOO_LARGE'
  ? [413, `request too large: this is over the ${Math.max(1, Math.round((e.limit || (64 << 20)) / (1024 * 1024)))} MB limit for one save. Nothing was saved. Export a JSON backup copy of your work to keep it safe, then tell the developer the save limit needs raising.`]
  : [400, `bad JSON: ${publicError(e)}`];

// POST /__dev/analytics { kind: 'game' | 'editor', data }: the browser's local play / editor log,
// copied into JUMP_WORK/play-data/<kind>.json (only with JUMP_WORK). A log started afresh (another
// browser, cleared data) does not overwrite the old one: that is kept as <kind>-<its start>.json.
let analyticsBusy = Promise.resolve();
async function playData(req, res) {
  if (!WORK) return json(res, 200, { ok: true, saved: false });
  let body;
  try { body = JSON.parse(await readBody(req, 32 << 20)); } catch (e) { const [c, m] = bodyError(e); return json(res, c, { ok: false, errors: [m] }); }
  const kind = body && body.kind, data = body && body.data;
  if (!['game', 'editor'].includes(kind) || !data || typeof data !== 'object' || !Array.isArray(data.events))
    return json(res, 400, { ok: false, errors: ['kind must be game or editor, data an exported log'] });
  // Serialized like custom saves (busy): concurrent posts (two tabs, page-hide plus the
  // periodic copy) queue instead of interleaving their read-rename-replace, and each tmp
  // name is unique, so no post fails with ENOENT and no payload is lost to a collision.
  const run = analyticsBusy.then(async () => {
    const dir = join(WORK, 'play-data'), file = join(dir, `${kind}.json`);
    await mkdir(dir, { recursive: true });
    let had = null;
    try { had = JSON.parse(await readFile(file, 'utf8')); } catch { /* none yet */ }
    if (had && had.created && had.created !== data.created) {
      // The digit tag can repeat (two starts in the same second, or created values that
      // differ only past digit 14): never rename onto an existing log and destroy it (D3-9).
      const tag = String(had.created).replace(/[^0-9]/g, '').slice(0, 14) || stamp();
      let name = `${kind}-${tag}.json`, n = 2;
      while (existsSync(join(dir, name))) name = `${kind}-${tag}-${n++}.json`;
      await rename(file, join(dir, name));
    }
    const tmp = `${file}.${process.pid}-${Date.now()}-${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, JSON.stringify(data));
      await rename(tmp, file);
    } catch (e) { await unlink(tmp).catch(() => {}); throw e; }
  });
  analyticsBusy = run.catch(() => {});
  try { await run; json(res, 200, { ok: true, saved: true }); }
  catch (e) { json(res, 500, { ok: false, errors: [publicError(e)] }); }
}

// Every section present must have its promised type (E5): maps are plain objects, doors a
// list, version a number. A wrong-typed section ({"rooms":[]}) must never be written, where
// it would silently reset the other sections to their empty defaults.
const SECTION_TYPES = { version: 'number', rooms: 'object', overrides: 'object', doors: 'array', foes: 'object', sprites: 'object', scenery: 'object', blocks: 'object', reskins: 'object' };
// The one key that must never appear at any depth: written into custom-data.js as an object
// literal, "__proto__" would set the prototype instead of becoming an entry (and silently
// vanish). "constructor"/"prototype" are legal drawing and block names end to end (the Art
// editor accepts them, merge keeps them safely with own-property checks, the game renders
// them): they are refused only where they are actually invalid — as room ids, by the author
// tool's room-id pattern — not by this blanket shape ban (E3-5 made the two disagree, so a
// legal drawing could never be saved through the browser editors).
const BAD_DATA_KEYS = new Set(['__proto__']);
// Iterative, not recursive: JSON.parse accepts nesting thousands of levels deep, and a
// recursive walk answered those with a plaintext 500 stack overflow instead of a 400 (D3-4).
function badDataKey(v) {
  const seen = new Set(), stack = [v];
  while (stack.length) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
    seen.add(cur);
    for (const k of Object.keys(cur)) {
      if (BAD_DATA_KEYS.has(k)) return k;
      stack.push(cur[k]);
    }
  }
  return null;
}
// Editor data nests a handful of levels (rooms -> room -> map rows); anything past 100 is
// not editor data, and refusing it here keeps every later walk (stringify included) shallow.
function dataTooDeep(v, limit = 100) {
  const seen = new Set(), stack = [[v, 0]];
  while (stack.length) {
    const [cur, depth] = stack.pop();
    if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
    if (depth > limit) return true;
    seen.add(cur);
    for (const k of Object.keys(cur)) stack.push([cur[k], depth + 1]);
  }
  return false;
}
function customDataError(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return `data must be an object with only: ${CUSTOM_KEYS.join(', ')}`;
  for (const k of Object.keys(data)) if (!CUSTOM_KEYS.includes(k)) return `data must be an object with only: ${CUSTOM_KEYS.join(', ')}`;
  for (const [k, t] of Object.entries(SECTION_TYPES)) {
    if (!(k in data)) continue;
    const v = data[k];
    if (t === 'number' && !(typeof v === 'number' && Number.isFinite(v))) return `data.${k} must be a number`;
    if (t === 'array' && !Array.isArray(v)) return `data.${k} must be a list`;
    if (t === 'object' && (!v || typeof v !== 'object' || Array.isArray(v))) return `data.${k} must be an object`;
  }
  // Version 1 is the only file version this copy understands (the merge/import tools refuse
  // anything else): never write a version the game's own importers would refuse (D3-3).
  if ('version' in data && data.version !== 1) return `data.version must be 1 (got ${data.version})`;
  if (dataTooDeep(data)) return 'data is nested too deeply';
  const badKey = badDataKey(data);
  if (badKey) return `data contains the forbidden key "${badKey}"`;
  return null;
}

async function devApi(req, res) {
  if (!loopback(req) || !sameOrigin(req)) return json(res, 403, { ok: false, errors: ['loopback and same origin only'] });
  // Route on the pathname alone: a query string (cache-buster, proxy) must not turn a
  // working ping/custom/analytics call into a 404 "no dev server". Decoded, like
  // static routing (D5-13): /__dev/%70ing is the ping route.
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (path.includes('\0')) return json(res, 400, { ok: false, errors: ['bad path'] });
  // Ping is a read: GET only (405 otherwise, like static serving), not every method (D6-5).
  if (path === '/__dev/ping') {
    if (req.method !== 'GET') return json(res, 405, { ok: false, errors: ['method not allowed'] }, { Allow: 'GET' });
    const notice = workNotice();
    return json(res, 200, { ok: true, editor: 1, work: !!WORK, ...(notice ? { notice } : {}) });
  }
  // R-ROOMDATA-16/-17/-18: the generation of every drawing/block name, after any save in progress,
  // so an editor can load its data between two equal answers and know which drawings it holds.
  if (path === '/__dev/names') {
    if (req.method !== 'GET') return json(res, 405, { ok: false, errors: ['method not allowed'] }, { Allow: 'GET' });
    await busy;
    return json(res, 200, { ok: true, gens: currentGens(NAME_GENS) });
  }
  // Analytics takes the same strict media-type gate as custom (D6-5): the game's senders
  // always post application/json, so a text/plain or typeless body is refused before anything saves.
  if (path === '/__dev/analytics' && req.method === 'POST') {
    if (!isJsonReq(req)) return json(res, 415, { ok: false, errors: ['send JSON'] });
    return playData(req, res);
  }
  if (path !== '/__dev/custom' || req.method !== 'POST') return json(res, 404, { ok: false, errors: ['unknown'] });
  if (!isJsonReq(req)) return json(res, 415, { ok: false, errors: ['send JSON'] });
  let body, rawBody;
  try { rawBody = await readBody(req); body = JSON.parse(rawBody); }
  catch (e) {
    const [c, m] = bodyError(e);
    return json(res, c, { ok: false, errors: [m], ...(e && e.code === 'TOO_LARGE' ? { code: 'too-large', limit: e.limit, seen: e.seen } : {}) });
  }
  // PER-12: a repeated key anywhere in the save would silently lose its first value.
  // Fail open if the scanner module is unavailable (a minimal tree without editor/shared
  // must still save; the editors' own importers run the same scan on what they send).
  let dupes = [];
  try { dupes = (await loadJsonKeys()).duplicateJsonKeys(rawBody); }
  catch (e) { jsonKeysApi = null; console.error(`duplicate-key check unavailable (${publicError(e)}): saves continue without it`); }
  if (dupes.length) return json(res, 400, { ok: false, errors: [`That save has a repeated name, so something in it would be lost: nothing was saved.`, ...dupes.slice(0, 3)] });
  const mergedReq = !!(body && body.sections !== undefined);
  const data = body && body.data;
  if (mergedReq) {
    const shapeError = customDataError(body.sections);
    if (shapeError) return json(res, 400, { ok: false, errors: [shapeError] });
    if (body.base !== undefined && body.base !== null) {
      const baseError = customDataError(body.base);
      if (baseError) return json(res, 400, { ok: false, errors: [`base: ${baseError}`] });
    }
  } else {
    const shapeError = customDataError(data);
    if (shapeError) return json(res, 400, { ok: false, errors: [shapeError] });
  }
  const renameError = renameMapError('renames', body && body.renames) || renameMapError('renamedBlocks', body && body.renamedBlocks);
  if (renameError) return json(res, 400, { ok: false, errors: [renameError] });
  if (body && body.recreated !== undefined && (!Array.isArray(body.recreated) || !body.recreated.every(n => typeof n === 'string' && DRAWING_NAME_RE.test(n))))
    return json(res, 400, { ok: false, errors: ['recreated must be a list of drawing names'] });
  const gensError = body && body.gens !== undefined && body.gens !== null ? clientGensError(body.gens) : null;
  if (gensError) return json(res, 400, { ok: false, errors: [gensError] });
  if (body && (body.renames !== undefined || body.renamedBlocks !== undefined || body.recreated !== undefined) && (!mergedReq || body.base === undefined || body.base === null))
    return json(res, 400, { ok: false, errors: ['renames requires sections and base'] });
  const run = busy.then(async () => {
    let full, merged = null, r;
    const broughtBack = !!held && !body.check;
    if (broughtBack) {
      try { await loadHeldWork(); }
      catch (e) { held = { errors: [publicError(e)] }; }
      if (held) return { ok: false, saved: false, errors: [`Nothing was saved. ${HELD_NOTICE}`, ...held.errors] };
    }
    if (recovered.length && !body.check) {
      // V6-persistence-1: advance the recovered baseline to what is saved now, so an up-to-date
      // page editing the work a second time is not refused for the rest of the session. If the
      // read fails, keep the as-recovered values (refuse rather than lose unseen work).
      try { recovered = advanceRecovered(recovered, parseData(await readFile(CUSTOM_FILE, 'utf8'))); } catch { /* keep as recovered */ }
      const unseen = unseenChanges(recovered, mergedReq ? body.sections : data, mergedReq ? body.base : null, { whole: !mergedReq });
      if (unseen.length) return { ok: false, saved: false, errors: [`Your earlier work has just been loaded, and this save would replace part of it that this page has not seen (${unseen.slice(0, 5).map(entryName).join(', ')}). Nothing was saved. ${unseenRemedy(mergedReq, body.base != null)}`] };
    }
    if (mergedReq) {
      // V1-PER-3: merge, check, and rename against the exact text read inside this queue;
      // if an outside writer (the merge CLI) saved during the author run, merge again
      // over the fresh text instead of clobbering its acknowledged work.
      for (let attempt = 0; attempt < 3; attempt++) {
        merged = await mergeSaved(body.sections, body.base, body.renames, body.renamedBlocks, {
          gens: body.base != null && body.gens ? body.gens : null, recreated: Array.isArray(body.recreated) ? body.recreated : null,
        });
        if (merged.identityConflicts) {
          const errors = merged.identityConflicts.map(c =>
            `${c.label === 'blocks' ? 'Block' : 'Drawing'} '${c.name}' was ${c.why === 'deleted' ? 'deleted' : c.why === 'taken' ? 'renamed, and its name given to another one,' : 'replaced by another one'} in another editor after this editor loaded it: nothing was saved. Reload the editor and make the change again.`);
          return { ok: false, saved: false, errors, identityConflicts: merged.identityConflicts };
        }
        if (merged.editConflicts && merged.editConflicts.length) {
          const errors = merged.editConflicts.map(c =>
            `${c.section === 'blocks' ? 'Block' : 'Drawing'} '${c.key}' was renamed in another editor and its name given to a new one: this editor's change to it was not saved. Reload the editor and make the change again.`);
          return { ok: false, saved: false, errors, conflicts: merged.editConflicts };
        }
        if (merged.renameConflicts && merged.renameConflicts.length) {
          const errors = merged.renameConflicts.map(c =>
            `${c.section === 'blocks' ? 'Block' : 'Drawing'} '${c.old}' was renamed or deleted in another editor: the rename to '${c.new}' was not saved. Reload the newest data and try again.`);
          return { ok: false, saved: false, errors, conflicts: merged.renameConflicts };
        }
        full = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {}, ...merged.latest, ...merged.sections };
        try {
          r = await saveCustom(full, !!body.check, merged.latestText ?? null);
          break;
        } catch (e) {
          if (e.code !== 'STALE_PAIR') throw e;
          if (body.check || attempt === 2) return { ok: false, saved: false, errors: [`${publicError(e)}: nothing was saved; try saving again.`] };
          // otherwise loop: re-merge over the freshest saved data and try the renames again
        }
      }
    } else {
      full = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {}, ...data };
      let expectedText = null;
      if (!body.check) {
        const nowText = await readFile(CUSTOM_FILE, 'utf8').catch(() => null);
        expectedText = nowText;
        let nowData = {};
        try { nowData = nowText != null ? parseData(nowText) : {}; } catch { nowData = {}; }
        syncGens(NAME_GENS, nowData);
      }
      try {
        r = await saveCustom(full, !!body.check, expectedText);
      } catch (e) {
        if (e.code !== 'STALE_PAIR') throw e;
        return { ok: false, saved: false, errors: [`${publicError(e)}: nothing was saved; try saving again.`] };
      }
    }
    // V2-PER-2: a dangling-glyph refusal must reach the person in plain words, never as
    // gate jargon ("unknown tile '2'") — the common case is a placer whose enemy was
    // erased and deleted in another editor while they were working.
    if (!r.ok && Array.isArray(r.errors)) {
      r.errors = r.errors.map(line => {
        const m = /^(.*): unknown tile '([^']+)' at \d+,\d+$/.exec(String(line));
        if (m && full.foes && !Object.hasOwn(full.foes, m[2])) {
          return `${m[1]}: enemy ${m[2]} was deleted in another editor, so it is gone — its placements were erased too. Reload the editor and paint something else there, then save again.`;
        }
        return line;
      });
    }
    if (r.ok && !body.check) {
      const sprites = full.sprites && typeof full.sprites === 'object' && !Array.isArray(full.sprites) ? full.sprites : {};
      const blocks = full.blocks && typeof full.blocks === 'object' && !Array.isArray(full.blocks) ? full.blocks : {};
      // R-ROOMDATA-14: what this save did to each name's identity. A merged save's base tells
      // edits in place (same drawing) from names the Art editor deleted and drew again; a whole
      // data save says nothing, so every changed target there counts as a new drawing.
      // A stale save that followed a remembered rename edits that same drawing under its new
      // name: the renames the merge applied (explicit and remembered) carry the identity on.
      const recreated = mergedReq && Array.isArray(body.recreated) ? body.recreated : [];
      const baseSec = sec => (mergedReq && body.base ? plainSection(body.base[sec]) : {});
      const applied = (merged && merged.applied) || {};
      // Generations: a merged save knows its renames and redrawn names; a whole-data save does not,
      // so there every changed entry counts as a new drawing.
      if (merged) {
        const flat = m => (m && typeof m === 'object' ? m : {});
        gensAfterSave(NAME_GENS, merged.latest, full,
          { drawings: flat(body.renames), blocks: body.renamedBlocks !== undefined && body.renamedBlocks !== null ? flat(body.renamedBlocks) : flat(body.renames) },
          { drawings: recreated });
      } else syncGens(NAME_GENS, full);
      r.gens = currentGens(NAME_GENS);
      const next = {
        drawings: nextAliasHistory(RENAME_ALIASES.drawings, mergedReq ? body.renames : null, sprites, {
          recreated, continued: mergedReq ? continuedNames(baseSec('sprites'), sprites, applied.renames, recreated) : [],
        }),
        blocks: nextAliasHistory(RENAME_ALIASES.blocks, mergedReq ? body.renamedBlocks : null, blocks, {
          recreated, continued: mergedReq ? continuedNames(baseSec('blocks'), blocks, applied.renamedBlocks, recreated) : [],
        }),
      };
      const logError = await keepRenameLog(next);
      if (logError) r.warnings = [...(r.warnings || []), logError];
    }
    if (r.ok && !body.check && WORK) {
      try {
        await keepWork(full);
        workDirty = false;
      } catch (e) {
        // PER-3/PER-11: the save itself succeeded in this copy, but the outside copy is
        // now stale — say so in the answer the editors show, cleaned of personal paths.
        workDirty = true;
        await writeTombstones(full);
        console.error(`Could not write ${WORK_FILE}: ${e.message}`);
        r.warnings = [...(r.warnings || []), `Saved in this copy, but the copy kept outside the game could not be written (${publicError(e)}). Your newest work is safe in this copy; saving again will try to keep it outside once that folder can be written.`];
      }
    }
    if (r.ok && broughtBack) r.warnings = [...(r.warnings || []), asideLeft.length ? ASIDE_NOTICE : 'Your earlier work is loaded again. Reload the editor to see all of it.'];
    return merged ? { ...r, sections: merged.sections, conflicts: merged.conflicts, data: full } : r;
  });
  busy = run.catch(() => {});
  try {
    const r = await run;
    const extra = r.sections !== undefined ? { sections: r.sections, conflicts: r.conflicts, data: r.data }
      : (r.conflicts !== undefined ? { conflicts: r.conflicts } : {});
    if (r.identityConflicts) extra.identityConflicts = r.identityConflicts;
    json(res, r.ok ? 200 : 422, { ok: r.ok, saved: r.ok && !body.check, out: r.out, errors: r.errors, ...(r.warnings ? { warnings: r.warnings } : {}), ...(r.gens ? { gens: r.gens } : {}), ...extra });
  }
  catch (e) { json(res, 500, { ok: false, errors: [publicError(e)] }); }
}

// The editors moved into one folder each and into the Studio (editor/index.html): old bookmarks
// and links still land in the right place (the browser keeps the #room=A4 part).
const OLD_EDITOR_PAGES = {
  '/editor/rooms.html': '/editor/rooms/', '/editor/sprites.html': '/editor/art/', '/editor/enemies.html': '/editor/enemies/',
  '/editor/bosses.html': '/editor/bosses/', '/editor/texts.html': '/editor/texts/', '/editor/progress.html': '/editor/progress/',
  '/editor/analytics.html': '/editor/play-data/', '/editor/index.html': '/editor/',
};

// No request handler error may kill the process (E1): a malformed URL is a 400, anything
// unexpected is a 500, and the server keeps serving.
const server = createServer(async (req, res) => {
  try {
    if (!hostOk(req)) { res.writeHead(403).end('Forbidden'); return; }
    // "//" (or "///") is not a host, it is the root with extra slashes: collapse the leading
    // run before any URL parsing, which otherwise throws Invalid URL for an empty host (D3-5).
    if ((req.url || '').startsWith('//')) req.url = '/' + req.url.replace(/^\/+/, '');
    // Route on the decoded pathname parsed as a URL (D5-13): an absolute-form
    // target (`GET http://localhost:8080/__dev/ping`) and percent-encoded
    // spellings reach the dev API exactly as static routing reads them.
    // A malformed encoding throws URIError into the 400 below.
    const requestPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (requestPath.startsWith('/__dev/')) return await devApi(req, res);
    // Static paths are reads: anything but GET/HEAD is a 405, never a 200 with the body (D3-6).
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed');
      return;
    }
    const moved = OLD_EDITOR_PAGES[requestPath];
    if (moved) { res.writeHead(301, { Location: moved + new URL(req.url, 'http://localhost').search }).end(); return; }
    const file = resolvePath(req.url);
    if (!file) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const real = await servedFile(file);
    if (!real) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    try {
      // Revalidatable caching (perf waves 2+3): a play-test re-loads ~250 modules; with no-store
      // every Play click re-downloads and re-parses all of them (seconds under load). Serve
      // no-cache + a weak ETag (W/"size-mtime-ctime"): the browser revalidates each request,
      // an unchanged file answers 304 with no body, and any edit changes the ETag so the new
      // body is served at once. Game code under /js/ additionally gets a short max-age below
      // so repeat Play clicks in one sitting skip the fetch queue entirely. The editor's own
      // save endpoints and the JSON API above stay no-store.
      //
      // The per-path Cache-Control policy is computed ONCE here and sent identically on the
      // 200 and on a 304 (wave 3, V4-BG-perf-1): per RFC 9111 §4.3.4 a cache replaces its
      // stored headers with a 304's, so a 304 answering no-cache for a max-age file silently
      // demoted repeat plays to revalidate-always after the first post-expiry revalidation.
      //
      // Policy: game code files under /js/ may be served from the browser cache for a short
      // window — a play-test loads ~250 modules, and repeat Play clicks in one sitting then
      // skip both the fetch queue and the re-parse. The window is short (60 s, renewed by
      // every revalidation) so a developer's code edit is picked up again within a minute.
      // The editor's data files (custom-data.js, and room-maps.js which author-works
      // regenerates on every save) are excluded from max-age: saves rewrite them in place
      // and a play-test must always see the newest saved maps — they stay no-cache,
      // revalidated by ETag on every load (the play panel's ?v= cache-buster is on the
      // document URL only, so this does not fight it).
      //
      // The policy is decided from the RESOLVED file (`real`, the servedFile result), never
      // from the requested spelling (V9-BG-1): a symlink alias of a data file inside the
      // tree (e.g. /js/works/alias-data.js -> custom-data.js) resolves to the data file and
      // must stay no-cache whatever name or spelling reached it, and a code file keeps its
      // /js/ window however it was reached. The lexical `file` fallback (a missing file,
      // which answers 404 below) is classified against ROOT for the same reason.
      const servedRel = [ROOT_REAL, ROOT].map(base => relative(base, real).split(sep).join('/'))
        .find(r => r && r !== '..' && !r.startsWith('../') && !isAbsolute(r)) || '';
      const dataFile = servedRel === 'js/works/custom-data.js' || servedRel === 'js/works/room-maps.js';
      const cacheControl = !dataFile && servedRel.startsWith('js/') ? 'max-age=60' : 'no-cache';
      const st = await stat(real).catch(() => null);
      const etag = st && st.isFile() ? `W/"${st.size}-${Math.floor(st.mtimeMs)}-${Math.floor(st.ctimeMs)}"` : null;
      if (etag && req.headers['if-none-match'] === etag) {
        res.writeHead(304, { 'Cache-Control': cacheControl, ETag: etag }).end();
        return;
      }
      const body = await readFile(real);
      // Extensions are keyed case-insensitively: UPPER.JS is JavaScript, not octet-stream (D6-6).
      res.writeHead(200, { 'Content-Type': TYPES[extname(real).toLowerCase()] || 'application/octet-stream', 'Cache-Control': cacheControl, ...(etag ? { ETag: etag } : {}) });
      res.end(body);
    } catch (e) {
      // A folder without its trailing slash (/editor): send the browser to /editor/ so relative links work.
      if (e.code === 'EISDIR') {
        const u = new URL(req.url, 'http://localhost');
        res.writeHead(301, { Location: `${u.pathname}/${u.search}` }).end();
        return;
      }
      // Honest errors (D5-16): missing is 404, unreadable/looping is 403,
      // anything else is a 500 — not every failure masked as "Not found".
      if (e.code === 'EACCES' || e.code === 'EPERM' || e.code === 'ELOOP') { res.writeHead(403).end('Forbidden'); return; }
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') { res.writeHead(404).end('Not found'); return; }
      // A path no fs call can accept (a decoded NUL that slipped past resolvePath) is the client's bad path, not our 500 (D6-4).
      if (e.code === 'ERR_INVALID_ARG_VALUE') { res.writeHead(400).end('Bad request'); return; }
      console.error(`${req.method} ${requestPath}: ${e.code || e.message}`);
      res.writeHead(500).end('Internal error');
    }
  } catch (e) {
    if (e instanceof URIError || (e instanceof TypeError && e.code === 'ERR_INVALID_URL')) { if (!res.headersSent) res.writeHead(400).end('Bad request'); return; }
    console.error(e);
    if (!res.headersSent) res.writeHead(500).end('Internal error');
    else if (!res.writableEnded) res.end();
  }
});

// A listen failure (port in use, a privileged port, a bad HOST) is one plain line and an
// exit, never an unhandled 'error' stack trace (D3-11, serve part).
server.on('error', e => {
  console.error(`Jump dev server could not listen on ${HOST}:${PORT}: ${publicError(e)}`);
  process.exit(1);
});

// A broken JUMP_WORK (a file where the folder should be, my-work.json as a directory, an
// unwritable copy) must not stop the game: one plain line, work persistence off, server up.
if (WORK) {
  try { await loadWork(); }
  catch (e) {
    console.error(`Your saved editor work could not be used (${publicError(e)}). Starting without it: the game and editors work, but new work is not kept outside this copy.`);
    WORK = null;
    WORK_FILE = null;
  }
}
// After the editor data is loaded (and JUMP_WORK work restored): read the flat rename history
// beside the data file, dropping links whose target is no longer in the saved data.
try { await loadRenameLog(); } catch { /* unreadable history: start empty */ }
// PER-6: heal a data/maps pair left mismatched by a crash between its two renames.
try { await repairPairIfNeeded(); } catch (e) { console.error(`Your room maps could not be checked against your editor data (${publicError(e)}).`); }
server.listen(PORT, HOST, () => console.log(`Jump running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`));
