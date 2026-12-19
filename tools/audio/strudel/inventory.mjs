// The game's audio inventory: every sound the game can ask for, where it is used, and who makes it.
// It is the contract between the game and the Strudel sources (audio/strudel/):
//
//   node tools/audio/strudel/inventory.mjs            print the coverage report (exit 1 if a gap)
//   node tools/audio/strudel/inventory.mjs --md       rewrite audio/strudel/INVENTORY.md
//   node tools/audio/strudel/inventory.mjs --json     the inventory as JSON
//
// Sources of truth: the effect names (js/works/audio/sfx.js SFX, which the router and observer
// play), the rooms with ambience (js/works/audio/ambience.js ROOMS: a bed each, plus spot kinds),
// and the music cues (js/works/audio/score.js CUES). tests/works/audio/strudel-pack.test.mjs checks
// that the generated pack (js/works/audio/pack.js) covers all of it.
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SFX, BOSS_OWN, FOE_FAMILIES } from '../../../js/works/audio/sfx.js';
import { ROOMS } from '../../../js/works/audio/ambience.js';
import { CUES } from '../../../js/works/audio/score.js';
import { MUSIC_TRACKS, AMBIENCE_BEDS } from '../../../js/works/world/room-sound.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// Where each effect is heard (the dashboard and the PR's coverage report show this).
const USED = {
  step_sheet: 'Footstep on Intake sheet metal (District A floors)', step_iron: 'Footstep on Vertebrae cast iron (District B)',
  step_folio: 'Footstep on Registry folio over stone (District C)', step_grate: 'Footstep on a one-way plank grate',
  step_crumble: 'Footstep on a crumbling block', jump: 'Jump from the ground', airjump: 'Double jump in the air',
  walljump: 'Jump off a wall', land_soft: 'Landing from a short fall', land_hard: 'Landing from a long fall',
  slide: 'Wall slide (loop while sliding)', sword_swing: 'Sword swing (every slash, combo steps)',
  sword_hit: 'Sword connects with a foe or a straw target', pogo: 'Downward sword bounce (pogo) off a foe or spike',
  deflect: 'A blocked hit or a parried shot; plate deflects', hurt: 'The player takes damage', hazard: 'The player touches spikes or a hazard',
  death: 'The player dies', respawn: 'The player respawns at the last rest', pistol: 'Pistol shot', machinegun: 'Machine gun shot (rapid)',
  rpg_fire: 'Rocket launcher fires', blast: 'Rocket explosion / generic blast', sniper: 'Sniper shot', dry: 'Weapon out of ammo / not allowed',
  swap: 'Weapon swap', type: 'Dialogue text typing tick', equip_fail: 'Cannot equip here', hook_fire: 'Grappling hook fires',
  hook_latch: 'Hook latches onto an anchor', hook_arrive: 'Player arrives at the hook point', hook_grab: 'Hook grabs a foe or item',
  hook_spent: 'Hook cannot fire (spent)', foe_shot_hit: 'A shot hits a foe without a voice of its own',
  pickup: 'Item pickup', module: 'Module (upgrade) pickup', rest: 'Resting at a rest point (save + heal)', lever: 'Pull a lever',
  lever_dry: 'Lever that will not move', shutter: 'A shutter opens (banner)', ladder: 'A ladder drops (banner)', lift: 'A lift runs',
  lift_locked: 'A locked lift', hatch: 'A hatch travel', crumble_crack: 'A crumbling floor cracks', crumble_fall: 'A crumbling floor falls away',
  crumble_return: 'A crumbled floor returns', wall_break: 'A breakable wall shatters', secret: 'A secret found (with the discovery sting)',
  gate_close: 'Arena gates close (a fight starts)', gate_open: 'Arena gates open (a fight is won)', door: 'Passing through a door',
  travel: 'Travelling between rooms', lore: 'Reading a lore page', blip: 'Dialogue voice blip (speaker voices)', banner: 'Area / event banner',
  map_open: 'Map opens', map_close: 'Map closes', menu_move: 'Menu cursor move', menu_select: 'Menu confirm', menu_back: 'Menu back',
  pause: 'Pause the game', unpause: 'Resume the game', save: 'Game saved', heal: 'Health restored',
  boss_burst: 'A boss hit burst (shared by bosses without their own burst)',
};
const FOE_NAME = {
  salvager: 'Salvager', eye: 'Watching Eye', carrier: 'Carrier', piston: 'Piston', tracker: 'Tracker', choir: 'Choir', hanged: 'Hanged',
  flayer: 'Flayer', crier: 'Crier', cantor: 'Cantor', veil: 'Veil Saint', hound: 'Bell Hound', mimic: 'Ossuary Mimic', crucible: 'Crucible',
  revenant: 'Revenant', oculist: 'Oculist', spindle: 'Spindle', reaver: 'Reaver', moth: 'Moth (Nautilus)', lantern: 'Lantern', kiln: 'Kiln', censer: 'Censer',
};
const BOSS_NAME = { cw: 'The Counterweight', reg: 'The Registrar', clerk: 'The Clerk', weigh: 'The Weighmaster', matron: 'The Matron', abbess: 'The Abbess', vesper: 'The Vesper Regent', scriv: 'The Scrivener' };
const BOSS_ROOM = { cw: 'B6 Counterweight Pit', reg: 'C8 Registrar Hall', clerk: 'C9 Clerk\'s Office', weigh: 'A13 Weighing Hall', matron: 'B13 Mending Loft', abbess: 'C13 Bell Chapel', vesper: 'editor arenas (1v1)', scriv: 'B15 Scriptorium' };
const ACT = {
  idle: 'idle / movement near the player', hurt: 'takes a hit', death: 'dies', tele: 'attack windup (telegraph)', fire: 'fires / launches its attack',
  guard: 'blocks a hit', launch: 'launches the player (bounce)', charge: 'charges', stun: 'stunned', slash: 'melee slash',
  wake: 'wakes (fight starts)', sweep: 'sweep attack', rivet: 'rivet shot', lock: 'locks the weight', fall: 'the weight falls', crush: 'crush / slam impact',
  rise: 'the weight rises', clang: 'a blocked hit on armour', phase: 'phase change', die: 'defeated', curtain: 'curtain of falling shots',
  scan: 'scan beam', face: 'face shot', tier: 'tier crush', open: 'the record opens', burst: 'a hit burst',
};

