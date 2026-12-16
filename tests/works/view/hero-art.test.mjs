// The Hooded Stalker (js/works/art/actors/hero.js): the hero's baked frames.
//   - every pose bakes at one canvas size, and grounded poses stand on the bottom row
//   - fire is reserved for threats: no hero frame uses it; at most 62 colours per pose (Art Editor)
//   - drawing the hero in every pose never changes the hero state it reads
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { HERO } from '../../../js/works/art/actors.js';
import { heroBits, bladeBits, POSES, ink, HERO_SCALE } from '../../../js/works/art/actors/hero.js';

const GROUNDED = ['idle', 'run', 'land', 'recover', 'brace', 'cut', 'hit', 'recoil', 'rest', 'death'];

test('hero art: every pose bakes at one size, grounded poses touch the floor row', () => {
  for (const [state, n] of Object.entries(POSES)) {
    for (let i = 0; i < n; i++) {
      const b = heroBits(state, i);
      assert.deepEqual([b.w, b.h], [60, 50], `${state} ${i}`);
      assert.ok(b.px.some(Boolean), `${state} ${i} is empty`);
      assert.ok(b.meta && b.meta.optic && b.meta.hand && b.meta.core, `${state} ${i} has its anchors`);
      // nothing drawn on the canvas border columns or top row (the outline needs a pixel of room;
      // the bottom row is the feet line)
      for (let y = 0; y < b.h; y++) assert.ok(!b.get(0, y) && !b.get(b.w - 1, y), `${state} ${i} touches the side`);
      for (let x = 0; x < b.w; x++) assert.ok(!b.get(x, 0), `${state} ${i} touches the top`);
      if (GROUNDED.includes(state)) {
        let row = false;
        for (let x = 0; x < b.w; x++) if (b.get(x, b.h - 1)) row = true;
        assert.ok(row, `${state} ${i} floats above the floor`);
      }
    }
  }
});

test('hero art: no fire on the hero, at most 62 colours a pose', () => {
  for (const [state, n] of Object.entries(POSES)) {
    const colours = new Set();
    for (let i = 0; i < n; i++) for (const c of heroBits(state, i).px) if (c) colours.add(c);
    assert.ok(!colours.has('#ff4c26'), `${state} uses fire`);
    assert.ok(colours.has(ink), `${state} has its ink outline`);
    assert.ok(colours.size <= 62, `${state}: ${colours.size} colours`);
  }
});

test('hero art: drawing every pose leaves the hero state untouched', () => {
  const calls = [];
  const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push(k); }), set: (t, k, v) => { t[k] = v; return true; } });
  const base = { pose: 'idle', t: 0.3, x: 100, bottom: 200, w: 8, h: 14, flip: false, facing: 1, landT: 9, airT: 0,
    launch: null, landing: null, speed: 0, vx: 0, vy: 0, grounded: true, hurt: 0, slash: null, aim: { x: 1, y: 0 }, dead: false, anim: 0, now: 2 };
  const cases = [
    {}, { pose: 'run', speed: 120 }, { pose: 'jump', grounded: false, vy: -200, airT: .01 }, { pose: 'fall', grounded: false, vy: 200 },
    { pose: 'wall', grounded: false }, { pose: 'hook' }, { pose: 'dash', t: .05 }, { slash: { t: .1 } }, { slash: { t: .05, ang: -1.2, flip: false } }, { slash: { t: .12, ang: 2.6, flip: true }, flip: true }, { hurt: .97 }, { hurt: .9 },
    { landT: .03 }, { flip: true, pose: 'run', speed: 120 },
  ];
  for (const c of cases) {
    for (const world of [{ works: { roomId: 'A1' }, t: 3 }, { works: {}, t: 3 }, { works: { roomId: 'A1', ui: { kind: 'rest' }, rest: { x: 80 } }, t: 3 }]) {
      const h = { ...base, ...c }, copy = JSON.stringify(h);
      assert.equal(HERO.draw(g, world, h), true);
      assert.equal(JSON.stringify(h), copy);
    }
  }
  for (let t = 0; t < .3; t += .05) assert.equal(HERO.death(g, { works: { roomId: 'A1' } }, { ...base }, t, .3), true);
  assert.ok(calls.includes('drawImage'));
});

test('hero art: the sword is his own, steel and ice with an ink outline, no fire', () => {
  assert.equal(HERO.blade, true);
  const b = bladeBits(), colours = new Set(b.px.filter(Boolean));
  assert.ok(colours.has(ink) && !colours.has('#ff4c26'));
  assert.ok(b.w >= 24, 'a long blade');
});

test('hero art: the sword rides sheathed on his back, and the scabbard is empty while he cuts', () => {
  const hiltPx = (state, armed) => { const b = heroBits(state, 0, armed); let top = b.h; for (let y = 0; y < b.h && top === b.h; y++) for (let x = 0; x < b.w; x++) if (b.get(x, y)) { top = y; break; } return top; };
  // the hilt sticks up above the hood, so the sheathed frame reaches higher than the armed one
  for (const s of ['idle', 'run', 'jump', 'fall', 'wall', 'dash', 'rest']) assert.ok(hiltPx(s, false) < hiltPx(s, true), `${s}: the hilt shows over the hood`);
  assert.ok(heroBits('idle', 0).meta.mouth, 'the scabbard mouth is an anchor');
});

test('hero art: drawn height matches the original hero (~18 px standing)', () => {
  const b = heroBits('idle', 0, true);
  let top = b.h;
  for (let y = 0; y < b.h && top === b.h; y++) for (let x = 0; x < b.w; x++) if (b.get(x, y)) { top = y; break; }
  const drawnH = Math.round((b.h - top) * HERO_SCALE);
  assert.ok(drawnH >= 16 && drawnH <= 19, `expected ~17-18 px tall, got ${drawnH}`);
});
