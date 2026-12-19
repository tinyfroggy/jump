// The Library (editor/library/), the game's things for reuse (editor/shared/game-things.js), the
// Room editor's "Make a level" checklist and game pieces, copying a game drawing, and the Studio's
// Play panel address. All pure: no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPRITES } from '../support/harness.mjs';
import { CATEGORIES, buildCatalog, filterCatalog, countByCategory, roomsWithGlyph, roomsWithParam, roomsWithBoss, currentMaps } from '../../editor/library/catalog.js';
import { GAME_ENEMIES, GAME_BOSSES, GAME_BOSS_INFO, GAME_TRAPS, TRAP_KINDS, trapTemplate, GAME_GUNS, NEW_ROOM_PIECES, PIECE_CHOICES, glyphPlaces, syncPieceParams, bossRoomAdvice } from '../../editor/shared/game-things.js';
import { trapErrors } from '../../tools/works/custom-apply.mjs';
import { levelChecklist, checklistProgress, standable } from '../../editor/rooms/level-checklist.js';
import { loadWayBackGame, roomWayBack } from '../../editor/rooms/way-back.js';
import { copyForEditing } from '../../editor/art/art-logic.js';
import { friendlyMessage, parseProblem } from '../../editor/rooms/live-checks-core.js';
import { WORKSPACES } from '../../editor/studio/workspaces.js';
import { ACTIONS } from '../../editor/studio/search.js';
import { FOE_OF, WORKS_HP } from '../../js/works/foes/roles.js';
import { GAME_FOE_GLYPHS } from '../../js/works/foes/glyphs.js';
import { EXTRA } from '../../js/works/foes/extra.js';
import { MAPS } from '../../js/works/room-maps.js';
import { ROOMS } from '../../js/works/rooms.js';
import { GUN_IDS } from '../../js/works/run.js';
import { dockUrl, clampDock, DOCK_MIN } from '../../editor/studio/play-dock.js';

const GAME = SPRITES; // the game's own sprite table, as the Library reads it in the browser

test('game things: every enemy the game ships is in the list, with its sprite and health', () => {
  assert.deepEqual(Object.keys(GAME_ENEMIES).sort(), [...GAME_FOE_GLYPHS].sort()); // the game's glyphs; 1-9 and spare capitals: your own
  for (const [ch, g] of Object.entries(GAME_ENEMIES)) {
    assert.equal(g.sprite, FOE_OF[ch], ch);
    const extra = EXTRA[g.sprite.replace(/^wk_/, '')];
    const hp = WORKS_HP[g.sprite] || (extra && extra.hp);
    if (hp) assert.equal(g.hp, hp, `${g.name} health`);
  }
});

test('game things: every game boss, mini bosses included, each in its own room if it has one', () => {
  assert.deepEqual(Object.keys(GAME_BOSS_INFO).sort(), [...GAME_BOSSES].sort());
  for (const [id, b] of Object.entries(GAME_BOSS_INFO)) if (b.room !== null) assert.equal(ROOMS[b.room].boss, id, `${id} lives in ${b.room}`);
  assert.equal(GAME_BOSS_INFO.vesper.room, null, 'the Vesper Regent has no hall of its own yet');
  // The four optional mini bosses (the vessel fights) are reusable like the story bosses.
  for (const id of ['weighmaster', 'matron', 'abbess', 'scrivener']) {
    assert.ok(GAME_BOSSES.includes(id), `${id} can fight in a room of yours`);
    assert.equal(GAME_BOSS_INFO[id].mini, true, `${id} is marked a mini boss`);
    assert.ok(SPRITES[GAME_BOSS_INFO[id].sprite], `${id} has a picture for its card`);
  }
  assert.deepEqual(Object.keys(GAME_GUNS), GUN_IDS);
});

