// BGL-5 (wave 4): a new room can inherit a shipped room's painted back wall by reference
// (scenery.likeWall + likeWallFit), fitted with the layer-fit modes, drawn in the game through
// the same plates the editor preview uses. Also: both gates name an unknown like room, and
// the reference survives rename (room-refs), duplicate and resize.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { room } from '../../../js/works/art/astra/world.js';
import { SCENES } from '../../../js/works/view/look.js'; // registers the like-wall painter
import { MAPS } from '../../../js/works/room-maps.js';
import { RECTS, CW, CH } from '../../../js/works/world/layout.js';
import { richGrid } from '../../../js/works/art/grid.js';
import { checkArt } from '../../../tools/works/custom-apply.mjs';
import { validateShareData } from '../../../editor/shared/share.js';
import { remapRoomRefs, unknownRoomFields } from '../../../editor/shared/room-refs.js';
import { duplicateRoomData, nextRoomId } from '../../../editor/rooms/room-duplicate.js';
import { resizeRoom } from '../../../editor/rooms/room-resize.js';

function levelOf(id, colsF = null, rowsF = null) {
  const src = MAPS[id];
  const cols = colsF || src[0].length, rows = rowsF || src.length;
  const glyph = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => src[r] && src[r][c] ? src[r][c] : '.').join(''));
  return { def: { id }, cols, rows, glyph, width: cols * 16, height: rows * 16, cracked: [] };
}
function frameOf(id, level, cam = { x: 0, y: 0 }) {
  return {
    id, level, grid: richGrid(level), cam, t: 0, view: { w: 480, h: 270 },
    opts: { parallax: 'full', detail: 'high', highContrast: false, reduceMotion: false, particles: false },
    world: { t: 0 }, noHud: true,
  };
}
function recCtx() {
  const calls = [];
  const g = {
    fillStyle: '', globalAlpha: 1, imageSmoothingEnabled: true,
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {}, beginPath() {}, rect() {}, clip() {},
    fillRect(...a) { calls.push(['fillRect', ...a]); },
    drawImage(...a) { calls.push(['drawImage', ...a]); },
    createLinearGradient() { return { addColorStop() {} }; },
  };
  return { g, calls };
}
// A fresh generic new-room scene (bare wall, as createRoom's rooms get) baked at W x H.
function newRoomBack(sceneryEntry, W = 960, H = 272, cam = { x: 0, y: 0 }) {
  const prev = CUSTOM.scenery.A9;
  CUSTOM.scenery.A9 = { items: [], ...sceneryEntry };
  try {
    const scene = room(() => {});
    const level = levelOf('A1', W / 16, H / 16);
    const f = frameOf('A9', level, cam);
    const st = scene.bake(f);
    const { g, calls } = recCtx();
    scene.back(g, f, st);
    return { calls, st };
  } finally {
    if (prev === undefined) delete CUSTOM.scenery.A9; else CUSTOM.scenery.A9 = prev;
  }
}
const a1Wall = () => SCENES.A1.bake(frameOf('A1', levelOf('A1'))).wall;

test('BGL-5: stretch draws the like room wall plate stretched over the whole new room', () => {
  const wall = a1Wall();
  assert.equal(wall.width, 480, 'A1 wall is one screen wide at native size');
  const { calls } = newRoomBack({ likeWall: 'A1', likeWallFit: 'stretch' });
  const hit = calls.find(c => c[0] === 'drawImage' && c[1] === wall);
  assert.ok(hit, `A1 wall plate drawn by reference (calls: ${calls.map(c => c[0] + ':' + (c[1] && c[1].width)).join(', ')})`);
  assert.deepEqual(hit.slice(2), [0, 0, 960, 272], 'stretched to the 2-screen room at cam 0');
  // At the right camera extreme the stretch still covers the screen (depth-1 wall).
  const { calls: callsR } = newRoomBack({ likeWall: 'A1', likeWallFit: 'stretch' }, 960, 272, { x: 480, y: 0 });
  const hitR = callsR.find(c => c[0] === 'drawImage' && c[1] === wall);
  assert.ok(hitR && hitR[2] + hitR[4] >= 480 && hitR[2] <= 0, `right camera still covered: ${JSON.stringify(hitR && hitR.slice(1))}`);
});

