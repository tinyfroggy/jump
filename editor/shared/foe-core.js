// JUMP Studio: the one foe contract (ADR-1, ENT-9). The Enemy editor, the Boss editor and the
// Art editor's foe dialog all read and write the same `foes` section through this module, so the
// health cap, the delete guard, renumbering and the save shape can never drift apart again
// (ENT-1/2/3 were each a different editor encoding the rule differently).
//
// The runtime twin lives in js/works/custom/custom.js (foeTier, foeHpCap, foeReward,
// FOE_GLYPH_POOL, customFoeDescriptor) and is imported here, never copied: what an editor saves
// is what the game plays. Pure data helpers: no DOM, so tests import it.
//
// A saved foe: { name, base, hp, sprite?, air, size, tier?, boss?, reward?, hpDormant?, speed?,
// damage?, fight? }. tier enemy writes neither tier nor boss (the old plain shape); mini writes
// { tier:'mini', boss:true } and boss writes { tier:'boss', boss:true } — boss:true is kept for
// older copies of the game, which show the health bar from it.
// Dormant authored values (V1-entities-2): a fight plan (ENT-2), health above the current tier's
// cap (hpDormant), and a mini-boss reward are all KEPT when the tier changes, unused until the
// tier allows them again. Only the effective hp (capped by tier) is played and gated; an
// explicit health/reward edit replaces the authored value (and clears its dormant copy).
import { FOE_BASES, AIR_BASES, FOE_GLYPH_POOL, FOE_TIERS, foeTier, foeHpCap, foeReward, foeSpeed, foeDamage, BASE_SOUND } from '../../js/works/custom/custom.js';

export { FOE_BASES, AIR_BASES, FOE_GLYPH_POOL, FOE_TIERS, foeTier, foeHpCap, foeReward, BASE_SOUND };
export const isFoeGlyph = g => typeof g === 'string' && g.length === 1 && FOE_GLYPH_POOL.includes(g);
export const BASES = FOE_BASES;
export const isAirBase = base => AIR_BASES.has(base);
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

