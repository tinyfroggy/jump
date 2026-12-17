// Loads the game's cast in Node: every actor module (js/works/art/actors/index.js), the enemy kinds
// (js/works/foes/roles.js, js/works/world/bestiary.js) and their baked frames, on the software
// canvas (./pixel-canvas.mjs). The art tools read the game's own registries from here, so a new
// actor or state shows up in them without editing a list:
//   SHEETS   every sprite sheet an actor module registered (sheet() in js/works/art/actors.js)
//   FRAMES   projectile and part frames the actors bake (FRAMES.<sprite>)
//   FOES, BOSSES, PROPS, HERO   the draw hooks, for probing where a frame sits on its body
// Not a tool on its own. Plain JS, no dependencies.
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { installDom, isPixelCanvas } from './pixel-canvas.mjs';
import { sheetHurtBoxes, sheetAttackBoxes } from '../../../js/entities/hitboxes.js';

export const ROOT = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const mod = rel => import(pathToFileURL(path.join(ROOT, rel)).href);

let loaded = null, B3_CACHE = null;
export async function loadCast() {
  if (loaded) return loaded;
  installDom();
  const actors = await mod('js/works/art/actors.js');
  await mod('js/works/art/actors/index.js');
  const roles = await mod('js/works/foes/roles.js');
  await mod('js/works/world/bestiary.js');
  const enemy = await mod('js/entities/enemy.js');
  // The simulation side of the bosses: their body parts are enemy kinds (ab_body, mt_body, ...).
  for (const b of ['counterweight', 'registrar', 'weighmaster', 'matron', 'abbess', 'scrivener', 'vesper'])
    await mod(`js/works/bosses/${b}.js`);
  actors.initActors();
  // B3 baked figures are part of the Works cast too (the Lookout palm and the Counterweight's
  // foreman and fist) but are not registered by any actor module's sheet(): expose them here so
  // the art tools, lint, overlays and hitbox data know them like every other artwork sheet.
  let b3Sheets = {};
  if (!B3_CACHE) {
    const { bake } = await mod('js/works/b3/figures.js');
    const fig = bake({});
    const file = pathToFileURL(path.join(ROOT, 'js/works/b3/figures.js')).href;
    B3_CACHE = {
      wk_eye: { id: 'wk_eye', group: 'foe', file, hook: 'wk_eye', states: { pose: 7 }, frame: (s, i) => fig.palm[Math.max(0, Math.min(6, i | 0))], anchor: { x: 28, y: 28, base: 'center' } },
      'counterweight-body': { id: 'counterweight-body', group: 'boss', file, hook: 'counterweight', states: { body: 5 }, frame: (s, i) => fig.body[Math.max(0, Math.min(4, i | 0))], anchor: { x: 18, y: 21, base: 'center' } },
      'counterweight-weight': { id: 'counterweight-weight', group: 'boss', file, hook: 'counterweight', states: { weight: 2 }, frame: (s, i) => fig.weight[Math.max(0, Math.min(1, i | 0))], anchor: { x: 22, y: 16, base: 'center' } },
    };
  }
  b3Sheets = B3_CACHE;
  loaded = { ...actors, roles, enemy, b3Sheets };
  return loaded;
}

// Projectile and part frames (FRAMES.<key>: an array of canvases) as sheets of their own.
export function frameSheets(cast) {
  const out = {};
  for (const [key, list] of Object.entries(cast.FRAMES)) {
    if (!Array.isArray(list) || !list.length || !list.every(isPixelCanvas)) continue;
    // The module that bakes it: the registered sheet whose id starts the key (wk_spindle_needle ->
    // wk_spindle), so the lint knows the palette it was drawn from.
    const ownerOf = { wk_reg_: 'registrar', wk_ab_: 'abbess', wk_mt_: 'matron', wk_nautilus_: 'wk_moth', wk_sc_: 'scrivener', wk_clerk_: 'clerk', wk_wm_: 'weighmaster' };
    const prefix = Object.keys(ownerOf).find(p => key.startsWith(p));
    const owner = Object.values(cast.SHEETS).find(s => key.startsWith(s.id + '_') || (prefix && s.id === ownerOf[prefix]));
    out[key] = { id: key, group: 'shot', file: owner ? owner.file : null, hook: key, states: { fly: list.length }, frame: (s, i) => list[i] };
  }
  return out;
}

