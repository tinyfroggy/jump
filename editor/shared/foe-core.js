// JUMP Studio: the one foe contract (ADR-1, ENT-9). The Enemy editor, the Boss editor and the
// Art editor's foe dialog all read and write the same `foes` section through this module, so the
// health cap, the delete guard, renumbering and the save shape can never drift apart again
// (ENT-1/2/3 were each a different editor encoding the rule differently).
//
// The runtime twin lives in js/works/custom/custom.js (foeTier, foeHpCap, foeReward,
// FOE_GLYPH_POOL, customFoeDescriptor) and is imported here, never copied: what an editor saves
// is what the game plays. Pure data helpers: no DOM, so tests import it.
//
// A saved foe: { name, base, hp, sprite?, air, size, tier?, boss?, reward?, speed?, damage?,
// fight? }. tier enemy writes neither tier nor boss (the old plain shape); mini writes
// { tier:'mini', boss:true } and boss writes { tier:'boss', boss:true } — boss:true is kept for
// older copies of the game, which show the health bar from it. A fight plan is kept (dormant)
// whatever the tier is (ENT-2): the runtime only runs it for tier boss, the gate only checks its
// shape, and only an explicit "remove fight" in the Boss editor deletes it.
import { FOE_BASES, AIR_BASES, FOE_GLYPH_POOL, FOE_TIERS, foeTier, foeHpCap, foeReward, foeSpeed, foeDamage, BASE_SOUND } from '../../js/works/custom/custom.js';

export { FOE_BASES, AIR_BASES, FOE_GLYPH_POOL, FOE_TIERS, foeTier, foeHpCap, foeReward, BASE_SOUND };
export const isFoeGlyph = g => typeof g === 'string' && g.length === 1 && FOE_GLYPH_POOL.includes(g);
export const BASES = FOE_BASES;
const isAirBase = base => AIR_BASES.has(base);
const clone = o => JSON.parse(JSON.stringify(o));

// The clamp* ranges are the author gate's ranges, with health capped by tier (ENT-1): an enemy
// keeps 1-99 in the editor, the gate and the game alike (the old runtime silently played 99 for a
// 500-health enemy the editor had happily saved). Speed keeps any precision in 0.5-2, because
// normalizeFoe runs on every commit and a narrower clamp rewrote imported foes (E6-11).
export const clampSpeed = v => { const s = Number(v); return Number.isFinite(s) ? Math.max(0.5, Math.min(2, s)) : 1; };
export const clampDamage = v => { const d = Math.round(Number(v)); return Number.isFinite(d) ? Math.max(1, Math.min(3, d)) : 1; };
export const clampHealth = (v, tierOrFoe) => {
  const cap = foeHpCap(typeof tierOrFoe === 'string' ? { tier: tierOrFoe } : (tierOrFoe || {}));
  // A foe without a tier argument keeps the plain-enemy default cap, as the game does.
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(1, Math.min(cap, n)) : 3;
};
export const clampSize = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(1, Math.min(4, n)) : 1; };
// The next free glyph (ENT-4): digits first (existing work and the 1-9 keys keep working), then
// the spare capitals. Null only when every glyph in the pool is in use. nextFreeDigit is the old
// name, kept for existing callers and tests.
export const nextFreeGlyph = foes => FOE_GLYPH_POOL.split('').find(g => !(foes || {})[g]) || null;
export const nextFreeDigit = nextFreeGlyph;
export const freeGlyphs = foes => FOE_GLYPH_POOL.split('').filter(g => !(foes || {})[g]);

// One foe as an editor form shows it: every field filled, tier and the legacy boss boolean in
// step, health already capped for its tier, and any fight plan carried through (dormant or not).
export function normalizeFoe(raw) {
  const f = raw || {}, base = BASES.includes(f.base) ? f.base : 'crawler';
  const tier = foeTier(f);
  const out = {
    name: String(f.name || 'Enemy'), base, tier, boss: tier !== 'enemy',
    hp: clampHealth(f.hp, tier),
    sprite: typeof f.sprite === 'string' ? f.sprite : '', air: f.air ?? isAirBase(base),
    size: clampSize(f.size), speed: clampSpeed(f.speed), damage: clampDamage(f.damage),
  };
  const reward = foeReward(f);
  if (reward) out.reward = reward;
  if (f.fight && typeof f.fight === 'object') out.fight = clone(f.fight);
  return out;
}
// What gets stored for one foe: the old entry's other fields are kept, defaults are left out so
// older plain foes read exactly as before. The fight plan is NEVER dropped here (ENT-2): it rides
// along dormant on an enemy/mini-boss and wakes again if the tier becomes boss.
export function foeToSave(old, f) {
  const n = normalizeFoe(f), out = { ...(old || {}) };
  out.name = n.name.trim() || 'Enemy';
  out.base = n.base;
  out.hp = n.hp;
  if (n.sprite) out.sprite = n.sprite; else delete out.sprite;
  out.air = n.air;
  out.size = n.size;
  if (n.tier === 'enemy') { delete out.boss; delete out.tier; delete out.reward; }
  else { out.boss = true; out.tier = n.tier; if (n.reward) out.reward = n.reward; else delete out.reward; }
  if (n.speed === 1) delete out.speed; else out.speed = n.speed;
  if (n.damage === 1) delete out.damage; else out.damage = n.damage;
  const fight = n.fight || (old && old.fight) || null;
  if (fight) out.fight = clone(fight); else delete out.fight;
  return out;
}
// The shape the Art editor's foe dialog saves (ENT-9: the same contract, its extra fields —
// speed/damage/fight — carried over the old foe exactly as foeToSave does).
export function buildArtFoe(keep, fields) {
  return foeToSave(keep || {}, { ...(keep || {}), ...(fields || {}) });
}
// A deep copy of an existing foe under a fresh glyph (ENT-8 "Duplicate"): same drawing, fight
// plan deep-cloned, name marked as the copy. Returns { glyph, foe } or null when no glyph is free.
export function duplicateFoe(foes, glyph) {
  const src = (foes || {})[glyph];
  if (!src) return null;
  const to = nextFreeGlyph(foes);
  if (!to) return null;
  const n = normalizeFoe(src);
  const foe = foeToSave({}, { ...n, name: `${src.name || n.name} copy` });
  return { glyph: to, foe };
}

