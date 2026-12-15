// The Vesper Peacock (V): a grounded reliquary bird with a 28 x 42 body standing on its glyph's row.
// The editors list it beside the other grounded foes, the author tool judges it with checkGroundBodies,
// and the shipped map holds one near the right end of B2 (Long Gallery).
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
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

test('the editors list the Vesper Peacock as a ground foe and the other ground foes are untouched', () => {
  assert.deepEqual(GROUND_BODIES.V, [28, 42]);
  assert.deepEqual(GROUND_BODIES.b, [24, 40]);
  assert.equal(GLYPHS.V.group, 'foe');
  assert.equal(GLYPHS.V.sprite, 'wk_peacock');
  assert.ok(!GLYPHS.V.air, 'it stands on the floor');
  assert.equal(FOE_KINDS.wk_peacock, 'Vesper Peacock');
  assert.ok(allowedGlyphs().has('V'), 'a painted room may hold V');
  assert.ok(GLYPHS.b && FOE_KINDS.wk_cantor, 'the Marrow Cantor is still there');
});

test('the shipped map has exactly one peacock: B2 col 160 row 15, on the gallery floor', () => {
  const found = [];
  for (const [id, rows] of Object.entries(MAPS)) rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'V') found.push(`${id}:${c},${r}`); }));
  assert.deepEqual(found, ['B2:160,15']);
  assert.equal(MAPS.B2[16].slice(159, 162), '###', 'solid floor under the whole body');
  const errors = check(Object.fromEntries(Object.entries(MAPS).map(([id, rows]) => [id, { w: rows[0].length, h: rows.length, at: (c, r) => rows[r][c] }])));
  assert.deepEqual(errors, [], 'every shipped grounded body is valid');
});

test('a peacock with open air for its 28 x 42 body on a floor or plank is valid', () => {
  // glyph 4,6: body x 52..80 -> cols 3-5, y 70..112 -> rows 4-6
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'V', ...floor(9, 7) }) }), []);
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'V', '4,7': '=' }) }), []);
});

test('rock inside the body box, or no floor under it, is refused', () => {
  const blocked = check({ T1: grid(9, 8, { '4,6': 'V', ...floor(9, 7), '5,4': '#' }) });
  assert.equal(blocked.length, 1);
  assert.match(blocked[0], /^T1: V at 4,6 needs 28 x 42 px of open air; 5,4 is '#'/);
  const bare = check({ T1: grid(9, 8, { '4,6': 'V' }) });
  assert.equal(bare.length, 1);
  assert.match(bare[0], /^T1: V at 4,6 needs floor under it; 4,7 is '\.'/);
});

test('a low ceiling and the room edge are refused without reading outside the map', () => {
  const low = check({ T1: grid(9, 4, { '4,1': 'V', ...floor(9, 2) }) });
  assert.equal(low.length, 1);
  assert.match(low[0], /needs 28 x 42 px of open air; .* is outside the room/);
  const edge = check({ T1: grid(9, 8, { '8,6': 'V', ...floor(9, 7) }) });
  assert.equal(edge.length, 1);
  assert.match(edge[0], /is outside the room/);
});

// --- render routing: grounded reskins, the warning hook, and the fan's sound ------------------------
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

test('custom reskins of the peacock and other ground foes stand on the body bottom; air foes stay centred', () => {
  const body = { x: 100, y: 50, w: 28, h: 42 };
  for (const kind of ['wk_peacock', 'wk_cantor', 'wk_hound']) {
    const w = kind === 'wk_peacock' ? 28 : kind === 'wk_cantor' ? 24 : 30, h = kind === 'wk_peacock' ? 42 : kind === 'wk_cantor' ? 40 : 22;
    assert.deepEqual(drawnAt(kind, { ...body, w, h }), ['at', 100 + w / 2, 50 + h - 10 + 1], `${kind} aligned to its feet`);
  }
  assert.deepEqual(drawnAt('wk_flayer', { x: 100, y: 50, w: 10, h: 10 }), ['at', 105, 55], 'an air foe is still centred');
});

