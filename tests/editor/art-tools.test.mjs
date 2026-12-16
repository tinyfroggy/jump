// The pure parts of the art tools: the software canvas, PNG/GIF encoders, the sprite lint rules,
// and the sprite-sheet argument parser/composers (tests/editor/art-sheets.test.mjs pins the cast).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PixelCanvas, parseColour, hex, isPixelCanvas, installDom,
} from '../../tools/works/art/pixel-canvas.mjs';
import { encodePng, decodePng, crc32 } from '../../tools/works/art/png.mjs';
import {
  encodeGif, decodeGif, lzwEncode, lzwDecode,
} from '../../tools/works/art/gif.mjs';
import {
  frameStats, frameProblems, groundDrift, hexLiterals, bodyRect, boxOverflow, INK, DARK,
} from '../../tools/works/art/lint.mjs';
import {
  parseArgs, flipImage, scaleImage, composeStrip, composeGrid, USAGE,
} from '../../tools/works/art/sprite-sheet.mjs';

const rgba = (r, g, b, a = 255) => [r, g, b, a];
const img = (w, h, fn) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y) || [0, 0, 0, 0], i = (y * w + x) * 4;
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = c[3];
  }
  return { width: w, height: h, data };
};
const pixel = (im, x, y) => Array.from(im.data.slice((y * im.width + x) * 4, (y * im.width + x) * 4 + 4));
const framePixel = (g, f, x, y) => Array.from(g.frames[f].data.slice((y * g.width + x) * 4, (y * g.width + x) * 4 + 4));

// --- software canvas ----------------------------------------------------------------------------
test('art tools: parseColour accepts 3/6/8 hex and rgb/rgba, rejects bad strings', () => {
  assert.deepEqual(parseColour('#abc'), [170, 187, 204, 255]);
  assert.deepEqual(parseColour('#112233'), [17, 34, 51, 255]);
  assert.deepEqual(parseColour('#11223380'), [17, 34, 51, 128]);
  assert.deepEqual(parseColour('rgba(10, 20, 30, 0.5)'), [10, 20, 30, 128]);
  for (const bad of ['#1', '#12', '#12345', '#1234567', '#123456789', 'nope', null]) assert.equal(parseColour(bad), null, String(bad));
  assert.equal(hex(255, 0, 16), '#ff0010');
});

test('art tools: PixelCanvas draws rectangles, transforms and nearest-neighbour images', () => {
  const c = new PixelCanvas(4, 4), g = c.getContext('2d');
  assert.ok(isPixelCanvas(c));
  g.fillStyle = '#ff0000'; g.fillRect(1, 1, 2, 2);
  assert.deepEqual(pixel(c, 1, 1), [255, 0, 0, 255]);
  assert.deepEqual(pixel(c, 0, 0), [0, 0, 0, 0]);
  g.clearRect(1, 1, 1, 1);
  assert.equal(c.pixel(1, 1)[3], 0);
  // scale + drawImage nearest neighbour
  const small = new PixelCanvas(2, 2), sg = small.getContext('2d');
  sg.fillStyle = '#00ff00'; sg.fillRect(0, 0, 1, 1);
  const big = new PixelCanvas(4, 4), bg = big.getContext('2d');
  bg.imageSmoothingEnabled = false; bg.drawImage(small, 0, 0, 4, 4);
  assert.deepEqual(pixel(big, 0, 0), [0, 255, 0, 255]);
  assert.deepEqual(pixel(big, 1, 1), [0, 255, 0, 255]);
  assert.equal(pixel(big, 3, 3)[3], 0);
  // unsupported calls are counted, never silently ignored
  g.rotate(0.5);
  assert.equal(g.unsupported.get('rotate'), 1);
  // installDom points document.createElement('canvas') here and restores
  const restore = installDom();
  try {
    const cv = document.createElement('canvas');
    assert.ok(isPixelCanvas(cv));
    assert.throws(() => cv.toDataURL(), /encodePng/);
  } finally { restore(); }
});

// --- PNG / GIF ----------------------------------------------------------------------------------
test('art tools: PNG encode/decode round-trips RGBA pixels and checks the signature', () => {
  const im = img(3, 2, (x, y) => (x + y) % 2 ? rgba(255, 202, 66, 255) : rgba(136, 255, 250, 128));
  const bytes = encodePng(im.width, im.height, im.data);
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const back = decodePng(bytes);
  assert.equal(back.width, 3); assert.equal(back.height, 2);
  assert.deepEqual(Array.from(back.data), Array.from(im.data));
  assert.throws(() => decodePng(Buffer.from('not a png')), /not a PNG/);
  assert.throws(() => encodePng(2, 2, new Uint8ClampedArray(3)), /bad image/);
  assert.equal(crc32(Buffer.from('IEND')), 0xae426082);
});