const roundOr = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : null; };
// One foe as an editor form shows it: every field filled, tier and the legacy boss boolean in
// step, hp the EFFECTIVE health for its tier (the authored value above the cap rides along as
// hpDormant), a vessel reward carried at any tier (dormant unless mini), fight carried through.
export function normalizeFoe(raw) {
  const f = raw || {}, base = BASES.includes(f.base) ? f.base : 'crawler';
  const tier = foeTier(f), cap = foeHpCap({ tier });
  const authored = Math.max(roundOr(f.hp) ?? 0, roundOr(f.hpDormant) ?? 0) || null;
  const out = {
    name: String(f.name || 'Enemy'), base, tier, boss: tier !== 'enemy',
    hp: clampHealth(authored ?? f.hp, tier),
    sprite: typeof f.sprite === 'string' ? f.sprite : '', air: f.air ?? isAirBase(base),
    size: clampSize(f.size), speed: clampSpeed(f.speed), damage: clampDamage(f.damage),
  };
  if (authored && authored > cap) out.hpDormant = Math.min(999, authored);
  if (f.reward === 'vessel' || foeReward(f)) out.reward = 'vessel';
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
  // Authored health (V1-entities-2): an explicit hp change in f replaces the authored value;
  // an unchanged hp (a tier/name edit) keeps the old authored value — above the new tier's cap
  // it saves as hpDormant beside the capped effective hp, and resurfaces when the tier allows.
  const rawHp = roundOr(f && f.hp), oldHp = roundOr(old && old.hp);
  const oldDormant = roundOr(old && old.hpDormant), fDormant = roundOr(f && f.hpDormant);
  const oldAuthored = Math.max(oldHp ?? 0, oldDormant ?? 0);
  // V2-content-2: normalize() of a legacy plain foe (hp 100 saved pre-contract) yields hp 99 +
  // hpDormant 100; that carry is NOT an explicit edit. An explicit edit is a typed value that
  // differs from the old hp, the old dormant value, and the normalize-carry (99 from 100).
  const carried = fDormant !== null && rawHp !== null && rawHp === Math.min(fDormant, foeHpCap({ tier: foeTier(f) }));
  const explicitHp = rawHp !== null && oldAuthored > 0 && !carried && rawHp !== oldHp && rawHp !== oldDormant;
  const authoredHp = explicitHp ? rawHp : Math.max(oldAuthored, fDormant ?? 0, rawHp ?? 0) || null;
  const cap = foeHpCap({ tier: n.tier });
  out.hp = clampHealth(authoredHp ?? f.hp, n.tier);
  if (authoredHp && authoredHp > cap) out.hpDormant = Math.min(999, authoredHp); else delete out.hpDormant;
  if (n.sprite) out.sprite = n.sprite; else delete out.sprite;
  out.air = n.air;
  out.size = n.size;
  if (n.tier === 'enemy') { delete out.boss; delete out.tier; }
  else { out.boss = true; out.tier = n.tier; }
  // Reward (V1-entities-2): kept dormant at any tier; an explicit non-vessel reward clears it.
  if (f && 'reward' in f) { if (f.reward === 'vessel') out.reward = 'vessel'; else delete out.reward; }
  else if (old && old.reward === 'vessel') out.reward = 'vessel'; else delete out.reward;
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
// The first free copy name for `base`: "Base copy", "Base copy 2", … — the rule every
// Duplicate button follows (foes here; rooms in room-duplicate.js; drawings use their
// _2/_3 key form in uniqueSpriteName). Names compare trimmed and case-insensitively,
// exactly as duplicateFoeNames groups them, so a second copy of the original never
// reuses the first copy's name and earns the shared-name toast on every later save
// (V6-content-3). `taken` is any iterable of names already in use.
export function freeCopyName(base, taken) {
  const stem = String(base || '').trim() || 'Enemy';
  const used = new Set([...(taken || [])].map(n => String(n || '').trim().toLowerCase()));
  for (let i = 1; ; i++) {
    const candidate = i === 1 ? `${stem} copy` : `${stem} copy ${i}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}
// A deep copy of an existing foe under a fresh glyph (ENT-8 "Duplicate"): same drawing, fight
// plan deep-cloned, name marked as the copy. Returns { glyph, foe } or null when no glyph is free.
export function duplicateFoe(foes, glyph) {
  const src = (foes || {})[glyph];
  if (!src) return null;
  const to = nextFreeGlyph(foes);
  if (!to) return null;
  const n = normalizeFoe(src);
  const taken = Object.values(foes || {}).map(f => f && f.name);
  const foe = foeToSave(src, { ...n, name: freeCopyName(src.name || n.name, taken) }); // old=src: dormant hp/reward ride along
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
    let def = null;
    if (data.rooms && data.rooms[id] && Array.isArray(data.rooms[id].map)) { data.rooms[id].map = blank(data.rooms[id].map); def = data.rooms[id]; }
    else if (data.overrides && data.overrides[id] && Array.isArray(data.overrides[id].map)) { data.overrides[id].map = blank(data.overrides[id].map); def = data.overrides[id]; }
    else if (shipped && shipped[id]) {
      data.overrides = data.overrides || {};
      data.overrides[id] = { ...(data.overrides[id] || {}), map: blank(shipped[id]) };
      def = data.overrides[id];
    }
    // V2-content-1: the per-placement tunings for this glyph go with its placements — a stale
    // foeParams[glyph] slot (the Room editor syncs one per placement on every commit) made the
    // author/share gates refuse the erase save ("the room places no X to tune"). Other glyphs'
    // lists are per-glyph, so their indices do not shift.
    if (def && def.foeParams && typeof def.foeParams === 'object') {
      delete def.foeParams[glyph];
      if (!Object.keys(def.foeParams).length) delete def.foeParams;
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
    hp: g.hp, hpDormant: null, speed: 1, damage: 1, size: 1, air: !!g.air, fight: null, reward: null,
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
      hp: clampHealth(f.hp, tier), hpDormant: (roundOr(f.hpDormant) && roundOr(f.hpDormant) > foeHpCap(f) ? Math.min(999, roundOr(f.hpDormant)) : (roundOr(f.hp) && roundOr(f.hp) > foeHpCap(f) ? Math.min(999, roundOr(f.hp)) : null)), speed: foeSpeed(f), damage: foeDamage(f),
      size: clampSize(f.size), air: f.air ?? isAirBase(base),
      fight: tier === 'boss' && f.fight ? clone(f.fight) : null, reward: foeReward(f), ownBehaviour: false,
      sound: BASE_SOUND[base] || 'salvager', blurb: '',
    });
  }
  return out;
}
// Adopt foes another editor saved since this one opened (V2-beginner-2): glyph allocation must
// never hand out a glyph a just-saved foe (e.g. a mini-boss made in the Enemies editor) already
// owns — the saver merge would then overwrite it. Missing glyphs only; local entries win.
export function adoptFreshFoes(data, freshFoes) {
  let added = 0;
  for (const [g, f] of Object.entries(freshFoes || {})) {
    if (!Object.hasOwn(data.foes, g)) { data.foes[g] = clone(f); added++; }
  }
  return added;
}
// Another of your own foes already carrying this name (V2-beginner-6): brush tiles and Library
// cards are indistinguishable then. Returns the clashing glyph or null (names compare trimmed,
// case-insensitively; the foe itself excluded).
export function foeNameClash(foes, name, exceptGlyph = null) {
  const want = String(name || '').trim().toLowerCase();
  if (!want) return null;
  for (const [g, f] of Object.entries(foes || {})) {
    if (g !== exceptGlyph && f && String(f.name || '').trim().toLowerCase() === want) return g;
  }
  return null;
}
// The Room editor's "Your enemies" brush glyphs and digit-key selection (V2-beginner-2/-6):
// every editor foe of every tier is placeable; digit glyphs also paint by their number key.
export function customFoeBrushGlyphs(data) {
  return Object.keys((data && data.foes) || {}).sort();
}
export function foeBrushForKey(data, key) {
  const k = String(key || '');
  return /^[1-9]$/.test(k) && data && data.foes && Object.hasOwn(data.foes, k) ? k : null;
}
// Which foe a foe editor opens on at boot (V3-coverage-4): the boss/enemy named by a restored
// reload draft wins over a hash naming another foe (a stale Studio frame hash must not steal
// the editor from the work being resumed); then the hash glyph; then the first glyph.
export function foeSelection({ hashGlyph = null, draftGlyph = null, glyphs = [] } = {}) {
  const list = glyphs || [];
  if (draftGlyph && list.includes(draftGlyph)) return draftGlyph;
  if (hashGlyph && list.includes(hashGlyph)) return hashGlyph;
  return list[0] || null;
}
// Every duplicated own-foe name (V4-BEG-7): [{ name, glyphs }] for names shared by 2+ foes.
export function duplicateFoeNames(foes) {
  const byName = new Map();
  for (const [g, f] of Object.entries(foes || {})) {
    const key = String((f && f.name) || '').trim().toLowerCase();
    if (!key) continue;
    if (!byName.has(key)) byName.set(key, { name: String(f.name).trim(), glyphs: [] });
    byName.get(key).glyphs.push(g);
  }
  return [...byName.values()].filter(x => x.glyphs.length > 1);
}
// Plain tier words for labels and tooltips.
export const TIER_LABEL = { enemy: 'Enemy', mini: 'Mini-boss', boss: 'Boss' };
export const tierLabel = f => TIER_LABEL[foeTier(f)] || 'Enemy';
export const hasBar = f => foeTier(f) !== 'enemy';

// --- per-placement overrides (ENT-7, data half) -------------------------------------------------
// A room (or repainted room) may carry foeParams: { [glyph]: [{hp?, speed?, damage?}, ...] } with
// one entry per placement of that glyph in reading order — exactly like params lists for other
// pieces. An entry tunes only that one placed foe; missing/empty means the foe's own values.
// The runtime half is in js/works/run/run-room.js (spawn.foeParam) + roles.js customFoeDef init;
// the Room-editor inspector half is the remaining UI hook (see status/entities.md Wave 3).
export const foeParamOk = p => !!p && typeof p === 'object' && !Array.isArray(p)
  && (p.hp == null || (Number.isInteger(p.hp) && p.hp >= 1 && p.hp <= 999))
  && (p.speed == null || (Number.isFinite(p.speed) && p.speed >= 0.5 && p.speed <= 2))
  && (p.damage == null || (Number.isInteger(p.damage) && p.damage >= 1 && p.damage <= 3))
  && Object.keys(p).every(k => ['hp', 'speed', 'damage'].includes(k));
// The foeParams a map needs: one entry per placement of each editor glyph it paints (keys for
// glyphs no longer painted drop; entries kept where still valid, new ones start untuned {}).
// Returns { foeParams, changed } like syncPieceParams in game-things.js.
export function syncFoeParams(foeParams, map, glyphs) {
  const out = { ...(foeParams || {}) };
  let changed = false;
  const counts = {};
  for (const row of map || []) for (const ch of String(row)) if ((glyphs || []).includes(ch)) counts[ch] = (counts[ch] || 0) + 1;
  for (const ch of Object.keys(counts)) {
    const old = Array.isArray(out[ch]) ? out[ch] : [];
    const next = Array.from({ length: counts[ch] }, (_, i) => (foeParamOk(old[i]) ? old[i] : {}));
    if (next.length !== old.length || next.some((v, i) => v !== old[i])) changed = true;
    out[ch] = next;
  }
  for (const ch of Object.keys(out)) if (!counts[ch]) { delete out[ch]; changed = true; }
  return { foeParams: out, changed };
}
// Positional remap (V2-ROOMS-4/5): rebuild each glyph's tuning list from the placements that
// survive an edit, position by position — a survivor keeps ITS OWN tuning even when an earlier
// placement (reading order) was painted/erased/cut, and a new placement starts untuned.
// This is the identity rule for foeParams: tuning belongs to (glyph, position), never to a
// reading-order slot. resize (room-resize.js) and every Room-editor commit use it.
export function remapFoeParams(oldMap, newMap, foeParams) {
  const out = { ...(foeParams || {}) }, dropped = {};
  if (!foeParams || typeof foeParams !== 'object' || Array.isArray(foeParams)) return { foeParams: out, dropped };
  const positions = (map, ch) => { const m = new Map(); let i = 0; (map || []).forEach((row, r) => { for (let c = 0; c < String(row).length; c++) if (row[c] === ch) m.set(`${c},${r}`, i++); }); return m; };
  for (const ch of Object.keys(foeParams)) {
    if (ch.length !== 1) continue;
    const list = Array.isArray(foeParams[ch]) ? foeParams[ch] : [];
    const before = positions(oldMap, ch), after = positions(newMap, ch);
    let lost = 0;
    for (const pos of before.keys()) if (!after.has(pos)) lost++;
    if (lost) dropped[ch] = lost;
    if (!after.size) { delete out[ch]; continue; }
    out[ch] = [...after.keys()].map(pos => { const i = before.get(pos); return i === undefined ? {} : (list[i] ?? {}); });
  }
  return { foeParams: out, dropped };
}
// The commit-time sync: positional remap from the map as it was to the map as it now is,
// pruning glyphs that are no longer editor foes. (syncFoeParams above stays for callers that
// only have the current map — safe there because commit/resize maintain identity upstream.)
export function syncFoeParamsMapped(oldMap, newMap, foeParams, glyphs) {
  const { foeParams: remappedKeyed, dropped } = remapFoeParams(oldMap, newMap, foeParams || {});
  // Remap alone never creates a slot for a newly painted glyph; the list sync fills those with
  // {} (its first-N trim is a no-op here: remapped lists already match the new placements).
  const remapped = {};
  for (const [g, list] of Object.entries(remappedKeyed)) if ((glyphs || []).includes(g) && list.length) remapped[g] = list;
  const out = syncFoeParams(remapped, newMap, glyphs).foeParams;
  return { foeParams: out, dropped, changed: JSON.stringify(out) !== JSON.stringify(foeParams || {}) };
}
// How many placements of `glyph` across these room metas carry any tuning (Library/enemy chips).
export function tunedPlacements(meta, glyph) {
  let n = 0;
  for (const m of Object.values(meta || {})) {
    const list = m && m.foeParams && Array.isArray(m.foeParams[glyph]) ? m.foeParams[glyph] : [];
    n += list.filter(p => foeParamOk(p) && (p.hp != null || p.speed != null || p.damage != null)).length;
  }
  return n;
}

// V5-beginner-7: how a drawing's size compares with the body its movement fights with.
export function sizeFit(mine, base, baseName) {
  const ratio = Math.max(mine[0] / base[0], mine[1] / base[1]);
  if (ratio <= 1.5 && ratio >= 0.66) return { odd: false, text: `Drawing ${mine[0]} × ${mine[1]} — about the same size as the body it fights with.` };
  const times = Math.round((ratio > 1 ? ratio : 1 / ratio) * 10) / 10;
  return { odd: true, text: `Yours is ${mine[0]} × ${mine[1]}; the ${baseName}'s is ${base[0]} × ${base[1]} — yours will look about ${times}× ${ratio > 1 ? 'bigger' : 'smaller'} than its body. The pale-blue outline in the preview is its body.` };
}
