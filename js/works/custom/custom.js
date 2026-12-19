// The developer editors' additions (editor/rooms/, editor/art/), read by the game and the
// map author tool. Data lives in ./custom-data.js; with it empty, the game is exactly as shipped.
//
//   rooms     { [id]: { name, rects: [[x, y, w, h]] (world cells), map: [rows], params?, entries?,
//               cond?, like?, music?, ambience?, world?, start?, worldName?, foeParams? } }   new rooms. id = district
//               `foeParams`: per-placement tunings for your own foes (ENT-7): { [glyph]: [{hp?, speed?,
//               damage?}] } with one entry per placement of that glyph in reading order; the Room editor
//               keeps it synced to the map on every commit, and erasing a foe clears its slots.
//               letter + number (A9, B12, C10...). `like`: the shipped room whose ambience the new room
//               borrows (default per district). `music` / `ambience`: the room's own sound, overriding
//               the district's music and the borrowed ambience (./room-sound.js lists the choices;
//               missing = as before).
//               `world`: the separate map the room belongs to (the Room editor's "New map"); without
//               it the room is part of The Unending Works. Each separate map has one room with
//               `start: true` (the player wakes there, sword only) carrying the map's `worldName`.
//               Separate maps have their own grid and their own save: they never touch the Works.
//               `boss`: one of the game's bosses (GAME_BOSSES) fights in the room, as in its own room:
//               the G tiles close while it runs, it hangs at the K anchor, and a gun in the room
//               appears when it is beaten. Its win is kept per room (bossFlag in ./rooms.js), so it
//               never counts as beating the original, and a Registrar here does not end the game.
//               `traps`: trap machines of your own (./traps.js), in room tiles and exactly the shipped
//               shape: [{ kind: 'metronome', c, r, row, bands: [[c0, c1], ...] } |
//               { kind: 'lantern', c, r, panes: { c0, c1, r, w } } | { kind: 'bell', c, r }].
//               The Room editor's Traps settings write these; without them a new room has none.
//   overrides { [id]: { map: [rows], params?, foeParams? } }   a shipped room repainted in the editor (same size);
//               `foeParams` as on rooms above (per-placement tunings, reading order).
//   doors     [[a, b, { cell?, off?, size?, orient? }]]  extra doors (at least one room is new); orient 'V'|'H' picks the shared wall when both kinds exist; the author
//               tool carves them like the shipped ones (tools/works/author-works.mjs).
//   foes      { [glyph]: { name, base, hp, sprite, air } }   new enemy types; glyph is one of
//               FOE_GLYPH_POOL (the digits 1-9 first, then spare letters like C, D, E: ENT-4).
//               base is a proven behaviour (crawler, sentry, pod, charger, drifter, bulwark).
//               Optional speed (0.5-2, a multiplier) and damage (1-3, touch and shot damage);
//               missing means exactly the base behaviour.
//   foes also: size (1-4: drawn and hit box scale), tier ('enemy' | 'mini' | 'boss'; the legacy
//               boss:true means 'boss', and mini/boss also write boss:true so older copies still
//               show the name plate and health bar; never returns once beaten), and for a mini-boss
//               an optional reward ('vessel': a heart piece appears where it falls).
//               Health caps by tier (ENT-1): enemy 99, mini/boss 999 — editors, gate and runtime
//               all read foeHpCap, so what is saved is what is played.
//   foes boss also: fight { phases: [{ from: 0-1 (health fraction the phase starts at), moves:
//               [{ move, n?, wait? }] }] } — the Boss editor's attack timeline, 1-3 phases of at
//               most 12 moves each; move ids and numbers are in ./boss-moves.js, run by
//               ./boss-fight.js. Without it a boss behaves like its base, as before.
//   sprites   { [name]: { palette: { ch: '#rrggbb' | null }, frames: [[rows]], fps?, facesLeft?, kind? } }
//               pixel art in the js/sprites*.js format (any size up to 512 x 512). kind is only a label.
//   scenery   { [roomId]: { hideSky?, hideWall?, sky?: [top, bottom], likeWall?, likeWallFit?, items: [item], tiles: { 'c,r': block } } }
//               presentation only; edgeShadows? toggles wall edge shading. likeWall is a room id whose
//               painted back wall this room borrows by reference, fitted by likeWallFit (stretch by
//               default). item: { art? | effect, tint?, layer: 'sky' | 'back' | 'front', x, y, scale?, flip?, depth?,
//               alpha?, repeat?, fps? }. Effects are known Astra library keys; tint is optional #rrggbb.
//               On screen an item sits at (x - cam.x * depth, y - cam.y * depth):
//               depth 0 stays put on the screen (a moon), 0.2 is far away, 1 moves with the room, above 1
//               is close foreground. repeat: tile it sideways every `repeat` pixels.
//   blocks    { [name]: { art, base } }   a drawn 16 x 16 block painted over tiles whose live glyph is
//               `base` (# solid, = plank, X cracked, Y reinforced, ^ v < > spikes, ~ slag, . decoration).
//   reskins   { [target]: art }   your drawing in place of a game sprite (an ART key such as
//               weapon_pistol or wk_pickup) or of an enemy kind (wk_salvager ... wk_crier).
import DATA from '../custom-data.js';

