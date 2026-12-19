// JUMP developer editors: one-file map sharing (pure logic + a small download dialog).
//
// buildShareFile(data, {...}) wraps the user's editor data (the same shape as
// js/works/custom-data.js / an editor export) in a single .jump-map.json file with a small
// header. parseShareFile(text) reads it back (or a plain editor export), validates it and
// refuses broken files with plain messages. Personal details are stripped: no file paths,
// no e-mail addresses. The author nickname is only ever what the user typed in the dialog.
// summarizeData(data) counts rooms, drawings and enemies for the preview.
// Pure data in/out (also used by tests in Node); DOM is only touched by askShareDetails()
// and downloadShareFile(), which are only called in the browser. The catalogues below are
// the game's own (js/works/custom/custom.js and friends), read so this preview gate can
// refuse what the author gate would refuse at save, instead of showing a fine preview for
// a file the whole of which then fails to save (E4-4).
import { FOE_BASES, BLOCK_BASES, FOE_GLYPH_POOL, foeHpCap, foeTier, GAME_BOSSES, WORLD_RE } from '../../js/works/custom/custom.js';
import { foeParamOk } from './foe-core.js';
import { GAME_ENEMIES } from './game-things.js';
import { unsealedGateComponents, gateComponents } from '../../js/works/world/gate-seal.js';
import { animErrors } from '../../js/works/custom/art-anim.js';
import { drawingKeyErrors, isHexColour } from '../../js/works/custom/drawing-check.js';
import { BOSS_MOVES, BOSS_FIGHT_LIMITS } from '../../js/works/bosses/moves.js';
import { roomSoundErrors } from '../../js/works/world/room-sound.js';
import { RECTS } from '../../js/works/world/layout.js';
import { EFFECTS } from '../../js/works/art/astra/library.js';
import { duplicateJsonKeys } from './json-keys.js';
import { GAME_FOE_GLYPHS } from '../../js/works/foes/glyphs.js';
import { FIT_MODES, REPEAT_MAX } from '../../js/works/view/layer-fit.js';

export const SHARE_KIND = 'jump-shared-map';
export const SHARE_FORMAT = 1;

const SECTIONS = ['rooms', 'overrides', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];
const clone = o => JSON.parse(JSON.stringify(o));
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

