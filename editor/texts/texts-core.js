// JUMP developer tool: the Text editor's pure logic (no DOM, so tests can run it in Node).
//
// Where writing lives in the game today:
//   signs       'S' glyph, params.S[index] is a string or { keys, pad } (js/works/rooms.js, run.js).
//               The HUD draws it with drawTextPanel (js/ui/text.js, js/ui/hud.js drawMessage).
//   lore plates 'i' glyph, params.i[index] is an id into LORE (js/works/lore.js); the game shows
//               LORE[id] || id, so a literal string is shown as-is. That fallback is what lets a
//               user room (or an edited shipped room) carry its own plate text in params.i.
//   NPCs        'n' glyph, params.n[index] is an id into NPCS (js/works/lore.js). There is no
//               editor override for NPC lines, so they are listed read-only.
//
// Editing therefore only ever writes params, in the sections the Room editor already saves:
// rooms (your new rooms) and overrides (shipped rooms you already repainted). A shipped room
// with no override stays read-only until the user clicks "Make my own copy of these words"
// (BEG-12): copyRoomOverride then pins its map into overrides — the same thing repainting the
// room saves — because a params-only override fails the author tool's map check. The shipped
// room itself is never touched; the copy is editable in the same sitting.

const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

// A params list as the game reads it (E4-7): hand-saved data may hold a bare string (its first
// sign's words) or an object with numeric keys instead of a list. A string is its first entry,
// a numeric-keyed object becomes a list by index, anything else is no entries.
export function paramList(params, glyph) {
  const v = params && params[glyph];
  if (Array.isArray(v)) return [...v];
  if (typeof v === 'string') return v ? [v] : [];
  if (v && typeof v === 'object') {
    const out = [];
    for (const k of Object.keys(v).filter(k => /^\d+$/.test(k)).sort((a, b) => a - b)) out[+k] = v[k];
    return out;
  }
  return [];
}

// The sizes the game draws in, in game units (a 480 x 270 view at scale 1).
// Signs: js/ui/hud.js MESSAGE_WIDTH 280, MESSAGE_TOP 30; drawTextPanel pads by 0.6 * size.
// Dialog (lore plates and NPC talk): js/works/view/render.js drawDialog, W 380, portrait 46, pad 10.
export const VIEW = { w: 480, h: 270 };
export const FONT_SIZE = 11; // fontSize() at scale 1 (js/ui/theme.js never goes below 11)
export const SIGN_BOX = { maxWidth: 280, top: 30 };
export const DIALOG_BOX = { width: 380, portrait: 46, pad: 10 };

export const KIND_LABEL = { sign: 'Sign', lore: 'Lore plate', npc: 'NPC' };
export const SOURCE_LABEL = {
  yours: 'your room',
  edited: 'your edited room',
  shipped: 'shipped with the game',
};

// --- sign params ------------------------------------------------------------------------------
// A sign param is a string, or { keys, pad } (keyboard words / gamepad words), or { text }.
export function normalizeSign(param) {
  if (typeof param === 'string') return { keys: param, pad: param, variant: false };
  if (param && typeof param === 'object') {
    const keys = param.keys ?? param.text ?? '';
    const pad = param.pad ?? keys;
    return { keys: String(keys), pad: String(pad), variant: Object.hasOwn(param, 'pad') || Object.hasOwn(param, 'keys') };
  }
  return { keys: '', pad: '', variant: false };
}

// --- which map and params a room effectively uses -----------------------------------------------
export function effectiveMap(id, shippedMaps, data) {
  const d = data || {};
  return (d.rooms && d.rooms[id] && d.rooms[id].map) || (d.overrides && d.overrides[id] && d.overrides[id].map) || (shippedMaps && shippedMaps[id]) || null;
}
export function effectiveParams(id, shippedMeta, data) {
  const d = data || {};
  if (d.rooms && d.rooms[id]) return (d.rooms[id].params && clone(d.rooms[id].params)) || {};
  if (d.overrides && d.overrides[id] && d.overrides[id].params) return clone(d.overrides[id].params);
  return clone((shippedMeta && shippedMeta[id] && shippedMeta[id].params) || {});
}
const sourceOf = (id, data) => {
  if (data && data.rooms && data.rooms[id]) return 'yours';
  if (data && data.overrides && data.overrides[id]) return 'edited';
  return 'shipped';
};

