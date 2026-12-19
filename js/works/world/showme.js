// 1v1: a test arena for any foe, mini boss or boss, opened from the title screen.
//
// The roster is built dynamically from the game's own registries:
//   - BOSS_REGISTRY (js/works/bosses/registry.js): every shipped or newly registered boss & mini boss
//   - FOE_OF (js/works/foes/roles.js): every Works foe, including foes made in the Enemy editor
//   - bestiaryPens() (js/works/world/bestiary.js): every fightable dev-preview foe (e.g. Revenant
//     Engine, Crucible Knight, Astrolabe Oculist) without hardcoding them here
//   - enemyKinds() (js/entities/enemy.js): any other registered wk_* combat foe kind
// Each pick builds a small runtime arena room (never in ROOM_ORDER, the world map or a save) and
// enters it as a dev run with every gun and the Hook, so any ability can be tried 1v1.
import { ROOMS } from '../rooms.js';
import { RECTS } from './layout.js';
import { FOE_OF, AIR_FOES, AIR_CENTRED } from '../foes/roles.js';
import { BOSSES as BOSS_REGISTRY } from '../bosses/registry.js';
import { bestiaryPens } from './bestiary.js';
import { customFoes, foeTier } from '../custom/custom.js';
import { enemyKindDef, enemyKinds } from '../../entities/enemy.js';
import { ROOMS as AMBIENCE_ROOMS } from '../audio/ambience.js';

// Optional display metadata for shipped bosses & mini bosses; any new boss registered in
// js/works/bosses/registry.js joins automatically using its own title and default arena bed.
const BOSS_META = {
  counterweight: { name: 'The Counterweight', group: 'boss', source: 'B6', order: 0 },
  registrar: { name: 'The Registrar', group: 'boss', source: 'C8', order: 1 },
  vesper: { name: 'The Vesper Regent', group: 'boss', source: 'C13', order: 2 },
  weighmaster: { name: 'The Weighmaster', group: 'mini', source: 'A13', order: 10 },
  matron: { name: 'The Stitch Matron', group: 'mini', source: 'B13', order: 11 },
  abbess: { name: 'The Cog Abbess', group: 'mini', source: 'C13', order: 12 },
  scrivener: { name: 'The Scrivener', group: 'mini', source: 'B15', order: 13 },
  clerk: { name: 'The Clerk', group: 'mini', source: 'C9', order: 14 },
};