// Same address shapes as tools/works/personal.mjs (D6-7): any-script letters
// and combining marks, a quoted local part, and underscore domain labels --
// an ASCII-only class left a Unicode prefix of the address behind. The final
// domain label must hold a letter so data tokens like score velocities
// (digits before and after the at-sign, for example 8@0.55) are not mistaken
// for addresses (R-PLAY-4).
const EMAIL_RE = /(?:[\p{L}\p{M}\p{N}._%+~'-]+|"[^"\r\n]+")@[\p{L}\p{M}\p{N}_-]+(?:\.[\p{L}\p{M}\p{N}_-]+)*\.(?=[\p{L}\p{M}\p{N}_-]*\p{L})[\p{L}\p{M}\p{N}_-]{2,}/gu;
// Home paths in either slash direction (a backslash or drive-relative form counts
// too, D5-17's sibling here), plus a relative home-or-Users path at a word boundary.
// Also UNC paths (\\server\share\…) and backslash-separated relative Windows paths
// (Documents\JUMP-work\my-work.json), which no earlier alternative matched even
// though a shared file promises no file paths at all (E6-12). A generic backslash
// path needs at least two separators so a stray backslash in ordinary text survives;
// a Documents path needs only one, in either slash direction.
const PATH_RE = /(?:[A-Za-z]:[/\\]*Users[/\\][^\s"'<>]+|[A-Za-z]:\\[^\s"'<>]+|[/\\](?:home|Users|tmp|var|etc)[/\\][^\s"'<>]+|(?<![\w./\\-])(?:home|Users)[/\\][^\s"'<>]+|\\\\[^\s"'<>]+|(?<![\w./\\-])[A-Za-z0-9_.\-]+(?:\\[A-Za-z0-9_.\-]+){2,}|(?<![\w./\\-])Documents[/\\][^\s"'<>]+)/g;

// Remove anything personal from a value: e-mail addresses and file paths in strings go,
// and keys that look like paths / addresses are dropped entirely. Nesting past 60 levels
// (no real editor data goes anywhere near that) is dropped instead of recursing until
// the stack gives out (E7-3). Tile rows and drawing rows pass through exactly as they are
// (E7-10): the `frames`/`map` subtrees are handed down with rawRows set, because a row is
// pixel data, not prose -- a row that merely looks like a path (the palette may use '/' as
// a key) used to be blanked, leaving uneven frames that then refused to reopen.
const STRIP_MAX_DEPTH = 60;
export function stripPersonal(value, rawRows = false) {
  const strip = (v, depth, raw) => {
    if (typeof v === 'string') {
      if (raw) return v;
      // Only text that really held an address or a path is touched.
      const s = v.replace(EMAIL_RE, '').replace(PATH_RE, '');
      return s === v ? v : s.replace(/\s{2,}/g, ' ').trim();
    }
    if (Array.isArray(v)) return depth >= STRIP_MAX_DEPTH ? [] : v.map(x => strip(x, depth + 1, raw));
    if (isObj(v)) {
      if (depth >= STRIP_MAX_DEPTH) return {};
      const out = {};
      for (const [k, x] of Object.entries(v)) {
        // Only keys that can only mean an address or a file path; room ids and drawing names
        // (a drawing may well be called "home" or "file") are never dropped.
        if (/^(filepath|email|authoremail|owneremail)$/i.test(k)) continue;
        out[k] = strip(x, depth + 1, raw || k === 'frames' || k === 'map');
      }
      return out;
    }
    return v;
  };
  return strip(value, 0, rawRows);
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
const ITEM_LAYERS = ['sky', 'back', 'front'];
const TILE_GLYPHS = new Set([...'#.%X=^v<>~AGHY:rnoSlgmkjuiKPF123456789', ...GAME_FOE_GLYPHS]); // game enemies: js/works/foes/glyphs.js
const isHexColor = isHexColour;
const validRects = rects => Array.isArray(rects) && rects.length > 0
  && rects.every(r => Array.isArray(r) && r.length >= 4 && r.slice(0, 4).every(Number.isInteger) && r[0] >= 0 && r[1] >= 0 && r[2] >= 1 && r[3] >= 1);
// One drawing's frames: non-empty grids, every row the same non-zero length, every frame the
// same size (E3-3/E3-12: a zero-width or uneven frame crashes or silently misdraws).
const framesBroken = frames => !Array.isArray(frames) || !frames.length
  || frames.some(f => !Array.isArray(f) || !f.length || f.some(r => typeof r !== 'string' || !r.length || r.length !== f[0].length))
  || frames.some(f => f[0].length !== frames[0][0].length || f.length !== frames[0].length);
// The documented drawing limit (js/works/custom/custom.js, the Art editor): at most
// 512 x 512. Only the Art editor's own create flow enforced it, so a shared or imported
// drawing over the limit passed every gate (E6-8). Checked on well-formed frames only.
const MAX_DRAWING_PX = 512;
const framesTooBig = frames => Array.isArray(frames) && frames.length > 0
  && frames.every(f => Array.isArray(f) && f.length > 0 && typeof f[0] === 'string' && f[0].length > 0)
  && frames.some(f => f.length > MAX_DRAWING_PX || f[0].length > MAX_DRAWING_PX);
// A room's tile size from its cell rects (30 x 17 tiles a cell, layout.js); null when unknown.
const tileSize = rects => validRects(rects)
  ? { cols: (Math.max(...rects.map(x => x[0] + x[2])) - Math.min(...rects.map(x => x[0]))) * 30, rows: (Math.max(...rects.map(x => x[1] + x[3])) - Math.min(...rects.map(x => x[1]))) * 17 }
  : null;
const rectsOverlap = (ra, rb) => Array.isArray(ra) && Array.isArray(rb)
  && ra.some(([x, y, w, h]) => rb.some(([X, Y, W, H]) => x < X + W && x + w > X && y < Y + H && y + h > Y));
// The shared wall of two rooms' rects, as the author tool computes it (orient 'V'|'H' only
// that kind); null when they share none. Only the length is kept (`count`): materialising
// every cell along the wall froze the import preview for seconds on a crafted file with
// enormous rects (E7-9), and the callers only ever need the count.
function sharedWallOf(ra, rb, orient) {
  for (const [ax, ay, aw, ah] of ra) for (const [bx, by, bw, bh] of rb) {
    if (orient !== 'H' && (ax + aw === bx || bx + bw === ax)) {
      const y0 = Math.max(ay, by), y1 = Math.min(ay + ah, by + bh);
      if (y1 > y0) return { orient: 'V', count: y1 - y0 };
    }
    if (orient !== 'V' && (ay + ah === by || by + bh === ay)) {
      const x0 = Math.max(ax, bx), x1 = Math.min(ax + aw, bx + bw);
      if (x1 > x0) return { orient: 'H', count: x1 - x0 };
    }
  }
  return null;
}
// A boss fight plan, as checkFight in tools/works/custom-apply.mjs judges it; [] when fine.
function fightErrors(f, glyph) {
  const out = [], where = `Enemy ${glyph} is broken: its boss fight plan`;
  // Dormant on a non-boss (ENT-2): kept and unused, only its shape is judged — as checkFight does.
  const fight = f.fight;
  if (!isObj(fight) || !Array.isArray(fight.phases) || fight.phases.length < 1 || fight.phases.length > BOSS_FIGHT_LIMITS.maxPhases)
    return [`${where} needs 1 to ${BOSS_FIGHT_LIMITS.maxPhases} phases.`];
  let prev = Infinity;
  fight.phases.forEach((p, i) => {
    const at = `${where}, phase ${i + 1}`;
    if (!isObj(p)) { out.push(`${at} is broken.`); return; }
    if (!Number.isFinite(p.from)) out.push(`${at} needs a start health fraction.`);
    else {
      if (i === 0 && p.from !== 1) out.push(`${at} must start at full health.`);
      if (i > 0 && !(p.from >= BOSS_FIGHT_LIMITS.minFrom && p.from <= BOSS_FIGHT_LIMITS.maxFrom)) out.push(`${at} starts at a health fraction outside ${BOSS_FIGHT_LIMITS.minFrom} to ${BOSS_FIGHT_LIMITS.maxFrom}.`);
      if (!(p.from < prev)) out.push(`${at} phases must start at lower health each time.`);
      prev = p.from;
    }
    if (!Array.isArray(p.moves) || !p.moves.length) { out.push(`${at} needs moves.`); return; }
    if (p.moves.length > BOSS_FIGHT_LIMITS.maxMoves) out.push(`${at} has too many moves.`);
    p.moves.forEach((mv, j) => {
      const mat = `${at}, move ${j + 1}`;
      if (!isObj(mv)) { out.push(`${mat} is broken.`); return; }
      const spec = BOSS_MOVES[mv.move];
      if (!spec) { out.push(`${mat} names an unknown move '${mv.move}'.`); return; }
      if (spec.nLabel) {
        if (mv.n != null && (!(spec.integer ? Number.isInteger(mv.n) : Number.isFinite(mv.n)) || mv.n < spec.min || mv.n > spec.max))
          out.push(`${mat} count must be ${spec.min} to ${spec.max}.`);
      } else if (mv.n != null) out.push(`${mat} takes no count.`);
      if (mv.wait != null && !(Number.isFinite(mv.wait) && mv.wait >= 0 && mv.wait <= BOSS_FIGHT_LIMITS.maxPause))
        out.push(`${mat} pause must be 0 to ${BOSS_FIGHT_LIMITS.maxPause} seconds.`);
    });
  });
  return out;
}
// Per-placement foe tunings (ENT-7), as foeParamErrors in custom-apply.mjs judges them.
function foeParamShareErrors(id, def) {
  const out = [];
  if (!def || def.foeParams == null) return out;
  if (!isObj(def.foeParams)) return [`Room ${id} is broken: its per-enemy settings (foeParams) should be named lists.`];
  for (const [g, list] of Object.entries(def.foeParams)) {
    const where = `Room ${id} enemy ${g}`;
    if (!FOE_GLYPH_POOL.includes(g) || g.length !== 1) { out.push(`${where}: not an editor enemy glyph.`); continue; }
    if (!Array.isArray(list)) { out.push(`${where}: its settings should be a list (one per placement).`); continue; }
    list.forEach((prm, i) => { if (!foeParamOk(prm)) out.push(`${where} placement ${i + 1}: settings should be {hp, speed, damage} in range.`); });
    if (Array.isArray(def.map)) {
      const placed = def.map.reduce((n, row) => n + (typeof row === 'string' ? row.split(g).length - 1 : 0), 0);
      if (placed === 0) out.push(`${where}: the room places no ${g} to tune.`);
      else if (list.length !== placed) out.push(`${where}: has ${list.length} settings for ${placed} placed ${g}.`);
    }
  }
  return out;
}
// A new room's trap machines, as trapErrors in tools/works/custom-apply.mjs judges them.
function trapShareErrors(id, traps, size) {
  const out = [], where = `New room ${id} has broken traps:`;
  if (!Array.isArray(traps)) return [`${where} they should be a list of trap machines.`];
  const cols = size ? size.cols : Infinity, rows = size ? size.rows : Infinity;
  const inRoom = (v, max) => Number.isFinite(v) && v >= 0 && v <= max;
  traps.forEach((t, i) => {
    const at = `${where} trap ${i + 1}`;
    if (!isObj(t)) { out.push(`${at} is broken.`); return; }
    if (!['metronome', 'lantern', 'bell'].includes(t.kind)) { out.push(`${at} unknown trap kind '${t.kind}'.`); return; }
    if (!inRoom(t.c, cols) || !inRoom(t.r, rows)) out.push(`${at} its place is outside the room.`);
    if (t.kind === 'metronome') {
      if (!Number.isInteger(t.row) || t.row < 0 || t.row >= rows) out.push(`${at} the spike row must be a row of the room.`);
      if (!Array.isArray(t.bands) || !t.bands.length) out.push(`${at} needs spike bands.`);
      else for (const b of t.bands)
        if (!Array.isArray(b) || b.length !== 2 || !Number.isInteger(b[0]) || !Number.isInteger(b[1]) || b[0] < 0 || b[1] >= cols || b[1] <= b[0])
          out.push(`${at} bad spike band ${JSON.stringify(b)}.`);
    }
    if (t.kind === 'lantern') {
      const p = t.panes || {};
      if (!Number.isInteger(p.c0) || !Number.isInteger(p.c1) || !Number.isInteger(p.r) || !Number.isInteger(p.w)
        || p.c0 < 0 || p.c1 >= cols || p.c1 < p.c0 || p.r < 0 || p.r >= rows || p.w < 1)
        out.push(`${at} its panes are broken.`);
    }
  });
  return out;
}

// Structural and self-contained semantic checks on editor data. Returns plain-English
// problems ([] means fine). Callers that know the shipped rooms may pass
// { shippedRooms, knownRooms }: door endpoints, overrides and art-layer rooms are then
// checked against them (E3-11); without them only the room-id pattern is checked, since a
// door to a shipped room (A3) is legitimate in a file that does not carry that room.
// Quality rules (what saving only warns about: work still being built) are problems too, unless
// the caller passes a `quality` list to collect them in, as an import into your own work does.
export function validateShareData(data, { shippedRooms, knownRooms, knownSprites, knownBlocks, knownFoes, knownWorldStarts, quality } = {}) {
  const errors = [];
  const unfinished = quality || errors;
  if (!isObj(data)) return ['That file does not hold editor work.'];
  // A "__proto__" key anywhere (a hand-made file) must be refused, never stored.
  let deepReported = false;
  const scanProto = (v, depth) => {
    if (errors.length > 40 || !v || typeof v !== 'object') return;
    // Past 30 levels the later walks (stripPersonal and friends) would recurse without
    // bound and throw (E7-3): name it as a plain error instead of stopping silently.
    if (depth > 30) {
      if (!deepReported) { deepReported = true; errors.push('That file is nested too deeply (over 30 levels), so it cannot be opened.'); }
      return;
    }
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
  // Blocks a scenery tile may name: this file's, plus the caller's own when it says which.
  const blockThere = new Set([...(knownBlocks || []), ...(isObj(data.blocks) ? Object.keys(data.blocks) : [])]);
  const shippedSet = shippedRooms ? new Set(shippedRooms) : null;
  // Enemy digits a room tile may name: this file's foes, plus the recipient's own when the
  // caller says which (a room for a foe only the recipient has defined is fine merged, and
  // broken standalone — the author gate's allowed glyphs are exactly the defined foe digits).
  const foeDigits = new Set([...(knownFoes || []), ...(isObj(data.foes) ? Object.keys(data.foes) : [])].filter(d => FOE_GLYPH_POOL.includes(String(d)) && String(d).length === 1));
  // Tile placement rules the author gate enforces in copyMap (E5-1): P only in A1 or a
  // separate map's start room, F only outside the main map, digits only for defined foes.
  const glyphErrors = (rowsArr, where, { allowP, mainWorld }) => {
    const out = [];
    let bad = null, digit = null, hasP = false, hasF = false;
    for (const row of rowsArr) {
      if (typeof row !== 'string') continue;
      for (const ch of row) {
        if (FOE_GLYPH_POOL.includes(ch) && !foeDigits.has(ch) && digit === null) digit = ch;
        else if (!TILE_GLYPHS.has(ch) && !(FOE_GLYPH_POOL.includes(ch) && foeDigits.has(ch)) && bad === null) bad = ch;
        if (ch === 'P') hasP = true;
        if (ch === 'F') hasF = true;
      }
    }
    if (bad !== null) out.push(`${where} has an unknown tile character '${bad}' in its map.`);
    if (digit !== null) out.push(`${where} has tile '${digit}' but no enemy ${digit} is defined: add the enemy or erase the tile.`);
    if (hasP && !allowP) out.push(`${where} has the wake spawn P, which belongs to A1 only (or to the start room of a separate map).`);
    if (hasF && mainWorld) out.push(`${where} has the Goal tile F, which can only go in a room of your own map, not in The Unending Works.`);
    return out;
  };
  // A room's place and map for the door checks: its rects in this file, else a shipped
  // room's rects from the game layout (shipped rooms keep their rects in every copy).
  const roomRectsOf = id => {
    const r = isObj(data.rooms) && data.rooms[id];
    if (r && validRects(r.rects)) return r.rects;
    return RECTS[id] || null; // the game's own layout (shipped rects never change between copies)
  };
  const roomWorldOf = id => {
    const r = isObj(data.rooms) && data.rooms[id];
    if (r && typeof r.world === 'string' && WORLD_RE.test(r.world) && r.world !== 'main') return r.world;
    if (r && (r.world === undefined || (typeof r.world === 'string' && WORLD_RE.test(r.world)))) return 'main';
    return (shippedSet && shippedSet.has(id)) ? 'main' : null;
  };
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
      else if (d[2] === undefined || isObj(d[2])) {
        const o = d[2] || {};
        for (const k of ['cell', 'off', 'size']) {
          const v = o[k];
          if (v == null) continue;
          if (!Number.isInteger(v) || (k === 'size' ? v < 1 : k === 'off' ? v < 1 : v < 0))
            errors.push(`Door ${i + 1} is broken: its ${k} should be a whole number (${k === 'cell' ? '0 or more' : 'at least 1'}).`);
        }
        // Against the shared wall itself, as the author tool checks (E4-4): the opening's
        // cell must be a screen along the wall and its offset keep it inside that screen.
        // Only where both rooms' places and map are known here; a door to a room only the
        // recipient has cannot be judged in this file alone.
        const ra = roomRectsOf(d[0]), rb = roomRectsOf(d[1]);
        const wa = roomWorldOf(d[0]), wb = roomWorldOf(d[1]);
        if (wa && wb && wa !== wb) errors.push(`Door ${i + 1} is broken: the rooms are on different maps.`);
        else if (ra && rb) {
          const w = sharedWallOf(ra, rb, o.orient === 'V' || o.orient === 'H' ? o.orient : undefined);
          if (!w) errors.push(`Door ${i + 1} is broken: ${d[0]} and ${d[1]} do not share a wall.`);
          else {
            const vert = w.orient === 'V', size = o.size != null ? o.size : 4;
            const cellIdx = o.cell != null ? o.cell : (vert ? w.count - 1 : 0);
            const off = o.off != null ? o.off : (vert ? 12 : 13);
            const cellLen = vert ? 17 : 30;
            if (Number.isInteger(cellIdx) && (cellIdx < 0 || cellIdx >= w.count))
              errors.push(`Door ${i + 1} is broken: its cell ${cellIdx} is not a screen along the shared wall.`);
            else if (Number.isInteger(off) && Number.isInteger(size) && size >= 1 && (off < 1 || off > cellLen - size - 1))
              errors.push(`Door ${i + 1} is broken: its off ${off} puts the opening outside its screen along the wall.`);
          }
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
    const roomWorld = (typeof r.world === 'string' && WORLD_RE.test(r.world) && r.world !== 'main') ? r.world : 'main';
    if (Array.isArray(r.map)) errors.push(...glyphErrors(r.map, `New room ${id}`, { allowP: id === 'A1' || (r.start === true && roomWorld !== 'main'), mainWorld: roomWorld === 'main' }));
    if (shippedSet && shippedSet.has(id)) errors.push(`New room ${id} cannot be used: a shipped room already has this id.`);
    if (r.world !== undefined && (typeof r.world !== 'string' || !WORLD_RE.test(r.world)))
      errors.push(`New room ${id} is broken: its map name '${r.world}' must be lower-case letters, digits and dashes.`);
    if (r.start === true && roomWorld === 'main') errors.push(`New room ${id} is broken: only a separate map has a start room.`);
    if (r.boss != null && !GAME_BOSSES.includes(r.boss)) errors.push(`New room ${id} is broken: unknown boss '${r.boss}'.`);
    errors.push(...roomSoundErrors(id, r));
    const size = tileSize(r.rects) || (Array.isArray(r.map) && r.map.length && r.map.every(row => typeof row === 'string') ? { cols: r.map[0].length, rows: r.map.length } : null);
    if (r.traps != null) errors.push(...trapShareErrors(id, r.traps, size));
    if (r.entries != null && !isObj(r.entries)) errors.push(`New room ${id} is broken: its entries should be a list of named things.`);
    else if (isObj(r.entries)) for (const [from, ex] of Object.entries(r.entries)) {
      const where = `New room ${id} entry from ${from}`;
      const fromRoom = isObj(data.rooms) ? data.rooms[from] : null;
      const fromWorld = isObj(fromRoom) ? ((typeof fromRoom.world === 'string' && WORLD_RE.test(fromRoom.world) && fromRoom.world !== 'main') ? fromRoom.world : 'main')
        : (shippedSet && shippedSet.has(from)) ? 'main' : null;
      if (!ROOM_ID_RE.test(from)) errors.push(`${where} is broken: '${from}' is not a room name.`);
      else if (known && !known.has(from)) errors.push(`${where} is broken: no room called '${from}'.`);
      else if (fromWorld !== null && fromWorld !== roomWorld) errors.push(`${where} is broken: '${from}' is on a different map.`);
      else if (!Array.isArray(ex) || ex.length !== 2 || !ex.every(Number.isInteger))
        errors.push(`${where} is broken: an entry should be two whole tile numbers [col, row].`);
      else if (size && (ex[0] < 0 || ex[1] < 0 || ex[0] >= size.cols || ex[1] >= size.rows))
        errors.push(`${where} is broken: [${ex[0]}, ${ex[1]}] is outside the room.`);
    }
    unfinished.push(...foeParamShareErrors(id, r));
    if (r.params != null && !isObj(r.params)) errors.push(`New room ${id} is broken: its settings (params) should be named values.`);
    else if (isObj(r.params)) for (const [k, v] of Object.entries(r.params))
      if (k.length === 1 && v !== undefined && !Array.isArray(v)) errors.push(`New room ${id} is broken: its settings (params.${k}) should be a list.`);
  }
  // Two new rooms on the same cells (same map), or a new room on a shipped room's cells:
  // the author gate refuses the overlap, so the preview does too (E4-4).
  if (isObj(data.rooms)) {
    const list = Object.entries(data.rooms).filter(([, r]) => isObj(r) && validRects(r.rects));
    const worldOfR = r => (typeof r.world === 'string' && WORLD_RE.test(r.world) && r.world !== 'main') ? r.world : 'main';
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++)
      if (worldOfR(list[i][1]) === worldOfR(list[j][1]) && rectsOverlap(list[i][1].rects, list[j][1].rects))
        errors.push(`New room ${list[i][0]} overlaps ${list[j][0]} on the map.`);
    if (shippedSet) for (const [id, r] of list) {
      if (worldOfR(r) !== 'main') continue;
      for (const sid of shippedSet) if (sid !== id && RECTS[sid] && rectsOverlap(r.rects, RECTS[sid]))
        errors.push(`New room ${id} overlaps shipped room ${sid} on the map.`);
    }
  }
  // Separate maps (E5-1): exactly one start room per map in the merged work, carrying
  // exactly one P — the author gate's checkWorlds rule. A map whose start room is only
  // in the recipient's work is passed in as knownWorldStarts by the callers that know.
  if (isObj(data.rooms)) {
    const knownStarts = new Set(knownWorldStarts || []);
    const byWorld = new Map();
    for (const [id, r] of Object.entries(data.rooms)) {
      if (!isObj(r)) continue;
      const w = (typeof r.world === 'string' && WORLD_RE.test(r.world) && r.world !== 'main') ? r.world : 'main';
      if (w === 'main') continue;
      if (!byWorld.has(w)) byWorld.set(w, []);
      byWorld.get(w).push([id, r]);
    }
    for (const [w, list] of byWorld) {
      const starts = list.filter(([, r]) => r.start === true);
      if (starts.length > 1) errors.push(`Map ${w} needs exactly one start room (has ${starts.map(([id]) => id).join(', ')}).`);
      else if (starts.length === 1) {
        const [sid, sr] = starts[0];
        if (Array.isArray(sr.map)) {
          const ps = sr.map.reduce((n, row) => n + (typeof row === 'string' ? row.split('P').length - 1 : 0), 0);
          if (ps !== 1) errors.push(`New room ${sid} is the start room of map ${w}: it needs exactly one player start P (has ${ps}).`);
        }
      } else if (!knownStarts.has(w)) errors.push(`Map ${w} needs exactly one start room, and this file has none.`);
    }
  }
  if (isObj(data.overrides)) for (const [id, r] of Object.entries(data.overrides)) {
    checkMap(r, `Changed room ${id}`);
    if (isObj(data.rooms) && Object.hasOwn(data.rooms, id)) errors.push(`Changed room ${id} is not a shipped room: only the game's own rooms can be repainted.`);
    if (isObj(r)) unfinished.push(...foeParamShareErrors(id, r));
    if (isObj(r) && r.params != null && !isObj(r.params)) errors.push(`Changed room ${id} is broken: its settings (params) should be named values.`);
    else if (isObj(r) && isObj(r.params)) for (const [k, v] of Object.entries(r.params))
      if (k.length === 1 && v !== undefined && !Array.isArray(v)) errors.push(`Changed room ${id} is broken: its settings (params.${k}) should be a list.`);
    if (isObj(r) && Array.isArray(r.map) && r.map.every(row => typeof row === 'string') && RECTS[id]) {
      const size = tileSize(RECTS[id]);
      if (size && (r.map.length !== size.rows || r.map.some(row => row.length !== size.cols)))
        errors.push(`Changed room ${id} has the wrong map size: for its place it must be ${size.cols} x ${size.rows} tiles.`);
    }
    if (isObj(r) && Array.isArray(r.map)) errors.push(...glyphErrors(r.map, `Changed room ${id}`, { allowP: id === 'A1', mainWorld: true }));
    // The Works wakes in A1: an A1 repaint must keep exactly one P (author-works), judged
    // where the shipped rooms are known (E5-1 sibling of the A2-with-P case).
    if (id === 'A1' && shippedSet && shippedSet.has('A1') && isObj(r) && Array.isArray(r.map)) {
      const ps = r.map.reduce((n, row) => n + (typeof row === 'string' ? row.split('P').length - 1 : 0), 0);
      if (ps !== 1) errors.push(`Changed room A1 needs exactly one player start P (has ${ps}).`);
    }
  }
  if (isObj(data.foes)) for (const [g, f] of Object.entries(data.foes)) {
    if (!FOE_GLYPH_POOL.includes(g) || g.length !== 1) errors.push(`Enemy ${g} is broken: enemy glyphs are 1 to 9, then spare letters (${FOE_GLYPH_POOL}).`);
    else if (!isObj(f)) errors.push(`Enemy ${g} is broken.`);
    else if (f.sprite != null && typeof f.sprite !== 'string') errors.push(`Enemy ${g} is broken: its drawing should be a name.`);
    else if (f.name != null && typeof f.name !== 'string') errors.push(`Enemy ${g} is broken: its name should be text.`);
    else if (f.sprite && !drawingThere(f.sprite)) errors.push(`Enemy ${g} is broken: no drawing called '${f.sprite}'.`);
    else if (!FOE_BASES.includes(f.base)) errors.push(`Enemy ${g} is broken: unknown behaviour '${f.base}'.`);
    else if (f.size != null && !(Number.isInteger(f.size) && f.size >= 1 && f.size <= 4)) errors.push(`Enemy ${g} is broken: its size should be 1 to 4.`);
    // Past the 999 ceiling the save refuses too; a plain enemy's lower cap only warns there.
    else if (badHealth(f) && foeHpCap(f) === 999) errors.push(healthError(f, g));
    else if (f.speed != null && !(Number.isFinite(f.speed) && f.speed >= 0.5 && f.speed <= 2)) errors.push(`Enemy ${g} is broken: its speed should be 0.5 to 2.`);
    else if (f.damage != null && !(Number.isInteger(f.damage) && f.damage >= 1 && f.damage <= 3)) errors.push(`Enemy ${g} is broken: its damage should be 1 to 3.`);
    else {
      if (badHealth(f)) unfinished.push(healthError(f, g));
      if (f.tier != null && !['enemy', 'mini', 'boss'].includes(f.tier)) unfinished.push(`Enemy ${g} is broken: its kind should be enemy, mini-boss or boss.`);
      if (f.reward != null && f.reward !== 'vessel') unfinished.push(`Enemy ${g} is broken: its reward should be a heart piece.`);
      if (f.hpDormant != null && !(Number.isInteger(f.hpDormant) && f.hpDormant >= 1 && f.hpDormant <= 999)) unfinished.push(`Enemy ${g} is broken: its dormant health should be 1 to 999.`);
      if (f.fight != null) unfinished.push(...fightErrors(f, g));
    }
  }
  if (isObj(data.sprites)) for (const [n, s] of Object.entries(data.sprites)) {
    if (n === '__proto__') continue; // already reported by the scan above
    if (!DRAWING_NAME_RE.test(n)) errors.push(`Drawing “${n}” has a name that cannot be used: lower-case letters, digits and _, starting with a letter.`);
    if (!isObj(s)) { errors.push(`Drawing “${n}” is broken.`); continue; }
    if (!isObj(s.palette) || Object.values(s.palette).some(v => v !== null && !isHexColor(v)))
      errors.push(`Drawing “${n}” has a broken colour list.`);
    if (framesTooBig(s.frames))
      errors.push(`Drawing “${n}” is too big: pictures can be at most ${MAX_DRAWING_PX} x ${MAX_DRAWING_PX}.`);
    else if (framesBroken(s.frames))
      errors.push(`Drawing “${n}” has broken pictures.`);
    if (s.fps != null && !(Number.isFinite(s.fps) && s.fps > 0))
      errors.push(`Drawing “${n}” has a broken speed (fps): it should be a number.`);
    errors.push(...animErrors(n, s));
    // One-character palette keys, a see-through '.', no pixel without a colour (ART-2).
    errors.push(...drawingKeyErrors(n, s));
  }
  if (isObj(data.blocks)) for (const [n, b] of Object.entries(data.blocks)) {
    if (n === '__proto__') continue;
    if (!DRAWING_NAME_RE.test(n)) errors.push(`Block “${n}” has a name that cannot be used: lower-case letters, digits and _, starting with a letter.`);
    if (!isObj(b)) { errors.push(`Block “${n}” is broken.`); continue; }
    if (b.art !== undefined && typeof b.art !== 'string') errors.push(`Block “${n}” is broken: its drawing should be a name.`);
    else if (b.art && !drawingThere(b.art)) errors.push(`Block “${n}” is broken: no drawing called '${b.art}'.`);
    else if (!b.art) errors.push(`Block “${n}” is broken: it needs a drawing.`);
    if (!BLOCK_BASES.includes(b.base)) errors.push(`Block “${n}” is broken: unknown tile behaviour '${b.base}'.`);
  }
  if (isObj(data.scenery)) for (const [id, sc] of Object.entries(data.scenery)) {
    if (BAD_ROOM_IDS.has(id)) continue;
    const where = `Art layers in room ${id}`;
    if (!isObj(sc)) { errors.push(`${where} are broken.`); continue; }
    if (sc.sky != null && !(Array.isArray(sc.sky) && sc.sky.length >= 1 && sc.sky.length <= 2 && sc.sky.every(isHexColor)))
      errors.push(`${where} have broken sky colours: the sky should be one or two hex colours.`);
    if (sc.likeWall != null) {
      if (typeof sc.likeWall !== 'string' || !sc.likeWall)
        unfinished.push(`${where} have a broken borrowed back wall: it should name a room like A2.`);
      else if (known && !known.has(sc.likeWall))
        unfinished.push(`${where} borrow the back wall of ${sc.likeWall}, which is not a known room.`);
    }
    if (sc.likeWallFit != null && !FIT_MODES.includes(sc.likeWallFit))
      unfinished.push(`${where} have a broken borrowed-wall fit: it should be once, stretch, cover or tile.`);
    if (sc.items !== undefined && (!Array.isArray(sc.items) || sc.items.some(it => !isObj(it))))
      errors.push(`${where} are broken: their pictures should be a list.`);
    if (Array.isArray(sc.items)) for (const it of sc.items) {
      if (!isObj(it)) continue;
      if (!ITEM_LAYERS.includes(it.layer))
        errors.push(`${where} are broken: a picture's layer should be sky, back or front.`);
      for (const k of ['x', 'y'])
        if (!Number.isFinite(it[k]))
          errors.push(`${where} are broken: a picture needs a position (x and y numbers).`);
      for (const k of ['fps', 'scale', 'alpha', 'depth', 'repeat', 'repeatY'])
        // null reads as unset, as in the save check; only the downward spacing warns on it there.
        if (it[k] !== undefined && !Number.isFinite(it[k]) && (it[k] !== null || k === 'repeatY'))
          (k === 'repeatY' ? unfinished : errors).push(`${where} are broken: a picture's ${k} should be a number.`);
      if (it.fit != null && !FIT_MODES.includes(it.fit))
        unfinished.push(`${where} are broken: a picture's fit should be once, stretch, cover or tile.`);
      for (const k of ['repeat', 'repeatY']) {
        const v = it[k];
        if (v !== undefined && Number.isFinite(v) && (v < 0 || (v > 0 && v < 1) || v > REPEAT_MAX))
          unfinished.push(`${where} are broken: a picture's ${k} should be 0 (only once) or between 1 and ${REPEAT_MAX}.`);
      }
      if (it.effect != null) {
        if (typeof it.effect !== 'string' || !Object.hasOwn(EFFECTS, it.effect))
          errors.push(`${where} are broken: unknown effect '${it.effect}'.`);
        if (it.tint != null && (typeof it.tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(it.tint)))
          errors.push(`${where} are broken: a picture's tint should be a six-digit hex colour.`);
        if (it.art != null && (typeof it.art !== 'string' || it.art === '' || !drawingThere(it.art)))
          errors.push(`${where} are broken: no drawing called '${it.art}'.`);
      } else if (typeof it.art !== 'string' || it.art === '')
        errors.push(`${where} are broken: a picture needs a drawing or an effect.`);
      else if (!drawingThere(it.art))
        errors.push(`${where} are broken: no drawing called '${it.art}'.`);
    }
    if (sc.hideSky !== undefined && typeof sc.hideSky !== 'boolean') errors.push(`${where} are broken: hideSky should be true or false.`);
    if (sc.hideWall !== undefined && typeof sc.hideWall !== 'boolean') errors.push(`${where} are broken: hideWall should be true or false.`);
    if (sc.edgeShadows !== undefined && typeof sc.edgeShadows !== 'boolean') errors.push(`${where} are broken: edgeShadows should be true or false.`);
    if (sc.tiles !== undefined && (!isObj(sc.tiles) || Object.values(sc.tiles).some(v => typeof v !== 'string')))
      errors.push(`${where} are broken: their tiles should name blocks.`);
    else if (isObj(sc.tiles)) {
      const local = isObj(data.rooms) && data.rooms[id];
      const size = tileSize((local && local.rects) || RECTS[id]);
      for (const [at, name] of Object.entries(sc.tiles)) {
        const m = /^(\d+),(\d+)$/.exec(at);
        if (!m) errors.push(`${where} are broken: tile '${at}' is not a place in the room.`);
        else if (size && (+m[1] >= size.cols || +m[2] >= size.rows)) errors.push(`${where} are broken: no block '${name}' at ${at}: that place is outside the room.`);
        if (!blockThere.has(name)) errors.push(`${where} are broken: no block called '${name}' at ${at}.`);
      }
    }
  }
  if (isObj(data.reskins)) for (const [k, v] of Object.entries(data.reskins)) {
    if (k === '__proto__') continue;
    // Lower-case only (no /i): the game looks reskins up by their exact lower-case key
    // (CUSTOM.reskins[kind], player_*), so an upper-case target could never take effect (E6-9).
    if (!/^[a-z][a-z0-9_]*$/.test(k)) errors.push(`Redrawn game art “${k}” is broken: that is not a game picture or enemy name.`);
    else if (typeof v !== 'string') errors.push(`Redrawn game art “${k}” is broken: it should name a drawing.`);
    else if (v === '') errors.push(`Redrawn game art “${k}” is broken: it needs the name of a drawing.`);
    else if (!drawingThere(v)) errors.push(`Redrawn game art “${k}” is broken: no drawing called '${v}'.`);
  }
  unfinished.push(...qualityWarnings(data));
  return errors;
}

const badHealth = f => f.hp != null && !(Number.isFinite(f.hp) && f.hp >= 1 && f.hp <= foeHpCap(f));
const healthError = (f, g) => `Enemy ${g} is broken: its health should be 1 to ${foeHpCap(f)}${foeTier(f) === 'enemy' ? ' for an enemy (mini-boss/boss: up to 999)' : ''}.`;

// A boss gate (G) that does not seal is a fence a player can jump over or stand on.
// This is a sharing rule, not a save rule: work-in-progress gates save freely in the
// editor (the checklist warns there), but a file carrying an unsealed gate is refused
// on import/merge here with the fix named, and the door audit in `npm run check`
// gates every map the same way. The flush rule itself is the one shared block rule in
// js/works/world/gate-seal.js (a thick gate is one gate, judged in its sealing
// direction only), so this refusal, the checklist, the author warning and the audit
// always agree — including for a gate painted two tiles thick (V6-content-2).
export function unsealedGateErrors(data) {
  const errors = [];
  if (!isObj(data)) return errors;
  const judge = (id, rows) => {
    if (!Array.isArray(rows) || !rows.length || rows.some(r => typeof r !== 'string')) return;
    // A touching G/H run is one closer block in the game, so a block containing a boss
    // gate is judged whole, H tiles and all (V7-rooms-4); pure shutter runs are the audit's.
    for (const g of unsealedGateComponents(rows, 'GH')) {
      if (g.ch !== 'G') continue;
      const runs = g.orientation === 'v' ? g.vertRuns : g.horizRuns;
      for (const run of runs) {
        const [c, r] = run.vert ? [run.c, run.r0] : [run.c0, run.r];
        errors.push(`Room ${id}: a boss gate at ${c},${r} does not seal — paint rock directly past both ends of the gate so nobody can jump over it or stand on it.`);
      }
    }
  };
  if (isObj(data.rooms)) for (const [id, room] of Object.entries(data.rooms)) if (isObj(room)) judge(id, room.map);
  if (isObj(data.overrides)) for (const [id, room] of Object.entries(data.overrides)) if (isObj(room)) judge(id, room.map);
  return errors;
}

// A grounded foe painted into solid rock (both neighbours solid) can never move —
// the same grid-local quality rule the author warns about (checkFoeSpots). Grounded
// shipped glyphs are FOE_OF minus AIR_FOES in js/works/foes/glyphs.js (pinned by a
// test there); a file's own foes are grounded unless their def says air.
const GROUNDED_SHIPPED = new Set(['c', 'p', 'q', 'w', 'b', 'd', 'y', 'x', 'R', 'B']);
// The six bases an editor foe can borrow, as [width, height] px (the game's own tables,
// mirrored in tools/works/custom-apply.mjs foeBodyInGate, which warns the same way while
// editing — V7-content-2: a big foe painted beside a gate stands with its body in the gate).
const FOE_BASE_DIMS = { crawler: [12, 9], sentry: [10, 10], pod: [12, 12], charger: [16, 12], drifter: [10, 10], bulwark: [14, 17] };
const foeBodyInGateTiles = (rows, W, H, c, r, def) => {
  const base = FOE_BASE_DIMS[def.base];
  if (!base) return false;
  const size = Math.max(1, Math.min(4, Math.round(def.size) || 1));
  const bw = base[0] * size, bh = base[1] * size;
  const x0 = c * 16 + 8 - bw / 2, x1 = x0 + bw;
  const air = def.air === true || (def.air == null && (def.base === 'sentry' || def.base === 'pod' || def.base === 'drifter'));
  const y1 = air ? r * 16 + 8 + bh / 2 : (r + 1) * 16, y0 = y1 - bh;
  const c0 = Math.floor(x0 / 16), c1 = Math.floor((x1 - 1) / 16);
  const r0 = Math.floor(y0 / 16), r1 = Math.floor((y1 - 1) / 16);
  for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
    if (cc >= 0 && rr >= 0 && cc < W && rr < H && rows[rr][cc] === 'G') return true;
  }
  return false;
};
// Does a boss-tier foe painted at (c, r) sit between a door and its boss gate (in the
// vestibule)? The share-file mirror of checkFoeSpots' foeInVestibule (author tool): a gate's
// arena is past the gate from the door it guards (an L/R door for an upright gate, T/B for a
// flat one), and a boss on that nearest door's side of the gate would have its gates shut in
// front of the entering hero (V9-coverage-2). Door sides here come from this file's door specs
// (a spec naming a room only the recipient has cannot be judged here; the author gate, which
// runs in Node for every share, judges those).
const foeInVestibuleTiles = (rows, W, H, c, r, def, doorSides) => {
  const base = FOE_BASE_DIMS[def.base];
  if (!base || !doorSides.length) return false;
  const size = Math.max(1, Math.min(4, Math.round(def.size) || 1));
  const centre = { x: c + 0.5, y: def.air ? r + 0.5 : r + 1 - (base[1] * size) / 32 };
  const doorM = side => side === 'L' || side === 'T' ? 0.5 : side === 'R' ? W - 0.5 : H - 0.5;
  for (const comp of gateComponents(rows, 'G')) {
    const axis = comp.gameWay === 'v' ? 'x' : 'y';
    const lo = axis === 'x' ? comp.c0 : comp.r0, hi = (axis === 'x' ? comp.c1 : comp.r1) + 1;
    const m = axis === 'x' ? centre.x : centre.y;
    const bossSide = m < lo ? -1 : m > hi ? 1 : 0;
    if (!bossSide) continue;
    let doorSide = 0, bestD = Infinity;
    for (const side of doorSides) {
      const axial = axis === 'x' ? (side === 'L' || side === 'R') : (side === 'T' || side === 'B');
      if (!axial) continue;
      const dm = doorM(side);
      const dist = dm < lo ? lo - dm : dm > hi ? dm - hi : 0;
      if (dist < bestD) { bestD = dist; doorSide = dm < lo ? -1 : dm > hi ? 1 : 0; }
    }
    if (doorSide && bossSide === doorSide) return true;
  }
  return false;
};
export function foeSpotErrors(data) {
  const errors = [];
  if (!isObj(data)) return errors;
  const SOLID = new Set(['#', '%', 'X', 'Y', 'A', 'H', 'G']);
  const rectsOf = rid => {
    const rr = isObj(data.rooms) && data.rooms[rid];
    if (rr && validRects(rr.rects)) return rr.rects;
    return RECTS[rid] || null;
  };
  const rectCentre = rects => [(Math.min(...rects.map(x => x[0])) + Math.max(...rects.map(x => x[0] + x[2]))) / 2, (Math.min(...rects.map(x => x[1])) + Math.max(...rects.map(x => x[1] + x[3]))) / 2];
  const axialDoorSides = id => {
    const out = [];
    if (!Array.isArray(data.doors)) return out;
    const ra = rectsOf(id);
    if (!ra) return out;
    const [acx, acy] = rectCentre(ra);
    for (const d of data.doors) {
      if (!Array.isArray(d) || typeof d[0] !== 'string' || typeof d[1] !== 'string') continue;
      if (d[0] !== id && d[1] !== id) continue;
      const rb = rectsOf(d[0] === id ? d[1] : d[0]);
      if (!rb) continue;
      const o = isObj(d[2]) ? d[2] : {};
      const w = sharedWallOf(ra, rb, o.orient === 'V' || o.orient === 'H' ? o.orient : undefined);
      if (!w) continue;
      const [bcx, bcy] = rectCentre(rb);
      out.push(w.orient === 'V' ? (bcx < acx ? 'L' : 'R') : (bcy < acy ? 'T' : 'B'));
    }
    return out;
  };
  const judge = (id, rows) => {
    if (!Array.isArray(rows) || !rows.length || rows.some(r => typeof r !== 'string')) return;
    const H = rows.length, W = rows[0].length;
    const doorSides = axialDoorSides(id);
    const solid = (c, r) => c >= 0 && r >= 0 && c < W && r < H && SOLID.has(rows[r][c]);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const ch = rows[r][c];
      const ownDef = isObj(data.foes) && isObj(data.foes[ch]) ? data.foes[ch] : null;
      // Named as the editors name it (its own name, or the shipped foe's), never by
      // raw paint glyph (V5-coverage-6); an unnamed foe keeps its glyph, quoted.
      const own = ownDef ? String(ownDef.name || '').trim() : '';
      const label = own || GAME_ENEMIES[ch]?.name || `'${ch}'`;
      if (ownDef && foeBodyInGateTiles(rows, W, H, c, r, { ...ownDef, air: ownDef.air === true })) {
        errors.push(`Room ${id}: ${label} at ${c},${r} is standing in a boss gate (its body overlaps a gate tile) — paint it a tile away from the gate, on open air.`);
        continue;
      }
      if (ownDef && foeTier(ownDef) === 'boss' && foeInVestibuleTiles(rows, W, H, c, r, { ...ownDef, air: ownDef.air === true }, doorSides)) {
        errors.push(`Room ${id}: ${label} at ${c},${r} is between the door and its boss gate (on the door side of the gate) — the gates would shut in front of the player coming through that door; paint it past the gate, on the far side of the gate from the door.`);
        continue;
      }
      const grounded = GROUNDED_SHIPPED.has(ch) || (ownDef && ownDef.air !== true);
      if (!grounded) continue;
      if (solid(c - 1, r) && solid(c + 1, r)) {
        errors.push(`Room ${id}: ${label} at ${c},${r} is boxed in by solid rock on both sides (it can never move) — paint it on open air with the floor under it.`);
      }
    }
  };
  if (isObj(data.rooms)) for (const [id, room] of Object.entries(data.rooms)) if (isObj(room)) judge(id, room.map);
  if (isObj(data.overrides)) for (const [id, room] of Object.entries(data.overrides)) if (isObj(room)) judge(id, room.map);
  return errors;
}

// Every quality rule share validation refuses on import/export (LEAD-2): unsealed
// boss gates and boxed-in foes. The author gate warns about the same content while
// building; sharing is where it is refused in plain words. The two playability
// rules `npm run check` also refuses on — a trap pocket with no way back and an
// unfair arrival hurt standing still (V5-coverage-3) — need the real simulation,
// so they run in Node: the author's --check/--strict pass (tools/works/
// share-rules.mjs), which the merge tool runs always and the dev server runs for
// shareProblems below. This synchronous list is their offline fallback only.
export function qualityWarnings(data) {
  return [...unsealedGateErrors(data), ...foeSpotErrors(data)];
}

// The Share button's busy words (V7-coverage-1): the playability check takes a
// few seconds a room, so the button says so, stays disabled, and cannot start a
// second check while one is already running.
export const SHARE_BUSY_TEXT = 'Checking your map can be played… on a big map this can take a while, please wait';
// If the check is still running after this long, the busy words change so the
// wait never reads as a hang (V7BEGIN-5): a big world really can take this long.
export const SHARE_STILL_BUSY_TEXT = 'Still checking your map can be played… big maps take a while — please wait, it has not hung';
export const SHARE_STILL_AFTER_MS = 15000;
// Shown when the server check could not run at all (V7-coverage-2): sharing is
// refused rather than downloading a map nobody checked — clearer for a beginner
// than a file that looks fine and is refused when their friend opens it.
export const SHARE_UNCHECKED_TEXT = 'Start the editor (the JUMP launcher) to check your map before sharing. The play checks could not run, so nothing was downloaded — this map has not been fully checked.';
// Shown when the work itself could not be read at all (V8-beginner-1): with the
// dev server down, reading the saved work fails with a raw module-fetch error
// naming a local address. The toast says it in plain words instead; the
// technical error goes to the console only.
export const SHARE_UNREADABLE_TEXT = 'Share could not reach the game’s helper — is the JUMP window still running? Nothing was downloaded.';
// Shown when making/downloading the shared file itself fails: plain words in
// the toast, the technical error in the console only (same rule as above).
export const SHARE_DOWNLOAD_FAILED_TEXT = 'Share could not finish, so nothing was downloaded.';
// The author's own child-process cap is 300 s (tools/works/author-works.mjs);
// the browser waits at least that long, then refuses as unchecked (below)
// instead of sitting silent forever.
export const SHARE_CHECK_TIMEOUT_MS = 300000;

// What stops `data` being shared: everything the map author only warns about while you build
// (gates, boxed foes, trap pockets, unfair arrivals, health over the limit, pictures
// outside their room…), in its own words. The dev server runs the author over exactly
// this data and writes nothing (check: true), playability rules included; without the
// server, only the grid rules above can be checked here (merge always runs the rest).
// `checked` says whether the server's full judgement ran: false means only the
// grid rules above could be judged in this browser, and the Share flow below
// refuses to download on that basis (an unchecked map must never look checked).
export async function shareCheck(data, { fetcher = globalThis.fetch, timeoutMs = SHARE_CHECK_TIMEOUT_MS } = {}) {
  const gridOnly = () => ({ problems: qualityWarnings(data), checked: false });
  let controller = null;
  try { controller = new AbortController(); } catch { controller = null; }
  const attempt = (async () => {
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, check: true }) };
    if (controller) init.signal = controller.signal;
    const r = await fetcher('/__dev/custom', init);
    if (r.status === 200 || r.status === 422) {
      const result = await r.json();
      const found = [...(result.ok ? [] : result.errors || []), ...(result.warnings || [])];
      // The server's full judgement ran (even when it found nothing); the grid
      // list is only the fallback for a response that names nothing at all.
      return { problems: found.length ? found : qualityWarnings(data), checked: true };
    }
    return gridOnly();
  })();
  attempt.catch(() => {}); // a timed-out attempt may still reject later; never unhandled
  const waitable = Number.isFinite(timeoutMs) && timeoutMs > 0;
  if (!waitable) {
    try { return await attempt; } catch { return gridOnly(); }
  }
  let timer = null;
  const timedOut = new Promise(done => {
    timer = setTimeout(() => { try { controller?.abort(); } catch { /* already settled */ } done(gridOnly()); }, timeoutMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
  });
  try { return await Promise.race([attempt, timedOut]); }
  catch { return gridOnly(); }
  finally { if (timer) clearTimeout(timer); }
}

