#!/usr/bin/env node
// Sprite lint: checks every frame of the game's cast against the art rules (js/works/b3/README.md,
// js/works/art/README.md) on the baked pixels themselves. Registry-driven: the sheets come from the
// game (SHEETS and FRAMES, ./cast.mjs), so a new actor is linted without editing this file.
//
//   node tools/works/art/lint.mjs                 every sheet, a summary line each
//   node tools/works/art/lint.mjs veil hound      only these sheets ('wk_' may be left off)
//   node tools/works/art/lint.mjs --json          the full report as JSON (frames, colours, boxes)
//   node tools/works/art/lint.mjs --strict        exit 1 on warnings too, not only on errors
//
// Rules, per frame (pure functions below, tested in tests/editor/art-tools.test.mjs; the cast is linted by tests/editor/art-sheets.test.mjs):
//   alpha     error  every pixel is fully opaque or fully transparent (hard pixel shapes)
//   empty     error  the frame draws at least one pixel
//   edge      warn   no opaque pixel on the top row or the left/right column (clipped art, ANIM-3);
//                    the bottom row is the feet line and is allowed. Only bodies (foe, boss, hero,
//                    npc): tiles, traps and shots are cut tight to their canvas on purpose
//   ink       warn   the outline (opaque pixels next to transparency) is the ink #171931 (ANIM-2)
//   outline   warn   the outline is dark all round: every outline pixel is ink or near-black
//   palette   info   colours that appear in no hex literal of the actor's file, the kits or B3
//   colours   info   distinct colours (the hero keeps to 62, tests/works/view/hero-art.test.mjs)
// Per state: ground  info  how far the lowest opaque row moves between frames (feet drift).
// Exit codes: 0 clean (or warnings without --strict), 1 errors, 2 bad arguments.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hex } from './pixel-canvas.mjs';
import { sheetBoxes, sheetAnchor } from './cast.mjs';

export const INK = '#171931';
export const ACCENTS = { ink: INK, gold: '#ffca42', milk: '#fffbd5', fire: '#ff4c26', ice: '#88fffa' };
// Near-black: the darkest step any ramp uses as an outline (kit2's per-file inks are all under it).
export const DARK = 48;

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// One frame's facts. img: { width, height, data: RGBA }.
export function frameStats(img) {
  const { width: W, height: H, data: D } = img;
  const colours = new Map();
  let semi = 0, opaque = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
  const top = [], left = [], right = [];
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && D[(y * W + x) * 4 + 3] > 0;
  let outline = 0, outlineInk = 0, outlineDark = 0;
  const lightOutline = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, a = D[i + 3];
    if (!a) continue;
    if (a < 255) semi++;
    opaque++;
    const c = hex(D[i], D[i + 1], D[i + 2]);
    colours.set(c, (colours.get(c) || 0) + 1);
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (y === 0) top.push(x);
    if (x === 0) left.push(y);
    if (x === W - 1) right.push(y);
    if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) {
      outline++;
      if (c === INK) outlineInk++;
      if (lum(D[i], D[i + 1], D[i + 2]) <= DARK) outlineDark++;
      else lightOutline.set(c, (lightOutline.get(c) || 0) + 1);
    }
  }
  return {
    width: W, height: H, opaque, semi, colours,
    bbox: opaque ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null,
    edges: { top: top.length, left: left.length, right: right.length },
    outline, outlineInk, outlineDark, lightOutline,
  };
}

// Problems in one frame, from its stats. palette: a Set of allowed '#rrggbb' (or null to skip).
export function frameProblems(st, { palette = null, edges = true } = {}) {
  const out = [];
  if (!st.opaque) { out.push({ rule: 'empty', level: 'error', msg: 'draws nothing' }); return out; }
  if (st.semi) out.push({ rule: 'alpha', level: 'warn', msg: `${st.semi} half-transparent pixels` });
  const e = st.edges, sides = Object.entries(e).filter(([, n]) => n).map(([k, n]) => `${k} ${n}px`);
  if (edges && sides.length) out.push({ rule: 'edge', level: 'warn', msg: `touches the canvas edge: ${sides.join(', ')}` });
  if (st.outline && st.outlineInk < st.outline) {
    out.push({ rule: 'ink', level: 'warn', msg: `${st.outline - st.outlineInk} of ${st.outline} outline pixels are not ink ${INK}` });
  }
  if (st.outline && st.outlineDark < st.outline) {
    const worst = [...st.lightOutline].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => `${c}×${n}`).join(' ');
    out.push({ rule: 'outline', level: 'warn', msg: `${st.outline - st.outlineDark} outline pixels are not dark (${worst})` });
  }
  if (st.colours.size > 62) out.push({ rule: 'colours', level: 'warn', msg: `${st.colours.size} opaque colours (max 62)` });
  if (palette) {
    const off = [...st.colours.keys()].filter(c => !palette.has(c));
    if (off.length) out.push({ rule: 'palette', level: 'info', msg: `${off.length} colours in no palette: ${off.slice(0, 6).join(' ')}${off.length > 6 ? ' …' : ''}`, colours: off });
  }
  return out;
}