// All the writing in the game, grouped by room (the caller keeps the order).
// shippedMaps/shippedMeta: the game's own maps and room params ({ [id]: { name, params } }).
// lore/npcs: js/works/lore.js LORE and NPCS. data: the editor data (js/works/custom-data.js shape).
export function collectTexts({ shippedMaps = {}, shippedMeta = {}, lore = {}, npcs = {}, data = {}, roomOrder = null } = {}) {
  // Malformed or missing inputs read as empty instead of throwing (E6-10): this runs at
  // page boot on whatever is on disk, so a hand-edited custom-data.js with a null section
  // or a non-string map row must list what it can, never kill the Writing page.
  shippedMaps = shippedMaps || {};
  shippedMeta = shippedMeta || {};
  lore = lore || {};
  npcs = npcs || {};
  data = data || {};
  const ids = [];
  const seen = new Set();
  const add = id => { if (id && !seen.has(id)) { seen.add(id); ids.push(id); } };
  (roomOrder || []).forEach(add);
  Object.keys(shippedMaps).forEach(add);
  Object.keys(shippedMeta).forEach(add);
  Object.keys((data && data.rooms) || {}).forEach(add);
  Object.keys((data && data.overrides) || {}).forEach(add);

  const out = [];
  for (const room of ids) {
    const map = effectiveMap(room, shippedMaps, data);
    if (!map) continue;
    const metaObj = o => (o && typeof o === 'object') ? o : {};
    const meta = { name: room, ...metaObj(shippedMeta[room]), ...metaObj(data.rooms && data.rooms[room]) };
    const roomName = typeof meta.name === 'string' && meta.name ? meta.name : room;
    const params = effectiveParams(room, shippedMeta, data);
    const source = sourceOf(room, data);
    const counters = {};
    const nth = ch => { counters[ch] = (counters[ch] || 0) + 1; return counters[ch] - 1; };
    const base = { room, roomName, source, sourceLabel: SOURCE_LABEL[source] };
    // A map that is not a list of rows has no writing to list; a non-string row is
    // skipped (an array row of single characters still reads as its characters).
    const rows = Array.isArray(map) ? map : [];
    for (let r = 0; r < rows.length; r++) {
      const rawRow = rows[r];
      const row = typeof rawRow === 'string' ? rawRow
        : Array.isArray(rawRow) ? rawRow.map(v => typeof v === 'string' ? v : '').join('') : null;
      if (row === null) continue;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === 'S') {
          const index = nth('S'), s = normalizeSign(paramList(params, 'S')[index]);
          out.push({
            ...base, key: `${room}|S|${index}`, kind: 'sign', glyph: 'S', index, col: c, row: r,
            label: `Sign ${index + 1}`, speaker: 'Sign',
            text: s.keys, padText: s.pad, hasPadVariant: s.variant && s.pad !== s.keys,
            editable: source !== 'shipped',
          });
        } else if (ch === 'i') {
          const index = nth('i'), param = paramList(params, 'i')[index];
          const isId = typeof param === 'string' && Object.hasOwn(lore, param);
          out.push({
            ...base, key: `${room}|i|${index}`, kind: 'lore', glyph: 'i', index, col: c, row: r,
            label: `Lore plate ${index + 1}`, speaker: 'Plate',
            text: param === undefined || param === null ? '' : String(isId ? lore[param] : param),
            loreId: isId ? param : null, rawParam: param ?? null,
            editable: source !== 'shipped',
          });
        } else if (ch === 'n') {
          const index = nth('n'), npcId = paramList(params, 'n')[index];
          const def = npcId && Object.hasOwn(npcs, npcId) ? npcs[npcId] : null;
          if (!def) {
            out.push({
              ...base, key: `${room}|n|${index}`, kind: 'npc', glyph: 'n', index, col: c, row: r,
              label: `NPC ${index + 1}`, speaker: String(npcId || 'Unknown NPC'), npcId: npcId || null,
              text: '', lineLabel: 'unknown NPC id', editable: false,
            });
            continue;
          }
          let n = 0;
          (Array.isArray(def.talk) ? def.talk : []).forEach((page, p) => (Array.isArray(page) ? page : []).forEach((line, l) => {
            out.push({
              ...base, key: `${room}|n|${index}|talk|${p}|${l}`, kind: 'npc', glyph: 'n', index, col: c, row: r,
              label: def.name, speaker: def.name, npcId, text: String(line),
              lineLabel: `line ${++n} of ${def.name}`, editable: false,
            });
          }));
          (Array.isArray(def.react) ? def.react : []).forEach((re, p) => (re && Array.isArray(re.lines) ? re.lines : []).forEach((line, l) => {
            out.push({
              ...base, key: `${room}|n|${index}|react|${p}|${l}`, kind: 'npc', glyph: 'n', index, col: c, row: r,
              label: def.name, speaker: def.name, npcId, text: String(line),
              lineLabel: `line ${++n} of ${def.name} (after ${re.flag})`, editable: false,
            });
          }));
        }
      }
    }
  }
  return out;
}