test('game traps: the three machines have pictures, and a fresh one is well-formed', () => {
  assert.deepEqual(TRAP_KINDS, ['metronome', 'lantern', 'bell']);
  for (const kind of TRAP_KINDS) {
    assert.ok(SPRITES[GAME_TRAPS[kind].sprite], `${kind} has a picture`);
    // The editor's starting trap passes the author tool's own checks for a normal room.
    assert.deepEqual(trapErrors('Z9', [trapTemplate(kind, 60, 17)], { w: 60, h: 17 }), [], `${kind} template`);
    assert.ok(trapErrors('Z9', [{ kind: 'laser', c: 1, r: 1 }], { w: 60, h: 17 }).length, 'an unknown machine is refused');
    assert.ok(trapErrors('Z9', [{ kind: 'metronome', c: 1, r: 1, row: 1, bands: [[9, 9]] }], { w: 60, h: 17 }).length, 'a bad band is refused');
  }
});

test('game pieces: one setting per piece, in reading order, kept when still valid', () => {
  const map = ['..n..g', '.m..n.', 'i.....'];
  assert.deepEqual(glyphPlaces(map, 'n'), [[2, 0], [4, 1]]);
  const first = syncPieceParams({}, map);
  assert.equal(first.changed, true);
  assert.equal(first.params.n.length, 2);
  assert.equal(first.params.g.length, 1);
  assert.equal(first.params.m.length, 1);
  assert.equal(first.params.i.length, 1);
  for (const ch of ['n', 'g', 'm', 'i']) assert.equal(first.params[ch][0], PIECE_CHOICES[ch][0].id);
  // A choice made stays; a third person gets the first choice; nothing changed means no save.
  const chosen = { ...first.params, n: [first.params.n[0], PIECE_CHOICES.n.at(-1).id] };
  assert.equal(syncPieceParams(chosen, map).changed, false);
  const more = syncPieceParams(chosen, [...map, 'n.....']);
  assert.deepEqual(more.params.n, [chosen.n[0], chosen.n[1], PIECE_CHOICES.n[0].id]);
  // A piece painted over loses its setting; a setting the game does not know is replaced.
  assert.equal('g' in syncPieceParams(chosen, ['..n...', '.m..n.', 'i.....']).params, false);
  assert.equal(syncPieceParams({ g: ['laser'] }, map).params.g[0], PIECE_CHOICES.g[0].id);
  assert.ok(NEW_ROOM_PIECES.includes('K') && NEW_ROOM_PIECES.includes('G'));
});

