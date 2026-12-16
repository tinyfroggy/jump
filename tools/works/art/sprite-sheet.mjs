#!/usr/bin/env node
// One art sheet tool for the whole cast (IMP-1): registry-driven PNG strips, full sprite sheets
// (every state x every frame, both facings), GIF previews (own GIF89a/LZW encoder, no ffmpeg),
// palette/outline/clipping checks and hitbox overlays. Works in Node on a software canvas
// (./pixel-canvas.mjs): no browser, no server, no dependencies.
//
//   node tools/works/art/sprite-sheet.mjs <actor|kind> [options]
//   node tools/works/art/sprite-sheet.mjs --list
//   node tools/works/art/sprite-sheet.mjs --help
//
//   --states a,b     only these states (default: every state)
//   --out DIR        output folder (default dist/review/<id>)
//   --scale N        enlargement for the @Nx strips/sheet (default 4)
//   --facing right|both|left   default both (right, then mirrored)
//   --bg #rrggbb     background (default #0d0a12)
//   --gif            write animated GIF previews (one per state, right and mirror)
//   --fps N          GIF frame rate (default 12)
//   --hitbox         overlay the sim body/hurt/attack boxes and print the overflow margins
//   --strict         exit 1 on art-lint warnings too, not only errors
//   --json           print the manifest as JSON
//   --list           print every sheet id and exit
//   --help           this text
// Exit codes: 0 ok, 1 lint errors (or warnings with --strict) / bad frame, 2 bad arguments.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCast, allArtSheets, resolveSheet, sheetFile, sheetBoxes, sheetShapeBoxes, sheetAnchor, ROOT } from './cast.mjs';
import { encodePng } from './png.mjs';
import { encodeGif } from './gif.mjs';
import { lintSheet, summarise, bodyRect, INK } from './lint.mjs';
import { parseColour } from './pixel-canvas.mjs';

export const USAGE = `Usage: node tools/works/art/sprite-sheet.mjs <actor|kind> [options]
       node tools/works/art/sprite-sheet.mjs --list

Renders a cast actor (or projectile kind) from the game's own SHEETS/FRAMES registries.
  <actor|kind>     sheet id (wk_hound, npc-keeper) or short name (hound, carrier, hero)
  --states a,b     only these states (default all)
  --out DIR        output folder (default dist/review/<id>)
  --scale N        @Nx enlargement (1-8, default 4)
  --facing right|both|left   both writes right and mirrored rows (default both)
  --bg #rrggbb     background colour (default #0d0a12)
  --gif            write animated GIFs (<id>-<state>.gif)
  --fps N          GIF frames per second (1-60, default 12)
  --hitbox         draw the body/hurt/attack boxes and print overflow margins
  --strict         exit 1 on lint warnings as well as errors
  --json           print the run manifest as JSON
  --list           list every sheet id
  --help           show this text
Exit codes: 0 ok, 1 lint errors/bad frame, 2 bad arguments.`;

const HEX = /^#[0-9a-f]{3}(?:[0-9a-f]{3}(?:[0-9a-f]{2})?)?$/i;
const FACINGS = new Set(['right', 'both', 'left']);
const BG_DEFAULT = '#0d0a12';

