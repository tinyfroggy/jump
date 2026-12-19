// JUMP developer tool: the room editor. Paint the tile maps of The Unending Works, place foes and
// items, add new rooms to the world grid with their doors, validate with the game's own map checks,
// save into the game and play-test. Art layers mode places the art editor's drawings on a room's
// sky, back and front layers (js/works/custom/art.js draws them in the game). See editor/README.md.
import * as BUILT from '../../js/works/room-maps.js';
import { shippedRoomMaps, builtInDoors } from './built-work.js';
import { topInset, wholeZoom, centredAt } from './fit-area.js';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { ROOMS } from '../../js/works/rooms.js';
import { $, h, toast, download, pickFile, loadData, saveSections, serverUp, loadGameSprites, frameCanvas, GLYPHS, PARAM_GLYPHS, EMPTY, BLOCK_BASES, keepInView, autoSaver, isPlayKey, isTyping, openPlay, rememberRoom, lastRoom, saveQueue, toastSaveText } from '../shared/common.js';
import { roomSaver, saveRoomsEditor, saveCutPiece, planWorkAddition, saveWorkAddition } from '../shared/save-paths.js';
import { conflictText } from '../shared/save-merge.js';
import { createSentMarks } from '../shared/draft.js';
import { worldFromGame, finishCheck } from '../../js/works/world/progress.js';
import { intakeLights, paintIntakeLight, paintEdgeShadows } from '../../js/works/art/astra/lighting.js';
import { EFFECTS, effectCanvas } from '../../js/works/art/astra/library.js';
import { pen } from '../../js/works/art/astra/engraving.js';
import { roomMid, sceneryFrameIndex, drawPatternGrid } from '../../js/works/custom/art.js';
import { thumbFrameIndex } from '../../js/works/custom/art-anim.js';
import { roomRects as layerRoomRects, screenRects as layerScreenRects, stampInfo, clampedPos, itemVisibleInRoom, itemLost, itemShownPx, broughtIn, seenRect, itemScale, rawDepth, itemContainsPoint, normalizeFit, defaultDepthForLayer, MAX_ITEM_STAMPS, FIT_MODES, sceneryEntryEmpty, gameCamFrameRect, placeCaption } from '../../js/works/view/layer-fit.js';
import { LIKE, foeSpeed, foeDamage, foeHpCap, foeTier, foeReward } from '../../js/works/custom/custom.js';
import { isHexColour } from '../../js/works/custom/drawing-check.js';
import { DISTRICT_INFO, DISTRICT_PREVIEWS, thumbColor, filterRooms, sortRoomIds, clampScreens, screenSize, thumbHash } from './room-preview.js';
import { AIR_FOES } from '../../js/works/foes/roles.js';
import { startIcons, infoTip, icon as uiIcon } from '../shared/icons.js';
import { wallBetween, moveRoom, whyNotHere, shiftedRects, deleteRoomData, deleteRoomsData, renameRoomData, doorsForRect } from './room-move.js';
import { duplicateRoomData, nextRoomId, roomCopyName } from './room-duplicate.js';
import { setOverrideMap, roomDataSnapshot, roomContentDirty, isEdgeTile } from './room-edits.js';
import { BRUSH_CATS, BRUSH_CAT_KEY, brushCatOk, groupsInCat, catOfGroup, countByCat, COLLAPSED_GROUPS_KEY, bossBrushItems, bossOfBrush, brushFootprint, filterBrushGroups, glyphSpriteName, parseCollapsedGroups, serializeCollapsedGroups, shortBrushLabel } from './brush-palette.js';
import { createRoomHistory, restoreDoorsStep, draftAdoptable, scrubRoomRefs, scrubDoors, scrubSceneryRefs } from './undo-logic.js';
import { undoBlocked, brokenDoors, fitDoors, doorFitText } from './undo-world.js';
import { syncFoeParams, syncFoeParamsMapped, foeParamOk, customFoeBrushGlyphs, adoptFreshFoes, isAirBase } from '../shared/foe-core.js';
import { resizeRoom, resizeWhy, resizeImpact, outsideScenery, sceneryItemSpot } from './room-resize.js';
import { preserveTemplateObligations } from './room-templates.js';
import { attachWorldMap } from './world-map.js';
import { openHistory } from '../shared/history.js';
import { buildSoundSection } from './sound-picker.js';
import { startTracking, etrack } from '../shared/track.js';
import { initJumpGuides, toggleJumpGuides, drawJumpGuides } from './jump-guides-ui.js';
import { openRoomTemplates } from './room-templates-ui.js';
import { createCopyPaste } from './copy-paste.js';
import { isPaintTool, toolOnRoomChange, doorPressGrabsDoor } from './tool-state.js'; // V7BEGIN-3/4 tool-state decisions
import { normalizeDoor, checkDoor, alongToCell, doorWorldSpan, doorHitRects, drawDoorFrames, drawDoorGhost, maxOff, defaultOff, DEFAULT_SIZE, doorSpotText, doorRefusalText } from './door-drag.js';
import { createLiveChecks } from './live-checks.js';
import { initPanels, showTab, setMapFolded, tabChosen, tabBadge } from './panels.js';
import { renderInspector, spriteThumb } from '../shared/inspector.js';
import { openView } from '../shared/embed.js';
import { buildCatalog } from '../library/catalog.js';
import { buildRoomFinder, findInRoomEditor, brushScore } from './room-commands.js';
import { KIND_LABEL } from '../studio/search.js';
import { createPlayPanel } from './play-inside.js';
import { loadLivePictures, livePicture, livePictureFit } from '../shared/live-pictures.js'; // code-drawn bosses and enemies
import { markBooted } from '../shared/embed.js'; // Studio presses (#new, #historyBtn) wait for boot (BEG-1)
import { DEPTH_CHOICES, depthName, sideName } from '../shared/words.js'; // plain depth/brush/door words (BEG-6)
import { TOOL_KEYS, resolveTilesKey, advertisedBrushKey } from '../shared/shortcut-table.js'; // single-sourced keys (V2-beginner-3)
import { confirmAction, promptAction } from '../shared/confirm-dialog.js'; // shared custom dialogs (V2-coverage-4)
import { rememberRecent } from '../shared/recent.js';
import { maybeStartTour, startTour } from './tour.js';
import { downloadShareFile, parseShareFile, roomReplacementErrors, shareFlow, unfinishedNote } from '../shared/share.js';
import { initPlayData, drawPlayData, togglePlayData, mapTintForRoom, refreshPlayData } from './play-data.js';
import { levelChecklist, checklistProgress, gateAcross } from './level-checklist.js';
import { createWayBack } from './way-back.js';
import { parseProblem } from './live-checks-core.js';
import { GAME_BOSSES, GAME_BOSS_INFO, bossLabel, bossRoomAdvice, GAME_TRAPS, TRAP_KINDS, trapTemplate, SHIPPED_TRAPS, NEW_ROOM_PIECES, PIECE_CHOICES, PIECE_SETTING, syncPieceParams } from '../shared/game-things.js';

const T = 16; // layer pixels per tile
// MAPS is what the editor paints on (shipped rooms untouched, built-work.js); BUILT.MAPS is what
// the game shows.
const { DOOR_TABLE } = BUILT;
const MAPS = shippedRoomMaps(BUILT);
let data = EMPTY();
let SPR = {};
let saver = null; // this editor's saves, merged with other editors' (sectionSaver, R-ROOMDATA-4)
const savedNew = new Set(); // new rooms already in the generated maps (saved)
const deletedCustomIds = new Set(); // custom ids deleted/renamed away this session: layout.js merges them into RECTS at import, so without this tombstone a deleted room reappears under "Shipped rooms" until reload (V2-ROOMS-6)
let cur = null;             // { id, isNew, grid: [[ch]], w, h, cells, hist, redo }
const open = {};            // per-room editing state, kept while switching rooms
let dirty = false;
let savedSnapshot = ''; // roomDataSnapshot() at the last load or save; dirty = content differs
let brush = '#', brushBlock = null, brushBoss = null, tool = 'pencil', brushSize = 1, showGrid = true;
let lastPaintTool = 'pencil'; // the last tool that painted, restored when a room switch ends Select/a paste (V7BEGIN-3)
let brushCat = (() => { try { const c = localStorage.getItem(BRUSH_CAT_KEY); return c && brushCatOk(c) ? c : 'all'; } catch { return 'all'; } })(); // the kind chip over the brushes
let brushQuery = ''; // the brush search box's text (filterBrushGroups in brush-palette.js)
const collapsedGroups = (() => { try { return parseCollapsedGroups(localStorage.getItem(COLLAPSED_GROUPS_KEY)); } catch { return new Set(); } })();
let mode = 'tiles';         // 'tiles' | 'art'
const view = { zoom: 2, x: 0, y: 0 };
let hover = null, drag = null, spaceDown = false, placing = null, flash = null;
let bossForNewRoom = null; // a game boss asked for (#boss=) while a game room was open: it goes in the next new room
let cutting = false;         // Art layers: cutting a piece out of the room's painted art
let doorDrag = null, doorSel = -1, doorGhostAdd = null, doorHits = []; // draggable doors on the canvas (door-drag.js)
let editSeq = 0, doorSelStamp = 0; // whose selection came last: a door click or a tile selection (RUX-11)

const isNewId = id => !!data.rooms[id];
const shippedIds = () => Object.keys(RECTS).filter(id => !data.rooms[id] && !savedNew.has(id) && !deletedCustomIds.has(id));
const allIds = () => [...shippedIds(), ...Object.keys(data.rooms)];
// The one rects view every geometry check consults (move/grow/place/door): import-time
// RECTS minus this session's tombstoned custom ids, so all of them agree on which cells
// are occupied even after a saved room is deleted in this session (V4-ROOMS-3).
const liveRects = () => Object.fromEntries(Object.entries(RECTS).filter(([id]) => !deletedCustomIds.has(id)));
const roomExists = id => !!id && (!!data.rooms[id] || savedNew.has(id) || (!!RECTS[id] && !deletedCustomIds.has(id)));
// Maps: the game's own (The Unending Works, 'main') and the separate maps made here. A room of a
// separate map has rooms[id].world; its start room (start: true) holds the map's name and the P
// the player wakes at. Each map has its own grid, so its rooms may sit on cells the others use.
const MAIN = 'main';
const WORLD_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const worldOfId = id => (data.rooms[id] && data.rooms[id].world) || MAIN;
const curWorld = () => (cur ? worldOfId(cur.id) : MAIN);
const worldIds = (w = curWorld()) => allIds().filter(id => worldOfId(id) === w);
// Whether any room of map `w` already has a Goal tile (F), counting this room's unsaved painting.
const mapHasGoal = w => worldIds(w).some(id => (((id === (cur && cur.id) && cur.grid) || data.rooms[id]?.map || []).some(l => (typeof l === 'string' ? l : l.join('')).includes('F'))));
function editorMaps() {
  return Object.entries(data.rooms).filter(([, r]) => r.start === true && r.world && r.world !== MAIN)
    .map(([id, r]) => ({ id: r.world, name: r.worldName || r.world, start: id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
const mapName = w => (w === MAIN ? 'The Unending Works' : (editorMaps().find(m => m.id === w) || { name: w }).name);
const rectsOf = id => (data.rooms[id] ? data.rooms[id].rects : RECTS[id]) || [];
function boxOf(id) {
  const rs = rectsOf(id);
  const x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1]));
  const x1 = Math.max(...rs.map(r => r[0] + r[2])), y1 = Math.max(...rs.map(r => r[1] + r[3]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cols: (x1 - x0) * CW, rows: (y1 - y0) * CH };
}
const cellsOf = id => { const b = boxOf(id); return rectsOf(id).map(([x, y, w, hh]) => ({ c0: (x - b.x) * CW, r0: (y - b.y) * CH, c1: (x - b.x + w) * CW - 1, r1: (y - b.y + hh) * CH - 1 })); };
const inCells = (c, r) => cur.cells.some(k => c >= k.c0 && c <= k.c1 && r >= k.r0 && r <= k.r1);

// --- doors -----------------------------------------------------------------------------------
// The same geometry as tools/works/author-works.mjs: the shared wall of two rooms' cell rectangles.
function sharedWall(a, b, orient) { return wallBetween(rectsOf(a), rectsOf(b), orient); }
// The wall a shipped door opening sits on (its side says which, when two rooms share two walls).
const sideOrient = side => (side === 'L' || side === 'R' ? 'V' : 'H');
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const neighbours = id => worldIds(worldOfId(id)).filter(o => o !== id && sharedWall(id, o));
// Openings of the editor's own doors in room `id`: { to, side, wall, a, b, k (index in data.doors) }.
function editorDoors(id) {
  const out = [];
  (data.doors || []).forEach(([a, b, o = {}], k) => {
    if (a !== id && b !== id) return;
    const w = sharedWall(a, b, o.orient);
    if (!w) return;
    const size = o.size || 4, bx = boxOf(id), mine = a === id;
    if (w.orient === 'V') {
      const cell = w.cells[o.cell ?? w.cells.length - 1], top = cell * CH + (o.off ?? CH - 5);
      const side = (w.aLeft === mine) ? 'R' : 'L';
      const wall = side === 'R' ? w.line * CW - bx.x * CW - 1 : w.line * CW - bx.x * CW;
      out.push({ to: mine ? b : a, side, wall, a: top - bx.y * CH, b: top - bx.y * CH + size - 1, k, w });
    } else {
      const cell = w.cells[o.cell ?? 0], left = cell * CW + (o.off ?? 13);
      const side = (w.aTop === mine) ? 'B' : 'T';
      const wall = side === 'B' ? w.line * CH - bx.y * CH - 1 : w.line * CH - bx.y * CH;
      out.push({ to: mine ? b : a, side, wall, a: left - bx.x * CW, b: left - bx.x * CW + size - 1, k, w });
    }
  });
  return out;
}
// A shipped door is only hidden when one of your doors covers the very same opening: several
// doors to one neighbour are fine (the build carves each spec), so matching by pair, as before,
// would wrongly hide a shipped door next to your second one.
const shippedDoors = id => {
  const mine = editorDoors(id);
  // A just-deleted/renamed-away custom room must not linger as a locked "shipped" door
  // (DOOR_TABLE is import-time; deletedCustomIds is the session tombstone, V3-ROOMS-2).
  // Doors made here come from data.doors only, never from the built table (V5-beginner-2).
  return builtInDoors(DOOR_TABLE, id).filter(d => !deletedCustomIds.has(d.to) && !mine.some(e => e.side === d.side && e.wall === d.wall && e.a === d.a && e.b === d.b));
};
const doorsOf = id => [...shippedDoors(id).map(d => ({ ...d, shipped: true })), ...editorDoors(id)];
const doorOppSide = side => ({ L: 'R', R: 'L', T: 'B', B: 'T' })[side];
// Tile lines of a room for checking rock behind a door: the live grid if it was opened,
// else its saved new-room map, a repainted map, or the shipped generated map.
function gridLinesOf(id) {
  if (id === cur.id) return cur.grid;
  if (open[id]) return open[id].grid;
  return (data.rooms[id] && data.rooms[id].map) || (data.overrides[id] && data.overrides[id].map) || MAPS[id] || [];
}
// The at(step, i) inward ray behind a candidate door in one room, for checkDoor (door-drag.js):
// step tiles inward from the wall, i-th tile of the opening.
function inwardAt(roomId, side, w, cand) {
  const vert = w.orient === 'V', bx = boxOf(roomId), lines = gridLinesOf(roomId);
  const wallLocal = vert ? (side === 'R' ? w.line * CW - bx.x * CW - 1 : w.line * CW - bx.x * CW)
    : (side === 'B' ? w.line * CH - bx.y * CH - 1 : w.line * CH - bx.y * CH);
  const dc = side === 'L' ? 1 : side === 'R' ? -1 : 0, dr = side === 'T' ? 1 : side === 'B' ? -1 : 0;
  const cellWorld = w.cells[cand.cell], len = vert ? CH : CW;
  return (step, i) => {
    const along = cellWorld * len + cand.off + i - (vert ? bx.y * CH : bx.x * CW);
    const c = vert ? wallLocal + dc * step : along, r = vert ? along : wallLocal + dr * step;
    const row = lines[r];
    return row ? row[c] : undefined;
  };
}
// Doors already on the same wall as `w`, as {cell, off, size} for checkDoor (excludes door k).
function doorsOnWall(w, excludeK = -1) {
  const bx = boxOf(cur.id), vert = w.orient === 'V', origin = vert ? bx.y * CH : bx.x * CW, out = [];
  for (const d of doorsOf(cur.id)) {
    if (!d.shipped && d.k === excludeK) continue;
    const dw = d.w || sharedWall(cur.id, d.to, sideOrient(d.side));
    if (!dw || dw.orient !== w.orient || dw.line !== w.line) continue;
    const co = alongToCell(origin + d.a, dw);
    if (co) out.push({ cell: co.cell, off: co.off, size: d.b - d.a + 1 });
  }
  return out;
}
const checkCandidate = (cand, w, otherId, side, others) => checkDoor(cand, w, { others, inward: [inwardAt(cur.id, side, w, cand), inwardAt(otherId, doorOppSide(side), w, cand)] });
// Adding/removing doors on the canvas, with undo (the per-room history in undo-logic.js).
function removeDoorAt(k) {
  if (k < 0 || k >= (data.doors || []).length) return;
  beginHist('remove door');
  data.doors.splice(k, 1);
  if (doorSel === k) doorSel = -1; else if (doorSel > k) doorSel--;
  doorDrag = null; doorGhostAdd = null;
  commitHist();
  setDirty(true); refreshUi();
}
function addDoorAt(to, cand) {
  beginHist('add door');
  data.doors.push([cur.id, to, { cell: cand.cell, off: cand.off, size: cand.size }]);
  commitHist();
  doorSel = data.doors.length - 1;
  setDirty(true); refreshUi();
  toast(`Door to ${to} added. Drag it to move it, drag its ends to resize it.`);
}
const isDoorTile = (c, r) => doorsOf(cur.id).some(d => (d.side === 'L' || d.side === 'R') ? c === d.wall && r >= d.a && r <= d.b : r === d.wall && c >= d.a && c <= d.b);
// Copy/paste safety (editor/rooms/copy-paste.js): never overwrite tiles outside the room's cells, a
// door opening, or the outer rock ring (a cell edge with a neighbour outside every cell — the
// same leak rule the build checks in tools/works/author-works.mjs). Pastes clip around these.
const pasteBlocked = (c, r) => !inCells(c, r) || isDoorTile(c, r) || cur.cells.some(k => c >= k.c0 && c <= k.c1 && r >= k.r0 && r <= k.r1 && (c === k.c0 || c === k.c1 || r === k.r0 || r === k.r1) && [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].some(([cc, rr]) => !inCells(cc, rr)));

// --- art: drawings, scenery, blocks ------------------------------------------------------------
const artCache = new Map();
function artCanvas(name, i = 0) {
  const key = `${name}|${i}`;
  if (!artCache.has(key)) artCache.set(key, Object.hasOwn(data.sprites, name) ? frameCanvas(data.sprites[name], i) : null);
  return artCache.get(key);
}
// The room's art layer data; with create, made when missing.
function scOf(id, create = false) {
  if (!data.scenery[id] && create) data.scenery[id] = { items: [], tiles: {} };
  const sc = data.scenery[id];
  if (sc) { sc.items = sc.items || []; sc.tiles = sc.tiles || {}; }
  return sc || null;
}
const skinAt = (c, r) => { const sc = data.scenery[cur.id]; return (sc && sc.tiles && sc.tiles[`${c},${r}`]) || null; };
// Empty room settings are dropped before saving. A borrowed wall (likeWall) or custom sky
// colours alone are content (sceneryEntryEmpty in layer-fit.js): a dialog-created room's
// ticked wall would otherwise vanish on the first autosave (V2-BG-1).
function tidyScenery() {
  for (const [id, sc] of Object.entries(data.scenery)) {
    if (sc.tiles) for (const [k, n] of Object.entries(sc.tiles)) if (!data.blocks[n]) delete sc.tiles[k];
    if (sceneryEntryEmpty(sc)) delete data.scenery[id];
  }
}

// --- tiles -----------------------------------------------------------------------------------
const ROCK = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H']);
const solidAt = (c, r) => { const ch = cur.grid[r] && cur.grid[r][c]; return ch === undefined || ROCK.has(ch); };
function tri(g, pts, col) { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
// A sprite frame as a canvas, kept (the same frame is painted into many tiles and brush tiles).
const frameCache = new WeakMap();
function cachedFrame(spr, i = 0) {
  let byFrame = frameCache.get(spr);
  if (!byFrame) frameCache.set(spr, byFrame = []);
  if (!byFrame[i]) byFrame[i] = frameCanvas(spr, i);
  return byFrame[i];
}
function icon(g, ch, x, y) {
  const G = GLYPHS[ch] || {};
  const foe = data.foes[ch];
  // The game's own sprite for the glyph (or a custom enemy's drawing), scaled into the tile;
  // the letter circle below stays for glyphs that have no sprite.
  const sprName = glyphSpriteName(ch, foe && foe.sprite);
  const spr = sprName && ((Object.hasOwn(data.sprites, sprName) && data.sprites[sprName]) || (Object.hasOwn(SPR, sprName) && SPR[sprName]));
  let img = spr && cachedFrame(spr, thumbFrameIndex(spr));
  if (!spr && !foe && G.group === 'foe' && sprName) img = livePicture(`foe:${sprName}`); // drawn by code (the Foe Lab's)
  if (img && !(img.width === 1 && img.height === 1)) {
    const s = Math.min(1, 15 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * s)), hh = Math.max(1, Math.round(img.height * s));
    g.imageSmoothingEnabled = false;
    g.drawImage(img, x + ((T - w) >> 1), y + (G.air || (foe && foe.air) ? (T - hh) >> 1 : T - hh), w, hh);
    return;
  }
  g.fillStyle = foe ? '#f2c46d' : G.color || '#ccc';
  if (G.group === 'foe' || foe) { g.beginPath(); g.arc(x + 8, y + 8, 6, 0, 7); g.fill(); }
  else g.fillRect(x + 3, y + 3, 10, 10);
  g.fillStyle = '#0d0b12'; g.font = 'bold 10px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch, x + 8, y + 8.5);
}
function paintTile(g, ch, x, y, c, r) {
  g.clearRect(x, y, T, T);
  g.fillStyle = ((c / CW | 0) + (r / CH | 0)) % 2 ? '#100e17' : '#0e0c14';
  g.fillRect(x, y, T, T);
  if (ch === undefined) return;
  const edge = (dc, dr) => c === undefined ? false : !solidAt(c + dc, r + dr);
  const rockish = (base, lit) => {
    g.fillStyle = base; g.fillRect(x, y, T, T);
    g.fillStyle = lit;
    if (edge(0, -1)) g.fillRect(x, y, T, 2);
    if (edge(-1, 0)) g.fillRect(x, y, 1, T);
    if (edge(1, 0)) g.fillRect(x + T - 1, y, 1, T);
    if (edge(0, 1)) g.fillRect(x, y + T - 1, T, 1);
  };
  const skin = c !== undefined && cur.id && skinAt(c, r), blk = skin && data.blocks[skin];
  if (blk && blk.base === ch) {
    const img = artCanvas(blk.art, thumbFrameIndex(data.sprites[blk.art]));
    if (img) { g.imageSmoothingEnabled = false; g.drawImage(img, x, y, T, T); return; }
  }
  switch (ch) {
    case '.': return;
    case '#': rockish('#2c2840', '#6d6488'); return;
    case 'Y': rockish('#3a3448', '#8a82a0'); g.fillStyle = '#56506a'; g.fillRect(x, y + 5, T, 2); g.fillRect(x, y + 11, T, 2); return;
    case '%': rockish('#4a3c34', '#9a7a5a'); g.fillStyle = '#2a221e'; for (let i = 0; i < 4; i++) g.fillRect(x + 2 + i * 4, y + 5 + (i % 2) * 5, 2, 2); return;
    case 'X': rockish('#2c2840', '#6d6488'); g.strokeStyle = '#c8bca8'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 4, y + 2); g.lineTo(x + 8, y + 8); g.lineTo(x + 6, y + 14); g.moveTo(x + 8, y + 8); g.lineTo(x + 13, y + 10); g.stroke(); return;
    case 'G': g.fillStyle = '#3a2e14'; g.fillRect(x, y, T, T); g.fillStyle = '#d39953'; for (let i = 0; i < 3; i++) g.fillRect(x + 2 + i * 5, y, 2, T); return;
    case 'H': g.fillStyle = '#2a2632'; g.fillRect(x, y, T, T); g.fillStyle = '#6b5f74'; for (let i = 0; i < 4; i++) g.fillRect(x, y + 1 + i * 4, T, 2); return;
    case '=': g.fillStyle = '#b07a40'; g.fillRect(x, y, T, 4); g.fillStyle = '#e0b070'; g.fillRect(x, y, T, 1); g.fillStyle = '#5a3c20'; g.fillRect(x + 2, y + 4, 2, 3); g.fillRect(x + 12, y + 4, 2, 3); return;
    case ':': g.strokeStyle = '#8a6a3a'; g.setLineDash([3, 2]); g.strokeRect(x + 1.5, y + 1.5, T - 3, 3); g.setLineDash([]); return;
    case 'A': g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.beginPath(); g.arc(x + 8, y + 8, 5, 0, 7); g.stroke(); g.lineWidth = 1; return;
    case '~': g.fillStyle = '#9a2030'; g.fillRect(x, y, T, T); if (c === undefined || cur.grid[r - 1]?.[c] !== '~') { g.fillStyle = '#ff6a20'; g.fillRect(x, y, T, 6); g.fillStyle = '#ffe08a'; g.fillRect(x, y, T, 2); } return;
    case '^': for (let i = 0; i < 2; i++) tri(g, [x + i * 8, y + T, x + i * 8 + 4, y + 3, x + i * 8 + 8, y + T], '#e0614b'); g.fillStyle = '#fff2c0'; g.fillRect(x + 3, y + 4, 2, 2); g.fillRect(x + 11, y + 4, 2, 2); return;
    case 'v': for (let i = 0; i < 2; i++) tri(g, [x + i * 8, y, x + i * 8 + 4, y + T - 3, x + i * 8 + 8, y], '#e0614b'); return;
    case '<': for (let i = 0; i < 2; i++) tri(g, [x + T, y + i * 8, x + 3, y + i * 8 + 4, x + T, y + i * 8 + 8], '#e0614b'); return;
    case '>': for (let i = 0; i < 2; i++) tri(g, [x, y + i * 8, x + T - 3, y + i * 8 + 4, x, y + i * 8 + 8], '#e0614b'); return;
    default: icon(g, ch, x, y);
  }
}
function brushSwatch(ch) {
  const c = h('canvas', { width: T, height: T });
  const g = c.getContext('2d');
  if (ch.startsWith('blk:')) { const b = data.blocks[ch.slice(4)], img = b && artCanvas(b.art, thumbFrameIndex(data.sprites[b.art])); if (img) { g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, T, T); } return c; } // V2-content-5: idle-first like every thumb
  const saved = cur; cur = { grid: [[ch]] };
  paintTile(g, ch, 0, 0, 0, 0);
  cur = saved;
  return c;
}
// A brush tile's picture (34 px on screen, drawn at the tile's own resolution): the real sprite
// for enemies and items, the tile's painted look for terrain and hazards, the letter only when a
// glyph has neither. Sprites are fitted into the box with nearest-neighbour scaling, so the
// pixels stay hard-edged.
// A game boss's picture (its card sprite, GAME_BOSS_INFO), or null before the sprites load.
function bossPicture(k) {
  const b = GAME_BOSS_INFO[k], spr = b && b.sprite && Object.hasOwn(SPR, b.sprite) && SPR[b.sprite];
  if (!spr) return livePicture(`boss:${k}`); // drawn by code (the Vesper Regent), or a boss with no card yet
  const img = cachedFrame(spr, thumbFrameIndex(spr));
  return img && !(img.width === 1 && img.height === 1) ? img : null;
}
function brushTileCanvas(ch) {
  const S = 34, c = h('canvas', { width: S, height: S }), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  let img = null;
  if (ch.startsWith('blk:')) { const b = data.blocks[ch.slice(4)]; img = b && artCanvas(b.art, thumbFrameIndex(data.sprites[b.art])); } // V2-content-5: idle-first like foe thumbs
  else if (ch.startsWith('boss:')) img = bossPicture(ch.slice(5));
  else {
    const foe = data.foes[ch], sprName = glyphSpriteName(ch, foe && foe.sprite);
    const spr = sprName && ((Object.hasOwn(data.sprites, sprName) && data.sprites[sprName]) || (Object.hasOwn(SPR, sprName) && SPR[sprName]));
    img = spr && cachedFrame(spr, thumbFrameIndex(spr));
    if (!spr && !foe && (GLYPHS[ch] || {}).group === 'foe' && sprName) img = livePicture(`foe:${sprName}`);
    if (img && img.width === 1 && img.height === 1) img = null;
  }
  if (img) {
    const k = Math.min(32 / img.width, 32 / img.height, 3);
    const w = Math.max(1, Math.round(img.width * k)), hh = Math.max(1, Math.round(img.height * k));
    g.drawImage(img, (S - w) >> 1, (S - hh) >> 1, w, hh);
    return c;
  }
  g.drawImage(brushSwatch(ch), 0, 0, S, S);
  return c;
}

// Paint a saved/copied piece with the room's own tile painting (edges and block skins included),
// on a throwaway grid, so thumbnails and the paste preview look exactly like the room. Restores
// the open room afterwards; safe before any room is open (skins then simply do not paint).
function paintPieceTo(g2, piece, ox = 0, oy = 0) {
  const savedCur = cur, savedId = savedCur && savedCur.id, savedSc = savedId ? data.scenery[savedId] : undefined;
  cur = { id: savedId || null, grid: piece.rows.map(l => [...l]), w: piece.w, h: piece.h };
  if (savedId) data.scenery[savedId] = { items: [], tiles: { ...(piece.tiles || {}) } };
  try {
    piece.rows.forEach((row, r) => [...row].forEach((ch, c) => paintTile(g2, ch, ox + c * T, oy + r * T, c, r)));
  } finally {
    cur = savedCur;
    if (savedId) { if (savedSc) data.scenery[savedId] = savedSc; else delete data.scenery[savedId]; }
  }
}
// Copy/paste and saved pieces (editor/rooms/copy-paste.js + copy-paste-logic.js): rooms.js hands over
// just the tile operations it already has; selection, clipboard and pieces live in that module.
const cp = createCopyPaste({
  getTool: () => tool,
  setTool: t => setTool(t),
  roomSize: () => ({ w: cur.w, h: cur.h }),
  grid: () => cur.grid,
  skinAt,
  canPaste: (c, r) => !pasteBlocked(c, r),
  beginHistory: label => beginHist(label), endHistory: () => commitHist(),
  stamp: () => ++editSeq,
  commit, setTile,
  isFoe: ch => !!data.foes[ch] || GLYPHS[ch]?.group === 'foe',
  isGate: (c, r) => cur.grid[r] && cur.grid[r][c] === 'G',
  flies: ch => (data.foes[ch] ? data.foes[ch].air ?? isAirBase(data.foes[ch].base) : AIR_FOES.has(ch)),
  solid: (c, r) => solidAt(c, r),
  paintPiece: (g2, piece, x, y) => paintPieceTo(g2, piece, x, y),
  draw: () => draw(),
  refreshHint: () => refreshFooterHint(),
});