test('art tools: GIF encoder writes GIF89a structure and round-trips opaque, transparent and quantized frames', () => {
  const a = img(4, 3, (x, y) => x === 0 && y === 0 ? rgba(0, 0, 0, 0) : x < 2 ? rgba(255, 0, 0, 255) : rgba(23, 25, 49, 255));
  const b = img(4, 3, (x, y) => y === 2 ? rgba(136, 255, 250, 255) : rgba(255, 0, 0, 0));
  const out = encodeGif({ width: 4, height: 3, frames: [{ data: a.data, delay: 100 }, { data: b.data, delay: 50 }], loop: 0 });
  assert.equal(out.quantized, false);
  assert.equal(out.bytes.subarray(0, 6).toString('ascii'), 'GIF89a');
  assert.ok(out.bytes.includes(Buffer.from('NETSCAPE2.0', 'ascii')), 'NETSCAPE loop extension is present');
  assert.equal(out.bytes.at(-1), 0x3b, 'GIF trailer');
  const back = decodeGif(out.bytes);
  assert.equal(back.width, 4); assert.equal(back.height, 3); assert.equal(back.loop, 0);
  assert.equal(back.frames.length, 2);
  assert.deepEqual(back.frames.map(f => f.delay), [100, 50]);
  // Transparent pixel stays transparent; opaque pixels match exactly.
  assert.deepEqual(framePixel(back, 0, 0, 0), [0, 0, 0, 0]);
  assert.deepEqual(framePixel(back, 0, 1, 0), [255, 0, 0, 255]);
  assert.deepEqual(framePixel(back, 0, 3, 0), [23, 25, 49, 255]);
  // Frame 2 is disposed to background between frames (disposal 2), so only its own pixels remain.
  assert.deepEqual(framePixel(back, 1, 0, 2), [136, 255, 250, 255]);
  assert.deepEqual(framePixel(back, 1, 0, 0), [0, 0, 0, 0]);
  // More than 255 distinct colours switches to the fixed cube and says so.
  const many = img(30, 10, (x, y) => { const n = y * 30 + x; return rgba(n & 255, n >> 8, 37, 255); });
  const q = encodeGif({ width: 30, height: 10, frames: [{ data: many.data, delay: 100 }] });
  assert.equal(q.quantized, true);
  assert.equal(decodeGif(q.bytes).frames.length, 1);
  assert.throws(() => encodeGif({ width: 0, height: 1, frames: [] }), /bad size/);
  assert.throws(() => encodeGif({ width: 2, height: 2, frames: [] }), /no frames/);
  assert.throws(() => encodeGif({ width: 2, height: 2, frames: [{ data: new Uint8Array(4) }] }), /RGBA/);
});

test('art tools: LZW codec round-trips index streams at GIF code widths', () => {
  for (const [min, vals] of [[2, [0, 1, 2, 0, 1, 1, 2, 0, 3, 3, 2, 1, 0, 0, 1, 2]], [8, Array.from({ length: 600 }, (_, i) => (i * 37) & 255)]]) {
    const data = Uint8Array.from(vals);
    const enc = lzwEncode(data, min), dec = lzwDecode(enc, min, data.length);
    assert.deepEqual(Array.from(dec), Array.from(data), `minSize ${min}`);
  }
});

// --- lint rules on synthetic sprites ------------------------------------------------------------
test('art tools: lint frameStats sees outline, edges, colours and transparency', () => {
  const solid = img(3, 3, () => rgba(23, 25, 49, 255));
  const st = frameStats(solid);
  assert.equal(st.opaque, 9); assert.equal(st.semi, 0);
  assert.deepEqual(st.bbox, { x: 0, y: 0, w: 3, h: 3 });
  assert.deepEqual(st.edges, { top: 3, left: 3, right: 3 });
  assert.equal(st.outline, 8); assert.equal(st.outlineInk, 8);
  assert.ok(st.colours.has(INK));
  const halo = img(3, 3, (x, y) => x === 1 && y === 1 ? rgba(23, 25, 49, 255) : [0, 0, 0, 0]);
  const hs = frameStats(halo);
  assert.equal(hs.opaque, 1); assert.deepEqual(hs.bbox, { x: 1, y: 1, w: 1, h: 1 });
  assert.equal(hs.outline, 1); assert.equal(hs.edges.top, 0);
});

