// BGL-2/7/8 runtime + author-gate regression tests for art-layer items: fit modes fill the
// room/screen at any size, repeat has one floor (and a downward twin), stamps are capped,
// and the author gate refuses a bad fit, a sub-pixel repeat and a picture outside the room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { drawItem, drawPatternGrid, forgetArt, roomMid } from '../../../js/works/custom/art.js';
import { screenRects } from '../../../js/works/view/layer-fit.js';
import { ENV_OPTS } from '../../../js/env/env.js';
import { checkArt } from '../../../tools/works/custom-apply.mjs';

function canvasDocument() {
  globalThis.document = {
    createElement(name) {
      assert.equal(name, 'canvas');
      const ctx = new Proxy({
        createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
        drawImage() {},
      }, { get(t, k) { return k in t ? t[k] : () => {}; }, set(t, k, v) { t[k] = v; return true; } });
      return { width: 0, height: 0, getContext: () => ctx };
    },
  };
}

const drawing = { palette: { '.': null, a: '#ffffff' }, frames: [Array(10).fill('a'.repeat(20))] };

function drawnRects(it, W, H, cam = { x: 0, y: 0 }) {
  const calls = [];
  const g = {
    globalAlpha: 1,
    save() {}, restore() {}, translate() {}, scale() {},
    drawImage(...a) { calls.push(a.slice(1)); }, // [x, y, w, h]
  };
  drawItem(g, { art: 'pic', layer: 'back', ...it }, cam, roomMid(W, H), 0, 'full', { width: W, height: H });
  return calls;
}
const coversScreen = rects => {
  for (let y = 1; y < 270; y += 9) for (let x = 1; x < 480; x += 9)
    if (!rects.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh)) return false;
  return true;
};

test('BGL-2: stretch, cover and tile fill the screen at every camera in small and huge rooms', () => {
  const prevDoc = globalThis.document, oldSprites = CUSTOM.sprites, oldOpts = { ...ENV_OPTS };
  canvasDocument();
  try {
    CUSTOM.sprites = { pic: drawing };
    forgetArt();
    ENV_OPTS.highContrast = false; ENV_OPTS.detail = 'high';
    for (const fit of ['stretch', 'cover', 'tile']) for (const depth of [0, 0.2, 1]) {
      for (const [W, H] of [[480, 272], [960, 272], [2880, 544]]) {
        const it = { fit, x: 30, y: 20, depth, layer: depth < 1 ? 'sky' : 'back' };
        const maxCam = { x: Math.max(0, W - 480), y: Math.max(0, H - 270) };
        for (const cam of [{ x: 0, y: 0 }, { x: maxCam.x, y: maxCam.y }, { x: maxCam.x / 2, y: maxCam.y / 2 }]) {
          const rects = drawnRects(it, W, H, cam);
          assert.ok(coversScreen(rects), `${fit} depth ${depth} room ${W}x${H} cam ${cam.x},${cam.y} leaves a screen gap (${rects.length} rects)`);
        }
      }
    }
    // Untouched legacy placement: no fit, no repeat — one rect where it always was.
    assert.deepEqual(drawnRects({ x: 100, y: 50 }, 480, 272), [[100, 50, 20, 10]]);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    CUSTOM.sprites = oldSprites; forgetArt(); Object.assign(ENV_OPTS, oldOpts);
  }
});

