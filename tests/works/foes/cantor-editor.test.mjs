// The Marrow Cantor (b): a grounded mage with a 24 x 40 body standing on its glyph's row. The editors list it
// beside the Bell Hound, the author tool judges it with checkGroundBodies, and the shipped map holds one,
// on the plank run in B2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGroundBodies, GROUND_BODIES, allowedGlyphs } from '../../../tools/works/custom-apply.mjs';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { MAPS } from '../../../js/works/room-maps.js';

function grid(w, h, put = {}) {
  const rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [key, ch] of Object.entries(put)) { const [c, r] = key.split(',').map(Number); rows[r][c] = ch; }
  return { w, h, at: (c, r) => { if (c < 0 || c >= w || r < 0 || r >= h) throw new Error(`read outside ${c},${r}`); return rows[r][c]; } };
}
const floor = (w, r) => Object.fromEntries(Array.from({ length: w }, (_, c) => [`${c},${r}`, '#']));
const check = R => { const errors = []; checkGroundBodies(R, errors); return errors; };

test('the editors list the Marrow Cantor as a ground foe and the hound is untouched', () => {
  assert.deepEqual(GROUND_BODIES.b, [24, 40]);
  assert.deepEqual(GROUND_BODIES.d, [30, 22]);
  assert.equal(GLYPHS.b.group, 'foe');
  assert.equal(GLYPHS.b.sprite, 'wk_cantor');
  assert.ok(!GLYPHS.b.air, 'it stands on the floor');
  assert.equal(FOE_KINDS.wk_cantor, 'Marrow Cantor');
  assert.ok(allowedGlyphs().has('b'), 'a painted room may hold b');
  assert.ok(GLYPHS.d && FOE_KINDS.wk_hound, 'the Bell Hound is still there');
});

test('the shipped map has exactly one cantor: B2 col 55 row 11, on a plank', () => {
  const found = [];
  for (const [id, rows] of Object.entries(MAPS)) rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'b') found.push(`${id}:${c},${r}`); }));
  assert.deepEqual(found, ['B2:55,11']);
  assert.equal(MAPS.B2[12][55], '=');
  const errors = check(Object.fromEntries(Object.entries(MAPS).map(([id, rows]) => [id, { w: rows[0].length, h: rows.length, at: (c, r) => rows[r][c] }])));
  assert.deepEqual(errors, [], 'every shipped grounded body is valid');
});

test('a cantor with open air for its 2 x 3 tile body on a floor or plank is valid', () => {
  // glyph 4,6: body x 52..76 -> cols 3-4, y 72..112 -> rows 4-6
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'b', ...floor(9, 7) }) }), []);
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'b', '4,7': '=' }) }), []);
});

test('rock inside the body box, or no floor under it, is refused', () => {
  const blocked = check({ T1: grid(9, 8, { '4,6': 'b', ...floor(9, 7), '4,4': '#' }) });
  assert.equal(blocked.length, 1);
  assert.match(blocked[0], /^T1: b at 4,6 needs 24 x 40 px of open air; 4,4 is '#'/);
  const bare = check({ T1: grid(9, 8, { '4,6': 'b' }) });
  assert.equal(bare.length, 1);
  assert.match(bare[0], /^T1: b at 4,6 needs floor under it; 4,7 is '\.'/);
});

test('a low ceiling and the room edge are refused without reading outside the map', () => {
  const low = check({ T1: grid(9, 4, { '4,1': 'b', ...floor(9, 2) }) });
  assert.equal(low.length, 1);
  assert.match(low[0], /needs 24 x 40 px of open air; .* is outside the room/);
  const edge = check({ T1: grid(9, 8, { '0,6': 'b', ...floor(9, 7) }) });
  assert.equal(edge.length, 1);
  assert.match(edge[0], /is outside the room/);
});

// --- render routing: grounded reskins, the warning hook, and the chant's sound ---------------------
import { enemyKindDef } from '../../../js/entities/enemy.js';
import '../../../js/works/foes/extra.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { forgetArt } from '../../../js/works/custom/art.js';
import { FOES } from '../../../js/works/art/actors.js';
import { route } from '../../../js/works/audio/events.js';
import { SFX } from '../../../js/works/audio/sfx.js';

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

test('custom reskins of the cantor, hound and crier stand on the body bottom; air foes stay centred', () => {
  const body = { x: 100, y: 50, w: 24, h: 40 };
  for (const kind of ['wk_cantor', 'wk_hound', 'wk_crier']) {
    assert.deepEqual(drawnAt(kind, body), ['at', 112, 50 + 40 - 10 + 1], `${kind} aligned to its feet`);
  }
  assert.deepEqual(drawnAt('wk_flayer', { x: 100, y: 50, w: 10, h: 10 }), ['at', 105, 55], 'an air foe is still centred');
});

test('wk_cantor calls FOES.wk_cantor.warning(g, e) once after its drawing, for any drawing path', () => {
  const saved = FOES.wk_cantor;
  try {
    const calls = [];
    const stub = Object.assign(() => false, { warning: (...a) => calls.push(['warning', ...a]) });
    FOES.wk_cantor = stub;
    const e = { x: 100, y: 50, w: 24, h: 40, hurtT: 0, animT: 0, dir: 1 };
    // custom reskin: warning after the drawImage
    withReskin('wk_cantor', ROWS, () => {
      const { g } = recorder();
      const spy = { ...g, drawImage: () => calls.push(['draw']) };
      enemyKindDef('wk_cantor').render(spy, e, {});
      assert.deepEqual(calls.map(c => c[0]), ['draw', 'warning']);
      assert.equal(calls[1][2], e, 'it gets the foe');
    });
    // no override, nothing drawn by the look: the fallback path still calls it, exactly once
    calls.length = 0;
    enemyKindDef('wk_cantor').render(recorder().g, e, {});
    assert.equal(calls.filter(c => c[0] === 'warning').length, 1);
    // other foes never call it
    calls.length = 0;
    enemyKindDef('wk_hound').render(recorder().g, { ...e, state: 'idle' }, {});
    enemyKindDef('wk_crier').render(recorder().g, { ...e, fireT: 9 }, {});
    assert.equal(calls.length, 0);
  } finally { if (saved === undefined) delete FOES.wk_cantor; else FOES.wk_cantor = saved; }
});

test('an unregistered or warning-less FOES.wk_cantor does not break drawing', () => {
  const saved = FOES.wk_cantor;
  try {
    const e = { x: 100, y: 50, w: 24, h: 40, hurtT: 0, animT: 0, dir: 1 };
    delete FOES.wk_cantor;
    assert.doesNotThrow(() => enemyKindDef('wk_cantor').render(recorder().g, e, {}));
    FOES.wk_cantor = () => false;
    assert.doesNotThrow(() => enemyKindDef('wk_cantor').render(recorder().g, e, {}));
  } finally { if (saved === undefined) delete FOES.wk_cantor; else FOES.wk_cantor = saved; }
});

test('the cantor chant is its own sound, made from the crier (crier_tele); other foes keep their charge cues', () => {
  assert.ok(SFX.crier_tele, 'the cue exists');
  assert.equal(route('enemyCharge', { e: { kind: 'wk_cantor' }, dur: 0.8 })[0].name, 'cantor_tele');
  assert.equal(SFX.cantor_tele.from, 'crier_tele', 'it falls back to the crier recipe');
  assert.equal(route('enemyCharge', { e: { kind: 'wk_eye' } })[0].name, 'eye_tele');
  assert.equal(route('enemyCharge', { e: { kind: 'wk_hanged' } })[0].name, 'hanged_tele');
});