// Feet drift per state: the lowest opaque row of each frame. Returns { min, max, drift }.
export function groundDrift(statsList) {
  const rows = statsList.filter(s => s.bbox).map(s => s.bbox.y + s.bbox.h - 1);
  if (!rows.length) return { min: null, max: null, drift: 0 };
  const min = Math.min(...rows), max = Math.max(...rows);
  return { min, max, drift: max - min };
}

// The palette of a source file: every '#rgb' / '#rrggbb' literal in it.
export function hexLiterals(src) {
  const out = new Set();
  for (const m of String(src).matchAll(/'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})'/g)) {
    const h = m[1].toLowerCase();
    out.add('#' + (h.length === 3 ? [...h].map(c => c + c).join('') : h));
  }
  return out;
}

const ROOT = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)));
// The shared palettes every actor may use: the kits, the cast, B3 and the accents.
const SHARED = ['js/works/art/actors/kit.js', 'js/works/art/actors/kit2.js', 'js/works/art/astra/cast.js', 'js/works/art/astra/sculpt.js', 'js/works/b3/masonry.js'];
export function paletteFor(file) {
  const set = new Set(Object.values(ACCENTS));
  for (const f of [...SHARED, file].filter(Boolean)) {
    const abs = path.isAbsolute(f) ? f : path.join(ROOT, f);
    if (fs.existsSync(abs)) for (const c of hexLiterals(fs.readFileSync(abs, 'utf8'))) set.add(c);
  }
  return set;
}

// The body box of one frame in canvas pixels, from the sheet's anchor and the sim's body size.
// The sprite overflow is how far the drawn pixels pass each side of the body box (positive = the
// sprite is bigger than the body on that side; negative = the body sticks out past the art).
export function bodyRect(anchor, box, w = 0, h = 0) {
  const scale = anchor.drawScale || 1, bw = box.w / scale, bh = box.h / scale;
  const cx = anchor.x + (anchor.dx || 0), cy = anchor.y + (anchor.dy || 0);
  const x = anchor.base === 'center' ? cx - bw / 2 : cx - bw / 2;
  const y = anchor.base === 'center' ? cy - bh / 2 : cy - bh;
  return { x, y, w: bw, h: bh };
}
export function boxOverflow(bbox, body) {
  if (!bbox || !body) return null;
  return {
    left: body.x - bbox.x, right: (bbox.x + bbox.w) - (body.x + body.w),
    top: body.y - bbox.y, bottom: (bbox.y + bbox.h) - (body.y + body.h),
  };
}

// The groups whose frames must keep clear of the canvas edge.
export const EDGE_GROUPS = new Set(['foe', 'boss', 'hero', 'npc']);

// Lint one sheet (as registered in SHEETS: states + frame()). Returns
// { id, group, file, frames: [{ state, i, stats, problems }], ground: { state: drift }, counts }.
export function lintSheet(sh, { file = '', palette = true, cast = null } = {}) {
  const pal = palette ? paletteFor(file) : null;
  const boxes = cast ? sheetBoxes(cast, sh) : [];
  const frames = [], ground = {}, hit = {}, counts = { error: 0, warn: 0, info: 0 };
  for (const [state, n] of Object.entries(sh.states)) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const img = sh.frame(state, i);
      if (!img || !img.width || !img.data) {
        const problems = [{ rule: 'empty', level: 'error', msg: 'no frame' }];
        counts.error++;
        frames.push({ state, i, stats: null, problems });
        continue;
      }
      const stats = frameStats(img), problems = frameProblems(stats, { palette: pal, edges: EDGE_GROUPS.has(sh.group) });
      if (boxes.length && stats.bbox) {
        const anchor = sheetAnchor(sh, img.width, img.height), body = bodyRect(anchor, boxes[0], img.width, img.height);
        stats.body = body; stats.bodyOverflow = boxOverflow(stats.bbox, body);
        const h = hit[state] || (hit[state] = { states: 0, min: { left: Infinity, right: Infinity, top: Infinity, bottom: Infinity }, max: { left: -Infinity, right: -Infinity, top: -Infinity, bottom: -Infinity } });
        h.frames++;
        for (const k of ['left', 'right', 'top', 'bottom']) {
          h.min[k] = Math.min(h.min[k], stats.bodyOverflow[k]);
          h.max[k] = Math.max(h.max[k], stats.bodyOverflow[k]);
        }
      }
      for (const p of problems) counts[p.level]++;
      frames.push({ state, i, stats, problems });
      list.push(stats);
    }
    ground[state] = groundDrift(list);
  }
  for (const h of Object.values(hit)) h.drift = Math.max(...['left', 'right', 'top', 'bottom'].map(k => h.max[k] - h.min[k]));
  return { id: sh.id, group: sh.group, file, frames, ground, hit, counts };
}

