// The Bell Hound (d): a grounded 30 x 22 foe standing on its glyph's row (bottom = (row + 1) * 16, run.js
// parseRoom). The editors list it like the Veil Saint, and the author tool refuses a placement whose body
// touches rock or the room edge, or that has no floor under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGroundBodies, GROUND_BODIES, allowedGlyphs } from '../../../tools/works/custom-apply.mjs';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { worksSim } from '../../support/works-kit.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';

// A room grid like tools/works/world.mjs RoomGrid, except that out-of-range reads throw as a real one can.
function grid(w, h, put = {}) {
  const rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [key, ch] of Object.entries(put)) { const [c, r] = key.split(',').map(Number); rows[r][c] = ch; }
  return { w, h, at: (c, r) => { if (c < 0 || c >= w || r < 0 || r >= h) throw new Error(`read outside ${c},${r}`); return rows[r][c]; } };
}
const floor = (w, r) => Object.fromEntries(Array.from({ length: w }, (_, c) => [`${c},${r}`, '#']));
const check = R => { const errors = []; checkGroundBodies(R, errors); return errors; };

test('the editors list the Bell Hound like the Veil Saint', () => {
  assert.deepEqual(GROUND_BODIES.d, [30, 22]);
  assert.equal(GLYPHS.d.group, 'foe');
  assert.equal(GLYPHS.d.sprite, 'wk_hound');
  assert.ok(!GLYPHS.d.air, 'it walks the floor');
  assert.equal(FOE_KINDS.wk_hound, 'Bell Hound');
  assert.ok(allowedGlyphs().has('d'), 'a painted room may hold d');
  assert.ok(GLYPHS.z && FOE_KINDS.wk_veil, 'the Veil Saint is still there');
});

test('the shipped map has exactly one hound: A7 col 27 row 29, rock floor at y 480', () => {
  const found = [];
  for (const [id, rows] of Object.entries(MAPS)) rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'd') found.push(`${id}:${c},${r}`); }));
  assert.deepEqual(found, ['A7:27,29']);
  assert.equal(MAPS.A7[30][27], '#');
  assert.equal((29 + 1) * 16, 480);
});

test('a hound on a floor with open air for its 3 x 2 tile body is valid', () => {
  // body: x 345..375 -> cols 21-23, y 234..256 -> rows 14-15
  assert.deepEqual(check({ T1: grid(8, 5, { '2,3': 'd', ...floor(8, 4) }) }), []);
  assert.deepEqual(check({ T1: grid(8, 5, { '2,3': 'd', '2,4': '=' }) }), []); // a plank is a floor too
  // rock just outside the body box (2 tiles away sideways, 2 tiles above) does not matter
  assert.deepEqual(check({ T1: grid(9, 6, { '4,4': 'd', ...floor(9, 5), '1,4': '#', '7,4': '#', '4,2': '#' }) }), []);
});

test('rock inside the body box is refused', () => {
  // glyph at 4,4: body spans cols 3-5 (x 57..87 -> 3..5), rows 3-4 (y 58..80 -> 3..4)
  for (const at of ['3,4', '5,4', '3,3', '4,3', '5,3']) {
    const errors = check({ T1: grid(9, 6, { '4,4': 'd', ...floor(9, 5), [at]: '#' }) });
    assert.equal(errors.length, 1, at);
    assert.match(errors[0], new RegExp(`^T1: d at 4,4 needs 30 x 22 px of open air; ${at} is '#'`));
  }
});

test('a missing floor under the hound is refused', () => {
  for (const put of [{}, { '4,5': '^' }, { '4,5': '~' }]) {
    const errors = check({ T1: grid(9, 6, { '4,4': 'd', ...put }) });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^T1: d at 4,4 needs floor under it; 4,5 is /);
  }
});

