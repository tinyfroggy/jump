// Export an actor module's frames as an Art Editor import plus one PNG per frame.
//   node path/to/export.mjs <stem> <state>:<count>:<fps> ...     e.g.  export.mjs mimic sealed:8:7 burst:8:32
// Run from the repo root with the game already served (JUMP_URL, default http://127.0.0.1:8081/) and
// PLAYWRIGHT_CORE set (see tools/works/browser-kit.mjs). Calls js/works/art/actors/<stem>.js <stem>Sprite(state, i).
// Writes dist/review/<stem>/<stem>.json and <state><i>.png only, after every frame is verified.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const fail = m => { console.error('export: ' + m); process.exit(1); };
const [stem, ...specs] = process.argv.slice(2);
if (!/^[a-z][A-Za-z0-9]*$/.test(stem || '')) fail('usage: export.mjs <stem> <state>:<count>:<fps> ...  (stem like "mimic")');
if (!specs.length) fail('give at least one <state>:<count>:<fps>');
const states = [], seen = new Set();
for (const s of specs) {
  const [state, c, f, ...extra] = s.split(':'), count = Number(c), fps = Number(f);
  // A state ending in a digit would make <state><i>.png names ambiguous.
  if (extra.length || !/^[a-z][A-Za-z_]*$/.test(state) || !/^\d+$/.test(c || '') || count < 1 || count > 64 || !(fps > 0 && fps <= 120)) {
    fail(`bad spec "${s}" (want state:count:fps, state letters/_ only, count 1-64, fps 1-120)`);
  }
  if (seen.has(state)) fail(`duplicate state "${state}"`);
  seen.add(state); states.push({ state, count, fps });
}

const kitPath = join(process.cwd(), 'tools/works/browser-kit.mjs');
if (!existsSync(kitPath)) fail('run from the repo root (tools/works/browser-kit.mjs not found in the current folder)');
const { chromium, openPage, ready, BASE } = await import(pathToFileURL(kitPath).href);
const browser = await (await chromium()).launch({ headless: true, ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}) });
let data;
try {
  const { page, errors } = await openPage(browser, { viewport: { width: 960, height: 540 }, legacy: {} });
  try { await page.goto(BASE + '?works=new&noscene'); } catch (e) { fail(`cannot open ${BASE} (is the game running? set JUMP_URL): ${e.message.split('\n')[0]}`); }
  await ready(page, 'window.JUMP && JUMP.world.works');
  data = await page.evaluate(async ({ stem, states }) => {
    const mod = await import(`/js/works/art/actors/${stem}.js`).catch(e => { throw Error(`cannot import js/works/art/actors/${stem}.js: ${e.message}`); });
    const sprite = mod[stem + 'Sprite'];
    if (typeof sprite !== 'function') throw Error(`${stem}.js does not export ${stem}Sprite`);
    const { frameCanvas } = await import('/editor/common.js');
    const KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const sprites = {}, imgs = {};
    for (const { state, count, fps } of states) {
      const palette = { '.': null }, codes = new Map(), frames = [];
      let w = 0, h = 0;
      for (let i = 0; i < count; i++) {
        const where = `${state} frame ${i}`;
        const img = sprite(state, i);
        if (!img || !img.width || !img.height || !img.getContext) throw Error(`${where}: not a non-empty canvas`);
        if (!i) { w = img.width; h = img.height; }
        else if (img.width !== w || img.height !== h) throw Error(`${where}: ${img.width}x${img.height}, expected ${w}x${h}`);
        imgs[state + i] = img.toDataURL('image/png');
        const px = img.getContext('2d').getImageData(0, 0, w, h).data, rows = [];
        for (let y = 0; y < h; y++) {
          let row = '';
          for (let x = 0; x < w; x++) {
            const a = (y * w + x) * 4;
            if (!px[a + 3]) { row += '.'; continue; }
            if (px[a + 3] !== 255) throw Error(`${where}: semi-transparent pixel at ${x},${y}`);
            const hex = '#' + Array.from(px.slice(a, a + 3), c => c.toString(16).padStart(2, '0')).join('');
            if (!codes.has(hex)) {
              if (codes.size >= KEYS.length) throw Error(`${state}: more than ${KEYS.length} colours (palette overflow)`);
              const k = KEYS[codes.size]; codes.set(hex, k); palette[k] = hex;
            }
            row += codes.get(hex);
          }
          rows.push(row);
        }
        frames.push(rows);
        const back = frameCanvas({ palette, frames }, i).getContext('2d').getImageData(0, 0, w, h).data;
        if (back.length !== px.length || !px.every((v, j) => back[j] === v)) throw Error(`${where}: frameCanvas does not reproduce the pixels`);
      }
      sprites[`${stem}_${state}`] = { frames, palette, kind: 'enemy', fps };
    }
    return { sprites, imgs };
  }, { stem, states }).catch(e => fail(e.message.replace(/^page\.evaluate: (Error: )?/, '').split('\n')[0]));
  if (errors.length) fail('page errors:\n' + errors.join('\n'));
} finally { await browser.close(); }

const dir = join(process.cwd(), 'dist/review', stem);
mkdirSync(dir, { recursive: true });
for (const [n, url] of Object.entries(data.imgs)) writeFileSync(join(dir, n + '.png'), Buffer.from(url.split(',')[1], 'base64'));
writeFileSync(join(dir, stem + '.json'), JSON.stringify({ sprites: data.sprites }));
console.log(`export: ${Object.keys(data.imgs).length} frames verified -> dist/review/${stem}/ (${stem}.json + PNGs)`);
