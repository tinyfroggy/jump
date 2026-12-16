#!/usr/bin/env node
// Export a cast actor's sheets as Art Editor JSON plus one PNG per frame (DEVX-1..3).
//   node .agents/skills/jump-enemy-art/scripts/export.mjs <actor> [state[:count[:fps]] ...] [--out DIR]
//   node .agents/skills/jump-enemy-art/scripts/export.mjs hound watch:4:6 crouch:8:12
//   node .agents/skills/jump-enemy-art/scripts/export.mjs carrier      (every state, all frames)
// No browser or dev server is needed: the cast is baked in Node on the software canvas
// (tools/works/art/cast.mjs). The actor may be a sheet id (wk_hound, npc-keeper), a short name
// (hound, carrier, veil) or an actor module that owns several sheets (npcs). Unknown actors,
// states, frame counts or frames are named errors with a non-zero exit, never a silent fallback.
// Writes <out>/<stem>.json and <state><i>.png (or <sheet>-<state><i>.png for multi-sheet actors)
// only after every frame is verified through editor/shared/common.js frameCanvas().
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const C = await import(pathToFileURL(path.join(ROOT, 'tools/works/art/cast.mjs')).href);
const { installDom } = await import(pathToFileURL(path.join(ROOT, 'tools/works/art/pixel-canvas.mjs')).href);
const { encodePng } = await import(pathToFileURL(path.join(ROOT, 'tools/works/art/png.mjs')).href);

export const USAGE = `Usage: node .agents/skills/jump-enemy-art/scripts/export.mjs <actor> [state[:count[:fps]] ...] [--out DIR]
  <actor>       sheet id (wk_hound, npc-keeper), short name (hound, carrier, veil) or module (npcs)
  state[:count[:fps]]  export these states (default: every state at all its frames, 12 fps)
  --out DIR     output folder (default dist/review/<stem> in the current folder)
  --help        show this text
States with more than 62 colours keep the 62 most-used and merge the rest into the nearest colour
(the count is reported). Exit codes: 0 ok, 1 frame/palette validation failed, 2 bad arguments or unknown actor/state.`;

export class UsageError extends Error {}
export class ExportError extends Error {}

export function parseCli(argv) {
  const o = { actor: null, specs: [], out: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { o.help = true; continue; }
    if (a === '--out') {
      const v = argv[++i];
      if (v === undefined || v === '' || v.startsWith('-')) throw new UsageError('--out needs a folder');
      if (o.out) throw new UsageError('--out given more than once');
      o.out = v; continue;
    }
    if (a.startsWith('--out=')) {
      const v = a.slice(6);
      if (!v) throw new UsageError('--out needs a folder');
      if (o.out) throw new UsageError('--out given more than once');
      o.out = v; continue;
    }
    if (a.startsWith('-')) throw new UsageError(`unknown option "${a}"`);
    if (!o.actor) { o.actor = a; continue; }
    o.specs.push(a);
  }
  if (!o.help && !o.actor) throw new UsageError('give an actor (for example hound)');
  return o;
}

// Resolve an actor name to the sheets it means.
export function resolveActor(sheets, actor) {
  const id = C.resolveSheet(sheets, actor);
  if (id) return [{ sheet: sheets[id], id, name: id.replace(/^wk_/, '') }];
  const npc = sheets[`npc-${actor}`];
  if (npc) return [{ sheet: npc, id: `npc-${actor}`, name: `npc-${actor}` }];
  const fileBase = f => path.basename(f).replace(/\.js$/, '');
  const byFile = Object.values(sheets).filter(s => s.file && fileBase(C.sheetFile(s)) === actor);
  if (byFile.length) return byFile.map(s => ({ sheet: s, id: s.id, name: s.id }));
  const byHook = Object.values(sheets).filter(s => s.hook === actor);
  if (byHook.length) return byHook.map(s => ({ sheet: s, id: s.id, name: s.id }));
  return [];
}

// Parse the state specs against one target sheet. No specs = every state, all frames, 12 fps.
export function statePlan(sheet, specs, targetId) {
  const valid = Object.keys(sheet.states);
  const aliases = sheet.aliases || {};
  const allNames = [...valid, ...Object.keys(aliases)];
  const canonicalOf = state => (Object.hasOwn(sheet.states, state) ? state : Object.hasOwn(aliases, state) ? aliases[state] : null);
  if (!specs.length) return valid.map(state => ({ state, frameState: state, count: sheet.states[state], fps: 12 }));
  const out = [], seen = new Set();
  for (const spec of specs) {
    const parts = spec.split(':');
    if (parts.length > 3) throw new UsageError(`bad state spec "${spec}" (want state[:count[:fps]])`);
    const [state, c, f] = parts;
    if (!state || !/^[a-z][A-Za-z0-9_]*$/.test(state)) throw new UsageError(`bad state name "${state}" in "${spec}"`);
    const frameState = canonicalOf(state);
    if (!frameState)
      throw new UsageError(`${targetId} has no state "${state}". States: ${allNames.join(', ')}`);
    if (seen.has(state)) throw new UsageError(`state "${state}" given more than once`);
    seen.add(state);
    const max = sheet.states[frameState];
    let count = max;
    if (c !== undefined && c !== '') {
      if (!/^\d+$/.test(c) || +c < 1) throw new UsageError(`bad frame count "${c}" for ${state} (1 to ${max})`);
      count = +c;
      if (count > max) throw new UsageError(`${targetId} state "${state}" has ${max} frame(s), asked for ${count}`);
    }
    let fps = 12;
    if (f !== undefined && f !== '') {
      if (!/^\d+(?:\.\d+)?$/.test(f) || !(+f > 0 && +f <= 120)) throw new UsageError(`bad fps "${f}" for ${state} (0-120, > 0)`);
      fps = +f;
    }
    out.push({ state, frameState, count, fps });
  }
  return out;
}

const KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const hex2 = v => v.toString(16).padStart(2, '0');

// Colour distance for merging a palette-overflow state to the Art Editor's 62 keys. Alpha is
// part of the colour so translucent glass stays apart from opaque colours.
function colourDist(a, b) {
  const ca = a.slice(1), cb = b.slice(1);
  const ch = (s, i) => parseInt(s.slice(i, i + 2), 16);
  const wa = ca.length === 8 ? ch(ca, 6) : 255, wb = cb.length === 8 ? ch(cb, 6) : 255;
  return Math.hypot(ch(ca, 0) - ch(cb, 0), ch(ca, 2) - ch(cb, 2), ch(ca, 4) - ch(cb, 4), wa - wb);
}

// Build the Art Editor sprite object for one state of one sheet; validates every frame.
// The Art Editor palette holds 62 colours. A state with more (the Stitch Matron's thread/lunge
// frames have 64) keeps its 62 most-used colours and merges the least-used into their nearest kept
// colour, reporting `merged` so the result is exact, importable and never a silent fallback.
export function exportState(sheet, plan, frameCanvas, label) {
  const raw = [];
  let w = 0, h = 0;
  const counts = new Map();
  for (let i = 0; i < plan.count; i++) {
    const where = `${label} ${plan.state} frame ${i}`;
    const img = sheet.frame(plan.frameState || plan.state, i);
    if (!img || !img.width || !img.height || !img.data || img.data.length !== img.width * img.height * 4)
      throw new ExportError(`${where}: not a non-empty canvas`);
    if (!i) { w = img.width; h = img.height; }
    else if (img.width !== w || img.height !== h)
      throw new ExportError(`${where}: ${img.width}x${img.height}, expected ${w}x${h}`);
    raw.push(img);
    for (let a = 0; a < img.data.length; a += 4) {
      if (!img.data[a + 3]) continue;
      const px = img.data;
      const color = '#' + hex2(px[a]) + hex2(px[a + 1]) + hex2(px[a + 2]) + (px[a + 3] === 255 ? '' : hex2(px[a + 3]));
      counts.set(color, (counts.get(color) || 0) + 1);
    }
  }
  const mergeTo = new Map();
  if (counts.size > KEYS.length) {
    const byUse = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const kept = byUse.slice(0, KEYS.length).map(([c]) => c);
    for (const [c] of byUse.slice(KEYS.length)) {
      let best = kept[0], d = Infinity;
      for (const k of kept) { const x = colourDist(k, c); if (x < d) { d = x; best = k; } }
      mergeTo.set(c, best);
    }
  }
  const palette = { '.': null }, codes = new Map(), frames = [];
  const keyFor = color => {
    const c = mergeTo.get(color) || color;
    if (!codes.has(c)) {
      const k = KEYS[codes.size]; codes.set(c, k); palette[k] = c;
    }
    return codes.get(c);
  };
  const rgbaOf = c => {
    const s = c.slice(1);
    const ch = i => parseInt(s.slice(i, i + 2), 16);
    return [ch(0), ch(2), ch(4), s.length === 8 ? ch(6) : 255];
  };
  for (let i = 0; i < raw.length; i++) {
    const where = `${label} ${plan.state} frame ${i}`;
    const img = raw[i], px = img.data, rows = [];
    for (let y = 0; y < h; y++) {
      let row = '';
      for (let x = 0; x < w; x++) {
        const a = (y * w + x) * 4;
        if (!px[a + 3]) { row += '.'; continue; }
        const color = '#' + hex2(px[a]) + hex2(px[a + 1]) + hex2(px[a + 2]) + (px[a + 3] === 255 ? '' : hex2(px[a + 3]));
        row += keyFor(color);
      }
      rows.push(row);
    }
    frames.push(rows);
    // Verify the rows/palette reproduce the expected RGBA pixels through the Art Editor's own renderer.
    const back = frameCanvas({ palette, frames }, i);
    const got = back.getContext('2d').getImageData(0, 0, w, h).data;
    if (got.length !== px.length) throw new ExportError(`${where}: frameCanvas returned ${got.length} bytes, expected ${px.length}`);
    const expected = new Uint8ClampedArray(px.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, ch = rows[y][x];
      if (ch === '.') continue;
      const rgba = rgbaOf(palette[ch]);
      expected[p * 4] = rgba[0]; expected[p * 4 + 1] = rgba[1]; expected[p * 4 + 2] = rgba[2]; expected[p * 4 + 3] = rgba[3];
    }
    for (let j = 0; j < px.length; j++) if (got[j] !== expected[j]) {
      const p = Math.floor(j / 4), cx = p % w, cy = Math.floor(p / w);
      throw new ExportError(`${where}: frameCanvas differs at ${cx},${cy} (channel ${j % 4}: ${got[j]} != ${expected[j]})`);
    }
  }
  return { frames, palette, merged: counts.size - (counts.size > KEYS.length ? KEYS.length : counts.size) };
}

