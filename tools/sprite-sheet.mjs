import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

// One plain named line for any failure, never a stack trace with this copy's
// absolute path (D7-7). Inlined from tools/works/cli.mjs so this checker stays
// runnable as a standalone copy, like pack-windows inlines its own guard.
{
  const root = fileURLToPath(new URL('..', import.meta.url));
  const plainMessage = e => {
    const stderr = e && e.stderr ? String(e.stderr).trim() : '';
    let msg = stderr || String((e && e.message) || e);
    const lines = msg.split('\n').filter(l => l.trim() && !/^\s+at\s/.test(l) && !/^Command failed:/.test(l) && !/^Node\.js v/.test(l));
    msg = (lines[0] || msg.split('\n')[0].replace(/^Command failed:\s*\S+(?:\s+\S+)*\s*/, '') || 'internal error').trim();
    if (root) msg = msg.split(root).join('');
    msg = msg.replace(/\s+imported from \S+$/, '').replace(/^file:\/\//, '');
    return msg || 'internal error';
  };
  const handler = e => { console.error(`sprite-sheet: ${plainMessage(e)}`); process.exit(1); };
  process.on('uncaughtException', handler);
  process.on('unhandledRejection', handler);
}

const expected = {
  ch_tile_wall: [16, 16, 4],
  ch_tile_top: [16, 16, 1],
  ch_tile_bg: [16, 16, 2],
  ch_bg_far: [64, 64, 1],
  ch_spikes: [16, 16, 1],
  ch_slag: [16, 16, 2],
  ch_crumble: [16, 16, 3],
  ch_cracked: [16, 16, 1],
  ch_oneway: [16, 6, 1],
  ch_anchor: [12, 12, 2],
  ch_pedestal: [16, 10, 1],
  ch_relic: [12, 12, 2],
  ch_gate: [16, 48, 2],
  ch_bell: [12, 16, 2],
  ch_heart_full: [9, 8, 1],
  ch_heart_empty: [9, 8, 1],
  en_crawler: [14, 10, 3],
  en_drifter: [12, 12, 3],
  en_sentry: [12, 12, 3],
  en_charger: [18, 14, 6],
  en_bulwark: [16, 18, 4],
  en_puffer: [14, 14, 3],
  boss_head: [48, 40, 4],
  boss_hand: [32, 24, 3],
  boss_core: [16, 16, 3],
  boss_wave: [16, 12, 3],
  boss_rune: [16, 16, 2],
};

const context = createContext({ window: {} });
function load(file) {
  const url = new URL(`../js/${file}`, import.meta.url);
  runInContext(readFileSync(url, 'utf8'), context, { filename: url.pathname });
}
load('sprites/base.js');
const original = { ...context.window.SPRITES };
load('sprites/chapter.js');
const sprites = context.window.SPRITES;
assert.deepEqual(Object.keys(sprites).filter(key => !Object.hasOwn(original, key)).sort(),
  Object.keys(expected).sort(), 'chapter sprite keys');
for (const [key, sprite] of Object.entries(original)) {
  assert.equal(sprites[key], sprite, `${key}: original sprite replaced`);
}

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

for (const [key, hurt] of [
  ['en_crawler', 2], ['en_drifter', 2], ['en_sentry', 2], ['en_charger', 5],
  ['en_bulwark', 2], ['boss_head', 2], ['boss_core', 2],
]) {
  const { frames } = sprites[key];
  const silhouette = frame => frame.map(row => row.replace(/[^.]/g, '#')).join('\n');
  assert.equal(silhouette(frames[hurt]), silhouette(frames[0]), `${key}: hurt silhouette`);
}

const scale = 4;
const gutter = 4;
const margin = 6;
const sheetWidth = 238;
const groups = Object.keys(sprites).filter(key => /^(ch|en|boss)_/.test(key));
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

rectangle(0, 0, sheetWidth, height / scale, '#18131b');
for (const { key, x, y, groupWidth, frameWidth, frameHeight } of placements) {
  rectangle(x, y, groupWidth, frameHeight + 2 * gutter, '#29212e');
  const { palette, frames } = sprites[key];
  for (const [i, frame] of frames.entries()) {
    const left = x + gutter + i * (frameWidth + gutter);
    const top = y + gutter;
    rectangle(left, top, frameWidth, frameHeight, '#382c3c');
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
const directory = new URL('../reports/m3-first-trial/media/sprites/', import.meta.url);
mkdirSync(directory, { recursive: true });
writeFileSync(new URL('chapter-sheet.png', directory), Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(pixels)),
  chunk('IEND', Buffer.alloc(0)),
]));
console.log(`Validated ${Object.keys(expected).length} sprites and ${frameCount} frames. Wrote ${width}×${height} PNG.`);