// --- room state ------------------------------------------------------------------------------
function openRoom(id) {
  if (!open[id]) {
    const src = data.rooms[id] ? data.rooms[id].map : (data.overrides[id] && data.overrides[id].map) || MAPS[id];
    const b = boxOf(id);
    const grid = src ? src.map(l => [...l]) : Array.from({ length: b.rows }, () => Array(b.cols).fill('#'));
    open[id] = { id, grid, w: b.cols, h: b.rows, view: null };
  }
  cur = open[id];
  // Changing rooms ends a paste and the Select tool (V7BEGIN-3): the clipboard
  // carries over (Ctrl+V pastes again), but paint drags in the new room must
  // paint, not select or drop a ghost from the last room. Back to the tool
  // the user last painted with, said out loud so the toolbar change is seen.
  const wasPasting = !!(cp && cp.pasting);
  if (cp) cp.onRoomChanged(); // selection and paste ghost belong to their room; the clipboard carries over
  const restoredTool = toolOnRoomChange({ tool, pasting: wasPasting, lastPaintTool });
  if (restoredTool !== tool) {
    setTool(restoredTool);
    const cap = restoredTool.charAt(0).toUpperCase() + restoredTool.slice(1);
    toast(wasPasting
      ? `Paste ended when you changed rooms. Back to painting with the ${cap} in ${id} — Ctrl+V pastes the copied piece again.`
      : `Back to painting with the ${cap} in ${id}.`, 4000);
  }
  rememberRecent({ type: 'room', id });
  catalogCache = null; // the Selected card's rooms-in-use follow the work
  cur.isNew = !!data.rooms[id];
  cur.cells = cellsOf(id);
  layer = h('canvas', { width: cur.w * T, height: cur.h * T });
  lg = layer.getContext('2d');
  for (let r = 0; r < cur.h; r++) for (let c = 0; c < cur.w; c++) paintTile(lg, cur.grid[r][c], c * T, r * T, c, r);
  if (cur.view) Object.assign(view, cur.view); else fit();
  location.hash = `room=${id}${mode === 'art' ? '&mode=art' : ''}`;
  rememberRoom(id);
  setSel(-1); gameArt = null; doorSel = -1; doorDrag = null; doorGhostAdd = null;
  refreshPlayData(); // play data summary card follows the room (editor/rooms/play-data.js)
  refreshUi();
  if (liveChecks) liveChecks.roomChanged();
}
let layer = null, lg = null;
function repaint(c, r) {
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const cc = c + dc, rr = r + dr;
    if (cc >= 0 && rr >= 0 && cc < cur.w && rr < cur.h) paintTile(lg, cur.grid[rr][cc], cc * T, rr * T, cc, rr);
  }
}
function commit() {
  const map = cur.grid.map(l => l.join(''));
  if (cur.isNew) {
    const r = data.rooms[cur.id];
    const oldMap = r.map; // before this edit: tunings follow their placement, not their slot (V2-ROOMS-5)
    r.map = map;
    r.params = syncPieceParams(r.params, map).params; // one setting per NPC, gun, module and lore plate
    { const fp = syncFoeParamsMapped(oldMap, map, r.foeParams, Object.keys(data.foes)).foeParams; // one tuning slot per placed foe (ENT-7)
      if (Object.keys(fp).length) r.foeParams = fp; else delete r.foeParams; } // never a slot with no placement (V2-content-1)
  } else {
    // A shipped room back at the shipped map has no change to store: drop the map claim (keeping
    // any params-only override), so undo leaves no redundant override behind (ROOMDATA-2).
    const oldOvMap = (data.overrides[cur.id] && data.overrides[cur.id].map) || MAPS[cur.id] || [];
    setOverrideMap(data.overrides, cur.id, map, MAPS[cur.id] || []);
    // The same per-placement tuning rides on the override (ENT-7), kept only while it tunes
    // something the shipped map does not already say. Positional remap from the pre-edit map
    // (override map if any, else the shipped map) so a survivor keeps its own tuning (V2-ROOMS-5).
    const ov = data.overrides[cur.id];
    const fp = syncFoeParamsMapped(oldOvMap, map, ov && ov.foeParams, Object.keys(data.foes)).foeParams;
    const anyTuned = Object.values(fp).some(l => (l || []).some(p => p.hp != null || p.speed != null || p.damage != null));
    if (Object.keys(fp).length && (anyTuned || (ov && ov.foeParams))) data.overrides[cur.id] = { ...(ov || {}), foeParams: fp };
    else if (ov && Object.hasOwn(ov, 'foeParams')) {
      const rest = { ...ov };
      delete rest.foeParams;
      if (Object.keys(rest).length) data.overrides[cur.id] = rest;
      else delete data.overrides[cur.id];
    }
  }
  setDirty(true);
  renderParams();
  if (data.rooms[cur.id] && (data.rooms[cur.id].start || data.rooms[cur.id].boss)) renderProps(); // the Goal and boss hints follow what is painted
}
let auto = null;
let liveChecks = null, saveCalls = 0; // live problem checks (editor/rooms/live-checks.js); saves in flight
const roomSnapshot = () => roomDataSnapshot(data);
function setDirty(v) {
  if (v) v = roomContentDirty(savedSnapshot, data, cur, MAPS); // unsaved only when the content differs from the last save (ROOMDATA-2)
  dirty = v;
  guideSoon();
  $('#state').innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>';
  if (v && auto) auto.poke();
  if (v && liveChecks) liveChecks.poke();
  if (v) scheduleDraft(); else clearDraft();
}
// Reload draft (RUX-7): unsaved room work (and the newest undo steps) kept in this browser
// only, so a reload with auto-save off — or inside auto-save's quiet seconds — loses
// nothing. The draft is adopted at boot only when the saved data is still exactly what the
// draft was taken against (draftAdoptable in undo-logic.js); any save drops it.
const DRAFT_KEY = 'jump-editor:room-draft:rooms';
let draftT = 0, draftFailNoted = false;
const roomSaves = createSentMarks(); // saves on their way (V5-persistence-5)
function writeDraft() {
  draftT = 0;
  if (!dirty || !cur) return;
  try {
    const payload = {
      v: 1, savedSnapshot, ...roomSaves.marks(), ts: Date.now(), curId: cur.id, mode,
      sections: clonePart({ rooms: data.rooms, overrides: data.overrides, doors: data.doors, scenery: data.scenery }),
      stacks: roomHist.exportStacks(50),
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
  } catch {
    if (!draftFailNoted) {
      draftFailNoted = true;
      toast('Unsaved work could not be kept in this browser (storage full or blocked): with auto-save off, a reload would lose it.', 7000);
    }
  }
}
function scheduleDraft() { clearTimeout(draftT); draftT = setTimeout(writeDraft, 700); }
function clearDraft() { clearTimeout(draftT); draftT = 0; try { localStorage.removeItem(DRAFT_KEY); } catch { /* private window */ } }
function adoptDraft() {
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { return null; }
  if (!draftAdoptable(draft, roomSnapshot())) { if (draft) clearDraft(); return null; }
  const s = draft.sections;
  if (s.rooms) data.rooms = s.rooms;
  if (s.overrides) data.overrides = s.overrides;
  if (Array.isArray(s.doors)) data.doors = s.doors;
  if (s.scenery) data.scenery = s.scenery;
  roomHist.importStacks(draft.stacks || {});
  toast('Restored your unsaved room work from before the reload (it was kept only in this browser). Save to keep it in the game; Ctrl+Z still undoes your last steps.', 8000);
  return draft;
}
// Undo (editor/rooms/undo-logic.js): one history per room, holding the room's parts — its
// tile map, its art layers, its room record (params, traps, name, boss, sounds, rects) or
// shipped-room override, and only the doors touching it. A gesture begins before it changes
// anything and commits after; a gesture that changed nothing keeps no step and leaves redo
// alone (RUX-4), and a step restores only the parts its gesture changed, so undoing a paint
// in one room can never delete another room's door (RUX-1) or lose typed sign text (RUX-2).
const UNDO_CAP = 400;
const capNotified = new Set(); // rooms whose oldest-step drop was already announced (RUX-6)
const clonePart = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
function captureRoomParts(id) {
  const src = (id === (cur && cur.id) ? cur.grid : (open[id] && open[id].grid) || (data.rooms[id] && data.rooms[id].map)
    || (data.overrides[id] && data.overrides[id].map) || MAPS[id] || []);
  let room = null;
  if (data.rooms[id]) { room = clonePart(data.rooms[id]); delete room.map; }
  else if (data.overrides[id]) { room = clonePart(data.overrides[id]); delete room.map; }
  return {
    map: src.map(l => (Array.isArray(l) ? l.join('') : String(l))),
    sc: data.scenery[id] ? clonePart(data.scenery[id]) : null,
    room,
    doors: (data.doors || []).filter(([a, b]) => a === id || b === id).map(clonePart),
  };
}
let doorFit = null; // the doors the last undo/redo had to adjust, for its toast
function applyRoomParts(id, parts, changed, fromParts) {
  const has = k => changed.includes(k);
  // The doors that were already broken before this step are not its to fix (V6-rooms-1).
  const broken = has('room') || has('doors') ? brokenDoors(data, liveRects(), id) : null;
  if (has('room')) {
    if (data.rooms[id]) {
      if (parts.room) data.rooms[id] = { ...clonePart(parts.room), map: data.rooms[id].map };
      else delete data.rooms[id];
    } else {
      const prevMap = data.overrides[id] && data.overrides[id].map;
      if (parts.room) data.overrides[id] = { ...clonePart(parts.room), ...(prevMap ? { map: prevMap } : {}) };
      else if (prevMap) data.overrides[id] = { map: prevMap };
      else delete data.overrides[id];
    }
    if (id === (cur && cur.id)) cur.cells = cellsOf(id); // a world-map move/resize changed the rects
  }
  if (has('sc')) { if (parts.sc) data.scenery[id] = clonePart(parts.sc); else delete data.scenery[id]; }
  if (has('map')) {
    const rows = (parts.map || []).map(l => [...l]);
    const entry = id === (cur && cur.id) ? cur : open[id];
    if (entry) { entry.grid = rows; entry.w = rows[0] ? rows[0].length : entry.w; entry.h = rows.length; entry.cells = cellsOf(id); }
    // Install the restored map in the record too (V3-ROOMS-1): undoRoom's commit() after
    // the step remaps foe tunings from the record's map to the grid; if the record still
    // held the pre-undo map, that remap re-indexed the already-restored tuning list
    // against the wrong map and silently dropped/shifted tunings.
    if (data.rooms[id]) data.rooms[id].map = (parts.map || []).slice();
    else setOverrideMap(data.overrides, id, (parts.map || []).slice(), MAPS[id] || []);
  }
  if (has('doors')) {
    data.doors = fromParts && fromParts.doors !== undefined
      ? restoreDoorsStep(data.doors || [], parts.doors || [], fromParts.doors || [], id)
      : restoreDoorsStep(data.doors || [], parts.doors || [], parts.doors || [], id);
  }
  // Defence in depth (V1-ROOMS-UNDO-1): a restore must never re-create a reference to a
  // room that no longer exists under that name (deleted or renamed since the step) — such
  // a door/arrival is invisible in the panel yet blocks every save.
  const existsRoom = roomExists;
  if (has('doors')) data.doors = scrubDoors(data.doors, existsRoom);
  if (has('room')) { const rec = data.rooms[id] || data.overrides[id]; if (rec) scrubRoomRefs(rec, existsRoom); }
  if (has('sc')) { const sc = data.scenery[id]; if (sc) scrubSceneryRefs(sc, existsRoom); }
  if (!broken) return false;
  const fit = fitDoors(data, liveRects(), id, broken);
  doorFit = fit.left.length || fit.reset.length ? fit : null;
  return !!doorFit;
}
const roomHist = createRoomHistory({
  capture: captureRoomParts, apply: applyRoomParts, cap: UNDO_CAP,
  check: (id, parts, changed, redo) => undoBlocked(data, liveRects(), id, parts, changed, redo),
  onDrop: id => {
    if (capNotified.has(id)) return;
    capNotified.add(id);
    toast(`Undo history is full (${UNDO_CAP} steps for ${id}): the oldest steps were let go. Ctrl+Z still undoes the recent ones.`, 6000);
  },
});
function beginHist(label) {
  if (!cur) return;
  roomHist.begin(cur.id, label);
  refreshUndoUi(); // a begin can commit a pending burst internally; the footer must not lag (V1 footer)
}
function commitHist(label) {
  const did = roomHist.commit(label);
  if (did) refreshUndoUi();
  return did;
}
function repaintLayer() {
  if (!layer || !cur) return;
  layer.width = cur.w * T; layer.height = cur.h * T;
  for (let r = 0; r < cur.h; r++) for (let c = 0; c < cur.w; c++) paintTile(lg, cur.grid[r][c], c * T, r * T, c, r);
}
function refreshUndoUi() {
  const undoBtn = $('#undo'), redoBtn = $('#redo');
  if (!undoBtn || !cur) return;
  const d = roomHist.depth(cur.id);
  undoBtn.disabled = !d.undo;
  redoBtn.disabled = !d.redo;
  undoBtn.title = d.undo ? `Undo: ${d.undoLabel} (Ctrl+Z)` : 'Nothing to undo (Ctrl+Z)';
  redoBtn.title = d.redo ? `Redo: ${d.redoLabel} (Ctrl+Y)` : 'Nothing to redo (Ctrl+Y)';
  const el = $('#undoDepth');
  if (el) el.textContent = d.undo || d.redo ? `undo ${d.undo} · redo ${d.redo}` : '';
}
// One Ctrl+Z / Ctrl+Y: the newest step of the open room, every part it changed.
function undoRoom(asRedo = false) {
  if (!cur) return;
  doorFit = null;
  const label = asRedo ? roomHist.redo(cur.id) : roomHist.undo(cur.id);
  if (!label) { toast(asRedo ? 'Nothing to redo.' : 'Nothing to undo.'); refreshUndoUi(); return; }
  if (label.refused) { toast(label.refused, 7000); refreshUndoUi(); return; }
  if (doorSel >= (data.doors || []).length) doorSel = -1;
  doorDrag = null; doorGhostAdd = null;
  pruneSel();
  cur.cells = cellsOf(cur.id);
  repaintLayer();
  commit(); // syncs the restored grid into the room/override and the params to its signs
  refreshUi(); // panels, world map, progress chip and the selected-room line all follow the restored room
  if (doorFit) toast(doorFitText(doorFit, asRedo), 7000);
}
// Esc mid-drag (RUX-9): put the tiles/drag back as they were at pointerdown, keep no step.
function cancelCanvasDrag() {
  drag = null; cv.style.cursor = '';
  if (roomHist.pendingId === cur.id) roomHist.abort();
  repaintLayer();
  if (cur) commit();
  $('#what').textContent = 'Drag cancelled.';
  draw();
}
let gateHintShown = false; // one boss-gate hint per stroke (V4-BEG-8)
// false: the tile was refused. pasted: an enemy from a pasted piece, whose tile the piece itself
// replaces, so what lies there now says nothing (writePaste judges its neighbours).
function setTile(c, r, ch, block = null, { pasted = false } = {}) {
  if (c < 0 || r < 0 || c >= cur.w || r >= cur.h || !inCells(c, r)) return;
  // Paint refusals with the fix named (V4-BEG-2/6): an enemy painted into solid rock spawns
  // boxed in and can never move, and an entity painted on the border ring replaces the
  // sealing edge (a failed save). Refuse both here, where the beginner can still aim one
  // tile in. Terrain and hazard brushes paint anywhere in the cells, as before.
  const glyphDef = GLYPHS[ch];
  const isFoePaint = !!data.foes[ch] || (glyphDef && glyphDef.group === 'foe');
  const isEntityPaint = isFoePaint || (glyphDef && glyphDef.group !== 'terrain' && glyphDef.group !== 'hazard');
  if (isFoePaint && !pasted && ROCK.has(cur.grid[r][c])) {
    toast(cur.grid[r][c] === 'G'
      ? 'That tile is a boss gate — paint the enemy beside the gate on open air instead, so its body is not standing in the gate.'
      : 'That tile is solid rock — paint the enemy on the open air tile just above the floor instead, so it has somewhere to stand.', 4500);
    return false;
  }
  if (isEntityPaint && isEdgeTile(cur.cells, c, r)) {
    toast('That\'s the room\'s edge row — it has to stay rock so the room is sealed. Paint it one tile in from the edge instead.', 4500);
    return false;
  }
  // The wake spawn moves: painting a P anywhere in a start room clears the old one, so there
  // is always exactly one (RDA-3 — P painted in two places fails every save with no fix).
  if (ch === 'P') {
    for (let rr = 0; rr < cur.h; rr++) for (let cc = 0; cc < cur.w; cc++) {
      if (cur.grid[rr][cc] === 'P' && !(cc === c && rr === r)) { cur.grid[rr][cc] = '.'; repaint(cc, rr); }
    }
  }
  const had = skinAt(c, r);
  if (cur.grid[r][c] === ch && had === block) return;
  cur.grid[r][c] = ch;
  // Boss gates only seal the doorway if nothing can jump over them (V4-BEG-8): say so the
  // moment one is painted, once per stroke.
  if (ch === 'G' && !gateHintShown) {
    gateHintShown = true;
    toast(gateAcross(c, r, doorsOf(cur.id))
      ? 'Boss gate painted. Paint rock directly left and right of the gate so nobody can jump over it.'
      : 'Boss gate painted. Paint rock directly above and below the gate so nobody can jump over it.', 5500);
  }
  if (had !== block) {
    if (block) scOf(cur.id, true).tiles[`${c},${r}`] = block; else delete data.scenery[cur.id].tiles[`${c},${r}`];
    setDirty(true);
  }
  repaint(c, r);
}
function stamp(c, r, ch, block) {
  const n = brushFootprint(ch, brushSize, data.foes);
  for (let dr = 0; dr < n; dr++) for (let dc = 0; dc < n; dc++) setTile(c + dc, r + dr, ch, block);
}
function lineCells(c0, r0, c1, r1) {
  const out = [], n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
  for (let i = 0; i <= n; i++) out.push([Math.round(c0 + (c1 - c0) * i / (n || 1)), Math.round(r0 + (r1 - r0) * i / (n || 1))]);
  return out;
}
function rectCells(c0, r0, c1, r1, hollow) {
  const out = [];
  for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++)
    if (!hollow || r === r0 || r === r1 || c === c0 || c === c1) out.push([c, r]);
  return out;
}
function flood(c, r, ch, block = null) {
  const keyAt = (x, y) => `${cur.grid[y][x]}|${skinAt(x, y) || ''}`;
  if (!(cur.grid[r] && cur.grid[r][c] !== undefined)) return;
  const from = keyAt(c, r);
  if (from === `${ch}|${block || ''}`) return;
  const st = [[c, r]];
  let n = 0;
  while (st.length && n < 40000) {
    const [x, y] = st.pop();
    if (x < 0 || y < 0 || x >= cur.w || y >= cur.h || keyAt(x, y) !== from || !inCells(x, y)) continue;
    setTile(x, y, ch, block); n++;
    st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
}

// --- view ------------------------------------------------------------------------------------
const cv = $('#view'), g = cv.getContext('2d');
function resize() { const r = $('#stage').getBoundingClientRect(); cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio; draw(); }
const MIN_FIT_ZOOM = 0.75; // Centre never shrinks tiles below ~12px: a wide room overflows and pans instead (V2-beginner-10)
let fitWasClampedFor = ''; // the room size key last left clamped by fit(), so a second Centre shows the whole room (V4-BEG-4)
function fit() {
  const r = $('#stage').getBoundingClientRect();
  const top = topInset(r.top, $('.viewbar').getBoundingClientRect().bottom);
  const trueZoom = Math.min(4, wholeZoom(r.width, r.height, top, cur.w * T, cur.h * T));
  const key = `${cur.id}:${cur.w}x${cur.h}`;
  const showWhole = fitWasClampedFor === key && trueZoom < MIN_FIT_ZOOM;
  const clamped = !showWhole && trueZoom < MIN_FIT_ZOOM;
  view.zoom = clamped ? MIN_FIT_ZOOM : Math.max(0.15, trueZoom);
  ({ x: view.x, y: view.y } = centredAt(r.width, r.height, top, cur.w * T * view.zoom, cur.h * T * view.zoom));
  if (clamped && fitWasClampedFor !== key) {
    fitWasClampedFor = key;
    toast('This room is bigger than the screen, so it stays at a paintable size — drag with the middle mouse button or Space held to move around, or press Centre again to show the whole room.', 7000);
  } else if (showWhole) {
    fitWasClampedFor = '';
    toast('Whole room shown (tiles are small). Press Centre again for a paintable size.', 5000);
  } else if (!clamped) fitWasClampedFor = '';
}
const toTile = (mx, my) => [Math.floor((mx - view.x) / (T * view.zoom)), Math.floor((my - view.y) / (T * view.zoom))];
let raf = 0;
// Label writes on the mousemove path only when the text actually changes (perf-editor-made):
// writing the same textContent still invalidates layout, and the next getBoundingClientRect
// (the other pointermove listeners, the next draw) then pays a forced reflow.
function setText(el, v) { if (el && el.textContent !== v) el.textContent = v; }
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); }
function drawNow() {
  if (!cur) return;
  { const r = $('#stage').getBoundingClientRect(); keepInView(view, cur.w * T * view.zoom, cur.h * T * view.zoom, r.width, r.height); }
  const d = devicePixelRatio, z = view.zoom * d, s = T * z;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#08070c'; g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = false;
  g.setTransform(z, 0, 0, z, view.x * d, view.y * d);
  if (mode === 'art') {
    (gameCam ? drawArtGameCam : drawArt)(g);
    g.setTransform(1, 0, 0, 1, view.x * d, view.y * d); drawPlayData(g, s); g.setTransform(1, 0, 0, 1, 0, 0);
    setText($('#zoomv'), `${Math.round(view.zoom * 100)}%`);
    // Animated scenery previews itself (ART-14): keep redrawing while a multi-frame
    // drawing is placed, throttled well below the frame rate.
    if (artAnimated()) { const now = performance.now(); if (now - artAnimT > 90) { artAnimT = now; draw(); } }
    return;
  }
  if ($('#realLook').checked) drawRealLook(g); else g.drawImage(layer, 0, 0);
  drawJumpGuides(g, { rows: cur.grid, roomId: cur.id, hover, scale: z }); // jump guide arcs (J), tiles mode only
  // outside the room's cells: locked rock
  g.fillStyle = '#000000a0';
  for (let r = 0; r < cur.h; r += CH) for (let c = 0; c < cur.w; c += CW) if (!inCells(c, r)) g.fillRect(c * T, r * T, CW * T, CH * T);
  g.setTransform(1, 0, 0, 1, view.x * d, view.y * d);
  if (showGrid && s >= 10) {
    g.strokeStyle = '#ffffff10'; g.lineWidth = 1; g.beginPath();
    for (let c = 0; c <= cur.w; c++) { g.moveTo(c * s + .5, 0); g.lineTo(c * s + .5, cur.h * s); }
    for (let r = 0; r <= cur.h; r++) { g.moveTo(0, r * s + .5); g.lineTo(cur.w * s, r * s + .5); }
    g.stroke();
  }
  // camera cells (one screen each)
  g.strokeStyle = '#f2c46d40'; g.setLineDash([6, 4]); g.beginPath();
  for (let c = 0; c <= cur.w; c += CW) { g.moveTo(c * s, 0); g.lineTo(c * s, cur.h * s); }
  for (let r = 0; r <= cur.h; r += CH) { g.moveTo(0, r * s); g.lineTo(cur.w * s, r * s); }
  g.stroke(); g.setLineDash([]);
  // doors: gold frames you can drag (door-drag.js); shipped doors muted with a lock.
  // The hit boxes for the pointer are worked out here, in stage pixels, while drawing.
  const dlist = doorsOf(cur.id);
  const halfHandle = Math.max(.25, Math.min(.8, 7 / (T * view.zoom))), halfX = Math.max(.28, Math.min(.8, 8 / (T * view.zoom)));
  drawDoorFrames(g, dlist, { s, selectedK: doorSel, halfHandle, halfX });
  doorHits = dlist.map(dd => doorHitRects(dd, view, T * view.zoom, halfHandle, halfX));
  drawEdgeGrips(g, s);
  if (doorDrag && doorDrag.ghost) drawDoorGhost(g, doorDrag.ghost, s);
  else if (doorGhostAdd) drawDoorGhost(g, doorGhostAdd, s);
  // live-check problems on their tiles (editor/rooms/live-checks.js)
  if (liveChecks) liveChecks.drawMarks(g, s);
  drawTrapMarks(g, s); // this room's trap machines, gold (Traps settings)
  drawBossMark(g, s); // the boss fighting in this room of yours, at its anchor
  drawPlayData(g, s); // play data overlay (editor/rooms/play-data.js)
  // tool preview
  const pv = preview();
  if (pv) { g.fillStyle = '#f2c46d55'; for (const [c, r] of pv) g.fillRect(c * s, r * s, s, s); }
  if (hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < cur.w && hover[1] < cur.h) {
    const n = brushFootprint(brush, brushSize, data.foes);
    g.strokeStyle = '#f2c46d'; g.lineWidth = 1.5; g.strokeRect(hover[0] * s + .5, hover[1] * s + .5, s * n - 1, s * n - 1);
  }
  // selection outline (marching ants) and the see-through paste preview following the mouse
  if (cp.drawOverlay(g, s)) draw();
  if (flash && performance.now() < flash.until) {
    g.strokeStyle = '#e0614b'; g.lineWidth = 3; g.strokeRect((flash.c - 1) * s, (flash.r - 1) * s, s * 3, s * 3); draw();
  }
  $('#zoomv').textContent = `${Math.round(view.zoom * 100)}%`;
}
function preview() {
  if (!drag || !drag.start || !hover) return null;
  const [c0, r0] = drag.start, [c1, r1] = hover;
  if (drag.tool === 'rect') return rectCells(c0, r0, c1, r1, false);
  if (drag.tool === 'box') return rectCells(c0, r0, c1, r1, true);
  if (drag.tool === 'line') return lineCells(c0, r0, c1, r1);
  return null;
}

// Resize grips on the room canvas itself (BEG-3): gold squares on the right and bottom edges
// of your own room (and the corner), just outside the tiles. Dragging one resizes by whole
// screens through the same applyResize as the world map and the Size numbers. The hit zone
// sits mostly outside the painted edge, so painting the last column still paints.
function drawEdgeGrips(g, s) {
  if (mode !== 'tiles' || !cur || !cur.isNew) return;
  const pts = [[cur.w, cur.h / 2], [cur.w / 2, cur.h], [cur.w, cur.h]];
  const half = Math.max(6, Math.min(12, s * 0.35));
  g.save();
  for (const [tx, ty] of pts) {
    const x = tx * s, y = ty * s;
    g.fillStyle = '#ffca42'; g.strokeStyle = '#171931'; g.lineWidth = 2;
    g.fillRect(x - half, y - half, half * 2, half * 2);
    g.strokeRect(x - half + 1, y - half + 1, half * 2 - 2, half * 2 - 2);
  }
  g.restore();
}
function edgeZoneAt(mx, my) {
  if (mode !== 'tiles' || !cur || !cur.isNew) return null;
  const ex = view.x + cur.w * T * view.zoom, ey = view.y + cur.h * T * view.zoom;
  const onR = mx >= ex - 3 && mx <= ex + 14 && my >= view.y - 6 && my <= ey + 6;
  const onB = my >= ey - 3 && my <= ey + 14 && mx >= view.x - 6 && mx <= ex + 6;
  return onR && onB ? 'rb' : onR ? 'r' : onB ? 'b' : null;
}