export async function run(argv) {
  let o;
  try { o = parseCli(argv); }
  catch (e) { if (e instanceof UsageError) return { code: 2, error: e.message }; throw e; }
  if (o.help) return { code: 0, help: true };
  const cast = await C.loadCast();
  const sheets = C.allSheets(cast);
  const targets = resolveActor(sheets, o.actor);
  if (!targets.length) {
    return { code: 2, error: `unknown actor "${o.actor}". Actors: ${Object.keys(sheets).join(', ')}` };
  }
  if (targets.length > 1 && o.specs.length) {
    return { code: 2, error: `"${o.actor}" owns ${targets.length} sheets (${targets.map(t => t.id).join(', ')}); name one sheet or omit the state specs to export them all` };
  }
  let plans;
  try {
    if (targets.length > 1) plans = targets.map(t => ({ target: t, plan: statePlan(t.sheet, [], t.id) }));
    else plans = [{ target: targets[0], plan: statePlan(targets[0].sheet, o.specs, targets[0].id) }];
  } catch (e) {
    if (e instanceof UsageError) return { code: 2, error: e.message };
    throw e;
  }
  const stem = targets.length === 1 ? targets[0].name.replace(/^wk_/, '') : String(o.actor);
  const spritePrefix = t => targets.length > 1 ? t.id.replace(/^wk_/, '').replace(/[^a-zA-Z0-9]+/g, '_') : stem.replace(/[^a-zA-Z0-9]+/g, '_');
  // The Art Editor's rows -> canvas renderer (pure, works on our software canvas).
  installDom();
  const { frameCanvas } = await import(pathToFileURL(path.join(ROOT, 'editor/shared/common.js')).href);
  const sprites = {}, pngs = {};
  let mergedColours = 0;
  try {
    for (const { target, plan } of plans) {
      for (const p of plan) {
        const key = `${spritePrefix(target)}_${p.state}`;
        const sprite = exportState(target.sheet, p, frameCanvas, target.id);
        mergedColours += sprite.merged || 0;
        sprites[key] = { frames: sprite.frames, palette: sprite.palette, kind: 'enemy', fps: p.fps };
        for (let i = 0; i < p.count; i++) {
          const img = target.sheet.frame(p.frameState || p.state, i);
          const name = targets.length > 1 ? `${spritePrefix(target)}-${p.state}${i}.png` : `${p.state}${i}.png`;
          pngs[name] = encodePng(img.width, img.height, img.data);
        }
      }
    }
  } catch (e) {
    if (e instanceof ExportError) return { code: 1, error: e.message };
    if (e instanceof UsageError) return { code: 2, error: e.message };
    throw e;
  }
  const outDir = path.resolve(o.out || path.join(process.cwd(), 'dist/review', stem));
  try {
    fs.mkdirSync(outDir, { recursive: true });
    for (const [name, bytes] of Object.entries(pngs)) fs.writeFileSync(path.join(outDir, name), bytes);
    fs.writeFileSync(path.join(outDir, `${stem}.json`), JSON.stringify({ sprites }));
  } catch (e) {
    return { code: 1, error: `cannot write ${o.out || `dist/review/${stem}`}: ${e.message}` };
  }
  return { code: 0, outDir, stem, frames: Object.keys(pngs).length, sprites: Object.keys(sprites).length, mergedColours };
}

const isMain = (() => {
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  try {
    const r = await run(process.argv.slice(2));
    if (r.help) { console.log(USAGE); process.exitCode = 0; }
    else if (r.code !== 0) { console.error('export: ' + r.error); process.exitCode = r.code; }
    else {
      const rel = path.relative(process.cwd(), r.outDir) || '.';
      const mergedNote = r.mergedColours ? `, ${r.mergedColours} over-62 colour${r.mergedColours === 1 ? '' : 's'} merged into nearest` : '';
      console.log(`export: ${r.frames} frames verified (${r.sprites} sprite${r.sprites === 1 ? '' : 's'})${mergedNote} -> ${rel}/ (${r.stem}.json + PNGs)`);
    }
  } catch (e) {
    console.error('export: ' + String(e && e.message || e).split('\n')[0]);
    process.exitCode = 1;
  }
}
