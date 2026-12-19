// JUMP Studio: the things the game ships, in plain words, for every editor that shows or reuses
// them (the Library, the Room editor's pieces and Boss setting, the inspector). Pure data and
// helpers: no DOM, so tests import it.
//
// The numbers here (health, sizes) are read from the game's code; tests/editor/library.test.mjs
// checks the ones that can drift against the game's own tables.
import { NPCS, LORE } from '../../js/works/lore.js';
import { MODULES } from '../../js/works/abilities/modules.js';
import { GAME_BOSSES } from '../../js/works/custom/custom.js';
import { TRAPS as SHIPPED_TRAPS } from '../../js/works/world/traps.js';
export { SHIPPED_TRAPS };

// --- enemies ------------------------------------------------------------------------------------
// Every enemy the game ships, by its map glyph. `base`: the proven behaviour a copy of it borrows
// (the six bases are the game's own; the newer enemies have their own code, so a copy walks or
// floats like the nearest base). `sprite`: its look (js/sprites/works.js), also the reskin target.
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
  // The Foe Lab's enemies (js/works/foes/revenant.js, crucible.js, oculist.js): drawn by code, no
  // sprite sheet (`sprite` names the enemy kind), so the editors draw their pictures with the game's
  // own art (js/works/world/showme-art.js showMeThumb).
  '\u2699': { name: 'Revenant Engine', sprite: 'wk_revenant', base: 'charger', hp: 6, own: true, blurb: 'A black war-machine that blinks behind you and slashes. Five sword moves, a locking beam at range (get off the line), and it overclocks at half health.' },
  '\u2694': { name: 'Crucible Knight', sprite: 'wk_crucible', base: 'bulwark', hp: 10, own: true, blurb: 'A furnace knight with a shield that blocks shots and sword swings from the front, a three-hit molten greatsword combo, and an uppercut if you jump over it.' },
  '\u2609': { name: 'Astrolabe Oculist', sprite: 'wk_oculist', base: 'drifter', hp: 6, air: true, own: true, blurb: 'A fast bronze astrolabe that keeps its distance in the air: a leading slag lance, a fan of orbs you can strike back, and a burst if you get too close.' },
};

// --- the hero -----------------------------------------------------------------------------------
// A read-only character card (ENT-15): the hero's numbers live in game code (js/tuning.js SWORD,
// js/works/run.js HEALTH), pinned against them by tests/editor/library.test.mjs. Their drawings
// are redrawn in the Art hero kit (Characters > Hero); there is no stats editor surface.
export const HERO_INFO = {
  name: 'The Hero', hearts: 3, swordDamage: 1,
  blurb: 'The player. Three hearts to start (heart pieces make more), a sword that opens every fight. Redraw any pose and yours is the hero everywhere; its moves and numbers are the game\'s own tuning (js/tuning.js), not editor settings.',
};