export const GROUPS = {
  player: n => /^(step_|jump|airjump|walljump|land_|slide|sword_|pogo|deflect|hurt|hazard|death|respawn|heal|hook_)/.test(n),
  weapons: n => /^(pistol|machinegun|rpg_fire|blast|sniper|dry|swap)$/.test(n),
  ui: n => (SFX[n].bus === 'ui') && !GROUPS.weapons(n),
  world: n => /^(pickup|module|rest|lever|lever_dry|shutter|ladder|lift|lift_locked|hatch|crumble_|wall_break|secret|gate_|door|travel)/.test(n),
  bosses: n => /^(cw|reg|boss|clerk|weigh|matron|abbess|vesper|scriv)_/.test(n),
  foes: () => true,
};
export function groupOf(n) {
  for (const [g, f] of Object.entries(GROUPS)) if (f(n)) return g;
  return 'foes';
}
export function usedOf(n) {
  if (USED[n]) return USED[n];
  const m = /^([a-z]+)_([a-z]+)$/.exec(n);
  if (m && BOSS_NAME[m[1]]) return `${BOSS_NAME[m[1]]} (${BOSS_ROOM[m[1]]}): ${ACT[m[2]] || m[2]}`;
  if (m && FOE_NAME[m[1]]) return `${FOE_NAME[m[1]]}: ${ACT[m[2]] || m[2]}`;
  return n;
}

export function inventory() {
  const sfx = Object.entries(SFX).map(([id, s]) => ({
    id, group: groupOf(id), used: usedOf(id), g: s.g, variants: s.n || 1, loop: !!s.loop, shaped: !!s.shaped, bus: s.bus || 'fx', from: s.from || null,
  }));
  const spotKinds = {};
  for (const [room, def] of Object.entries(ROOMS)) for (const sp of def.spots) (spotKinds[sp[0]] ||= []).push(room);
  const spot = Object.entries(spotKinds).map(([id, rooms]) => ({ id, rooms: [...new Set(rooms)], used: `Ambient one-shot in ${[...new Set(rooms)].join(', ')}` }));
  const shipped = new Set(AMBIENCE_BEDS.map(b => b.id));
  const bed = Object.entries(ROOMS).filter(([id]) => shipped.has(id)).map(([id, def]) => ({ id, district: def.d, note: def.note, used: `Room ${id} ${(AMBIENCE_BEDS.find(b => b.id === id) || {}).name || ''} (and editor rooms that borrow it)` }));
  const names = Object.fromEntries(MUSIC_TRACKS.map(t => [t.id, t.name]));
  const music = Object.entries(CUES).map(([id, c]) => ({ id, once: !!c.once, from: c.from || null, name: names[id] || id, used: CUE_USED[id] || names[id] || id }));
  return { sfx, spot, bed, music, foes: FOE_FAMILIES, bosses: Object.keys(BOSS_OWN) };
}
const CUE_USED = {
  title: 'Title screen and every menu home page', intake: 'District A (Intake) rooms', vertebrae: 'District B (Vertebrae) rooms', registry: 'District C (Registry) rooms',
  rest: 'At a rest point', training: 'Tutorial and Training (outside The Unending Works)', discovery: 'Sting: a pickup, a secret, a new mechanism', death: 'Sting: the player dies',
  return: 'Sting: the player returns from death', ending0: 'Ending: letting go', ending1: 'Ending: keeping the record',
  cw1: 'The Counterweight, phase 1 (B6)', cw2: 'The Counterweight, phase 2', reg1: 'The Registrar, phase 1 (C8)', reg2: 'The Registrar, phase 2', reg3: 'The Registrar, phase 3',
  clerk1: 'The Clerk, phase 1 (C9)', clerk2: 'The Clerk, phase 2', weigh1: 'The Weighmaster, phase 1 (A13)', weigh2: 'The Weighmaster, phase 2',
  matron1: 'The Matron, phase 1 (B13)', matron2: 'The Matron, phase 2', abbess1: 'The Abbess, phase 1 (C13)', abbess2: 'The Abbess, phase 2',
  vesper1: 'The Vesper Regent, phase 1 Silk', vesper2: 'The Vesper Regent, phase 2 Glass', vesper3: 'The Vesper Regent, phase 3 Coronation',
  scriv1: 'The Scrivener, phase 1 (B15)', scriv2: 'The Scrivener, phase 2',
};

