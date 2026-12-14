// JUMP Studio: the things the game ships, in plain words, for every editor that shows or reuses
// them (the Library, the Room editor's pieces and Boss setting, the inspector). Pure data and
// helpers: no DOM, so tests import it.
//
// The numbers here (health, sizes) are read from the game's code; tests/editor-library.test.mjs
// checks the ones that can drift against the game's own tables.
import { NPCS, LORE } from '../../js/works/lore.js';
import { MODULES } from '../../js/works/modules.js';
import { GAME_BOSSES } from '../../js/works/custom.js';

// --- enemies ------------------------------------------------------------------------------------
// Every enemy the game ships, by its map glyph. `base`: the proven behaviour a copy of it borrows
// (the six bases are the game's own; the newer enemies have their own code, so a copy walks or
// floats like the nearest base). `sprite`: its look (js/sprites-works.js), also the reskin target.
export const GAME_ENEMIES = {
  c: { name: 'Salvager', sprite: 'wk_salvager', base: 'crawler', hp: 2, blurb: 'Crawls along the floor and turns at edges and walls. Hurts on touch.' },
  e: { name: 'Eye', sprite: 'wk_eye', base: 'sentry', hp: 4, air: true, blurb: 'Hangs in place and fires slow orbs. Bounce them back with the sword.' },
  a: { name: 'Carrier', sprite: 'wk_carrier', base: 'pod', hp: 1, air: true, blurb: 'Sways in the air and never hurts. Strike down on it to bounce higher.' },
  p: { name: 'Piston', sprite: 'wk_piston', base: 'charger', hp: 5, blurb: 'Spots you, shakes, then charges. Stunned when it hits a wall.' },
  t: { name: 'Tracker', sprite: 'wk_tracker', base: 'drifter', hp: 2, air: true, blurb: 'Flies after you when you come near, goes home when you leave.' },
  q: { name: 'Choir', sprite: 'wk_choir', base: 'bulwark', hp: 7, blurb: 'A slow walker with a shield in front. Hit it from above or behind.' },
  h: { name: 'Hanged', sprite: 'wk_hanged', base: 'pod', hp: 3, air: true, own: true, blurb: 'Hangs from the ceiling and drops on you when you pass under it.' },
  f: { name: 'Flayer', sprite: 'wk_flayer', base: 'drifter', hp: 3, air: true, own: true, blurb: 'Circles, stares, then dives at you.' },
  w: { name: 'Crier', sprite: 'wk_crier', base: 'sentry', hp: 5, own: true, blurb: 'Stands and shouts volleys of three shots.' },
  z: { name: 'Veil Saint', sprite: 'wk_veil', base: 'drifter', hp: 5, air: true, own: true, blurb: 'Floats slowly after you through walls of air.' },
  d: { name: 'Bell Hound', sprite: 'wk_hound', base: 'charger', hp: 4, own: true, blurb: 'Prowls the floor and lunges when it hears you.' },
  b: { name: 'Marrow Cantor', sprite: 'wk_cantor', base: 'sentry', hp: 5, own: true, blurb: 'A ground mage: marks a column of floor, then strikes it.' },
  y: { name: 'Ossuary Mimic', sprite: 'wk_mimic', base: 'charger', hp: 4, own: true, blurb: 'Hides in the floor and ambushes you when you walk over it.' },
  x: { name: 'Censer Warden', sprite: 'wk_censer', base: 'charger', hp: 5, own: true, blurb: 'A knight that sweeps a flaming censer and flings its embers low or high.' },
  s: { name: 'Spindle Weaver', sprite: 'wk_spindle', base: 'drifter', hp: 5, air: true, own: true, blurb: 'Floats and weaves around you, then fires a volley of three needles.' },
  R: { name: 'Ink Reaver', sprite: 'wk_reaver', base: 'charger', hp: 6, own: true, blurb: 'A Registry duelist: lunges with a cleave and sends twin ink crescents along the floor.' },
  M: { name: 'Ink Nautilus', sprite: 'wk_moth', base: 'drifter', hp: 5, air: true, own: true, blurb: 'Jets through the air on its siphon and fires quill darts.' },
  B: { name: 'Tithe-Bearer', sprite: 'wk_kiln', base: 'charger', hp: 6, own: true, blurb: 'A hopping penitent that lobs arcing skull-relics at you.' },
  L: { name: 'Spine Lantern', sprite: 'wk_lantern', base: 'sentry', hp: 5, air: true, own: true, blurb: 'A floating catacomb lantern that bursts into a pinwheel of shots.' },
};

