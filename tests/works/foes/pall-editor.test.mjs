// The Pall Worm (W): a grounded 26 x 24 foe resting on its glyph's row (bottom = (row + 1) * 16,
// js/works/run.js parseRoom). The editors list it like the other floor foes, and the author tool
// refuses a placement whose body touches rock or the room edge, or that has no floor under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGroundBodies, GROUND_BODIES, allowedGlyphs } from '../../../tools/works/custom-apply.mjs';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { worksSim } from '../../support/works-kit.mjs';
import { enemyKindDef } from '../../../js/entities/enemy.js';
import '../../../js/works/foes/extra.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { forgetArt } from '../../../js/works/custom/art.js';
import { FOES } from '../../../js/works/art/actors.js';

// A room grid like tools/works/world.mjs RoomGrid, except that out-of-range reads throw as a real one can.
function grid(w, h, put = {}) {
  const rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [key, ch] of Object.entries(put)) { const [c, r] = key.split(',').map(Number); rows[r][c] = ch; }
  return { w, h, at: (c, r) => { if (c < 0 || c >= w || r < 0 || r >= h) throw new Error(`read outside ${c},${r}`); return rows[r][c]; } };
}
const floor = (w, r) => Object.fromEntries(Array.from({ length: w }, (_, c) => [`${c},${r}`, '#']));
const check = R => { const errors = []; checkGroundBodies(R, errors); return errors; };

test('the editors list the Pall Worm like the other floor foes', () => {
  assert.deepEqual(GROUND_BODIES.W, [26, 24]);
  assert.equal(GLYPHS.W.group, 'foe');
  assert.equal(GLYPHS.W.sprite, 'wk_pall');
  assert.ok(!GLYPHS.W.air, 'it rests on the floor');
  assert.equal(FOE_KINDS.wk_pall, 'Pall Worm');
  assert.ok(allowedGlyphs().has('W'), 'a painted room may hold W');
  assert.ok(GLYPHS.d && FOE_KINDS.wk_hound, 'the Bell Hound is still there');
});

test('the shipped map has exactly one W: A2 col 30 row 15, rock floor at y 256', () => {
  const found = [];
  for (const [id, rows] of Object.entries(MAPS)) rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'W') found.push(`${id}:${c},${r}`); }));
  assert.deepEqual(found, ['A2:30,15']);
  assert.equal(MAPS.A2[16][30], '#');
  assert.equal((15 + 1) * 16, 256);
  assert.equal(GLYPHS.W.color, '#b3a8b8', 'its editor colour');
});

test('the Pall Worm in A2 builds as one 26 x 24 foe resting on the floor at y 256', () => {
  const s = worksSim('A2');
  s.idle();
  const all = s.world.enemies.filter(e => e.kind === 'wk_pall');
  assert.equal(all.length, 1);
  const e = all[0];
  assert.equal(e.w, 26);
  assert.equal(e.h, 24);
  assert.equal(e.hp, 6);
  assert.equal(e.y + e.h, 256, 'feet on the floor row');
  assert.equal(e.x + e.w / 2, 30 * 16 + 8, 'centred on col 30');
  assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'it does not start inside rock');
});

test('a pall on a floor with open air for its 26 x 24 body is valid', () => {
  // body: x 59..85 -> cols 3-5, y 56..80 -> rows 3-4
  assert.deepEqual(check({ T1: grid(8, 5, { '2,3': 'W', ...floor(8, 4) }) }), []);
  assert.deepEqual(check({ T1: grid(8, 5, { '2,3': 'W', '2,4': '=' }) }), []); // a plank is a floor too
  // rock just outside the body box (2 tiles away sideways, 2 tiles above) does not matter
  assert.deepEqual(check({ T1: grid(9, 6, { '4,4': 'W', ...floor(9, 5), '1,4': '#', '7,4': '#', '4,2': '#' }) }), []);
});

test('rock inside the body box is refused', () => {
  // glyph at 4,4: body spans cols 3-5, rows 3-4
  for (const at of ['3,4', '5,4', '3,3', '4,3', '5,3']) {
    const errors = check({ T1: grid(9, 6, { '4,4': 'W', ...floor(9, 5), [at]: '#' }) });
    assert.equal(errors.length, 1, at);
    assert.match(errors[0], new RegExp(`^T1: W at 4,4 needs 26 x 24 px of open air; ${at} is '#'`));
  }
});