// --- bosses -------------------------------------------------------------------------------------
// The game's own bosses (js/works/bosses/*.js). Each fights in a room of its own; a new room can hold
// one too (the Room editor's Boss setting, rooms[id].boss).
export const GAME_BOSS_INFO = {
  counterweight: { name: 'The Counterweight', room: 'B6', sprite: 'wk_cw_body', parts: ['wk_cw_body', 'wk_cw_weight'], hp: 40, phases: 2,
    blurb: 'A huge weight on a chain. Hook onto it, bounce its shots back, and hit it when it opens.' },
  registrar: { name: 'The Registrar', room: 'C8', sprite: 'wk_reg_core', parts: ['wk_reg_core', 'wk_reg_face'], hp: 48, phases: 3,
    blurb: 'The machine at the top of the Works. Three phases; it calls in Trackers. In its own room it ends the game; in yours it does not.' },
  clerk: { name: 'The Clerk', room: 'C9', sprite: 'wk_clerk_face', parts: ['wk_clerk_face'], hp: 18, phases: 2, mini: true,
    blurb: 'A smaller copy of the Registrar: two phases, a quick fight.' },
  weighmaster: { name: 'The Weighmaster', room: 'A13', sprite: 'wm_body', parts: ['wm_body'], hp: 36, phases: 2, mini: true,
    blurb: 'Optional mini boss of the Weighing Hall (A13). A stilt-legged tithe collector with a balance on a yoke: a coal pan that slams and sends a wave of fire along the floor (jump it), skulls you can strike back, and a stomp when you stand too close. Keeps a Vessel.' },
  matron: { name: 'The Stitch Matron', room: 'B13', sprite: 'mt_body', parts: ['mt_body'], hp: 36, phases: 2, mini: true,
    blurb: 'Optional mini boss of the Mending Loft (B13). The Works\' seamstress with a spool of red thread and a long needle: burning sight-lines, a floor lance to jump, and falling seam needles in phase 2. Strike a returning needle into her pincushion heart. Keeps a Vessel.' },
  abbess: { name: 'The Cog Abbess', room: 'C13', sprite: 'ab_body', parts: ['ab_body'], hp: 36, phases: 2, mini: true,
    blurb: 'Optional mini boss of the Bell Chapel (C13). A clockwork prioress whose halo is a sawblade: she throws the saw to roll at you along the floor (jump it, and mind its return), rings out a circle of cogs, and burns the floor under her skirts. Keeps a Vessel.' },
  scrivener: { name: 'The Scrivener', room: 'B15', sprite: 'sc_body', parts: ['sc_body', 'sc_head'], hp: 30, phases: 2, mini: true,
    blurb: 'Optional mini boss of the Scriptorium (B15), past the Tolling Walk\'s traps. A walking ledger on four quill legs: it writes down the path you walk and casts it back as an ink echo of you. Lead the echo between its legs to make it reel, then strike the fallen inkwell. Keeps a Vessel.' },
  // No card sprite: the Regent is painted by code (js/works/art/actors/vesper.js), so the editors
  // draw its picture with the game's own art (js/works/world/showme-art.js showMeThumb).
  vesper: { name: 'The Vesper Regent', room: null, sprite: null, parts: [], hp: 120, phases: 3,
    blurb: 'A silk-winged regent in a glass mask, fought one on one. Three phases (Silk, Glass, Coronation): fans of shards, rushes, a rain of needles and an eclipse. Only the mask and robe take hits; the wings are harmless. It has no hall in the game yet, so a room of yours can be its arena.' },
};
export const bossLabel = id => (GAME_BOSS_INFO[id] && GAME_BOSS_INFO[id].name) || String(id || '');
export { GAME_BOSSES };

// --- traps --------------------------------------------------------------------------------------
// The game's trap machines (js/works/world/traps.js: the Tolling Walk's machinery, B14). They are not
// map glyphs: a shipped room carries a list, and a room of your own carries rooms[id].traps in
// the same shape (the Room editor's Traps settings). `sprite`: a small picture of the machine
// for the Library (js/sprites/works.js), like the foes' miniatures there.
export const GAME_TRAPS = {
  metronome: { name: 'Metronome', sprite: 'wk_trap_metro',
    blurb: 'A wall metronome keeps the beat, and spike rows in the floor rise one after another, one beat each: the band about to rise shows its tips. Walk in step behind the wave and every band is down when you reach it. Needs a spike row (the floor is the row below it) with the bands marked over it.' },
  lantern: { name: 'Swinging lantern', sprite: 'wk_trap_lantern',
    blurb: 'A lantern swings over a pit (of slag, in B14). Glass panes bridge the pit, but a pane is solid only while it lies inside the lantern\'s cone of light: ride the light across. Needs its panes marked out over the pit.' },
  bell: { name: 'Gravity Bell', sprite: 'wk_trap_bell',
    blurb: 'Hang the bell under a ceiling and strike it with the sword: up becomes down for a few tolls, and you walk along the ceiling until gravity comes back. Mind where you will land when it does.' },
};
export const TRAP_KINDS = Object.keys(GAME_TRAPS);
// A starting trap of a kind, sized to a room of `cols` x `rows` tiles (floor near the bottom by
// default). Every number is in room tiles, as js/works/world/traps.js reads them; the editor lets you
// move each one. Pure, so tests import it.
export function trapTemplate(kind, cols = 30, rows = 17) {
  const c = Math.max(2, Math.min(cols - 3, 5)), floorR = Math.max(3, rows - 5);
  if (kind === 'lantern') {
    const c0 = Math.max(1, Math.floor(cols / 3)), len = Math.max(4, Math.floor(cols / 2) - 2);
    return { kind, c: (c0 + (c0 + len)) / 2, r: 1, panes: { c0, c1: Math.min(cols - 2, c0 + len), r: floorR, w: 2 } };
  }
  if (kind === 'bell') return { kind, c: Math.max(2, cols - 6), r: Math.min(8, Math.max(1, rows - 9)) };
  const band = (a, b) => [Math.max(1, a), Math.min(cols - 2, b)];
  return { kind: 'metronome', c, r: floorR + 1, row: floorR, bands: [band(c + 3, c + 7), band(c + 10, c + 14), band(c + 17, c + 21)].filter(([a, b]) => b > a) };
}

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
