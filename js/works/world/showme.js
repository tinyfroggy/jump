// Show me: a 1v1 test arena for any foe, mini boss or boss, opened from the title screen.
//
// The roster is built from the game's own lists: FOE_OF (every Works foe, including foes made
// in the Enemy editor), the editor-made boss foes, and the boss registry (the shipped bosses
// and mini bosses). Each pick builds a small runtime arena room (never in ROOM_ORDER, the world
// map or a save) and enters it as a dev run with every gun and the Hook, so any ability can be
// tried against that one target.
import { ROOMS } from '../rooms.js';
import { RECTS } from './layout.js';
import { FOE_OF, AIR_FOES } from '../foes/roles.js';
import { customFoes } from '../custom/custom.js';
import { enemyKindDef } from '../../entities/enemy.js';
import { ROOMS as AMBIENCE_ROOMS } from '../audio/ambience.js';

// The bosses that have their own arena module (registered in js/works/bosses/*.js).
const MINI_BOSSES = [
  { boss: 'weighmaster', name: 'The Weighmaster', source: 'A13' },
  { boss: 'matron', name: 'The Stitch Matron', source: 'B13' },
  { boss: 'abbess', name: 'The Cog Abbess', source: 'C13' },
  { boss: 'scrivener', name: 'The Scrivener', source: 'B15' },
  { boss: 'clerk', name: 'The Clerk', source: 'C9' },
];
const BOSSES = [
  { boss: 'counterweight', name: 'The Counterweight', source: 'B6' },
  { boss: 'registrar', name: 'The Registrar', source: 'C8' },
];

const FOE_NAMES = {
  wk_salvager: 'Salvager', wk_eye: 'Lookout', wk_carrier: 'Carrier', wk_piston: 'Piston',
  wk_tracker: 'Tracker', wk_choir: 'Choir', wk_hanged: 'Hanged', wk_flayer: 'Flayer',
  wk_crier: 'Crier', wk_cantor: 'Marrow Cantor', wk_veil: 'Veil Saint', wk_hound: 'Bell Hound',
  wk_mimic: 'Ossuary Mimic', wk_censer: 'Censer Warden', wk_spindle: 'Spindle Weaver',
  wk_reaver: 'Ink Reaver', wk_moth: 'Ink Nautilus', wk_kiln: 'Tithe-Bearer',
  wk_lantern: 'Spine Lantern',
};
const foeName = (kind, f) => (f && f.name) || FOE_NAMES[kind] || kind.replace(/^wk_/, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

// The order enemies are listed in. New glyphs (custom foes) follow in FOE_OF order.
const FEATURED = ['c', 't', 'e', 'p', 'a', 'q', 'h', 'f', 'w', 'b', 'z', 'd', 'y', 'x', 's', 'R', 'M', 'B', 'L'];

export const SHOWME_PAGE = 8;
const TAG = { boss: 'BOSS', mini: 'MINI BOSS', enemy: 'ENEMY' };

export function showMeRoster() {
  const out = [];
  for (const b of BOSSES) out.push({ key: `boss:${b.boss}`, label: b.name, tag: TAG.boss, group: 'boss', boss: b.boss, source: b.source });
  for (const b of MINI_BOSSES) out.push({ key: `boss:${b.boss}`, label: b.name, tag: TAG.mini, group: 'mini', boss: b.boss, source: b.source });
  const custom = new Map(customFoes().map(f => [f.kind, f]));
  const seen = new Set();
  const glyphs = [...FEATURED.filter(g => FOE_OF[g]), ...Object.keys(FOE_OF).filter(g => !FEATURED.includes(g))];
  for (const glyph of glyphs) {
    const kind = FOE_OF[glyph];
    if (!kind || seen.has(kind)) continue;
    seen.add(kind);
    const f = custom.get(kind), k = enemyKindDef(kind) || {};
    // An editor-made foe marked as a boss sits with the bosses; all others are ordinary foes.
    const isBoss = !!(f && f.boss) || !!k.boss;
    out.push({
      key: `foe:${kind}`, label: foeName(kind, f), tag: TAG[isBoss ? 'boss' : 'enemy'],
      group: isBoss ? 'boss' : 'enemy', glyph, kind, air: AIR_FOES.has(glyph), source: 'A2',
    });
  }
  return out;
}

// The arena: 44 x 30 tiles, a flat stone floor with three tiers of one-way planks, a spawn on
// the left and (for a boss) a K anchor in the middle. A plain foe is placed to the right.
const COLS = 44, ROWS = 30, FLOOR = 29, K_COL = 22, K_ROW = 5, FOE_COL = 27;
const PLANKS = [
  [25, [[3, 13], [30, 40]]],
  [21, [[7, 17], [26, 36]]],
  [17, [[3, 13], [30, 40]]],
];

function arenaMap(item) {
  const g = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) =>
    r === 0 || r === ROWS - 1 || r >= FLOOR || c === 0 || c === COLS - 1 ? '#' : '.'));
  for (const [r, spans] of PLANKS) for (const [a, b] of spans) for (let c = a; c <= b; c++) g[r][c] = '=';
  g[FLOOR - 1][6] = 'P';
  if (item.boss) g[K_ROW][K_COL] = 'K';
  else g[item.air ? FLOOR - 7 : FLOOR - 1][FOE_COL] = item.glyph;
  return g.map(row => row.join(''));
}

// Adds the arena room (id stays outside ROOM_ORDER and the real maps) and returns its id.
export function installShowMeArena(item) {
  const id = item.boss ? `ZSM_B_${item.boss}` : `ZSM_F_${item.kind.replace(/[^a-z0-9]/gi, '')}`;
  const def = {
    name: `Show me · ${item.label}`, district: 'A', zone: '1v1', zoneId: 'wk_intake', world: 'main',
    map: arenaMap(item), ...(item.boss ? { boss: item.boss, custom: true } : {}),
  };
  ROOMS[id] = def;
  RECTS[id] = [[200, 200, 2, 2]];
  if (!AMBIENCE_ROOMS[id]) AMBIENCE_ROOMS[id] = AMBIENCE_ROOMS[item.source] || AMBIENCE_ROOMS.A2;
  return id;
}
