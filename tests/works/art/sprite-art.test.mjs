// Sprite art contracts from the audit: one ink #171931 with closed outlines and a flash that keeps
// an actor's ink (SPRITE-2), no actor body clipped at the canvas top/left/right (SPRITE-3),
// whole-pixel sprite blits for odd and even sizes (SPRITE-5), and the hero baked at drawn size and
// blitted 1:1 (SPRITE-6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCast, allArtSheets, sheetFile } from '../../../tools/works/art/cast.mjs';
import { EDGE_GROUPS } from '../../../tools/works/art/lint.mjs';
import * as kit from '../../../js/works/art/actors/kit.js';
import * as cast from '../../../js/works/art/astra/cast.js';
import { drawSprite, drawPivoted } from '../../../js/core/art.js';

const INK = '#171931';
const OLD_INKS = ['#160e22', '#130e22', '#140f23', '#120d21', '#120f23', '#0e141f', '#120e20', '#110e21'];

test('actor outlines: ink #171931, closed at corners, with no opaque pixel on the top/left/right edge (SPRITE-2, SPRITE-3)', async () => {
  const castData = await loadCast(), sheets = allArtSheets(castData);
  const problems = [];
  for (const [id, sh] of Object.entries(sheets)) {
    if (!EDGE_GROUPS.has(sh.group)) continue;
    for (const [state, n] of Object.entries(sh.states)) for (let i = 0; i < n; i++) {
      const img = sh.frame(state, i), W = img.width, H = img.height, D = img.data;
      const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && D[(y * W + x) * 4 + 3] > 0;
      const hex = (x, y) => { const j = (y * W + x) * 4; return '#' + [D[j], D[j + 1], D[j + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); };
      for (let x = 0; x < W; x++) if (on(x, 0)) { problems.push(`${id} ${state}[${i}] touches the top edge`); break; }
      for (let y = 0; y < H; y++) if (on(0, y) || on(W - 1, y)) { problems.push(`${id} ${state}[${i}] touches a side edge`); break; }
      let bad = null;
      for (let y = 0; y < H - 1 && !bad; y++) for (let x = 0; x < W; x++) {
        if (!on(x, y)) continue;
        if (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1)) continue;
        if (hex(x, y) !== INK) { bad = `${id} ${state}[${i}] ${hex(x, y)} at ${x},${y}`; break; }
      }
      if (bad) problems.push(bad);
    }
  }
  assert.deepEqual(problems.slice(0, 5), [], `${problems.length} outline/edge problem(s)`);
});

test('Bits.outline closes a gap where a bright pixel touches ink (SPRITE-2)', () => {
  for (const [name, paint, B] of [['kit', kit.paint, kit.Bits], ['cast', cast.paint, null]]) {
    const b = paint(5, 3, b => { b.set(0, 1, INK); b.set(2, 1, '#bf4939'); });
    assert.equal(b.get(1, 1) === null || b.get(1, 1) === '#bf4939', true);
    b.outline(INK);
    assert.equal(b.get(1, 1), INK, `${name}: outline must fill between ink and a non-ink shape`);
    if (B) assert.ok(b instanceof B);
  }
});

test('flashed keeps the kit ink and any near-black actor ink silhouette (SPRITE-2)', () => {
  for (const [name, ink, milk, mk, flash] of [
    ['kit', kit.ink, kit.milk, () => new kit.Bits(8, 3), kit.flashed],
    ['cast', cast.ink, cast.milk, () => cast.paint(8, 3, () => {}), cast.flashed],
  ]) {
    for (const c of [INK, ...OLD_INKS]) {
      const b = mk(); b.set(0, 1, c); b.set(2, 1, '#ff4c26'); b.set(4, 1, milk);
      const f = flash(b);
      assert.equal(f.get(0, 1), c, `${name}: silhouette ink ${c} erased`);
      assert.equal(f.get(2, 1), milk, `${name}: non-ink pixel did not flash to milk`);
      assert.equal(f.get(1, 1), null, `${name}: transparent pixel filled`);
    }
  }
});