test('BGL-5: cover crops centred keeping shape; tile repeats the wall over the room', () => {
  const wall = a1Wall();
  const cover = newRoomBack({ likeWall: 'A1', likeWallFit: 'cover' }, 960, 544).calls.filter(c => c[0] === 'drawImage' && c[1] === wall);
  assert.equal(cover.length, 1, 'cover is one drawing');
  const [, , cx, cy, cw, ch2] = cover[0];
  assert.ok(cw >= 960 && ch2 >= 544, `cover fills 960x544: ${cw}x${ch2}`);
  assert.ok(Math.abs(cw / ch2 - 480 / 272) < 1e-9, 'cover keeps the wall aspect');
  assert.ok(Math.abs(cx - (960 - cw) / 2) < 1, 'cover is centred horizontally');
  const tile = newRoomBack({ likeWall: 'A1', likeWallFit: 'tile' }, 960, 544).calls.filter(c => c[0] === 'drawImage' && c[1] === wall);
  assert.ok(tile.length >= 1 && tile.every(c => c[4] === 480 && c[5] === 272), 'tile keeps native size');
  // Mid-room, the screen straddles two tiles: copies repeat at native spacing.
  const mid = newRoomBack({ likeWall: 'A1', likeWallFit: 'tile' }, 960, 544, { x: 240, y: 136 }).calls.filter(c => c[0] === 'drawImage' && c[1] === wall);
  const xs = [...new Set(mid.map(c => c[2]))].sort((a, b) => a - b);
  assert.ok(xs.length >= 2 && xs.some(x => x < 0) && xs.some(x => x > 0), `tile copies repeat across the screen (xs: ${xs.join(', ')})`);
});

test('BGL-5: an unknown like room falls back to the room own wall; hideWall wins over likeWall', () => {
  const unknown = newRoomBack({ likeWall: 'Z9', likeWallFit: 'stretch' });
  assert.ok(unknown.calls.some(c => c[0] === 'drawImage' && c[1] === unknown.st.wall), 'own bare wall still drawn');
  const wall = a1Wall();
  const hidden = newRoomBack({ likeWall: 'A1', likeWallFit: 'stretch', hideWall: true });
  assert.ok(!hidden.calls.some(c => c[0] === 'drawImage' && c[1] === wall), 'hideWall hides the borrowed wall too');
});

test('BGL-5: the author gate and share gate name an unknown like room and a bad fit', () => {
  const oldRooms = CUSTOM.rooms, oldScenery = CUSTOM.scenery;
  try {
    CUSTOM.rooms = {}; // The synthetic room dimensions belong only to this art fixture.
    const R = { A9: { w: 30, h: 17 }, A1: { w: 30, h: 17 } };
    const gate = sc => { CUSTOM.scenery = { A9: sc }; const e = []; checkArt(R, e); return e; };
    assert.match(gate({ items: [], likeWall: 'Z9' }).join('\n'), /likeWall 'Z9' is not a room/);
    assert.match(gate({ items: [], likeWall: 9 }).join('\n'), /likeWall must be a room id/);
    assert.match(gate({ items: [], likeWall: 'A1', likeWallFit: 'wallpaper' }).join('\n'), /likeWallFit must be once, stretch, cover or tile/);
    assert.deepEqual(gate({ items: [], likeWall: 'A1', likeWallFit: 'tile' }).filter(m => /like/.test(m)), [], 'a known like room with a fit passes');
    assert.deepEqual(gate({ items: [] }).filter(m => /like/.test(m)), [], 'no likeWall is fine');

    const base = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: { A9: { items: [], likeWall: 'Z9' } }, blocks: {}, reskins: {} };
    const shareOpts = (data) => ({
      shippedRooms: Object.keys(RECTS).filter(id => !(data.rooms || {})[id]),
      knownRooms: [...Object.keys(RECTS).filter(id => !(data.rooms || {})[id]), ...Object.keys(data.rooms || {})],
      knownSprites: [], knownBlocks: [],
    });
    assert.match(validateShareData(base, shareOpts(base)).join('\n'), /likeWall|back wall/i);
    const good = structuredClone(base); good.scenery.A9 = { items: [], likeWall: 'A2', likeWallFit: 'cover' };
    assert.deepEqual(validateShareData(good, shareOpts(good)).filter(m => /like/.test(m)), [], 'share gate accepts a known like room');
  } finally { CUSTOM.rooms = oldRooms; CUSTOM.scenery = oldScenery; }
});