test('game bosses in your rooms: the advice says what the room still needs', () => {
  assert.deepEqual(bossRoomAdvice(null, ['....']), []);
  assert.deepEqual(bossRoomAdvice('clerk', ['....']).map(a => a.id), ['anchor', 'gates']);
  assert.deepEqual(bossRoomAdvice('clerk', ['.K.G']).map(a => a.id), []);
  assert.deepEqual(bossRoomAdvice('registrar', ['KK.G']).map(a => a.id), ['anchors']);
  const p = parseProblem("A9: unknown boss 'dragon'");
  assert.equal(p.kind, 'unknown-boss');
  assert.equal(p.room, 'A9');
  assert.match(friendlyMessage(p), /'dragon' is not one of the game's bosses/);
});

test('make a level: steps tick off as the room grows', async () => {
  const empty = Array(10).fill('.'.repeat(20));
  let steps = levelChecklist({ map: empty });
  assert.deepEqual(steps.map(s => s.id), ['door', 'floor', 'way-back', 'enemy', 'danger', 'rest', 'reward', 'save', 'play']);
  assert.match(steps[0].hint, /unreachable/, 'a doorless room says plainly that nobody can reach it');
  let p = checklistProgress(steps);
  assert.deepEqual([p.done, p.total, p.next.id], [0, 5, 'door']);

  const room = [...Array(7).fill('.'.repeat(20)), '..c....^...r...o....', '#'.repeat(20), '#'.repeat(20)];
  assert.equal(standable(room), 19); // the spike stands on rock: not ground to stand on
  const game = await loadWayBackGame();
  const wayBack = roomWayBack(game, { map: room, doorways: [{ side: 'L', wall: 0, a: 3, b: 6 }] });
  steps = levelChecklist({ map: room, doors: 1, wayBack, saved: true, played: true });
  p = checklistProgress(steps);
  assert.deepEqual([p.done, p.total, p.next], [5, 5, null]);
  assert.ok(steps.every(s => s.done));

  // Your own enemies count; a boss adds the anchor and the gates.
  const mine = [...Array(8).fill('.'.repeat(20)).slice(0, 7), '.....1..............', '#'.repeat(20), '#'.repeat(20)];
  assert.equal(levelChecklist({ map: mine }).find(s => s.id === 'enemy').done, false);
  assert.equal(levelChecklist({ map: mine, foeGlyphs: ['1'] }).find(s => s.id === 'enemy').done, true);
  const boss = levelChecklist({ map: room, doors: 1, wayBack, boss: 'counterweight', saved: true, played: true });
  assert.deepEqual(boss.filter(s => !s.done).map(s => s.id), ['boss-anchor', 'boss-gates']);
  assert.equal(checklistProgress(boss).next.fix.brush, 'K');

  // The way-back step runs the game's physics: a deep pit under the door with no climb back
  // is flagged; the same pit with steps every few rows is not. (Door opening in the left wall.)
  const pit = (stairs) => {
    const W = 30, H = 51, g = Array.from({ length: H }, () => Array(W).fill('.'));
    for (let c = 0; c < W; c++) { g[0][c] = '#'; g[H - 1][c] = '#'; g[H - 2][c] = '#'; }
    for (let r = 0; r < H; r++) { g[r][0] = '#'; g[r][W - 1] = '#'; }
    g[8][0] = g[9][0] = g[10][0] = g[11][0] = '.';
    for (let c = 1; c <= 6; c++) g[12][c] = '='; // the ledge just inside the door
    if (stairs) for (let r = H - 5; r >= 5; r -= 3) for (let c = 2; c <= W - 3; c++) g[r][c] = '=';
    return g.map(l => l.join(''));
  };
  const [deep, stepped] = [false, true].map(s => roomWayBack(game, { map: pit(s), doorways: [{ side: 'L', wall: 0, a: 8, b: 11 }] }));
  assert.ok(deep.pockets.length > 0, 'a deep pit under the door is a pocket');
  assert.equal(stepped.pockets.length, 0, 'steps back up remove the pocket');
  assert.equal(levelChecklist({ map: pit(false), doors: 1, wayBack: deep }).find(s => s.id === 'way-back').done, false);
  assert.equal(levelChecklist({ map: pit(true), doors: 1, wayBack: stepped }).find(s => s.id === 'way-back').done, true);

  // The gate warning is visible whenever a gate is painted (boss or not), and clears
  // once it seals: saving stays free throughout (wave 3 — warning, not a refusal).
  const loneGate = [...Array(4).fill('.'.repeat(20)), '.....G..............', '#'.repeat(20), '#'.repeat(20)];
  const gateStep = levelChecklist({ map: loneGate, doors: 1 }).find(s => s.id === 'boss-gates');
  assert.ok(gateStep, 'a painted gate shows the warning step even without a boss yet');
  assert.equal(gateStep.done, false);
  assert.equal(gateStep.optional, true, 'without a boss it advises, it does not block the must-do steps');
  assert.match(gateStep.hint, /does not seal yet/, 'the warning says the gate does not seal yet');
  const sealedGate = loneGate.map((l, r) => {
    if (r === 2) return l.slice(0, 5) + '#' + l.slice(6); // rock above the gate column
    if (r === 3) return l.slice(0, 5) + 'G' + l.slice(6); // gate column rows 3-4, floor below
    return l;
  });
  assert.equal(levelChecklist({ map: sealedGate, doors: 1 }).find(s => s.id === 'boss-gates').done, true, 'rock past both ends seals it and clears the warning');
});

test('copy a game drawing: a deep copy, the white hit flash frame dropped', () => {
  const src = { palette: { a: '#123456', w: '#ffffff' }, frames: [['aa', 'a.'], ['.a', 'aa'], ['ww', 'w.']], fps: 8 };
  // A game enemy's flash frame is a white silhouette over transparency (ART-5): the game-copy
  // path opts into dropping it; copyForEditing's default keeps partly transparent frames.
  assert.equal(copyForEditing(src).flash, false, 'default copyForEditing does not call a partly transparent white frame a flash');
  const { sprite, flash } = copyForEditing(src, { allowGameFlash: true });
  assert.equal(flash, true);
  assert.equal(sprite.frames.length, 2);
  assert.equal(sprite.fps, 8);
  sprite.frames[0][0] = 'zz';
  assert.equal(src.frames[0][0], 'aa');
  const still = copyForEditing({ palette: { a: '#123456' }, frames: [['a']] });
  assert.equal(still.flash, false);
  assert.equal(still.sprite.frames.length, 1);
  // Wave 3 (V1-ARTANIM-2): no fps is invented for a source that names none -- the copy then
  // plays at the game's speeds until the artist sets a timing in the editor.
  assert.equal(still.sprite.fps, undefined);
});

test('library: everything the game ships is in it, with where it is used', () => {
  const cat = buildCatalog({ data: {}, maps: MAPS, rooms: ROOMS, game: GAME });
  const counts = countByCategory(cat);
  for (const c of CATEGORIES) assert.ok(c.id in counts, c.id);
  assert.equal(cat.filter(e => e.cat === 'enemies').length, Object.keys(GAME_ENEMIES).length);
  assert.equal(cat.filter(e => e.cat === 'bosses').length, GAME_BOSSES.length);
  assert.equal(counts.drawings, 0);
  for (const c of ['blocks', 'items', 'pieces', 'people', 'hero', 'weapons', 'art', 'traps']) assert.ok(counts[c] > 0, c);
  // The Traps section: the three machines (addable to your own rooms) and the hazard tiles.
  for (const kind of TRAP_KINDS) {
    const t = cat.find(e => e.id === `trap:${kind}`);
    assert.ok(t, `trap ${kind} is in the Library`);
    assert.ok(t.usedIn.includes('B14'), `${kind} is used in B14`);
    assert.ok(t.actions.some(a => a.view === 'rooms' && a.inner === `trap=${kind}`), `${kind} can be added to a room`);
  }
  for (const ch of ['^', 'v', '<', '>', '~', '%']) assert.ok(cat.some(e => e.id === `trap-tile:${ch}`), `hazard ${ch} is in Traps`);
  for (const id of ['weighmaster', 'matron', 'abbess', 'scrivener']) {
    const b = cat.find(e => e.id === `boss:${id}`);
    assert.ok(b, `${id} is in the Library's Bosses`);
    assert.match(b.sub, /Mini boss/, `${id} is labelled a mini boss`);
  }
  for (const e of cat) if (e.art && e.art.key && e.art.from === 'game') assert.ok(SPRITES[e.art.key], `${e.id} shows ${e.art.key}`);
  assert.equal(new Set(cat.map(e => e.id)).size, cat.length, 'ids are unique');

  const cw = cat.find(e => e.id === 'boss:counterweight');
  assert.deepEqual(cw.usedIn, ['B6']);
  assert.ok(cw.actions.some(a => a.view === 'rooms' && a.inner === 'boss=counterweight'));
  const salvager = cat.find(e => e.id === 'enemy:c');
  assert.deepEqual(salvager.usedIn, roomsWithGlyph(MAPS, 'c'));
  assert.ok(salvager.usedIn.length > 0);
  assert.deepEqual(salvager.actions.map(a => a.id).slice(0, 2), ['place', 'copy']);
  for (const e of cat) for (const a of e.actions) {
    assert.ok(a.view && a.label, `${e.id}: ${a.id}`);
    assert.equal(e.actions.filter(b => b.id === a.id).length, 1, `${e.id}: one ${a.id}`);
  }
});

test('library: your things are in it, and redrawn game art says so', () => {
  const data = {
    rooms: { A9: { name: 'Mine', map: ['.c..1', '#####'], boss: 'clerk' } },
    sprites: { blob: { kind: 'enemy', palette: { a: '#fff' }, frames: [['a']] }, my_eye: { kind: 'enemy', palette: { a: '#fff' }, frames: [['a']] } },
    foes: { 1: { name: 'Blob', base: 'crawler', hp: 3, sprite: 'blob' } },
    reskins: { wk_eye: 'my_eye' },
  };
  const maps = currentMaps(data, MAPS);
  assert.deepEqual(maps.A9, ['.c..1', '#####']);
  // The fixture owns glyph 1. Real maps can assign it to a different custom enemy.
  const cat = buildCatalog({ data, maps: { A1: ['.c.'] }, rooms: ROOMS, game: GAME });
  const blob = cat.find(e => e.id === 'foe:1');
  assert.equal(blob.mine, true);
  assert.deepEqual(blob.usedIn, ['A9']);
  assert.ok(cat.find(e => e.id === 'enemy:c').usedIn.includes('A9'));
  assert.ok(cat.find(e => e.id === 'boss:clerk').usedIn.includes('A9'));
  assert.equal(cat.find(e => e.id === 'enemy:e').art.from, 'mine');
  assert.equal(countByCategory(cat).drawings, 2);

  assert.deepEqual(filterCatalog(cat, { only: 'mine' }).map(e => e.id).filter(id => id === 'foe:1' || id === 'enemy:e').sort(), ['enemy:e', 'foe:1']);
  assert.ok(!filterCatalog(cat, { only: 'game' }).some(e => e.mine));
  assert.deepEqual(filterCatalog(cat, { cat: 'enemies', query: 'blob' }).map(e => e.id), ['foe:1']);
  assert.ok(filterCatalog(cat, { query: 'bell hound' }).some(e => e.id === 'enemy:d'));
  assert.deepEqual(roomsWithBoss({ A9: { boss: 'clerk', params: {} } }, 'clerk'), ['A9']);
  assert.deepEqual(roomsWithParam({ A9: { params: { g: ['rpg'] } }, B1: { params: {} } }, 'g', 'rpg'), ['A9']);
});

test('studio: the Library is part of World, Search and Home point to it', () => {
  assert.ok(WORKSPACES.find(w => w.id === 'world').views.some(v => v.id === 'library'), 'the Library is a World view, next to Rooms');
  assert.ok(!WORKSPACES.some(w => w.id === 'library'), 'no separate Library workspace in the rail');
  assert.ok(ACTIONS.some(a => a.view === 'library'));
  assert.ok(ACTIONS.some(a => a.id === 'make-level' && a.view === 'rooms' && a.click === '#new'));
});

test('V1-studio-2: Other game art cards carry plain names, never a bare sprite key', () => {
  const cat = buildCatalog({ data: {}, maps: MAPS, rooms: ROOMS, game: GAME });
  const art = cat.filter(e => e.cat === 'art');
  assert.ok(art.length > 0, 'the Other game art kind has cards');
  for (const e of art) {
    const key = e.id.replace(/^art:/, '');
    assert.notEqual(e.label, key, `${key} is humanized, not shown raw`);
    assert.doesNotMatch(e.label, /^[a-z]+_[a-z_]+$/, `${key} label "${e.label}" is not a snake_case key`);
    assert.ok(e.sub.includes(key), `${key} stays findable as subtext ("${e.sub}")`);
  }
});

test('studio play panel: the game starts in the room, embedded, newest maps', () => {
  assert.equal(dockUrl('A4', { v: 3 }), '../?playtest=A4&embed=1&v=3');
  assert.equal(dockUrl('A9', { grant: 'none', v: 1 }), '../?playtest=A9&grant=none&embed=1&v=1');
  assert.equal(dockUrl(null, { embed: false }), '../?playtest=A1');
  assert.equal(clampDock(100, 1600), DOCK_MIN);
  assert.equal(clampDock(5000, 1600), 1120);
  assert.equal(clampDock(600, 1600), 600);
  assert.equal(clampDock(900, 300), DOCK_MIN);
});