test('the bottom row of the room and clipped bodies are refused without reading outside the map', () => {
  const errors = check({ T1: grid(9, 6, { '4,5': 'd' }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /needs floor under it; 4,6 is outside the room/);
  for (const [c, out] of [[0, '-1,'], [8, '9,']]) {
    const e = check({ T1: grid(9, 6, { [`${c},4`]: 'd', ...floor(9, 5) }) });
    assert.equal(e.length, 1, `${c}`);
    assert.ok(e[0].includes(`${out}`) && e[0].includes('is outside the room'), e[0]);
  }
  const top = check({ T1: grid(9, 6, { '4,0': 'd', '4,1': '#' }) });
  assert.equal(top.length, 1);
  assert.match(top[0], /4,-1 is outside the room|3,-1 is outside the room/);
});

test('every glyph is judged on its own and errors name the room', () => {
  const errors = check({ A: grid(9, 6, { '4,4': 'd', ...floor(9, 5) }), B: grid(9, 6, { '4,4': 'd', '3,5': '#', '5,5': '#' }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^B: d at 4,4 needs floor under it/);
});

// --- a hound on planks really hunts (houndRoom counts a one-way plank as floor) ----------------------
// Real Works sim. Planks (= tiles) are not solid, so a floor test with isSolidAt alone saw "no floor"
// and the hound stood still on them forever. Rooms are 60 x 17 tiles; planks at row 12 (top y 192).
const PLANK_TOP = 12 * 16;
function hall(put) {
  const g = Array.from({ length: 17 }, (_, r) => (r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  g[15][4] = 'P';
  put(g);
  return g.map(r => r.join(''));
}
const planks = (g, c0, c1) => { for (let c = c0; c <= c1; c++) g[12][c] = '='; };
// ZD1 planks cols 20..33 (x 320..544), hound on them at col 28
// ZD2 the same, plus a stone pillar across a 3-tile gap (cols 37..39, top at the plank height)
const rooms = {
  ZD1: hall(g => { planks(g, 20, 33); g[11][28] = 'd'; }),
  ZD2: hall(g => { planks(g, 20, 33); for (let c = 37; c <= 39; c++) for (let r = 12; r <= 15; r++) g[r][c] = '#'; g[11][28] = 'd'; }),
};
let cell = 200;
for (const [id, map] of Object.entries(rooms)) {
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map };
  RECTS[id] = [[cell, 40, 2, 1]];
  cell += 3;
}
// The player stands on the plank row at `playerCol`, unhurtable so a rush cannot push it off.
function plankSim(room, playerCol) {
  const s = worksSim(room);
  s.idle();
  const e = s.world.enemies.find(k => k.kind === 'wk_hound');
  assert.ok(e, `${room} has a hound`);
  s.at(playerCol, PLANK_TOP);
  s.p.iframeT = 99; s.p.invulnT = 99;
  return { s, e };
}
// Steps up to `max` times, records the hound's states, its x extent and that its feet never leave the planks.
function watchHound(s, e, max) {
  const seen = [], span = { left: Infinity, right: -Infinity };
  for (let i = 0; i < max; i++) {
    s.step(1);
    if (!seen.includes(e.state)) seen.push(e.state);
    span.left = Math.min(span.left, e.x); span.right = Math.max(span.right, e.x + e.w);
    assert.ok(!e.dead, 'the hound never falls out of the world');
    assert.ok(e.y + e.h <= PLANK_TOP + 0.5, `feet stay on the planks (bottom ${e.y + e.h})`);
  }
  return { seen, span };
}

test('on planks the hound stalks, crouches, rushes and recovers, and moves toward the player', () => {
  const { s, e } = plankSim('ZD1', 21);
  const x0 = e.x;
  const { seen, span } = watchHound(s, e, 600);
  for (const st of ['stalk', 'crouch', 'rush', 'recover']) assert.ok(seen.includes(st), `reached ${st}: ${seen}`);
  assert.ok(span.left < x0 - 60, `it walked and rushed left (from ${x0} to ${span.left})`);
  assert.ok(span.left >= 320 - 2, 'and stayed on the planks (left end x 320)');
});

// Contract change (smart-enemy-ai): the 3-tile gap from the planks (end x544) to the
// pillar (x592) is inside the hound's leap profile, so it leaps it on a nav arc instead
// of stopping at the edge. It still never WALKs off — watchHound pins its feet at or
// above the plank/pillar top the whole run.
test('at the end of the planks it leaps the gap to the pillar, never walking off', () => {
  const { s, e } = plankSim('ZD2', 38); // player on the pillar, level, in sight (x 592..)
  const { seen, span } = watchHound(s, e, 900);
  assert.ok(seen.includes('stalk'), 'it hunts');
  assert.ok(span.right > 592, `it leapt the gap onto the pillar (front reached ${span.right})`);
  assert.ok(e.grounded && e.y + e.h <= PLANK_TOP + 0.5, 'and is still standing on a plank or the pillar top');
});

test('a rush toward the end of the planks stops before the edge', () => {
  const { s, e } = plankSim('ZD2', 33); // player on the last plank: floor ahead is long enough to crouch, shorter than a full rush
  const { seen, span } = watchHound(s, e, 900);
  for (const st of ['crouch', 'rush', 'recover']) assert.ok(seen.includes(st), `reached ${st}: ${seen}`);
  assert.ok(span.right <= 544 + 2, `front edge never passes the plank end (x 544): ${span.right}`);
  assert.ok(e.grounded, 'still grounded on the planks');
});

test('a hound on stone still hunts exactly as before (planks did not change stone)', () => {
  ROOMS.ZD3 = { name: 'Test ZD3', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: hall(g => { for (let c = 20; c <= 33; c++) g[12][c] = '#'; g[11][28] = 'd'; }) };
  RECTS.ZD3 = [[cell, 40, 2, 1]];
  const { s, e } = plankSim('ZD3', 21);
  const { seen } = watchHound(s, e, 600);
  for (const st of ['stalk', 'crouch', 'rush', 'recover']) assert.ok(seen.includes(st), `reached ${st}: ${seen}`);
});
