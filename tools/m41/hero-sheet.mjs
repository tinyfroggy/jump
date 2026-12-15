// M4.1 hero comparison sheet: renders hero sprite sets side by side at 1x and enlarged, on dark and
// bright room colours, plus silhouette-only and grayscale rows. Headless Chromium canvas, no deps.
//   PLAYWRIGHT_CORE=... node tools/m41/hero-sheet.mjs <out.png> <setsJs> [keys...]
// setsJs: a sprite file defining window.SPRITES_HERO_EXPLORE / window.SPRITES_HERO (any object of
// {key: {palette, frames}}); the M4 hero (js/sprites/base.js) is always the first column.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const [out, setsFile, ...prefixes] = process.argv.slice(2);
const root = resolve(new URL('../..', import.meta.url).pathname);
const base = readFileSync(join(root, 'js/sprites/base.js'), 'utf8');
const extra = readFileSync(resolve(setsFile), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id=c></canvas>');
await page.addScriptTag({ content: base });
await page.addScriptTag({ content: extra });
const url = await page.evaluate((prefixes) => {
  const S = Object.assign({}, window.SPRITES_HERO_EXPLORE || {}, window.SPRITES_HERO || {});
  const sets = [{ name: 'M4', keys: ['player_idle', 'player_run', 'player_jump', 'player_fall', 'player_wall'].map(k => [k, window.SPRITES[k]]) }];
  for (const p of prefixes) sets.push({ name: p, keys: Object.keys(S).filter(k => k.startsWith(p)).map(k => [k, S[k]]) });
  const BG = [['#0c0608', 'darkest (forge shadow)'], ['#2c1512', 'forge wall'], ['#9688b8', 'bright (spire glass)'], ['#b8704a', 'lit brick']];
  const SC = 5, rowsPerSet = 4;
  const maxFrames = Math.max(...sets.map(s => s.keys.reduce((a, [, d]) => a + d.frames.length, 0)));
  const W = 40 + maxFrames * (18 * SC + 6), H = sets.length * (rowsPerSet * (20 * SC + 10) + 30) + 20;
  const c = document.getElementById('c'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.fillStyle = '#202020'; g.fillRect(0, 0, W, H);
  const frameCanvas = (d, f, mode) => {
    const rows = d.frames[f], h = rows.length, w = rows[0].length, fc = document.createElement('canvas');
    fc.width = w; fc.height = h; const fg = fc.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col = d.palette[rows[y][x]]; if (!col) continue;
      let v = col;
      if (mode === 'sil') v = '#e8e8e8';
      if (mode === 'gray') { const n = parseInt(col.slice(1), 16), l = Math.round(0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)); v = `rgb(${l},${l},${l})`; }
      fg.fillStyle = v; fg.fillRect(x, y, 1, 1);
    }
    return fc;
  };
  let y = 10;
  for (const s of sets) {
    g.fillStyle = '#fff'; g.font = '14px monospace'; g.fillText(s.name, 10, y + 14); y += 22;
    const modes = [['color', 0], ['color', 2], ['sil', 0], ['gray', 1]];
    for (const [mode, bi] of modes) {
      g.fillStyle = BG[bi][0]; g.fillRect(36, y, W - 40, 20 * SC + 4);
      let x = 40;
      for (const [, d] of s.keys) for (let f = 0; f < d.frames.length; f++) {
        const fc = frameCanvas(d, f, mode);
        const bx = x + (18 * SC - fc.width * SC) / 2, by = y + 2 + (20 * SC - fc.height * SC);
        g.drawImage(fc, bx, by, fc.width * SC, fc.height * SC);
        g.drawImage(fc, x + 2, y + 2); // 1x
        x += 18 * SC + 6;
      }
      g.fillStyle = '#aaa'; g.font = '10px monospace'; g.fillText(mode[0], 10, y + 50);
      y += 20 * SC + 10;
    }
    y += 8;
  }
  return c.toDataURL('image/png');
}, prefixes);
writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
console.log('wrote', out);