// --- bosses -------------------------------------------------------------------------------------
// The game's own bosses (js/works/boss-*.js). Each fights in a room of its own; a new room can hold
// one too (the Room editor's Boss setting, rooms[id].boss).
export const GAME_BOSS_INFO = {
  counterweight: { name: 'The Counterweight', room: 'B6', sprite: 'wk_cw_body', parts: ['wk_cw_body', 'wk_cw_weight'], hp: 40, phases: 2,
    blurb: 'A huge weight on a chain. Hook onto it, bounce its shots back, and hit it when it opens.' },
  registrar: { name: 'The Registrar', room: 'C8', sprite: 'wk_reg_core', parts: ['wk_reg_core', 'wk_reg_face'], hp: 48, phases: 3,
    blurb: 'The machine at the top of the Works. Three phases; it calls in Trackers. In its own room it ends the game; in yours it does not.' },
  clerk: { name: 'The Clerk', room: 'C9', sprite: 'wk_clerk_face', parts: ['wk_clerk_face'], hp: 18, phases: 2,
    blurb: 'A smaller copy of the Registrar: two phases, a quick fight.' },
};
export const bossLabel = id => (GAME_BOSS_INFO[id] && GAME_BOSS_INFO[id].name) || String(id || '');
export { GAME_BOSSES };

// --- people, pickups, lore ----------------------------------------------------------------------
export const GAME_NPCS = Object.fromEntries(Object.entries(NPCS).map(([id, n]) => [id, { name: n.name || id, sprite: n.sprite || 'wk_keeper', lines: (n.talk || [])[0] || [] }]));
export const GAME_GUNS = {
  pistol: { name: 'Pistol', sprite: 'weapon_pistol', icon: 'icon_pistol' },
  machinegun: { name: 'Machine gun', sprite: 'weapon_machinegun', icon: 'icon_machinegun' },
  rpg: { name: 'RPG', sprite: 'weapon_rpg', icon: 'icon_rpg' },
  sniper: { name: 'Sniper', sprite: 'weapon_sniper', icon: 'icon_sniper' },
};
export const GAME_MODULES = Object.fromEntries(Object.entries(MODULES).map(([id, m]) => [id, { name: m.name, text: m.text, cost: m.cost }]));
export const GAME_LORE = Object.fromEntries(Object.entries(LORE).map(([id, text]) => [id, { name: id[0].toUpperCase() + id.slice(1), text }]));

// --- pieces with settings in a new room ---------------------------------------------------------
// The shipped-room pieces a room of your own may hold too. Each n / g / m / i on the map takes the
// setting at its place in reading order (row by row, left to right) from rooms[id].params, as in
// the game's own rooms (js/works/run.js parseRoom). Levers, lifts, hatches, shutters and ladders
// stay in the shipped rooms: they need flags and links set up by hand.
export const NEW_ROOM_PIECES = ['G', 'K', 'n', 'g', 'm', 'k', 'i'];
export const PIECE_CHOICES = {
  n: Object.entries(GAME_NPCS).map(([id, n]) => ({ id, label: n.name })),
  g: Object.entries(GAME_GUNS).map(([id, g]) => ({ id, label: g.name })),
  m: Object.entries(GAME_MODULES).map(([id, m]) => ({ id, label: m.name })),
  i: Object.entries(GAME_LORE).map(([id, l]) => ({ id, label: l.name })),
};
export const PIECE_SETTING = { n: 'Who it is', g: 'Which gun', m: 'Which module', i: 'Which text' };

// Where each glyph sits on a map, in reading order.
export function glyphPlaces(map, ch) {
  const out = [];
  (map || []).forEach((row, r) => { for (let c = 0; c < String(row).length; c++) if (row[c] === ch) out.push([c, r]); });
  return out;
}
// The params a new room needs for its map: one setting per n / g / m / i in reading order, the old
// ones kept where they are still valid, new ones the first choice. Other params (S signs) are left
// as they are. Returns a new object; `changed` says whether anything was added or dropped.
export function syncPieceParams(params, map) {
  const out = { ...(params || {}) };
  let changed = false;
  for (const ch of Object.keys(PIECE_CHOICES)) {
    const n = glyphPlaces(map, ch).length, ids = PIECE_CHOICES[ch].map(o => o.id);
    const old = Array.isArray(out[ch]) ? out[ch] : [];
    const next = Array.from({ length: n }, (_, i) => (ids.includes(old[i]) ? old[i] : ids[0]));
    if (!n) { if (ch in out) { delete out[ch]; changed = true; } continue; }
    if (next.length !== old.length || next.some((v, i) => v !== old[i])) changed = true;
    out[ch] = next;
  }
  return { params: out, changed };
}

// --- a boss arena -------------------------------------------------------------------------------
// What a new room holding a game boss still needs, in plain words (an empty list: ready). The game
// runs without them (the boss then hangs at the top middle and nothing closes), so these are advice.
export function bossRoomAdvice(boss, map) {
  if (!boss) return [];
  const out = [], k = glyphPlaces(map, 'K').length, g = glyphPlaces(map, 'G').length;
  if (!k) out.push({ id: 'anchor', text: `Put one Boss anchor (K) where ${bossLabel(boss)} should hang.`, brush: 'K' });
  if (k > 1) out.push({ id: 'anchors', text: `Only the first Boss anchor (K) is used: remove the other ${k - 1}.`, brush: 'K' });
  if (!g) out.push({ id: 'gates', text: 'Put Boss gates (G) across the doorways: they close while the fight runs.', brush: 'G' });
  return out;
}
