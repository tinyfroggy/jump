// JUMP developer editors: one-file map sharing (pure logic + a small download dialog).
//
// buildShareFile(data, {...}) wraps the user's editor data (the same shape as
// js/works/custom-data.js / an editor export) in a single .jump-map.json file with a small
// header. parseShareFile(text) reads it back (or a plain editor export), validates it and
// refuses broken files with plain messages. Personal details are stripped: no file paths,
// no e-mail addresses. The author nickname is only ever what the user typed in the dialog.
// summarizeData(data) counts rooms, drawings and enemies for the preview.
// Pure data in/out (also used by tests in Node); DOM is only touched by askShareDetails()
// and downloadShareFile(), which are only called in the browser.

export const SHARE_KIND = 'jump-shared-map';
export const SHARE_FORMAT = 1;

const SECTIONS = ['rooms', 'overrides', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];
const clone = o => JSON.parse(JSON.stringify(o));
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PATH_RE = /(?:[A-Za-z]:\\[^\s"'<>]+|\/(?:home|Users|tmp|var|etc)\/[^\s"'<>]+)/g;

// Remove anything personal from a value: e-mail addresses and file paths in strings go,
// and keys that look like paths / addresses are dropped entirely.
export function stripPersonal(value) {
  if (typeof value === 'string') {
    // Only text that really held an address or a path is touched: tile rows and drawing rows
    // (where spaces can matter) pass through exactly as they are.
    const s = value.replace(EMAIL_RE, '').replace(PATH_RE, '');
    return s === value ? value : s.replace(/\s{2,}/g, ' ').trim();
  }
  if (Array.isArray(value)) return value.map(stripPersonal);
  if (isObj(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      // Only keys that can only mean an address or a file path; room ids and drawing names
      // (a drawing may well be called "home" or "file") are never dropped.
      if (/^(filepath|email|authoremail|owneremail)$/i.test(k)) continue;
      out[k] = stripPersonal(v);
    }
    return out;
  }
  return value;
}

export function cleanAuthor(author) {
  if (typeof author !== 'string') return '';
  return stripPersonal(author).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

export function cleanShareName(name) {
  const n = typeof name === 'string' ? stripPersonal(name).replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  return n || 'My JUMP map';
}

// A file name a browser can save anywhere: letters, digits, dashes. Never empty.
export function shareFileName(name) {
  const slug = cleanShareName(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'my-jump-map'}.jump-map.json`;
}

// The plain editor-data shape with every section present (extra keys are dropped).
export function normalizeData(data) {
  const src = isObj(data) ? data : {};
  const out = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
  for (const k of SECTIONS) if (isObj(src[k])) out[k] = clone(src[k]);
  if (Array.isArray(src.doors)) out.doors = clone(src.doors);
  return out;
}

export function roomIdsOf(data) {
  const d = normalizeData(data);
  return [...new Set([...Object.keys(d.rooms), ...Object.keys(d.overrides)])].sort();
}

// { name, author, date, roomCount, gameVersion? } — author is only the typed nickname.
export function buildHeader(data, { name, author = '', date, gameVersion } = {}) {
  const header = {
    name: cleanShareName(name),
    author: cleanAuthor(author),
    date: date instanceof Date ? date.toISOString() : (typeof date === 'string' && date ? date.slice(0, 40) : new Date().toISOString()),
    roomCount: roomIdsOf(data).length,
  };
  const gv = typeof gameVersion === 'string' ? stripPersonal(gameVersion).slice(0, 60) : '';
  if (gv) header.gameVersion = gv;
  return header;
}

// The whole shared file object. `data` is cleaned of personal details before it is stored.
export function buildShareFile(data, opts = {}) {
  const clean = stripPersonal(normalizeData(data));
  return { kind: SHARE_KIND, format: SHARE_FORMAT, header: buildHeader(clean, opts), data: clean };
}

// Structural checks on editor data. Returns plain-English problems ([] means fine).
export function validateShareData(data) {
  const errors = [];
  if (!isObj(data)) return ['That file does not hold editor work.'];
  for (const k of SECTIONS) {
    if (data[k] !== undefined && !isObj(data[k])) errors.push(`The “${k}” part is broken: it should be a list of names.`);
  }
  if (data.doors !== undefined && !Array.isArray(data.doors)) errors.push('The doors part is broken: it should be a list.');
  if (Array.isArray(data.doors)) {
    data.doors.forEach((d, i) => {
      if (!Array.isArray(d) || d.length < 2 || typeof d[0] !== 'string' || typeof d[1] !== 'string')
        errors.push(`Door ${i + 1} is broken: it should name two rooms.`);
    });
  }
  const checkMap = (entry, where) => {
    if (!isObj(entry)) { errors.push(`${where} is broken.`); return; }
    if (entry.map !== undefined && (!Array.isArray(entry.map) || entry.map.some(r => typeof r !== 'string')))
      errors.push(`${where} has a broken room picture: its rows should be text.`);
  };
  if (isObj(data.rooms)) for (const [id, r] of Object.entries(data.rooms)) checkMap(r, `New room ${id}`);
  if (isObj(data.overrides)) for (const [id, r] of Object.entries(data.overrides)) checkMap(r, `Changed room ${id}`);
  if (isObj(data.foes)) for (const [g, f] of Object.entries(data.foes)) if (!isObj(f)) errors.push(`Enemy ${g} is broken.`);
  if (isObj(data.sprites)) for (const [n, s] of Object.entries(data.sprites)) {
    if (!isObj(s)) { errors.push(`Drawing “${n}” is broken.`); continue; }
    if (s.palette !== undefined && !isObj(s.palette)) errors.push(`Drawing “${n}” has a broken colour list.`);
    if (s.frames !== undefined && (!Array.isArray(s.frames) || !s.frames.length || s.frames.some(f => !Array.isArray(f) || f.some(r => typeof r !== 'string'))))
      errors.push(`Drawing “${n}” has broken pictures.`);
  }
  return errors;
}

function cleanHeader(header, data) {
  const h = isObj(header) ? header : {};
  const out = {
    name: cleanShareName(typeof h.name === 'string' ? h.name : ''),
    author: cleanAuthor(h.author),
    date: typeof h.date === 'string' ? h.date.slice(0, 40) : '',
    roomCount: Number.isFinite(h.roomCount) ? h.roomCount : roomIdsOf(data).length,
  };
  if (typeof h.gameVersion === 'string' && h.gameVersion.trim()) out.gameVersion = stripPersonal(h.gameVersion).slice(0, 60);
  return out;
}

// Read a shared-map file (or a plain editor export). Never throws:
// { ok: true, data, header, summary } or { ok: false, errors: [plain message] }.
export function parseShareFile(text) {
  const fail = errors => ({ ok: false, errors: Array.isArray(errors) ? errors : [errors] });
  if (typeof text !== 'string' || !text.trim()) return fail('That file is empty. Choose a shared map file (.jump-map.json).');
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { return fail(`That file is not a shared map: it is not valid JSON (${e.message}).`); }
  if (!isObj(parsed)) return fail('That file is not a shared map: it should be a JUMP map file (.jump-map.json).');

  let rawData = null, header = null;
  if (parsed.kind !== undefined || parsed.format !== undefined || 'data' in parsed || 'header' in parsed) {
    if (parsed.kind !== undefined && parsed.kind !== SHARE_KIND)
      return fail('That file is not a JUMP shared map. Choose a file that ends in .jump-map.json.');
    if (parsed.format !== undefined && parsed.format !== SHARE_FORMAT)
      return fail(`That shared map uses a newer file version (${parsed.format}). Update JUMP, then open it again.`);
    if (!isObj(parsed.data)) return fail('That shared map is broken: the rooms and drawings are missing.');
    rawData = parsed.data; header = parsed.header;
  } else if (SECTIONS.some(k => k in parsed) || 'doors' in parsed || 'version' in parsed) {
    rawData = parsed; // a plain editor export (jump-editor-data.json) still opens
  } else {
    return fail('That file is not a shared map. Choose a file that ends in .jump-map.json, or an editor export.');
  }

  const errors = validateShareData(rawData);
  if (errors.length) return fail([`That shared map is broken, so nothing was added:`, ...errors.slice(0, 8)]);
  const data = stripPersonal(normalizeData(rawData));
  const clean = cleanHeader(header, data);
  return { ok: true, data, header: clean, summary: summarizeData(data) };
}

// What is in a piece of editor data, for the preview: counts, names and room maps.
export function summarizeData(dataIn) {
  const data = normalizeData(dataIn);
  const rooms = [];
  for (const id of Object.keys(data.rooms).sort()) {
    const r = data.rooms[id] || {};
    rooms.push({ id, name: typeof r.name === 'string' && r.name ? r.name : id, kind: 'new', map: Array.isArray(r.map) ? r.map : null, rects: Array.isArray(r.rects) ? r.rects : null });
  }
  for (const id of Object.keys(data.overrides).sort()) {
    if (data.rooms[id]) continue;
    const r = data.overrides[id] || {};
    rooms.push({ id, name: id, kind: 'changed', map: Array.isArray(r.map) ? r.map : null, rects: null });
  }
  rooms.sort((a, b) => a.id.localeCompare(b.id));
  return {
    rooms,
    roomCount: rooms.length,
    newRooms: rooms.filter(r => r.kind === 'new').length,
    changedRooms: rooms.filter(r => r.kind === 'changed').length,
    doors: data.doors.length,
    drawings: Object.keys(data.sprites).sort(),
    drawingCount: Object.keys(data.sprites).length,
    enemies: Object.keys(data.foes).sort().map(g => ({ glyph: g, name: (data.foes[g] && data.foes[g].name) || `enemy ${g}` })),
    enemyCount: Object.keys(data.foes).length,
    blocks: Object.keys(data.blocks).sort(),
    blockCount: Object.keys(data.blocks).length,
    sceneryRooms: Object.keys(data.scenery).length,
  };
}

// --- browser helpers (only called in the browser) -------------------------------------------

// Ask for a map name and an optional nickname. The nickname box always starts empty:
// it is never filled in for the user. Resolves null when cancelled.
export function askShareDetails() {
  return new Promise(done => {
    const dlg = document.createElement('dialog');
    dlg.className = 'share-dlg';
    dlg.innerHTML = '<h3>Share my work</h3>'
      + '<p class="hint" style="max-width:420px">This downloads one file with your rooms and drawings. Send it to a friend: they open it from the editor home page and add it to their work.</p>';
    const name = document.createElement('input');
    name.placeholder = 'Name for these rooms (for example: my first rooms)';
    name.style.cssText = 'width:100%;margin:4px 0 8px';
    const author = document.createElement('input');
    author.placeholder = 'Your nickname (optional)';
    author.style.cssText = 'width:100%;margin:4px 0 10px';
    const row = document.createElement('div');
    row.className = 'row';
    const go = document.createElement('button');
    go.className = 'primary'; go.textContent = 'Download the file';
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    row.append(go, cancel);
    const lab1 = document.createElement('label'); lab1.textContent = 'Map name'; lab1.style.cssText = 'display:block;color:var(--dim)';
    const lab2 = document.createElement('label'); lab2.textContent = 'Your nickname (optional)'; lab2.style.cssText = 'display:block;color:var(--dim)';
    dlg.append(lab1, name, lab2, author, row);
    document.body.append(dlg);
    const finish = v => { dlg.close(); dlg.remove(); done(v); };
    go.onclick = () => finish({ name: name.value, author: author.value });
    cancel.onclick = () => finish(null);
    dlg.addEventListener('cancel', () => finish(null));
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
    dlg.showModal();
    name.focus();
  });
}

// Build the shared file from the newest saved editor data and download it.
// `loadData` and `download` come from editor/shared/common.js (passed in, so this file stays pure).
export async function downloadShareFile(data, { loadData, download, gameVersion } = {}) {
  const details = await askShareDetails();
  if (!details) return null;
  const full = data || (loadData ? await loadData() : {});
  const file = buildShareFile(full, { name: details.name, author: details.author, gameVersion });
  download(shareFileName(file.header.name), JSON.stringify(file, null, 1));
  return file;
}