test('a missing floor under the worm is refused', () => {
  for (const put of [{}, { '4,5': '^' }, { '4,5': '~' }]) {
    const errors = check({ T1: grid(9, 6, { '4,4': 'W', ...put }) });
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^T1: W at 4,4 needs floor under it; 4,5 is /);
  }
});

test('the bottom row of the room and clipped bodies are refused without reading outside the map', () => {
  const errors = check({ T1: grid(9, 6, { '4,5': 'W' }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /needs floor under it; 4,6 is outside the room/);
  for (const [c, out] of [[0, '-1,'], [8, '9,']]) {
    const e = check({ T1: grid(9, 6, { [`${c},4`]: 'W', ...floor(9, 5) }) });
    assert.equal(e.length, 1, `${c}`);
    assert.ok(e[0].includes(`${out}`) && e[0].includes('is outside the room'), e[0]);
  }
  const top = check({ T1: grid(9, 6, { '4,0': 'W', '4,1': '#' }) });
  assert.equal(top.length, 1);
  assert.match(top[0], /4,-1 is outside the room|3,-1 is outside the room/);
});

test('every glyph is judged on its own and errors name the room', () => {
  const errors = check({ A: grid(9, 6, { '4,4': 'W', ...floor(9, 5) }), B: grid(9, 6, { '4,4': 'W', '3,5': '#', '5,5': '#' }) });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^B: W at 4,4 needs floor under it/);
});

// --- render routing: a custom reskin of the Pall Worm, and the floor cracks it must keep -----------
// A browser-less stand-in: canvases that only carry a size, and a context that records the sprite draw.
function withReskin(kind, rows, fn) {
  const savedDoc = globalThis.document, savedSprites = CUSTOM.sprites, savedReskins = CUSTOM.reskins;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) };
  CUSTOM.sprites = { test_art: { frames: [rows], palette: { x: '#ffffff' } } };
  CUSTOM.reskins = { [kind]: 'test_art' };
  forgetArt();
  try { return fn(); } finally {
    CUSTOM.sprites = savedSprites; CUSTOM.reskins = savedReskins;
    if (savedDoc === undefined) delete globalThis.document; else globalThis.document = savedDoc;
    forgetArt();
  }
}
const recorder = () => { const log = []; return { log, g: { save() {}, restore() {}, scale() {}, rotate() {}, translate: (x, y) => log.push(['at', x, y]), drawImage: () => log.push(['draw']) } }; };
const ROWS = Array.from({ length: 20 }, () => 'x'.repeat(10)); // a 10 x 20 drawing
const drawnAt = (kind, e) => withReskin(kind, ROWS, () => {
  const { g, log } = recorder();
  enemyKindDef(kind).render(g, { hurtT: 0, animT: 0, dir: 1, ...e }, {});
  return log.find(l => l[0] === 'at');
});

test('a custom reskin of the Pall Worm stands on the body bottom, not in the air', () => {
  const body = { x: 100, y: 50, w: 26, h: 24 };
  assert.deepEqual(drawnAt('wk_pall', body), ['at', 113, 50 + 24 - 10 + 1], 'aligned to its feet');
});

test('wk_pall calls FOES.wk_pall.warning(g, e) once after its drawing, for any drawing path', () => {
  const saved = FOES.wk_pall;
  try {
    const calls = [];
    const stub = Object.assign(() => false, { warning: (...a) => calls.push(['warning', ...a]) });
    FOES.wk_pall = stub;
    const e = { x: 100, y: 50, w: 26, h: 24, hurtT: 0, animT: 0, dir: 1, state: 'mark' };
    // custom reskin: the world-space floor cracks are drawn after the drawing
    withReskin('wk_pall', ROWS, () => {
      const { g } = recorder();
      const spy = { ...g, drawImage: () => calls.push(['draw']) };
      enemyKindDef('wk_pall').render(spy, e, {});
      assert.deepEqual(calls.map(c => c[0]), ['draw', 'warning']);
      assert.equal(calls[1][2], e, 'it gets the foe');
    });
    // no override: the real art path still calls it, exactly once
    calls.length = 0;
    enemyKindDef('wk_pall').render(recorder().g, e, {});
    assert.equal(calls.filter(c => c[0] === 'warning').length, 1);
    // other foes never call it
    calls.length = 0;
    enemyKindDef('wk_hound').render(recorder().g, { ...e, state: 'idle' }, {});
    assert.equal(calls.length, 0);
  } finally { if (saved === undefined) delete FOES.wk_pall; else FOES.wk_pall = saved; }
});
