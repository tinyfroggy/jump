// The Strudel renderer's browser: headless Chromium (playwright-core from PLAYWRIGHT_CORE, the same
// browser the browser tests use) with Strudel bundled locally (STRUDEL_BUNDLE, made by ./setup.mjs).
// Nothing is fetched from the network: the page and the bundle are served from disk by a route.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const STRUDEL_HOME = process.env.STRUDEL_HOME || join(homedir(), '.cache', 'jump-strudel');
export const BUNDLE = process.env.STRUDEL_BUNDLE || join(STRUDEL_HOME, 'build', 'strudel.mjs');

export async function openRenderer() {
  if (!process.env.PLAYWRIGHT_CORE) throw new Error('set PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core (see DEVELOPMENT.md)');
  if (!existsSync(BUNDLE)) throw new Error(`no Strudel bundle at ${BUNDLE}: run node tools/audio/strudel/setup.mjs first`);
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.PLAYWRIGHT_CORE);
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const files = {
    '/index.html': ['text/html', '<!doctype html><meta charset="utf-8"><script type="module" src="./page.js"></script>'],
    '/page.js': ['text/javascript', readFileSync(join(HERE, 'page.js'))],
    '/strudel.mjs': ['text/javascript', readFileSync(BUNDLE)],
  };
  await page.route('http://localhost:47811/**', route => {
    const f = files[new URL(route.request().url()).pathname];
    if (!f) return route.fulfill({ status: 404, body: 'no' });
    return route.fulfill({ status: 200, contentType: f[0], body: f[1] });
  });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (process.env.STRUDEL_DEBUG || m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:47811/index.html');
  await page.waitForFunction(() => window.strudelReady === true, null, { timeout: 30000 });
  return {
    // Render one program: { code, cps, cycles, keep } -> { sr, ch: [Float32Array, Float32Array] }
    async render(job) {
      const b64 = await page.evaluate(j => window.renderStrudel(j), job);
      return parseWav(Buffer.from(b64, 'base64'));
    },
    errors,
    close: () => browser.close(),
  };
}

// RIFF WAVE: PCM 16/24/32 or IEEE float 32 -> Float32Array per channel.
export function parseWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV');
  let p = 12, fmt = null, data = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString('ascii', p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(p + 8), chans: buf.readUInt16LE(p + 10), sr: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === 'data') data = buf.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV without fmt or data');
  const bps = fmt.bits / 8, n = Math.floor(data.length / bps / fmt.chans);
  const ch = Array.from({ length: fmt.chans }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.chans; c++) {
    const o = (i * fmt.chans + c) * bps;
    let v;
    if (fmt.tag === 3) v = data.readFloatLE(o);
    else if (fmt.bits === 16) v = data.readInt16LE(o) / 32768;
    else if (fmt.bits === 24) v = data.readIntLE(o, 3) / 8388608;
    else v = data.readInt32LE(o) / 2147483648;
    ch[c][i] = v;
  }
  return { sr: fmt.sr, ch };
}

export function writeWav(ch, sr) {
  const n = ch[0].length, c = ch.length, buf = Buffer.alloc(44 + n * c * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * c * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(c, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * c * 2, 28); buf.writeUInt16LE(c * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * c * 2, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) {
    const v = Math.max(-1, Math.min(1, ch[k][i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + (i * c + k) * 2);
  }
  return buf;
}