// --- input -----------------------------------------------------------------------------------
cv.addEventListener('contextmenu', e => e.preventDefault());
// --- draggable doors on the canvas (geometry in door-drag.js) ----------------------------------
const inRect = (mx, my, r) => r && mx >= r.x && my >= r.y && mx < r.x + r.w && my < r.y + r.h;
function doorHitAt(mx, my) {
  if (layerLocks.doors) return null;
  for (let i = doorHits.length - 1; i >= 0; i--) {
    const ht = doorHits[i];
    const onMarker = inRect(mx, my, ht.marker);
    if (inRect(mx, my, ht.x)) return { ...ht, type: 'x', onMarker };
    if (inRect(mx, my, ht.a)) return { ...ht, type: 'a', onMarker };
    if (inRect(mx, my, ht.b)) return { ...ht, type: 'b', onMarker };
    // The frame's body: with a paint tool, only the wall tile (the marker)
    // grabs the door; the tile just inside the frame paints (V7BEGIN-4).
    if (inRect(mx, my, ht.body) && doorPressGrabsDoor({ type: 'body', onMarker, tool })) return { ...ht, type: 'body', onMarker };
  }
  return null;
}
// The inside tile of a door frame (in the frame, off the wall tile and off
// its handles/x): with a paint tool a press there paints, so the hover says
// so instead of promising a door drag (V7BEGIN-4).
function doorInnerAt(mx, my) {
  for (let i = doorHits.length - 1; i >= 0; i--) {
    const ht = doorHits[i];
    if (inRect(mx, my, ht.body) && !inRect(mx, my, ht.marker) && !inRect(mx, my, ht.x) && !inRect(mx, my, ht.a) && !inRect(mx, my, ht.b)) return ht;
  }
  return null;
}
// A new door where the pointer is: on a wall this room shares with a neighbour, at the tile
// under the pointer (the build's default size). Null when the pointer is not on such a wall.
function doorAddAt(c, r) {
  if (layerLocks.doors) return null;
  const bx = boxOf(cur.id);
  for (const other of neighbours(cur.id)) {
    if (!data.rooms[cur.id] && !data.rooms[other]) continue; // as in the Doors panel: one side must be a new room
    const w = sharedWall(cur.id, other);
    if (!w) continue;
    const vert = w.orient === 'V';
    const side = vert ? (w.aLeft ? 'R' : 'L') : (w.aTop ? 'B' : 'T');
    const wall = vert ? (side === 'R' ? w.line * CW - bx.x * CW - 1 : w.line * CW - bx.x * CW)
      : (side === 'B' ? w.line * CH - bx.y * CH - 1 : w.line * CH - bx.y * CH);
    if (vert ? c !== wall : r !== wall) continue;
    const alongLocal = vert ? r : c;
    const co = alongToCell((vert ? bx.y * CH : bx.x * CW) + alongLocal, w);
    if (!co) continue;
    const cand = { cell: co.cell, off: co.off, size: DEFAULT_SIZE };
    const res = checkCandidate(cand, w, other, side, doorsOnWall(w));
    return { to: other, w, side, wall, cand, ok: res.ok, reason: res.ok ? '' : doorRefusalText(res, doorSpotText({ room: cur.id, side, to: other, a: alongLocal, b: alongLocal + cand.size - 1 })), a: alongLocal, b: alongLocal + cand.size - 1, label: `+ door to ${other}` };
  }
  return null;
}
function startDoorDrag(hit, mx, my) {
  const d = hit.door, w = d.w, vert = w.orient === 'V', bx = boxOf(cur.id);
  const orig = normalizeDoor(data.doors[hit.k][2], w), span = doorWorldSpan(orig, w);
  const alongFloat = vert ? (my - view.y) / (T * view.zoom) : (mx - view.x) / (T * view.zoom);
  doorSel = hit.k;
  doorSelStamp = ++editSeq;
  doorDrag = {
    k: hit.k, to: d.to, w, side: d.side, wall: d.wall, vert, mode: hit.type,
    origOpts: JSON.parse(JSON.stringify(data.doors[hit.k][2] || {})), orig,
    grabLocal: Math.floor(alongFloat), origA: d.a, origB: d.b,
    origStart: span.start, origEnd: span.end, origin: vert ? bx.y * CH : bx.x * CW,
    others: doorsOnWall(w, hit.k), valid: true, reason: '', ghost: null,
  };
}
function doorDragMove(mx, my) {
  const dd = doorDrag;
  if (!dd) return;
  const alongLocal = Math.floor(dd.vert ? (my - view.y) / (T * view.zoom) : (mx - view.x) / (T * view.zoom));
  const pointerWorld = dd.origin + alongLocal;
  let cand = null, ghostA, ghostB;
  if (dd.mode === 'a') { ghostA = alongLocal; ghostB = dd.origB; const co = alongToCell(pointerWorld, dd.w); if (co) cand = { cell: co.cell, off: co.off, size: dd.origEnd - pointerWorld + 1 }; }
  else if (dd.mode === 'b') { ghostA = dd.origA; ghostB = alongLocal; const co = alongToCell(dd.origStart, dd.w); if (co) cand = { cell: co.cell, off: co.off, size: pointerWorld - dd.origStart + 1 }; }
  else {
    const startWorld = dd.origStart + (pointerWorld - (dd.origin + dd.grabLocal));
    ghostA = startWorld - dd.origin; ghostB = ghostA + dd.orig.size - 1;
    const co = alongToCell(startWorld, dd.w); if (co) cand = { cell: co.cell, off: co.off, size: dd.orig.size };
  }
  const res = cand ? checkCandidate(cand, dd.w, dd.to, dd.side, dd.others)
    : { ok: false, reason: `That is past the end of the wall this room shares with ${dd.to} — drag the door back along the wall.` };
  if (!res.ok) res.reason = doorRefusalText(res, doorSpotText({ room: cur.id, side: dd.side, to: dd.to, a: Math.min(ghostA, ghostB), b: Math.max(ghostA, ghostB) }));
  if (res.ok) {
    const o = data.doors[dd.k][2] || (data.doors[dd.k][2] = {});
    o.cell = cand.cell; o.off = cand.off; o.size = cand.size;
    dd.valid = true; dd.reason = ''; dd.ghost = null;
    setDirty(true); renderDoors();
    $('#what').textContent = `door to ${dd.to}: ${dd.mode === 'body' ? 'drag to move it' : 'drag the ends to resize it'} · Delete removes it`;
  } else {
    dd.valid = false; dd.reason = res.reason;
    dd.ghost = { side: dd.side, wall: dd.wall, a: Math.min(ghostA, ghostB), b: Math.max(ghostA, ghostB), ok: false };
    $('#what').textContent = res.reason;
  }
  draw();
}
function endDoorDrag() {
  const dd = doorDrag;
  if (!dd) return;
  doorDrag = null; cv.style.cursor = '';
  if (!dd.valid && data.doors[dd.k]) {
    data.doors[dd.k][2] = dd.origOpts;
    setDirty(true); renderDoors();
    if (dd.reason) toast(dd.reason, 3200);
  }
  commitHist(); // an invalid drag ends where it began: no step, redo kept (RUX-4)
  draw();
}
cv.addEventListener('pointerdown', e => {
  if (!cur) return; // before boot / during the save reload: no room is open yet (V2-ROOMS-7)
  cv.setPointerCapture(e.pointerId);
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (e.button === 1 || spaceDown || (e.button === 0 && tool === 'pan' && mode === 'tiles')) { drag = { pan: true, mx, my, vx: view.x, vy: view.y }; return; }
  if (mode === 'art') return artDown(e, mx, my);
  const [c, rr] = toTile(mx, my);
  if (cp.handleDown(e, [c, rr])) { draw(); return; } // paste drop / Select drag (editor/rooms/copy-paste.js)
  if (e.altKey || tool === 'pick') { const ch = cur.grid[rr] && cur.grid[rr][c]; if (ch === undefined) return; const sk = skinAt(c, rr); setBrush(sk && data.blocks[sk] && data.blocks[sk].base === ch ? `blk:${sk}` : ch); return; }
  // Room-edge resize grips (above): drag the gold squares on the right/bottom edge.
  if (e.button === 0) {
    const ez = edgeZoneAt(mx, my);
    if (ez) {
      const b = boxOf(cur.id);
      // No history step starts here: nothing has changed yet, and applyResize (on release)
      // begins the one resize step itself, so a cancelled confirm keeps no step at all.
      drag = { edgeResize: { edge: ez, newW: b.w, newH: b.h } };
      cv.style.cursor = ez === 'r' ? 'ew-resize' : ez === 'b' ? 'ns-resize' : 'nwse-resize';
      draw();
      return;
    }
  }
  // Doors on the canvas: drag your gold doors, click their x to remove, click a shared wall to add one.
  if (e.button === 0) {
    const hit = doorHitAt(mx, my);
    if (hit) {
      if (hit.type === 'x') { removeDoorAt(hit.k); return; }
      if (hit.shipped) { toast(`The door to ${hit.to} is part of the built game, so it cannot be moved. Your own doors are gold.`); return; }
      beginHist('move door'); startDoorDrag(hit, mx, my);
      cv.style.cursor = hit.type === 'body' ? 'grabbing' : (hit.door.w.orient === 'V' ? 'ns-resize' : 'ew-resize');
      renderDoors(); draw(); return;
    }
    const add = doorAddAt(c, rr);
    if (add) {
      if (add.ok) addDoorAt(add.to, add.cand); else toast(add.reason, 3200);
      return;
    }
  }
  if (brushBoss && e.button !== 2 && tool !== 'select') { placeBossAt(c, rr); return; }
  const ch = e.button === 2 ? '.' : brush, block = e.button === 2 ? null : brushBlock;
  beginHist(e.button === 2 ? 'erase' : tool === 'fill' ? 'fill' : tool === 'rect' ? 'fill rectangle' : tool === 'box' ? 'box outline' : tool === 'line' ? 'draw line' : 'paint');
  drag = { tool, ch, block, start: [c, rr], last: [c, rr] };
  if (tool === 'pencil') stamp(c, rr, ch, block);
  else if (tool === 'fill') { flood(c, rr, ch, block); drag = null; commit(); commitHist(); }
  draw();
});
cv.addEventListener('pointermove', e => {
  if (!cur) return; // before boot / during the save reload: no room is open yet (V2-ROOMS-7)
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  hover = toTile(mx, my);
  if (mode === 'art') { artMove(e, mx, my); return; }
  const [c, rr] = hover;
  const ch = cur.grid[rr] && cur.grid[rr][c];
  setText($('#at'), ch === undefined ? '-' : `tile ${c}, ${rr}`);
  setText($('#what'), tileHintText(c, rr));
  if (!drag && !doorDrag && mode === 'tiles') { const ez = edgeZoneAt(mx, my); if (ez) cv.style.cursor = ez === 'r' ? 'ew-resize' : ez === 'b' ? 'ns-resize' : 'nwse-resize'; }
  if (doorDrag) { doorDragMove(mx, my); return; }
  if (!drag) {
    const hit = doorHitAt(mx, my);
    const inner = !hit && isPaintTool(tool) ? doorInnerAt(mx, my) : null;
    if (hit) {
      doorGhostAdd = null;
      cv.style.cursor = hit.type === 'x' ? 'pointer' : hit.shipped ? 'default' : hit.type === 'body' ? 'grab' : (hit.door.w.orient === 'V' ? 'ns-resize' : 'ew-resize');
      $('#what').textContent = hit.shipped ? `door to ${hit.to} (built into the game: it cannot be moved)` : `door to ${hit.to}: drag to move, drag its ends to resize, × or Delete removes it`;
      // On the wall tile with a paint tool, say where painting happens too (V7BEGIN-4).
      if (hit.type === 'body' && hit.onMarker && isPaintTool(tool)) $('#what').textContent += ' · with a paint tool, the tile just inside this door paints';
    } else if (inner) {
      // Just inside a door frame with a paint tool: painting here paints (V7BEGIN-4).
      doorGhostAdd = null; cv.style.cursor = '';
      $('#what').textContent = `${$('#what').textContent} · inside the door to ${inner.to}: painting here paints — grab the door's gold wall tile to move it`;
    } else {
      doorGhostAdd = doorAddAt(c, rr);
      if (doorGhostAdd) {
        cv.style.cursor = doorGhostAdd.ok ? 'crosshair' : 'not-allowed';
        $('#what').textContent = doorGhostAdd.ok ? `+ door to ${doorGhostAdd.to}: click to add a door here` : `+ door to ${doorGhostAdd.to}: ${doorGhostAdd.reason}`;
      } else cv.style.cursor = '';
    }
  }
  if (drag && drag.edgeResize) {
    const ez = drag.edgeResize, tilePx = T * view.zoom;
    if (ez.edge.includes('r')) ez.newW = Math.max(1, Math.min(6, Math.round((mx - view.x) / tilePx / CW)));
    if (ez.edge.includes('b')) ez.newH = Math.max(1, Math.min(6, Math.round((my - view.y) / tilePx / CH)));
    if (ez.edge === 'r') ez.newH = boxOf(cur.id).h;
    if (ez.edge === 'b') ez.newW = boxOf(cur.id).w;
    $('#what').textContent = `${cur.id}: ${ez.newW} x ${ez.newH} screens — release to resize`;
  }
  else if (drag && drag.pan) { view.x = drag.vx + mx - drag.mx; view.y = drag.vy + my - drag.my; }
  else if (cp.handleMove([c, rr])) { draw(); return; } // pasting follows the mouse; Select drags a rectangle
  else if (drag && drag.tool === 'pencil') { for (const [x, y] of lineCells(...drag.last, c, rr)) stamp(x, y, drag.ch, drag.block); drag.last = [c, rr]; }
  draw();
});
cv.addEventListener('pointerup', () => {
  gateHintShown = false;
  if (!cur) return; // before boot / during the save reload: no room is open yet (V2-ROOMS-7)
  if (drag && drag.edgeResize) {
    const ez = drag.edgeResize; drag = null; cv.style.cursor = '';
    applyResize(cur.id, ez.newW, ez.newH);
    draw();
    return;
  }
  if (doorDrag) { endDoorDrag(); return; }
  if (mode === 'tiles' && cp.handleUp()) { draw(); return; } // finished dragging a selection
  if (mode === 'art' && drag && drag.cut) { const d = drag; drag = null; roomHist.cancel(); cutPiece(d); draw(); return; }
  if (mode === 'art' && drag && !drag.pan) { drag = null; commitHist(); renderArt(); draw(); return; }
  if (drag && !drag.pan) {
    const pv = preview();
    if (pv) for (const [c, r] of pv) setTile(c, r, drag.ch, drag.block);
    commit(); // sync first (sign texts follow the new sign count), then the step captures it all
    commitHist();
  }
  if (drag && !drag.pan) cur.view = { ...view };
  drag = null; draw();
});
cv.addEventListener('pointercancel', () => {
  if (!cur) return; // before boot / during the save reload: no room is open yet (V2-ROOMS-7)
  if (doorDrag) { endDoorDrag(); return; }
  if (drag && !drag.pan && mode === 'tiles') { cancelCanvasDrag(); return; }
  if (drag && drag.art) { roomHist.abort(); drag = null; renderArt(); draw(); return; }
  drag = null; draw();
});
cv.addEventListener('pointerleave', () => { hover = null; doorGhostAdd = null; draw(); });
// Zoom by `f` around a point of the stage (its centre by default). Touchpads send many small wheel
// steps, so the wheel zooms in proportion to how far it turned.
function zoomBy(f, mx, my) {
  const r = $('#stage').getBoundingClientRect();
  if (mx === undefined) { mx = r.width / 2; my = r.height / 2; }
  const z = Math.max(0.15, Math.min(8, view.zoom * f));
  view.x = mx - (mx - view.x) * z / view.zoom; view.y = my - (my - view.y) * z / view.zoom; view.zoom = z;
  cur.view = { ...view }; draw();
}
cv.addEventListener('wheel', e => {
  if (!cur) return; // before boot / during the save reload: no room is open yet (V2-ROOMS-7)
  e.preventDefault();
  const r = cv.getBoundingClientRect(), dy = Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 40 : e.deltaY));
  zoomBy(Math.exp(-dy * 0.0012), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

const TOOLS = TOOL_KEYS; // tool ids, labels and keys: single-sourced in shared/shortcut-table.js
const TOOL_ICON = { pencil: 'pencil', select: 'copy', rect: 'frect', box: 'box', line: 'line', fill: 'bucket', pick: 'pick', pan: 'pan' };
// The footer's tile words (#what), shared by the pointer-move readout and the
// refresh below so both say the same thing (V9-BEG-2).
function tileHintText(c, rr) {
  const ch = cur.grid[rr] && cur.grid[rr][c];
  if (ch === undefined) return '-';
  return `${ch === '.' ? 'Air' : (data.foes[ch] ? `${data.foes[ch].name} (your enemy)` : (GLYPHS[ch] || {}).name || ch)}${skinAt(c, rr) ? ` · block ${skinAt(c, rr)}` : ''}${isDoorTile(c, rr) ? ' · door' : ''}${cur.cells && !inCells(c, rr) ? ' · locked (outside the room)' : ''}`;
}
// Recompute the footer for the tool now active, without waiting for the next
// pointer move. A room switch ends a paste and restores the painting tool
// (setTool, called from openRoom); the footer used to keep promising "click to
// paste" for a paste that no longer existed until the pointer happened to
// move (V9-BEG-2). Mid-drag hints (a door drag, a stroke) are left alone.
function refreshFooterHint() {
  if (!cur || mode !== 'tiles' || drag || doorDrag) return;
  const what = $('#what');
  if (!what) return;
  if (!hover) { setText(what, '-'); setText($('#at'), '-'); return; }
  const [c, rr] = hover;
  setText($('#at'), `tile ${c}, ${rr}`);
  setText(what, tileHintText(c, rr));
  if (cp && cp.pasting) what.textContent += ' · click to paste (H / V flip, Esc cancel)';
}
function setTool(t) { tool = t; if (isPaintTool(t)) lastPaintTool = t; if (t !== 'select') cp.cancelSelectionDrag(); for (const b of document.querySelectorAll('.tool')) b.classList.toggle('on', b.dataset.t === t); refreshFooterHint(); }
function setBrush(ch) {
  const blk = ch.startsWith('blk:') && data.blocks[ch.slice(4)];
  brushBoss = bossOfBrush(ch, GAME_BOSSES);
  brush = blk ? blk.base : brushBoss ? 'K' : ch; brushBlock = blk ? ch.slice(4) : null;
  for (const b of document.querySelectorAll('#brushes .brush')) { const on = b.dataset.ch === ch; b.classList.toggle('on', on); if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (tool === 'pick' || tool === 'pan') setTool('pencil');
  // Picking a brush means painting next: leave Select for the last painting
  // tool, so the next drag paints instead of silently selecting (V7BEGIN-3's
  // same trap in the same room). A paste in progress keeps its tool until it
  // lands or is cancelled.
  else if (tool === 'select' && !(cp && cp.pasting)) setTool(lastPaintTool);
  renderBrushCard();
}
// Pick a brush from outside the panel (the Library, a hint's button, #brush=c): open its group,
// clear the search, show it, and switch to painting tiles. False if there is no such brush here.
function brushGroupOf(ch) {
  if (ch.startsWith('blk:')) return 'blocks';
  if (ch.startsWith('boss:')) { const k = bossOfBrush(ch, GAME_BOSSES); return k ? (GAME_BOSS_INFO[k].mini ? 'mini' : 'boss') : null; }
  if (data.foes[ch]) return 'custom';
  return GLYPHS[ch] ? GLYPHS[ch].group : null;
}
function useBrush(ch) {
  const grp = brushGroupOf(ch);
  if (!grp || (ch.startsWith('blk:') && !data.blocks[ch.slice(4)])) return false;
  if (grp === 'special' && cur.isNew && !NEW_ROOM_PIECES.includes(ch) && !(ch === 'P' && data.rooms[cur.id] && data.rooms[cur.id].start)) { toast(`${GLYPHS[ch].name} only goes in the game's own rooms.`, 4000); return false; }
  if (mode === 'art') setMode('tiles');
  collapsedGroups.delete(grp);
  brushQuery = ''; if ($('#brushSearch')) $('#brushSearch').value = ''; renderFound();
  if (brushCat !== 'all' && !groupsInCat([{ id: grp }], brushCat).length) brushCat = catOfGroup(grp);
  buildBrushes();
  setBrush(ch);
  const tile = [...document.querySelectorAll('#brushes .brush')].find(b => b.dataset.ch === ch);
  if (tile) { tile.scrollIntoView({ block: 'nearest' }); tile.focus({ preventScroll: true }); }
  return true;
}
// A game boss in a room of your own (rooms[id].boss): the fight, its gates and anchor.
function setRoomBoss(k) {
  const r = data.rooms[cur.id];
  if (!r) return;
  beginHist('boss in room');
  if (k && GAME_BOSSES.includes(k)) r.boss = k; else delete r.boss;
  commitHist();
  etrack('room_boss', { boss: k || 'none' });
  setDirty(true); renderProps();
  if (!k) return;
  const todo = bossRoomAdvice(k, cur.grid.map(l => l.join('')));
  if (todo.length) { useBrush(todo[0].brush); toast(`${bossLabel(k)} fights here. ${todo.map(a => a.text).join(' ')}`, 6000); }
  else toast(`${bossLabel(k)} fights here. Play the room to try it.`, 4000);
}
// The Bosses brush: one click puts that boss in this room (rooms[id].boss) and its Boss anchor (K)
// on the clicked tile, moving any earlier anchor, as one undo step. A room has one boss fight, so
// a different boss replaces the one there. The game's own rooms keep their bosses.
function placeBossAt(c, rr) {
  const k = brushBoss, r = data.rooms[cur.id];
  if (!(cur.grid[rr] && cur.grid[rr][c] !== undefined)) return;
  if (!r) { toast(`${bossLabel(k)} can fight in a room of your own: make one with New room (or open one), then click where it should stand.`, 6000); return; }
  const was = r.boss;
  beginHist('place boss');
  r.boss = k;
  for (let y = 0; y < cur.h; y++) for (let x = 0; x < cur.w; x++) if (cur.grid[y][x] === 'K' && !(x === c && y === rr)) { cur.grid[y][x] = '.'; repaint(x, y); }
  setTile(c, rr, 'K', null);
  commit(); commitHist();
  etrack('room_boss', { boss: k, from: 'brush' });
  setDirty(true); renderProps(); guideSoon(); draw();
  const todo = bossRoomAdvice(k, cur.grid.map(l => l.join(''))).filter(a => a.id !== 'anchor');
  const swap = was && was !== k ? ` (it replaces ${bossLabel(was)}: one boss fight per room)` : '';
  toast(`${bossLabel(k)} fights here${swap}. ${todo.length ? todo.map(a => a.text).join(' ') : 'Play the room to try it.'}`, 6000);
}
// The boss of a room of yours, drawn over its Boss anchor so the room shows who fights there.
function drawBossMark(g, s) {
  const r = data.rooms[cur.id], k = r && r.boss;
  if (!k) return;
  let at = null;
  for (let y = 0; y < cur.h && !at; y++) for (let x = 0; x < cur.w; x++) if (cur.grid[y][x] === 'K') { at = [x, y]; break; }
  if (!at) return;
  const img = bossPicture(k);
  g.save();
  if (img) {
    const hgt = 3 * s, w = img.width * hgt / img.height;
    g.globalAlpha = 0.85; g.imageSmoothingEnabled = false;
    g.drawImage(img, (at[0] + 0.5) * s - w / 2, (at[1] + 1) * s - hgt, w, hgt);
    g.globalAlpha = 1;
  }
  g.fillStyle = '#ffca42'; g.font = `${Math.max(9, Math.round(s * 0.55))}px sans-serif`; g.textAlign = 'center';
  g.fillText(bossLabel(k), (at[0] + 0.5) * s, (at[1] + 1) * s - 3 * s - 4);
  g.restore();
}
// --- traps in a room of your own (rooms[id].traps, js/works/world/traps.js) ----------------------------
// A shipped room carries its own list (SHIPPED_TRAPS, B14); a room of yours carries the list
// saved here, and the game runs exactly that list (makeTraps). The settings below edit it; the
// canvas marks each machine (drawTrapMarks) so it can be placed by eye.
function trapsOf(id) {
  const mine = data.rooms[id] && Array.isArray(data.rooms[id].traps) ? data.rooms[id].traps : null;
  return mine && mine.length ? mine : (SHIPPED_TRAPS[id] || []);
}
function addTrap(kind) {
  const r = data.rooms[cur.id];
  if (!r || !GAME_TRAPS[kind]) return false;
  beginHist('add trap');
  const b = boxOf(cur.id);
  (r.traps = r.traps || []).push(trapTemplate(kind, b.cols, b.rows));
  commitHist();
  etrack('room_trap_add', { kind });
  setDirty(true); renderProps(); draw();
  toast(`${GAME_TRAPS[kind].name} added to ${cur.id}. Move it under Traps, then Play-test the room.`, 4500);
  return true;
}
function removeTrap(i) {
  const r = data.rooms[cur.id];
  if (!r || !Array.isArray(r.traps)) return;
  beginHist('remove trap');
  r.traps.splice(i, 1);
  if (!r.traps.length) delete r.traps;
  commitHist();
  setDirty(true); renderProps(); draw();
}
// The trap marks on the canvas: the machine's place, its spike bands or panes, in gold.
function drawTrapMarks(g, s) {
  const list = trapsOf(cur.id);
  if (!list.length) return;
  g.fillStyle = '#ffca4240';
  g.strokeStyle = '#ffca42'; g.lineWidth = 1.5;
  for (const t of list) {
    if (t.kind === 'metronome') {
      g.fillRect((t.c - 0.5) * s, (t.r - 4) * s, s, 4 * s);
      g.fillStyle = '#ff4c2640';
      for (const [a, b] of t.bands || []) g.fillRect(a * s, t.row * s, (b - a + 1) * s, s);
      g.fillStyle = '#ffca4240';
    } else if (t.kind === 'lantern' && t.panes) {
      g.beginPath(); g.arc((t.c + 0.5) * s, (t.r + 0.5) * s, s * 0.35, 0, 7); g.fill();
      g.fillStyle = '#88fffa30';
      g.fillRect(t.panes.c0 * s, t.panes.r * s, (t.panes.c1 - t.panes.c0 + 1) * s, s);
      g.fillStyle = '#ffca4240';
    } else if (t.kind === 'bell') {
      g.fillRect((t.c - 1) * s, t.r * s, 2 * s, 3 * s);
    }
  }
}
addEventListener('keydown', e => {
  if (isPlayKey(e)) { e.preventDefault(); if (e.shiftKey) playtestTab(); else playHere(); return; }
  // Typing keeps its keys (text undo in a sign box, arrows in a number field, an open dialog).
  // A dropdown, checkbox or button that kept the focus after a click does NOT swallow
  // Ctrl+Z/Y/S/C/X/V — only its plain keys, so first-letter jumps in a select still work (RUX-3).
  if (e.target.closest?.('dialog') || isTyping(e.target)) return;
  if (e.target.closest?.('select') && !e.ctrlKey && !e.metaKey) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) undoRoom(true); else undoRoom(false); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); undoRoom(true); return; }
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'f' && !e.shiftKey) { e.preventDefault(); $('#brushSearch').focus(); $('#brushSearch').select(); return; } // find or do anything
  if ((e.ctrlKey || e.metaKey) && mode === 'tiles' && cp.copyKey(k)) { e.preventDefault(); return; } // Ctrl+C / X / V
  if (e.key === 'Tab') { e.preventDefault(); setMode(mode === 'art' ? 'tiles' : 'art'); return; }
  if (k === ' ') { spaceDown = true; e.preventDefault(); return; }
  if (k === 'd' && !e.ctrlKey && !e.metaKey && !e.altKey) { togglePlayData(); return; } // play data on/off (D is free in both modes)
  if (mode === 'art') { artKey(e, k); return; }
  // Delete/Esc go to whichever was selected last, the gold door or the tile selection (RUX-11).
  const doorFirst = doorSel >= 0 && (!cp.selection || doorSelStamp >= cp.selectionStamp);
  if (e.key === 'Escape' && doorDrag) {
    roomHist.abort(); doorDrag = null; cv.style.cursor = ''; renderDoors(); draw(); return;
  }
  if (e.key === 'Escape' && drag && !drag.pan) { cancelCanvasDrag(); return; } // rect/box/line/pencil drag (RUX-9)
  if ((e.key === 'Delete' || e.key === 'Backspace') && doorFirst) { e.preventDefault(); removeDoorAt(doorSel); return; }
  if (e.key === 'Escape' && doorFirst) { doorSel = -1; doorGhostAdd = null; renderDoors(); draw(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (cp.handleKey(e, k)) return; // Esc, Delete, and H / V flips while pasting
  // One resolution for every plain key (shared/shortcut-table.js, V2-beginner-3): tools and
  // editor toggles before brushes, brushes only claim keys nobody higher owns — so a tile
  // that says "press r" is never lying, and no key does two things in this context. Your own
  // foes that exist outrank terrain explicit keys on their digit (data-dependent rank 4 in
  // the table; terrain then advertises no digit) — V2-beginner-2/6 reconciled with the table.
  const resolved = resolveTilesKey(e.key, { ownFoes: Object.keys(data.foes) });
  if (resolved) {
    if (resolved.action === 'tool') return setTool(resolved.id);
    if (resolved.action === 'brush') return setBrush(resolved.ch);
    if (resolved.action === 'editor') {
      if (resolved.id === 'grid') { showGrid = !showGrid; $('#grid').checked = showGrid; draw(); return; }
      if (resolved.id === 'jumpguide') return toggleJumpGuides();
      if (resolved.id === 'fit') { fit(); draw(); return; }
      if (resolved.id === 'zoomin') return zoomBy(1.25);
      if (resolved.id === 'zoomout') return zoomBy(1 / 1.25);
      return; // play (P) and playdata (D) are handled above, before this block
    }
  }
});
let nudgeT = 0; // a held arrow key is one undo step, committed when the burst ends (RUX-5)
addEventListener('keyup', e => {
  if (e.key === ' ') spaceDown = false;
  if (e.key.startsWith('Arrow')) { clearTimeout(nudgeT); nudgeT = 0; commitHist(); }
});
addEventListener('resize', resize);
addEventListener('beforeunload', e => { if (dirty) { writeDraft(); e.preventDefault(); e.returnValue = ''; } }); // V2-beginner-5: flush the draft on the way out too

// --- panels ----------------------------------------------------------------------------------
function buildTools() {
  $('#tools').replaceChildren(...TOOLS.map(([t, name, key]) => h('button', { class: 'tool ic', 'data-t': t, 'data-icon': TOOL_ICON[t], title: `${name} (${key})`, onclick: () => setTool(t) }, `${name}`)));
  setTool(tool);
  $('#size').onchange = e => { brushSize = +e.target.value; };
  $('#grid').onchange = e => { showGrid = e.target.checked; draw(); };
  $('#realLook').checked = localStorage.getItem(REAL_LOOK_KEY) !== 'off';
  $('#realLook').onchange = e => { localStorage.setItem(REAL_LOOK_KEY, e.target.checked ? 'on' : 'off'); draw(); };
}
function toggleBrushGroup(id) {
  if (collapsedGroups.has(id)) collapsedGroups.delete(id); else collapsedGroups.add(id);
  try { localStorage.setItem(COLLAPSED_GROUPS_KEY, serializeCollapsedGroups(collapsedGroups)); } catch { /* private window: the groups just do not remember */ }
  buildBrushes();
}
// The brush panel: picture tiles in collapsible groups, filtered by the search box above.
// While searching, every group with a match is shown open; the remembered open/closed state
// (localStorage, COLLAPSED_GROUPS_KEY) applies again when the search is cleared.
function buildBrushes() {
  const defs = [['terrain', 'Terrain'], ['blocks', 'Your blocks'], ['hazard', 'Hazards'], ['foe', 'Enemies'], ['custom', 'Your enemies'], ['mini', 'Mini bosses'], ['boss', 'Bosses'], ['item', 'Items'], ['special', cur && cur.isNew ? 'Game pieces' : 'Shipped-room pieces']];
  const GI = { terrain: 'tiles', blocks: 'star', hazard: 'warn', foe: 'skull', custom: 'crown', mini: 'skull', boss: 'crown', item: 'gem', special: 'room' };
  const groups = [];
  for (const [grp, title] of defs) {
    if (grp === 'blocks') {
      const names = Object.keys(data.blocks).filter(n => Object.hasOwn(data.sprites, data.blocks[n].art)).sort();
      groups.push({ id: grp, title, gi: GI[grp], items: names.map(n => { const b = data.blocks[n];
        return { ch: `blk:${n}`, glyph: b.base, name: n, label: n, key: b.base, title: `${n} · block ${b.base} · ${BLOCK_BASES[b.base] || b.base}` }; }),
        emptyHint: names.length ? null : () => ['None yet. Draw a 16 x 16 block in the ', h('a', { href: '../art/' }, 'Art editor'), ' and choose "Make it a block".'] });
      continue;
    }
    if (grp === 'boss' || grp === 'mini') { // every game boss and mini boss, painted where it should stand (its Boss anchor)
      groups.push({ id: grp, title, gi: GI[grp], items: bossBrushItems(GAME_BOSSES, GAME_BOSS_INFO, grp === 'mini') });
      continue;
    }
    let list = grp === 'custom' ? customFoeBrushGlyphs(data) : Object.keys(GLYPHS).filter(ch => GLYPHS[ch].group === grp); // every own foe, every tier (V2-beginner-2)
    if (grp === 'item' && curWorld() === MAIN) list = list.filter(ch => ch !== 'F'); // the Goal only goes in a separate map's rooms
    // A room of your own takes the game's pieces that need no hand-made links: boss gates and anchor,
    // NPCs, guns, modules, the Hook and lore plates (their settings are under Texts and settings).
    // The wake spawn P is offered in a separate map's start room (and only there, RDA-3).
    if (grp === 'special' && cur && cur.isNew) list = list.filter(ch => NEW_ROOM_PIECES.includes(ch) || (ch === 'P' && data.rooms[cur.id] && data.rooms[cur.id].start));
    groups.push({ id: grp, title, gi: GI[grp], items: list.map(ch => {
      const G = GLYPHS[ch] || {}, f = data.foes[ch];
      const name = f ? f.name : G.name;
      const advKey = advertisedBrushKey(ch, { ownFoes: Object.keys(data.foes) }); // honest key only: null when a tool/editor/own-foe key owns it (V2-beginner-3 + rank-4 own foes)
      return { ch, glyph: ch, name, label: f ? f.name : shortBrushLabel(G.name), key: advKey || '',
        title: f ? `${f.name} · ${f.base} · ${f.hp} hp${advKey ? ` · press ${advKey} to paint it` : ''}` : `${G.name}${G.tip ? ` — ${G.tip}` : ''}${advKey ? ` · press ${advKey} to paint it` : ''}` };
    }),
    emptyHint: grp === 'custom' && !list.length ? () => ['None yet. Draw one in the ', h('a', { href: '../art/' }, 'Art editor'), ' and make it an enemy or boss.'] : null });
  }
  const searching = brushQuery.trim() !== '';
  // The kind chips: a search looks through every kind, so the counts follow the search.
  const matched = filterBrushGroups(groups, brushQuery), counts = countByCat(searching ? matched : groups);
  $('#brushCats').replaceChildren(...BRUSH_CATS.filter(c => c.id !== 'pieces' || !searching).map(c => {
    const n = c.id === 'pieces' ? null : counts[c.id];
    return h('button', { class: `kind${!searching && brushCat === c.id ? ' on' : ''}${n === 0 ? ' empty' : ''}`, role: 'tab', 'aria-selected': String(!searching && brushCat === c.id), 'data-cat': c.id,
      onclick: () => setBrushCat(c.id) }, c.label, n !== null ? h('span', { class: 'n' }, String(n)) : '');
  }));
  $('#piecesBox').hidden = searching || !(brushCat === 'all' || brushCat === 'pieces');
  $('#brushCats').hidden = searching && !matched.some(g => g.items.length); // nothing to paint: no row of empty kinds
  const visible = searching ? matched : groupsInCat(matched, brushCat);
  // The brush Enter would paint with: the best name match (found beside the things to do).
  bestBrush = null;
  if (searching) for (const g of visible) for (const it of g.items) {
    const sc = brushScore(it, brushQuery);
    if (sc > 0 && (!bestBrush || sc > bestBrush.score)) bestBrush = { ch: it.ch, score: sc };
  }
  const one = !searching && brushCat !== 'all'; // one kind shown: no group headings to fold
  const out = [];
  for (const g of visible) {
    const openGroup = searching || one || !collapsedGroups.has(g.id);
    if (!one) out.push(h('h2', { class: 'brush-group' },
      h('button', { class: 'brush-group-toggle', 'aria-expanded': openGroup ? 'true' : 'false', title: `${openGroup ? 'Hide' : 'Show'} ${g.title}`,
        onclick: () => toggleBrushGroup(g.id) },
        h('span', { class: 'brush-group-caret', 'aria-hidden': 'true' }, openGroup ? '▾' : '▸'),
        uiIcon(g.gi), h('span', {}, g.title),
        g.items.length ? h('span', { class: 'brush-group-count' }, String(g.items.length)) : '')));
    if (!openGroup) continue;
    if (!g.items.length && g.emptyHint) { out.push(h('div', { class: 'hint' }, ...g.emptyHint())); continue; }
    out.push(h('div', { class: 'brush-grid' }, g.items.map(it => {
      const on = it.ch.startsWith('boss:') ? it.ch.slice(5) === brushBoss : it.ch.startsWith('blk:') ? it.ch.slice(4) === brushBlock : it.ch === brush && !brushBlock && !brushBoss;
      return h('div', { class: 'brush brush-tile' + (on ? ' on' : ''), 'data-ch': it.ch, title: it.title, tabindex: '0', role: 'button', 'aria-pressed': on ? 'true' : 'false',
        onclick: () => { setBrush(it.ch); showTab('sel'); },
        onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (brushQuery.trim()) { clearSearch(); showTab('sel'); } setBrush(it.ch); } else if (brushQuery.trim()) foundKeys(e); } },
        brushTileCanvas(it.ch), h('span', { class: 'brush-name' }, it.label), h('span', { class: 'brush-key' }, it.key));
    })));
  }
  if (searching && !visible.some(g => g.items.length)) out.push(h('div', { class: 'hint brush-none' }, `No brushes match "${brushQuery.trim()}".`));
  if (searching && visible.some(g => g.items.length)) out.unshift(h('div', { class: 'found-head' }, h('span', {}, 'Paint with')));
  $('#brushes').replaceChildren(...out);
  markEnter();
  renderBrushCard();
}
// The search box finds everything (room-commands.js): above the brushes, the things to do (New map,
// New room, Save, Play, Share, the switches and tabs), the rooms and maps to open, and the rest of
// the Studio (drawings, enemies, bosses, the other editors). Enter does whichever matches best: the
// top thing to do, or the best brush.
let found = [], bestBrush = null;
const FOUND_ICON = { view: 'right', room: 'room', drawing: 'image', enemy: 'skull', boss: 'crown', block: 'star' };
function finderIndex() {
  const names = Object.fromEntries(Object.keys(RECTS).map(id => [id, (ROOMS[id] && ROOMS[id].name) || '']));
  const here = curWorld();
  const maps = [{ id: MAIN, name: 'The Unending Works (the game)' }, ...editorMaps().map(m => ({ id: m.id, name: m.name }))].filter(m => m.id !== here);
  return buildRoomFinder(data, names, maps);
}
function enterTarget() {
  if (found.length && (!bestBrush || found[0].score >= bestBrush.score)) return 'found';
  return bestBrush ? 'brush' : null;
}
function renderFound() {
  const box = $('#found');
  if (!box) return;
  const q = brushQuery.trim();
  found = q && data ? findInRoomEditor(finderIndex(), q, 8) : [];
  box.hidden = !q;
  if (!q) { box.replaceChildren(); return; }
  const rows = found.map(({ entry: e }) => {
    const pic = e.sprite && Object.hasOwn(data.sprites, e.sprite) ? spriteThumb(data.sprites[e.sprite], 26, frameCanvas) : null;
    return h('button', { type: 'button', class: 'found-row', role: 'option', 'data-id': e.id, 'data-kind': e.kind, title: e.sub || e.label,
      onclick: () => runFound(e), onkeydown: foundKeys },
      h('span', { class: 'found-pic' }, pic || uiIcon(e.icon || FOUND_ICON[e.kind] || 'bolt')),
      h('span', { class: 'found-text' }, h('span', { class: 'found-label' }, e.label), e.sub ? h('span', { class: 'found-sub' }, e.sub) : ''),
      h('span', { class: 'found-kind' }, e.kind === 'action' ? 'Do' : KIND_LABEL[e.kind] || e.kind));
  });
  box.replaceChildren(h('div', { class: 'found-head' }, h('span', {}, 'Do or open')),
    ...(rows.length ? rows : [h('div', { class: 'found-none' }, `Nothing to do called “${q}”.`)]));
  markEnter();
}
// Marks what Enter would do: the top thing to do, or the best brush.
function markEnter() {
  const t = enterTarget();
  document.querySelectorAll('#found .found-row').forEach((r, i) => r.classList.toggle('enter', t === 'found' && i === 0));
  document.querySelectorAll('#brushes .brush-tile').forEach(b => b.classList.toggle('enter', t === 'brush' && b.dataset.ch === bestBrush.ch));
}
function clearSearch() {
  const el = $('#brushSearch');
  if (el) el.value = '';
  brushQuery = '';
  buildBrushes(); renderFound();
}
function runFound(e) {
  etrack('room_find', { kind: e.kind, id: e.id });
  clearSearch();
  $('#brushSearch').blur();
  const r = e.run;
  if (r) {
    if (r.mode && r.mode !== mode) setMode(r.mode);
    if (r.tab) showTab(r.tab);
    if (r.fn === 'newMap') return newMapDialog();
    if (r.world) return pickWorld(r.world);
    if (r.click) { const el = $(r.click); if (el) { el.click(); if (el.matches('input[type=checkbox]')) toast(`${e.label.replace(/ on or off$/, '')}: ${el.checked ? 'on' : 'off'}`, 1800); } }
    return;
  }
  if (e.kind === 'room') return openRoom(e.id);
  if (e.view) openView(e.view, { inner: e.inner || '', press: e.click || '' });
}
// The arrows walk from the search box through the things to do and on into the brushes.
function foundKeys(e) {
  const rows = [...document.querySelectorAll('#found .found-row, #brushes .brush-tile')];
  const i = rows.indexOf(e.currentTarget);
  if (e.key === 'ArrowDown') { e.preventDefault(); rows[Math.min(rows.length - 1, i + 1)]?.focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) $('#brushSearch').focus(); else rows[i - 1].focus(); }
  else if (e.key === 'Escape') { e.preventDefault(); clearSearch(); $('#brushSearch').focus(); }
}
// The Selected tab in Tiles mode: the brush you paint with, as the Library shows it (picture,
// what it is, its numbers, the rooms that use it, and Redraw / Make my own / Open in …).
let catalogCache = null;
const brushCh = () => (brushBoss ? `boss:${brushBoss}` : brushBlock ? `blk:${brushBlock}` : brush);
function brushEntry() {
  if (!catalogCache) catalogCache = buildCatalog({ data, maps: BUILT.MAPS, rooms: ROOMS, game: SPR || {} });
  const ids = brushBoss ? [`boss:${brushBoss}`] : brushBlock ? [`block:${brushBlock}`]
    : [`foe:${brush}`, `enemy:${brush}`, `tile:${brush}`, `trap-tile:${brush}`, `item:${brush}`, `piece:${brush}`];
  for (const id of ids) { const e = catalogCache.find(x => x.id === id); if (e) return e; }
  const G = GLYPHS[brush] || {};
  return { id: `glyph:${brush}`, label: G.name || brush, sub: '', blurb: G.tip || '', usedIn: [], usedBy: [], stats: [], actions: [] };
}
function cardPicture(e, px) {
  const a = e && e.art;
  const c = a && a.key ? (a.from === 'live' ? livePictureFit(a.key, px) : spriteThumb(a.from === 'mine' ? data.sprites[a.key] : (SPR || {})[a.key], px, frameCanvas)) : null;
  if (c) return c;
  const t = brushTileCanvas(brushCh());
  if (t) t.classList.add('card-tile');
  return t;
}
function renderBrushCard() {
  const box = $('#brushCard');
  if (!box || !cur) return;
  const e = brushEntry(), key = brushBoss || brushBlock ? '' : advertisedBrushKey(brush, { ownFoes: Object.keys(data.foes) });
  const how = brushBoss ? 'Click where it should fight, in a room of your own: one boss per room. To take it out, set Boss to none in the Room tab.'
    : `Click or drag on the room to paint. Right-click erases.${key ? ` Key ${key} picks it.` : ''}`;
  box.replaceChildren(h('div', { class: 'card-now hint' }, 'Painting with'),
    renderInspector(e, { picture: cardPicture, skip: ['place'],
      run: a => { etrack('room_brush_action', { action: a.id, item: e.id }); openView(a.view, { inner: a.inner || '' }); },
      room: id => openRoom(id) }),
    h('p', { class: 'hint card-how' }, how));
  startIcons();
}
function setBrushCat(c) {
  brushCat = brushCatOk(c) ? c : 'all';
  try { localStorage.setItem(BRUSH_CAT_KEY, brushCat); } catch { /* private window */ }
  if (brushQuery) { brushQuery = ''; $('#brushSearch').value = ''; }
  buildBrushes();
  $('#tileSide').scrollTop = 0;
}
function roomLabel(id) {
  const n = data.rooms[id] ? data.rooms[id].name : ROOMS[id] ? ROOMS[id].name : id;
  const r = data.rooms[id];
  return `${id} · ${n}${r && r.start ? ' (start)' : r && worldOfId(id) === MAIN ? ' (new)' : data.overrides[id] ? ' (edited)' : ''}`;
}
// The map picker over the world map: the game's own map, each separate map, and "New map…".
const lastInMap = {}; // map id -> the room last open there
function renderWorldPicker() {
  const sel = $('#world'), w = curWorld();
  sel.replaceChildren(h('option', { value: MAIN }, 'Map: The Unending Works (the game)'),
    ...editorMaps().map(m => h('option', { value: m.id }, `Map: ${m.name}`)),
    h('option', { value: '+new' }, '+ New map…'));
  sel.value = w;
  lastInMap[w] = cur.id;
}
function pickWorld(w) {
  if (w === '+new') { $('#world').value = curWorld(); return newMapDialog(); }
  if (w === curWorld()) return;
  const m = editorMaps().find(x => x.id === w);
  const back = lastInMap[w];
  openRoom(back && worldIds(w).includes(back) ? back : w === MAIN ? 'A1' : m.start);
  // Frame the map just switched to (RDA-8): without this its rooms sat tiny in the corner
  // under the previous map's framing and placement clicks landed in unexpected cells.
  if (worldMap) { worldMap.fit(); drawMap(); }
}
function refreshUi() {
  const sel = $('#room');
  const ship = shippedIds(), mine = Object.keys(data.rooms).filter(id => worldOfId(id) === MAIN), maps = editorMaps();
  sel.replaceChildren(h('optgroup', { label: 'Shipped rooms' }, ship.map(id => h('option', { value: id }, roomLabel(id)))),
    ...(mine.length ? [h('optgroup', { label: 'New rooms' }, mine.map(id => h('option', { value: id }, roomLabel(id))))] : []),
    ...maps.map(m => h('optgroup', { label: `Map: ${m.name}` }, worldIds(m.id).map(id => h('option', { value: id }, roomLabel(id))))));
  sel.value = cur.id;
  renderWorldPicker();
  const from = $('#from');
  from.replaceChildren(h('option', { value: '' }, 'arrive: default'), ...doorsOf(cur.id).map(d => h('option', { value: d.to }, `from ${d.to}`)));
  buildBrushes(); renderProps(); renderDoors(); renderParams(); renderArt(); renderGuide(); drawMap(); draw(); refreshUndoUi();
  updateProgressChip();
  const ms = $('#mapSel');
  if (ms && cur) { const cb = boxOf(cur.id); ms.textContent = `${cur.id} · ${roomNameFor(cur.id)} — ${cb.w} × ${cb.h} screens · ${mapName(curWorld())}`; }
}
// --- make a level (editor/rooms/level-checklist.js) -------------------------------------------------
// The steps from an empty room of yours to one worth playing, ticked off as you paint. Each open
// step does its fix on a click: picks the brush, shows the panel, saves or plays.
const PLAYED_KEY = 'jump-editor:played';
const mapSig = map => { let x = 0; for (const ch of map.join('\n')) x = (x * 31 + ch.charCodeAt(0)) | 0; return String(x); };
function playedNow(id) { try { return (JSON.parse(localStorage.getItem(PLAYED_KEY) || '{}'))[id] === mapSig(cur.grid.map(l => l.join(''))); } catch { return false; } }
function markPlayed(id) {
  try { const all = JSON.parse(localStorage.getItem(PLAYED_KEY) || '{}'); all[id] = mapSig(cur.grid.map(l => l.join(''))); localStorage.setItem(PLAYED_KEY, JSON.stringify(all)); } catch { /* private window */ }
}
let guideT = 0;
// The guide can be closed (×) and comes back from the "Show guide" button: remembered per browser.
const GUIDE_HIDDEN_KEY = 'jump-editor:level-guide-hidden';
function guideHidden() { try { return localStorage.getItem(GUIDE_HIDDEN_KEY) === '1'; } catch { return false; } }
function setGuideHidden(on) {
  try { if (on) localStorage.setItem(GUIDE_HIDDEN_KEY, '1'); else localStorage.removeItem(GUIDE_HIDDEN_KEY); } catch { /* private window: it just does not remember */ }
  renderGuide();
}
const wayBack = createWayBack(() => guideSoon());
function renderGuide() {
  clearTimeout(guideT); guideT = 0;
  const box = $('#levelGuideBox'), r = cur && data.rooms[cur.id];
  if (!box) return;
  box.hidden = !r || guideHidden();
  const showBtn = $('#levelGuideShow');
  if (showBtn) showBtn.hidden = !r || !guideHidden();
  if (!r || guideHidden()) { tabBadge('checks', ''); return; }
  const map = cur.grid.map(l => l.join(''));
  // Your doors are always dug in (deep), as the build does them; shipped ones are as recorded.
  const doorways = doorsOf(cur.id).map(d => ({ side: d.side, wall: d.wall, a: d.a, b: d.b, deep: d.shipped ? !!d.deep : true, shutter: !!d.shutter, to: d.to }));
  // The game starts a player at P in a separate map's first room, once there is somewhere to go.
  const wakes = r.start === true && curWorld() !== MAIN && (worldIds().length > 1 || map.some(l => l.includes('F')));
  const back = wayBack.ask({ map, doorways, def: { boss: r.boss, cond: r.cond, params: r.params }, wakes });
  const steps = levelChecklist({ map, doors: doorways.length, doorways, wayBack: back, boss: r.boss, played: playedNow(cur.id), saved: !dirty, foeGlyphs: Object.keys(data.foes), bossGlyphs: Object.keys(data.foes).filter(g => foeTier(data.foes[g]) === 'boss'), rewardFoes: Object.keys(data.foes || {}).filter(g => foeReward(data.foes[g])), signTexts: r.params && Array.isArray(r.params.S) ? r.params.S : [], starter: isStarterMap(), room: cur.id });
  const p = checklistProgress(steps);
  $('#levelGuideCount').textContent = `${p.done} of ${p.total}`;
  tabBadge('checks', p.next ? String(p.total - p.done) : '');
  // Until a tab is picked, a room of yours with steps left opens on its checklist.
  if (p.next && !tabChosen()) showTab('checks', false);
  const nextEl = $('#levelGuideNext');
  if (nextEl) nextEl.textContent = p.next ? `Next: ${p.next.label} — click it below.` : 'All the must-do steps are done. Play it and make it yours!';
  $('#levelGuide').replaceChildren(...steps.map(s => h('button', { 'data-noicon': '', class: `lg-step${s.done ? ' done' : ''}${s.warn ? ' warn' : ''}${s.optional ? ' opt' : ''}${p.next && p.next.id === s.id ? ' next' : ''}`, title: s.done ? `${s.label}: ${s.auto ? 'already fine (done for you)' : 'done'} — ${s.hint}` : s.hint,
    onclick: () => guideFix(s) },
    h('span', { class: 'lg-box', 'aria-hidden': 'true' }, s.done ? '✓' : s.warn ? '⚠' : ''),
    h('span', { class: 'lg-text' }, s.label, s.optional && !s.warn ? h('span', { class: 'lg-opt' }, ' (if you like)') : '', s.auto && s.done ? h('span', { class: 'lg-opt' }, ' (already fine)') : '', s.warn || (!s.done && p.next && p.next.id === s.id) ? h('span', { class: 'lg-hint' }, s.hint) : ''))));
}
const guideSoon = () => { if (!guideT) guideT = setTimeout(renderGuide, 250); };
function guideFix(s) {
  etrack('level_step', { step: s.id, done: s.done });
  const f = s.fix || {};
  if (f.brush) { if (useBrush(f.brush)) toast(s.hint, 4500); }
  else if (f.panel) { const el = $(`#${f.panel}`); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } toast(s.hint, 5000); }
  else if (f.save) save();
  else if (f.play) playHere();
}
// Room templates (editor/rooms/room-templates-ui.js): previews are painted with paintTile itself
// (the preview grid swapped in for cur), so a card looks exactly like the room canvas.
function paintTemplatePreview(canvas, map, scale) {
  const saved = cur;
  try {
    cur = { id: null, grid: map.map(l => [...l]) };
    const g = canvas.getContext('2d');
    g.setTransform(scale / T, 0, 0, scale / T, 0, 0);
    g.imageSmoothingEnabled = false;
    for (let r = 0; r < cur.grid.length; r++) for (let c = 0; c < cur.grid[r].length; c++) paintTile(g, cur.grid[r][c], c * T, r * T, c, r);
  } finally { cur = saved; }
}
// A brand-new room exactly as createRoom draws it (rock border and floor, air inside):
// applying a template to one needs no warning.
const isStarterMap = () => cur.grid.map(l => l.join('')).join('\n') ===
  Array.from({ length: cur.h }, (_, r) => Array.from({ length: cur.w }, (_, c) => (r === 0 || c === 0 || c === cur.w - 1 || r >= cur.h - 2) ? '#' : '.').join('')).join('\n');