test('art tools: lint frameProblems reports each rule with the right level', () => {
  assert.equal(frameProblems(frameStats(img(2, 2, () => [0, 0, 0, 0])))[0].rule, 'empty');
  assert.equal(frameProblems(frameStats(img(2, 2, () => [0, 0, 0, 0])))[0].level, 'error');
  const semi = frameStats(img(4, 4, (x, y) => x === 0 || y === 0 ? rgba(23, 25, 49, 255) : x === 1 ? rgba(255, 0, 0, 128) : [0, 0, 0, 0]));
  assert.ok(frameProblems(semi).some(p => p.rule === 'alpha' && p.level === 'warn'));
  const edge = frameStats(img(4, 4, (x, y) => (x === 0 || y === 0) ? rgba(23, 25, 49, 255) : [0, 0, 0, 0]));
  assert.ok(frameProblems(edge).some(p => p.rule === 'edge' && p.level === 'warn'));
  assert.ok(!frameProblems(edge, { edges: false }).some(p => p.rule === 'edge'), 'edges can be off for tiles/shots');
  // Bright perimeter is not ink: both ink and outline warnings fire.
  const bright = frameStats(img(3, 3, (x, y) => x === 0 || y === 0 || x === 2 || y === 2 ? rgba(255, 202, 66, 255) : rgba(23, 25, 49, 255)));
  const pb = frameProblems(bright);
  assert.ok(pb.some(p => p.rule === 'ink' && p.level === 'warn'));
  assert.ok(pb.some(p => p.rule === 'outline' && p.level === 'warn'));
  // 63 distinct colours exceeds the Art editor's 62.
  const many = img(63, 1, x => rgba(x * 4, 10, 20, 255));
  assert.ok(frameProblems(frameStats(many)).some(p => p.rule === 'colours' && p.level === 'warn'));
  // Palette info reports colours outside the allowed set.
  const pal = frameStats(img(1, 1, () => rgba(255, 0, 0, 255)));
  assert.ok(frameProblems(pal, { palette: new Set(['#171931']) }).some(p => p.rule === 'palette' && p.level === 'info'));
});

test('art tools: ground drift, hex literals, body rect and overflow are pure and exact', () => {
  const one = frameStats(img(3, 3, (x, y) => x === 1 && y === 1 ? rgba(23, 25, 49, 255) : [0, 0, 0, 0]));
  const two = frameStats(img(3, 3, (x, y) => x === 1 && y === 2 ? rgba(23, 25, 49, 255) : [0, 0, 0, 0]));
  assert.deepEqual(groundDrift([one, two]), { min: 1, max: 2, drift: 1 });
  const src = "const a = '#ABC', b = '#112233', c = 'rgba(1,2,3,1)'; // '#445566'";
  assert.deepEqual([...hexLiterals(src)].sort(), ['#112233', '#445566', '#aabbcc']);
  // bodyRect: feet base puts the body bottom at the anchor; center base centres it.
  const feet = bodyRect({ x: 10, y: 20, base: 'feet' }, { w: 8, h: 12 });
  assert.deepEqual(feet, { x: 6, y: 8, w: 8, h: 12 });
  const centre = bodyRect({ x: 10, y: 20, base: 'center' }, { w: 8, h: 12 });
  assert.deepEqual(centre, { x: 6, y: 14, w: 8, h: 12 });
  const scaled = bodyRect({ x: 30, y: 42, base: 'feet', drawScale: 0.5 }, { w: 8, h: 14 });
  assert.deepEqual(scaled, { x: 22, y: 14, w: 16, h: 28 });
  assert.deepEqual(boxOverflow({ x: 0, y: 0, w: 10, h: 10 }, { x: 2, y: 3, w: 4, h: 5 }), { left: 2, right: 4, top: 3, bottom: 2 });
  assert.equal(boxOverflow(null, feet), null);
  assert.ok(DARK < 64);
});

