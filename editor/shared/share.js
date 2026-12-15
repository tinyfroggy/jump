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

// Names that can never be ids in editor data: "__proto__" would set an object's
// prototype instead of being stored (and vanishing from custom-data.js), and
// "constructor"/"prototype" are not room ids. ("constructor" IS a legal drawing
// name, so it is only refused where an id is a room/enemy/block-of-rooms key.)
const BAD_ROOM_IDS = new Set(['__proto__', 'constructor', 'prototype', '']);
// Semantic shapes the author tool enforces at save (E3-11): checked here too, where the
// context allows, so a broken file is refused at preview instead of failing at save.
// Room ids are a district letter A-C plus 1-99 (customRoomIds); drawing/block names are
// what the Art editor accepts (NAME_RE); sky stops and palette colours are hex.
const ROOM_ID_RE = /^[ABC][0-9]{1,2}$/;
const DRAWING_NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const ITEM_LAYERS = ['sky', 'back', 'front'];
const TILE_GLYPHS = new Set([...'#.%X=^v<>~AGHY:rnoSlgmkjuicpeatqhfwzdbyxsRMBLKPF123456789']);
const isHexColor = v => typeof v === 'string' && HEX_RE.test(v);
const validRects = rects => Array.isArray(rects) && rects.length > 0
  && rects.every(r => Array.isArray(r) && r.length >= 4 && r.slice(0, 4).every(Number.isInteger) && r[0] >= 0 && r[1] >= 0 && r[2] >= 1 && r[3] >= 1);
// One drawing's frames: non-empty grids, every row the same non-zero length, every frame the
// same size (E3-3/E3-12: a zero-width or uneven frame crashes or silently misdraws).
const framesBroken = frames => !Array.isArray(frames) || !frames.length
  || frames.some(f => !Array.isArray(f) || !f.length || f.some(r => typeof r !== 'string' || !r.length || r.length !== f[0].length))
  || frames.some(f => f[0].length !== frames[0][0].length || f.length !== frames[0].length);

