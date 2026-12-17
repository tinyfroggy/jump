// Animated GIF (GIF89a) encode/decode in plain JS for the art tools: pose loops for PR pictures and
// reviews without ffmpeg. No dependencies.
//
//   encodeGif({ width, height, frames: [{ data: RGBA, delay: ms }], loop = 0 })
//     -> { bytes: Buffer, colours, quantized }
//   Pixels with alpha < 128 become the transparent index. One global colour table; when a GIF needs
//   more than 255 colours it is reduced to a fixed 6x7x6 cube (quantized: true) and the tool says so.
//   decodeGif(bytes) -> { width, height, loop, frames: [{ data: RGBA, delay: ms }] }  (for tests and checks)

const lzwMinSize = n => Math.max(2, Math.ceil(Math.log2(Math.max(2, n))));

// GIF-flavour LZW (variable code width, clear at 4096), packed LSB first.
export function lzwEncode(indices, minSize) {
  const clear = 1 << minSize, eoi = clear + 1, out = [];
  let size = minSize + 1, next = eoi + 1, acc = 0, bits = 0;
  const emit = code => { acc |= code << bits; bits += size; while (bits >= 8) { out.push(acc & 255); acc >>>= 8; bits -= 8; } };
  let dict = new Map();
  emit(clear);
  if (!indices.length) { emit(eoi); if (bits) out.push(acc & 255); return Uint8Array.from(out); }
  let cur = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i], key = cur * 4096 + k, hit = dict.get(key);
    if (hit !== undefined) { cur = hit; continue; }
    emit(cur);
    if (next === 4096) { emit(clear); dict = new Map(); next = eoi + 1; size = minSize + 1; }
    else { if (next >= 1 << size) size++; dict.set(key, next++); }
    cur = k;
  }
  emit(cur);
  emit(eoi);
  if (bits) out.push(acc & 255);
  return Uint8Array.from(out);
}

export function lzwDecode(bytes, minSize, pixelCount) {
  const clear = 1 << minSize, eoi = clear + 1, out = new Uint8Array(pixelCount);
  let size = minSize + 1, next = eoi + 1, pos = 0, acc = 0, bits = 0, p = 0, prev = -1;
  let prefix = new Int32Array(4096), suffix = new Uint8Array(4096), first = new Uint8Array(4096);
  const reset = () => { size = minSize + 1; next = eoi + 1; prev = -1; };
  for (let i = 0; i < clear; i++) { prefix[i] = -1; suffix[i] = i; first[i] = i; }
  const stack = new Uint8Array(4097);
  while (true) {
    while (bits < size) { if (p >= bytes.length) return out; acc |= bytes[p++] << bits; bits += 8; }
    const code = acc & ((1 << size) - 1); acc >>>= size; bits -= size;
    if (code === clear) { reset(); continue; }
    if (code === eoi) return out;
    let c = code, sp = 0;
    if (prev === -1) { if (pos < pixelCount) out[pos++] = suffix[c]; prev = c; continue; }
    if (code >= next) { stack[sp++] = first[prev]; c = prev; }
    while (c >= clear) { stack[sp++] = suffix[c]; c = prefix[c]; }
    stack[sp++] = c;
    const head = c;
    while (sp && pos < pixelCount) out[pos++] = stack[--sp];
    if (next < 4096) { prefix[next] = prev; suffix[next] = head; first[next] = first[prev]; next++; if (next === 1 << size && size < 12) size++; }
    prev = code;
  }
}

const cube = (r, g, b) => [Math.round(r / 51) * 51, Math.round(g / 42.5) * 42.5 | 0, Math.round(b / 51) * 51];