// The summary of a report: per rule, how many frames break it, and an example.
export function summarise(rep) {
  const by = {};
  for (const f of rep.frames) for (const p of f.problems) {
    const r = by[p.rule] || (by[p.rule] = { level: p.level, frames: 0, example: `${f.state}[${f.i}] ${p.msg}` });
    r.frames++;
  }
  return by;
}

export const USAGE = `Usage: node tools/works/art/lint.mjs [sheet ...] [--json] [--strict]

Lints every frame of the game's cast (the SHEETS registry and FRAMES; see
tools/works/art/cast.mjs). With sheet names, only those ('carrier' finds wk_carrier).
  --json     print the whole report as JSON
  --strict   exit 1 on warnings as well as errors
  --list     print the sheet ids and exit
Exit codes: 0 clean, 1 problems, 2 bad arguments.`;

export function parseLintArgs(argv) {
  const o = { names: [], json: false, strict: false, list: false, help: false };
  for (const a of argv) {
    if (a === '--json') o.json = true;
    else if (a === '--strict') o.strict = true;
    else if (a === '--list') o.list = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (a.startsWith('-')) throw new Error(`unknown option ${a}`);
    else o.names.push(a);
  }
  return o;
}

async function main(argv) {
  let o;
  try { o = parseLintArgs(argv); } catch (err) { console.error(`lint: ${err.message}\n\n${USAGE}`); return 2; }
  if (o.help) { console.log(USAGE); return 0; }
  const { loadCast, allSheets, resolveSheet, sheetFile } = await import('./cast.mjs');
  const cast = await loadCast(), sheets = allSheets(cast);
  if (o.list) { console.log(Object.keys(sheets).join('\n')); return 0; }
  const ids = [];
  for (const n of o.names) {
    const id = resolveSheet(sheets, n);
    if (!id) { console.error(`lint: no sheet "${n}". Known: ${Object.keys(sheets).join(', ')}`); return 2; }
    ids.push(id);
  }
  const reps = (ids.length ? ids : Object.keys(sheets)).map(id => lintSheet(sheets[id], { file: sheetFile(sheets[id]), cast }));
  if (o.json) {
    const plain = reps.map(r => ({ ...r, frames: r.frames.map(f => ({ state: f.state, i: f.i, problems: f.problems, stats: f.stats && { ...f.stats, colours: f.stats.colours.size, lightOutline: Object.fromEntries(f.stats.lightOutline) } })) }));
    console.log(JSON.stringify(plain, null, 1));
  } else {
    for (const r of reps) {
      const s = summarise(r), drift = Object.entries(r.ground).filter(([, g]) => g.drift).map(([k, g]) => `${k} ${g.drift}px`);
      console.log(`${r.id.padEnd(28)} ${r.frames.length} frames  errors ${r.counts.error}  warnings ${r.counts.warn}${r.file ? '  ' + r.file : ''}`);
      for (const [rule, v] of Object.entries(s)) console.log(`   ${v.level.padEnd(5)} ${rule.padEnd(8)} ${v.frames} frames, e.g. ${v.example}`);
      if (drift.length) console.log(`   info  ground   feet move ${drift.join(', ')}`);
      const fits = Object.entries(r.hit || {}).map(([s, h]) => `${s} ±${h.drift}px, max overflow L${h.max.left} R${h.max.right} T${h.max.top} B${h.max.bottom}`);
      if (fits.length) console.log(`   info  hitbox   ${fits.slice(0, 4).join('; ')}${fits.length > 4 ? `; +${fits.length - 4} states` : ''}`);
    }
  }
  const errors = reps.reduce((n, r) => n + r.counts.error, 0), warns = reps.reduce((n, r) => n + r.counts.warn, 0);
  return errors || (o.strict && warns) ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, err => { console.error(`lint: ${err.message}`); process.exitCode = 1; });
}