test('BGL-7: repeat spacing floors at 1px in the game, repeatY tiles down, screen stamps are capped as named', () => {
  const prevDoc = globalThis.document, oldSprites = CUSTOM.sprites, oldOpts = { ...ENV_OPTS };
  canvasDocument();
  try {
    CUSTOM.sprites = { pic: drawing };
    forgetArt();
    ENV_OPTS.highContrast = false; ENV_OPTS.detail = 'high';
    const half = drawnRects({ x: 100, y: 20, repeat: 0.5 }, 480, 272).map(r => r[0]).sort((a, b) => a - b);
    assert.ok(half.length > 100, 'a 0.5 repeat still tiles the screen');
    for (let i = 1; i < half.length; i++) assert.equal(half[i] - half[i - 1], 1, 'game spacing is the floored 1px, not 0.5');
    const down = drawnRects({ x: 10, y: 10, repeatY: 25 }, 480, 272);
    const ys = [...new Set(down.map(r => r[1]))].sort((a, b) => a - b);
    assert.ok(ys.length > 3 && ys.every((y, i) => i === 0 || y - ys[i - 1] === 25), `repeatY stamps every 25px down: ${ys.slice(0, 5)}`);
    const flood = drawnRects({ x: 0, y: 0, repeat: 1, repeatY: 1 }, 5760, 3264, { x: 100, y: 100 });
    assert.equal(flood.length, 32768, `a twice-repeating picture stops at the named screen cap (got ${flood.length}, V2-BG-4)`);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    CUSTOM.sprites = oldSprites; forgetArt(); Object.assign(ENV_OPTS, oldOpts);
  }
});

test('perf: a tiled picture fills as one pattern at full opacity; alpha, overlap and fractional grids keep stamping', () => {
  const prevDoc = globalThis.document, oldSprites = CUSTOM.sprites, oldOpts = { ...ENV_OPTS };
  canvasDocument();
  try {
    CUSTOM.sprites = { pic: drawing };
    forgetArt();
    ENV_OPTS.highContrast = false; ENV_OPTS.detail = 'high';
    const recorder = () => {
      const calls = { drawImage: 0, fillRect: [], translate: [], patterns: [] };
      const g = {
        globalAlpha: 1, fillStyle: null,
        save() {}, restore() {}, scale() {}, beginPath() {}, fill() {},
        translate(x, y) { calls.translate.push([x, y]); },
        drawImage() { calls.drawImage++; },
        fillRect(x, y, w, h) { calls.fillRect.push([x, y, w, h]); },
        createPattern(tile, rep) { calls.patterns.push([tile, rep]); return { tile, rep }; },
      };
      return { g, calls };
    };
    const run = (it, W = 480, H = 272, cam = { x: 0, y: 0 }) => {
      const { g, calls } = recorder();
      drawItem(g, { art: 'pic', layer: 'back', depth: 1, ...it }, cam, roomMid(W, H), 0, 'full', { width: W, height: H });
      return calls;
    };
    // Tile fit, native size: hundreds of stamps become one pattern fill over the union rect.
    const tileIt = { fit: 'tile', x: 30, y: 20 };
    const c1 = run(tileIt);
    const rects1 = screenRects({ ...tileIt, art: 'pic', layer: 'back', depth: 1 }, 20, 10, 480, 272, { x: 0, y: 0 });
    assert.ok(rects1.length >= 12, `tile stamps (${rects1.length})`);
    assert.equal(c1.drawImage, 0, 'no per-stamp drawImage');
    assert.equal(c1.patterns.length, 1);
    assert.equal(c1.patterns[0][1], 'repeat');
    assert.equal(c1.patterns[0][0].width, 20, 'native-size tile needs no rescaled canvas');
    assert.deepEqual(c1.translate, [[Math.min(...rects1.map(r => r.x)), Math.min(...rects1.map(r => r.y))]]);
    assert.deepEqual(c1.fillRect, [[0, 0, Math.max(...rects1.map(r => r.x + r.w)) - Math.min(...rects1.map(r => r.x)), Math.max(...rects1.map(r => r.y + r.h)) - Math.min(...rects1.map(r => r.y))]], 'one fill over the stamp union');
    // Semi-transparent: pattern compositing rounds differently (measured ±1), so stamps stay.
    const c2 = run({ ...tileIt, alpha: 0.8 });
    assert.ok(c2.drawImage > 12 && !c2.patterns.length, `alpha stamps (${c2.drawImage})`);
    // Overlapping repeats (spacing < picture): later copies paint over earlier ones; stamps stay.
    const c3 = run({ x: 0, y: 0, repeat: 10, repeatY: 10 });
    assert.ok(c3.drawImage > 12 && !c3.patterns.length, `overlap stamps (${c3.drawImage})`);
    // Fractional drawn size: stamps stay.
    const c4 = run({ fit: 'tile', x: 30, y: 20, scale: 0.33 });
    assert.ok(c4.drawImage > 12 && !c4.patterns.length, `fractional stamps (${c4.drawImage})`);
    // Flipped tile: the pattern cell is a mirrored copy, still one fill.
    const c5 = run({ ...tileIt, flip: true });
    assert.equal(c5.drawImage, 0, 'flipped tile fills as a pattern');
    assert.equal(c5.patterns.length, 1);
    assert.notEqual(c5.patterns[0][0].width, undefined, 'a flipped tile canvas was built');
    // A context without createPattern (the older stubs) keeps the stamp loop untouched.
    const { g: g2, calls: c6calls } = recorder(); delete g2.createPattern;
    drawItem(g2, { art: 'pic', layer: 'back', depth: 1, ...tileIt }, { x: 0, y: 0 }, roomMid(480, 272), 0, 'full', { width: 480, height: 272 });
    assert.equal(c6calls.drawImage, rects1.length, 'no createPattern: every stamp drawn');
    assert.equal(drawPatternGrid(g2, { width: 20, height: 10 }, rects1), false);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    CUSTOM.sprites = oldSprites; forgetArt(); Object.assign(ENV_OPTS, oldOpts);
  }
});

