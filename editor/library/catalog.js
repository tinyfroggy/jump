// JUMP Studio › Library: everything in the game and everything you made, as one list of cards.
// Each card says what the thing is, its numbers, which rooms use it, and what you can do with it:
// place it in a room, make your own copy, redraw it (yours replaces it in the game), or open it.
// Pure: no DOM, so tests import it (tests/editor/library.test.mjs).
//
// An entry: { id, cat, label, sub, blurb, art, mine, stats: [[name, value]], usedIn: [room ids],
//             usedBy: [text], actions: [action], words }
//   art     { key, from: 'game' | 'mine' }  the picture: a game sprite (window.SPRITES) or a drawing
//   action  { id, label, icon, view, inner, hint }  opens that Studio view at that place
//             (editor/studio/workspaces.js; the pages act on #brush=, #boss=, #copy=, #redraw=)
import { GLYPHS, BLOCK_BASES } from '../shared/common.js';
import { paramList } from '../texts/texts-core.js';
import { GAME_ENEMIES, GAME_BOSS_INFO, GAME_BOSSES, GAME_TRAPS, TRAP_KINDS, GAME_NPCS, GAME_GUNS, GAME_MODULES, GAME_LORE, NEW_ROOM_PIECES, HERO_INFO } from '../shared/game-things.js';
import { floatsText, humanSpriteName } from '../shared/words.js'; // plain words first (BEG-6, V1-studio-2)
import { paintKeyText } from '../shared/shortcut-table.js'; // honest press-this-key claims (V2-beginner-3)
import { foeTier, tunedPlacements } from '../shared/foe-core.js';

export const CATEGORIES = [
  { id: 'enemies', label: 'Enemies', icon: 'skull', blurb: 'Every enemy, the game\'s and yours.' },
  { id: 'bosses', label: 'Bosses', icon: 'crown', blurb: 'Big fights: the game\'s bosses and mini bosses, and the ones you made. Every boss can fight in a room of yours.' },
  { id: 'traps', label: 'Traps', icon: 'warn', blurb: 'Room machinery that fights back: the Tolling Walk\'s machines and the hazard tiles. The machines go in your own rooms too (Room editor › Traps).' },
  { id: 'people', label: 'People', icon: 'hero', blurb: 'Who talks to the player.' },
  { id: 'hero', label: 'Hero', icon: 'hero', blurb: 'The player\'s poses.' },
  { id: 'blocks', label: 'Blocks', icon: 'tiles', blurb: 'Rock, planks, walls and hazards, and the blocks you drew.' },
  { id: 'items', label: 'Items', icon: 'gem', blurb: 'Pickups, rests, signs, guns and modules.' },
  { id: 'pieces', label: 'Room pieces', icon: 'room', blurb: 'Boss gates, anchors, levers, lifts and hatches.' },
  { id: 'weapons', label: 'Weapons', icon: 'swap', blurb: 'The hero\'s sword and guns as drawn.' },
  { id: 'drawings', label: 'Your drawings', icon: 'image', blurb: 'Every drawing you made in Art.' },
  { id: 'art', label: 'Other game art', icon: 'palette', blurb: 'Effects, shots, icons, tiles and props.' },
];