// Back-compatible list-only form: the server's problems, or the grid rules alone
// when no server answered (callers that only list problems, and older tests).
export async function shareProblems(data, opts = {}) {
  return (await shareCheck(data, opts)).problems;
}

const shareBusyButtons = new WeakSet();
// The busy face of a Share button while `fn` runs: disabled, labelled with the
// busy words, aria-busy set — and always restored exactly as it was, success,
// refusal, error or timeout alike (the timeout refusal comes from shareCheck).
async function withBusyButton(button, fn, { stillAfterMs = SHARE_STILL_AFTER_MS } = {}) {
  const el = button || null;
  if (!el) return fn();
  const hadHtml = 'innerHTML' in el;
  const savedHtml = hadHtml ? el.innerHTML : '';
  const savedText = el.textContent;
  const savedDisabled = !!el.disabled;
  let savedBusy = null;
  try { savedBusy = el.getAttribute?.('aria-busy') ?? null; } catch { savedBusy = null; }
  const paint = text => { if (hadHtml) el.innerHTML = text; else el.textContent = text; };
  el.disabled = true;
  paint(SHARE_BUSY_TEXT);
  try { el.setAttribute?.('aria-busy', 'true'); } catch { /* a button-shaped stub */ }
  let stillTimer = null;
  if (Number.isFinite(stillAfterMs) && stillAfterMs > 0) {
    stillTimer = setTimeout(() => paint(SHARE_STILL_BUSY_TEXT), stillAfterMs);
    if (stillTimer && typeof stillTimer.unref === 'function') stillTimer.unref();
  }
  try { return await fn(); }
  finally {
    if (stillTimer) clearTimeout(stillTimer);
    el.disabled = savedDisabled;
    paint(hadHtml ? savedHtml : savedText);
    try {
      if (savedBusy == null) el.removeAttribute?.('aria-busy');
      else el.setAttribute?.('aria-busy', savedBusy);
    } catch { /* a button-shaped stub */ }
  }
}