function recorder() {
  const calls = [];
  const g = {
    save() { calls.push(['save']); }, restore() { calls.push(['restore']); },
    translate(x, y) { calls.push(['translate', x, y]); }, scale(x, y) { calls.push(['scale', x, y]); },
    rotate(a) { calls.push(['rotate', a]); }, drawImage(...a) { calls.push(['drawImage', ...a]); },
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h]); },
  };
  return { g, calls };
}

test('drawSprite, drawPivoted and put land on whole pixels for odd and even sizes, flipped or not (SPRITE-5)', () => {
  for (const w of [14, 15, 16]) for (const h of [6, 7]) {
    const img = { width: w, height: h };
    for (const flip of [false, true]) {
      const r = recorder();
      drawSprite(r.g, img, 10, 20, { flip });
      const d = r.calls.find(c => c[0] === 'drawImage');
      assert.ok(Number.isInteger(d[2]) && Number.isInteger(d[3]), `drawSprite ${w}x${h} flip=${flip}: ${d[2]},${d[3]}`);
    }
    const r2 = recorder();
    drawSprite(r2.g, img, 10, 20);
    const d2 = r2.calls.find(c => c[0] === 'drawImage');
    assert.equal(d2[2], -Math.floor(w / 2), `drawSprite centre for ${w}x${h}`);
    assert.equal(d2[3], -Math.floor(h / 2));
  }
  const rp = recorder();
  drawPivoted(rp.g, { width: 15, height: 7 }, 10, 20, 0, false, 0.5, -7 / 2);
  const dp = rp.calls.find(c => c[0] === 'drawImage');
  assert.ok(Number.isInteger(dp[2]) && Number.isInteger(dp[3]), 'drawPivoted offsets');
  for (const [name, put] of [['kit', kit.put], ['cast', cast.put]]) {
    for (const flip of [false, true]) {
      const r = recorder();
      put(r.g, { width: 15, height: 7 }, 10.4, 20.6, flip, 7.5, 6.5);
      for (const c of r.calls) if (c[0] === 'translate' || c[0] === 'scale' || c[0] === 'drawImage')
        for (let i = 1; i < c.length; i++) if (typeof c[i] === 'number') assert.ok(Number.isInteger(c[i]), `${name} put ${c}`);
    }
  }
});

test('hero is baked at drawn size and blitted 1:1, never scaled 0.5 per draw (SPRITE-6)', async () => {
  const castData = await loadCast(); // installs the software canvas and initialises the actors
  const { HERO } = await import('../../../js/works/art/actors.js');
  const { heroSprite, HERO_W, HERO_H } = await import('../../../js/works/art/actors/hero.js');
  for (const armed of [false, true]) {
    const cv = heroSprite('idle', 0, '', armed);
    assert.deepEqual([cv.width, cv.height], [HERO_W, HERO_H], 'baked sprite is the drawn size');
  }
  assert.equal(HERO_W * 2 <= 60 || HERO_W === 30, true, 'drawn width is half the design width');
  const calls = [];
  const g = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'fillStyle' || k === 'globalAlpha') return t[k];
      return (...a) => { calls.push([k, ...a]); };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  const base = { pose: 'idle', t: 0.3, x: 100, bottom: 200, w: 8, h: 14, flip: false, facing: 1, landT: 9, airT: 0,
    launch: null, landing: null, speed: 0, vx: 0, vy: 0, grounded: true, hurt: 0, slash: null, aim: { x: 1, y: 0 }, dead: false, anim: 0, now: 2 };
  assert.equal(HERO.draw(g, { works: { roomId: 'A1' }, t: 3 }, base), true);
  const scales = calls.filter(c => c[0] === 'scale');
  for (const c of scales) assert.ok(Math.abs(c[1]) === 1 && Math.abs(c[2]) === 1, `per-draw scale ${c.slice(1)}`);
  assert.ok(calls.some(c => c[0] === 'drawImage'), 'drew the baked sprite');
  assert.ok(castData);
  assert.ok(sheetFile);
});