test('wk_peacock calls FOES.wk_peacock.warning(g, e) once after its drawing, for any drawing path', () => {
  const saved = FOES.wk_peacock;
  try {
    const calls = [];
    const stub = Object.assign(() => false, { warning: (...a) => calls.push(['warning', ...a]) });
    FOES.wk_peacock = stub;
    const e = { x: 100, y: 50, w: 28, h: 42, hurtT: 0, animT: 0, dir: 1, state: 'spread', t: 0.3 };
    // custom reskin: warning after the drawImage
    withReskin('wk_peacock', ROWS, () => {
      const { g } = recorder();
      const spy = { ...g, drawImage: () => calls.push(['draw']) };
      enemyKindDef('wk_peacock').render(spy, e, {});
      assert.deepEqual(calls.map(c => c[0]), ['draw', 'warning']);
      assert.equal(calls[1][2], e, 'it gets the foe');
    });
    // no override, nothing drawn by the look: the fallback path still calls it, exactly once
    calls.length = 0;
    enemyKindDef('wk_peacock').render(recorder().g, e, {});
    assert.equal(calls.filter(c => c[0] === 'warning').length, 1);
    // other foes never call it
    calls.length = 0;
    enemyKindDef('wk_hound').render(recorder().g, { ...e, state: 'idle' }, {});
    enemyKindDef('wk_crier').render(recorder().g, { ...e, fireT: 9 }, {});
    assert.equal(calls.length, 0);
  } finally { if (saved === undefined) delete FOES.wk_peacock; else FOES.wk_peacock = saved; }
});

test('an unregistered or warning-less FOES.wk_peacock does not break drawing', () => {
  const saved = FOES.wk_peacock;
  try {
    const e = { x: 100, y: 50, w: 28, h: 42, hurtT: 0, animT: 0, dir: 1, state: 'spread', t: 0.3 };
    delete FOES.wk_peacock;
    assert.doesNotThrow(() => enemyKindDef('wk_peacock').render(recorder().g, e, {}));
    FOES.wk_peacock = () => false;
    assert.doesNotThrow(() => enemyKindDef('wk_peacock').render(recorder().g, e, {}));
  } finally { if (saved === undefined) delete FOES.wk_peacock; else FOES.wk_peacock = saved; }
});

test('the peacock fan sounds like the crier (crier_tele / crier_fire); other foes keep their charge cues', () => {
  assert.ok(SFX.crier_tele, 'the cue exists');
  assert.equal(route('enemyCharge', { e: { kind: 'wk_peacock' }, dur: 0.72 })[0].name, 'crier_tele');
  assert.equal(route('turretFire', { source: { kind: 'wk_peacock' }, x: 10, y: 10 })[0].name, 'crier_fire');
  assert.equal(route('hurt', { e: { kind: 'wk_peacock' }, ev: 'death' })[0].name, 'crier_death');
  assert.equal(route('enemyCharge', { e: { kind: 'wk_eye' } })[0].name, 'eye_tele');
  assert.equal(route('enemyCharge', { e: { kind: 'wk_hanged' } })[0].name, 'hanged_tele');
});

// --- art: four poses, cached frames, reduced-motion key poses and a static warning ---------------------
import { peacockSprite } from '../../../js/works/art/actors/peacock.js';
import { ENV_OPTS } from '../../../js/env/env.js';

test('peacock art: four poses of 8 cached 104 x 88 frames; reduced motion holds a legible key pose', () => {
  for (const state of ['watch', 'spread', 'release', 'spent']) {
    for (let i = 0; i < 8; i++) {
      const img = peacockSprite(state, i);
      assert.deepEqual([img.width, img.height], [104, 88], `${state} frame ${i}`);
      assert.equal(peacockSprite(state, i), img, 'cached');
    }
  }
  assert.notEqual(peacockSprite('spread', 0), peacockSprite('watch', 0));
  const prev = ENV_OPTS.reduceMotion;
  ENV_OPTS.reduceMotion = true;
  try {
    const draws = (state) => {
      const seen = [];
      const g = { save() {}, restore() {}, translate() {}, scale() {}, drawImage: img => seen.push(img), fillRect() {} };
      FOES.wk_peacock(g, { x: 100, y: 50, w: 28, h: 42, t: 0.63, animT: 0.3, dir: 1, state });
      return seen[0];
    };
    assert.equal(draws('watch'), peacockSprite('watch', 0));
    assert.equal(draws('spread'), peacockSprite('spread', 7));
    assert.equal(draws('release'), peacockSprite('release', 2));
    assert.equal(draws('spent'), peacockSprite('spent', 2));
    // The warning is still drawn (static, frame-independent) with reduced motion on.
    const warn = (t) => {
      const calls = [];
      const g = { save() {}, restore() {}, beginPath() {}, moveTo(x, y) { calls.push(['m', x, y]); }, lineTo(x, y) { calls.push(['l', x, y]); }, stroke() { calls.push(['s']); }, fillRect() {} };
      FOES.wk_peacock.warning(g, { x: 100, y: 50, w: 28, h: 42, dir: 1, state: 'spread', t, aim: 0, muzzleX: 159, muzzleY: 38 });
      return calls;
    };
    const a = warn(0.5);
    assert.ok(a.some(c => c[0] === 's') && a.length > 20, 'dashed lanes were stroked');
    assert.ok(a.some(c => c[1] === 159 && c[2] === 38), 'a lane starts at the muzzle');
    assert.deepEqual(warn(0.5), a, 'deterministic');
  } finally { ENV_OPTS.reduceMotion = prev; }
});