export const CUSTOM = {
  version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
  ...(DATA || {}),
};
// The game's own bosses (js/works/bosses/*.js) a new room may hold (rooms[id].boss): the three
// story bosses, then the four optional mini bosses (the vessel fights: the Weighmaster, the
// Stitch Matron, the Cog Abbess and the Scrivener). Every one of them reads its arena the same
// way (the K anchor and the floor, boss-counterweight.js arenaOf), so any of them can fight in
// a room of your own exactly as in its own hall.
// The Vesper Regent has no hall of its own yet (the 1v1 menu's arena): a room of yours can be one.
// Every boss js/works/bosses/index.js registers must be here (tests/works/bosses/registry-cards.test.mjs).
export const GAME_BOSSES = ['counterweight', 'registrar', 'clerk', 'weighmaster', 'matron', 'abbess', 'scrivener', 'vesper'];
export const FOE_BASES = ['crawler', 'sentry', 'pod', 'charger', 'drifter', 'bulwark'];
export const AIR_BASES = new Set(['sentry', 'pod', 'drifter']);
// Editor-foe glyphs (ENT-4): the digits 1-9 first (existing work keeps working, and keys 1-9 still
// quickly pick the first nine), then the capital letters no shipped room or tile uses (lower-case is
// all taken by the game's own foes and pieces). One character each, case-sensitive, like every map
// glyph. The author gate (tools/works/custom-apply.mjs) allows exactly the defined foes' glyphs.
export const FOE_GLYPH_POOL = '123456789CDEIJNOQTUVWZ';
export const FOE_GLYPHS = FOE_GLYPH_POOL;
// Tiers (ENT-8): an enemy has no bar; a mini-boss gets the bar and may keep a reward; a boss gets
// the bar and runs its fight plan. Legacy boss:true reads as 'boss' (and writes back as boss:true
// beside tier, so an older copy of the game still shows its bar).
export const FOE_TIERS = ['enemy', 'mini', 'boss'];
export const foeTier = f => {
  const t = FOE_TIERS.includes(f && f.tier) ? f.tier : null;
  if (t && f.boss !== undefined) {
    // A stale pair (a patch that flipped only the legacy boolean) follows the boolean: boss:false
    // means plain enemy, boss:true with tier enemy means boss. UI patches always write both in step.
    if ((t !== 'enemy') !== !!f.boss) return f.boss ? 'boss' : 'enemy';
    return t;
  }
  if (t) return t;
  return f && f.boss ? 'boss' : 'enemy';
};
// The one health cap (ENT-1): the same number in the editors, the author gate and the game.
export const foeHpCap = f => (foeTier(f) === 'enemy' ? 99 : 999);
// A mini-boss's optional reward: only a vessel (a heart piece where it falls) exists today.
export const foeReward = f => (foeTier(f) === 'mini' && f && f.reward === 'vessel' ? 'vessel' : null);
export const BASE_SOUND = { crawler: 'salvager', sentry: 'eye', pod: 'carrier', charger: 'piston', drifter: 'tracker', bulwark: 'choir' };
export const LIKE = { A: 'A2', B: 'B2', C: 'C5' };