test('BGL-5: the likeWall reference is sorted for rename and survives duplicate and resize', () => {
  const data = {
    rooms: { A9: { name: 'Nine', rects: [[30, 0, 1, 1]], map: Array.from({ length: CH }, () => '#'.repeat(CW)), params: {} } },
    scenery: { A9: { items: [], likeWall: 'A2', likeWallFit: 'cover' } },
    doors: [],
  };
  assert.deepEqual(unknownRoomFields(data), [], 'scenery likeWall fields are sorted, not unknown');
  const renamed = structuredClone(data);
  remapRoomRefs(renamed, new Map([['A2', 'A7']]));
  assert.equal(renamed.scenery.A9.likeWall, 'A7', 'rename follows the likeWall reference');
  assert.equal(renamed.scenery.A9.likeWallFit, 'cover');
  const dropped = structuredClone(data);
  remapRoomRefs(dropped, new Map([['A2', null]]));
  assert.equal(dropped.scenery.A9.likeWall, undefined, 'dropping the like room removes the reference, not the room');

  // The copy id is computed free: any hard-coded "far" id (A99 included) is one a busy
  // beginner's editor will eventually hand out itself (V6-beginner-1).
  const copyId = nextRoomId(data, 'A');
  const dup = structuredClone(data);
  const r = duplicateRoomData(dup, 'A9', copyId, { x: 40, y: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(dup.scenery[copyId].likeWall, 'A2', 'duplicate carries the wall reference');
  assert.equal(dup.scenery[copyId].likeWallFit, 'cover');

  const grown = structuredClone(data);
  const rr = resizeRoom(grown, RECTS, 'A9', 2, 1);
  assert.equal(rr.ok, true, JSON.stringify(rr));
  assert.equal(grown.scenery.A9.likeWall, 'A2', 'resize keeps the wall reference (fit modes re-cover the new size)');
  assert.equal(grown.scenery.A9.likeWallFit, 'cover');
});

test('V2-BG-1: a scenery entry whose only content is a borrowed wall survives merge, duplicate, resize and the gates', async () => {
  const { mergeWork } = await import('../../../editor/shared/merge.js');
  const { sceneryEntryEmpty } = await import('../../../js/works/view/layer-fit.js');
  const { readFileSync } = await import('node:fs');
  // The pure predicate the editor's tidyScenery uses:
  assert.equal(sceneryEntryEmpty({ likeWall: 'A2', likeWallFit: 'stretch' }), false, 'likeWall-only entry is content');
  assert.equal(sceneryEntryEmpty({ likeWall: 'A2' }), false);
  assert.equal(sceneryEntryEmpty({ sky: ['#000000', '#111111'] }), false, 'sky-only entry is content too');
  assert.equal(sceneryEntryEmpty({ items: [], tiles: {} }), true, 'a truly empty entry is still tidied away');
  assert.equal(sceneryEntryEmpty({ items: [{ art: 'x' }] }), false);
  const src = readFileSync(new URL('../../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  const tidy = /function tidyScenery\(\) \{([\s\S]*?)\n\}/.exec(src);
  assert.ok(tidy && tidy[1].includes('sceneryEntryEmpty'), 'tidyScenery delegates emptiness to the shared predicate');

  const empty = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
  const roomDef = { name: 'T', rects: [[30, 30, 1, 1]], map: Array.from({ length: CH }, () => '#'.repeat(CW)), params: {} };
  const theirs = {
    ...structuredClone(empty),
    rooms: { A9: roomDef },
    scenery: { A9: { likeWall: 'A2', likeWallFit: 'tile' } },
  };
  const merged = mergeWork(structuredClone(empty), theirs, { shipped: ['A1', 'A2'] });
  assert.equal(merged.data.scenery.A9?.likeWall, 'A2', 'mergeWork keeps a likeWall-only entry');
  assert.equal(merged.data.scenery.A9?.likeWallFit, 'tile');

  const data = { rooms: { A9: structuredClone(roomDef) }, scenery: { A9: { likeWall: 'A2' } }, doors: [] };
  const dup = duplicateRoomData(structuredClone(data), 'A9', nextRoomId(data, 'A'), { x: 40, y: 0 });
  assert.equal(dup.ok, true, JSON.stringify(dup));
  assert.equal(dup.scenery.likeWall, 'A2', 'duplicate carries a likeWall-only entry');
  const grown = structuredClone(data);
  const rr = resizeRoom(grown, RECTS, 'A9', 2, 1);
  assert.equal(rr.ok, true, JSON.stringify(rr));
  assert.equal(grown.scenery.A9.likeWall, 'A2', 'resize keeps a likeWall-only entry');
  const oldRooms = CUSTOM.rooms, old = CUSTOM.scenery;
  try {
    CUSTOM.rooms = data.rooms;
    CUSTOM.scenery = { A9: { likeWall: 'A2' } };
    const e = []; checkArt({ A9: { w: 30, h: 17 }, A2: { w: 60, h: 17 } }, e);
    assert.deepEqual(e.filter(m => /like|scenery/.test(m)), [], 'author gate accepts a likeWall-only entry (no items list)');
  } finally { CUSTOM.rooms = oldRooms; CUSTOM.scenery = old; }
});