export function parseArgs(argv) {
  const o = { actor: null, states: null, out: null, scale: 4, facing: 'both', bg: BG_DEFAULT,
    gif: false, fps: 12, hitbox: false, strict: false, json: false, list: false, help: false };
  const valued = new Set(['states', 'out', 'scale', 'facing', 'bg', 'fps']);
  const seen = new Map();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { o.help = true; continue; }
    if (a === '--gif') { o.gif = true; continue; }
    if (a === '--hitbox') { o.hitbox = true; continue; }
    if (a === '--strict') { o.strict = true; continue; }
    if (a === '--json') { o.json = true; continue; }
    if (a === '--list') { o.list = true; continue; }
    if (a.startsWith('-')) {
      const eq = a.indexOf('=');
      const key = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (!valued.has(key)) throw new Error(`unknown option "${a}"`);
      if (seen.has(key)) throw new Error(`--${key} given more than once`);
      seen.set(key, true);
      let val;
      if (eq > 0) val = a.slice(eq + 1);
      else {
        val = argv[++i];
        if (val === undefined || val === '' || val.startsWith('-')) throw new Error(`--${key} needs a value`);
      }
      if (key === 'states') {
        const list = val.split(',').map(s => s.trim()).filter(Boolean);
        if (!list.length) throw new Error('--states needs at least one state');
        o.states = list;
      } else if (key === 'out') o.out = val;
      else if (key === 'scale') {
        if (!/^\d+$/.test(val) || +val < 1 || +val > 8) throw new Error(`--scale must be a whole number 1 to 8 (got "${val}")`);
        o.scale = +val;
      } else if (key === 'facing') {
        if (!FACINGS.has(val)) throw new Error(`--facing must be right, both or left (got "${val}")`);
        o.facing = val;
      } else if (key === 'bg') {
        if (!HEX.test(val)) throw new Error(`--bg must be a hex colour like #0d0a12 (got "${val}")`);
        o.bg = val;
      } else if (key === 'fps') {
        if (!/^\d+$/.test(val) || +val < 1 || +val > 60) throw new Error(`--fps must be a whole number 1 to 60 (got "${val}")`);
        o.fps = +val;
      }
      continue;
    }
    if (o.actor) throw new Error(`unexpected argument "${a}"`);
    o.actor = a;
  }
  if (!o.help && !o.list && !o.actor) throw new Error('give an actor (for example hound) or --list');
  return o;
}

// --- pure image helpers ----------------------------------------------------------------------------
export const toImage = cv => ({ width: cv.width, height: cv.height, data: cv.data });
const blank = (w, h, rgba) => {
  const data = new Uint8ClampedArray(w * h * 4);
  if (rgba[3]) for (let i = 0; i < data.length; i += 4) { data[i] = rgba[0]; data[i + 1] = rgba[1]; data[i + 2] = rgba[2]; data[i + 3] = rgba[3]; }
  return { width: w, height: h, data };
};
function paste(dst, src, x, y) {
  for (let j = 0; j < src.height; j++) {
    const dy = y + j;
    if (dy < 0 || dy >= dst.height) continue;
    for (let i = 0; i < src.width; i++) {
      const dx = x + i;
      if (dx < 0 || dx >= dst.width) continue;
      const s = (j * src.width + i) * 4, d = (dy * dst.width + dx) * 4;
      const a = src.data[s + 3] / 255;
      if (a <= 0) continue;
      if (a >= 1) {
        dst.data[d] = src.data[s]; dst.data[d + 1] = src.data[s + 1];
        dst.data[d + 2] = src.data[s + 2]; dst.data[d + 3] = 255;
      } else {
        const da = dst.data[d + 3] / 255, oa = a + da * (1 - a);
        dst.data[d] = Math.round((src.data[s] * a + dst.data[d] * da * (1 - a)) / oa);
        dst.data[d + 1] = Math.round((src.data[s + 1] * a + dst.data[d + 1] * da * (1 - a)) / oa);
        dst.data[d + 2] = Math.round((src.data[s + 2] * a + dst.data[d + 2] * da * (1 - a)) / oa);
        dst.data[d + 3] = Math.round(oa * 255);
      }
    }
  }
}
export function flipImage(img) {
  const out = blank(img.width, img.height, [0, 0, 0, 0]);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const s = (y * img.width + (img.width - 1 - x)) * 4, d = (y * img.width + x) * 4;
    for (let k = 0; k < 4; k++) out.data[d + k] = img.data[s + k];
  }
  return out;
}
export function scaleImage(img, n) {
  if (!Number.isInteger(n) || n < 1) throw new Error(`scale must be a positive whole number (got ${n})`);
  if (n === 1) return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
  const W = img.width * n, H = img.height * n, out = blank(W, H, [0, 0, 0, 0]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.floor(x / n), sy = Math.floor(y / n);
    const s = (sy * img.width + sx) * 4, d = (y * W + x) * 4;
    out.data[d] = img.data[s]; out.data[d + 1] = img.data[s + 1]; out.data[d + 2] = img.data[s + 2]; out.data[d + 3] = img.data[s + 3];
  }
  return out;
}
function drawBox(img, r, colour, phase = 0) {
  const [R, G, B] = colour;
  const x0 = Math.round(r.x), y0 = Math.round(r.y), x1 = Math.round(r.x + r.w - 1), y1 = Math.round(r.y + r.h - 1);
  const put = (x, y) => {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
    const i = (y * img.width + x) * 4;
    img.data[i] = R; img.data[i + 1] = G; img.data[i + 2] = B; img.data[i + 3] = 255;
  };
  for (let x = x0; x <= x1; x++) if (((x + phase) & 1) === 0) { put(x, y0); put(x, y1); }
  for (let y = y0; y <= y1; y++) if (((y + phase) & 1) === 0) { put(x0, y); put(x1, y); }
}