// Run `run()` behind a busy Share button, ignoring a second press while it
// runs (the WeakSet also guards a programmatic click that bypasses `disabled`).
export async function runShareBusy(button, run, opts = {}) {
  if (button) {
    if (shareBusyButtons.has(button)) return undefined;
    shareBusyButtons.add(button);
  }
  try { return await withBusyButton(button, run, opts); }
  finally { if (button) shareBusyButtons.delete(button); }
}

// The whole Share press, as both Share buttons run it (V7-coverage-1/2):
// busy button -> full server check -> refuse in plain words when the check
// names problems, refuse unchecked when the check could not run at all, and
// only then `proceed(data)` (the name dialog + download). The busy face covers
// the check only, not the name dialog behind it, but the one-at-a-time guard
// covers the whole press, so no second check or dialog can start meanwhile.
// `notify(text, ms)` is the page's toast; `getData`/`proceed`/`fetcher` are
// injectable for tests.
export async function shareFlow(button, { getData, proceed, notify, fetcher, timeoutMs, stillAfterMs } = {}) {
  if (button) {
    if (shareBusyButtons.has(button)) return undefined;
    shareBusyButtons.add(button);
  }
  try {
    let data, checkedResult;
    try {
      ({ data, checkedResult } = await withBusyButton(button, async () => {
        const d = await getData();
        return { data: d, checkedResult: await shareCheck(d, { fetcher, timeoutMs }) };
      }, { stillAfterMs }));
    } catch (e) {
      try { console.error('Share could not read your work:', e); } catch { /* no console: the plain toast below is what matters */ }
      notify?.(SHARE_UNREADABLE_TEXT, 12000);
      return { shared: false, error: e };
    }
    const { problems, checked } = checkedResult;
    if (problems.length) { notify?.(shareRefusal(problems), 9000); return { shared: false, problems, checked }; }
    if (!checked) { notify?.(SHARE_UNCHECKED_TEXT, 12000); return { shared: false, unchecked: true, problems }; }
    let file = null;
    try { file = await proceed(data); }
    catch (e) {
      try { console.error('Share could not finish making the shared file:', e); } catch { /* no console: the plain toast below is what matters */ }
      notify?.(SHARE_DOWNLOAD_FAILED_TEXT, 12000);
      return { shared: false, error: e };
    }
    return { shared: !!file, file };
  } finally { if (button) shareBusyButtons.delete(button); }
}