function applyRoomTemplate(map, tpl) {
  beginHist('apply template');
  // Templates emit no P/F/K/G: re-plant what this room cannot lose (the start room's wake
  // spawn, its Goal, a boss room's anchor/gates) instead of deleting it and failing every
  // save with no editor fix (RDA-3).
  const oldMap = cur.grid.map(l => l.join(''));
  const kept = preserveTemplateObligations(oldMap, map, { boss: !!(data.rooms[cur.id] && data.rooms[cur.id].boss) });
  cur.grid = kept.map.map(l => [...l]);
  const sc = data.scenery[cur.id];
  if (sc) sc.tiles = {};
  for (let r = 0; r < cur.h; r++) for (let c = 0; c < cur.w; c++) paintTile(lg, cur.grid[r][c], c * T, r * T, c, r);
  commit();
  commitHist();
  draw();
  const keptNote = kept.planted.length ? ` Kept your ${[...new Set(kept.planted)].join(', ')}.` : '';
  toast(`${tpl.name} template applied.${keptNote} Press Ctrl+Z to undo.`);
}
// The Traps settings: the machines of a room of your own (rooms[id].traps), each editable here
// and marked in gold on the canvas. A shipped room's traps are listed read-only.
function trapSettings(r, b) {
  const out = [];
  const num = (label, val, set, step = 1) => h('label', {}, label, h('input', { type: 'number', step, value: val, style: 'width:56px', onchange: e => { beginHist('trap setting'); set(Number(e.target.value)); commitHist(); setDirty(true); renderProps(); draw(); } }));
  const list = Array.isArray(r.traps) ? r.traps : [];
  out.push(h('div', { class: 'row' }, h('label', {}, 'Traps'), h('span', { class: 'hint' }, list.length ? `${list.length} in this room` : 'none yet')));
  list.forEach((t, i) => {
    const name = GAME_TRAPS[t.kind] ? GAME_TRAPS[t.kind].name : t.kind;
    out.push(h('div', { class: 'row' }, h('b', {}, `${i + 1}. ${name}`), h('span', { class: 'grow' }),
      h('button', { class: 'danger', title: 'Remove this trap', onclick: () => removeTrap(i) }, 'Remove')));
    out.push(h('div', { class: 'row' },
      num('Column', t.c, v => { if (Number.isFinite(v)) t.c = v; }, 0.5),
      num(t.kind === 'metronome' ? 'Feet row' : t.kind === 'lantern' ? 'Pivot row' : 'Row', t.r, v => { if (Number.isFinite(v)) t.r = v; })));
    if (t.kind === 'metronome') {
      out.push(h('div', { class: 'row' }, num('Spike row', t.row, v => { if (Number.isFinite(v)) t.row = v; }),
        h('label', {}, 'Bands (tiles, like 8-12, 15-19)'),
        h('input', { value: (t.bands || []).map(([a, c]) => `${a}-${c}`).join(', '), style: 'width:150px', 'aria-label': 'Bands (tiles, like 8-12, 15-19)', onchange: e => {
          const bands = [...String(e.target.value).matchAll(/(\d+)\s*-\s*(\d+)/g)].map(m => [+m[1], +m[2]]).filter(([a, c]) => c > a);
          if (!bands.length) { toast('Bands look like 8-12, 15-19: columns where the spikes rise.', 4000); renderProps(); return; }
          beginHist('trap setting'); t.bands = bands; commitHist(); setDirty(true); renderProps(); draw();
        }})));
    }
    if (t.kind === 'lantern' && t.panes) {
      const p = t.panes;
      out.push(h('div', { class: 'row' },
        num('Panes from', p.c0, v => { if (Number.isFinite(v)) p.c0 = v; }),
        num('to', p.c1, v => { if (Number.isFinite(v)) p.c1 = v; }),
        num('Pane row', p.r, v => { if (Number.isFinite(v)) p.r = v; }),
        num('Wide', p.w, v => { if (Number.isFinite(v) && v >= 1) p.w = v; })));
    }
  });
  out.push(h('div', { class: 'row' }, ...TRAP_KINDS.map(k => h('button', { 'data-icon': 'plus', title: GAME_TRAPS[k].blurb, onclick: () => addTrap(k) }, `+ ${GAME_TRAPS[k].name}`))));
  out.push(h('div', { class: 'hint', 'data-fold': '' }, 'Metronome: its spike bands rise in turn on the spike row (solid floor directly below). Lantern: panes over a pit are solid only in its light. Gravity Bell: strike it to walk on the ceiling. Gold marks on the canvas show where each machine sits. Play-test the room to try them.'));
  return out;
}
function renderProps() {
  const id = cur.id, out = [];
  const b = boxOf(id);
  if (data.rooms[id]) {
    const r = data.rooms[id];
    out.push(h('div', { class: 'row' }, h('label', {}, 'Id'), h('b', {}, id), h('span', { class: 'badge' }, 'new'),
      h('span', { class: 'grow' }),
      h('button', { title: 'Give this room a new id (its doors, signs and art layers follow)', onclick: () => renameRoomDialog(id) }, 'Rename…'),
      h('button', { title: 'Copy this whole room (tiles, texts, traps and pictures) to a new spot on the map', onclick: () => duplicateRoomDialog(id) }, 'Duplicate…')));
    let nameTyping = false; // one undo step per typing burst in Name (RUX-2)
    out.push(h('div', { class: 'row' }, h('label', {}, 'Name'), h('input', { value: r.name || '', 'aria-label': 'Room name',
      oninput: e => { if (!nameTyping) { beginHist('room name'); nameTyping = true; } r.name = e.target.value; setDirty(true); },
      onchange: () => { nameTyping = false; commitHist(); refreshUi(); } })));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Sounds'), h('select', { 'aria-label': 'Sounds', onchange: e => { beginHist('room sounds'); r.like = e.target.value || undefined; commitHist(); setDirty(true); refreshUi(); } },
      h('option', { value: '' }, 'district default'), ...shippedIds().map(s => h('option', { value: s, selected: r.like === s }, `like ${s} ${ROOMS[s] ? ROOMS[s].name : ''}`)))));
    out.push(buildSoundSection({ roomId: id, def: r, onBeforeChange: () => beginHist('room sound'), onChange: () => { commitHist(); setDirty(true); } }));
    // Resize by numbers (BEG-3): the same routine the world-map edge drag ends in.
    out.push(h('div', { class: 'row' }, h('label', {}, 'Size'),
      h('label', { style: 'min-width:0' }, 'Width'), h('input', { type: 'number', min: 1, max: 6, value: b.w, title: 'Width in screens (1 screen = 30 tiles wide)', 'aria-label': 'Width in screens', onchange: e => applyResize(id, Math.max(1, Math.min(6, Math.round(+e.target.value) || b.w)), b.h) }),
      h('label', { style: 'min-width:0' }, 'Height'), h('input', { type: 'number', min: 1, max: 6, value: b.h, title: 'Height in screens (1 screen = 17 tiles tall)', 'aria-label': 'Height in screens', onchange: e => applyResize(id, b.w, Math.max(1, Math.min(6, Math.round(+e.target.value) || b.h))) }),
      h('span', { class: 'hint' }, `${b.cols} x ${b.rows} tiles`)));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Boss fight in this room'),
      h('select', { id: 'roomBoss', 'aria-label': 'Boss fight in this room', title: 'One of the game\'s bosses fights in this room. Your own bosses are not chosen here — they fight where you paint their glyph.', onchange: e => setRoomBoss(e.target.value) },
        h('option', { value: '' }, 'none'), ...GAME_BOSSES.map(k => h('option', { value: k, selected: r.boss === k }, GAME_BOSS_INFO[k].room ? `${bossLabel(k)} (from ${GAME_BOSS_INFO[k].room})` : bossLabel(k)))),
      infoTip('The boss fights here as in its own room: the Boss gates (G) close while it runs and it hangs at the Boss anchor (K). Beating it here never counts as beating the original, and the Registrar here does not end the game.')));
    { // V2-beginner-7: say plainly where YOUR bosses fight, naming any painted here.
      const ownBosses = [...new Set((cur.grid || []).flatMap(row => [...row].filter(ch => data.foes[ch] && data.foes[ch].tier && data.foes[ch].tier !== 'enemy')))]
        .map(ch => `“${data.foes[ch].name || ch}” (glyph ${ch})`);
      const anyOwnBoss = Object.values(data.foes).some(f => f && f.tier && f.tier !== 'enemy');
      if (ownBosses.length) out.push(h('div', { class: 'hint' }, `${ownBosses.join(', ')} fight${ownBosses.length > 1 ? '' : 's'} here where painted (Room editor › Your enemies) — not chosen from the list above, which is only the game's bosses.`));
      else if (anyOwnBoss) out.push(h('div', { class: 'hint' }, 'Your own bosses fight where you paint their glyph (Room editor › Your enemies) — they are not in the list above, which is only the game\'s bosses.'));
    }
    if (r.boss) for (const a of bossRoomAdvice(r.boss, cur.grid.map(l => l.join(''))))
      out.push(h('div', { class: 'msg' }, h('span', { class: 'warn' }, a.text), ' ', h('button', { onclick: () => useBrush(a.brush) }, `Pick ${a.brush}`)));
    out.push(...trapSettings(r, b));
    out.push(h('div', { class: 'row' }, h('button', { onclick: () => openRoomTemplates({ dlg: $('#dlg'), roomId: id, cols: b.cols, rows: b.rows, cells: cellsOf(id), doors: doorsOf(id), isEmpty: isStarterMap(), paintPreview: paintTemplatePreview, apply: applyRoomTemplate }) }, 'Start from a template…')));
    if (r.start) {
      let mapTyping = false;
      out.push(h('div', { class: 'row' }, h('label', {}, 'Map'), h('input', { value: r.worldName || '', 'aria-label': 'Map name', title: 'The map\'s name, shown on the title screen under Your maps',
        oninput: e => { if (!mapTyping) { beginHist('map name'); mapTyping = true; } r.worldName = e.target.value; setDirty(true); },
        onchange: () => { mapTyping = false; commitHist(); refreshUi(); } }), h('span', { class: 'badge' }, 'start')));
      out.push(h('div', { class: 'hint' }, 'The player wakes here at P with the sword only. Add rooms with New room: they join this map.'));
      if (!mapHasGoal(r.world)) out.push(h('div', { class: 'hint' }, 'Add a Goal tile so players can finish this map.'));
      out.push(h('div', { class: 'row' }, h('button', { onclick: () => playMap(r.world) }, 'Play this map from the start'), h('button', { 'data-icon': 'pan', title: 'Pick a new spot for this room on the world map. Its tiles, enemies and art move with it.', onclick: () => startMove(id) }, 'Move on the map')));
      out.push(h('div', { class: 'row' }, h('button', { class: 'danger', onclick: () => deleteMap(r.world) }, 'Delete this map')));
    } else {
      if (worldOfId(id) !== MAIN) out.push(h('div', { class: 'row' }, h('label', {}, 'Map'), mapName(worldOfId(id))));
      out.push(h('div', { class: 'row' }, h('button', { 'data-icon': 'pan', title: 'Pick a new spot for this room on the world map. Its tiles, enemies and art move with it.', onclick: () => startMove(id) }, 'Move on the map'), h('button', { class: 'danger', onclick: () => deleteRoom(id) }, 'Delete room')));
    }
    out.push(h('div', { class: 'hint', 'data-fold': '' }, 'A new room uses its district\'s sky and terrain look, and (unless you unticked it when making the room) borrows the pictured room\u2019s painted back wall, stretched to fit \u2014 change or remove that under Art layers (Tab) \u203a Room look \u203a Back wall painting. Dress it further in Art layers with your own drawings. On the world map, drag this room to move it and drag its right or bottom edge (the gold grips) to resize it.'));
  } else {
    out.push(h('div', { class: 'row' }, h('label', {}, 'Id'), h('b', {}, id), data.overrides[id] ? h('span', { class: 'badge' }, 'edited') : ''));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Name'), ROOMS[id] ? ROOMS[id].name : id));
    if (ROOMS[id] && ROOMS[id].boss) out.push(h('div', { class: 'row' }, h('label', {}, 'Boss'), bossLabel(ROOMS[id].boss), infoTip('Put this boss in a room of your own: open the room, then pick it under Boss fight in this room.')));
    if (trapsOf(id).length) out.push(h('div', { class: 'row' }, h('label', {}, 'Traps'), trapsOf(id).map(t => GAME_TRAPS[t.kind] ? GAME_TRAPS[t.kind].name : t.kind).join(' · '), h('span', { class: 'hint' }, 'part of this shipped room; put traps in a room of your own')));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Size'), `${b.w} x ${b.h} screens (${b.cols} x ${b.rows} tiles)`));
    out.push(buildSoundSection({ roomId: id, def: null }));
    if (data.overrides[id]) out.push(h('div', { class: 'row' }, h('button', { class: 'danger', onclick: () => revert(id) }, 'Revert to the shipped map')));
    out.push(h('div', { class: 'hint', 'data-fold': '' }, 'A shipped room keeps its painted background, so big changes may not match the art (Art layers can hide or add to it). Doors are kept open by the build.'));
  }
  $('#props').replaceChildren(...out);
}
// The Doors panel's "+ Add door" goes through the same check as clicking a wall on the
// canvas (checkCandidate: size, cell, overlap and rock thickness on both sides), instead of
// pushing an unchecked door the build then carved into a dead-end pocket (RDA-5).
function addDoorFromPanel(to) {
  const id = cur.id, w = sharedWall(id, to);
  if (!w) return toast(`Those rooms do not share a wall, so no door can go there. Move ${to} next to ${id} on the world map first.`, 5000);
  const vert = w.orient === 'V';
  const side = vert ? (w.aLeft ? 'R' : 'L') : (w.aTop ? 'B' : 'T');
  const cand = normalizeDoor({}, w);
  const res = checkCandidate(cand, w, to, side, doorsOnWall(w));
  if (!res.ok) {
    const bx = boxOf(id), span = doorWorldSpan(cand, w), origin = vert ? bx.y * CH : bx.x * CW;
    return toast(doorRefusalText(res, doorSpotText({ room: id, side, to, a: span.start - origin, b: span.end - origin })), 5000);
  }
  beginHist('add door');
  data.doors.push([id, to, { cell: cand.cell, off: cand.off, size: cand.size }]);
  commitHist();
  doorSel = data.doors.length - 1;
  setDirty(true); refreshUi();
  toast(`Door to ${to} added. Drag it to move it, drag its ends to resize it.`);
}
function renderDoors() {
  const id = cur.id, out = [];
  for (const d of shippedDoors(id)) out.push(h('div', { class: 'item' }, `→ ${d.to} `, h('span', { class: 'hint' }, `${sideName(d.side)}, shipped (locked)`)));
  for (const d of editorDoors(id)) {
    const o = data.doors[d.k][2] || (data.doors[d.k][2] = {});
    const vert = d.w.orient === 'V', max = maxOff(d.w.orient, o.size || DEFAULT_SIZE);
    const def = defaultOff(d.w.orient);
    out.push(h('div', { class: 'item' + (d.k === doorSel ? ' doorsel' : '') },
      h('div', { class: 'row' }, h('b', { class: 'doorname' }, `→ ${d.to}`), h('span', { class: 'hint' }, sideName(d.side)), h('span', { class: 'grow' }),
        h('button', { class: 'danger', title: 'Delete', onclick: () => removeDoorAt(d.k) }, 'Remove')),
      d.w.cells.length > 1 ? h('div', { class: 'row' }, h('label', {}, 'Screen'), h('select', { 'aria-label': 'Door screen', onchange: e => { beginHist('door position'); o.cell = +e.target.value; commitHist(); setDirty(true); refreshUi(); } },
        d.w.cells.map((_, i) => h('option', { value: i, selected: (o.cell ?? (vert ? d.w.cells.length - 1 : 0)) === i }, `${i + 1} of ${d.w.cells.length}`)))) : '',
      h('div', { class: 'row' }, h('label', {}, vert ? 'From top' : 'From left'), h('input', { type: 'number', min: 1, max, value: o.off ?? def, 'aria-label': vert ? 'Door from top' : 'Door from left', onchange: e => { beginHist('door position'); o.off = Math.max(1, Math.min(max, +e.target.value)); commitHist(); setDirty(true); refreshUi(); } }),
        h('label', { style: 'min-width:0' }, 'Size'), h('input', { type: 'number', min: 2, max: 8, value: o.size || 4, 'aria-label': 'Door size', onchange: e => { beginHist('door size'); o.size = Math.max(2, Math.min(8, +e.target.value)); o.off = Math.max(1, Math.min(maxOff(d.w.orient, o.size), o.off ?? def)); commitHist(); setDirty(true); refreshUi(); } }))));
  }
  const linked = new Set(doorsOf(id).map(d => d.to));
  const can = neighbours(id).filter(n => !linked.has(n) && (data.rooms[id] || data.rooms[n]));
  if (can.length) out.push(h('div', { class: 'row' }, h('select', { id: 'addto', 'aria-label': 'New door to this room' }, can.map(n => h('option', { value: n }, `${n} ${data.rooms[n] ? data.rooms[n].name : ROOMS[n] ? ROOMS[n].name : ''}`))),
    h('button', { onclick: () => addDoorFromPanel($('#addto').value) }, '+ Add door')));
  else if (data.rooms[id]) out.push(h('div', { class: 'hint' }, 'No free neighbour. A door needs a room next to this one on the world map.'));
  out.push(h('div', { class: 'hint', 'data-fold': '' }, 'Drag a gold door on the room to move it; drag its ends to resize it. Click a wall shared with a neighbour to add a door there. A new door also tunnels through up to 6 tiles of rock behind it on both sides.'));
  $('#doors').replaceChildren(...out);
}
function readingOrder(ch) { const out = []; cur.grid.forEach((row, r) => row.forEach((x, c) => { if (x === ch) out.push([c, r]); })); return out; }
// Per-placement enemy tuning (ENT-7): one row per painted copy of your own enemies, bound to
// foeParams[glyph][index] in reading order. Blank means the enemy's own value (shown as the
// grey placeholder); one undo step per change; Reset returns that copy to the defaults.
function foeTuningRows(getParams, setParams) {
  const glyphs = Object.keys(data.foes);
  if (!glyphs.length || !glyphs.some(ch => readingOrder(ch).length)) return [];
  const synced = syncFoeParams(getParams(), cur.grid.map(l => l.join('')), glyphs);
  if (synced.changed) setParams(synced.foeParams);
  const params = getParams() || {};
  const out = [];
  for (const ch of glyphs) {
    const foe = data.foes[ch];
    readingOrder(ch).forEach(([c, rr], i) => {
      const prm = (params[ch] || [])[i] || {};
      const tuned = prm.hp != null || prm.speed != null || prm.damage != null;
      const num = (key, label, min, max, step, def) => h('input', {
        type: 'number', min, max, step, value: prm[key] ?? '', placeholder: String(def),
        style: 'width:54px' + (prm[key] != null ? ';border-color:var(--gold)' : ''),
        title: `${label} for this one ${foe.name} (blank = the enemy's own ${def})`,
        'aria-label': `${foe.name} ${i + 1} ${label.toLowerCase()}`,
        onchange: e => {
          const raw = e.target.value.trim();
          beginHist('tune placed enemy');
          const curParams = getParams() || {};
          const list = [...(Array.isArray(curParams[ch]) ? curParams[ch] : [])];
          while (list.length <= i) list.push({});
          const next = { ...(list[i] || {}) };
          if (raw === '') delete next[key];
          else {
            const v = step === 1 ? Math.round(Number(raw)) : Number(raw);
            if (!Number.isFinite(v) || v < min || v > max) {
              toast(`${label} must be ${min} to ${max} (or blank for the enemy's own ${def}).`, 4000);
              commitHist(); renderParams(); return;
            }
            next[key] = v;
          }
          if (!foeParamOk(next)) { commitHist(); renderParams(); return; }
          list[i] = next;
          setParams({ ...curParams, [ch]: list });
          commitHist();
          setDirty(true); renderParams();
        },
      });
      out.push(h('div', { class: 'item' },
        h('div', { class: 'hint' }, `${foe.name} ${i + 1} at ${c}, ${rr}${tuned ? ' · tuned for this copy only' : ''}`),
        h('div', { class: 'row' },
          h('label', {}, 'Health'), num('hp', 'Health', 1, 999, 1, Math.min(foeHpCap(foe), Math.max(1, Math.round(foe.hp) || 9))),
          h('label', {}, 'Speed'), num('speed', 'Speed', 0.5, 2, 0.1, foeSpeed(foe)),
          h('label', {}, 'Damage'), num('damage', 'Damage', 1, 3, 1, foeDamage(foe)),
          h('button', { class: 'ghost', title: 'Show it on the map', onclick: () => focusTile(c, rr) }, 'Show'),
          tuned ? h('button', { title: 'Reset this copy to the enemy\u2019s defaults', onclick: () => {
            beginHist('reset placed enemy tuning');
            const curParams = getParams() || {};
            const list = [...(Array.isArray(curParams[ch]) ? curParams[ch] : [])];
            while (list.length <= i) list.push({});
            list[i] = {};
            setParams({ ...curParams, [ch]: list });
            commitHist(); setDirty(true); renderParams();
          } }, 'Reset to defaults') : '')));
    });
  }
  return out.length ? [h('div', { class: 'hint', 'data-fold': '' }, 'Your placed enemies: tune one copy without changing the enemy everywhere. Blank means the enemy\u2019s own value (the grey number).'), ...out] : [];
}
function renderParams() {
  const id = cur.id, out = [];
  if (data.rooms[id]) {
    const r = data.rooms[id], signs = readingOrder('S');
    r.params = (r.params && typeof r.params === 'object' && !Array.isArray(r.params)) ? r.params : {};
    // A hand-saved non-list S (E4-7) reads as its first sign's words, never a string to push onto.
    r.params.S = (Array.isArray(r.params.S) ? r.params.S : (typeof r.params.S === 'string' && r.params.S ? [r.params.S] : [])).slice(0, signs.length);
    while (r.params.S.length < signs.length) r.params.S.push('');
    if (!signs.length) out.push(h('div', { class: 'hint' }, 'Place a Sign (S) to write a message for the player.'));
    signs.forEach(([c, rr], i) => {
      let typing = false; // one undo step per typing burst; Ctrl+Z then restores the words, not the sign (RUX-2)
      out.push(h('div', { class: 'item' }, h('div', { class: 'hint' }, `Sign ${i + 1} at ${c}, ${rr}`),
        h('textarea', { rows: 2, 'aria-label': `Sign ${i + 1} words`,
          oninput: e => { if (!typing) { beginHist('type sign text'); typing = true; } r.params.S[i] = e.target.value; setDirty(true); },
          onchange: () => { typing = false; commitHist(); } }, r.params.S[i])));
    });
    // NPCs, guns, modules and lore plates: which one each is, in reading order (js/works/run.js).
    const synced = syncPieceParams(r.params, cur.grid.map(l => l.join('')));
    if (synced.changed) Object.assign(r, { params: synced.params });
    for (const ch of Object.keys(PIECE_CHOICES)) readingOrder(ch).forEach(([c, rr], i) => out.push(h('div', { class: 'row' },
      h('label', { title: `${GLYPHS[ch].name} at ${c}, ${rr}` }, `${shortBrushLabel(GLYPHS[ch].name)} ${i + 1}`),
      h('select', { title: `${PIECE_SETTING[ch]} (the ${GLYPHS[ch].name.toLowerCase()} at ${c}, ${rr})`, 'aria-label': `${GLYPHS[ch].name} ${i + 1}: ${PIECE_SETTING[ch]}`, onchange: e => { beginHist('text setting'); r.params[ch][i] = e.target.value; commitHist(); setDirty(true); } },
        PIECE_CHOICES[ch].map(o => h('option', { value: o.id, selected: o.id === r.params[ch][i] }, o.label))),
      h('button', { class: 'ghost', title: 'Show it on the map', onclick: () => focusTile(c, rr) }, 'Show'))));
    if (['g', 'm', 'k'].some(ch => readingOrder(ch).length)) out.push(h('div', { class: 'hint' }, 'A gun, a module or the Hook is picked up once per save: a player who already has it finds nothing there.'));
    out.push(...foeTuningRows(() => r.foeParams, v => { r.foeParams = v; }));
  } else {
    const params = (ROOMS[id] && ROOMS[id].params) || {};
    for (const ch of PARAM_GLYPHS) {
      const n = readingOrder(ch).length, want = (params[ch] || []).length;
      if (!n && !want) continue;
      const ok = n === want;
      out.push(h('div', { class: ok ? 'hint' : 'msg' }, h('span', { class: ok ? '' : 'warn' }, `${GLYPHS[ch].name}: ${n} on the map, ${want} described${ok ? '' : ' — they must match; extra ones get no settings'}`)));
    }
    out.push(...foeTuningRows(() => (data.overrides[id] || {}).foeParams, v => { data.overrides[id] = { ...(data.overrides[id] || {}), foeParams: v }; }));
    if (!out.length) out.push(h('div', { class: 'hint' }, 'Nothing here needs settings.'));
  }
  $('#params').replaceChildren(...out);
}