// Structural and self-contained semantic checks on editor data. Returns plain-English
// problems ([] means fine). Callers that know the shipped rooms may pass
// { shippedRooms, knownRooms }: door endpoints, overrides and art-layer rooms are then
// checked against them (E3-11); without them only the room-id pattern is checked, since a
// door to a shipped room (A3) is legitimate in a file that does not carry that room.
export function validateShareData(data, { shippedRooms, knownRooms, knownSprites } = {}) {
  const errors = [];
  if (!isObj(data)) return ['That file does not hold editor work.'];
  // A "__proto__" key anywhere (a hand-made file) must be refused, never stored.
  const scanProto = (v, depth) => {
    if (errors.length > 40 || depth > 30 || !v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (k === '__proto__') errors.push('A name called "__proto__" cannot be used. Remove it and try again.');
      else scanProto(x, depth + 1);
    }
  };
  scanProto(data, 0);
  for (const k of SECTIONS) {
    if (data[k] !== undefined && !isObj(data[k])) errors.push(`The “${k}” part is broken: it should be a list of names.`);
  }
  if (data.doors !== undefined && !Array.isArray(data.doors)) errors.push('The doors part is broken: it should be a list.');
  // Drawings already owned locally (when the caller knows them): a foe/block/reskin/item may
  // legitimately name one that is not in this file (E3-9), but not one that exists nowhere.
  const spriteKnown = knownSprites ? new Set([...knownSprites, ...(isObj(data.sprites) ? Object.keys(data.sprites) : [])]) : null;
  const drawingThere = n => !spriteKnown || spriteKnown.has(n);
  const knownBase = knownRooms || shippedRooms;
  const known = knownBase ? new Set([...knownBase, ...(isObj(data.rooms) ? Object.keys(data.rooms) : []), ...(isObj(data.overrides) ? Object.keys(data.overrides) : [])]) : null;
  if (Array.isArray(data.doors)) {
    data.doors.forEach((d, i) => {
      if (!Array.isArray(d) || d.length < 2 || typeof d[0] !== 'string' || typeof d[1] !== 'string' || BAD_ROOM_IDS.has(d[0]) || BAD_ROOM_IDS.has(d[1]))
        errors.push(`Door ${i + 1} is broken: it should name two rooms.`);
      else if (d[0] === d[1])
        errors.push(`Door ${i + 1} is broken: a room cannot have a door to itself.`);
      else if (!ROOM_ID_RE.test(d[0]) || !ROOM_ID_RE.test(d[1]))
        errors.push(`Door ${i + 1} is broken: “${d[0]}” or “${d[1]}” is not a room name.`);
      else if (known && (!known.has(d[0]) || !known.has(d[1])))
        errors.push(`Door ${i + 1} is broken: it names a room that does not exist.`);
      else if (d[2] !== undefined && !isObj(d[2]))
        errors.push(`Door ${i + 1} is broken: its settings should be a list of name-and-value pairs.`);
      else if (isObj(d[2])) {
        for (const k of ['cell', 'off', 'size']) {
          const v = d[2][k];
          if (v == null) continue;
          if (!Number.isInteger(v) || (k === 'size' ? v < 1 : v < 0))
            errors.push(`Door ${i + 1} is broken: its ${k} should be a whole number (${k === 'size' ? 'at least 1' : '0 or more'}).`);
        }
      }
    });
  }
  const checkMap = (entry, where) => {
    if (!isObj(entry)) { errors.push(`${where} is broken.`); return; }
    if (entry.map !== undefined && (!Array.isArray(entry.map) || entry.map.some(r => typeof r !== 'string')))
      errors.push(`${where} has a broken room picture: its rows should be text.`);
  };
  const checkRoomIds = (section, label) => {
    if (!isObj(data[section])) return;
    for (const id of Object.keys(data[section])) if (BAD_ROOM_IDS.has(id) || !ROOM_ID_RE.test(id)) errors.push(`${label} “${id}” cannot be used as a room name.`);
  };
  checkRoomIds('rooms', 'New room');
  checkRoomIds('overrides', 'Changed room');
  checkRoomIds('scenery', 'Art layers for room');
  if (shippedRooms) {
    const shipped = new Set(shippedRooms);
    if (isObj(data.overrides)) for (const id of Object.keys(data.overrides))
      if (ROOM_ID_RE.test(id) && !shipped.has(id)) errors.push(`Changed room ${id} is not a shipped room: only the game's own rooms can be repainted.`);
    if (isObj(data.scenery)) for (const id of Object.keys(data.scenery))
      if (ROOM_ID_RE.test(id) && !shipped.has(id) && !(isObj(data.rooms) && Object.hasOwn(data.rooms, id)) && !(known && known.has(id)))
        errors.push(`Art layers in room ${id} are for a room that does not exist.`);
  }
  if (isObj(data.rooms)) for (const [id, r] of Object.entries(data.rooms)) {
    checkMap(r, `New room ${id}`);
    if (!isObj(r)) continue;
    if (!validRects(r.rects)) errors.push(`New room ${id} has no proper place on the map: it needs rects like [[1, 11, 1, 1]].`);
    else if (Array.isArray(r.map) && r.map.every(row => typeof row === 'string')) {
      // The map spans the bounding box of the room's cells (30 x 17 tiles each, layout.js).
      const cols = (Math.max(...r.rects.map(x => x[0] + x[2])) - Math.min(...r.rects.map(x => x[0]))) * 30;
      const rows = (Math.max(...r.rects.map(x => x[1] + x[3])) - Math.min(...r.rects.map(x => x[1]))) * 17;
      if (r.map.length !== rows || r.map.some(row => row.length !== cols))
        errors.push(`New room ${id} has the wrong map size: for its place it must be ${cols} x ${rows} tiles.`);
    }
    if (Array.isArray(r.map)) {
      let badGlyph = null;
      for (const row of r.map) { if (typeof row !== 'string') continue; for (const ch of row) if (!TILE_GLYPHS.has(ch) && badGlyph === null) badGlyph = ch; }
      if (badGlyph !== null) errors.push(`New room ${id} has an unknown tile character '${badGlyph}' in its map.`);
    }
    if (r.entries !== undefined && !isObj(r.entries)) errors.push(`New room ${id} is broken: its entries should be a list of named things.`);
    if (r.params !== undefined && !isObj(r.params)) errors.push(`New room ${id} is broken: its settings (params) should be named values.`);
  }
  if (isObj(data.overrides)) for (const [id, r] of Object.entries(data.overrides)) {
    checkMap(r, `Changed room ${id}`);
    if (isObj(r) && r.params !== undefined && !isObj(r.params)) errors.push(`Changed room ${id} is broken: its settings (params) should be named values.`);
  }
  if (isObj(data.foes)) for (const [g, f] of Object.entries(data.foes)) {
    if (!/^[1-9]$/.test(g)) errors.push(`Enemy ${g} is broken: enemy slots are numbered 1 to 9.`);
    else if (!isObj(f)) errors.push(`Enemy ${g} is broken.`);
    else if (f.sprite !== undefined && typeof f.sprite !== 'string') errors.push(`Enemy ${g} is broken: its drawing should be a name.`);
    else if (f.name !== undefined && typeof f.name !== 'string') errors.push(`Enemy ${g} is broken: its name should be text.`);
    else if (f.sprite && !drawingThere(f.sprite)) errors.push(`Enemy ${g} is broken: no drawing called '${f.sprite}'.`);
  }
  if (isObj(data.sprites)) for (const [n, s] of Object.entries(data.sprites)) {
    if (n === '__proto__') continue; // already reported by the scan above
    if (!DRAWING_NAME_RE.test(n)) errors.push(`Drawing “${n}” has a name that cannot be used: lower-case letters, digits and _, starting with a letter.`);
    if (!isObj(s)) { errors.push(`Drawing “${n}” is broken.`); continue; }
    if (!isObj(s.palette) || Object.values(s.palette).some(v => v !== null && !isHexColor(v)))
      errors.push(`Drawing “${n}” has a broken colour list.`);
    if (framesBroken(s.frames))
      errors.push(`Drawing “${n}” has broken pictures.`);
    if (s.fps !== undefined && !(Number.isFinite(s.fps) && s.fps > 0))
      errors.push(`Drawing “${n}” has a broken speed (fps): it should be a number.`);
  }
  if (isObj(data.blocks)) for (const [n, b] of Object.entries(data.blocks)) {
    if (n === '__proto__') continue;
    if (!DRAWING_NAME_RE.test(n)) errors.push(`Block “${n}” has a name that cannot be used: lower-case letters, digits and _, starting with a letter.`);
    if (!isObj(b)) { errors.push(`Block “${n}” is broken.`); continue; }
    if (b.art !== undefined && typeof b.art !== 'string') errors.push(`Block “${n}” is broken: its drawing should be a name.`);
    else if (b.art && !drawingThere(b.art)) errors.push(`Block “${n}” is broken: no drawing called '${b.art}'.`);
    if (b.base !== undefined && typeof b.base !== 'string') errors.push(`Block “${n}” is broken: its tile should be a character.`);
  }
  if (isObj(data.scenery)) for (const [id, sc] of Object.entries(data.scenery)) {
    if (BAD_ROOM_IDS.has(id)) continue;
    const where = `Art layers in room ${id}`;
    if (!isObj(sc)) { errors.push(`${where} are broken.`); continue; }
    if (sc.sky !== undefined && !(Array.isArray(sc.sky) && sc.sky.length >= 1 && sc.sky.length <= 2 && sc.sky.every(isHexColor)))
      errors.push(`${where} have broken sky colours: the sky should be one or two hex colours.`);
    if (sc.items !== undefined && (!Array.isArray(sc.items) || sc.items.some(it => !isObj(it))))
      errors.push(`${where} are broken: their pictures should be a list.`);
    if (Array.isArray(sc.items)) for (const it of sc.items) {
      if (!isObj(it)) continue;
      if (it.layer !== undefined && !ITEM_LAYERS.includes(it.layer))
        errors.push(`${where} are broken: a picture's layer should be sky, back or front.`);
      for (const k of ['x', 'y', 'fps', 'scale', 'alpha', 'depth', 'repeat'])
        if (it[k] !== undefined && !Number.isFinite(it[k]))
          errors.push(`${where} are broken: a picture's ${k} should be a number.`);
      if (it.art && !it.effect && !drawingThere(it.art))
        errors.push(`${where} are broken: no drawing called '${it.art}'.`);
    }
    if (sc.tiles !== undefined && (!isObj(sc.tiles) || Object.values(sc.tiles).some(v => typeof v !== 'string')))
      errors.push(`${where} are broken: their tiles should name blocks.`);
  }
  if (isObj(data.reskins)) for (const [k, v] of Object.entries(data.reskins)) {
    if (k === '__proto__') continue;
    if (typeof v !== 'string') errors.push(`Redrawn game art “${k}” is broken: it should name a drawing.`);
    else if (v && !drawingThere(v)) errors.push(`Redrawn game art “${k}” is broken: no drawing called '${v}'.`);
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
export function parseShareFile(text, opts = {}) {
  const fail = errors => ({ ok: false, errors: Array.isArray(errors) ? errors : [errors] });
  // Files saved by Windows Notepad often start with a byte-order mark.
  const body = typeof text === 'string' ? text.replace(/^\uFEFF/, '') : text;
  if (typeof body !== 'string' || !body.trim()) return fail('That file is empty. Choose a shared map file (.jump-map.json).');
  let parsed;
  try { parsed = JSON.parse(body); } catch (e) { return fail(`That file is not a shared map: it is not valid JSON (${e.message}).`); }
  if (!isObj(parsed)) return fail('That file is not a shared map: it should be a JUMP map file (.jump-map.json).');

  let rawData = null, header = null;
  if (parsed.kind !== undefined || parsed.format !== undefined || 'data' in parsed || 'header' in parsed) {
    if (parsed.kind !== undefined && parsed.kind !== SHARE_KIND)
      return fail('That file is not a JUMP shared map. Choose a file that ends in .jump-map.json.');
    if (parsed.format !== undefined && typeof parsed.format !== 'number')
      return fail('That shared map has a broken file version. Choose a file that ends in .jump-map.json.');
    if (parsed.format !== undefined && parsed.format !== SHARE_FORMAT)
      return fail(`That shared map uses a newer file version (${parsed.format}). Update JUMP, then open it again.`);
    if (!isObj(parsed.data)) return fail('That shared map is broken: the rooms and drawings are missing.');
    rawData = parsed.data; header = parsed.header;
  } else if (SECTIONS.some(k => k in parsed) || 'doors' in parsed || 'version' in parsed) {
    if (parsed.version !== undefined && parsed.version !== 1)
      return fail(typeof parsed.version === 'number' && parsed.version > 1
        ? `That file uses a newer file version (${parsed.version}). Update JUMP, then open it again.`
        : 'That file does not hold editor work: its file version is broken.');
    rawData = parsed; // a plain editor export (jump-editor-data.json) still opens
  } else {
    return fail('That file is not a shared map. Choose a file that ends in .jump-map.json, or an editor export.');
  }

  const errors = validateShareData(rawData, opts);
  if (errors.length) return fail([`That shared map is broken, so nothing was added:`, ...errors.slice(0, 8)]);
  // A file holding nothing at all must not preview as a successful "0 rooms" import
  // (and, in the Room editor, must never be able to Replace your rooms with empty ones).
  const count = SECTIONS.reduce((n, k) => n + (isObj(rawData[k]) ? Object.keys(rawData[k]).length : 0), 0)
    + (Array.isArray(rawData.doors) ? rawData.doors.length : 0);
  if (!count) return fail('That file holds no editor work (no rooms, drawings, enemies or blocks), so nothing was added.');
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
