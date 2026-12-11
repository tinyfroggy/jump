// Validates the M4 environment / UI sprite files against tools/env/manifest.mjs and writes
// contact sheets (PNG) recoloured with every zone palette.
//   node tools/env/sprite-check.mjs [group ...] [--sheets <dir>] [--partial]
// group: terrain | layers | arch | story | ui (default: all). --partial: missing keys are
// reported but not fatal (while a file is being drawn).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { deflateSync } from 'node:zlib';
import { MANIFEST, FILES } from './manifest.mjs';
import { ZONE_PALETTES, RAMP_KEYS, rampColors } from '../../js/env/palettes.js';

const root = new URL('../../', import.meta.url);
const args = process.argv.slice(2);
const sheetsAt = args.includes('--sheets') ? args[args.indexOf('--sheets') + 1] : null;
const partial = args.includes('--partial');
const groups = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--sheets');
const wanted = groups.length ? groups : Object.keys(FILES);

const errors = [], missing = [];
const ctx = createContext({ window: {} });
for (const g of wanted) {
  const url = new URL(FILES[g], root);
  if (!existsSync(url)) { errors.push(`${FILES[g]}: file missing`); continue; }
  try { runInContext(readFileSync(url, 'utf8'), ctx, { filename: url.pathname }); } catch (e) { errors.push(`${FILES[g]}: ${e.message}`); }
}
const S = ctx.window.SPRITES_ENV || {};
const RAMP = new Set(['.', ...RAMP_KEYS]);
for (const [key, m] of Object.entries(MANIFEST)) {
  if (!wanted.includes(m.file)) continue;
  const s = S[key];
  if (!s) { missing.push(key); continue; }
  const where = k => `${key}: ${k}`;
  if (s.w !== m.w || s.h !== m.h) errors.push(where(`size ${s.w}x${s.h}, expected ${m.w}x${m.h}`));
  if (!Array.isArray(s.frames) || s.frames.length !== m.n) { errors.push(where(`${s.frames && s.frames.length} frames, expected ${m.n}`)); continue; }
  if (m.fixed && !s.palette) errors.push(where('needs its own palette'));
  if (!m.fixed && s.palette) errors.push(where('ramp sprite must not carry a palette'));
  if (s.palette) {
    if (s.palette['.'] !== null) errors.push(where("palette '.' must be null"));
    for (const [sym, col] of Object.entries(s.palette)) if (sym !== '.' && !/^#[0-9a-f]{6}$/i.test(col)) errors.push(where(`colour ${sym}=${col}`));
  }
  const allowed = s.palette ? new Set(Object.keys(s.palette)) : RAMP;
  s.frames.forEach((f, i) => {
    if (!Array.isArray(f) || f.length !== m.h) { errors.push(where(`frame ${i + 1}: ${f && f.length} rows, expected ${m.h}`)); return; }
    f.forEach((row, j) => {
      if (typeof row !== 'string' || row.length !== m.w) { errors.push(where(`frame ${i + 1} row ${j + 1}: width ${row && row.length}, expected ${m.w}`)); return; }
      for (const ch of row) if (!allowed.has(ch)) { errors.push(where(`frame ${i + 1} row ${j + 1}: unknown symbol '${ch}'`)); break; }
    });
  });
}
for (const key of Object.keys(S)) if (!MANIFEST[key]) errors.push(`${key}: not in the manifest`);

// --- contact sheets -------------------------------------------------------------------------
function png(w, h, rgb) {
  const stride = 1 + 3 * w, raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * stride + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    let crc = 0xffffffff;
    for (const b of body) { crc ^= b; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
    const len = Buffer.alloc(4), sum = Buffer.alloc(4);
    len.writeUInt32BE(data.length); sum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, body, sum]);
  };
  const hdr = Buffer.alloc(13);
  hdr.writeUInt32BE(w); hdr.writeUInt32BE(h, 4); hdr[8] = 8; hdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function sheet(keys, palette, file, scale = 3) {
  const gap = 4, maxW = 420;
  let x = gap, y = gap, rowH = 0;
  const place = [];
  for (const key of keys) {
    const s = S[key], gw = (s.w + gap) * s.frames.length;
    if (x + gw > maxW && x > gap) { x = gap; y += rowH + gap; rowH = 0; }
    place.push({ key, x, y });
    x += gw + gap * 2;
    rowH = Math.max(rowH, s.h);
  }
  const W = maxW * scale, H = (y + rowH + gap) * scale, buf = Buffer.alloc(W * H * 3);
  const put = (px, py, hex) => {
    const c = Buffer.from(hex.slice(1), 'hex');
    for (let yy = 0; yy < scale; yy++) for (let xx = 0; xx < scale; xx++) {
      const X = px * scale + xx, Y = py * scale + yy;
      if (X < W && Y < H) c.copy(buf, (Y * W + X) * 3);
    }
  };
  for (let py = 0; py < H / scale; py++) for (let px = 0; px < maxW; px++) put(px, py, ((px >> 2) + (py >> 2)) % 2 ? '#2a2a2a' : '#363636');
  for (const { key, x: px, y: py } of place) {
    const s = S[key], pal = s.palette || palette;
    s.frames.forEach((f, i) => f.forEach((row, j) => [...row].forEach((ch, k) => {
      if (pal[ch]) put(px + i * (s.w + gap) + k, py + j, pal[ch]);
    })));
  }
  writeFileSync(file, png(W, H, buf));
}

if (sheetsAt && !errors.length) {
  mkdirSync(sheetsAt, { recursive: true });
  for (const g of wanted) {
    const keys = Object.keys(MANIFEST).filter(k => MANIFEST[k].file === g && S[k]);
    if (!keys.length) continue;
    if (g === 'ui') { sheet(keys, {}, `${sheetsAt}/ui.png`); continue; }
    for (const [z, pal] of Object.entries(ZONE_PALETTES)) {
      const ks = g === 'terrain' || g === 'layers' ? keys.filter(k => k.includes(`_${z}_`)) : keys;
      sheet(ks, rampColors(pal), `${sheetsAt}/${g}-${z}.png`, g === 'layers' ? 2 : 3);
    }
  }
}

const total = Object.values(MANIFEST).filter(m => wanted.includes(m.file)).length;
console.log(`${total - missing.length}/${total} sprites present` + (missing.length ? ` (missing: ${missing.join(', ')})` : ''));
for (const e of errors) console.log('ERROR', e);
if (errors.length || (missing.length && !partial)) process.exit(1);
console.log('OK' + (sheetsAt && !errors.length ? `, sheets in ${sheetsAt}` : ''));