// --- world map -------------------------------------------------------------------------------
// The panel itself (draw, drag to move, drag an edge to resize, pan, zoom, hover) is
// editor/rooms/world-map.js; this page supplies the rooms and what each drop does. Undo: one history
// step per move or resize (see beginMapSnapshot), so Ctrl+Z puts the room back.
const mapCv = $('#map');
const MAP_HINT = 'Drag your new rooms to move them. Drag a right or bottom edge (the gold grips) to resize. Click a room to open it.';
let worldMap = null;
function drawMap() { if (worldMap) worldMap.draw(); }
// Progress chip (editor/progress/, js/works/world/progress.js): can a walk that picks up
// everything it can reach finish the game? Recomputed on load from the saved game data.
// The chip judges the map you are building (RDA-7), and says which map it means.
function updateProgressChip() {
  const el = $('#progressChip');
  if (!el) return;
  const w = curWorld();
  try {
    const r = finishCheck(worldFromGame({ world: w }));
    el.textContent = r.finishable === null ? `Progress (${mapName(w)}): no finish yet — see the Progress page`
      : r.finishable ? `Progress (${mapName(w)}): ✓ can be finished`
      : `Progress (${mapName(w)}): ⚠ stuck: ${(r.stuck[0] || '').slice(0, 70)}`;
    el.title = r.finishable ? 'Open the Progress page: doors, locks and what can be reached' : (r.stuck.join('\n') || 'Open the Progress page');
  } catch { el.textContent = 'Progress: see the Progress page'; }
}
// A picture's natural size for resize visibility (BGL-4): the editor has the canvases.
function sizeOfItem(it) {
  const img = itemImage(it);
  return img ? { w: img.width, h: img.height } : null;
}
const glName = ch => (GLYPHS[ch] && GLYPHS[ch].name) || ch;
// The rooms a rect at (x, y, w, h) on the current map would share a wall with (placement preview, BEG-4).
function neighboursAt(x, y, w, h) {
  return worldIds().filter(id => wallBetween([[x, y, w, h]], rectsOf(id)));
}
function canPlace(x, y, w, hh) {
  if (x < 0 || y < 0) return false;
  for (const id of worldIds()) for (const [rx, ry, rw, rh] of rectsOf(id)) if (x < rx + rw && x + w > rx && y < ry + rh && y + hh > ry) return false;
  return true;
}
// One undo step for room `id` around a world-map move or resize: begin before the change,
// commit after (a refused move that changed nothing keeps no step). The step lives in that
// room's own history whether or not it is open, holding only its parts and its doors.
function beginMapSnapshot(id, label) {
  if (!data.rooms[id]) return;
  roomHist.begin(id, label);
}
function commitMapSnapshot(id) {
  if (roomHist.pendingId === id) commitHist();
}
// Move and resize work on every map: the pure helpers already scope overlap and doors per
// world (worldOfRoomId), so a separate map's rooms move and resize on their own grid (RDA-2).
function applyMove(id, x, y) {
  if (JSON.stringify(shiftedRects(rectsOf(id), x, y)) === JSON.stringify(rectsOf(id))) return { ok: true, unchanged: true };
  const why = whyNotHere(data, liveRects(), id, x, y);
  if (why) { toast(why); return { ok: false, why }; }
  beginMapSnapshot(id, 'move room on the map');
  const r = moveRoom(data, liveRects(), id, x, y, { gridOf: rid => gridLinesOf(rid) });
  commitMapSnapshot(id);
  if (!r.ok) return r;
  if (placing && placing.move === id) { placing = null; $('#maphint').textContent = MAP_HINT; }
  etrack('move_room', { id, x, y, dropped: r.dropped.length, added: !!r.added });
  if (open[id]) open[id].cells = cellsOf(id);
  setDirty(true); refreshUi();
  const addedTxt = r.addedAll && r.addedAll.length > 1 ? `doors to ${r.addedAll.join(', ')} added` : r.added ? `a door to ${r.added} added` : '';
  const notes = [r.dropped.length ? `doors to ${r.dropped.join(', ')} removed (no longer next to it)` : '', addedTxt,
    r.refused && r.refused.length ? `no door to ${r.refused.join(', ')}: rock behind that wall is too thick for a door tunnel` : '',
    !r.kept.length && !addedTxt && !(r.refused || []).length ? 'no neighbour there, so no door yet' : ''].filter(Boolean);
  toast(`${id} moved${notes.length ? `: ${notes.join('; ')}` : ''}. Save to keep it; Ctrl+Z undoes it.`, 4500);
  return r;
}
async function applyResize(id, newW, newH) {
  const room = data.rooms[id];
  if (!room) { toast('Only your new rooms can be resized.'); return { ok: false }; }
  newW = Math.max(1, Math.min(6, Math.round(newW) || 1)); newH = Math.max(1, Math.min(6, Math.round(newH) || 1));
  const b = boxOf(id);
  if (newW === b.w && newH === b.h) { toast(`${id} is already ${newW} x ${newH} screens.`); return { ok: true, unchanged: true }; }
  const why = resizeWhy(data, liveRects(), id, newW, newH);
  if (why) { toast(why); refreshUi(); return { ok: false, why }; } // inputs snap back to the real size (V3-ROOMS-3)
  const cols = newW * CW, rows = newH * CH;
  // The confirm counts EVERYTHING the shrink would cut or drop (RDA-1/BGL-1/BGL-4): tiles,
  // sign texts and other settings, arrival spots, trap machines, pictures and block skins —
  // and says plainly that sky pictures will move with the room's centre to stay put on screen.
  const impact = resizeImpact(data, liveRects(), id, newW, newH, sizeOfItem);
  const scOut = impact && impact.scenery ? impact.scenery : outsideScenery(data.scenery[id], cols, rows);
  const paramLost = impact ? Object.entries(impact.droppedParams || {}).filter(([, n]) => n > 0) : [];
  const foeLost = impact ? Object.entries(impact.droppedFoeTunings || {}).filter(([, n]) => n > 0) : [];
  // Pictures that were lost already are still listed, and said to be so. A sliver the game
  // does show (a few pixels) is not called "never showed" (V6-backdrops-3).
  const wasGone = !scOut.items ? [] : (data.scenery[id]?.items || []).filter(it => {
    const sz = sizeOfItem(it);
    return sz && itemLost(it, sz.w, sz.h, room.map[0].length * T, room.map.length * T) && !sceneryItemSpot(it, room.map[0].length, room.map.length, cols, rows, sizeOfItem).visible;
  });
  const wasLost = wasGone.filter(it => { const sz = sizeOfItem(it); return !itemShownPx(it, sz.w, sz.h, room.map[0].length * T, room.map.length * T); }).length;
  const wasSliver = wasGone.length - wasLost;
  const wasNote = !wasGone.length ? '' : wasLost === scOut.items
    ? `the game was not showing ${wasLost === 1 ? 'it' : 'them'}`
    : [wasLost ? `${wasLost} of them never showed in the game` : '', wasSliver ? `${wasSliver} of them showed only a sliver` : ''].filter(Boolean).join(' and ');
  const tilesCut = (impact ? impact.cutOff.length : 0) + (scOut.tiles || 0);
  const cut = [impact && impact.cutOff.length ? `${impact.cutOff.length} tile${impact.cutOff.length === 1 ? '' : 's'}` : '',
    scOut.tiles ? `${scOut.tiles} block tile${scOut.tiles === 1 ? '' : 's'}` : ''].filter(Boolean);
  const gone = [scOut.items ? `${scOut.items} picture${scOut.items === 1 ? '' : 's'}${wasNote ? ` (${wasNote})` : ''}` : '',
    ...paramLost.map(([ch, n]) => `${n} ${ch === 'S' ? 'sign text' : glName(ch)} setting${n === 1 ? '' : 's'}`),
    ...foeLost.map(([ch, n]) => `${n} tuned ${glName(ch)} cop${n === 1 ? 'y' : 'ies'}`),
    impact && impact.droppedEntries.length ? `${impact.droppedEntries.length} arrival spot${impact.droppedEntries.length === 1 ? '' : 's'} (from ${impact.droppedEntries.join(', ')})` : '',
    impact && impact.droppedTraps ? `${impact.droppedTraps} trap machine${impact.droppedTraps === 1 ? '' : 's'}` : ''].filter(Boolean);
  const one = scOut.moved === 1;
  const message = [
    cut.length ? `This cuts off ${cut.join(', ')}, which ${tilesCut === 1 ? 'is' : 'are'} not just rock or air.` : '',
    gone.length ? `${cut.length ? 'It also removes' : 'This removes'} ${gone.join(', ')}.` : '',
    scOut.moved ? `${scOut.moved} far or close-up picture${one ? '' : 's'} will move with the room's centre, so ${one ? 'it looks' : 'they look'} the same from the room's top-left corner.` : '',
    'Ctrl+Z brings it all back.'].filter(Boolean).join('\n\n');
  if ((cut.length || gone.length) && !(await confirmAction({ title: `Make ${id} ${newW} x ${newH} screens?`, message, confirmLabel: 'Resize room', cancelLabel: 'Keep size' }))) { refreshUi(); return { ok: false, cancelled: true }; }
  beginMapSnapshot(id, 'resize room');
  const r = resizeRoom(data, liveRects(), id, newW, newH, { sizeOf: sizeOfItem });
  // Sync the open room's grid BEFORE committing the step (V1-ROOMS-UNDO-2): the commit
  // capture reads the open grid, so committing first recorded no map change and undo
  // restored the rects but not the tiles, leaving the room the wrong size and unsavable.
  const entry = open[id];
  if (entry) { entry.grid = room.map.map(l => [...l]); entry.w = cols; entry.h = rows; entry.cells = cellsOf(id); }
  commitMapSnapshot(id);
  if (!r.ok) { toast(r.why); refreshUi(); return r; }
  if (cur && id === cur.id && entry) {
    layer.width = cur.w * T; layer.height = cur.h * T;
    for (let rr = 0; rr < cur.h; rr++) for (let cc = 0; cc < cur.w; cc++) paintTile(lg, cur.grid[rr][cc], cc * T, rr * T, cc, rr);
    setSel(-1); fit();
  }
  etrack('resize_room', { id, w: newW, h: newH, dropped: r.dropped.length });
  setDirty(true); refreshUi();
  const notes = [r.kept.length ? `doors kept: ${r.kept.join(', ')}` : '', r.dropped.length ? `doors removed: ${r.dropped.join(', ')} (that wall is gone)` : '',
    r.droppedEntries && r.droppedEntries.length ? `arrival spots from ${r.droppedEntries.join(', ')} removed (outside the smaller room)` : '',
    r.droppedTraps ? `${r.droppedTraps} trap machine${r.droppedTraps === 1 ? '' : 's'} removed (outside the smaller room)` : '',
    r.movedItems ? `${r.movedItems} far or close-up picture${r.movedItems === 1 ? '' : 's'} moved with the centre` : ''].filter(Boolean);
  toast(`${id} is now ${newW} x ${newH} screens${notes.length ? ` — ${notes.join('; ')}` : ''}. Save to keep it; Ctrl+Z undoes it.`, 4500);
  return r;
}
function placeFromMap(x, y) {
  if (!placing) return;
  if (placing.move) { applyMove(placing.move, x, y); return; }
  if (!canPlace(x, y, placing.w, placing.h)) return toast('That spot overlaps a room.');
  const p = placing; placing = null; $('#maphint').textContent = MAP_HINT;
  if (p.duplicateFrom) return duplicateRoomAt(p, x, y);
  createRoom({ ...p, x, y });
}
// Duplicating a room (M1): the copy lands where the ghost preview showed, with no doors —
// the Doors panel (and the checklist) then prompt to link it.
function duplicateRoomAt(p, x, y) {
  const src = data.rooms[p.duplicateFrom];
  if (!src) return;
  const id = nextId(p.duplicateFrom[0]) || nextRoomId(data, p.duplicateFrom[0]);
  if (!id) return toast('No free room id in that district.');
  const r = duplicateRoomData(data, p.duplicateFrom, id, { x, y, world: curWorld(), name: p.name });
  if (!r.ok) return toast(r.why);
  etrack('duplicate_room', { id, from: p.duplicateFrom });
  setDirty(true);
  openRoom(id);
  toast(`${id} duplicated from ${p.duplicateFrom} — add its doors under Doors. Save to keep it.`, 5000);
}