const FOE_NAMES = {
  wk_salvager: 'Salvager', wk_eye: 'Lookout', wk_carrier: 'Carrier', wk_piston: 'Piston',
  wk_tracker: 'Tracker', wk_choir: 'Choir', wk_hanged: 'Hanged', wk_flayer: 'Flayer',
  wk_crier: 'Crier', wk_cantor: 'Marrow Cantor', wk_veil: 'Veil Saint', wk_hound: 'Bell Hound',
  wk_mimic: 'Ossuary Mimic', wk_censer: 'Censer Warden', wk_spindle: 'Spindle Weaver',
  wk_reaver: 'Ink Reaver', wk_moth: 'Ink Nautilus', wk_kiln: 'Tithe-Bearer',
  wk_lantern: 'Spine Lantern',
};
const titleCase = s => s.replace(/^wk_/, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const foeName = (kind, f, pen) => (f && f.name) || (pen && pen.name) || FOE_NAMES[kind] || titleCase(kind);

// Non-combat art previews or internal sub-parts that should not appear as 1v1 opponents.
const SKIP_KINDS = new Set(['wk_pallbearer']);

// Preferred ordering for shipped glyphs; any new foe or preview glyph joins dynamically after these.
const FEATURED = ['c', 't', 'e', 'p', 'a', 'q', 'h', 'f', 'w', 'b', 'z', 'd', 'y', 'x', 's', 'R', 'M', 'B', 'L'];

export const SHOWME_PAGE = 8;
const TAG = { boss: 'BOSS', mini: 'MINI BOSS', enemy: 'ENEMY' };

// Private-use Unicode glyphs for any dynamically registered wk_* kind that has no map glyph yet.
const dynamicGlyphs = new Map();
let nextDynCode = 0xe100;
function glyphForDynamic(kind) {
  if (dynamicGlyphs.has(kind)) return dynamicGlyphs.get(kind);
  const g = String.fromCharCode(nextDynCode++);
  dynamicGlyphs.set(kind, g);
  return g;
}

export function showMeRoster() {
  const out = [];

  // 1. Dynamic bosses & mini bosses from js/works/bosses/registry.js (plus any shipped metadata).
  const bossKeys = [...new Set([...Object.keys(BOSS_META), ...Object.keys(BOSS_REGISTRY)])]
    .filter(k => Object.prototype.hasOwnProperty.call(BOSS_REGISTRY, k));
  bossKeys.sort((a, b) => (BOSS_META[a]?.order ?? 50) - (BOSS_META[b]?.order ?? 50));
  for (const boss of bossKeys) {
    const meta = BOSS_META[boss] || {};
    const impl = BOSS_REGISTRY[boss] || {};
    const group = meta.group || (impl.mini ? 'mini' : 'boss');
    out.push({
      key: `boss:${boss}`,
      label: meta.name || impl.title || titleCase(boss),
      tag: TAG[group] || TAG.boss,
      group,
      boss,
      source: meta.source || 'A2',
    });
  }

  // 2. Dynamic enemies from FOE_OF + Bestiary preview pens + any other registered wk_* foe kind.
  const custom = new Map(customFoes().map(f => [f.kind, f]));
  const pens = bestiaryPens();
  const penByKind = new Map(pens.map(p => [p.kind, p]));
  const seen = new Set();

  const addFoe = (kind, glyph, air) => {
    if (!kind || seen.has(kind) || SKIP_KINDS.has(kind)) return;
    const k = enemyKindDef(kind);
    if (!k || k.target) return;
    seen.add(kind);
    const f = custom.get(kind), pen = penByKind.get(kind);
    // Editor-made tiers (ENT-8): a mini-boss joins the mini group, a boss the boss group.
    const tier = f ? foeTier(f) : null;
    const isBoss = tier ? tier !== 'enemy' : !!k.boss;
    const group = tier === 'mini' ? 'mini' : isBoss ? 'boss' : 'enemy';
    out.push({
      key: `foe:${kind}`,
      label: foeName(kind, f, pen),
      tag: TAG[group] || TAG.enemy,
      group,
      glyph,
      kind,
      air: !!(air || (pen && pen.air) || k.air),
      source: 'A2',
    });
  };

  // Shipped & editor foes in FOE_OF
  const glyphs = [...FEATURED.filter(g => FOE_OF[g]), ...Object.keys(FOE_OF).filter(g => !FEATURED.includes(g))];
  for (const glyph of glyphs) addFoe(FOE_OF[glyph], glyph, AIR_FOES.has(glyph));

  // Bestiary preview foes (Revenant Engine, Crucible Knight, Astrolabe Oculist, and any future preview foe)
  for (const pen of pens) addFoe(pen.kind, pen.glyph, pen.air);

  // Any other registered wk_* combat foe kind not yet in FOE_OF or Bestiary
  for (const kind of enemyKinds()) {
    if (!kind.startsWith('wk_') || seen.has(kind) || SKIP_KINDS.has(kind)) continue;
    const k = enemyKindDef(kind);
    if (!k || k.target || !Number.isFinite(k.hp)) continue;
    addFoe(kind, glyphForDynamic(kind), !!k.air);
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
  // Ensure preview / dynamically discovered foes can spawn even when 1v1 is opened before Bestiary.
  if (!item.boss && item.glyph && item.kind && !FOE_OF[item.glyph]) {
    FOE_OF[item.glyph] = item.kind;
    if (item.air) {
      AIR_FOES.add(item.glyph);
      const def = enemyKindDef(item.kind);
      if (def && def.h && !AIR_CENTRED[item.glyph]) AIR_CENTRED[item.glyph] = Math.round(def.h / 2);
    }
  }
  const id = item.boss ? `ZSM_B_${item.boss}` : `ZSM_F_${item.kind.replace(/[^a-z0-9]/gi, '')}`;
  const def = {
    name: `1v1 · ${item.label}`, district: 'A', zone: '1v1', zoneId: 'wk_intake', world: 'main',
    map: arenaMap(item), ...(item.boss ? { boss: item.boss, custom: true } : {}),
  };
  ROOMS[id] = def;
  RECTS[id] = [[200, 200, 2, 2]];
  if (!AMBIENCE_ROOMS[id]) AMBIENCE_ROOMS[id] = AMBIENCE_ROOMS[item.source] || AMBIENCE_ROOMS.A2;
  return id;
}
