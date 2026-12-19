// Which map glyph is which enemy, and which of those fly. The map builder (tools/works/custom-apply.mjs)
// needs these two tables, so this module must never reach the files that builder writes
// (js/works/room-maps.js) or anything that reads them: a damaged room-maps.js has to stay rebuildable.
// Keep the imports to the editor data only; tests/editor/author-imports.test.mjs checks it.
// js/works/foes/roles.js re-exports all three for the game.
import { customFoes } from '../custom/custom.js';

export const FOE_OF = { c: 'wk_salvager', e: 'wk_eye', a: 'wk_carrier', p: 'wk_piston', t: 'wk_tracker', q: 'wk_choir', h: 'wk_hanged', f: 'wk_flayer', w: 'wk_crier', b: 'wk_cantor', z: 'wk_veil', d: 'wk_hound', y: 'wk_mimic', x: 'wk_censer', s: 'wk_spindle', R: 'wk_reaver', M: 'wk_moth', B: 'wk_kiln', L: 'wk_lantern',
  // The Foe Lab's enemies (js/works/foes/revenant.js, crucible.js, oculist.js REVENANT_GLYPH ...):
  // first seen in the Lab and the Bestiary, now pieces any room may hold (the Room editor paints them).
  '\u2699': 'wk_revenant', '\u2694': 'wk_crucible', '\u2609': 'wk_oculist' };
// Every glyph the game itself gives an enemy (the editor's own enemies join FOE_OF below): the map
// gates (tools/works/custom-apply.mjs, editor/shared/share.js) allow exactly these plus the pieces.
export const GAME_FOE_GLYPHS = Object.keys(FOE_OF).join('');
// The shipped foes' names, by glyph, in the words the editors show (pinned to
// GAME_ENEMIES in editor/shared/game-things.js by a test): author/share messages
// name a foe by its name, not its paint glyph (V5-coverage-6).
export const FOE_NAMES = { c: 'Salvager', e: 'Eye', a: 'Carrier', p: 'Piston', t: 'Tracker', q: 'Choir', h: 'Hanged', f: 'Flayer', w: 'Crier', b: 'Marrow Cantor', z: 'Veil Saint', d: 'Bell Hound', y: 'Ossuary Mimic', x: 'Censer Warden', s: 'Spindle Weaver', R: 'Ink Reaver', M: 'Ink Nautilus', B: 'Tithe-Bearer', L: 'Spine Lantern', '\u2699': 'Revenant Engine', '\u2694': 'Crucible Knight', '\u2609': 'Astrolabe Oculist' };
export const AIR_FOES = new Set(['e', 'a', 't', 'h', 'f', 'z', 's', 'M', 'L', '\u2609']);
// Tall air foes are centred on their glyph's tile centre instead of hanging 5 px below it: the half height.
export const AIR_CENTRED = { z: 16, s: 16, M: 13, L: 17, '\u2609': 14 };
// New enemy types from the editors: a digit glyph each.
for (const f of customFoes()) { FOE_OF[f.glyph] = f.kind; if (f.air) AIR_FOES.add(f.glyph); }