const BOX_COLOURS = { body: [0x88, 0xff, 0xfa], hurtbox: [0xff, 0xca, 0x42], attack: [0xff, 0x4c, 0x26] };

// A frame's boxes in canvas pixels (movement body, hurtbox, attack boxes if exposed), from the
// game's registers and the sheet anchor.
export function frameBoxes(cast, sheet, img, state, i = 0) {
  const boxes = sheetBoxes(cast, sheet);
  if (!boxes.length) return [];
  const a = sheetAnchor(sheet, img.width, img.height);
  const out = boxes.map(b => ({ role: b.role, ...bodyRect(a, b, img.width, img.height) }));
  if (state !== undefined) out.push(...sheetShapeBoxes(sheet, state, i));
  return out;
}

function paintBackground(img, bg) {
  const c = parseColour(bg);
  if (!c) throw new Error(`bad background colour ${bg}`);
  for (let i = 0; i < img.data.length; i += 4) {
    // A dark backdrop, keeping pixels that were already opaque (none in a blank canvas).
    if (!img.data[i + 3]) { img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; }
  }
  return img;
}

// One horizontal strip: frames side by side in a cell per frame, rows = facings.
// frames: [{ img, boxes? }], opts: { bg, facing, scale, hitbox, gap=0 }
export function composeStrip(frames, { bg = BG_DEFAULT, facing = 'both', scale = 1, hitbox = false, gap = 0 } = {}) {
  if (!frames.length) throw new Error('composeStrip: no frames');
  const facings = facing === 'both' ? ['right', 'left'] : [facing];
  const cw = Math.max(...frames.map(f => f.img.width)), ch = Math.max(...frames.map(f => f.img.height));
  const W = frames.length * (cw + gap) - gap, H = facings.length * (ch + gap) - gap;
  const out = blank(W, H, [0, 0, 0, 0]);
  for (let r = 0; r < facings.length; r++) {
    const f = facings[r];
    for (let k = 0; k < frames.length; k++) {
      const fr = frames[k];
      const cellX = k * (cw + gap), cellY = r * (ch + gap);
      const img = f === 'left' ? flipImage(fr.img) : { width: fr.img.width, height: fr.img.height, data: new Uint8ClampedArray(fr.img.data) };
      const ox = Math.floor((cw - img.width) / 2), oy = ch - img.height;
      if (f === 'left' && hitbox) {
        const flipped = fr.boxes ? fr.boxes.map(b => ({ role: b.role, x: img.width - b.x - b.w, y: b.y, w: b.w, h: b.h })) : [];
        paste(out, img, cellX + ox, cellY + oy);
        if (hitbox) for (const b of flipped) drawBox(out, { x: cellX + ox + b.x, y: cellY + oy + b.y, w: b.w, h: b.h }, BOX_COLOURS[b.role] || BOX_COLOURS.body, b.role === 'attack' ? 1 : 0);
      } else {
        paste(out, img, cellX + ox, cellY + oy);
        if (hitbox && fr.boxes) for (const b of fr.boxes) drawBox(out, { x: cellX + ox + b.x, y: cellY + oy + b.y, w: b.w, h: b.h }, BOX_COLOURS[b.role] || BOX_COLOURS.body, b.role === 'attack' ? 1 : 0);
      }
    }
  }
  const bgCol = parseColour(bg) || [13, 10, 18, 255];
  paintBackground(out, bg);
  const scaled = scaleImage(out, scale);
  return scaled;
}