export function encodeGif({ width, height, frames, loop = 0 }) {
  if (!(width > 0 && height > 0 && width < 65536 && height < 65536)) throw new Error(`gif: bad size ${width}x${height}`);
  if (!Array.isArray(frames) || !frames.length) throw new Error('gif: no frames');
  for (const [i, f] of frames.entries()) if (!f || !f.data || f.data.length !== width * height * 4) throw new Error(`gif: frame ${i} is not ${width}x${height} RGBA`);
  // Palette: every opaque colour once, in first-seen order.
  const colours = new Map();
  let transparent = false;
  for (const f of frames) for (let i = 0; i < f.data.length; i += 4) {
    if (f.data[i + 3] < 128) { transparent = true; continue; }
    const k = (f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2];
    if (!colours.has(k)) colours.set(k, colours.size);
  }
  const limit = transparent ? 255 : 256;
  let quantized = false, map = c => colours.get(c);
  let table = [...colours.keys()];
  if (table.length > limit) {
    quantized = true;
    const q = new Map();
    table = [];
    map = c => {
      const [r, g, b] = cube((c >> 16) & 255, (c >> 8) & 255, c & 255), k = (r << 16) | (g << 8) | b;
      if (!q.has(k)) { q.set(k, table.length); table.push(k); }
      return q.get(k);
    };
  }
  const tIndex = transparent ? (quantized ? 255 : table.length) : -1;
  const indexed = frames.map(f => {
    const ix = new Uint8Array(width * height);
    for (let p = 0, i = 0; p < ix.length; p++, i += 4) ix[p] = f.data[i + 3] < 128 ? tIndex : map((f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2]);
    return ix;
  });
  const used = Math.max(table.length + (transparent ? 1 : 0), quantized ? 256 : 0, 2);
  const bitsPer = Math.max(1, Math.ceil(Math.log2(used)));
  const entries = 1 << bitsPer;
  const out = [];
  const u16 = v => out.push(v & 255, (v >> 8) & 255);
  out.push(...Buffer.from('GIF89a', 'ascii'));
  u16(width); u16(height);
  out.push(0x80 | ((bitsPer - 1) << 4) | (bitsPer - 1), 0, 0);
  for (let i = 0; i < entries; i++) { const c = table[i] ?? 0; out.push((c >> 16) & 255, (c >> 8) & 255, c & 255); }
  // NETSCAPE2.0 loop extension
  out.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0', 'ascii'), 3, 1); u16(loop); out.push(0);
  const minSize = lzwMinSize(entries);
  indexed.forEach((ix, n) => {
    const delay = Math.max(2, Math.round((frames[n].delay ?? 100) / 10));
    // Graphic control: disposal 2 (restore to background) so transparent frames never smear.
    out.push(0x21, 0xf9, 4, (2 << 2) | (transparent ? 1 : 0)); u16(delay); out.push(transparent ? tIndex : 0, 0);
    out.push(0x2c); u16(0); u16(0); u16(width); u16(height); out.push(0);
    out.push(minSize);
    const data = lzwEncode(ix, minSize);
    for (let i = 0; i < data.length; i += 255) { const part = data.subarray(i, i + 255); out.push(part.length, ...part); }
    out.push(0);
  });
  out.push(0x3b);
  return { bytes: Buffer.from(out), colours: table.length, quantized };
}

export function decodeGif(bytes) {
  const b = Uint8Array.from(bytes);
  if (String.fromCharCode(...b.subarray(0, 6)) !== 'GIF89a' && String.fromCharCode(...b.subarray(0, 6)) !== 'GIF87a') throw new Error('gif: not a GIF');
  const u16 = p => b[p] | (b[p + 1] << 8);
  const width = u16(6), height = u16(8), flags = b[10];
  let p = 13, global = null;
  if (flags & 0x80) { const n = 1 << ((flags & 7) + 1); global = b.subarray(p, p + n * 3); p += n * 3; }
  const frames = [];
  let loop = null, delay = 0, tIdx = -1, disposal = 0;
  let canvas = new Uint8ClampedArray(width * height * 4);
  while (p < b.length) {
    const tag = b[p++];
    if (tag === 0x3b) break;
    if (tag === 0x21) {
      const label = b[p++];
      if (label === 0xf9) { const f = b[p + 1]; disposal = (f >> 2) & 7; delay = u16(p + 2) * 10; tIdx = f & 1 ? b[p + 4] : -1; }
      if (label === 0xff && String.fromCharCode(...b.subarray(p + 1, p + 12)) === 'NETSCAPE2.0') loop = u16(p + 14);
      while (b[p]) p += b[p] + 1;
      p++;
      continue;
    }
    if (tag !== 0x2c) throw new Error(`gif: unexpected block 0x${tag.toString(16)} at ${p - 1}`);
    const x = u16(p), y = u16(p + 2), w = u16(p + 4), h = u16(p + 6), f = b[p + 8];
    p += 9;
    let table = global;
    if (f & 0x80) { const n = 1 << ((f & 7) + 1); table = b.subarray(p, p + n * 3); p += n * 3; }
    if (f & 0x40) throw new Error('gif: interlaced frames are not supported');
    const minSize = b[p++], parts = [];
    while (b[p]) { parts.push(b.subarray(p + 1, p + 1 + b[p])); p += b[p] + 1; }
    p++;
    const data = new Uint8Array(parts.reduce((n, s) => n + s.length, 0));
    let o = 0; for (const s of parts) { data.set(s, o); o += s.length; }
    const ix = lzwDecode(data, minSize, w * h);
    const before = canvas.slice();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = ix[j * w + i];
      if (k === tIdx) continue;
      const d = ((y + j) * width + x + i) * 4;
      canvas[d] = table[k * 3]; canvas[d + 1] = table[k * 3 + 1]; canvas[d + 2] = table[k * 3 + 2]; canvas[d + 3] = 255;
    }
    frames.push({ data: canvas.slice(), delay });
    if (disposal === 2) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) canvas.fill(0, ((y + j) * width + x + i) * 4, ((y + j) * width + x + i) * 4 + 4); }
    else if (disposal === 3) canvas = before;
    delay = 0; tIdx = -1; disposal = 0;
  }
  return { width, height, loop, frames };
}