// Rooms (new rooms, repainted shipped rooms, and the shipped maps) whose map places this glyph.
export function allMaps(data, shipped) {
  const out = { ...(shipped || {}) };
  for (const [id, r] of Object.entries((data && data.rooms) || {})) if (r && r.map) out[id] = r.map;
  for (const [id, o] of Object.entries((data && data.overrides) || {})) if (o && o.map) out[id] = o.map;
  return out;
}
export function roomsUsingGlyph(maps, glyph) {
  return Object.entries(maps || {})
    .filter(([, rows]) => Array.isArray(rows) && rows.some(r => String(r).includes(glyph)))
    .map(([id]) => id).sort();
}
// The placed-rooms guard (ENT-3), shared by every foe editor: deleting or renumbering a foe whose
// glyph is painted in a room would leave that glyph with no definition, and the author gate then
// refuses EVERY save ("unknown tile") until someone hunts the digit through their rooms.
export function foePlacement(data, glyph, shipped) {
  return roomsUsingGlyph(allMaps(data, shipped), glyph);
}
export function canDeleteFoe(data, glyph, shipped) {
  const where = foePlacement(data, glyph, shipped);
  return { ok: !where.length, where };
}
// The only destructive path (ENT-3): erase this glyph from every room that places it (new rooms
// and repaints here; a shipped room gains a repaint with the glyph erased, which is exactly what
// painting over it in the Room editor would save), then delete the definition. Returns the rooms
// it touched. Mutates `data`.
export function eraseFoeFromRooms(data, glyph, shipped) {
  const where = foePlacement(data, glyph, shipped);
  const blank = rows => (rows || []).map(r => String(r).split(glyph).join('.'));
  for (const id of where) {
    if (data.rooms && data.rooms[id] && Array.isArray(data.rooms[id].map)) data.rooms[id].map = blank(data.rooms[id].map);
    else if (data.overrides && data.overrides[id] && Array.isArray(data.overrides[id].map)) data.overrides[id].map = blank(data.overrides[id].map);
    else if (shipped && shipped[id]) {
      data.overrides = data.overrides || {};
      data.overrides[id] = { ...(data.overrides[id] || {}), map: blank(shipped[id]) };
    }
  }
  return where;
}
export function deleteFoeWithErase(data, glyph, shipped) {
  const where = eraseFoeFromRooms(data, glyph, shipped);
  if (data.foes) delete data.foes[glyph];
  return where;
}

// --- descriptors (ADR-1) ------------------------------------------------------------------------
// One descriptor shape for shipped and editor-made foes alike:
// { id, glyph, name, tier, source, behaviour, sprite, hp, speed, damage, size, air, fight?,
//   reward?, sound, blurb }. gameFoeDescriptor builds the shipped half from editor/shared/
// game-things.js tables; customFoeDescriptor (custom.js) builds the editor-made half; both feed
// the Room brushes, the Library, search and Show-me, so a foe added in any editor appears
// everywhere with no per-foe registration (a test pins this contract).
export function gameFoeDescriptor(glyph, g) {
  return {
    id: `game:${glyph}`, glyph, name: g.name, tier: 'enemy', source: 'code', behaviour: g.base,
    sprite: { drawing: null, reskinTarget: g.sprite },
    hp: g.hp, speed: 1, damage: 1, size: 1, air: !!g.air, fight: null, reward: null,
    sound: BASE_SOUND[g.base] || 'salvager', blurb: g.blurb || '', ownBehaviour: !!g.own,
  };
}
export function allFoeDescriptors(data, gameEnemies) {
  const out = [];
  for (const [glyph, g] of Object.entries(gameEnemies || {})) out.push(gameFoeDescriptor(glyph, g));
  for (const [glyph, f] of Object.entries((data && data.foes) || {})) {
    if (!f || typeof f !== 'object') continue;
    const base = BASES.includes(f.base) ? f.base : 'crawler';
    const tier = foeTier(f);
    out.push({
      id: `custom:${glyph}`, glyph, name: String(f.name || (tier === 'enemy' ? 'Enemy' : 'Boss')),
      tier, source: 'custom', behaviour: base,
      sprite: { drawing: typeof f.sprite === 'string' && f.sprite ? f.sprite : null },
      hp: clampHealth(f.hp, tier), speed: foeSpeed(f), damage: foeDamage(f),
      size: clampSize(f.size), air: f.air ?? isAirBase(base),
      fight: tier === 'boss' && f.fight ? clone(f.fight) : null, reward: foeReward(f), ownBehaviour: false,
      sound: BASE_SOUND[base] || 'salvager', blurb: '',
    });
  }
  return out;
}
// Plain tier words for labels and tooltips.
export const TIER_LABEL = { enemy: 'Enemy', mini: 'Mini-boss', boss: 'Boss' };
export const tierLabel = f => TIER_LABEL[foeTier(f)] || 'Enemy';
export const hasBar = f => foeTier(f) !== 'enemy';