// Full sheet: one row per state, (and per facing when both). Rows can have different cell sizes
// (the Registrar's wings, core and faces are different canvases).
export function composeGrid(rows, { bg = BG_DEFAULT, scale = 1, hitbox = false, gap = 2 } = {}) {
  const laid = rows.map(row => {
    const cw = Math.max(...row.frames.map(f => f.img.width)), ch = Math.max(...row.frames.map(f => f.img.height));
    return { ...row, cw, ch, w: row.frames.length * (cw + gap) - gap, h: ch };
  });
  const W = Math.max(...laid.map(r => r.w)), H = laid.reduce((s, r) => s + r.h, 0) + Math.max(0, laid.length - 1) * gap;
  const out = blank(W, H, [0, 0, 0, 0]);
  let y = 0;
  for (const row of laid) {
    for (let k = 0; k < row.frames.length; k++) {
      const fr = row.frames[k], x = k * (row.cw + gap);
      const ox = Math.floor((row.cw - fr.img.width) / 2), oy = row.ch - fr.img.height;
      paste(out, fr.img, x + ox, y + oy);
      if (hitbox && fr.boxes) for (const b of fr.boxes) drawBox(out, { x: x + ox + b.x, y: y + oy + b.y, w: b.w, h: b.h }, BOX_COLOURS[b.role] || BOX_COLOURS.body, b.role === 'attack' ? 1 : 0);
    }
    y += row.h + gap;
  }
  paintBackground(out, bg);
  return scaleImage(out, scale);
}

// --- run -------------------------------------------------------------------------------------------
function pngBytes(img) { return encodePng(img.width, img.height, img.data); }
function checkFrames(sheet, state, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const cv = sheet.frame(state, i);
    if (!cv || !cv.width || !cv.height || !cv.data || cv.data.length !== cv.width * cv.height * 4)
      throw new Error(`frame ${sheet.id} ${state}[${i}] is not a non-empty ${cv && cv.width}x${cv.height} canvas`);
    out.push(toImage(cv));
  }
  return out;
}