export function shareRefusal(problems) {
  const first = String(problems[0]).replace(/\.?$/, '.');
  const more = problems.length > 1 ? ` (and ${problems.length - 1} more: see Checks in the Room editor)` : '';
  return `Cannot share yet: ${first}${more} Fix that, then share again.`;
}

// The Room editor's Replace takes only rooms/overrides/doors/scenery from a file (E7-6):
// its drawings, enemies and blocks stay behind. Those room sections may still name the
// file's own enemy digits (in room maps), drawings (scenery pictures) or blocks (scenery
// tiles) — or different ones under the same name, which Replace would silently substitute.
// [] means replacing on top of `mine` saves cleanly and places what the file placed.
export function roomReplacementErrors(mine, file, { shippedRooms } = {}) {
  const cur = isObj(mine) ? mine : {}, inc = isObj(file) ? file : {};
  const candidate = { ...cur, rooms: inc.rooms || {}, overrides: inc.overrides || {}, doors: inc.doors || [], scenery: inc.scenery || {} };
  const errors = validateShareData(candidate, {
    quality: [], // unfinished parts do not stop a Replace: the save that follows only warns
    shippedRooms,
    knownSprites: Object.keys(cur.sprites || {}),
    knownBlocks: Object.keys(cur.blocks || {}),
    knownFoes: Object.keys(cur.foes || {}),
  });
  const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const seen = new Set();
  const named = (kind, name, label) => {
    const k = `${kind}:${name}`;
    if (seen.has(k)) return;
    seen.add(k);
    errors.push(`${label} is in the file, but Replace does not import ${kind === 'enemy' ? 'enemies' : kind === 'block' ? 'blocks' : 'drawings'}: import ${kind === 'drawing' ? 'drawings and enemies' : 'it'} in the Art editor first, or use “Add it to my work”.`);
  };
  const differs = (mineMap, fileMap, name) => isObj(fileMap) && Object.hasOwn(fileMap, name) && !sameJson(mineMap?.[name], fileMap[name]);
  // Enemy digits painted in the file's rooms and room edits.
  const mapRows = section => (isObj(section) ? Object.values(section) : [])
    .filter(isObj).flatMap(r => (Array.isArray(r.map) ? r.map : []));
  for (const row of [...mapRows(inc.rooms), ...mapRows(inc.overrides)]) {
    if (typeof row !== 'string') continue;
    for (const ch of row) if (FOE_GLYPH_POOL.includes(ch) && differs(cur.foes, inc.foes, ch))
      named('enemy', ch, `Enemy ${ch}${inc.foes[ch]?.name ? ` (${inc.foes[ch].name})` : ''}`);
  }
  // Drawings and blocks named by the file's art layers.
  if (isObj(inc.scenery)) for (const sc of Object.values(inc.scenery)) {
    if (!isObj(sc)) continue;
    if (Array.isArray(sc.items)) for (const it of sc.items) {
      if (isObj(it) && typeof it.art === 'string' && it.art && differs(cur.sprites, inc.sprites, it.art))
        named('drawing', it.art, `Drawing '${it.art}'`);
    }
    if (isObj(sc.tiles)) for (const name of Object.values(sc.tiles)) {
      if (typeof name !== 'string' || !differs(cur.blocks, inc.blocks, name)) continue;
      named('block', name, `Block '${name}'`);
      // The file's block may itself draw with a drawing of the file's under the same name.
      const artName = inc.blocks[name]?.art;
      if (typeof artName === 'string' && artName && differs(cur.sprites, inc.sprites, artName))
        named('drawing', artName, `Drawing '${artName}'`);
    }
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
// { ok: true, data, header, summary, warnings } or { ok: false, errors: [plain message] }.
// `importing: true` is a file coming into your own work: unfinished parts (the quality rules)
// are listed in `warnings` and do not refuse it. Without it they are errors (sharing, merging).
export function parseShareFile(text, opts = {}) {
  const fail = errors => ({ ok: false, errors: Array.isArray(errors) ? errors : [errors] });
  // Files saved by Windows Notepad often start with a byte-order mark.
  const body = typeof text === 'string' ? text.replace(/^\uFEFF/, '') : text;
  if (typeof body !== 'string' || !body.trim()) return fail('That file is empty. Choose a shared map file (.jump-map.json).');
  let parsed;
  try { parsed = JSON.parse(body); } catch (e) { return fail(`That file is not a shared map: it is not valid JSON (${e.message}).`); }
  // PER-12: a repeated key would silently lose its first value in JSON.parse above.
  const dupes = duplicateJsonKeys(body);
  if (dupes.length) return fail([`That file has a repeated name, so something in it would be lost:`, ...dupes.slice(0, 3)]);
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

  // Never throws (the contract above): validation and cleaning walk the file, so any
  // surprise deep in a hand-made file becomes a plain refusal its callers can show (E7-3).
  try {
    const quality = opts.importing ? [] : undefined;
    const errors = validateShareData(rawData, { ...opts, quality });
    if (errors.length) return fail([`That shared map is broken, so nothing was added:`, ...errors.slice(0, 8)]);
    // A file holding nothing at all must not preview as a successful "0 rooms" import
    // (and, in the Room editor, must never be able to Replace your rooms with empty ones).
    const count = SECTIONS.reduce((n, k) => n + (isObj(rawData[k]) ? Object.keys(rawData[k]).length : 0), 0)
      + (Array.isArray(rawData.doors) ? rawData.doors.length : 0);
    if (!count) return fail('That file holds no editor work (no rooms, drawings, enemies or blocks), so nothing was added.');
    const data = stripPersonal(normalizeData(rawData));
    const clean = cleanHeader(header, data);
    return { ok: true, data, header: clean, summary: summarizeData(data), warnings: (quality || []).map(w => w.replace(/ (?:is|are) broken:/, ':')) };
  } catch {
    return fail('That shared map is broken, so nothing was added: its contents could not be read.');
  }
}

// What an import preview says about unfinished parts ('' when there are none).
export function unfinishedNote(warnings) {
  if (!warnings || !warnings.length) return '';
  const more = warnings.length > 5 ? `\n…and ${warnings.length - 5} more (see Checks in the Room editor).` : '';
  return `It can be added. Still to finish before you can share it:\n${warnings.slice(0, 5).join('\n')}${more}`;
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