// --- rooms: new, delete, revert ----------------------------------------------------------------
function nextId(d) {
  for (let n = 1; n < 100; n++) if (!RECTS[`${d}${n}`] && !data.rooms[`${d}${n}`]) return `${d}${n}`;
  return null;
}
// --- room pictures: thumbnails, district previews, the visual room browser --------------------
// A room's tile map as a tiny canvas (one pixel per tile, district colours; editor/rooms/room-preview.js).
// Cached by the map's fingerprint and its doors, so the dialogs reopen at once and a room that was
// just repainted in the editor is still drawn from its newest map.
const thumbCache = new Map();
function mapRowsFor(id) {
  if (open[id]) return open[id].grid.map(l => l.join(''));
  return data.rooms[id]?.map || data.overrides[id]?.map || MAPS[id] || [];
}
const rgbCache = new Map();
function rgbOf(hex) {
  if (!rgbCache.has(hex)) rgbCache.set(hex, [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  return rgbCache.get(hex);
}
function thumbCanvasFor(id) {
  const rows = mapRowsFor(id), cols = Math.max(1, ...rows.map(r => r.length)), height = Math.max(1, rows.length);
  let doors = [];
  try { doors = doorsOf(id); } catch { doors = []; }
  const key = `${id}|${thumbHash(rows)}|${doors.map(d => `${d.to}${d.side}${d.wall}:${d.a}-${d.b}`).join(',')}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const district = (DISTRICT_INFO[id[0]] || DISTRICT_INFO.A).district;
  const c = h('canvas', { width: cols, height, class: 'room-thumb', 'aria-hidden': 'true' });
  const g = c.getContext('2d'), img = g.createImageData(cols, height), px = img.data;
  let cells = [];
  try { cells = cellsOf(id); } catch { cells = []; }
  const inside = cells.length ? (x, y) => cells.some(k => x >= k.c0 && x <= k.c1 && y >= k.r0 && y <= k.r1) : () => true;
  for (let y = 0; y < height; y++) for (let x = 0; x < cols; x++) {
    const col = !inside(x, y) ? '#050508' : thumbColor(rows[y] && rows[y][x], district), [r, gr, b] = rgbOf(col), i = (y * cols + x) * 4;
    px[i] = r; px[i + 1] = gr; px[i + 2] = b; px[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = '#f2c46d';
  for (const d of doors) {
    const vert = d.side === 'L' || d.side === 'R';
    for (let k = d.a; k <= d.b; k++) {
      const x = vert ? d.wall : k, y = vert ? k : d.wall;
      if (x >= 0 && y >= 0 && x < cols && y < height) g.fillRect(x, y, 1, 1);
    }
  }
  if (thumbCache.size > 80) thumbCache.delete(thumbCache.keys().next().value);
  thumbCache.set(key, c);
  return c;
}
// Paint `src` into `canvas` (240 x 135) covering it, cropped in the middle.
function paintCover(canvas, src, smoothing = true) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = smoothing;
  const target = canvas.width / canvas.height, aspect = src.width / src.height;
  let sw = src.width, sh = src.height;
  if (aspect > target) sw = Math.round(src.height * target); else sh = Math.round(src.width / target);
  const sx = Math.max(0, Math.round((src.width - sw) / 2)), sy = Math.max(0, Math.round((src.height - sh) / 2));
  g.drawImage(src, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
}
// How the game paints one representative room of a district (LIKE in js/works/custom/custom.js: A2, B2,
// C5), baked once with bakeRoomArt and cropped to the middle screen. Null when it cannot be
// painted; the card then keeps the tile-map thumbnail painted underneath.
const districtArtCache = new Map();
function districtArt(district) {
  if (districtArtCache.has(district)) return districtArtCache.get(district);
  const like = LIKE[district] || DISTRICT_INFO[district].like;
  const gridSrc = BUILT.MAPS[like] || mapRowsFor(like);
  const grid = gridSrc.map(l => [...l]), cols = Math.max(1, ...grid.map(r => r.length)), rows = Math.max(1, grid.length);
  const promise = (async () => {
    try {
      const ga = await bakeRoomArt(like, grid, cols, rows);
      if (!ga || !ga.wall) return null;
      const full = h('canvas', { width: cols * T, height: rows * T }), fg = full.getContext('2d');
      fg.fillStyle = '#0b0d1e'; fg.fillRect(0, 0, full.width, full.height);
      if (ga.far) fg.drawImage(ga.far.img, ga.far.x, ga.far.y);
      fg.drawImage(ga.wall, 0, 0);
      if (ga.terrain) fg.drawImage(ga.terrain, 0, 0);
      const mid = roomMid(full.width, full.height);
      const out = h('canvas', { width: Math.min(480, full.width), height: Math.min(270, full.height) });
      out.getContext('2d').drawImage(full, mid.x, mid.y, out.width, out.height, 0, 0, out.width, out.height);
      return out;
    } catch (e) { console.warn('district preview', e); return null; }
  })();
  districtArtCache.set(district, promise);
  return promise;
}
const roomNameFor = id => (data.rooms[id] && data.rooms[id].name) || (ROOMS[id] && ROOMS[id].name) || id;
function roomsForBrowser() {
  return sortRoomIds(allIds()).map(id => {
    const b = boxOf(id), info = DISTRICT_INFO[id[0]] || DISTRICT_INFO.A;
    return { id, name: roomNameFor(id), district: info.district, districtName: info.name, w: b.w, h: b.h, cols: b.cols, rows: b.rows, isNew: !!data.rooms[id], isEdited: !!data.overrides[id] };
  });
}
function newRoomDialog() {
  const dlg = $('#dlg');
  dlg.className = '';
  let district = 'A';
  const name = h('input', { value: 'New Room', style: 'width:220px', 'aria-label': 'New room name' });
  const w = h('input', { type: 'number', min: 1, max: 6, value: 1, 'aria-label': 'Width in screens' }), hh = h('input', { type: 'number', min: 1, max: 6, value: 1, 'aria-label': 'Height in screens' });
  const sizeBoxes = h('div', { class: 'size-boxes' }), sizeText = h('span', {}, '');
  // BGL-5 (wave 4): start with the pictured room's painted back wall borrowed by reference,
  // fitted to the new room — the dialog's promise made true. Untick for a blank wall.
  const likeWallBox = h('input', { type: 'checkbox', checked: true });
  const likeLabel = h('span', {}, '');
  function renderSize() {
    const s = screenSize(w.value, hh.value), info = DISTRICT_INFO[district];
    sizeBoxes.style.gridTemplateColumns = `repeat(${s.w}, 36px)`;
    sizeBoxes.replaceChildren(...Array.from({ length: s.w * s.h }, () => h('div', { class: 'size-box', style: `border-color:${info.rock}` })));
    sizeText.textContent = s.text;
  }
  w.oninput = w.onchange = renderSize; hh.oninput = hh.onchange = renderSize;
  const confirm = () => {
    placing = { district, name: name.value.trim() || 'New Room', w: clampScreens(w.value), h: clampScreens(hh.value),
      ...(likeWallBox.checked ? { likeWall: LIKE[district] || DISTRICT_INFO[district].like, likeWallFit: 'stretch' } : {}) };
    setMapFolded(false); $('#maphint').innerHTML = '<b style="color:var(--gold)">Click a free spot on the world map</b> (Esc to cancel).';
    dlg.close(); drawMap();
  };
  const cards = DISTRICT_PREVIEWS.map(info => {
    const like = LIKE[info.district] || info.like;
    const cv = h('canvas', { width: 240, height: 135, class: 'district-thumb', 'aria-hidden': 'true' });
    paintCover(cv, thumbCanvasFor(like), false); // the tile map at once; the painted room follows
    districtArt(info.district).then(src => { if (src && cv.isConnected) paintCover(cv, src, true); });
    // BGL-5: the card promises the pictured room's look — sky, terrain mood, sound and (with
    // the tick box below on) its painted back wall, borrowed by reference and fitted to the
    // new room. Unticked, the wall starts blank; say which, on the card itself.
    return h('div', { class: 'district-card', role: 'radio', 'aria-checked': 'false', 'data-district': info.district, tabindex: -1, title: `${info.district} · ${info.name} (${info.desc}) — sky, terrain mood, sound and wall like ${like}`, onclick: () => selectDistrict(info.district) },
      cv,
      h('span', { class: 'd-name' }, `${info.district} · ${info.name}`),
      h('span', { class: 'd-desc' }, info.desc),
      h('span', { class: 'd-like' }, `sky, terrain, sound & wall like ${like}`));
  });
  function selectDistrict(d, focus = false) {
    district = d;
    for (const c of cards) {
      const on = c.dataset.district === d;
      c.classList.toggle('on', on); c.setAttribute('aria-checked', String(on)); c.tabIndex = on ? 0 : -1;
      if (on && focus) c.focus();
    }
    const like = LIKE[district] || DISTRICT_INFO[district].like;
    likeLabel.textContent = ` Start with ${like}’s painted back wall, stretched to fit this room`;
    renderSize();
  }
  const pickCards = h('div', { class: 'district-cards', role: 'radiogroup', 'aria-label': 'District', onkeydown: e => {
    const idx = DISTRICT_PREVIEWS.findIndex(p => p.district === district);
    const move = d => { e.preventDefault(); selectDistrict(DISTRICT_PREVIEWS[(idx + d + DISTRICT_PREVIEWS.length) % DISTRICT_PREVIEWS.length].district, true); };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') move(1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') move(-1);
    else if (e.key === 'Home') { e.preventDefault(); selectDistrict(DISTRICT_PREVIEWS[0].district, true); }
    else if (e.key === 'End') { e.preventDefault(); selectDistrict(DISTRICT_PREVIEWS[DISTRICT_PREVIEWS.length - 1].district, true); }
    else if (e.key === 'Enter') { e.preventDefault(); confirm(); }
    else if (e.key === ' ') { e.preventDefault(); selectDistrict(district, true); }
  } }, cards);
  selectDistrict('A');
  dlg.replaceChildren(h('h3', {}, 'New room'),
    h('div', { class: 'row' }, h('label', {}, 'District:'), h('span', { class: 'hint' }, 'the pictured room lends its sky, terrain mood, sound and (ticked below) its painted back wall (arrow keys, Enter to continue)')),
    pickCards,
    h('div', { class: 'row' }, h('label', {}, 'Name'), name),
    h('div', { class: 'row' }, h('label', {}, 'Width'), w, infoTip('screens (30 tiles each)')),
    h('div', { class: 'row' }, h('label', {}, 'Height'), hh, infoTip('screens (17 tiles each)')),
    h('div', { class: 'row' }, h('label', {}, 'Size'), h('div', { class: 'size-preview' }, sizeBoxes, h('span', {}, sizeText), h('span', { class: 'hint' }, 'one box = one screen'))),
    h('div', { class: 'row' }, h('label', { style: 'min-width:0' }, likeWallBox, likeLabel)),
    h('p', { class: 'hint' }, 'The ticked wall is borrowed by reference and stretched over the whole room \u2014 resize the room any time and it still fills it. Change or remove it later under Art layers (Tab) \u203a Room look \u203a Back wall painting, or untick it here for a blank wall and dress it with your own drawings.'),
    h('p', { class: 'hint' }, 'Next you click a free spot on the world map. The ghost there shows whether it fits and which doors will be made to the rooms it touches.'),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: confirm }, 'Place on the map'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  dlg.showModal();
  const selCard = cards.find(c => c.dataset.district === district);
  if (selCard) selCard.focus({ preventScroll: true });
}
function roomsBrowserDialog() {
  const dlg = $('#dlg');
  if (dlg.open) return;
  dlg.className = 'rooms-dlg';
  const all = roomsForBrowser();
  let query = '';
  const grid = h('div', { class: 'rooms-grid', onkeydown: e => {
    const cols = Math.max(1, (getComputedStyle(grid).gridTemplateColumns || '').split(' ').filter(Boolean).length) || 1;
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (!delta) return;
    const cards = [...grid.querySelectorAll('.room-card')], idx = cards.indexOf(document.activeElement);
    if (idx < 0) return;
    e.preventDefault();
    cards[Math.max(0, Math.min(cards.length - 1, idx + delta))].focus();
  } });
  const count = h('span', { class: 'hint' }, '');
  function renderGrid() {
    const list = filterRooms(all, query);
    count.textContent = query ? `${list.length} matching` : `${list.length} rooms`;
    grid.replaceChildren(...(list.length ? list.map(room => {
      const current = cur && room.id === cur.id;
      return h('button', { type: 'button', class: 'room-card' + (current ? ' on' : ''), 'aria-current': current ? 'true' : undefined, title: `Open ${room.id} · ${room.name} (Enter)`, onclick: () => { dlg.close(); openRoom(room.id); } },
        h('span', { class: 'room-thumb-wrap' }, thumbCanvasFor(room.id)),
        h('span', { class: 'room-meta' },
          h('span', { class: 'room-id' }, room.id, room.isNew ? h('span', { class: 'badge' }, 'new') : room.isEdited ? h('span', { class: 'badge' }, 'edited') : ''),
          h('span', { class: 'room-name' }, room.name),
          h('span', { class: 'room-sub' }, `${room.districtName} · ${room.w} × ${room.h} screens`)));
    }) : [h('div', { class: 'hint', style: 'grid-column:1/-1' }, 'No rooms match that search.')]));
  }
  const search = h('input', { type: 'search', placeholder: 'Search by id or name…', 'aria-label': 'Search rooms by id or name',
    oninput: e => { query = e.target.value; renderGrid(); },
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); const first = grid.querySelector('.room-card'); if (first) first.click(); } } });
  renderGrid();
  dlg.replaceChildren(h('h3', {}, 'Rooms'),
    h('div', { class: 'rooms-search' }, search, count),
    grid,
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: () => dlg.close() }, 'Close'), h('span', { class: 'hint' }, 'Scroll the grid for the rest; arrow keys move between rooms.')));
  dlg.showModal();
  search.focus();
}
// Ctrl+O opens the room browser instead of focusing the header dropdown (the dropdown stays).
addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || typeof e.key !== 'string' || e.key.toLowerCase() !== 'o') return;
  e.preventDefault();
  if ($('#dlg').open) return;
  roomsBrowserDialog();
});
addEventListener('keydown', e => { if (e.key === 'Escape' && placing) { placing = null; bossForNewRoom = null; $('#maphint').textContent = MAP_HINT; drawMap(); } });
function startMove(id) {
  const b = boxOf(id);
  placing = { move: id, w: b.w, h: b.h };
  setMapFolded(false); $('#maphint').innerHTML = `<b style="color:var(--gold)">Click the new spot for ${id} on the world map</b> (its top-left corner; Esc to cancel). Or drag ${id} on the map.`;
  drawMap();
}
function createRoom({ district, name, w, h: hh, x, y, likeWall, likeWallFit }) {
  const id = nextId(district);
  if (!id) return toast('No free room id in that district.');
  const cols = w * CW, rows = hh * CH;
  const map = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => r === 0 || c === 0 || c === cols - 1 || r >= rows - 2 ? '#' : '.').join(''));
  data.rooms[id] = { name, rects: [[x, y, w, hh]], map, params: {} };
  if (curWorld() !== MAIN) data.rooms[id].world = curWorld();
  // BGL-5 (wave 4): the pictured room's painted wall, borrowed by reference (never copied).
  if (likeWall) data.scenery[id] = { ...(data.scenery[id] || {}), likeWall, likeWallFit: likeWallFit || 'stretch' };
  etrack('new_room', { id, district, w, h: hh });
  setDirty(true);
  openRoom(id);
  // A door to every neighbour it shares a wall with (BEG-4: the placement preview said which
  // would be made), gated by the one door rule — rock too thick behind a wall means no door
  // there, said plainly instead of a pocket the build would carve.
  const linked = [], refused = [];
  for (const other of neighbours(id)) {
    const w = sharedWall(id, other);
    if (!w) continue;
    const side = w.orient === 'V' ? (w.aLeft ? 'R' : 'L') : (w.aTop ? 'B' : 'T');
    const cand = normalizeDoor({}, w);
    const res = checkCandidate(cand, w, other, side, doorsOnWall(w));
    if (!res.ok) { refused.push(other); continue; }
    data.doors.push([id, other, { cell: cand.cell, off: cand.off, size: cand.size }]);
    linked.push(other);
  }
  if (linked.length) { setDirty(true); refreshUi(); }
  const near = neighbours(id);
  toast((linked.length ? `${id} created with door${linked.length === 1 ? '' : 's'} to ${linked.join(', ')}${refused.length ? ` (no door to ${refused.join(', ')}: rock behind that wall is too thick)` : ''}`
    : near.length ? `${id} created next to ${near.join(', ')}, but rock behind those walls is too thick for a door tunnel there`
    : `${id} created: it has no neighbour yet, so no door`) + '.' + (likeWall ? ` Its back wall is borrowed from ${likeWall}, stretched to fit — change it under Art layers › Room look.` : ''));
  if (bossForNewRoom) { const k = bossForNewRoom; bossForNewRoom = null; setRoomBoss(k); }
  writeDraft(); // creation is durable NOW, not at the debounce (V2-beginner-5)
}
// A separate map: one start room (P on its floor, the default ground) at the top left of its own
// grid. Everything else is up to the designer; the player starts there with the sword only.
function mapIdFor(name) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'map';
  const used = new Set([MAIN, ...Object.values(data.rooms).map(r => r.world).filter(Boolean)]);
  let id = WORLD_RE.test(base) ? base : `map-${base}`.slice(0, 28);
  for (let n = 2; used.has(id); n++) id = `${base.slice(0, 24)}-${n}`;
  return id;
}
function newMapDialog() {
  const dlg = $('#dlg');
  const name = h('input', { value: 'My Map', style: 'width:220px', 'aria-label': 'Map name' });
  const pick = h('select', { 'aria-label': 'Start room look' }, h('option', { value: 'A' }, 'A · The Intake (cold iron, daylight)'), h('option', { value: 'B' }, 'B · The Vertebrae (furnace, bone)'), h('option', { value: 'C' }, 'C · The Registry (paper, membrane)'));
  const w = h('input', { type: 'number', min: 1, max: 6, value: 1, 'aria-label': 'Width in screens' }), hh = h('input', { type: 'number', min: 1, max: 6, value: 1, 'aria-label': 'Height in screens' });
  const go = () => { dlg.close(); createMap({ name: name.value.trim() || 'My Map', district: pick.value, w: Math.max(1, Math.min(6, +w.value | 0)), h: Math.max(1, Math.min(6, +hh.value | 0)) }); };
  dlg.replaceChildren(h('h3', {}, 'New map'),
    h('p', { class: 'hint', style: 'max-width:440px' }, 'A map of your own, apart from the game\'s. It starts as one room: the player wakes there with the sword only. Then add rooms, doors, enemies and items as you like. It shows on the title screen under Your maps.'),
    h('div', { class: 'row' }, h('label', {}, 'Map name'), name),
    h('div', { class: 'row' }, h('label', {}, 'Start room look'), pick),
    h('div', { class: 'row' }, h('label', {}, 'Width'), w, infoTip('screens (30 tiles each)')),
    h('div', { class: 'row' }, h('label', {}, 'Height'), hh, infoTip('screens (17 tiles each)')),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: go }, 'Create the map'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  dlg.showModal();
  name.select();
}
function createMap({ name, district, w, h: hh }) {
  const id = nextId(district);
  if (!id) return toast('No free room id in that district.');
  const world = mapIdFor(name), cols = w * CW, rows = hh * CH;
  const map = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => r === 0 || c === 0 || c === cols - 1 || r >= rows - 2 ? '#' : c === 3 && r === rows - 3 ? 'P' : '.').join(''));
  data.rooms[id] = { name: 'Start', rects: [[1, 1, w, hh]], map, params: {}, world, start: true, worldName: name };
  etrack('new_map', { id, world, district, w, h: hh });
  setDirty(true);
  openRoom(id);
  if (worldMap) { worldMap.fit(); drawMap(); }
  toast(`Map "${name}" created. ${id} is its start room: the player wakes at P with the sword.`, 5000);
}
async function deleteMap(world) {
  const ids = worldIds(world);
  const doorN = (data.doors || []).filter(([a, b]) => ids.includes(a) || ids.includes(b)).length;
  if (!(await confirmAction({ title: `Delete the map "${mapName(world)}" and all its rooms (${ids.join(', ')})?`, message: `Its ${doorN} door${doorN === 1 ? '' : 's'}, pictures and arrival spots go too, and references from other maps are removed. This cannot be undone with Ctrl+Z — the History button (per-save copies, in this browser) is the way back.`, confirmLabel: 'Delete map', cancelLabel: 'Keep it', danger: true }))) return;
  // The one deletion path (deleteRoomData per room), so entries, likes and lifts naming
  // these rooms are cleaned up too instead of failing every later save (RDA-9).
  deleteRoomsData(data, ids);
  for (const id of ids) { delete open[id]; savedNew.delete(id); deletedCustomIds.add(id); roomHist.forget(id); capNotified.delete(id); }
  const clearedRefs = [...new Set(ids.flatMap(id => roomHist.forgetReferencing(id)))];
  setDirty(true);
  if (clearedRefs.length) toast(`Undo history was also cleared in ${clearedRefs.join(', ')} so the deleted rooms cannot come back through it.`, 6500);
  openRoom('A1');
  if (worldMap) { worldMap.fit(); drawMap(); }
}
// Play a separate map from its start room as a new player would: the sword only, nothing saved.
async function playMap(world) {
  const m = editorMaps().find(x => x.id === world);
  if (!m) return;
  if (dirty && !(await save())) return toast('Fix the problems first (see Checks).');
  window.open(`../../?playtest=${m.start}&grant=none`, 'jump-playtest');
}
// Rename a room's id (M2): the friendly Name is edited in Room props as before; this changes
// the id itself (A9 -> B12), moving every door, arrival spot, flag and art layer with it
// through remapRoomRefs, so nothing is left pointing at the old id.
function renameRoomDialog(id) {
  const dlg = $('#dlg');
  const room = data.rooms[id];
  if (!room) return;
  const newId = h('input', { value: nextId(id[0]) || id, style: 'width:110px', 'aria-label': 'New room id', title: 'A letter A, B or C and a number, like A9' });
  const name = h('input', { value: room.name || '', style: 'width:220px', 'aria-label': 'Room name' });
  const why = h('div', { class: 'msg' }, h('span', { class: 'warn' }, ''));
  const go = () => {
    const target = newId.value.trim().toUpperCase();
    const r = renameRoomData(data, id, target);
    if (!r.ok) { why.firstChild.textContent = r.why; return; }
    if (name.value.trim()) data.rooms[target].name = name.value.trim();
    // This room's own history moves to the new id; every OTHER room whose saved steps name
    // the old id (door partners — including ones whose door was removed before the rename —
    // arrival spots, likes) has its history cleared, so no undo can resurrect the old id
    // (V1-ROOMS-UNDO-1). The restore-time scrub in applyRoomParts is the second guard.
    roomHist.rename(id, target);
    capNotified.delete(id);
    deletedCustomIds.add(id); // the old id must not linger as a "shipped" room (V2-ROOMS-6)
    const cleared = roomHist.forgetReferencing(id, target);
    // Rekey this room's open editing state (grid, undo history) under the new id.
    if (open[id]) { open[target] = open[id]; open[target].id = target; delete open[id]; }
    savedNew.delete(id);
    const w = worldOfId(target);
    if (lastInMap[w] === id) lastInMap[w] = target;
    etrack('rename_room', { from: id, to: target });
    dlg.close();
    setDirty(true);
    openRoom(target);
    toast(`Room renamed ${id} -> ${target}. Save to keep it.${cleared.length ? ` Undo history was cleared for ${cleared.join(', ')} (their doors and arrival spots now name ${target}).` : ''}`, 6500);
  };
  dlg.replaceChildren(h('h3', {}, `Rename room ${id}`),
    h('p', { class: 'hint', style: 'max-width:440px' }, 'The id is the room\'s short name in doors and saves (like A9). Renaming it moves everything that names this room — doors, arrival spots, flags and pictures — so no reference is left behind. The display name below is what people see.'),
    h('div', { class: 'row' }, h('label', {}, 'New id'), newId, h('span', { class: 'hint' }, 'a letter A, B or C and a number')),
    h('div', { class: 'row' }, h('label', {}, 'Name'), name),
    why,
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: go }, 'Rename'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  newId.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  newId.addEventListener('input', () => { why.firstChild.textContent = ''; });
  dlg.showModal();
  newId.select();
}
// Duplicate a room (M1): copy everything (tiles, texts, traps, pictures) to a free spot on
// the world map, with no doors — link it under Doors afterwards.
function duplicateRoomDialog(id) {
  const dlg = $('#dlg');
  const src = data.rooms[id];
  if (!src) return;
  const b = boxOf(id);
  const name = h('input', { value: roomCopyName(data, src.name || id), style: 'width:220px', 'aria-label': 'Name for the copy' });
  const go = () => {
    placing = { duplicateFrom: id, name: name.value.trim() || roomCopyName(data, src.name || id), w: b.w, h: b.h };
    setMapFolded(false); $('#maphint').innerHTML = `<b style="color:var(--gold)">Click a free spot for the copy of ${id} on the world map</b> (Esc to cancel). It starts with no doors.`;
    dlg.close(); drawMap();
  };
  dlg.replaceChildren(h('h3', {}, `Duplicate room ${id}`),
    h('p', { class: 'hint', style: 'max-width:440px' }, `Copies the whole room (${b.w} x ${b.h} screens: tiles, sign texts, traps and pictures) to a new room. The copy starts with no doors and no arrival spots; add its doors under Doors.`),
    h('div', { class: 'row' }, h('label', {}, 'Name'), name),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: go }, 'Place on the map…'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  dlg.showModal();
  name.select();
}
async function deleteRoom(id) {
  const room = data.rooms[id];
  if (!room) return;
  // Say plainly what goes (lane requirement: a clear confirm, since per-room undo ends here).
  const bits = [];
  const doorsHere = (data.doors || []).filter(([a, b]) => a === id || b === id).map(([a, b]) => a === id ? b : a);
  if (doorsHere.length) bits.push(`its door${doorsHere.length === 1 ? '' : 's'} to ${doorsHere.join(', ')}`);
  const signs = ((cur && id === cur.id ? cur.grid.map(l => l.join('')) : room.map || []).join('').match(/S/g) || []).length;
  if (signs) bits.push(`${signs} sign${signs === 1 ? '' : 's'}`);
  if (Array.isArray(room.traps) && room.traps.length) bits.push(`${room.traps.length} trap machine${room.traps.length === 1 ? '' : 's'}`);
  const pics = ((data.scenery[id] && data.scenery[id].items) || []).length;
  if (pics) bits.push(`${pics} picture${pics === 1 ? '' : 's'}`);
  if (room.boss) bits.push(`its boss fight (${bossLabel(room.boss)})`);
  if (!(await confirmAction({ title: `Delete ${id} (${room.name})?`, message: `${bits.length ? `${bits.join(', ')} go too.\n\n` : ''}This cannot be undone with Ctrl+Z. The History button (per-save copies, in this browser) is the way back.`, confirmLabel: 'Delete room', cancelLabel: 'Keep it', danger: true }))) return;
  const w = worldOfId(id);
  deleteRoomData(data, id); // the room, its art layers and doors together (E4-11)
  delete open[id];
  roomHist.forget(id);
  capNotified.delete(id);
  savedNew.delete(id);
  deletedCustomIds.add(id);
  const clearedRefs = roomHist.forgetReferencing(id);
  setDirty(true);
  const m = editorMaps().find(x => x.id === w);
  openRoom(m ? m.start : shippedIds()[0]);
  toast(`${id} deleted. The History button can bring back an earlier saved copy.${clearedRefs.length ? ` Undo history was also cleared in ${clearedRefs.join(', ')} so ${id} cannot come back through it.` : ''}`, 6500);
}
async function revert(id) {
  if (!(await confirmAction({ title: `Throw away your changes to ${id}?`, message: 'It goes back to the shipped map when you save.', confirmLabel: 'Throw away changes', cancelLabel: 'Keep my changes', danger: true }))) return;
  delete data.overrides[id]; delete open[id];
  roomHist.forget(id);
  openRoom(id);
  setDirty(true);
  refreshUi();
  toast(dirty ? 'Reverted. Save to apply.' : 'Reverted to the shipped map.');
}

// --- save, validate, play-test, files ------------------------------------------------------------
const mine = () => { tidyScenery(); return { rooms: data.rooms, overrides: data.overrides, doors: data.doors, scenery: data.scenery }; };
function showResult(r, okText) {
  const box = $('#msg');
  const row = (cls, text, line) => {
    const p = parseProblem(line);
    const go = p && p.room && (p.picture || p.col != null);
    return h('div', { class: cls, title: go ? 'Show it' : '', onclick: () => { if (go) gotoProblem(p); } }, text);
  };
  // Warnings never refuse a save, but sharing refuses them: list them under a good result too.
  const warnings = (r.warnings || []).slice(0, 40).map(line => row('warn', `Warning: ${line}`, line));
  if (r.ok) { box.replaceChildren(h('span', { class: 'ok' }, okText), ...warnings); return; }
  box.replaceChildren(...(r.errors || ['failed']).slice(0, 40).map(line => row('err', line, line)), ...warnings);
}
const warningCount = r => (r.warnings || []).length;
const toFix = n => `${n} warning${n === 1 ? '' : 's'} to fix before you share it`;
function focusTile(c, r) {
  const rr = $('#stage').getBoundingClientRect();
  view.zoom = Math.max(view.zoom, 2);
  view.x = rr.width / 2 - (c + .5) * T * view.zoom; view.y = rr.height / 2 - (r + .5) * T * view.zoom;
  flash = { c, r, until: performance.now() + 2500 }; draw();
}
// A problem clicked in the live panel or the Checks list: open its room and show the thing. A
// picture's position is in room pixels, so it is selected and framed, never read as a tile.
function gotoProblem(p) {
  if (p.room && p.room !== cur.id && roomExists(p.room)) openRoom(p.room);
  if (!p.room || p.room !== cur.id) return;
  if (p.picture) showPicture(p.picture);
  else if (p.col != null) focusTile(p.col, p.row);
}
function showPicture({ index, x, y }) {
  const list = items();
  // The warning can be a second old: go by where the picture was said to be, then by number.
  const at = it => !!it && it.x === x && it.y === y;
  const i = x === null || at(list[index]) ? index : list.findIndex(at);
  if (!list[i]) return toast('That picture has moved or is gone. The checks run again in a moment.');
  if (mode !== 'art') setMode('art');
  const layerBox = $(`#v${String(list[i].layer)[0]?.toUpperCase()}${String(list[i].layer).slice(1)}`);
  if (layerBox) layerBox.checked = true;
  setSel(i); renderArt(); frameItem(list[i]);
}
// Where the whole-room view puts a picture: its copies in the room, or (none there) its own spot.
function itemBoxes(it, img) {
  const { w: RW, h: RH } = roomPx();
  const rects = layerRoomRects(it, img.width, img.height, RW, RH);
  return rects.length ? rects : [{ x: +it.x || 0, y: +it.y || 0, w: img.width * itemScale(it), h: img.height * itemScale(it) }];
}
// Bounds by a scalar loop (no mapped arrays, no 8192-argument spread).
function boundsOf(rects) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rects) { if (r.x < x0) x0 = r.x; if (r.y < y0) y0 = r.y; if (r.x + r.w > x1) x1 = r.x + r.w; if (r.y + r.h > y1) y1 = r.y + r.h; }
  return { x0, y0, x1, y1 };
}
// Frame one picture with at least a screen around it. One outside the room is framed together
// with the whole room, so the view never lands on empty space.
function frameItem(it) {
  const img = itemImage(it);
  if (!img) return;
  const { w: RW, h: RH } = roomPx();
  let { x0, y0, x1, y1 } = boundsOf(itemBoxes(it, img));
  const away = !itemVisibleInRoom(it, img.width, img.height, RW, RH);
  if (away) { x0 = Math.min(x0, 0); y0 = Math.min(y0, 0); x1 = Math.max(x1, RW); y1 = Math.max(y1, RH); }
  const rr = $('#stage').getBoundingClientRect(), side = away ? 340 : 40; // room for a far picture's label
  view.zoom = Math.max(0.005, Math.min(3, (rr.width - side) / Math.max(480, x1 - x0 + 64), (rr.height - 100) / Math.max(270, y1 - y0 + 64)));
  view.x = rr.width / 2 - (x0 + x1) / 2 * view.zoom; view.y = rr.height / 2 - (y0 + y1) / 2 * view.zoom;
  draw();
}
// "Bring in": the nearest spot where the game shows the whole picture (layer-fit broughtIn).
function bringIn(i) {
  const it = items()[i], img = it && itemImage(it);
  if (!img) return;
  const { w: RW, h: RH } = roomPx();
  beginHist('bring picture in');
  Object.assign(it, broughtIn(it, img.width, img.height, RW, RH));
  commitHist();
  setSel(i); setDirty(true); renderArt();
  const b = boundsOf(itemBoxes(it, img)), rr = $('#stage').getBoundingClientRect();
  if (view.x + b.x0 * view.zoom < 0 || view.y + b.y0 * view.zoom < 0 || view.x + b.x1 * view.zoom > rr.width || view.y + b.y1 * view.zoom > rr.height) frameItem(it);
  draw();
}
async function validate() {
  // V7BEGIN-5: say what the wait is and that a big room can take a while.
  $('#msg').textContent = 'Checking the room with the game\'s own rules… on a big room this can take a while — please wait.';
  const sections = mine();
  saveCalls++;
  let r;
  try { r = await saveSections(sections, { check: true, base: saver ? saver.base : null }); } finally { saveCalls--; }
  if (liveChecks) liveChecks.applyResult(r, liveChecks.fingerprint(sections));
  const okText = warningCount(r) ? `It can be saved, with ${toFix(warningCount(r))}.` : 'All checks passed. Save to put it in the game.';
  showResult(r, okText);
  // The Checks panel is below the fold in a normal window: scroll its result into view and mirror
  // the outcome in a toast so clicking Validate always answers visibly (ROOMDATA-6).
  const errors = (r.errors || []).length;
  toast(r.ok ? okText : `Checks found ${errors || 1} problem${errors === 1 ? '' : 's'} — see the Checks panel.`, 4500);
  $('#msg').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return r.ok;
}
// Save, manual or auto, in place: the editor works from its own data, so nothing goes stale
// (the play panel hot-reloads the game instead). A manual save used to reload the page "so
// the maps and doors come back from the build", which silently threw away the undo history
// (V7-rooms-1) — exactly like auto-save already was, it now keeps working in place.
const queueSave = saveQueue(); // manual + auto saves never overlap (V8-persistence-2)
async function saveNow(isAuto) {
  if (isAuto && !dirty) return true; // queued behind a save that just landed everything: nothing to send (V8-persistence-2)
  // V7BEGIN-5: a save runs the same server check; on a big map it can take a
  // while, and the words must say so instead of a bare "Saving…".
  $('#msg').textContent = isAuto
    ? 'Auto-saving… checking with the game\'s own rules — on a big map this can take a while, please wait.'
    : 'Saving… checking with the game\'s own rules — on a big map this can take a while, please wait.';
  const sections = mine();
  const sentSnapshot = roomSnapshot(); // what this save actually contains; edits during the request stay unsaved
  const sentMark = roomSaves.sent(sentSnapshot);
  saveCalls++;
  let r;
  try { r = await saveRoomsEditor(saver); } finally { saveCalls--; }
  if (liveChecks) liveChecks.applyResult(r, liveChecks.fingerprint(sections));
  etrack('save', { auto: !!isAuto, ok: !!r.ok, errors: (r.errors || []).length, first: r.ok ? undefined : String((r.errors || [])[0] || '').slice(0, 120) });
  let okText = isAuto ? `Auto-saved into the game at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : 'Saved into the game.';
  if (warningCount(r)) okText += ` It has ${toFix(warningCount(r))}:`;
  showResult(r, r.ok && r.conflictText ? `${okText}\n${r.conflictText}` : okText);
  if (r.ok) {
    if (r.conflictText) toast(r.conflictText, 9000);
    savedSnapshot = sentSnapshot;
    roomSaves.landed(sentMark);
    setDirty(true); // now compares the current content with the snapshot that was just saved
    if (!dirty && auto) auto.absorb(); // V8-persistence-2: a clean landing absorbs the pending auto-save (Ctrl+S inside the debounce sends once)
    // While the play panel is open the editor must stay put (undo history, view, the game):
    // no page reload, and the game reloads at the same room instead (hot reload, debounced).
    // A manual save stays put too (V7-rooms-1): reloading dropped every room's undo/redo
    // history, while the auto-save path above never reloaded and nothing went stale.
    if (playPanel.isOpen()) playPanel.notifySaved();
  } else $('#state').innerHTML = '<span style="color:var(--red)">● not saved: see Checks</span>';
  return r.ok;
}
// Manual and auto saves share one queue (V8-persistence-2): never two flights at once.
function save(isAuto) { return queueSave(() => saveNow(isAuto)); }
// Play here: the game in a panel over the canvas (editor/rooms/play-inside.js). It saves first
// (in place, so this page, its undo history and the view survive); a failed save shows its
// problems under Checks and nothing opens. P again (or the Play button) refocuses the game.
const playPanel = createPlayPanel({
  container: $('#stage'),
  getRoom: () => cur && cur.id,
  getFrom: () => $('#from').value,
  isDirty: () => dirty,
  saveNow: () => save(true),
  returnFocus: () => { try { $('#play').focus(); } catch { /* gone */ } },
  // V2-beginner-9: "Play it" ticks only when the game really rendered its first frame in
  // this room (the game's { jump: 'playing' } signal), never merely because the panel opened.
  onPlaying: room => { if (room) { markPlayed(room); guideSoon(); } },
});
async function playHere() {
  etrack('playtest', { from: $('#from').value, inside: true });
  await playPanel.open();
}
// Shift+P: the old new-tab play-test (the tab opens at once, then waits for the save). The
// tab posts the same first-frame signal to its opener (js/main.js), which is what ticks
// "Play it" for the tab path too — an opened-but-black tab no longer counts as played.
async function playtestTab() {
  const from = $('#from').value;
  const room = cur && cur.id;
  etrack('playtest', { from, tab: true });
  const ok = await openPlay(playPanel.tabUrl(), dirty ? () => save() : null);
  if (!ok) { toast('Fix the problems first (see Checks).'); return; }
  if (!room) return;
  const onMsg = e => {
    if (e.origin !== location.origin || !e.data || e.data.jump !== 'playing' || e.data.room !== room) return;
    cleanup(); markPlayed(room); guideSoon();
  };
  const cleanup = () => { removeEventListener('message', onMsg); clearTimeout(timer); };
  const timer = setTimeout(cleanup, 90000);
  addEventListener('message', onMsg);
}
async function exportJson() {
  download('jump-editor-data.json', JSON.stringify({ ...(await loadData()), ...mine() }, null, 1));
}
async function importJson() {
  const text = await pickFile('.json,application/json');
  if (!text) return toast('No file picked — nothing changed.', 3500);
  // Shared-map wrappers are unwrapped and every shape is validated (editor/shared/share.js):
  // a file that is not editor work — or holds nothing at all — is refused here with a plain
  // message, so "Replace" can never autosave your rooms away on the word of a miscounted file.
  // The shipped rooms are known here, so doors/overrides/art layers naming rooms that are
  // neither shipped nor in the file are refused at this gate — before Replace can swap any
  // in-memory rooms (E3-11).
  const parsed = parseShareFile(text, { importing: true, shippedRooms: shippedIds(), knownRooms: allIds(), knownSprites: Object.keys(data.sprites || {}), knownBlocks: Object.keys(data.blocks || {}), knownFoes: Object.keys(data.foes || {}), knownWorldStarts: Object.values(data.rooms || {}).filter(r => r && r.start === true && typeof r.world === 'string' && r.world !== 'main').map(r => r.world) });
  if (!parsed.ok) return toast(parsed.errors.join('\n'), 6000);
  const d = parsed.data;
  const dlg = $('#dlg'), close = () => dlg.close();
  const n = k => Object.keys(d[k] || {}).length;
  // Replace keeps your drawings/enemies/blocks (E7-6): if the file's rooms need its own,
  // the preview says so now and Replace is not offered, instead of leaving an unsaveable
  // state (or your enemy under their tile) after the swap.
  const replaceErrs = roomReplacementErrors(data, d, { shippedRooms: shippedIds() });
  const unfinished = unfinishedNote(parsed.warnings);
  dlg.replaceChildren(h('h3', { 'data-icon': 'upload' }, 'Import editor work'),
    h('p', { class: 'hint', style: 'max-width:520px' }, `In the file: ${n('rooms')} new rooms, ${n('overrides')} changed rooms, ${(d.doors || []).length} doors, ${n('sprites')} drawings, ${n('foes')} enemies, ${n('blocks')} blocks, art layers in ${n('scenery')} rooms.`),
    ...(unfinished ? [h('p', { class: 'msg', style: 'max-width:520px' }, h('span', { class: 'warn' }, unfinished))] : []),
    ...(replaceErrs.length ? [h('p', { class: 'err', style: 'max-width:520px' }, `Replace is not available for this file yet:\n${replaceErrs.join('\n')}`)] : []),
    h('div', { class: 'list' },
      h('button', { class: 'primary', 'data-icon': 'plus', onclick: () => { close(); addWork(d); } }, 'Add it to my work (a friend\'s my-work.json or export): nothing of mine is lost'),
      h('button', { 'data-icon': 'swap', ...(replaceErrs.length ? { disabled: true } : {}), onclick: () => { close(); replaceWork(d); } }, 'Replace my rooms, doors and art layers with the file\'s')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: close }, 'Cancel')));
  dlg.showModal();
}
// Someone else's work on top of yours (editor/shared/merge.js), saved at once: everything or nothing.
async function addWork(d) {
  if (!(await serverUp())) return toast('Adding work saves it, so it needs the dev server (node tools/serve.mjs).', 3500);
  if (dirty && !(await save(true))) return toast('Your own changes do not pass the checks yet: fix them (see Checks), then import.', 4000);
  let mine, m, plan;
  try {
    mine = await loadData();
    let shipped = Object.keys(liveRects()).filter(id => !mine.rooms[id]);
    plan = planWorkAddition(mine, d, { shipped });
    m = plan.merged;
    if (m.conflicts.length) {
      const take = await confirmAction({ title: 'You both changed these rooms', message: `Rooms changed in both files: ${m.conflicts.join(', ')}.\n\nUse your friend's version of those rooms, or keep yours? The rest of their work is still added either way.`, confirmLabel: "Use your friend's version", cancelLabel: 'Keep mine' });
      if (take) {
        mine = await loadData();
        shipped = Object.keys(liveRects()).filter(id => !mine.rooms[id]);
        plan = planWorkAddition(mine, d, { shipped, takeTheirs: true });
        m = plan.merged;
      }
    }
  } catch (e) { return toast(`That file could not be added: ${e.message}. Nothing was changed.`, 6000); }
  $('#msg').textContent = 'Adding the work…';
  // Base is the snapshot the merged work was built from: anything another editor saved since
  // (during the confirm dialog, say) is merged by the server instead of overwritten (R-ART-7).
  const r = await saveWorkAddition(plan);
  etrack('import', { how: 'add', ok: !!r.ok, conflicts: m.conflicts.length, notes: m.notes.length });
  const kept = m.conflicts.length ? `Rooms you both changed: ${m.conflicts.join(', ')}.` : '';
  const conflicts = r.ok && r.conflicts && r.conflicts.length ? conflictText(r.conflicts) : '';
  showResult(r, ['Added and saved.', kept, ...m.notes, conflicts].filter(Boolean).join('\n'));
  if (!r.ok) return toast('Nothing was added: the combined work does not pass the checks (see Checks).', 5000);
  toast('Added. Reloading…');
  setTimeout(() => location.reload(), 1800);
}
async function replaceWork(d) {
  // Re-checked here as well as at the preview (E7-6): never swap in rooms that need the
  // file's own drawings/enemies/blocks, which Replace does not import.
  const errs = roomReplacementErrors(data, d, { shippedRooms: shippedIds() });
  if (errs.length) return toast(`Replace is not available for this file yet:\n${errs.join('\n')}`, 6000);
  // Say plainly what goes: anything of yours in these sections that the file does not have is removed.
  const n = k => Object.keys(d[k] || {}).length;
  if (!(await confirmAction({ title: 'Replace your rooms, room edits, doors and art layers with the file\'s?', message: `The file has ${n('rooms')} new rooms, ${n('overrides')} changed rooms, ${(d.doors || []).length} doors and art layers in ${n('scenery')} rooms. Anything of yours in those sections that is not in the file will be removed (the autosave then saves this). Drawings, enemies and blocks are imported in the Art editor.`, confirmLabel: 'Replace my work', cancelLabel: 'Keep mine', danger: true }))) return;
  etrack('import', { how: 'replace' });
  for (const id of Object.keys(data.rooms)) deletedCustomIds.add(id); // replaced-away customs must not linger as "shipped"
  data.rooms = d.rooms || {}; data.overrides = d.overrides || {}; data.doors = d.doors || []; data.scenery = d.scenery || {};
  for (const k of Object.keys(open)) delete open[k];
  roomHist.clear();
  setDirty(true);
  writeDraft(); // the replaced work is the draft now, not the pre-replace one
  openRoom(roomExists(cur.id) ? cur.id : shippedIds()[0]);
  toast('Imported. Validate, then Save.');
}
function help() {
  const rows = [['Left drag', 'paint with the brush'], ['Right drag', 'erase (air)'], ['Alt + click', 'pick the tile under the cursor'], ['Wheel', 'zoom'], ['Space + drag, middle drag', 'pan'],
    ['B S R O L F I H', 'pencil, select, filled rect, box, line, bucket, pick, pan'], ['1-7, E', 'rock, plank, crumble, cracked, anchor, spikes, slag; E = air (a number one of your enemies has picks your enemy)'], ['G, 0, + -', 'grid, fit, zoom'], ['J', 'jump guide on/off: hover a floor tile to see the jumps from there'],
    ['Ctrl+Z / Ctrl+Y', 'undo / redo'], ['Ctrl+S', 'save'], ['Ctrl+O', 'browse rooms as pictures'], ['Ctrl+F', 'search or do anything: new map, new room, save, a room, a brush'], ['P', 'play this room here in the editor (saves first; also works after using a dropdown)'], ['Shift+P', 'play this room in a new tab'], ['Esc Esc', 'in the game: back to editing (or use the panel button)'], ['D', 'play data on/off'], ['Tab', 'Tiles / Art layers'],
    ['Doors: drag a gold door', 'move it along its wall (snaps to tiles) — with a paint tool, drag its gold wall tile; painting the tile just inside the door paints that tile'], ['Doors: drag its ends', 'make it wider or narrower'], ['Doors: click a shared wall', 'add a door to the room on the other side'], ['Delete (door selected)', 'remove the selected door (or click its ×)'],
    ['World map', 'drag a new room to move it; drag its right or bottom edge to resize (1-6 screens); drag empty space to pan, wheel to zoom, Fit map resets'],
    ['S drag', 'select a rectangle of tiles (gold marching ants)'], ['Shift + drag', 'add another selected area; Copy/Cut/Delete then act on all of them'], ['Ctrl+C / Ctrl+X', 'copy / cut the selection'], ['Ctrl+V', 'paste: the piece follows the mouse, click to drop it'], ['H / V while pasting', 'flip the piece sideways / up and down'], ['Delete', 'clear the selection to air (or remove a selected door)'], ['Esc', 'drop the selection, cancel a paste, or cancel a drag in progress'], ['Pieces panel', 'Save as piece… keeps a favourite rectangle; click a piece to paste it (saved in this browser; Export / Import pieces share them as a file)'],
    ['Art: Ctrl+C / Ctrl+V', 'copy lights or pictures between rooms'], ['Art: click', 'select a picture, or place the picked drawing on top of what is there'], ['Art: Shift+click / tick boxes', 'select several pictures; drag, arrows, Delete and Ctrl+D then act on them all'], ['Lock sky/back/front', 'a locked layer\u2019s pictures cannot be dragged on the canvas (the list below still selects them)'], ['Lock doors', 'gold doors cannot be dragged or added while this is on (Tiles mode)'], ['Art: drag', 'move (Shift: in steps of 8)'], ['Art: arrows', 'nudge 1 pixel (Shift: 8)'], ['Art: Delete, Ctrl+D', 'remove, duplicate'], ['Art: [ ]', 'send back / bring forward']];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Room editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:520px' }, 'Rooms are made of screens of 30 x 17 tiles. The hero is about one tile big (8 x 14 pixels); a jump rises about 3 tiles and a double jump about 5; a running jump clears a gap of about 4. Keep a rock border round the room: only doors may open it. Maps: the picker over the world map switches between the game\'s own map and your separate maps; + New map… starts one from a single room where the player wakes at P with the sword only, and New room then adds rooms to that map. Your maps are played from the title screen (Your maps), each with its own save. Save runs the game\'s own map checks; if one fails nothing is changed and the problem is listed under Checks (click it to see it). Art layers: pictures on the Sky layer sit behind the room\'s walls, Back in front of the walls but behind the player, Front over everything. Depth sets how far away a picture is: 0 never moves on the screen (a moon), 0.2 is far away, 1 moves with the room, more than 1 is close to the camera. The dashed box is the screen with the camera in the middle of the room: the editor shows every picture as it looks from there. Everything you make is stored in js/works/custom-data.js; Export JSON gives you the same data as a file.'),
    h('div', { class: 'row' }, h('button', { onclick: () => { dlg.close(); startTour(); } }, 'Tour'), h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

// --- art layers mode -------------------------------------------------------------------------
// Pictures are stored in room pixels: the position each one has on screen with the camera in the
// middle of the room (js/works/custom/art.js). The editor draws them all at those positions.
let sel = -1, artPick = null, effectPick = null, gameArt = null;
let itemClipboard = null;
let itemClipboardList = null; // several pictures copied at once (RUX-12)
// Several pictures can be selected at once (Shift+click, or the tick boxes in the list):
// `sel` stays the main one for the inspector, `selSet` holds them all.
const selSet = new Set();
const selList = () => [...selSet].sort((a, b) => a - b);
function setSel(i, { additive = false } = {}) {
  if (i < 0) { sel = -1; selSet.clear(); return; }
  if (additive) {
    if (selSet.has(i)) selSet.delete(i); else selSet.add(i);
    sel = selSet.has(i) ? i : (selSet.size ? Math.max(...selSet) : -1);
    if (sel >= 0 && selSet.has(sel)) { /* the main one is selected */ }
  } else { selSet.clear(); selSet.add(i); sel = i; }
}
function pruneSel() {
  const n = items().length;
  for (const i of [...selSet]) if (i < 0 || i >= n) selSet.delete(i);
  if (sel < 0 || sel >= n || !selSet.has(sel)) sel = selSet.size ? Math.max(...selSet) : -1;
  if (sel >= 0) selSet.add(sel);
}
// Layer locks (RUX-12): a locked sky/back/front layer's pictures cannot be dragged on the
// canvas (the list still selects them for looking), and locked doors cannot be dragged or
// added. Remembered in this browser with the other view settings.
const LOCK_KEY = 'jump-editor:layer-locks';
const layerLocks = (() => {
  const d = { sky: false, back: false, front: false, doors: false };
  try { return { ...d, ...JSON.parse(localStorage.getItem(LOCK_KEY) || '{}') }; } catch { return d; }
})();
function saveLocks() { try { localStorage.setItem(LOCK_KEY, JSON.stringify(layerLocks)); } catch { /* private window */ } }
const LAYERS = ['sky', 'back', 'front'];
const LAYER_NAME = { sky: 'Sky', back: 'Back', front: 'Front' };
const DEPTHS = DEPTH_CHOICES.map(c => [c.value, `${c.label} — ${c.sub}`]); // named depths, plain first (words.js)
const defaultDepth = layer => layer === 'sky' ? 0.2 : 1;
const items = () => (data.scenery[cur.id] && data.scenery[cur.id].items) || [];
const roomPx = () => ({ w: cur.w * T, h: cur.h * T });

function setMode(m) {
  if (m !== mode) etrack('mode', { to: m });
  mode = m;
  $('#mTiles').classList.toggle('on', m === 'tiles'); $('#mArt').classList.toggle('on', m === 'art');
  // Tiles-only and Art-only parts of the page carry data-mode (index.html).
  for (const el of document.querySelectorAll('[data-mode]')) el.hidden = el.dataset.mode !== m;
  location.hash = `room=${cur.id}${m === 'art' ? '&mode=art' : ''}`;
  if (m === 'art') cp.cancelPaste(); // pasting is a Tiles-mode thing; the clipboard is kept
  if (m !== 'art' && gameCam) { gameCam = false; $('#gameCam')?.classList.remove('on'); }
  drag = null; doorDrag = null; doorGhostAdd = null; if (m !== 'art' && cutting) setCutting(false); renderArt(); draw();
}
function pickEffect(key) {
  effectPick = effectPick === key ? null : key;
  if (effectPick) { artPick = null; setCutting(false); }
  renderArt(); draw();
}

// The room as the game paints it (its baked sky, back wall and terrain), for placing pictures
// around the shipped art. Built on demand; null when the room has no art module. bakeRoomArt
// paints any room (used for the district previews in New room); bakeGameArt is the current room.
let ART_MODS = null, artModsPromise = null;
function loadArtMods() {
  if (ART_MODS) return Promise.resolve(ART_MODS);
  if (!artModsPromise) artModsPromise = (async () => {
    try {
      const [rooms, world, grid, env, custom] = await Promise.all([import('../../js/works/art/rooms/index.js'), import('../../js/works/art/astra/world.js'), import('../../js/works/art/grid.js'), import('../../js/env/env.js'), import('../../js/works/custom/custom.js')]);
      custom.CUSTOM.scenery = {}; // the game's copy of the art layers stays out of the preview
      ART_MODS = { ROOM_ART: rooms.ROOM_ART, room: world.room, richGrid: grid.richGrid, opts: { ...env.ENV_OPTS }, bridgeX: world.BRIDGE_X, bridgeY: world.BRIDGE_Y };
    } catch (e) { console.warn('room art preview', e); ART_MODS = { failed: e }; }
    return ART_MODS;
  })();
  return artModsPromise;
}
async function bakeRoomArt(id, gridRows, cols, rows) {
  await loadArtMods();
  if (!ART_MODS || ART_MODS.failed) return null;
  const w = cols * T, hh = rows * T;
  const scene = ART_MODS.ROOM_ART[id] || ART_MODS.room(() => {});
  const level = { glyph: gridRows, cols, rows, width: w, height: hh, def: { id }, kind: null };
  const mid = roomMid(w, hh);
  const f = { id, level, grid: ART_MODS.richGrid(level, gridRows), opts: ART_MODS.opts, view: { w: 480, h: 270 }, cam: { x: mid.x, y: mid.y }, t: 0, world: { t: 0 }, noHud: true };
  try {
    const st = scene.bake ? scene.bake(f) : null;
    const out = { id, version: gridRows.map(l => l.join('')).join(''), far: null, wall: null, terrain: null, mid };
    if (st && st.wall && !st.far && st.farPaint) st.far = st.farPaint(); // opaque-wall rooms skip the far plate in game (R5-4); the preview still wants it
    if (st && st.far && st.wall) {
      out.far = { img: st.far, x: Math.round(mid.x * (1 - st.k)), y: Math.round(mid.y * (1 - st.k)), k: st.k };
      const wall = document.createElement('canvas'); wall.width = w; wall.height = hh;
      const wg = wall.getContext('2d'); wg.drawImage(st.wall, st.span ? ART_MODS.bridgeX : 0, 0); if (st.span) wg.drawImage(st.span, 0, ART_MODS.bridgeY);
      out.wall = wall;
    } else {
      // Not a plain room scene (B6): its whole backdrop, one screen at a time.
      const all = document.createElement('canvas'); all.width = w; all.height = hh;
      const ag = all.getContext('2d'), scr = document.createElement('canvas'); scr.width = 480; scr.height = 270;
      const sg = scr.getContext('2d');
      for (let y = 0; y < hh; y += 270) for (let x = 0; x < w; x += 480) {
        sg.clearRect(0, 0, 480, 270); f.cam = { x: Math.min(x, Math.max(0, w - 480)), y: Math.min(y, Math.max(0, hh - 270)) };
        scene.back(sg, f, st); ag.drawImage(scr, f.cam.x, f.cam.y);
      }
      out.wall = all;
    }
    out.terrain = scene.terrain(f, st);
    out.grid = f.grid;
    return out;
  } catch (e) { console.warn('room art preview', e); return null; }
}
const bakeGameArt = () => bakeRoomArt(cur.id, cur.grid, cur.w, cur.h);
let baking = false;
function ensureGameArt() {
  const v = cur.grid.map(l => l.join('')).join('');
  if (baking || (gameArt && gameArt.id === cur.id && gameArt.version === v)) return;
  baking = true;
  bakeGameArt().then(a => { baking = false; gameArt = a || { id: cur.id, version: v, none: true }; draw(); });
}

// BGL-5 (wave 4): a borrowed back wall's plate, baked at its own room's native size exactly as
// the game bakes it (bakeRoomArt composites wall+span). B6 is not offered: its backdrop is
// painted screens, not a wall plate, and the game painter has no wall to borrow from it.
// Returns the canvas once baked (null while baking, or when the room has no wall), matching
// the game-art pop-in above.
const likeWallCache = new Map();
function likeWallCanvas(id) {
  if (!id || id === 'B6' || !BUILT.MAPS[id]) return null;
  const rows = BUILT.MAPS[id], cols = rows[0].length, rowsN = rows.length;
  const key = `${id}|${cols}x${rowsN}`;
  if (likeWallCache.has(key)) return likeWallCache.get(key);
  if (likeWallCache.size >= 4) likeWallCache.delete(likeWallCache.keys().next().value);
  likeWallCache.set(key, null);
  bakeRoomArt(id, rows.map(r => [...r]), cols, rowsN).then(ga => { likeWallCache.set(key, ga && ga.wall ? ga.wall : null); draw(); });
  return null;
}
const likeWallFitOf = sc => (FIT_MODES.includes(sc.likeWallFit) ? sc.likeWallFit : 'stretch');
function drawLikeWallRoom(g, sc, W, H) {
  if (!sc.likeWall || sc.hideWall) return false;
  const img = likeWallCanvas(sc.likeWall);
  if (!img) return false;
  for (const r of layerRoomRects({ fit: likeWallFitOf(sc), layer: 'back', x: 0, y: 0, depth: 1, scale: 1 }, img.width, img.height, W, H))
    g.drawImage(img, r.x, r.y, r.w, r.h);
  return true;
}
function drawLikeWallScreen(g, sc, cam, W, H) {
  if (!sc.likeWall || sc.hideWall) return false;
  const img = likeWallCanvas(sc.likeWall);
  if (!img) return false;
  for (const r of layerScreenRects({ fit: likeWallFitOf(sc), layer: 'back', x: 0, y: 0, depth: 1, scale: 1 }, img.width, img.height, W, H, cam))
    g.drawImage(img, r.x, r.y, r.w, r.h);
  return true;
}

function drawItemAt(g, it, ghost) {
  const img = itemImage(it);
  if (!img) return;
  const { w: RW, h: RH } = roomPx();
  g.save();
  g.globalAlpha = (Number.isFinite(it.alpha) ? it.alpha : 1) * (ghost ? .35 : 1);
  // The shared fit geometry (js/works/view/layer-fit.js): the same rects the game draws.
  for (const r of layerRoomRects(it, img.width, img.height, RW, RH)) {
    if (it.flip) { g.save(); g.translate(r.x + r.w, r.y); g.scale(-1, 1); g.drawImage(img, 0, 0, r.w, r.h); g.restore(); }
    else g.drawImage(img, r.x, r.y, r.w, r.h);
  }
  g.restore();
}
// The item's rects in screen space at camera `cam`, for the game-camera preview: drawn with
// the runtime's own placement maths, so depth/repeat/fit look exactly as they will in play.
function drawItemOnScreen(g, it, cam) {
  const img = itemImage(it);
  if (!img) return;
  const { w: RW, h: RH } = roomPx();
  g.save();
  g.globalAlpha = Number.isFinite(it.alpha) ? it.alpha : 1;
  const rects = layerScreenRects(it, img.width, img.height, RW, RH, cam);
  // Offscreen identity canvas: the runtime's pattern fill applies here exactly (alpha 1 only).
  const opaque = !Number.isFinite(it.alpha) || it.alpha === 1;
  if (!(opaque && drawPatternGrid(g, img, rects, !!it.flip))) {
    for (const r of rects) {
      if (it.flip) { g.save(); g.translate(r.x + r.w, r.y); g.scale(-1, 1); g.drawImage(img, 0, 0, r.w, r.h); g.restore(); }
      else g.drawImage(img, r.x, r.y, r.w, r.h);
    }
  }
  g.restore();
}
// The cached intake-light / edge-shadow plate for the current room art (built once per room).
function gameLightPlate(ga, w, hh) {
  if (!ga.light) {
    ga.light = h('canvas', { width: w, height: hh });
    const p = pen(ga.light.getContext('2d'));
    if (intakeLights[cur.id]) paintIntakeLight(p, { id: cur.id, grid: ga.grid });
    else paintEdgeShadows(p, ga.grid);
  }
  return ga.light;
}
// The picture's frame right now, through the runtime's own scenery frame choice (ART-14):
// the editor preview animates exactly as the game draws it (idle run, item fps honoured).
function itemImage(it) {
  if (it.effect) return effectCanvas(it);
  const spr = data.sprites[it.art];
  return artCanvas(it.art, spr ? sceneryFrameIndex(spr, performance.now() / 1000, it.fps) : 0);
}
function artAnimated() {
  return items().some(it => !it.effect && data.sprites[it.art] && Array.isArray(data.sprites[it.art].frames) && data.sprites[it.art].frames.length > 1);
}
let artAnimT = 0;
function itemLabel(it) { return it.effect ? EFFECTS[it.effect]?.label || it.effect : it.art; }
// Draw one placed caption (placeCaption in layer-fit.js): wrapped lines inside the layout box,
// whose top-left is the layout's x/y and whose size is the largest that fits its frame.
function drawCaption(g, layout) {
  if (!layout) return;
  g.font = `${layout.fontSize}px monospace`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  layout.lines.forEach((line, i) => g.fillText(line, layout.x, layout.y + layout.fontSize * (1 + i * 1.25)));
}
// Real look (Tiles mode): the room as the game draws it (far plate, wall, scenery, terrain,
// drawn blocks), with the things the terrain does not paint (foes, items, gates, shutters,
// ladders, crumbles, boss marks) copied over from the tile layer. While the art re-bakes after
// a stroke, the changed cells show their plain tiles, so painting never looks stale.
const GAME_PAINTS = new Set('#=XY^v<>~A');
const REAL_LOOK_KEY = 'jump-editor:real-look';
function drawRealLook(g) {
  ensureGameArt();
  const ga = gameArt && gameArt.id === cur.id && !gameArt.none ? gameArt : null;
  if (!ga) { g.drawImage(layer, 0, 0); return; }
  const { w, h: hh } = roomPx(), sc = data.scenery[cur.id] || {};
  g.save(); g.beginPath(); g.rect(0, 0, w, hh); g.clip();
  g.fillStyle = '#0b0d1e'; g.fillRect(0, 0, w, hh);
  if (ga.far && !sc.hideSky) g.drawImage(ga.far.img, ga.far.x, ga.far.y);
  const list = items(), lay = l => { for (const it of list) if (it.layer === l) drawItemAt(g, it); };
  lay('sky');
  if (!drawLikeWallRoom(g, sc, w, hh) && ga.wall && !sc.hideWall) g.drawImage(ga.wall, 0, 0);
  lay('back');
  if (ga.terrain) g.drawImage(ga.terrain, 0, 0);
  for (const [k, n] of Object.entries(sc.tiles || {})) { const b = data.blocks[n], img = b && artCanvas(b.art), [c, r] = k.split(',').map(Number); if (img && cur.grid[r] && cur.grid[r][c] === b.base) g.drawImage(img, c * T, r * T, T, T); }
  g.globalAlpha = .55; lay('front'); g.globalAlpha = 1;
  const v = ga.version, same = v.length === cur.w * cur.h;
  for (let r = 0; r < cur.h; r++) {
    const row = cur.grid[r];
    for (let c = 0; c < cur.w; c++) {
      const ch = row[c], stale = !same || v[r * cur.w + c] !== ch;
      if (!stale && (ch === '.' || GAME_PAINTS.has(ch))) continue;
      if (stale) { g.fillStyle = '#14121f'; g.fillRect(c * T, r * T, T, T); }
      g.drawImage(layer, c * T, r * T, T, T, c * T, r * T, T, T);
    }
  }
  g.restore();
}
let previewPoint;
function drawArt(g) {
  const { w, h: hh } = roomPx(), sc = data.scenery[cur.id] || {}, show = id => $(`#${id}`).checked;
  if (show('vGame')) ensureGameArt();
  const ga = show('vGame') && gameArt && gameArt.id === cur.id && !gameArt.none ? gameArt : null;
  g.save(); g.beginPath(); g.rect(0, 0, w, hh); g.clip();
  // sky
  if (sc.hideSky) {
    // A bogus saved stop throws in addColorStop (E3-2): fall back to hex colours first.
    const okC = isHexColour;
    const [topRaw, bottomRaw] = Array.isArray(sc.sky) ? sc.sky : [];
    const top = okC(topRaw) ? topRaw : '#0b0d1e', bottom = okC(bottomRaw) ? bottomRaw : top;
    const grad = g.createLinearGradient && g.createLinearGradient(0, 0, 0, hh);
    if (grad && grad.addColorStop) { grad.addColorStop(0, top); grad.addColorStop(1, bottom); g.fillStyle = grad; }
    else g.fillStyle = top;
    g.fillRect(0, 0, w, hh);
  } else if (ga && ga.far) {
    g.fillStyle = '#0b0d1e'; g.fillRect(0, 0, w, hh); g.drawImage(ga.far.img, ga.far.x, ga.far.y);
    // BGL-3: outside the far plate's centred rect the whole-room composite used to show fake
    // near-black bands that no game camera ever shows (in play the far plate moves with the
    // camera and covers the screen). Hatch the uncovered strips and say so, instead of
    // painting them as if they were the room's colours.
    const fx = ga.far.x, fy = ga.far.y, fw = ga.far.img.width, fh = ga.far.img.height;
    if (fx > 0 || fy > 0 || fx + fw < w || fy + fh < hh) {
      if (!drawArt.hatch) {
        const p = h('canvas', { width: 9, height: 9 }), pg = p.getContext('2d');
        pg.strokeStyle = '#7fb8e8'; pg.globalAlpha = .85; pg.lineWidth = 2; pg.beginPath(); pg.moveTo(-2, 9); pg.lineTo(9, -2); pg.moveTo(-1, 11); pg.lineTo(11, -1); pg.stroke();
        drawArt.hatch = pg.createPattern(p, 'repeat');
      }
      g.save(); g.fillStyle = drawArt.hatch;
      if (fx > 0) g.fillRect(0, 0, fx, hh);
      if (fx + fw < w) g.fillRect(fx + fw, 0, w - fx - fw, hh);
      if (fy > 0) g.fillRect(Math.max(0, fx), 0, Math.min(w, fx + fw) - Math.max(0, fx), fy);
      if (fy + fh < hh) g.fillRect(Math.max(0, fx), fy + fh, Math.min(w, fx + fw) - Math.max(0, fx), hh - fy - fh);
      g.restore();
    }
  }
  else { g.fillStyle = '#14121f'; g.fillRect(0, 0, w, hh); }
  const list = items();
  // Pictures the game does not show where this view would put them are drawn apart, below.
  const ghost = new Map();
  for (const it of list) {
    const img = itemImage(it);
    if (!img) continue;
    const lost = itemLost(it, img.width, img.height, w, hh);
    if (lost || !itemVisibleInRoom(it, img.width, img.height, w, hh)) ghost.set(it, { img, lost });
  }
  const drawLayer = layer => list.forEach(it => it.layer === layer && !ghost.has(it) && drawItemAt(g, it, layerLocks[layer]));
  if (show('vSky')) drawLayer('sky');
  if (!(ga && drawLikeWallRoom(g, sc, w, hh)) && ga && ga.wall && !sc.hideWall) g.drawImage(ga.wall, 0, 0);
  if (ga && (intakeLights[cur.id] ? !sc.hideWall && !sc.hideSky : sc.edgeShadows)) g.drawImage(gameLightPlate(ga, w, hh), 0, 0);
  if (show('vBack')) drawLayer('back');
  // BGL-9: the placement ghost follows the layer select (lights used to preview/land on Back
  // whatever layer was picked).
  if (effectPick && hover && previewPoint && !drag && show(`v${$('#newLayer').value[0].toUpperCase()}${$('#newLayer').value.slice(1)}`)) {
    const img = effectCanvas({ effect: effectPick });
    const [x, y] = roomXY(...previewPoint);
    g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
  }
  if (ga && ga.terrain) g.drawImage(ga.terrain, 0, 0);
  // drawn blocks (the game paints them over its terrain)
  if (ga) for (const [k, n] of Object.entries(sc.tiles || {})) { const b = data.blocks[n], img = b && artCanvas(b.art), [c, r] = k.split(',').map(Number); if (img && cur.grid[r] && cur.grid[r][c] === b.base) g.drawImage(img, c * T, r * T, T, T); }
  if (!ga || show('vTiles')) { g.globalAlpha = ga ? .5 : .55; g.drawImage(layer, 0, 0); g.globalAlpha = 1; }
  if (show('vFront')) drawLayer('front');
  g.restore();
  // locked cells, screens, the middle view, the selection
  g.fillStyle = '#000000a0';
  for (let r = 0; r < cur.h; r += CH) for (let c = 0; c < cur.w; c += CW) if (!inCells(c, r)) g.fillRect(c * T, r * T, CW * T, CH * T);
  const z = view.zoom * devicePixelRatio, px = 1 / z;
  g.lineWidth = px;
  g.strokeStyle = '#f2c46d30'; g.setLineDash([6 * px, 4 * px]); g.beginPath();
  for (let c = 0; c <= cur.w; c += CW) { g.moveTo(c * T, 0); g.lineTo(c * T, hh); }
  for (let r = 0; r <= cur.h; r += CH) { g.moveTo(0, r * T); g.lineTo(w, r * T); }
  g.stroke();
  // Captions (V7-backdrops-1): every one is placed by placeCaption, so its box lies inside its
  // frame and inside the visible canvas and never on top of a caption placed before it. At a
  // fitted zoom the fixed-size words used to spill past the right-hand border (the middle
  // screen's frame is ~130 stage px wide there, the words ~245px); now they wrap inside.
  const visL = -view.x / view.zoom, visT = -view.y / view.zoom;
  const visR = visL + cv.width / (devicePixelRatio * view.zoom), visB = visT + cv.height / (devicePixelRatio * view.zoom);
  const canvasRect = { x: visL, y: visT, w: visR - visL, h: visB - visT };
  const placed = [];
  const captionMeasure = (t, s) => { g.font = `${s}px monospace`; return g.measureText(t).width; };
  const caption = (text, opts) => { const l = placeCaption(text, { canvas: canvasRect, measure: captionMeasure, occupied: placed, ...opts }); if (l) placed.push(l); return l; };
  if (w > 480 || hh > 272) {
    const m = roomMid(w, hh);
    g.strokeStyle = '#7fb8e8a0'; g.lineWidth = 2 * px; g.strokeRect(m.x, m.y, 480, 270);
    g.fillStyle = '#7fb8e8';
    drawCaption(g, caption('the screen, camera in the middle', { frame: { x: m.x, y: m.y, w: 480, h: 270 }, baseSize: 12 * px, pad: 4 * px, corner: 'tl', minSize: 6 * px }));
  }
  if (ga && ga.far) {
    g.fillStyle = '#7fb8e8';
    drawCaption(g, caption('hatched = the game sky fills this at every camera', { frame: { x: 0, y: 0, w, h: hh }, baseSize: 11 * px, pad: 6 * px, corner: 'bl', minSize: 6 * px }));
  }
  g.setLineDash([]);
  // Ghosts: pictures the game never shows (red), or shows only in passing from outside the room.
  // A sliver that still reaches the screen says so, and every label is kept on the canvas: a
  // picture parked outside the room (its label with it) used to be labelled off the left edge.
  for (const [it, { img, lost }] of ghost) {
    if (!show(`v${it.layer === 'sky' ? 'Sky' : it.layer === 'front' ? 'Front' : 'Back'}`)) continue;
    const rects = itemBoxes(it, img), b = boundsOf(rects);
    g.save(); g.globalAlpha = .4;
    for (const r of rects) g.drawImage(img, r.x, r.y, r.w, r.h);
    g.restore();
    g.strokeStyle = g.fillStyle = lost ? '#ff6b52' : '#f2c46d'; g.lineWidth = 2 * px; g.setLineDash([4 * px, 3 * px]);
    g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.setLineDash([]);
    const label = lost && itemShownPx(it, img.width, img.height, w, hh) > 0 ? 'only a sliver shows' : lost === 'unseen' ? 'never on screen' : lost ? 'outside the room' : 'outside: seen in passing';
    drawCaption(g, caption(label, { frame: canvasRect, baseSize: 11 * px, pad: 4 * px, at: { x: b.x0, y: b.y0 - 4 * px - 11 * px * 1.25 }, minSize: 6 * px }));
  }
  // Where the screen passes at the selected picture's depth (slower than the room: not the ends).
  // Its caption sits at the frame's bottom right: at that line's left end it
  // landed on the hatched caption (V6-backdrops-4), and at the top it would land on the
  // middle-screen caption instead. The far ends of the bottom line never meet.
  const picked = list[sel], pickedImg = picked && itemImage(picked);
  if (pickedImg && rawDepth(picked) < 1 && (w > 480 || hh > 272) && !['stretch', 'cover', 'tile'].includes(normalizeFit(picked))) {
    const s = seenRect(picked, w, hh);
    g.strokeStyle = g.fillStyle = '#88fffa'; g.lineWidth = px; g.setLineDash([2 * px, 4 * px]);
    g.strokeRect(s.x, s.y, s.w, s.h); g.setLineDash([]);
    const cap = 'on screen at this depth';
    drawCaption(g, caption(cap, { frame: s, baseSize: 11 * px, pad: 4 * px, corner: 'br', minSize: 6 * px }));
  }
  for (const idx of selList()) {
    const it = list[idx], img = it && itemImage(it);
    if (!img) continue;
    const b = boundsOf(itemBoxes(it, img));
    const clip = !ghost.has(it); // a ghost is outlined where it is, in or out of the room
    const bx = clip ? Math.max(0, b.x0) : b.x0, by = clip ? Math.max(0, b.y0) : b.y0;
    const bx2 = clip ? Math.min(w, b.x1) : b.x1, by2 = clip ? Math.min(hh, b.y1) : b.y1;
    g.strokeStyle = '#f2c46d'; g.lineWidth = (idx === sel ? 2 : 1) * px;
    g.strokeRect(bx, by, Math.max(0, bx2 - bx), Math.max(0, by2 - by));
  }
  if (drag && drag.cut) {
    const b = cutBox(drag);
    g.fillStyle = '#7fe8a420'; g.fillRect(b.x, b.y, b.w, b.h);
    g.strokeStyle = '#7fe8a4'; g.lineWidth = 2 * px; g.setLineDash([5 * px, 3 * px]); g.strokeRect(b.x, b.y, b.w, b.h); g.setLineDash([]);
    g.fillStyle = '#7fe8a4';
    drawCaption(g, caption(`${b.w} x ${b.h}`, { frame: b, baseSize: 12 * px, pad: 3 * px, corner: 'tl', minSize: 6 * px }));
  }
  if (!ga && show('vGame') && baking) { g.fillStyle = '#f2c46d'; drawCaption(g, caption('painting the room art…', { frame: canvasRect, baseSize: 14 * px, pad: 8 * px, at: { x: visL + 8 * px, y: visT + 8 * px }, minSize: 7 * px })); }
}

// BGL-3: the truthful preview. The whole-room view above is for arranging; this shows the
// actual 480x270 game screen at the camera under the mouse, drawn with the runtime's maths
// (layerScreenRects + the baked plates sliced as the game slices them), so parallax drift,
// repeats and fit modes look exactly as they will in play. Esc or the button leaves it.
let gameCam = false;
function drawArtGameCam(g) {
  const { w, h: hh } = roomPx(), sc = data.scenery[cur.id] || {}, show = id => $(`#${id}`).checked;
  if (show('vGame')) ensureGameArt();
  const ga = show('vGame') && gameArt && gameArt.id === cur.id && !gameArt.none ? gameArt : null;
  const [px, py] = previewPoint ? roomXY(...previewPoint) : [w / 2, hh / 2];
  const cam = { x: Math.min(Math.max(0, px - 240), Math.max(0, w - 480)), y: Math.min(Math.max(0, py - 135), Math.max(0, hh - 270)) };
  if (!drawArtGameCam.screen) drawArtGameCam.screen = h('canvas', { width: 480, height: 270 });
  const off = drawArtGameCam.screen, cg = off.getContext('2d');
  cg.save(); cg.imageSmoothingEnabled = false;
  if (sc.hideSky) {
    const okC = isHexColour;
    const [topRaw, bottomRaw] = Array.isArray(sc.sky) ? sc.sky : [];
    const top = okC(topRaw) ? topRaw : '#0b0d1e', bottom = okC(bottomRaw) ? bottomRaw : top;
    const grad = cg.createLinearGradient && cg.createLinearGradient(0, 0, 0, 270);
    if (grad && grad.addColorStop) { grad.addColorStop(0, top); grad.addColorStop(1, bottom); cg.fillStyle = grad; } else cg.fillStyle = top;
    cg.fillRect(0, 0, 480, 270);
  } else if (ga && ga.far) cg.drawImage(ga.far.img, -Math.round(cam.x * (ga.far.k ?? 0)), -Math.round(cam.y * (ga.far.k ?? 0)));
  else { cg.fillStyle = '#14121f'; cg.fillRect(0, 0, 480, 270); }
  const list = items();
  if (show('vSky')) list.forEach(it => it.layer === 'sky' && drawItemOnScreen(cg, it, cam));
  if (!(ga && drawLikeWallScreen(cg, sc, cam, w, hh)) && ga && ga.wall && !sc.hideWall) cg.drawImage(ga.wall, -cam.x, -cam.y);
  if (ga && (intakeLights[cur.id] ? !sc.hideWall && !sc.hideSky : sc.edgeShadows)) cg.drawImage(gameLightPlate(ga, w, hh), -cam.x, -cam.y);
  if (show('vBack')) list.forEach(it => it.layer === 'back' && drawItemOnScreen(cg, it, cam));
  if (ga && ga.terrain) cg.drawImage(ga.terrain, -cam.x, -cam.y);
  if (ga) for (const [k, n] of Object.entries(sc.tiles || {})) { const b = data.blocks[n], img = b && artCanvas(b.art), [c, r] = k.split(',').map(Number); if (img && cur.grid[r] && cur.grid[r][c] === b.base) cg.drawImage(img, c * T - cam.x, r * T - cam.y, T, T); }
  if (!ga || show('vTiles')) { cg.globalAlpha = ga ? .5 : .55; cg.drawImage(layer, -cam.x, -cam.y); cg.globalAlpha = 1; }
  if (show('vFront')) list.forEach(it => it.layer === 'front' && drawItemOnScreen(cg, it, cam));
  const selIt = list[sel], selImg = selIt && itemImage(selIt);
  if (selImg) {
    const r = layerScreenRects(selIt, selImg.width, selImg.height, w, hh, cam)[0];
    if (r) { cg.strokeStyle = '#f2c46d'; cg.lineWidth = 2; cg.strokeRect(r.x, r.y, r.w, r.h); }
  }
  cg.restore();
  g.save(); g.beginPath(); g.rect(0, 0, w, hh); g.clip();
  g.fillStyle = 'rgba(3,4,10,0.78)'; g.fillRect(0, 0, w, hh);
  g.restore();
  // The frame is drawn in stage pixels, slid/scaled by gameCamFrameRect so it stays wholly on
  // the canvas: drawn at room coordinates it spilled off the left/top edge whenever the mouse
  // sat at a wide or big room's edge (V6-backdrops-2). Drawing only — the camera still follows
  // the mouse exactly as before, and clicks keep whole-room coordinates.
  const dpr = devicePixelRatio;
  const fr = gameCamFrameRect(cam.x, cam.y, view, cv.width / dpr, cv.height / dpr);
  g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(off, fr.x, fr.y, fr.w, fr.h);
  g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.strokeRect(fr.x, fr.y, fr.w, fr.h);
  g.fillStyle = '#f2c46d';
  const stageRect = { x: 0, y: 0, w: cv.width / dpr, h: cv.height / dpr };
  const cssMeasure = (t, s) => { g.font = `${s}px monospace`; return g.measureText(t).width; };
  const capLayout = placeCaption('the game screen here — move the mouse', { frame: fr, canvas: stageRect, baseSize: 12, measure: cssMeasure, pad: 8, corner: 'tl', minSize: 6 });
  drawCaption(g, capLayout);
  if (!ga && show('vGame') && baking) drawCaption(g, placeCaption('painting the room art…', { frame: stageRect, canvas: stageRect, baseSize: 14, measure: cssMeasure, pad: 8, at: { x: 8, y: 8 }, occupied: capLayout ? [capLayout] : [], minSize: 7 }));
  g.restore();
}

const roomXY = (mx, my) => [(mx - view.x) / view.zoom, (my - view.y) / view.zoom];
function hitItem(x, y) {
  const list = items(), { w: RW, h: RH } = roomPx();
  for (const layer of ['front', 'back', 'sky']) {
    if (layerLocks[layer]) continue; // a locked layer keeps its pictures out of the way (RUX-12)
    if (!$(`#v${layer[0].toUpperCase()}${layer.slice(1)}`).checked) continue;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i], img = it.layer === layer && itemImage(it);
      if (!img) continue;
      // Arithmetic hit test (itemContainsPoint): the same stamps, caps included, without
      // materialising up to 8192 rects for a tiled/repeating picture on every mousemove.
      if (itemContainsPoint(it, img.width, img.height, RW, RH, x, y)) return i;
    }
  }
  return -1;
}
// BGL-8: keep a picture where the editor can find it again (clampedPos in layer-fit.js): a
// dragged/typed/pasted picture may overhang an edge by less than its own size, never vanish.
function clampItem(it) {
  const img = itemImage(it);
  if (!img) return it;
  const { w: RW, h: RH } = roomPx();
  Object.assign(it, clampedPos(it, img.width, img.height, RW, RH));
  return it;
}
function artDown(e, mx, my) {
  const [x, y] = roomXY(mx, my);
  if (cutting) { if (e.button === 0) drag = { cut: true, x0: x, y0: y, x1: x, y1: y }; else setCutting(false); draw(); return; }
  // A picked picture or light places on this click, even on top of an existing picture:
  // placement first, dragging second, for both kinds (RUX-10).
  if (e.button === 0 && effectPick) {
    beginHist('place light');
    const img = effectCanvas({ effect: effectPick });
    // BGL-9: lights land on the layer the select names (default still Back), at that layer's
    // depth, instead of always on Back.
    const layerName = $('#newLayer').value;
    const it = clampItem({ effect: effectPick, x: Math.round(x - img.width / 2), y: Math.round(y - img.height / 2), layer: layerName, depth: defaultDepthForLayer(layerName) });
    scOf(cur.id, true).items.push(it);
    commitHist();
    setSel(items().length - 1); effectPick = null; setDirty(true); renderArt(); draw(); return;
  }
  if (e.button === 0 && artPick && Object.hasOwn(data.sprites, artPick)) {
    const img = artCanvas(artPick), layerName = $('#newLayer').value;
    beginHist('place picture');
    // BGL-2: a backdrop-sized painting (one screen, 480x270) dropped on the sky or back layer
    // starts stretched over the whole room, so a beginner's background keeps covering the
    // room after a resize instead of covering one patch. Other drawings land as drawn.
    const backdrop = img.width === 480 && img.height === 270 && layerName !== 'front';
    const it = clampItem({ art: artPick, layer: layerName, x: backdrop ? 0 : Math.round(x - img.width / 2), y: backdrop ? 0 : Math.round(y - img.height / 2), depth: defaultDepth(layerName), ...(backdrop ? { fit: 'stretch' } : {}) });
    if (backdrop) toast(`"${artPick}" stretched to fill the room — change its fit under Selected if you meant one screen only.`, 4000);
    scOf(cur.id, true).items.push(it);
    setSel(items().length - 1); setDirty(true);
    drag = { art: true, dx: x - it.x, dy: y - it.y, moved: false, origins: [{ idx: sel, x: it.x, y: it.y }] };
    renderArt(); draw(); return;
  }
  const i = e.button === 2 ? -1 : hitItem(x, y);
  if (i >= 0) {
    setSel(i, { additive: e.shiftKey });
    const it = items()[i];
    beginHist('move picture'); // selecting alone is no step; pointer-up commits only a real move
    drag = {
      art: true, dx: x - it.x, dy: y - it.y, moved: false,
      origins: selList().map(idx => ({ idx, x: items()[idx].x, y: items()[idx].y })),
    };
    renderArt(); draw(); return;
  }
  setSel(-1); renderArt(); draw();
}
function artMove(e, mx, my) {
  previewPoint = [mx, my];
  if ((effectPick || gameCam) && !drag) draw();
  const [x, y] = roomXY(mx, my);
  setText($('#at'), `${Math.floor(x)}, ${Math.floor(y)} px`);
  const hit = hitItem(x, y);
  setText($('#what'), hit >= 0 ? `${itemLabel(items()[hit])} · ${LAYER_NAME[items()[hit].layer]}` : effectPick ? `click to place ${EFFECTS[effectPick].label}` : artPick ? `click to place ${artPick}` : '-');
  if (drag && drag.pan) { view.x = drag.vx + mx - drag.mx; view.y = drag.vy + my - drag.my; draw(); return; }
  if (drag && drag.cut) { drag.x1 = x; drag.y1 = y; const b = cutBox(drag); setText($('#what'), `cut ${b.w} x ${b.h}${b.big ? ' (512 at most)' : ''}`); draw(); return; }
  if (cutting) $('#what').textContent = 'drag a box to cut out';
  if (drag && drag.art && items()[sel]) {
    const snap = e.shiftKey ? 8 : 1;
    const nx = Math.round((x - drag.dx) / snap) * snap, ny = Math.round((y - drag.dy) / snap) * snap;
    const primary = (drag.origins || []).find(o => o.idx === sel) || { x: items()[sel].x, y: items()[sel].y };
    const ddx = nx - primary.x, ddy = ny - primary.y;
    for (const o of drag.origins || [{ idx: sel, x: primary.x, y: primary.y }]) {
      const it = items()[o.idx];
      if (it) { it.x = o.x + ddx; it.y = o.y + ddy; clampItem(it); }
    }
    drag.moved = true; setDirty(true); renderItemProps(); draw();
  }
}
function artKey(e, k) {
  const list = items(), it = list[sel];
  if ((e.ctrlKey || e.metaKey) && k === 'c') { e.preventDefault(); copyItem(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'v') { e.preventDefault(); pasteItem(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); if (it) dupItem(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === '0') { fit(); draw(); return; }
  if (k === 'c') { setCutting(!cutting); return; }
  if (k === 'escape') {
    if (drag && drag.art) { roomHist.abort(); drag = null; renderArt(); draw(); return; } // cancel the move (RUX-9)
    setSel(-1); artPick = null; effectPick = null; setCutting(false);
    if (gameCam) { gameCam = false; $('#gameCam')?.classList.remove('on'); } // Esc leaves the game-camera view too
    renderArt(); draw(); return;
  }
  if (!it) return;
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (arrows[k]) {
    e.preventDefault();
    beginHist('nudge picture'); // repeats keep the earliest capture: one step per hold (RUX-5)
    const n = e.shiftKey ? 8 : 1;
    for (const idx of selList()) { const t = list[idx]; if (t) { t.x += arrows[k][0] * n; t.y += arrows[k][1] * n; clampItem(t); } }
    clearTimeout(nudgeT); nudgeT = setTimeout(() => commitHist(), 600);
    setDirty(true); renderItemProps(); draw(); return;
  }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); delItem(); return; }
  if (k === '[' || k === ']') { order(k === ']' ? 1 : -1); }
}
function dupItem() {
  const idxs = selList();
  if (!idxs.length) return;
  const list = items();
  beginHist(idxs.length > 1 ? 'duplicate pictures' : 'duplicate picture');
  for (const i of [...idxs].sort((a, b) => b - a)) list.splice(i + 1, 0, clampItem({ ...list[i], x: list[i].x + 8, y: list[i].y + 8 }));
  commitHist();
  selSet.clear();
  idxs.forEach((idx, n) => selSet.add(idx + 1 + n));
  sel = Math.max(...selSet);
  setDirty(true); renderArt(); draw();
}
function copyItem() {
  const idxs = selList();
  if (!idxs.length) return;
  itemClipboardList = idxs.map(i => ({ ...items()[i] }));
  itemClipboard = { ...itemClipboardList[0] };
}
function pasteItem() {
  const copies = itemClipboardList && itemClipboardList.length ? itemClipboardList.map(it => clampItem({ ...it })) : (itemClipboard ? [clampItem({ ...itemClipboard })] : []);
  if (!copies.length) return;
  beginHist(copies.length > 1 ? 'paste pictures' : 'paste picture');
  const list = scOf(cur.id, true).items;
  const first = list.length;
  for (const c of copies) list.push(c);
  commitHist();
  selSet.clear();
  copies.forEach((_, n) => selSet.add(first + n));
  sel = first + copies.length - 1;
  setDirty(true); renderArt(); draw();
}
function delItem() {
  const idxs = selList();
  if (!idxs.length) return;
  beginHist(idxs.length > 1 ? 'delete pictures' : 'delete picture');
  const list = items();
  for (const i of [...idxs].sort((a, b) => b - a)) list.splice(i, 1);
  commitHist();
  setSel(-1);
  setDirty(true); renderArt(); draw();
}
function order(d) {
  const list = items(), idxs = selList();
  if (!idxs.length) return;
  if (idxs.length === 1) {
    const j = idxs[0] + d;
    if (j < 0 || j >= list.length) return;
    beginHist(d > 0 ? 'bring forward' : 'send back');
    [list[idxs[0]], list[j]] = [list[j], list[idxs[0]]];
    commitHist();
    setSel(j);
  } else {
    beginHist(d > 0 ? 'bring pictures forward' : 'send pictures back');
    const picked = idxs.map(i => list[i]);
    const rest = list.filter((_, i) => !selSet.has(i));
    const joined = d > 0 ? [...rest, ...picked] : [...picked, ...rest];
    list.splice(0, list.length, ...joined);
    commitHist();
    const base = d > 0 ? rest.length : 0;
    selSet.clear();
    picked.forEach((_, n) => selSet.add(base + n));
    sel = base + picked.length - 1;
  }
  setDirty(true); renderArt(); draw();
}