// Which inventory entries the Strudel sources cover (by kind:id).
export async function coverage() {
  const { loadSources } = await import('./render.mjs');
  const { assets } = await loadSources();
  const have = new Set(assets.map(a => `${a.kind}:${a.id}`));
  const inv = inventory();
  const missing = [
    ...inv.sfx.filter(s => !have.has(`sfx:${s.id}`)).map(s => `sfx:${s.id}`),
    ...inv.spot.filter(s => !have.has(`spot:${s.id}`)).map(s => `spot:${s.id}`),
    ...inv.bed.filter(s => !have.has(`bed:${s.id}`)).map(s => `bed:${s.id}`),
    ...inv.music.filter(s => !have.has(`music:${s.id}`)).map(s => `music:${s.id}`),
  ];
  const known = new Set([...inv.sfx.map(s => `sfx:${s.id}`), ...inv.spot.map(s => `spot:${s.id}`), ...inv.bed.map(s => `bed:${s.id}`), ...inv.music.map(s => `music:${s.id}`)]);
  const extra = [...have].filter(k => !known.has(k));
  return { inv, missing, extra, total: known.size };
}

function markdown(inv) {
  const L = ['# JUMP audio inventory', '', 'Generated by `node tools/audio/strudel/inventory.mjs --md`. Every sound the game can ask for. Each one is made by a Strudel source in this folder (see README.md).', ''];
  L.push(`## Effects (${inv.sfx.length})`, '', '| id | group | where it is heard | level dB | variants | notes |', '|---|---|---|---|---|---|');
  for (const s of inv.sfx) L.push(`| \`${s.id}\` | ${s.group} | ${s.used} | ${s.g} | ${s.variants} | ${[s.loop ? 'seamless loop' : '', s.shaped ? 'telegraph: swells to the attack, ≥3 s' : '', s.bus === 'ui' ? 'interface' : '', s.from ? `new (was \`${s.from}\`)` : ''].filter(Boolean).join(', ')} |`);
  L.push('', `## Ambience beds (${inv.bed.length})`, '', '| room | district | character |', '|---|---|---|');
  for (const b of inv.bed) L.push(`| \`${b.id}\` | ${b.district} | ${b.note} |`);
  L.push('', `## Ambience spots (${inv.spot.length})`, '', '| kind | rooms |', '|---|---|');
  for (const s of inv.spot) L.push(`| \`${s.id}\` | ${s.rooms.join(', ')} |`);
  L.push('', `## Music (${inv.music.length})`, '', '| cue | kind | where it plays |', '|---|---|---|');
  for (const m of inv.music) L.push(`| \`${m.id}\` | ${m.once ? 'once (sting)' : 'loop'} | ${m.used} |`);
  return L.join('\n') + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2);
  if (a.includes('--json')) console.log(JSON.stringify(inventory(), null, 1));
  else if (a.includes('--md')) { writeFileSync(join(ROOT, 'audio/strudel/INVENTORY.md'), markdown(inventory())); console.log('wrote audio/strudel/INVENTORY.md'); }
  else {
    const c = await coverage();
    console.log(`audio inventory: ${c.total} entries, ${c.total - c.missing.length} covered by Strudel sources, ${c.missing.length} missing`);
    if (c.missing.length) console.log(`missing:\n  ${c.missing.join('\n  ')}`);
    if (c.extra.length) console.log(`sources for nothing in the game:\n  ${c.extra.join('\n  ')}`);
    if (c.missing.length || c.extra.length) process.exitCode = 1;
  }
}
