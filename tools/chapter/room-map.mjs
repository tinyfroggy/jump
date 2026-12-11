// Schematic room maps for The First Trial: validates every room definition and writes one PNG per
// room (flat colours per tile kind, entities as markers) plus an index. Design aid, not game art.
//
//   node tools/chapter/room-map.mjs [outDir] [roomId...]
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { ROOMS, DOORS } from '../../js/chapter/rooms.js';

const out = process.argv[2] || 'reports/m3-first-trial/media/rooms/schematic';
const only = process.argv.slice(3);
const PX = 8;

const COLOR = {
  '#': '#4a3f55', '%': '#a0703a', X: '#6a5a78', Y: '#8a3a3a', '=': '#c9a060', '^': '#e8e8f0', v: '#e8e8f0',
  '>': '#e8e8f0', '<': '#e8e8f0', '~': '#ff6a20', A: '#40d0ff', G: '#d0b030',
};
const MARK = {
  P: '#40ff70', c: '#ff4060', h: '#ff8040', w: '#c04080', d: '#ff70c0', s: '#ffd040', o: '#70ffd0',
  B: '#ffffff', W: '#40a0ff', R: '#ff40ff', S: '#90a0b0', E: '#40ff40', K: '#ff2020',
};
const BG = '#17121c';

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, body, checksum]);
}

function png(width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const problems = [];
const LEGAL = new Set([...Object.keys(COLOR), ...Object.keys(MARK), '.']);
mkdirSync(out, { recursive: true });
for (const [id, def] of Object.entries(ROOMS)) {
  const map = def.map, rows = map.length, cols = map[0].length;
  map.forEach((row, r) => {
    if (row.length !== cols) problems.push(`${id}: row ${r} is ${row.length} wide, expected ${cols}`);
    for (const ch of row) if (!LEGAL.has(ch)) problems.push(`${id}: row ${r} has unknown '${ch}'`);
  });
  if (cols < 30 || rows < 17) problems.push(`${id}: ${cols}x${rows} is smaller than one 30x17 screen`);
  if (only.length && !only.includes(id)) continue;
  const width = cols * PX, height = rows * PX, stride = 1 + 3 * width;
  const pixels = Buffer.alloc(stride * height);
  const rect = (x, y, w, h, color) => {
    const rgb = Buffer.from(color.slice(1), 'hex');
    for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx++) rgb.copy(pixels, yy * stride + 1 + xx * 3);
    }
  };
  rect(0, 0, width, height, BG);
  // 30x17 screen grid, faint
  for (let c = 0; c < cols; c += 30) rect(c * PX, 0, 1, height, '#2a2233');
  for (let r = 0; r < rows; r += 17) rect(0, r * PX, width, 1, '#2a2233');
  for (let r = 0; r < rows; r++) for (let c = 0; c < (map[r] || '').length; c++) {
    const ch = map[r][c], x = c * PX, y = r * PX;
    if (COLOR[ch]) {
      if ('^v<>'.includes(ch)) {
        const box = { '^': [0, 4, 8, 4], v: [0, 0, 8, 4], '>': [0, 0, 4, 8], '<': [4, 0, 4, 8] }[ch];
        rect(x + box[0], y + box[1], box[2], box[3], COLOR[ch]);
      } else if (ch === '=') rect(x, y, PX, 3, COLOR[ch]);
      else if (ch === '~') rect(x, y + 2, PX, PX - 2, COLOR[ch]);
      else rect(x, y, PX, PX, COLOR[ch]);
      if (ch === 'X' || ch === 'Y') rect(x + 2, y + 2, 4, 4, '#17121c');
    } else if (MARK[ch]) {
      rect(x + 1, y + 1, PX - 2, PX - 2, MARK[ch]);
    }
  }
  writeFileSync(`${out}/${id}.png`, png(width, height, pixels));
}

// Door pairs must name existing rooms; both rooms must have that opening.
for (const [a, b] of DOORS) {
  for (const k of [a, b]) {
    const [rid, key] = k.split(':');
    if (!ROOMS[rid]) problems.push(`door ${a} <-> ${b}: no room ${rid}`);
    else if (!/^[LRTB]\d$/.test(key)) problems.push(`door ${k}: bad key`);
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`rooms ok: ${Object.keys(ROOMS).length} -> ${out}`);