// --- reuse the game's art: cut a piece of the painted room into a drawing ---------------------
function setCutting(on) {
  cutting = on; if (on) { artPick = null; effectPick = null; setSel(-1); if ($('#vGame').checked) ensureGameArt(); }
  $('#cutArt').classList.toggle('on', on); cv.style.cursor = on ? 'crosshair' : '';
  if (on) toast('Drag a box over the room to cut that piece out (Esc to stop).');
  renderArt(); draw();
}
function cutBox(d) {
  const { w: RW, h: RH } = roomPx();
  let x0 = Math.max(0, Math.floor(Math.min(d.x0, d.x1))), y0 = Math.max(0, Math.floor(Math.min(d.y0, d.y1)));
  let x1 = Math.min(RW, Math.ceil(Math.max(d.x0, d.x1))), y1 = Math.min(RH, Math.ceil(Math.max(d.y0, d.y1)));
  const big = x1 - x0 > 512 || y1 - y0 > 512;
  x1 = Math.min(x1, x0 + 512); y1 = Math.min(y1, y0 + 512);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0), big };
}
// Up to 62 colours (the drawing format's palette): exact when the piece has that few, otherwise a
// median cut weighted by how often each colour is used.
function toDrawing(px, w, hh) {
  const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const count = new Map();
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] >= 128) { const k = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; count.set(k, (count.get(k) || 0) + 1); }
  const boxes = [[...count].map(([k, n]) => ({ k, c: [(k >> 16) & 255, (k >> 8) & 255, k & 255], n }))];
  const spread = bx => { let best = [-1, 0]; for (let ch = 0; ch < 3; ch++) { let lo = 255, hi = 0; for (const o of bx) { if (o.c[ch] < lo) lo = o.c[ch]; if (o.c[ch] > hi) hi = o.c[ch]; } if (hi - lo > best[0]) best = [hi - lo, ch]; } return best; };
  while (boxes.length < CHARS.length) {
    let bi = -1, score = 0, chan = 0;
    boxes.forEach((bx, i) => { if (bx.length < 2) return; const [r, ch] = spread(bx); const s2 = r * Math.sqrt(bx.reduce((a, o) => a + o.n, 0)); if (s2 > score) { score = s2; bi = i; chan = ch; } });
    if (bi < 0) break;
    const bx = boxes[bi].sort((a, b) => a.c[chan] - b.c[chan]), total = bx.reduce((a, o) => a + o.n, 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < bx.length - 1; i++) { acc += bx[i].n; if (acc >= total / 2) { cut = i + 1; break; } }
    boxes.splice(bi, 1, bx.slice(0, cut), bx.slice(cut));
  }
  const palette = { '.': null }, of = new Map();
  boxes.forEach((bx, i) => {
    if (!bx.length) return;
    const n = bx.reduce((a, o) => a + o.n, 0), avg = [0, 1, 2].map(ch => Math.round(bx.reduce((a, o) => a + o.c[ch] * o.n, 0) / n));
    palette[CHARS[i]] = '#' + avg.map(v => v.toString(16).padStart(2, '0')).join('');
    for (const o of bx) of.set(o.k, CHARS[i]);
  });
  const rows = [];
  for (let y = 0; y < hh; y++) {
    let row = '';
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; row += px[i + 3] < 128 ? '.' : of.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]); }
    rows.push(row);
  }
  return { palette, frames: [rows], fps: 6, colours: count.size };
}
async function cutPiece(d) {
  const b = cutBox(d);
  if (b.w < 2 || b.h < 2) return;
  const ga = gameArt && gameArt.id === cur.id && !gameArt.none ? gameArt : null;
  if (!ga) { ensureGameArt(); return toast('The room art is not painted yet: tick "game art" under Show, wait a moment, then cut again.', 3500); }
  if (!(await serverUp())) return toast('Cutting saves a new drawing, so it needs the dev server (node tools/serve.mjs).', 3500);
  const parts = $('#cutFrom').value.split(','), sc = data.scenery[cur.id] || {};
  const c = h('canvas', { width: b.w, height: b.h }), g = c.getContext('2d');
  g.translate(-b.x, -b.y);
  if (parts.includes('sky') && ga.far) g.drawImage(ga.far.img, ga.far.x, ga.far.y);
  if (parts.includes('wall') && ga.wall && !sc.hideWall && !drawLikeWallRoom(g, sc, cur.w * T, cur.h * T)) g.drawImage(ga.wall, 0, 0);
  if (parts.includes('ground') && ga.terrain) g.drawImage(ga.terrain, 0, 0);
  const sprite = toDrawing(g.getImageData(0, 0, b.w, b.h).data, b.w, b.h);
  if (!sprite.frames[0].some(r => /[^.]/.test(r))) return toast('Nothing there to cut: that part of the room is empty for this choice.', 3000);
  const fresh = await loadData();
  const base = `${cur.id.toLowerCase()}_piece`;
  let def = base, n = 1; while (Object.hasOwn(fresh.sprites, def)) def = `${base}${++n}`;
  let nm = await promptAction({ title: 'Name for the new drawing', message: `${b.w} x ${b.h} pixels. Letters, numbers and underscores; it starts lower-case.`, initial: def, confirmLabel: 'Save drawing' });
  if (nm === null) return;
  nm = nm.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^[^a-z]+/, '').slice(0, 32) || def;
  if (Object.hasOwn(fresh.sprites, nm) && !(await confirmAction({ title: `A drawing called ${nm} already exists`, message: 'Replace it with the piece you just cut?', confirmLabel: 'Replace drawing', cancelLabel: 'Keep existing', danger: true }))) return;
  const colours = sprite.colours; delete sprite.colours;
  // The snapshot loaded before the name prompt is the base: drawings the Art editor saved
  // meanwhile are kept by the server merge, and the merged section comes back to this editor.
  const { r, sprites } = await saveCutPiece(fresh, nm, sprite);
  if (!r.ok) return showResult(r, '');
  etrack('cut', { w: b.w, h: b.h, from: $('#cutFrom').value });
  data.sprites = (r.sections && r.sections.sprites) || sprites; artCache.clear();
  // V1-backdrops-3: this cut saved outside the room saver; adopt its generations for the
  // drawings we now hold, or the next room save is refused for our own cut drawing.
  if (saver && saver.adoptGens) saver.adoptGens(r);
  const conflicts = r.conflicts && r.conflicts.length ? conflictText(r.conflicts) : '';
  setCutting(false); artPick = nm; renderArt(); draw();
  $('#msg').textContent = `Cut out "${nm}" (${b.w} x ${b.h}${colours > 62 ? `, ${colours} colours brought down to 62` : ''}). Click in the room to place it; it is also in the Art editor.`;
  // V8-persistence-1: fresh server warnings ride in this toast (the cut save defers them).
  toastSaveText(r, [`"${nm}" is ready: click to place it.`, conflicts].filter(Boolean).join('\n'), conflicts ? 9000 : 7000);
}

let libraryTab = 'Lights';
const groups = {
  Lights: 'Pick a light and click in the room. Drag to position it.',
  Rooms: 'Place a full lighting arrangement from the Intake. Centre it over the room or resize it to fit.',
  Props: 'Place a figure or fitting. These pieces do not change collision.',
};