async function main(argv) {
  let o;
  try { o = parseArgs(argv); }
  catch (e) { console.error(`sprite-sheet: ${e.message}\n\n${USAGE}`); return 2; }
  if (o.help) { console.log(USAGE); return 0; }
  const cast = await loadCast();
  const sheets = allArtSheets(cast);
  if (o.list) { console.log(Object.keys(sheets).join('\n')); return 0; }
  const id = resolveSheet(sheets, o.actor);
  if (!id) {
    console.error(`sprite-sheet: no sheet "${o.actor}". Known: ${Object.keys(sheets).join(', ')}`);
    return 2;
  }
  const sh = sheets[id];
  const validStates = Object.keys(sh.states);
  const states = o.states || validStates;
  for (const s of states) if (!Object.hasOwn(sh.states, s)) {
    console.error(`sprite-sheet: no state "${s}" on ${id}. States: ${validStates.join(', ')}`);
    return 2;
  }
  const outDir = path.resolve(o.out || path.join(ROOT, 'dist/review', id));
  const lint = lintSheet(sh, { file: sheetFile(sh), cast });
  if (lint.counts.error) {
    const first = lint.frames.find(f => f.problems.some(p => p.level === 'error'));
    console.error(`sprite-sheet: ${id} has ${lint.counts.error} lint error(s), first at ${first.state}[${first.i}]: ${first.problems.find(p => p.level === 'error').msg}`);
    return 1;
  }
  fs.mkdirSync(outDir, { recursive: true });
  const manifest = { id, group: sh.group, file: sheetFile(sh), out: outDir, states: {}, files: [], lint: lint.counts,
    warnings: Object.fromEntries(Object.entries(summarise(lint)).map(([k, v]) => [k, v.frames])), boxes: sheetBoxes(cast, sh) };
  const lines = [];
  const facings = o.facing === 'both' ? ['right', 'left'] : [o.facing];
  const gridRows = [];
  for (const state of states) {
    const imgs = checkFrames(sh, state, sh.states[state]);
    const frames = imgs.map((img, i) => ({ img, boxes: o.hitbox ? frameBoxes(cast, sh, img, state, i) : null }));
    const stem = `${id}-${state}`;
    const stripOpts = { bg: o.bg, facing: o.facing, scale: 1, hitbox: o.hitbox };
    const strip = composeStrip(frames, stripOpts);
    fs.writeFileSync(path.join(outDir, `${stem}.png`), pngBytes(strip));
    const big = composeStrip(frames, { ...stripOpts, scale: o.scale });
    fs.writeFileSync(path.join(outDir, `${stem}@${o.scale}x.png`), pngBytes(big));
    manifest.files.push(`${stem}.png`, `${stem}@${o.scale}x.png`);
    const exported = [];
    for (const f of facings) {
      gridRows.push({ state, facing: f, frames: f === 'left' ? frames.map(fr => ({ img: flipImage(fr.img), boxes: fr.boxes && fr.boxes.map(b => ({ ...b, x: fr.img.width - b.x - b.w })) })) : frames });
      if (o.gif) {
        const gifFrames = frames.map(fr => {
          let img = f === 'left' ? flipImage(fr.img) : fr.img;
          if (o.hitbox) {
            const copy = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
            const boxes = f === 'left' ? fr.boxes && fr.boxes.map(b => ({ ...b, x: fr.img.width - b.x - b.w })) : fr.boxes;
            if (boxes) for (const b of boxes) drawBox(copy, b, BOX_COLOURS[b.role] || BOX_COLOURS.body, b.role === 'attack' ? 1 : 0);
            img = copy;
          }
          const scaled = scaleImage(img, o.scale);
          return { data: scaled.data, delay: Math.round(1000 / o.fps) };
        });
        const gif = encodeGif({ width: imgs[0].width * o.scale, height: imgs[0].height * o.scale, frames: gifFrames, loop: 0 });
        const name = f === 'left' ? `${stem}-mirror.gif` : `${stem}.gif`;
        fs.writeFileSync(path.join(outDir, name), gif.bytes);
        manifest.files.push(name);
        exported.push({ facing: f, gif: name, colours: gif.colours, quantized: gif.quantized });
      }
    }
    manifest.states[state] = { frames: imgs.length, size: [imgs[0].width, imgs[0].height], gif: exported };
    // hitbox margins report
    if (o.hitbox) {
      const boxes = sheetBoxes(cast, sh);
      if (!boxes.length) lines.push(`${id} ${state}: no body box in the sim`);
      else {
        const b0 = boxes[0], over = frames.map(fr => {
          const bb = statsBBox(fr.img);
          const body = bodyRect(sheetAnchor(sh, fr.img.width, fr.img.height), b0, fr.img.width, fr.img.height);
          return bodyOverflow(bb, body);
        }).filter(Boolean);
        if (over.length) {
          const sum = k => `${Math.min(...over.map(v => v[k]))}..${Math.max(...over.map(v => v[k]))}`;
          lines.push(`${id} ${state}: body ${b0.w}x${b0.h} ${boxes.map(b => b.role).join('+')}; overflow L ${sum('left')} R ${sum('right')} T ${sum('top')} B ${sum('bottom')}`);
        }
      }
    }
  }
  const sheetImg = composeGrid(gridRows, { bg: o.bg, scale: 1, hitbox: o.hitbox });
  fs.writeFileSync(path.join(outDir, `${id}-sheet.png`), pngBytes(sheetImg));
  fs.writeFileSync(path.join(outDir, `${id}-sheet@${o.scale}x.png`), pngBytes(scaleImage(sheetImg, o.scale)));
  manifest.files.push(`${id}-sheet.png`, `${id}-sheet@${o.scale}x.png`);
  manifest.lint = lint.counts;
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ ...manifest, out: undefined }, null, 1));
  if (o.json) console.log(JSON.stringify({ ...manifest, out: undefined }, null, 1));
  else {
    console.log(`sprite-sheet: ${id} ${states.length} state(s) -> ${path.relative(process.cwd(), outDir) || '.'} (${manifest.files.length} files)`);
    for (const l of lines) console.log(`  ${l}`);
    const s = summarise(lint);
    if (Object.keys(s).length) console.log(`  lint: ${Object.entries(s).map(([k, v]) => `${k} ${v.frames}`).join(', ')}`);
  }
  return o.strict && lint.counts.warn ? 1 : 0;
}

function statsBBox(img) {
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    if (!img.data[(y * img.width + x) * 4 + 3]) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function bodyOverflow(bbox, body) {
  if (!bbox || !body) return null;
  return { left: body.x - bbox.x, right: (bbox.x + bbox.w) - (body.x + body.w), top: body.y - bbox.y, bottom: (bbox.y + bbox.h) - (body.y + body.h) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => {
    console.error(`sprite-sheet: ${String(e && e.message || e).split('\n')[0]}`);
    process.exitCode = 1;
  });
}