test('BGL-2/7/8: the author gate names a bad fit, a sub-pixel repeat and an outside picture', () => {
  const oldRooms = CUSTOM.rooms, old = CUSTOM.scenery, oldSprites = CUSTOM.sprites;
  try {
    CUSTOM.rooms = {}; // The synthetic room dimensions belong only to this art fixture.
    CUSTOM.sprites = { pic: drawing };
    const R = { A9: { w: 30, h: 17 } }; // one screen: 480 x 272 px
    const errorsOf = items => { CUSTOM.scenery = { A9: { items } }; const e = []; checkArt(R, e); return e; };
    const base = { art: 'pic', layer: 'back', x: 10, y: 10 };
    assert.deepEqual(errorsOf([base]).filter(m => /fit|repeat|outside/.test(m)), [], 'a plain picture passes');
    assert.match(errorsOf([{ ...base, fit: 'wallpaper' }]).join('\n'), /fit must be once, stretch, cover or tile/);
    assert.deepEqual(errorsOf([{ ...base, fit: 'stretch' }, { ...base, fit: 'cover' }, { ...base, fit: 'tile' }]).filter(m => /fit/.test(m)), [], 'every fit mode passes');
    assert.match(errorsOf([{ ...base, repeat: 0.5 }]).join('\n'), /repeat must be 0 \(only once\) or between 1 and 4096/);
    assert.match(errorsOf([{ ...base, repeatY: -3 }]).join('\n'), /repeatY must be 0 \(only once\) or between 1 and 4096/);
    assert.deepEqual(errorsOf([{ ...base, repeat: 0 }, { ...base, repeat: 1 }, { ...base, repeatY: 4096 }]).filter(m => /repeat/.test(m)), [], '0 (once) and the bounds pass');
    assert.match(errorsOf([{ ...base, x: 5000, y: 10 }]).join('\n'), /outside the room/);
    assert.deepEqual(errorsOf([{ ...base, x: -10, y: 10 }]).filter(m => /outside/.test(m)), [], 'a picture overhanging the left edge is legal');
    assert.deepEqual(errorsOf([{ ...base, x: 900, repeat: 80 }]).filter(m => /outside/.test(m)), [], 'a repeating picture whose copies tile the room is legal');
    assert.deepEqual(errorsOf([{ ...base, x: 5000, fit: 'stretch' }]).filter(m => /outside/.test(m)), [], 'a room-fitting picture is inside by definition');
  } finally {
    CUSTOM.rooms = oldRooms; CUSTOM.scenery = old; CUSTOM.sprites = oldSprites;
  }
});
