// Palette swatches and asset-library contact sheets, rendered in the browser by the game's own
// kit code (js/env/kit.js), so the sheets show exactly what the game bakes.
//
//   PLAYWRIGHT_CORE=... JUMP_URL=http://127.0.0.1:8081/ node tools/m4/art-sheets.mjs <outDir>
// Writes palettes.png, asset-library-<zone>.png (every environment sprite, first frame, 2x),
// ui-library.png (fixed-palette UI sprites) and sprites.json (key, size, frames, file).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const OUT = resolve(process.argv[2] || 'dist/m4-art');
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8081/';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(BASE);
await page.waitForFunction(() => window.JUMP && window.SPRITES_ENV);
const result = await page.evaluate(async () => {
  const kit = await import('/js/env/kit.js');
  const pals = await import('/js/env/palettes.js');
  const { ZONES } = await import('/js/env/zones.js');
  const FONT = '12px monospace', BG = '#0b080b', INK = '#e8dcc8', DIM = '#8a7f74';
  const png = c => c.toDataURL('image/png');
  const out = {};

  // Palettes: one row per zone, every ramp symbol with its hex value.
  const keys = pals.RAMP_KEYS, sw = 64;
  const reserved = [['player', '#5fb0ff'], ['dash', '#7fe8ff'], ['hostile', '#ff5fa0'], ['pickup', '#fff2a0'], ['hazard', '#ff6a20']];
  const pc = document.createElement('canvas');
  pc.width = 150 + keys.length * sw + 80; pc.height = 40 + (pals.ZONE_IDS.length + 1) * 74;
  let g = pc.getContext('2d');
  g.fillStyle = BG; g.fillRect(0, 0, pc.width, pc.height); g.font = FONT;
  g.fillStyle = INK; g.fillText('Zone palettes (direction A "Ember Gothic"): ramp 0-7, trim a/b, tertiary c/d, emissive e/f, outline k', 10, 20);
  pals.ZONE_IDS.forEach((z, i) => {
    const y = 40 + i * 74, col = pals.rampColors(pals.ZONE_PALETTES[z]);
    g.fillStyle = INK; g.fillText(z, 10, y + 26); g.fillStyle = DIM; g.fillText((ZONES[z] && ZONES[z].name) || '', 10, y + 42);
    keys.forEach((k, j) => {
      g.fillStyle = col[k]; g.fillRect(150 + j * sw, y, sw - 4, 40);
      g.fillStyle = DIM; g.fillText(k, 150 + j * sw, y + 54); g.fillText(col[k].slice(1), 150 + j * sw + 12, y + 54);
    });
  });
  const ry = 40 + pals.ZONE_IDS.length * 74;
  g.fillStyle = INK; g.fillText('reserved', 10, ry + 26); g.fillStyle = DIM; g.fillText('gameplay only', 10, ry + 42);
  reserved.forEach(([n, c], j) => { g.fillStyle = c; g.fillRect(150 + j * sw * 2, ry, sw * 2 - 4, 40); g.fillStyle = DIM; g.fillText(`${n} ${c}`, 150 + j * sw * 2, ry + 54); });
  out['palettes.png'] = png(pc);

  // Asset library: every indexed environment sprite, first frame at 2x, per zone.
  const defs = window.SPRITES_ENV, envKeys = Object.keys(defs).filter(k => !defs[k].palette).sort();
  const uiKeys = Object.keys(defs).filter(k => defs[k].palette).sort();
  const list = [];
  function sheet(title, items, art) {
    const S = 2, pad = 10, colW = 150, maxW = 1500;
    // Shelf packing: cells as wide as max(sprite, label), rows as tall as the tallest sprite.
    const cells = items.map(k => { const f = art(k); return { k, f: f && f[0], n: f ? f.length : 0 }; }).filter(c => c.f);
    let x = pad, y = 34, rowH = 0; const pos = [];
    for (const c of cells) {
      const w = Math.max(colW, c.f.width * S + pad), h = c.f.height * S + 30;
      if (x + w > maxW) { x = pad; y += rowH; rowH = 0; }
      pos.push([c, x, y]); x += w; rowH = Math.max(rowH, h);
    }
    const sc = document.createElement('canvas'); sc.width = maxW; sc.height = y + rowH + pad;
    const sg = sc.getContext('2d'); sg.imageSmoothingEnabled = false;
    sg.fillStyle = BG; sg.fillRect(0, 0, sc.width, sc.height); sg.font = FONT;
    sg.fillStyle = INK; sg.fillText(title, pad, 20);
    for (const [c, px, py] of pos) {
      sg.fillStyle = '#16111a'; sg.fillRect(px, py, c.f.width * S, c.f.height * S);
      sg.drawImage(c.f, px, py, c.f.width * S, c.f.height * S);
      sg.fillStyle = DIM; sg.fillText(`${c.k}${c.n > 1 ? ` x${c.n}` : ''}`, px, py + c.f.height * S + 14);
    }
    return { canvas: sc, cells };
  }
  for (const z of pals.ZONE_IDS) {
    const s = sheet(`Asset library - ${z} palette (${envKeys.length} indexed sprites, first frame, 2x)`, envKeys, k => kit.envArt(k, z, 'front'));
    out[`asset-library-${z}.png`] = png(s.canvas);
  }
  const u = sheet(`UI library (${uiKeys.length} fixed-palette sprites, 2x)`, uiKeys, k => kit.uiArt(k));
  out['ui-library.png'] = png(u.canvas);
  for (const k of envKeys) list.push({ key: k, w: defs[k].w, h: defs[k].h, frames: defs[k].frames.length, palette: 'zone ramp' });
  for (const k of uiKeys) list.push({ key: k, w: defs[k].w, h: defs[k].h, frames: defs[k].frames.length, palette: 'fixed' });
  return { out, list };
});
for (const [name, url] of Object.entries(result.out)) writeFileSync(join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
writeFileSync(join(OUT, 'sprites.json'), JSON.stringify(result.list, null, 1) + '\n');
console.log(`${Object.keys(result.out).length} sheets, ${result.list.length} sprites -> ${OUT}; page errors ${errors.length}`);
await browser.close();
process.exit(errors.length ? 1 : 0);