// Pictures for glyphs that common.js GLYPHS does not name a sprite for (as the Room editor's brushes).
const GLYPH_ART = {
  '#': 'ch_tile_wall', '=': 'ch_oneway', '%': 'ch_crumble', X: 'ch_cracked', Y: 'ch_tile_wall', A: 'ch_anchor',
  '^': 'ch_spikes', v: 'ch_spikes', '<': 'ch_spikes', '>': 'ch_spikes', '~': 'ch_slag',
  o: 'ch_heart_full', r: 'wk_rest', S: 'obj_sign', F: 'wk_goal', k: 'wk_hook_pickup', i: 'ch_relic',
  G: 'ch_gate', H: 'wk_shutter', ':': 'wk_ladder', K: 'boss_core', P: 'player_idle',
  l: 'wk_lever', j: 'wk_lift', u: 'wk_shutter', n: 'wk_keeper', g: 'wk_pickup', m: 'wk_module',
};
const BLURBS = {
  '#': 'Solid rock: walls, floors and ceilings.', '=': 'A plank you can jump up through and stand on.',
  '%': 'A floor that crumbles a moment after you step on it, then comes back.', X: 'A cracked wall: it breaks when hit, hiding a secret.',
  Y: 'A reinforced wall: only something strong breaks it.', A: 'A ring the Hook can grab.',
  '^': 'Spikes pointing up: they hurt and send you back to safe ground.', v: 'Spikes pointing down.', '<': 'Spikes pointing left.', '>': 'Spikes pointing right.',
  '~': 'Molten slag: it hurts on touch.',
  o: 'A heart piece: collect three for one more heart.', r: 'A rest lamp: a checkpoint that heals.', S: 'A sign with your words on it.',
  F: 'The Goal: touching it finishes a map of your own.', k: 'The Hook: the grappling hook pickup.',
  G: 'A boss gate: closes while the room\'s boss fight runs.', K: 'Where the room\'s boss hangs.',
  H: 'A shutter that opens when a lever or event sets its flag.', ':': 'Ladder rungs that appear after a lever.',
  l: 'A lever that sets a flag (opens a shutter or lowers rungs).', j: 'A lift to another room.', u: 'An arch hatch to another room.',
  i: 'A lore plate: a line of the world\'s story.', n: 'Someone who talks to the player.', g: 'A gun pickup.', m: 'A module pickup: a passive power.',
  P: 'Where the player wakes in A1 (or a separate map\'s start room).',
};

// --- where things are used -----------------------------------------------------------------------
// The maps as the game has them now: the shipped ones, your repaints and your rooms.
export function currentMaps(data, shipped) {
  const out = { ...(shipped || {}) };
  for (const [id, r] of Object.entries((data && data.rooms) || {})) if (r && r.map) out[id] = r.map;
  for (const [id, o] of Object.entries((data && data.overrides) || {})) if (o && o.map) out[id] = o.map;
  return out;
}
// Each room's params and boss, the shipped ones with your changes on top.
export function currentMeta(data, rooms) {
  const out = {};
  for (const [id, m] of Object.entries(rooms || {})) { const mm = m && typeof m === 'object' ? m : {}; out[id] = { name: mm.name, boss: mm.boss, traps: mm.traps, params: mm.params || {}, foeParams: mm.foeParams || {} }; }
  for (const [id, o] of Object.entries((data && data.overrides) || {})) if (out[id] && o && (o.params || o.foeParams)) out[id] = { ...out[id], ...(o.params ? { params: o.params } : {}), ...(o.foeParams ? { foeParams: o.foeParams } : {}) };
  for (const [id, r] of Object.entries((data && data.rooms) || {})) if (r) out[id] = { name: r.name || id, boss: r.boss, traps: r.traps, params: r.params || {}, foeParams: r.foeParams || {} };
  return out;
}
const byRoom = (a, b) => {
  const pa = /^([A-Z])(\d+)$/.exec(a), pb = /^([A-Z])(\d+)$/.exec(b);
  return pa && pb ? (pa[1] === pb[1] ? +pa[2] - +pb[2] : pa[1].localeCompare(pb[1])) : a.localeCompare(b);
};
export const roomsWithGlyph = (maps, ch) => Object.entries(maps || {}).filter(([, rows]) => {
  if (Array.isArray(rows)) return rows.some(r => String(r).includes(ch));
  return typeof rows === 'string' && rows.includes(ch);
}).map(([id]) => id).sort(byRoom);
// Params as the game and Text editor read them (paramList, E4-7): a bare string is one
// entry and a numeric-keyed object is a list — never a substring test or a throw (E5-7).
export const roomsWithParam = (meta, ch, value) => Object.entries(meta || {}).filter(([, m]) => !!m && paramList(m.params || {}, ch).includes(value)).map(([id]) => id).sort(byRoom);
export const roomsWithBoss = (meta, boss) => Object.entries(meta || {}).filter(([, m]) => !!m && m.boss === boss).map(([id]) => id).sort(byRoom);
export const roomsWithTrap = (meta, kind) => Object.entries(meta || {}).filter(([, m]) => !!m && Array.isArray(m.traps) && m.traps.some(t => t && t.kind === kind)).map(([id]) => id).sort(byRoom);
// Rooms whose art layers or painted blocks show a drawing.
export function roomsShowingDrawing(data, name) {
  const out = new Set();
  const blocks = Object.entries((data && data.blocks) || {}).filter(([, b]) => b && b.art === name).map(([n]) => n);
  for (const [id, sc] of Object.entries((data && data.scenery) || {})) {
    if (!sc || typeof sc !== 'object') continue;
    if (Array.isArray(sc.items) && sc.items.some(it => it && it.art === name)) out.add(id);
    if (sc.tiles && typeof sc.tiles === 'object' && Object.values(sc.tiles).some(b => blocks.includes(b))) out.add(id);
  }
  return [...out].sort(byRoom);
}