function renderLibrary() {
  if (mode !== 'art') return;
  const tabs = $('#libraryTabs'), cards = $('#libraryCards');
  if (cards.dataset.group !== libraryTab) {
    tabs.replaceChildren(...Object.keys(groups).map(name => h('button', {
      class: name === libraryTab ? 'on' : '',
      'aria-pressed': String(name === libraryTab),
      onclick: () => {
        if (effectPick) pickEffect(effectPick);
        libraryTab = name;
        renderLibrary();
      },
    }, name)));
    cards.dataset.group = libraryTab;
    cards.replaceChildren();
    for (const [key, spec] of Object.entries(EFFECTS)) {
      const group = !spec.light ? 'Props' : spec.color ? 'Lights' : 'Rooms';
      if (group !== libraryTab) continue;
      const tile = h('canvas', { width: 100, height: 52 });
      const ctx = tile.getContext('2d'), img = effectCanvas({ effect: key });
      ctx.fillStyle = key === 'shade' ? '#59536a' : '#10101e';
      ctx.fillRect(0, 0, 100, 52);
      const scale = Math.min(98 / img.width, 50 / img.height);
      const w = Math.round(img.width * scale), hh = Math.round(img.height * scale);
      ctx.imageSmoothingEnabled = false;
      // Boost the miniature against the empty swatch, never the placed light.
      const passes = spec.light ? (spec.color ? 3 : 2) : 1;
      for (let j = 0; j < passes; j++) ctx.drawImage(img, Math.round(50 - w / 2), Math.round(26 - hh / 2), w, hh);
      cards.append(h('button', { 'data-effect': key, title: spec.label + ' · ' + spec.w + ' × ' + spec.h,
        onclick: () => pickEffect(key) }, tile, h('span', {}, spec.label,
          group === 'Rooms' ? h('small', {}, spec.w + ' × ' + spec.h) : '')));
    }
  }
  for (const b of cards.children) {
    const on = b.dataset.effect === effectPick;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  $('#libraryHint').textContent = effectPick ? 'Click to place ' + EFFECTS[effectPick].label + ' · Esc to cancel' : groups[libraryTab];
}

// One undo entry per continuous slider or colour-picker gesture.
function effectControls(it, spec, change) {
  function live(key, attrs, format = String) {
    let editing = false;
    const output = h('output', {}, format(attrs.value));
    const input = h('input', { ...attrs, oninput: e => {
      if (!editing) beginHist('adjust picture');
      editing = true;
      const v = e.target.type === 'range' ? e.target.valueAsNumber : e.target.value;
      it[key] = v;
      output.textContent = format(v);
      setDirty(true);
      draw();
    }, onchange: () => { editing = false; commitHist(); } });
    return h('div', { class: 'effectControl' }, h('label', { for: attrs.id }, attrs['aria-label']), input, output);
  }
  // BGL-9: a whole-arrangement wash (no colour of its own) can be fitted to this room in one
  // click, instead of hunting the Size slider for the percentage that happens to match.
  const isWash = spec.light && !spec.color;
  const { w: RW, h: RH } = roomPx();
  const fitScale = Math.max(4, it.scale || 1, isWash ? Math.max(Math.ceil(RW / spec.w), Math.ceil(RH / spec.h)) : 0);
  return [
    h('div', { class: 'effectName' }, spec.label, h('small', {}, spec.w + ' × ' + spec.h)),
    spec.color && live('tint', { type: 'color', id: 'effectTint', 'aria-label': 'Colour', value: it.tint || spec.color }),
    live('alpha', { type: 'range', id: 'effectAlpha', 'aria-label': spec.light ? 'Intensity' : 'Opacity', min: 0, max: 1, step: .01, value: it.alpha ?? 1 }, v => Math.round(v * 100) + '%'),
    live('scale', { type: 'range', id: 'effectScale', 'aria-label': 'Size', min: .25, max: fitScale, step: .05, value: it.scale ?? 1 }, v => Math.round(v * 100) + '%'),
    spec.color && h('button', { onclick: () => change('tint', undefined) }, 'Original colour'),
    isWash && h('div', { class: 'row' },
      h('button', { title: 'Scale the wash so its width matches the room width', onclick: () => change('scale', Math.round((RW / spec.w) * 100) / 100) }, 'Fit width to room'),
      h('button', { title: 'Scale the wash so its height matches the room height', onclick: () => change('scale', Math.round((RH / spec.h) * 100) / 100) }, 'Fit height to room')),
    isWash && h('div', { class: 'row' },
      h('button', { title: 'Stretch the wash over the whole room (it stays stretched after a resize)', onclick: () => change('fit', 'stretch') }, 'Stretch to fill the room'),
      it.fit === 'stretch' && h('button', { title: 'Back to the wash at its drawn size', onclick: () => change('fit', undefined) }, 'Unstretch')),
  ].flat().filter(Boolean);
}

// Why a picture is as good as lost, in words that stay true for a sliver: a picture showing
// under MIN_SHOWN_PX still reaches the screen, so only a picture nothing of which reaches the
// screen is "never shown" (V6-backdrops-3; the save gate in custom-apply.mjs says the same).
function lostWhy(it, img, RW, RH, lost) {
  if (!lost) return '';
  const px = img ? itemShownPx(it, img.width, img.height, RW, RH) : 0;
  if (px > 0) return `The game shows at most ${px} px of this picture, so it is as good as lost. Bring in moves it where the game shows it all.`;
  return lost === 'unseen'
    ? 'The game never shows this picture: at this depth no camera position brings it on screen.'
    : 'This picture is outside the room, so the game never shows it.';
}
function renderArt() {
  if (!cur) return;
  renderLibrary();
  // the drawings to place
  const names = Object.keys(data.sprites).sort();
  $('#artList').replaceChildren(...(names.length ? names.map(n => {
    const c = h('canvas', { width: 24, height: 24 }), img = artCanvas(n, thumbFrameIndex(data.sprites[n])), cg = c.getContext('2d');
    if (img) { const k = Math.min(24 / img.width, 24 / img.height, 3); cg.imageSmoothingEnabled = false; cg.drawImage(img, (24 - img.width * k) / 2, (24 - img.height * k) / 2, img.width * k, img.height * k); }
    return h('div', { class: 'brush' + (n === artPick ? ' on' : ''), title: `${n} (${img ? `${img.width} x ${img.height}` : '?'})`, onclick: () => { effectPick = null; artPick = artPick === n ? null : n; renderArt(); } }, c, h('span', {}, n));
  }) : [h('div', { class: 'hint' }, 'No drawings yet: make some in the ', h('a', { href: '../art/' }, 'Art editor'), ', Save there, then ↻.')]));
  // room look
  const sc = data.scenery[cur.id] || {};
  const setLook = (k, v) => { beginHist('room look'); const s2 = scOf(cur.id, true); if (v === undefined || v === false) delete s2[k]; else s2[k] = v; commitHist(); setDirty(true); renderArt(); draw(); };
  const okSky = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const skyIn = Array.isArray(sc.sky) ? sc.sky : [];
  const sky = [okSky(skyIn[0]) ? skyIn[0] : '#0b0d1e', okSky(skyIn[1]) ? skyIn[1] : '#2a2140'];
  const col = i => h('input', { type: 'color', 'aria-label': i === 0 ? 'Top sky colour' : 'Bottom sky colour', value: sky[i], onchange: e => { const v = sky.slice(); v[i] = e.target.value; setLook('sky', v); } });
  // BGL-5 (wave 4): shipped rooms whose painted wall can be borrowed (B6's backdrop is painted
  // screens, not a wall plate). A likeWall kept from imported/older data stays listed.
  const likeChoices = shippedIds().filter(id => id !== 'B6').sort();
  if (sc.likeWall && !likeChoices.includes(sc.likeWall)) likeChoices.unshift(sc.likeWall);
  $('#look').replaceChildren(
    !intakeLights[cur.id] && cur.id !== 'B6' ? h('div', { class: 'row' },
      h('label', {}, h('input', { type: 'checkbox', id: 'edgeShadows', checked: !!sc.edgeShadows,
        onchange: e => setLook('edgeShadows', e.target.checked) }), ' platform shadows'),
      infoTip('Cast shadows behind the platforms and walls in this room.')) : '',
    h('div', { class: 'row' }, h('label', { style: 'min-width:0' }, h('input', { type: 'checkbox', checked: !!sc.hideSky, onchange: e => setLook('hideSky', e.target.checked || undefined) }), ' my own sky colours')),
    sc.hideSky ? h('div', { class: 'row' }, h('label', {}, 'top'), col(0), h('label', { style: 'min-width:0' }, 'bottom'), col(1)) : '',
    cur.id === 'B6' ? h('div', { class: 'hint' }, 'B6: the painted planes are its sky itself — custom colours above show only together with “hide the painted back wall” below (V1-backdrops-2).') : '',
    h('div', { class: 'row' }, h('label', { style: 'min-width:0' }, h('input', { type: 'checkbox', checked: !!sc.hideWall, onchange: e => setLook('hideWall', e.target.checked || undefined) }), ' hide the painted back wall'),
      infoTip('The tiles (rock, planks) always stay; this only changes the pictures behind them.')),
    h('div', { class: 'row', title: 'Show another shipped room’s painted back wall here, fitted to this room’s size. It is only a reference: that room’s own painting never changes, and removing this puts your own wall back.' },
      h('label', {}, 'Back wall painting'),
      h('select', { 'aria-label': 'Back wall painting', onchange: e => setLook('likeWall', e.target.value || undefined) },
        h('option', { value: '', selected: !sc.likeWall }, 'This room’s own wall'),
        likeChoices.map(id => h('option', { value: id, selected: sc.likeWall === id }, `${id} — ${ROOMS[id] ? ROOMS[id].name : id} wall`)))),
    sc.likeWall ? h('div', { class: 'row', title: 'How the borrowed wall fills this room. Stretch, Cover and Tile keep filling it after a resize; As drawn keeps the wall’s own size.' },
      h('label', {}, 'Wall fit'),
      h('select', { 'aria-label': 'Wall fit', onchange: e => setLook('likeWallFit', e.target.value) },
        [['stretch', 'Stretch to fill the room'], ['cover', 'Cover the room (crop)'], ['tile', 'Tile across the room'], ['once', 'As drawn (native size)']].map(([v, label]) => h('option', { value: v, selected: likeWallFitOf(sc) === v }, label)))) : '',
    sc.likeWall ? h('div', { class: 'hint' }, `Borrowing ${sc.likeWall}’s painted wall. Change or remove it here any time — one undo step (Ctrl+Z) takes it back.`) : '');
  // the list of pictures: tick several to move, delete or duplicate them together (RUX-12);
  // one the game never shows (outside the room, or off screen at its depth) says so and offers
  // the way back (BGL-8)
  $('#items').replaceChildren(...(items().length ? items().map((it, i) => {
    const img = itemImage(it), { w: RW, h: RH } = roomPx();
    const lost = img && itemLost(it, img.width, img.height, RW, RH);
    return h('div', { class: 'brush' + (selSet.has(i) ? ' on' : ''), onclick: e => { setSel(i, { additive: e.shiftKey }); renderArt(); draw(); } },
      h('input', { type: 'checkbox', checked: selSet.has(i) || undefined, title: 'Select this picture with the others', 'aria-label': `Select ${itemLabel(it)}`, onclick: e => { e.stopPropagation(); setSel(i, { additive: true }); renderArt(); draw(); } }),
      h('span', {}, `${i + 1}. ${itemLabel(it)}`),
      lost ? h('span', { class: 'k', title: lostWhy(it, img, RW, RH, lost) }, img && itemShownPx(it, img.width, img.height, RW, RH) > 0 ? 'barely shows ' : lost === 'unseen' ? 'never on screen ' : 'outside the room ',
        h('button', { title: 'Move it where the game shows all of it', onclick: e => { e.stopPropagation(); bringIn(i); } }, 'Bring in')) :
        h('span', { class: 'k' }, `${LAYER_NAME[it.layer] || it.layer}${it.depth !== undefined && it.depth !== 1 ? ` \u00b7 ${depthName(it.depth)}` : ''}`));
  }) : [h('div', { class: 'hint' }, 'None yet.')]));
  renderItemProps();
}
// Depth explained by a picture (BGL-2): how far a picture drifts across the screen while the
// camera walks past it. The moon barely moves, the far hills creep, the room's own wall racing
// past is 1:1 with the world. The Depth select below names the same three behaviours.
function depthPicture() {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs = {}) => { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const svg = el('svg', { viewBox: '0 0 210 54', width: '100%', role: 'img', 'aria-label': 'Depth: sky pictures stay put, far pictures drift a little, room pictures move with the camera' });
  svg.append(el('title', {})); svg.firstChild.textContent = 'Depth: sky stays put, far drifts a little, room moves with you';
  const drift = (cx, len) => {
    svg.append(el('line', { x1: cx - len / 2, y1: 34, x2: cx + len / 2, y2: 34, stroke: '#ffca42', 'stroke-width': 1.6 }));
    svg.append(el('polygon', { points: `${cx - len / 2},34 ${cx - len / 2 + 5},31.5 ${cx - len / 2 + 5},36.5`, fill: '#ffca42' }));
    svg.append(el('polygon', { points: `${cx + len / 2},34 ${cx + len / 2 - 5},31.5 ${cx + len / 2 - 5},36.5`, fill: '#ffca42' }));
  };
  const label = (x, y, text, size = 8) => { const t = el('text', { x, y, 'text-anchor': 'middle', 'font-size': size, fill: '#9aa0b5' }); t.textContent = text; svg.append(t); };
  for (const x of [70, 140]) svg.append(el('line', { x1: x, y1: 2, x2: x, y2: 42, stroke: '#ffffff2a', 'stroke-width': 1 }));
  label(35, 9, 'SKY', 7); label(105, 9, 'FAR', 7); label(175, 9, 'ROOM', 7);
  // Sky: a moon and stars, drifting almost not at all.
  svg.append(el('circle', { cx: 35, cy: 17, r: 7, fill: '#fffbd5' }));
  for (const [sx, sy] of [[14, 13], [56, 15], [48, 25], [18, 27]]) svg.append(el('circle', { cx: sx, cy: sy, r: 1.3, fill: '#88fffa' }));
  drift(35, 12); label(35, 50, 'stays put');
  // Far: hills creeping slowly.
  svg.append(el('polygon', { points: '82,30 96,14 108,24 118,16 132,30', fill: '#6f87ad' }));
  drift(105, 26); label(105, 50, 'drifts a little');
  // Room: the wall itself, moving with the camera.
  svg.append(el('rect', { x: 151, y: 12, width: 15, height: 20, fill: '#a06a42' }));
  svg.append(el('rect', { x: 169, y: 12, width: 15, height: 20, fill: '#8a5a36' }));
  svg.append(el('rect', { x: 187, y: 12, width: 12, height: 20, fill: '#a06a42' }));
  drift(175, 46); label(175, 50, 'moves with you');
  return svg;
}

function renderItemProps() {
  const it = items()[sel], box = $('#itemProps');
  if (!it) { box.replaceChildren(h('div', { class: 'hint' }, 'Click a picture to change it.')); return; }
  if (selSet.size > 1) {
    // Several pictures selected: one batch panel (move/delete/duplicate act on them all).
    const idxs = selList();
    box.replaceChildren(
      h('div', { class: 'row' }, h('b', {}, `${idxs.length} pictures selected`)),
      h('div', { class: 'hint' }, idxs.map(i => `${itemLabel(items()[i])} \u00b7 ${LAYER_NAME[items()[i].layer] || items()[i].layer}`).join(', ')),
      h('div', { class: 'row' }, h('label', {}, 'Layer'), h('select', { 'aria-label': 'Layer', onchange: e => {
        beginHist('picture layer');
        for (const i of idxs) {
          const t = items()[i], oldDef = defaultDepth(t.layer);
          t.layer = e.target.value;
          if ((t.depth ?? oldDef) === oldDef) { const nd = defaultDepthForLayer(e.target.value); if (nd === 1) delete t.depth; else t.depth = nd; }
        }
        commitHist(); setDirty(true); renderArt(); draw();
      } }, LAYERS.map(l => h('option', { value: l, selected: items()[idxs[0]].layer === l }, LAYER_NAME[l])))),
      h('div', { class: 'row' }, h('button', { onclick: dupItem, title: 'Ctrl+D' }, 'Duplicate all'), h('button', { class: 'danger', onclick: delItem, title: 'Delete' }, 'Delete all')),
      h('div', { class: 'row' }, h('button', { onclick: () => order(-1), title: 'Send back: behind the other pictures' }, 'Send back'), h('button', { onclick: () => order(1), title: 'Bring forward: in front of the other pictures' }, 'Bring forward')),
      h('div', { class: 'hint' }, 'Drag on the canvas or use the arrow keys to move them all together.'));
    return;
  }
  const img = itemImage(it), { w: RW, h: RH } = roomPx();
  const num = (key, label, step, def, min, max, hint) => h('div', { class: 'row', title: hint }, h('label', {}, label),
    h('input', { type: 'number', step, min, max, value: it[key] ?? def, 'aria-label': label, onchange: e => {
      beginHist('picture setting'); const v = +e.target.value;
      if (Number.isFinite(v)) {
        let val = Math.max(min ?? -1e6, Math.min(max ?? 1e6, v));
        // BGL-7: one repeat floor everywhere \u2014 a typed 0.5 becomes 1 px, never a flood.
        if ((key === 'repeat' || key === 'repeatY') && val > 0 && val < 1) val = 1;
        it[key] = val;
        if (key === 'x' || key === 'y') clampItem(it);
      }
      commitHist(); setDirty(true); renderArt(); draw();
    } }));
  const change = (k, v) => { beginHist('picture setting'); if (v === undefined) delete it[k]; else it[k] = v; commitHist(); setDirty(true); renderArt(); draw(); };
  const depth = it.depth ?? defaultDepth(it.layer);
  const spec = Object.hasOwn(EFFECTS, it.effect) && EFFECTS[it.effect];
  const fit = normalizeFit(it), fitsRoom = fit === 'stretch' || fit === 'cover';
  const stamps = img ? stampInfo(it, img.width, img.height, RW, RH) : { count: 1, capped: false };
  const FIT_LABELS = [['once', 'As drawn (one place)'], ['stretch', 'Stretch to fill the room'], ['cover', 'Cover the room (crop)'], ['tile', 'Tile across the whole room']];
  // BGL-9: changing layer keeps the picture's drift behaviour unless it was only the old
  // layer's default — then it takes the new layer's, so a sky picture moved to Front stops
  // floating like a sky picture.
  const changeLayer = v => {
    if (v === it.layer) return;
    beginHist('picture layer');
    const oldDef = defaultDepth(it.layer);
    it.layer = v;
    if ((it.depth ?? oldDef) === oldDef) { const nd = defaultDepthForLayer(v); if (nd === 1) delete it.depth; else it.depth = nd; }
    commitHist();
    setDirty(true); renderArt(); draw();
  };
  const lost = img && itemLost(it, img.width, img.height, RW, RH);
  box.replaceChildren(...[
    lost && h('div', { class: 'row' }, h('div', { class: 'hint', style: 'color:#ff9a86' }, lostWhy(it, img, RW, RH, lost)), h('button', { onclick: () => bringIn(sel), title: 'Move it where the game shows all of it' }, 'Bring in')),
    spec ? effectControls(it, spec, change) : h('div', { class: 'row' }, h('label', {}, 'Drawing'), h('select', { 'aria-label': 'Drawing', onchange: e => change('art', e.target.value) }, Object.keys(data.sprites).sort().map(n => h('option', { value: n, selected: n === it.art }, n)))),
    h('div', { class: 'row' }, h('label', {}, 'Layer'), h('select', { 'aria-label': 'Layer', onchange: e => changeLayer(e.target.value) }, LAYERS.map(l => h('option', { value: l, selected: l === it.layer }, LAYER_NAME[l])))),
    !spec && h('div', { class: 'row', title: 'How the picture fills the room. Stretch and Cover (and Tile) keep filling it after any resize; As drawn keeps the size you place it at.' }, h('label', {}, 'Fit'), h('select', { 'aria-label': 'Fit', onchange: e => change('fit', e.target.value === 'once' ? undefined : e.target.value) },
      FIT_LABELS.map(([v, label]) => h('option', { value: v, selected: v === fit }, label)))),
    fitsRoom ? h('div', { class: 'hint' }, 'Fills the whole room at any size. At depth 1 or slower (0 to 1 in Depth below) it also covers the screen at every camera; closer-than-room pictures (above 1) can leave an edge showing at the entry camera.') : num('x', fit === 'tile' ? 'tile from x' : 'x', 1, 0),
    !fitsRoom && num('y', fit === 'tile' ? 'tile from y' : 'y', 1, 0),
    !spec && fit !== 'stretch' && num('scale', fit === 'cover' ? 'Size (zoom)' : 'Size', 0.5, 1, 0.25, 16, 'How many times bigger: 1 = as drawn, 2 = twice as big'),
    h('div', { class: 'row', title: 'How the picture moves when the camera moves: 0 stays put on the screen, 1 moves with the room' }, h('label', {}, 'Depth'), h('select', { 'aria-label': 'Depth', onchange: e => change('depth', +e.target.value) },
      ...(DEPTHS.some(([d]) => d === depth) ? [] : [h('option', { value: depth, selected: true }, `${depth}`)]),
      DEPTHS.map(([d, label]) => h('option', { value: d, selected: d === depth }, `${label} (${d})`)))),
    h('div', { class: 'row', title: 'Depth, as a picture: how far the picture drifts while the camera walks past' }, depthPicture()),
    !spec && num('alpha', 'See-through', 0.1, 1, 0, 1, '1 = solid, 0.5 = half see-through, 0 = invisible'),
    fit === 'once' && num('repeat', 'Repeat sideways', 8, 0, 0, 4096, 'Repeat the picture sideways every this many pixels (0 = only once, at least 1). Good for skylines and fences.'),
    fit === 'once' && num('repeatY', 'Repeat down', 8, 0, 0, 4096, 'Repeat the picture downwards every this many pixels (0 = only once, at least 1).'),
    fit === 'cover' && (+it.scale || 1) < 1 ? h('div', { class: 'hint' }, 'Size is below 1, so the cover is zoomed out past the picture — the room’s edges can show beyond it. Size 1 fills the room.') : '',
    stamps.capped ? h('div', { class: 'hint' }, `Very many copies in this room (over ${MAX_ITEM_STAMPS}) — this whole-room view draws at most that many, top-left first. In the game, tiled pictures draw every copy on screen; a picture repeating sideways and down draws at most 32768 on-screen copies. Raise the repeat or size if the room feels slow or sparse.`)
      : stamps.count > 1 ? h('div', { class: 'hint' }, `≈ ${stamps.count} copies in this room.`) : '',
    !spec && num('fps', 'Animation', 1, Number(data.sprites[it.art]?.fps) > 0 ? Number(data.sprites[it.art].fps) : 6, 1, 30, 'Animation speed in frames a second'),
    h('div', { class: 'row' }, h('label', { style: 'min-width:0' }, h('input', { type: 'checkbox', checked: !!it.flip, onchange: e => change('flip', e.target.checked || undefined) }), ' mirrored')),
    h('div', { class: 'row' }, h('button', { onclick: copyItem, title: 'Ctrl+C' }, 'Copy'), h('button', { onclick: dupItem, title: 'Ctrl+D' }, 'Duplicate'), h('button', { onclick: () => order(-1), title: 'Send back: behind the other pictures ([)' }, 'Send back'), h('button', { onclick: () => order(1), title: 'Bring forward: in front of the other pictures (])' }, 'Bring forward'), h('button', { class: 'danger', onclick: delItem, title: 'Delete' }, 'Delete')),
  ].flat().filter(Boolean));
}
async function reloadArt() {
  const fresh = await loadData();
  for (const k of ['sprites', 'blocks', 'foes', 'reskins']) data[k] = fresh[k];
  artCache.clear();
  for (let r = 0; r < cur.h; r++) for (let c = 0; c < cur.w; c++) paintTile(lg, cur.grid[r][c], c * T, r * T, c, r);
  buildBrushes(); renderArt(); cp.renderPieces(); draw();
  toast('Newest drawings, blocks and enemies loaded.');
}

// --- boot -----------------------------------------------------------------------------------
async function boot() {
  startIcons();
  startTracking('rooms', () => ({ room: cur && cur.id, mode }));
  initPanels();
  [data, SPR] = await Promise.all([loadData(), loadGameSprites()]);
  // The code-drawn bosses and enemies (the Vesper Regent, the Foe Lab's) get their pictures once
  // the game's art has loaded: the brushes and the room are drawn again then.
  loadLivePictures().then(ok => { if (!ok) return; buildBrushes(); if (cur) repaintLayer(); draw(); });
  saver = roomSaver(() => data);
  savedSnapshot = roomSnapshot();
  const adoptedDraft = adoptDraft(); // unsaved work kept across a reload (RUX-7), when still current
  for (const id of Object.keys(data.rooms)) if (MAPS[id]) savedNew.add(id);
  initPlayData({ roomId: () => cur && cur.id, tileAt: (c, r) => (cur && cur.grid[r] ? cur.grid[r][c] : undefined), redraw: () => { draw(); drawMap(); }, openRoom: id => openRoom(id) }); // play data overlay (editor/rooms/play-data.js)
  buildTools();
  // The brush search filters the panel as you type; the editor's shortcut keys stay quiet while
  // it has focus (the keydown handler ignores inputs). Esc clears the search AND gives the focus
  // back, so G/J/B work again straight away (RUX-3).
  const brushSearch = $('#brushSearch');
  if (brushSearch) {
    brushSearch.oninput = e => { brushQuery = e.target.value; buildBrushes(); renderFound(); };
    brushSearch.onkeydown = e => {
      if (e.key === 'Escape') { e.preventDefault(); clearSearch(); brushSearch.blur(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const t = enterTarget();
        if (t === 'found') runFound(found[0].entry);
        else if (t === 'brush') { const ch = bestBrush.ch; clearSearch(); brushSearch.blur(); setBrush(ch); showTab('sel'); }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        document.querySelector('#found .found-row, #brushes .brush-tile')?.focus();
      }
    };
  }
  // Layer locks (sky/back/front pictures, and doors): ticked means "hands off on the canvas".
  for (const [id, key] of [['lockSky', 'sky'], ['lockBack', 'back'], ['lockFront', 'front'], ['lockDoors', 'doors']]) {
    const el = $(`#${id}`);
    if (!el) continue;
    el.checked = !!layerLocks[key];
    el.onchange = () => { layerLocks[key] = el.checked; saveLocks(); draw(); };
  }
  // Brushes follow work saved elsewhere (V2-beginner-2): a foe/block/drawing made in another
  // editor while this page sat open appears without a reload. Only additive sections refresh —
  // the open room's grid and this editor's unsaved room work are never touched.
  addEventListener('focus', async () => {
    const fresh = await loadData().catch(() => null);
    if (!fresh) return;
    let changed = adoptFreshFoes(data, fresh.foes) > 0;
    for (const [k, v] of Object.entries(fresh.blocks || {})) if (!Object.hasOwn(data.blocks, k)) { data.blocks[k] = v; changed = true; }
    for (const [k, v] of Object.entries(fresh.sprites || {})) if (!Object.hasOwn(data.sprites, k)) { data.sprites[k] = v; changed = true; }
    if (changed) buildBrushes();
  });
  cp.renderPieces(); // saved pieces panel, now that drawings and blocks are loaded
  worldMap = attachWorldMap(mapCv, {
    rooms: () => worldIds().map(id => ({ id, rects: rectsOf(id), isNew: !!data.rooms[id], name: data.rooms[id] ? data.rooms[id].name : ROOMS[id] ? ROOMS[id].name : id })),
    selected: () => cur && cur.id,
    placing: () => placing,
    canPlace: (x, y, w, h) => canPlace(x, y, w, h),
    neighboursAt: (x, y, w, h) => neighboursAt(x, y, w, h),
    placeDoors: (x, y, w, h) => doorsForRect(data, liveRects(), curWorld(), [x, y, w, h], rid => gridLinesOf(rid)),
    whyNotHere: (id, x, y) => whyNotHere(data, liveRects(), id, x, y),
    shiftedRects: (rects, x, y) => shiftedRects(rects, x, y),
    onOpen: id => openRoom(id),
    onPlace: (x, y) => placeFromMap(x, y),
    onMove: (id, x, y) => applyMove(id, x, y),
    onResize: (id, w, h) => applyResize(id, w, h),
    roomTint: id => mapTintForRoom(id), // play data: deadlier rooms redder (editor/rooms/play-data.js)
    drawBadge: (g, id, rect, s) => { if (liveChecks) liveChecks.drawMapBadge(g, id, rect, s); }, // live-check problem counts
  });
  $('#room').onchange = e => { openRoom(e.target.value); e.target.blur(); };
  $('#roomsBtn').onclick = roomsBrowserDialog;
  $('#world').onchange = e => { pickWorld(e.target.value); e.target.blur(); };
  $('#new').onclick = newRoomDialog;
  $('#undo').onclick = () => undoRoom(false);
  $('#redo').onclick = () => undoRoom(true);
  $('#validate').onclick = validate;
  $('#save').onclick = () => save();
  $('#zin').onclick = () => zoomBy(1.25);
  $('#zout').onclick = () => zoomBy(1 / 1.25);
  $('#fitv').onclick = () => { fit(); cur.view = { ...view }; draw(); };
  initJumpGuides(draw); // Jump guide button (J) and legend; drawing happens in drawNow
  $('#levelGuideClose').onclick = () => { setGuideHidden(true); toast('Guide closed. Show guide (top right) brings it back.', 4000); };
  $('#levelGuideShow').onclick = () => setGuideHidden(false);
  $('#play').onclick = playHere;
  $('#export').onclick = exportJson;
  // shareFlow owns the busy button and the unchecked refusal (V7-coverage-1/2):
  // a slow check shows on the button and cannot be started twice, and a map
  // whose play checks could not run is refused, never downloaded as checked.
  $('#share').onclick = () => shareFlow($('#share'), {
    getData: async () => ({ ...(await loadData()), ...mine() }),
    proceed: async full => {
      const f = await downloadShareFile(full, { download });
      if (f) toast('Saved one file. Send it to a friend to add to their work.');
      return f;
    },
    notify: (text, ms) => toast(text, ms),
  });
  $('#import').onclick = importJson;
  $('#historyBtn').onclick = () => openHistory('Room editor', { getData: async () => ({ ...(await loadData()), ...mine() }) });
  $('#help').onclick = help;
  $('#mTiles').onclick = () => setMode('tiles');
  $('#mArt').onclick = () => setMode('art');
  for (const id of ['vGame', 'vTiles', 'vSky', 'vBack', 'vFront']) $(`#${id}`).onchange = () => draw();
  $('#gameCam').onclick = () => { gameCam = !gameCam; $('#gameCam').classList.toggle('on', gameCam); draw(); };
  $('#pasteArt').onclick = pasteItem;
  $('#reloadArt').onclick = reloadArt;
  $('#cutArt').onclick = () => setCutting(!cutting);
  const up = await serverUp();
  $('#server').innerHTML = up ? '<span style="color:var(--green)">dev server: saving on</span>' : '<span style="color:var(--red)">dev server not found: Export JSON only</span>';
  for (const b of ['#validate', '#save', '#play']) $(b).disabled = !up;
  const want = /room=([ABC]\d{1,2})/.exec(location.hash);
  const wantTile = /tile=(\d+),(\d+)/.exec(location.hash); // e.g. from the Text editor: centre this tile
  const wantArt = /mode=art/.test(location.hash) || (adoptedDraft && adoptedDraft.mode === 'art');
  const asked = location.hash; // opening the room rewrites the address: read what was asked for first
  setDirty(!!adoptedDraft);
  if (up) auto = autoSaver(() => save(true)); else $('#autosave').closest('label').hidden = true;
  liveChecks = createLiveChecks({
    chip: $('#liveChip'), stage: $('#stage'), canvas: cv, delay: 1500,
    getSections: () => mine(),
    runCheck: sections => saveSections(sections, { check: true, base: saver ? saver.base : null }),
    serverUp, isBusy: () => saveCalls > 0,
    getRoomId: () => cur && cur.id,
    toTile: (x, y) => toTile(x, y),
    marksVisible: () => mode === 'tiles',
    onProblemsChange: () => { draw(); drawMap(); },
    onProblemClick: gotoProblem,
  });
  liveChecks.start();
  resize();
  const known = id => roomExists(id);
  openRoom(adoptedDraft && known(adoptedDraft.curId) ? adoptedDraft.curId : want && known(want[1]) ? want[1] : known(lastRoom()) ? lastRoom() : 'A1');
  maybeStartTour();
  updateProgressChip();
  setBrush('#');
  if (wantArt) setMode('art');
  if (wantTile) focusTile(+wantTile[1], +wantTile[2]);
  askedFor(asked);
  markBooted(); // handlers above are bound: a queued Studio press (#new, #historyBtn) may land now
  // The Studio (or a link) asks for another place: #room=A4&mode=art&tile=3,5.
  addEventListener('hashchange', () => {
    const room = /room=([ABC]\d{1,2})/.exec(location.hash), tile = /tile=(\d+),(\d+)/.exec(location.hash);
    if (room && room[1] !== cur.id && roomExists(room[1])) openRoom(room[1]);
    const m = /mode=art/.test(location.hash) ? 'art' : 'tiles';
    if (room && m !== mode) setMode(m);
    if (tile) focusTile(+tile[1], +tile[2]);
    askedFor(location.hash);
  });
}
// The Library asks for something to place: #brush=c (a brush in the room open now) or
// #boss=counterweight (that boss in the room open now, if it is one of yours). Done once: the
// address then goes back to the room, so a reload does not do it again.
function askedFor(hash) {
  const b = /(?:^|[#&])brush=([^&]+)/.exec(hash), k = /(?:^|[#&])boss=([a-z]+)/.exec(hash), tr = /(?:^|[#&])trap=([a-z]+)/.exec(hash);
  if (!b && !k && !tr) return;
  if (b) {
    let ch = b[1];
    try { ch = decodeURIComponent(b[1]); } catch { /* keep the raw brush name */ }
    if (useBrush(ch)) toast(`Brush: ${ch.startsWith('blk:') ? ch.slice(4) : data.foes[ch] ? data.foes[ch].name : GLYPHS[ch].name}. Paint it into ${cur.id}, or open another room first.`, 4500);
    else toast('That piece is not a brush here.', 3500);
  }
  if (k) {
    if (!GAME_BOSSES.includes(k[1])) toast('That is not one of the game\'s bosses.');
    else if (!cur.isNew) {
      // A game room keeps its own boss: make a room for this one (or open one of yours and pick it under Boss fight in this room).
      bossForNewRoom = k[1];
      newRoomDialog();
      const dlg = $('#dlg');
      dlg.querySelector('h3').after(h('p', { class: 'hint boss-for', 'data-icon': 'crown' }, `This room is for ${bossLabel(k[1])}. Pick its look, then click a free spot on the map. (To put it in a room you already made, open that room and pick it under Boss fight in this room.)`));
      dlg.addEventListener('close', () => { if (!placing) bossForNewRoom = null; }, { once: true });
    }
    else setRoomBoss(k[1]);
  }
  if (tr) {
    if (!GAME_TRAPS[tr[1]]) toast('That is not one of the game\'s trap machines.');
    else if (!cur.isNew) toast(`Traps go in a room of your own: open one of yours, then add the ${GAME_TRAPS[tr[1]].name} under Traps.`, 5000);
    else addTrap(tr[1]);
  }
  location.hash = `room=${cur.id}${mode === 'art' ? '&mode=art' : ''}`;
}
boot();
