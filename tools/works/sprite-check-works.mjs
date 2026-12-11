import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { deflateSync } from 'node:zlib';

const expected = {
  wk_salvager: [14, 10, 3],
  wk_eye: [12, 12, 3],
  wk_carrier: [16, 14, 3],
  wk_piston: [18, 14, 6],
  wk_tracker: [12, 12, 3],
  wk_choir: [16, 18, 4],
  wk_keeper: [18, 22, 2],
  wk_attendant: [16, 24, 2],
  wk_technician: [16, 20, 2],
  wk_conduit: [20, 20, 2],
  wk_rest: [16, 24, 2],
  wk_pickup: [16, 16, 2],
  wk_module: [12, 12, 2],
  wk_hook_pickup: [16, 16, 2],
  wk_lift: [32, 12, 2],
  wk_shutter: [16, 48, 2],
  wk_ladder: [16, 16, 1],
  wk_lever: [12, 16, 2],
  wk_icon_hook: [10, 10, 2],
  wk_icon_module: [10, 10, 2],
  wk_mod_icons: [12, 12, 6],
  wk_map_icons: [7, 7, 7],
  wk_cw_body: [32, 36, 5],
  wk_cw_weight: [40, 28, 2],
  wk_rivet: [6, 6, 2],
  wk_reg_core: [48, 44, 5],
  wk_reg_face: [16, 16, 2],
  wk_scan: [8, 8, 2],
  wk_title_mark: [96, 24, 1],
};

const context = createContext({ window: { SPRITES: {} } });
const url = new URL('../../js/sprites-works.js', import.meta.url);
runInContext(readFileSync(url, 'utf8'), context, { filename: url.pathname });
const sprites = context.window.SPRITES;
assert.deepEqual(Object.keys(sprites).sort(), Object.keys(expected).sort());

let frameCount = 0;
for (const [key, [width, height, count]] of Object.entries(expected)) {
  const { palette, frames } = sprites[key];
  assert.equal(palette['.'], null, `${key}: transparency`);
  for (const [symbol, color] of Object.entries(palette)) {
    assert.equal([...symbol].length, 1, `${key}: palette symbol ${symbol}`);
    if (symbol !== '.') assert.match(color, /^#[0-9a-f]{6}$/i, `${key}: color ${symbol}`);
  }
  assert.ok(Array.isArray(frames), `${key}: frames array`);
  assert.equal(frames.length, count, `${key}: frame count`);
  for (const [i, frame] of frames.entries()) {
    assert.ok(Array.isArray(frame), `${key} frame ${i + 1}: row array`);
    assert.equal(frame.length, height, `${key} frame ${i + 1}: height`);
    for (const [j, row] of frame.entries()) {
      const label = `${key} frame ${i + 1} row ${j + 1} (${row})`;
      assert.equal(typeof row, 'string', label);
      assert.equal(row.length, width, `${label}: width ${row.length}, expected ${width}`);
      for (const pixel of row) {
        assert.ok(Object.hasOwn(palette, pixel), `${label}: unknown color ${pixel}`);
      }
    }
  }
  frameCount += count;
  console.log(`${key} ${width}×${height} · ${count}`);
}

for (const name of ['salvager', 'eye', 'carrier', 'piston', 'tracker', 'choir', 'cw_body', 'reg_core']) {
  const { frames } = sprites['wk_' + name];
  assert.deepEqual(frames.at(-1), frames[0].map(row => row.replace(/[^.]/g, 'W')), name);
}

const scale = 4;
const gutter = 4;
const margin = 6;
const sheetWidth = 324;
const groups = Object.keys(expected);
const placements = [];
let x = margin;
let y = margin;
let rowHeight = 0;
for (const key of groups) {
  const { frames } = sprites[key];
  const frameWidth = frames[0][0].length;
  const frameHeight = frames[0].length;
  const groupWidth = (frameWidth + gutter) * frames.length + gutter;
  if (x + groupWidth > sheetWidth - margin && x > margin) {
    x = margin;
    y += rowHeight + gutter;
    rowHeight = 0;
  }
  placements.push({ key, x, y, groupWidth, frameWidth, frameHeight });
  x += groupWidth + gutter;
  rowHeight = Math.max(rowHeight, frameHeight + 2 * gutter);
}
const width = sheetWidth * scale;
const height = (y + rowHeight + margin) * scale;
const stride = 1 + 3 * width;
const pixels = Buffer.alloc(stride * height);

function rectangle(x, y, w, h, color) {
  const rgb = Buffer.from(color.slice(1), 'hex');
  const line = Buffer.alloc(w * scale * 3).fill(rgb);
  for (let row = y * scale; row < (y + h) * scale; row++) {
    line.copy(pixels, row * stride + 1 + x * scale * 3);
  }
}

rectangle(0, 0, sheetWidth, height / scale, '#101219');
for (const { key, x, y, groupWidth, frameWidth, frameHeight } of placements) {
  rectangle(x, y, groupWidth, frameHeight + 2 * gutter, '#1b1e29');
  const { palette, frames } = sprites[key];
  for (const [i, frame] of frames.entries()) {
    const left = x + gutter + i * (frameWidth + gutter);
    const top = y + gutter;
    rectangle(left, top, frameWidth, frameHeight, '#292d39');
    for (const [j, row] of frame.entries()) {
      for (const [k, symbol] of [...row].entries()) {
        if (palette[symbol]) rectangle(left + k, top + j, 1, 1, palette[symbol]);
      }
    }
  }
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  const length = Buffer.alloc(4);
  const checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, body, checksum]);
}

const header = Buffer.alloc(13);
header.writeUInt32BE(width);
header.writeUInt32BE(height, 4);
header[8] = 8;
header[9] = 2;
const directory = new URL('../../dist/works/art/', import.meta.url);
mkdirSync(directory, { recursive: true });
writeFileSync(new URL('sheet-batch1.png', directory), Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(pixels)),
  chunk('IEND', Buffer.alloc(0)),
]));
console.log(`Validated ${Object.keys(expected).length} sprites and ${frameCount} frames. Wrote ${width}×${height} PNG.`);