// --- wrapping and length, against the game's own boxes -------------------------------------------
// The same greedy wrap as wrapText (js/ui/text.js): split on single spaces, join with one space.
export function wrapLines(text, maxWidth, measure) {
  const lines = [];
  let line = '';
  for (const word of String(text ?? '').split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// measure: fn(string) -> pixel width at the game font. A sign panel grows downward from
// MESSAGE_TOP; it is too long when it would run past the bottom of the 270-tall view, or when
// one word alone is wider than the box (wrapText leaves such a word sticking out).
export function assessSign(text, measure, size = FONT_SIZE) {
  const pad = Math.round(size * 0.6), lh = Math.round(size * 1.35);
  const inner = SIGN_BOX.maxWidth - pad * 2;
  const words = String(text ?? '').split(' ').filter(Boolean);
  const longWords = words.filter(w => measure(w) > inner);
  const lines = wrapLines(text, inner, measure);
  const height = lines.length ? lines.length * lh + pad * 2 - (lh - size) : 0;
  const maxHeight = VIEW.h - SIGN_BOX.top;
  return {
    lines, lineCount: lines.length, height, maxHeight, innerWidth: inner,
    longWords, tooLong: height > maxHeight || longWords.length > 0,
  };
}

// A dialog page (lore plate or NPC line): drawDialog grows the box up from the bottom of the
// view; it is too long when the box would start above the top of the view.
export function assessDialog(text, measure, size = FONT_SIZE) {
  const pad = DIALOG_BOX.pad * (size / FONT_SIZE); // pad is 10 at scale 1, grows with the font
  const lh = Math.round(size * 1.4);
  const inner = DIALOG_BOX.width - DIALOG_BOX.portrait - pad * 3;
  const words = String(text ?? '').split(' ').filter(Boolean);
  const longWords = words.filter(w => measure(w) > inner);
  const lines = wrapLines(text, inner, measure);
  const height = Math.max(DIALOG_BOX.portrait + pad * 2 - 4, Math.round(size * 1.6) + lines.length * lh + pad * 2 + 6);
  const maxHeight = VIEW.h - size - 18;
  return {
    lines, lineCount: lines.length, height, maxHeight, innerWidth: inner,
    longWords, tooLong: height > maxHeight || longWords.length > 0,
  };
}
export const assessText = (kind, text, measure, size) =>
  kind === 'sign' ? assessSign(text, measure, size) : assessDialog(text, measure, size);

// --- gentle spell help (no network, no dictionary) ------------------------------------------------
export function spellHints(text) {
  const hints = [];
  const t = String(text ?? '');
  if (!t.trim()) return [{ type: 'empty', message: 'This text is empty. The player will see nothing here.' }];
  const repeated = /\b([A-Za-z']+)[ ,]+(\1)\b/i.exec(t) || /\b([A-Za-z']+)\s+\1\b/i.exec(t);
  if (repeated) hints.push({ type: 'repeated', message: `The word “${repeated[1]}” appears twice in a row. Worth a look.` });
  if (/ {2,}/.test(t)) hints.push({ type: 'spaces', message: 'There are two spaces in a row somewhere.' });
  if (/^\s|\s$/.test(t)) hints.push({ type: 'edges', message: 'There is a stray space at the start or end.' });
  const trimmed = t.trim();
  if (!/[.!?…]["”'’)]?$/.test(trimmed)) {
    hints.push({ type: 'punctuation', message: 'This does not end with punctuation. That is fine for a heading or a pause.' });
  }
  return hints;
}

// --- search ----------------------------------------------------------------------------------------
export function searchTexts(entries, query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return entries.slice();
  return entries.filter(e =>
    [e.text, e.padText, e.room, e.roomName, e.label, e.speaker, KIND_LABEL[e.kind]].some(v => String(v ?? '').toLowerCase().includes(q)));
}

// --- make a shipped room's writing your own (BEG-12) -------------------------------------------------
// A shipped room stays read-only until the user opts in: copyRoomOverride copies the shipped
// map and params into overrides[room] — exactly the shape repainting the room in the Room
// editor saves (a params-only override would fail the author tool's map check), so the copy
// is immediately saveable and the shipped room itself is untouched. Returns a copy of the
// data (input untouched) and whether an override was made: false when the room is already
// the user's, already overridden, or has no shipped map to copy.
export function copyRoomOverride(data, room, { shippedMaps = {}, shippedMeta = {} } = {}) {
  const out = clone(data) || {};
  out.rooms = out.rooms || {};
  out.overrides = out.overrides || {};
  if (out.rooms[room] || out.overrides[room]) return { data: out, created: false };
  const map = shippedMaps && shippedMaps[room];
  if (!Array.isArray(map) || !map.length) return { data: out, created: false };
  out.overrides[room] = { map: clone(map), params: clone((shippedMeta[room] && shippedMeta[room].params) || {}) };
  return { data: out, created: true };
}

// Which of a Texts save's edits are still pending afterwards (PER-2): the edits sent with the
// save (the `sent` snapshot, a Map of key -> { text?, padText? }) are done; an entry typed over
// while the save was in flight differs from what was sent and stays pending, so it is saved by
// the next save instead of being thrown away while the footer says "saved".
export function pendingEdits(edits, sent) {
  const same = (a, b) => {
    if (!a || !b) return a === b;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if (a[k] !== b[k]) return false;
    return true;
  };
  const out = new Map();
  for (const [key, value] of edits || []) if (!sent || !same(value, sent.get(key))) out.set(key, value);
  return out;
}

// --- saving edits back into params -------------------------------------------------------------------
// edits: [{ room, kind: 'sign' | 'lore', index, text, padText? }]. Only rooms the user owns
// (new rooms, or shipped rooms with an override) are written; anything else is skipped and
// reported. For an edited shipped room with no params yet, the shipped room's full params are
// copied first, because an override's params replace the shipped ones wholesale in the game.
// Returns { data, changed: { rooms, overrides }, skipped } with data a copy (input untouched).
export function applyEdits(data, edits, { shippedMeta = {}, lore = {} } = {}) {
  const out = clone(data) || {};
  out.rooms = out.rooms || {};
  out.overrides = out.overrides || {};
  const skipped = [];
  const changed = { rooms: false, overrides: false };
  for (const edit of edits || []) {
    const { room, kind, index } = edit;
    const glyph = kind === 'sign' ? 'S' : kind === 'lore' ? 'i' : null;
    if (!glyph || !Number.isInteger(index) || index < 0) { skipped.push(edit); continue; }
    let holder = null, section = null;
    if (out.rooms[room]) { holder = out.rooms[room]; section = 'rooms'; }
    else if (out.overrides[room]) {
      holder = out.overrides[room]; section = 'overrides';
      if (!holder.params) holder.params = clone((shippedMeta[room] && shippedMeta[room].params) || {});
    } else { skipped.push(edit); continue; }
    if (!holder.params || typeof holder.params !== 'object' || Array.isArray(holder.params)) holder.params = {};
    const arr = paramList(holder.params, glyph);
    holder.params[glyph] = arr;
    while (arr.length <= index) arr.push('');
    if (kind === 'sign') {
      const orig = arr[index];
      const norm = normalizeSign(orig);
      const keys = String(edit.text ?? '');
      const pad = edit.padText !== undefined ? String(edit.padText) : norm.pad;
      if (orig && typeof orig === 'object' && norm.variant) arr[index] = { keys, pad };
      else if (edit.padText !== undefined && pad !== keys) arr[index] = { keys, pad };
      else arr[index] = keys;
    } else {
      // Keep a shipped lore id as the id while the words are unchanged; store literal words
      // when they were changed (the game shows LORE[id] || id, so literal text displays).
      if (!(typeof arr[index] === 'string' && Object.hasOwn(lore, arr[index]) && lore[arr[index]] === String(edit.text ?? ''))) arr[index] = String(edit.text ?? '');
    }
    changed[section] = true;
  }
  return { data: out, changed, skipped };
}