// --- sprite-sheet pure parts --------------------------------------------------------------------
test('art tools: sprite-sheet parseArgs validates options and reports usage', () => {
  const o = parseArgs(['hound']);
  assert.equal(o.actor, 'hound'); assert.equal(o.scale, 4); assert.equal(o.facing, 'both'); assert.equal(o.bg, '#0d0a12');
  assert.equal(o.gif, false); assert.equal(o.hitbox, false); assert.equal(o.fps, 12);
  const eq = parseArgs(['wk_veil', '--states=watch,dive', '--scale=2', '--facing=right', '--bg', '#112233', '--fps=24', '--gif', '--hitbox', '--strict', '--json']);
  assert.deepEqual(eq.states, ['watch', 'dive']); assert.equal(eq.scale, 2); assert.equal(eq.facing, 'right');
  assert.equal(eq.bg, '#112233'); assert.equal(eq.fps, 24); assert.ok(eq.gif && eq.hitbox && eq.strict && eq.json);
  assert.equal(parseArgs(['--list']).list, true);
  assert.equal(parseArgs(['--help']).help, true);
  for (const bad of [[], ['hound', 'extra'], ['hound', '--bogus'], ['hound', '--scale', '9'], ['hound', '--scale', 'x'],
    ['hound', '--scale'], ['hound', '--states'], ['hound', '--states', ','], ['hound', '--facing', 'up'],
    ['hound', '--bg', 'red'], ['hound', '--fps', '0'], ['hound', '--fps', '61'], ['hound', '--scale', '2', '--scale', '3']]) {
    assert.throws(() => parseArgs(bad), Error, bad.join(' '));
  }
  assert.match(USAGE, /--hitbox/);
});

test('art tools: sprite-sheet composeStrip mirrors, scales and overlays boxes; composeGrid handles mixed cells', () => {
  const f = (c, w = 2, h = 2) => ({ width: w, height: h, data: img(w, h, (x, y) => x === 0 && y === 0 ? rgba(...c) : [0, 0, 0, 0]).data });
  const frames = [{ img: f([255, 0, 0]), boxes: null }, { img: f([0, 255, 0]), boxes: null }];
  const strip = composeStrip(frames, { bg: '#000000', facing: 'right', scale: 1 });
  assert.equal(strip.width, 4); assert.equal(strip.height, 2);
  assert.deepEqual(pixel(strip, 0, 0), [255, 0, 0, 255]);
  assert.deepEqual(pixel(strip, 2, 0), [0, 255, 0, 255]);
  assert.deepEqual(pixel(strip, 1, 1), [0, 0, 0, 255], 'background fills transparency');
  const both = composeStrip(frames, { bg: '#000000', facing: 'both', scale: 1 });
  assert.equal(both.height, 4);
  assert.deepEqual(pixel(both, 1, 2), [255, 0, 0, 255], 'left row is the mirrored frame');
  const scaled = composeStrip(frames, { bg: '#000000', facing: 'right', scale: 2 });
  assert.equal(scaled.width, 8); assert.equal(scaled.height, 4);
  // Hitbox overlay draws the ice body box dims.
  const withBox = composeStrip([{ img: f([255, 0, 0], 6, 6), boxes: [{ role: 'body', x: 1, y: 1, w: 4, h: 4 }] }], { bg: '#000000', facing: 'right', hitbox: true });
  const hasIce = Array.from({ length: 6 * 6 }, (_, k) => pixel(withBox, k % 6, Math.floor(k / 6))).some(c => c[0] === 136 && c[1] === 255 && c[2] === 250);
  assert.ok(hasIce, 'ice box pixels are drawn');
  const g = composeGrid([{ state: 'a', frames: [{ img: f([255, 0, 0], 2, 2), boxes: null }] }, { state: 'b', frames: [{ img: f([0, 0, 255], 3, 4), boxes: null }] }], { bg: '#000000' });
  assert.equal(g.width, 3); assert.equal(g.height, 2 + 2 + 4);
  assert.deepEqual(pixel(g, 0, 0), [255, 0, 0, 255]);
  assert.deepEqual(pixel(g, 0, 4), [0, 0, 255, 255]);
  // pure flip/scale
  const f1 = img(2, 1, x => x === 0 ? rgba(9, 8, 7, 255) : [0, 0, 0, 0]);
  const flipped = flipImage(f1);
  assert.deepEqual(pixel(flipped, 1, 0), [9, 8, 7, 255]);
  const up = scaleImage(f1, 2);
  assert.equal(up.width, 4);
  assert.deepEqual(pixel(up, 1, 1), [9, 8, 7, 255]);
});