// Every sheet the tools know: the registered ones, then the FRAMES ones.
export function allSheets(cast) {
  return { ...cast.SHEETS, ...frameSheets(cast) };
}

// Plain name -> sheet id: 'carrier' and 'wk_carrier' both find wk_carrier.
export function resolveSheet(sheets, name) {
  if (sheets[name]) return name;
  if (sheets[`wk_${name}`]) return `wk_${name}`;
  return null;
}

// The repo-relative source file of a sheet ('js/works/art/actors/carrier.js'), or ''.
export const sheetFile = sh => (sh.file ? path.relative(ROOT, fileURLToPath(sh.file)) : '');

// The simulation enemy kind behind a sheet's body box (for the hitbox overlay and lint).
const BOSS_BODY_KIND = { abbess: 'ab_body', matron: 'mt_body', weighmaster: 'wm_body', scrivener: 'sc_body', registrar: 'reg_core', clerk: 'reg_core', vesper: 'vs_regent' };
export function bodyKindOf(sheet) {
  if (sheet.id === 'counterweight-weight') return 'cw_weight';
  if (sheet.id === 'counterweight-body') return 'cw_body';
  if (sheet.group === 'foe') return sheet.hook;
  if (sheet.group === 'boss') return BOSS_BODY_KIND[sheet.hook] || null;
  return null;
}

// Body boxes for a sheet from the game's own registers: the movement body (enemy kind w/h; the
// player's 8x14 box for the hero), plus a separate hurtbox or attack boxes if the kind exposes
// them. The position is read at draw time from sheet.anchor (body point in the frame canvas):
//   { x, y, base: 'feet' | 'center', dx, dy, drawScale }
export function sheetBoxes(cast, sheet) {
  if (sheet.group === 'hero') return [{ role: 'body', w: 8, h: 14 }];
  const kind = bodyKindOf(sheet);
  if (!kind) return [];
  let def = cast.enemy.enemyKindDef(kind);
  if (!def) return [];
  const box = [{ role: 'body', w: def.w, h: def.h }];
  const hurt = def.hurtbox || def.hurtBox;
  if (hurt && (hurt.w !== def.w || hurt.h !== def.h)) box.push({ role: 'hurtbox', w: hurt.w, h: hurt.h });
  for (const a of def.attackBoxes || def.attackBox || []) {
    if (a && a.w > 0 && a.h > 0) box.push({ role: 'attack', w: a.w, h: a.h });
  }
  return box;
}

// Where a sheet's body sits in a frame canvas of the given size.
export function sheetAnchor(sheet, w, h) {
  const a = sheet.anchor || {};
  const base = a.base || 'feet';
  const x = a.x != null ? a.x : w / 2;
  const y = a.y != null ? a.y : base === 'feet' ? h : h / 2;
  return { x, y, base, dx: a.dx || 0, dy: a.dy || 0, drawScale: a.drawScale || 1 };
}

// The shared combat shapes of one sheet frame in canvas pixels: the hurt boxes (what weapons
// hit) and the attack boxes (what hurts on contact in that drawn state). Used by the hitbox
// overlays and the art-sheet regression tests (js/entities/hitboxes.js).
export function sheetHurtRects(sheet, state, i) { return sheetHurtBoxes(sheet.id, state, i); }
export function sheetAttackRects(sheet, state, i) { return sheetAttackBoxes(sheet.id, state, i); }
export function sheetShapeBoxes(sheet, state, i) {
  return [
    ...sheetHurtBoxes(sheet.id, state, i).map(b => ({ role: 'hurtbox', ...b })),
    ...sheetAttackBoxes(sheet.id, state, i).map(b => ({ role: 'attack', ...b })),
  ];
}

// B3 baked figures (the Lookout's palm, the Counterweight's foreman and fist): part of the Works
// cast for the art tools, hitbox overlays and tests, kept separate from the actor-module SHEETS
// registry that the enemy catalog and FOES-hook checks read.
export function b3Sheets(cast) { return cast.b3Sheets || {}; }
export function allArtSheets(cast) { return { ...allSheets(cast), ...b3Sheets(cast) }; }