// Separate maps. 'main' is The Unending Works; a map id is lower-case letters, digits and dashes.
export const MAIN_WORLD = 'main';
export const WORLD_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
// A section with the wrong type (hand-edited data) reads as empty here instead of crashing
// the game at import; the author tool names the bad section when the editors save.
const asObject = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const roomWorld = r => (r && typeof r.world === 'string' && WORLD_RE.test(r.world) && r.world !== MAIN_WORLD ? r.world : MAIN_WORLD);
export const worldOf = id => roomWorld(asObject(CUSTOM.rooms)[id]);
// The separate maps: [{ id, name, start }], one per start room, in id order.
export function customWorlds() {
  const out = new Map();
  for (const id of customRoomIds().sort()) {
    const r = asObject(CUSTOM.rooms)[id], w = roomWorld(r);
    if (w === MAIN_WORLD || r.start !== true || out.has(w)) continue;
    out.set(w, { id: w, name: typeof r.worldName === 'string' && r.worldName.trim() ? r.worldName.trim().slice(0, 40) : w, start: id });
  }
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export const customKind = glyph => `wk_custom${glyph}`;
// Optional custom-foe speed (multiplier) and damage; the author's checks keep them in range, and
// anything missing or unusable means exactly the base behaviour.
export const foeSpeed = f => { const s = Number(f && f.speed); return Number.isFinite(s) ? Math.max(0.5, Math.min(2, s)) : 1; };
export const foeDamage = f => { const d = Math.round(Number(f && f.damage)); return Number.isFinite(d) ? Math.max(1, Math.min(3, d)) : 1; };
export const customFoes = () => Object.entries(asObject(CUSTOM.foes))
  .filter(([g, f]) => FOE_GLYPH_POOL.includes(g) && g.length === 1 && f && typeof f === 'object' && FOE_BASES.includes(f.base))
  .map(([glyph, f]) => ({ glyph, kind: customKind(glyph), ...f, air: f.air ?? AIR_BASES.has(f.base) }));
// The one foe descriptor contract (ADR-1, ENT-9/ENT-13): every foe, shipped or editor-made,
// materializes the same shape for the room brushes, the Library, search, the Bestiary, Show-me
// and the author gate. Editor-made foes are built here; shipped foes are built by the same shape
// in editor/shared/foe-core.js (gameFoeDescriptor) from the game's own tables.
export function customFoeDescriptor(f) {
  const tier = foeTier(f);
  return {
    id: `custom:${f.glyph}`, glyph: f.glyph, name: f.name || (tier === 'enemy' ? 'Enemy' : 'Boss'),
    tier, source: 'custom', behaviour: f.base, sprite: { drawing: typeof f.sprite === 'string' && f.sprite ? f.sprite : null },
    hp: Math.max(1, Math.min(foeHpCap(f), Math.round(f.hp) || 3)),
    hpDormant: ((Math.round(f.hpDormant) || Math.round(f.hp) || 0) > foeHpCap(f) ? Math.min(999, Math.round(f.hpDormant) || Math.round(f.hp)) : null), speed: foeSpeed(f), damage: foeDamage(f),
    size: Math.max(1, Math.min(4, Math.round(f.size) || 1)), air: f.air ?? AIR_BASES.has(f.base),
    fight: tier === 'boss' ? (f.fight || null) : null, reward: foeReward(f), ownBehaviour: false,
    sound: BASE_SOUND[f.base] || 'salvager', blurb: '',
  };
}
export const customRoomIds = () => Object.keys(asObject(CUSTOM.rooms)).filter(id => /^[ABC][0-9]{1,2}$/.test(id));
export const likeOf = id => (asObject(CUSTOM.rooms)[id] && asObject(CUSTOM.rooms)[id].like) || LIKE[id[0]] || 'A2';

// '#rgb', '#rgba', '#rrggbb' or '#rrggbbaa' as [r, g, b, a] (0-255); null for transparent, and
// null for anything else: a 7- or 9-digit typo or a non-hex digit is not a colour (SPRITE-7).
function rgba(col) {
  if (typeof col !== 'string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(col)) return null;
  let x = col.slice(1);
  if (x.length === 3 || x.length === 4) x = [...x].map(c => c + c).join('');
  return [0, 2, 4, 6].map(i => parseInt(x.slice(i, i + 2) || 'ff', 16));
}

export const BLOCK_BASES = ['#', '=', 'X', 'Y', '^', 'v', '<', '>', '~', '.'];

// A sprite frame (rows of palette characters) as a canvas, `scale` times bigger (whole pixels); null
// outside a browser.
export function spriteCanvas(sprite, frame = 0, scale = 1) {
  if (!sprite || typeof document === 'undefined') return null;
  const rows = sprite.frames[frame] || sprite.frames[0];
  // A zero-width (or non-text) first row would make createImageData throw (E3-3): no picture.
  if (!rows || !rows.length || typeof rows[0] !== 'string' || !rows[0].length) return null;
  const c = document.createElement('canvas');
  const w = c.width = rows[0].length, h = c.height = rows.length;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  if (!img || !img.data) return null; // a context with no ImageData (a stub): no picture, never a crash while drawing
  const px = img.data, lut = {};
  for (const [ch, col] of Object.entries(sprite.palette || {})) lut[ch] = rgba(col);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = lut[rows[y][x]];
    if (v) px.set(v, (y * w + x) * 4);
  }
  g.putImageData(img, 0, 0);
  if (scale === 1) return c;
  const big = document.createElement('canvas');
  big.width = c.width * scale; big.height = c.height * scale;
  const bg = big.getContext('2d');
  bg.imageSmoothingEnabled = false;
  bg.drawImage(c, 0, 0, big.width, big.height);
  return big;
}