// --- actions ----------------------------------------------------------------------------------------
const act = (id, label, icon, view, inner, hint) => ({ id, label, icon, view, inner, hint });
const place = (ch, what) => act('place', 'Place in a room', 'tiles', 'rooms', `brush=${encodeURIComponent(ch)}`, `Pick it as the brush in the Room editor, then paint ${what} into the room you have open.`);
const redraw = key => act('redraw', 'Redraw it', 'pencil', 'art', `redraw=${key}`, 'A copy of its picture to draw over: yours replaces it everywhere in the game.');
const copyArt = key => act('copy', 'Copy the picture', 'copy', 'art', `copy=${key}`, 'A copy of its picture as a drawing of your own, to change and use anywhere.');
const openRoom = id => act('room', `Open ${id}`, 'eye', 'rooms', `room=${id}`, `Open room ${id} in the Room editor.`);

// --- the catalog ------------------------------------------------------------------------------------
//   data    editor data (js/works/custom-data.js shape)
//   maps    the shipped maps (js/works/room-maps.js MAPS)
//   rooms   room metadata (js/works/rooms.js ROOMS): name, boss, params
//   game    the game's sprites (window.SPRITES): key -> { frames }; only the keys and sizes are read
export function buildCatalog({ data = {}, maps = {}, rooms = {}, game = {} } = {}) {
  const D = { rooms: {}, overrides: {}, foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {}, ...data };
  const M = currentMaps(D, maps), META = currentMeta(D, rooms), out = [], covered = new Set();
  const has = k => !!(k && game[k]);
  const size = k => { const f = has(k) && game[k].frames && game[k].frames[0]; return f && f.length ? `${f[0].length} x ${f.length}` : ''; };
  const redrawnAs = k => (D.reskins[k] && Object.hasOwn(D.sprites, D.reskins[k]) ? D.reskins[k] : null);
  const art = (key, from = 'game') => ({ key: key || null, from });
  // A code-drawn boss or enemy (no sprite sheet): its picture is drawn by the game's art
  // (editor/shared/live-pictures.js), keyed 'boss:<id>' or 'foe:<kind>'.
  const live = key => ({ key, from: 'live' });
  const push = e => { out.push({ usedIn: [], usedBy: [], stats: [], actions: [], mine: false, words: '', ...e }); };
  const cover = (...keys) => keys.forEach(k => k && covered.add(k));
  const ownFoes = Object.keys(D.foes); // existing own foes win their paint digit (shortcut-table rank 4)
  const redrawnStat = k => (redrawnAs(k) ? [['Redrawn as', redrawnAs(k)]] : []);

  // Enemies: every game enemy (js/works/foes/glyphs.js), then yours. The Foe Lab's three have no
  // sprite sheet (drawn by code), so they offer no redraw.
  for (const [ch, g] of Object.entries(GAME_ENEMIES)) {
    cover(g.sprite);
    push({ id: `enemy:${ch}`, cat: 'enemies', label: g.name, sub: `${g.hp} health · ${paintKeyText(ch, '', { ownFoes })}`, blurb: g.blurb, art: has(g.sprite) || redrawnAs(g.sprite) ? art(redrawnAs(g.sprite) || g.sprite, redrawnAs(g.sprite) ? 'mine' : 'game') : live(`foe:${g.sprite}`),
      stats: [['Health', g.hp], ['Paint key', ch], ['Moves', floatsText(g.air)], ...(size(g.sprite) ? [['Picture size', size(g.sprite)]] : []), ...redrawnStat(g.sprite)],
      usedIn: roomsWithGlyph(M, ch),
      actions: [place(ch, 'it'), act('copy', 'Make my own', 'plus', 'enemies', `copy=${ch}`, g.own
        ? `A new enemy of yours from the ${g.name}: its look and health, moving like a ${g.base} one (the ${g.name}'s own moves are its alone), ready to change.`
        : `A new enemy of yours from the ${g.name}: its look, movement and health, ready to change.`), ...(has(g.sprite) ? [redraw(g.sprite)] : [])],
      words: `${g.name} enemy foe monster ${g.base} ${g.sprite}` });
  }
  for (const [gl, f] of Object.entries(D.foes).sort(([a], [b]) => a.localeCompare(b))) {
    if (!f) continue;
    const tier = foeTier(f), boss = tier !== 'enemy', nph = f.fight && f.fight.phases ? f.fight.phases.length : 0;
    const tierWord = tier === 'mini' ? 'mini-boss' : tier;
    push({ id: `foe:${gl}`, cat: boss ? 'bosses' : 'enemies', mine: true, label: f.name || (boss ? 'Boss' : 'Enemy'), sub: `Yours · ${tierWord} · ${f.hp || '?'} health · ${paintKeyText(gl, '', { ownFoes })}`,
      blurb: `Your ${tierWord}: it moves like a ${f.base || 'crawler'}${tier === 'boss' ? (nph ? `, with a ${nph}-phase fight` : ', with no fight planned yet') : tier === 'mini' ? `, with a health bar${f.reward === 'vessel' ? ' and a heart piece where it falls' : ''}` : ''}${f.fight && tier !== 'boss' ? ' (a fight plan is kept but unused until it is a boss)' : ''}.`,
      art: art(f.sprite && Object.hasOwn(D.sprites, f.sprite) ? f.sprite : null, 'mine'),
      stats: [['Kind', tier === 'mini' ? 'Mini-boss' : tier === 'boss' ? 'Boss' : 'Enemy'], ['Health', f.hp || '?'], ['Painted with key', gl], ['Moves like', f.base || 'crawler'], ...(tunedPlacements(META, gl) ? [['Tuned placements', tunedPlacements(META, gl)]] : []), ...(f.size > 1 ? [['Size', `${f.size}x`]] : []), ...(f.speed && f.speed !== 1 ? [['Speed', `${f.speed}x`]] : []), ...(f.damage > 1 ? [['Damage', f.damage]] : [])],
      usedIn: roomsWithGlyph(M, gl),
      actions: [place(gl, 'it'), act('open', boss ? 'Open in Bosses' : 'Open in Enemies', 'pencil', boss ? 'bosses' : 'enemies', boss ? `boss=${encodeURIComponent(gl)}` : `enemy=${encodeURIComponent(gl)}`, 'Change its settings.'),
        ...(f.sprite && Object.hasOwn(D.sprites, f.sprite) ? [act('draw', 'Edit its drawing', 'image', 'art', `sprite=${encodeURIComponent(f.sprite)}`, 'Open its drawing in Art.')] : [])],
      words: `${f.name || ''} ${f.base || ''} ${f.sprite || ''} mine yours ${tier}` });
  }

  // Bosses: every game boss and mini boss (one without a hall of its own shows no room).
  for (const k of GAME_BOSSES) {
    const b = GAME_BOSS_INFO[k];
    cover(...b.parts);
    const where = roomsWithBoss(META, k);
    push({ id: `boss:${k}`, cat: 'bosses', label: b.name, sub: `${b.mini ? 'Mini boss · ' : ''}${b.hp} health · ${b.phases} phases · ${b.room || 'no hall of its own yet'}`, blurb: b.blurb, art: b.sprite ? art(redrawnAs(b.sprite) || b.sprite, redrawnAs(b.sprite) ? 'mine' : 'game') : live(`boss:${k}`),
      stats: [['Health', b.hp], ['Phases', b.phases], ['Its room', b.room || 'none yet'], ['Kind', b.mini ? 'Mini boss (optional, keeps a heart piece)' : 'Boss'], ...redrawnStat(b.sprite)],
      usedIn: where,
      actions: [act('place', 'Put in my room', 'tiles', 'rooms', `boss=${k}`, 'It fights in the room of yours you have open in the Room editor. This is that room\'s Boss choice (Room › Boss) — the one way to put a game boss in a room, wherever you clicked it from.'), ...(b.sprite ? [redraw(b.sprite)] : []), ...(b.room ? [openRoom(b.room)] : [])],
      words: `${b.name} boss fight ${k} ${b.parts.join(' ')}` });
  }

  // Traps: the Tolling Walk's three machines (js/works/world/traps.js), then the hazard tiles.
  // The machines are not map glyphs: a room carries a list of them (a shipped room's own, or
  // rooms[id].traps for one of yours, written by the Room editor's Traps settings).
  for (const kind of TRAP_KINDS) {
    const t = GAME_TRAPS[kind];
    cover(t.sprite);
    push({ id: `trap:${kind}`, cat: 'traps', label: t.name, sub: `Trap machine · ${kind}`, blurb: t.blurb, art: art(redrawnAs(t.sprite) || t.sprite, redrawnAs(t.sprite) ? 'mine' : 'game'),
      stats: [['Machine', kind], ['In the game', 'B14 Tolling Walk'], ['In your rooms', 'yes: Room editor › Traps'], ...redrawnStat(t.sprite)],
      usedIn: [...new Set(['B14', ...roomsWithTrap(META, kind)])].sort(byRoom),
      actions: [act('place', 'Add to my room', 'plus', 'rooms', `trap=${kind}`, 'Adds one to the room of yours you have open in the Room editor (under Traps), ready to move.'), redraw(t.sprite)],
      words: `${t.name} trap machine ${kind} metronome lantern bell gravity spikes` });
  }
  for (const ch of ['^', 'v', '<', '>', '~', '%']) {
    const g = GLYPHS[ch], k = GLYPH_ART[ch];
    cover(k);
    push({ id: `trap-tile:${ch}`, cat: 'traps', label: g.name, sub: `Hazard tile · ${paintKeyText(ch, '', { ownFoes })}`, blurb: BLURBS[ch] || '', art: art(has(k) ? k : null),
      stats: [['Glyph', ch]], usedIn: roomsWithGlyph(M, ch),
      actions: [place(ch, 'it')], words: `${g.name} trap hazard ${ch} spikes slag crumbling` });
  }

  // People.
  for (const [id, n] of Object.entries(GAME_NPCS)) {
    cover(n.sprite);
    push({ id: `npc:${id}`, cat: 'people', label: n.name, sub: `NPC · ${id}`, blurb: n.lines.length ? `“${n.lines[0]}”` : 'Talks to the player.', art: art(redrawnAs(n.sprite) || n.sprite, redrawnAs(n.sprite) ? 'mine' : 'game'),
      stats: [['Says', `${n.lines.length} line${n.lines.length === 1 ? '' : 's'} first`], ...redrawnStat(n.sprite)],
      usedIn: roomsWithParam(META, 'n', id),
      actions: [place('n', 'an NPC (then pick who it is under Texts and settings)'), redraw(n.sprite), act('texts', 'Their lines', 'text', 'texts', '', 'What they say, in the Text editor.')],
      words: `${n.name} ${id} npc person talk people` });
  }

  // The hero as a character (ENT-15): one read-only card above its poses.
  {
    const poses = Object.keys(game).filter(k => /^player_/.test(k)).length;
    push({ id: 'hero:card', cat: 'hero', label: HERO_INFO.name, sub: `The player · ${HERO_INFO.hearts} hearts · sword ${HERO_INFO.swordDamage}`,
      blurb: HERO_INFO.blurb, art: art(has('player_idle') ? 'player_idle' : null),
      stats: [['Hearts', HERO_INFO.hearts], ['Sword damage', HERO_INFO.swordDamage], ['Poses', poses], ['Numbers', 'in the game code (js/tuning.js)']],
      actions: [act('kit', 'Redraw the hero', 'hero', 'hero', '', 'Every pose of the hero on one page.'),
        ...(has('player_idle') ? [redraw('player_idle')] : [])],
      words: 'hero player character hearts sword' });
  }

  // Hero poses and weapons.
  for (const k of Object.keys(game).filter(k => /^player_/.test(k)).sort()) {
    cover(k);
    push({ id: `hero:${k}`, cat: 'hero', label: k.replace(/^player_/, '').replace(/^./, c => c.toUpperCase()), sub: `Hero pose · ${size(k)}`, blurb: 'One of the hero\'s poses. Redraw it and yours is the hero.',
      art: art(redrawnAs(k) || k, redrawnAs(k) ? 'mine' : 'game'), stats: [['Size', size(k)], ['Frames', (game[k].frames || []).length], ...redrawnStat(k)],
      actions: [redraw(k), act('kit', 'All poses', 'hero', 'hero', '', 'Every pose of the hero on one page.')], words: `hero player pose ${k}` });
  }
  for (const k of Object.keys(game).filter(k => /^weapon_/.test(k)).sort()) {
    cover(k);
    push({ id: `weapon:${k}`, cat: 'weapons', label: k.replace(/^weapon_/, '').replace(/^./, c => c.toUpperCase()), sub: `Weapon · ${size(k)}`, blurb: 'Drawn in the hero\'s hands.',
      art: art(redrawnAs(k) || k, redrawnAs(k) ? 'mine' : 'game'), stats: [['Size', size(k)], ...redrawnStat(k)], actions: [redraw(k), copyArt(k)], words: `weapon gun ${k}` });
  }

  // Blocks: the game's terrain and hazards, then yours.
  for (const [ch, g] of Object.entries(GLYPHS).filter(([, g]) => g.group === 'terrain' || g.group === 'hazard')) {
    if (ch === '.') continue;
    const k = GLYPH_ART[ch];
    cover(k);
    push({ id: `tile:${ch}`, cat: 'blocks', label: g.name, sub: `${g.group === 'hazard' ? 'Hazard' : 'Terrain'} · ${paintKeyText(ch, '', { ownFoes })}`, blurb: BLURBS[ch] || '', art: art(has(k) ? k : null),
      stats: [['Glyph', ch], ...(g.key ? [['Key', g.key]] : [])], usedIn: roomsWithGlyph(M, ch),
      actions: [place(ch, 'it'), ...(has(k) ? [copyArt(k)] : [])], words: `${g.name} ${g.group} block tile terrain ${ch}` });
  }
  for (const [n, b] of Object.entries(D.blocks).sort(([a], [b2]) => a.localeCompare(b2))) {
    if (!b) continue;
    push({ id: `block:${n}`, cat: 'blocks', mine: true, label: n, sub: `Yours · behaves like ${BLOCK_BASES[b.base] || b.base}`, blurb: `Your block: painted over ${BLOCK_BASES[b.base] || b.base} tiles.`,
      art: art(Object.hasOwn(D.sprites, b.art) ? b.art : null, 'mine'), stats: [['Behaves like', BLOCK_BASES[b.base] || b.base], ['Drawing', b.art]],
      usedIn: roomsShowingDrawing(D, b.art),
      actions: [place(`blk:${n}`, 'it'), act('draw', 'Edit its drawing', 'image', 'art', `sprite=${encodeURIComponent(b.art)}`, 'Open its drawing in Art.')], words: `${n} block mine yours ${b.art}` });
  }

  // Items: pickups and props, each gun and module.
  for (const ch of ['o', 'r', 'S', 'k', 'F', 'i']) {
    const g = GLYPHS[ch], k = GLYPH_ART[ch];
    cover(k);
    push({ id: `item:${ch}`, cat: 'items', label: g.name, sub: `Item · ${paintKeyText(ch, '', { ownFoes })}`, blurb: BLURBS[ch], art: art(has(k) ? redrawnAs(k) || k : null, redrawnAs(k) ? 'mine' : 'game'),
      stats: [['Glyph', ch], ...(ch === 'F' ? [['Goes in', 'your own maps']] : []), ...(has(k) ? redrawnStat(k) : [])], usedIn: roomsWithGlyph(M, ch),
      actions: [place(ch, 'it'), ...(has(k) ? [redraw(k)] : []), ...(ch === 'S' || ch === 'i' ? [act('texts', 'Their words', 'text', 'texts', '', 'Every sign and lore plate in the Text editor.')] : [])],
      words: `${g.name} item pickup ${ch}` });
  }
  for (const [id, g] of Object.entries(GAME_GUNS)) {
    cover(g.sprite, g.icon);
    push({ id: `gun:${id}`, cat: 'items', label: g.name, sub: 'Gun pickup', blurb: `The ${g.name.toLowerCase()}: picked up once per save.`, art: art(has(g.icon) ? g.icon : g.sprite),
      stats: [['Pickup', `g (${id})`]], usedIn: roomsWithParam(META, 'g', id),
      actions: [place('g', 'a gun pickup (then pick which gun under Texts and settings)'), redraw(g.sprite), ...(has(g.icon) ? [{ ...redraw(g.icon), id: 'redraw-icon', label: 'Redraw its icon' }] : [])],
      words: `${g.name} ${id} gun weapon pickup` });
  }
  for (const [id, m] of Object.entries(GAME_MODULES)) {
    push({ id: `module:${id}`, cat: 'items', label: m.name, sub: `Module · costs ${m.cost}`, blurb: m.text, art: art('wk_module'),
      stats: [['Cost', m.cost], ['Pickup', `m (${id})`]], usedIn: roomsWithParam(META, 'm', id),
      actions: [place('m', 'a module pickup (then pick which module under Texts and settings)'), redraw('wk_module')], words: `${m.name} ${id} module power pickup` });
  }
  for (const [id, l] of Object.entries(GAME_LORE)) {
    push({ id: `lore:${id}`, cat: 'items', label: `Lore: ${l.name}`, sub: 'Lore plate text', blurb: l.text, art: art(has('ch_relic') ? 'ch_relic' : null),
      usedIn: roomsWithParam(META, 'i', id), actions: [place('i', 'a lore plate (then pick its text under Texts and settings)')], words: `lore plate story ${id}` });
  }

  // Room pieces.
  for (const [ch, g] of Object.entries(GLYPHS).filter(([c, g]) => g.group === 'special' && !'ngmki'.includes(c))) {
    const k = GLYPH_ART[ch];
    cover(k);
    const inNew = NEW_ROOM_PIECES.includes(ch);
    push({ id: `piece:${ch}`, cat: 'pieces', label: g.name, sub: `Room piece · ${paintKeyText(ch, '', { ownFoes })}${inNew ? '' : ' · game rooms only'}`, blurb: BLURBS[ch] || '', art: art(has(k) ? k : null),
      stats: [['Glyph', ch], ['In your rooms', inNew ? 'yes' : 'no: it needs links set up by hand']], usedIn: roomsWithGlyph(M, ch),
      actions: [place(ch, 'it')], words: `${g.name} piece special ${ch}` });
  }

  // Your drawings.
  for (const [n, s] of Object.entries(D.sprites).sort(([a], [b]) => a.localeCompare(b))) {
    if (!s) continue;
    const f = s.frames && s.frames[0], sz = f && f.length ? `${f[0].length} x ${f.length}` : '';
    const usedBy = [
      ...Object.entries(D.foes).filter(([, x]) => x && x.sprite === n).map(([gl, x]) => `${x.boss ? 'Boss' : 'Enemy'} ${gl}: ${x.name || ''}`.trim()),
      ...Object.entries(D.blocks).filter(([, b]) => b && b.art === n).map(([b]) => `Block ${b}`),
      ...Object.entries(D.reskins).filter(([, a]) => a === n).map(([k]) => `Replaces ${k} in the game`),
    ];
    push({ id: `drawing:${n}`, cat: 'drawings', mine: true, label: n, sub: [s.kind, sz, s.frames && s.frames.length > 1 ? `${s.frames.length} frames` : ''].filter(Boolean).join(' · '),
      blurb: usedBy.length ? `Used: ${usedBy.join('; ')}.` : 'Not used anywhere yet: make it an enemy, a block, or put it on a room\'s art layers.',
      art: art(n, 'mine'), stats: [['Size', sz], ['Frames', (s.frames || []).length], ...(s.kind ? [['Kind', s.kind]] : [])],
      usedIn: roomsShowingDrawing(D, n), usedBy,
      actions: [act('open', 'Open in Art', 'image', 'art', `sprite=${encodeURIComponent(n)}`, 'Draw on it.')], words: `${n} ${s.kind || ''} drawing mine yours` });
  }

  // Everything else the game draws.
  for (const k of Object.keys(game).sort()) {
    if (covered.has(k)) continue;
    push({ id: `art:${k}`, cat: 'art', label: humanSpriteName(k), sub: `${artGroup(k)} · ${size(k)} · ${k}`, blurb: 'Part of the game\'s art. Redraw it and yours shows wherever the game draws it.',
      art: art(redrawnAs(k) || k, redrawnAs(k) ? 'mine' : 'game'), stats: [['Size', size(k)], ['Frames', (game[k].frames || []).length], ...redrawnStat(k)],
      actions: [redraw(k), copyArt(k)], words: `${k} ${artGroup(k)}` });
  }
  return out;
}
export function artGroup(k) {
  const p = String(k).split('_')[0];
  return { fx: 'Effect', proj: 'Shot', icon: 'Icon', ch: 'Tile or prop', boss: 'Old boss art', en: 'Old enemy art', enemy: 'Old enemy art', obj: 'Object', tile: 'Tile', wk: 'Works art', player: 'Hero' }[p] || 'Art';
}

// --- searching and counting -------------------------------------------------------------------------
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[_\-·.,:;/()]+/g, ' ').replace(/\s+/g, ' ').trim();
// Entries in a category ('all' for every one), whose name, line or words hold every word typed.
// `only`: 'mine' (what you made or redrew), 'game' (the game's own), anything else: both.
export function filterCatalog(entries, { cat = 'all', query = '', only = 'all' } = {}) {
  const words = norm(query).split(' ').filter(Boolean);
  return entries.filter(e => (cat === 'all' || e.cat === cat)
    && (only === 'mine' ? e.mine || (e.art && e.art.from === 'mine') : only === 'game' ? !e.mine : true)
    && words.every(w => norm(`${e.label} ${e.sub} ${e.words} ${e.id}`).includes(w)));
}
export function countByCategory(entries) {
  const out = { all: entries.length };
  for (const c of CATEGORIES) out[c.id] = 0;
  for (const e of entries) out[e.cat] = (out[e.cat] || 0) + 1;
  return out;
}
