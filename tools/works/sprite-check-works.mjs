import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

// One plain named line for any failure, never a stack trace with this copy's
// absolute path (D7-7). Inlined from tools/works/cli.mjs so this checker stays
// runnable as a standalone copy, like pack-windows inlines its own guard.
{
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const plainMessage = e => {
    const stderr = e && e.stderr ? String(e.stderr).trim() : '';
    let msg = stderr || String((e && e.message) || e);
    const lines = msg.split('\n').filter(l => l.trim() && !/^\s+at\s/.test(l) && !/^Command failed:/.test(l) && !/^Node\.js v/.test(l));
    msg = (lines[0] || msg.split('\n')[0].replace(/^Command failed:\s*\S+(?:\s+\S+)*\s*/, '') || 'internal error').trim();
    if (root) msg = msg.split(root).join('');
    msg = msg.replace(/\s+imported from \S+$/, '').replace(/^file:\/\//, '');
    return msg || 'internal error';
  };
  const handler = e => { console.error(`sprite-check-works: ${plainMessage(e)}`); process.exit(1); };
  process.on('uncaughtException', handler);
  process.on('unhandledRejection', handler);
}

// The sprite list is derived from the game itself (D2-14): every sprite in
// js/sprites/works.js is checked structurally — palette, transparency, and every frame
// the same width and height as its first — so adding a sprite can never break this
// checker with a stale expected-name table before it checks anything.
const context = createContext({ window: { SPRITES: {} } });
const url = new URL('../../js/sprites/works.js', import.meta.url);
runInContext(readFileSync(url, 'utf8'), context, { filename: url.pathname });
const sprites = context.window.SPRITES;
const groups = Object.keys(sprites).sort();
assert.ok(groups.length, 'works.js defines at least one sprite');

let frameCount = 0;
for (const key of groups) {
  const sprite = sprites[key];
  assert.ok(sprite && typeof sprite === 'object', `${key}: a sprite object`);
  const { palette, frames } = sprite;
  assert.ok(palette && typeof palette === 'object', `${key}: palette`);
  assert.equal(palette['.'], null, `${key}: transparency`);
  for (const [symbol, color] of Object.entries(palette)) {
    assert.equal([...symbol].length, 1, `${key}: palette symbol ${symbol}`);
    if (symbol !== '.') assert.match(color, /^#[0-9a-f]{6}$/i, `${key}: color ${symbol}`);
  }
  assert.ok(Array.isArray(frames) && frames.length, `${key}: frames array`);
  assert.ok(Array.isArray(frames[0]) && frames[0].length && typeof frames[0][0] === 'string' && frames[0][0].length, `${key}: first frame has rows`);
  const height = frames[0].length, width = frames[0][0].length;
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
  frameCount += frames.length;
  console.log(`${key} ${width}×${height} · ${frames.length}`);
}

// Silhouette flash frames for the actors that have one (skipped if a name ever goes away).
for (const name of ['salvager', 'eye', 'carrier', 'piston', 'tracker', 'choir', 'cw_body', 'reg_core']) {
  const sprite = sprites['wk_' + name];
  if (!sprite || !Array.isArray(sprite.frames) || !sprite.frames.length) continue;
  const { frames } = sprite;
  assert.deepEqual(frames.at(-1), frames[0].map(row => row.replace(/[^.]/g, 'W')), name);
}

const scale = 4;
const gutter = 4;
const margin = 6;
// Wide enough for the widest group, so a new wide sprite widens the sheet instead of overflowing it.
const groupWidthOf = key => { const f = sprites[key].frames; return (f[0][0].length + gutter) * f.length + gutter; };
const sheetWidth = Math.max(324, margin * 2 + Math.max(0, ...groups.map(groupWidthOf)));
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
console.log(`Validated ${groups.length} sprites and ${frameCount} frames. Wrote ${width}×${height} PNG.`);
