#!/usr/bin/env node
// MV-04 actors reel: every cast sheet through the SHEETS registry (js/works/art/actors.js), drawn
// on the software canvas at 1x and 3x for review. No browser, server or ffmpeg is needed; the
// unified art tool is tools/works/art/sprite-sheet.mjs (single sheet with strips, GIFs, hitboxes).
//
//   node tools/works/art/reel.mjs [groups] [--only names] [--out DIR] [--bg #rrggbb] [--list]
//       groups: foes,boss,npcs,props,hero,traps (default: all but traps)
//       --only  a comma-separated list of sheet ids or short names (hound, wk_hound, registrar)
//
// Writes <out>/reel/<sheet>.png (native) and <sheet>@3x.png. An unknown group or unknown --only
// name is a named usage error (exit 2), never a silent empty run.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCast, allSheets, resolveSheet, ROOT } from './cast.mjs';
import { composeGrid } from './sprite-sheet.mjs';
import { encodePng } from './png.mjs';

export const USAGE = `Usage: node tools/works/art/reel.mjs [groups] [--only names] [--out DIR] [--bg #rrggbb] [--list]
  groups     comma-separated: foes,boss,npcs,props,hero,traps (default: foes,boss,npcs,props,hero)
  --only     comma-separated sheet ids or short names (hound, wk_hound, registrar)
  --out DIR  output folder (default dist/mv04/shots/actors)
  --bg HEX   background colour (default #0d0a12)
  --list     print the sheet ids and exit
  --help     show this text
Exit codes: 0 ok, 1 bad frame/write, 2 bad arguments.`;

const GROUPS = { foes: 'foe', boss: 'boss', npcs: 'npc', props: 'prop', hero: 'hero', traps: 'trap' };
const DEFAULT_GROUPS = ['foes', 'boss', 'npcs', 'props', 'hero'];
const HEX = /^#[0-9a-f]{3}(?:[0-9a-f]{3}(?:[0-9a-f]{2})?)?$/i;

export function parseReelArgs(argv) {
  const o = { groups: null, only: null, out: null, bg: '#0d0a12', list: false, help: false };
  const pos = [];
  const valued = new Set(['only', 'out', 'bg']);
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { o.help = true; continue; }
    if (a === '--list') { o.list = true; continue; }
    if (a.startsWith('-')) {
      const eq = a.indexOf('='), key = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (!valued.has(key)) throw new Error(`unknown option "${a}"`);
      if (seen.has(key)) throw new Error(`--${key} given more than once`);
      seen.add(key);
      let val = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (val === undefined || val === '' || val.startsWith('-')) throw new Error(`--${key} needs a value`);
      if (key === 'only') {
        const names = val.split(',').map(s => s.trim()).filter(Boolean);
        if (!names.length) throw new Error('--only needs at least one sheet name');
        o.only = names;
      } else if (key === 'out') o.out = val;
      else { if (!HEX.test(val)) throw new Error(`--bg must be a hex colour like #0d0a12 (got "${val}")`); o.bg = val; }
      continue;
    }
    pos.push(a);
  }
  if (!o.help && !o.list) {
    if (pos.length > 1) throw new Error(`unexpected argument "${pos[1]}"`);
    const groups = pos.length ? pos[0].split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_GROUPS;
    if (!groups.length) throw new Error('give at least one group');
    for (const g of groups) if (!Object.hasOwn(GROUPS, g)) throw new Error(`unknown group "${g}" (groups: ${Object.keys(GROUPS).join(', ')})`);
    o.groups = [...new Set(groups)];
  }
  return o;
}

async function main(argv) {
  let o;
  try { o = parseReelArgs(argv); }
  catch (e) { console.error(`reel: ${e.message}\n\n${USAGE}`); return 2; }
  if (o.help) { console.log(USAGE); return 0; }
  const cast = await loadCast();
  const sheets = allSheets(cast);
  if (o.list) { console.log(Object.keys(sheets).join('\n')); return 0; }
  const onlyIds = [];
  if (o.only) {
    for (const n of o.only) {
      const id = resolveSheet(sheets, n);
      if (!id) {
        console.error(`reel: unknown --only name "${n}". Known: ${Object.keys(sheets).join(', ')}`);
        return 2;
      }
      if (!onlyIds.includes(id)) onlyIds.push(id);
    }
  }
  const wantedGroups = new Set(o.groups.map(g => GROUPS[g]));
  const selected = Object.values(sheets).filter(s => wantedGroups.has(s.group) && (!onlyIds.length || onlyIds.includes(s.id)));
  if (!selected.length) {
    console.error(`reel: nothing selected (groups: ${o.groups.join(', ')}${o.only ? `; --only: ${o.only.join(', ')}` : ''})`);
    return 2;
  }
  const out = path.resolve(o.out || path.join(ROOT, 'dist/mv04/shots/actors'));
  const dir = path.join(out, 'reel');
  fs.mkdirSync(dir, { recursive: true });
  for (const sh of selected) {
    const states = Object.keys(sh.states);
    const rows = [];
    for (const state of states) {
      const frames = [];
      for (let i = 0; i < sh.states[state]; i++) {
        const cv = sh.frame(state, i);
        if (!cv || !cv.width || !cv.height || !cv.data) {
          console.error(`reel: ${sh.id} ${state}[${i}] is not a non-empty canvas`);
          return 1;
        }
        frames.push({ img: { width: cv.width, height: cv.height, data: cv.data }, boxes: null });
      }
      rows.push({ state, frames });
    }
    const strip = composeGrid(rows, { bg: o.bg, scale: 1 });
    const big = composeGrid(rows, { bg: o.bg, scale: 3 });
    fs.writeFileSync(path.join(dir, `${sh.id}.png`), encodePng(strip.width, strip.height, strip.data));
    fs.writeFileSync(path.join(dir, `${sh.id}@3x.png`), encodePng(big.width, big.height, big.data));
    console.log(`reel/${sh.id}.png`);
  }
  return 0;
}

const isMain = (() => {
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => {
    console.error(`reel: ${String(e && e.message || e).split('\n')[0]}`);
    process.exitCode = 1;
  });
}
