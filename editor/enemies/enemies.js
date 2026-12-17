// JUMP developer tool: the enemy editor. Turn a drawing (made in the Art editor) into a placed
// enemy: pick how it moves as a picture card, then its name, drawing, health, speed and damage.
// Saved into js/works/custom-data.js (the `foes` section) through the dev server, like the
// Art editor. The preview runs the game's real enemy update code (js/chapter/enemies.js via
// js/entities/enemy.js) on a little floor, so how it moves here is how it moves in the game.
import { $, h, toast, loadData, serverUp, loadGameSprites, frameCanvas, EMPTY, autoSaver } from '../shared/common.js';
import { enemiesSaver, saveEnemiesEditor, saveCopiedDrawing } from '../shared/save-paths.js';
import { startIcons, infoTip } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { GAME_ENEMIES } from '../shared/game-things.js';
import { copyForEditing } from '../art/art-logic.js';
import { foeDrawFrame } from '../../js/works/custom/art-anim.js';
import { MAPS } from '../../js/works/room-maps.js';
import { createEnemy, updateEnemy, registerEnemyKind, enemyKindDef } from '../../js/entities/enemy.js';
import { STEP } from '../../js/config.js';
import '../../js/chapter/enemies.js'; // registers the six proven behaviours the cards stand for

// --- the movement cards (pure data, tested in tests/editor/enemy.test.mjs) ---------------------
// Plain words for the six real bases (js/chapter/enemies.js, js/works/foes/roles.js). Keep them true:
// crawler patrols and turns at walls/edges; sentry is anchored and fires deflectable orbs;
// pod is anchored, sways and never hurts (a bounce pod); charger patrols, winds up and charges;
// drifter hovers after the player in range then goes home; bulwark walks with a frontal shield.
const svg = inner => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
export const MOVEMENTS = [
  { base: 'crawler', label: 'Walks back and forth', blurb: 'Turns around at walls and edges.', svg: svg('<path d="M10 13h11M10 13l4-4M10 13l4 4M38 13H27M38 13l-4-4M38 13l-4 4"/><path d="M5 42h38"/><path d="M15 42l3-11 5-5 7 1 5 15"/><path d="M20 31l-2 11M32 28l3 14"/><circle cx="38" cy="24" r="2.4" fill="currentColor" stroke="none"/>') },
  { base: 'sentry', label: 'Stands and shoots', blurb: 'Fires shots. Bounce them back with your sword.', svg: svg('<path d="M24 42V30"/><rect x="11" y="10" width="24" height="19" rx="5"/><circle cx="23" cy="19" r="5.5"/><circle cx="23" cy="19" r="1.8" fill="currentColor" stroke="none"/><circle cx="42" cy="19" r="2" fill="currentColor" stroke="none"/>') },
  { base: 'pod', label: 'Floats', blurb: 'Sways in the air. Harmless: hit it to bounce.', svg: svg('<path d="M24 4v9"/><circle cx="24" cy="26" r="11"/><path d="M17 33q7 5 14 0"/><path d="M6 42q6-5 12 0t12 0 12 0"/>') },
  { base: 'charger', label: 'Charges at you', blurb: 'Waits, shakes, then rushes. Dodge it.', svg: svg('<path d="M6 15h13M4 24h17M6 33h13"/><path d="M23 24h17M33 14l10 10-10 10"/>') },
  { base: 'drifter', label: 'Flies after you', blurb: 'Follows you when you get close.', svg: svg('<path d="M17 18C10 11 4 14 6 20M17 30c-7 6-12 3-10-3"/><circle cx="23" cy="24" r="8"/><circle cx="23" cy="24" r="2.2" fill="currentColor" stroke="none"/><path d="M35 24h5"/><circle cx="44" cy="24" r="2.6"/>') },
  { base: 'bulwark', label: 'Shielded walker', blurb: 'Hit it from behind or above.', svg: svg('<path d="M19 8v20c0 8-7 12-7 12s-7-4-7-12V8z"/><path d="M5 8h14"/><path d="M27 40v-9l4-7 6 2 4 8"/><circle cx="40" cy="21" r="2.4" fill="currentColor" stroke="none"/>') },
];
export const movementOf = base => MOVEMENTS.find(m => m.base === base) || MOVEMENTS[0];
export const BASES = MOVEMENTS.map(m => m.base);
export const AIR_BASES = ['sentry', 'pod', 'drifter'];
const isAirBase = base => AIR_BASES.includes(base);

// The clamp* ranges are exactly the author gate's ranges (health 1-999 for every foe,
// speed 0.5-2 at any precision; tools/works/custom-apply.mjs), because normalizeFoe runs
// on every commit: narrower editor-side clamps (plain health 99, speed rounded to the
// slider's 0.1 step) silently rewrote gate-valid imported foes when any unrelated field
// was edited (E6-11). The speed slider itself still steps by 0.1 when dragged.
export const clampSpeed = v => { const s = Number(v); return Number.isFinite(s) ? Math.max(0.5, Math.min(2, s)) : 1; };
export const clampDamage = v => { const d = Math.round(Number(v)); return Number.isFinite(d) ? Math.max(1, Math.min(3, d)) : 1; };
export const clampHealth = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(1, Math.min(999, n)) : 3; };
export const clampSize = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(1, Math.min(4, n)) : 1; };
export const nextFreeDigit = foes => [...'123456789'].find(d => !(foes || {})[d]) || null;

// One foe as the form shows it: every field filled with a safe default.
export function normalizeFoe(raw) {
  const f = raw || {}, base = BASES.includes(f.base) ? f.base : 'crawler';
  return {
    name: String(f.name || 'Enemy'), base, hp: clampHealth(f.hp),
    sprite: typeof f.sprite === 'string' ? f.sprite : '', air: f.air ?? isAirBase(base),
    size: clampSize(f.size), boss: !!f.boss, speed: clampSpeed(f.speed), damage: clampDamage(f.damage),
  };
}
// What gets stored for one foe: the old entry's other fields are kept, speed/damage/boss are
// left out when they are the plain defaults, so older foes (and the Art editor) read exactly as before.
export function foeToSave(old, f) {
  const n = normalizeFoe(f), out = { ...(old || {}) };
  out.name = n.name.trim() || 'Enemy';
  out.base = n.base;
  out.hp = n.hp;
  if (n.sprite) out.sprite = n.sprite; else delete out.sprite;
  out.air = n.air;
  out.size = n.size;
  if (n.boss) out.boss = true; else { delete out.boss; delete out.fight; } // a fight plan is a boss's only (E4-2)
  if (n.speed === 1) delete out.speed; else out.speed = n.speed;
  if (n.damage === 1) delete out.damage; else out.damage = n.damage;
  return out;
}
// Rooms (new rooms, repainted shipped rooms, and the shipped maps) whose map places this digit.
export function allMaps(data, shipped) {
  const out = { ...(shipped || {}) };
  for (const [id, r] of Object.entries((data && data.rooms) || {})) if (r && r.map) out[id] = r.map;
  for (const [id, o] of Object.entries((data && data.overrides) || {})) if (o && o.map) out[id] = o.map;
  return out;
}
export function roomsUsingGlyph(maps, glyph) {
  return Object.entries(maps || {})
    .filter(([, rows]) => (rows || []).some(r => String(r).includes(glyph)))
    .map(([id]) => id).sort();
}

// --- the little preview room (pure, tested) -----------------------------------------------------
export const PREV_W = 480, PREV_H = 270, PREV_TILE = 16, PREV_FLOOR = 240;
export function makePreviewLevel() {
  const solid = (tx, ty) => ty * PREV_TILE >= PREV_FLOOR || tx <= 0 || tx >= PREV_W / PREV_TILE - 1 || ty <= 0;
  const level = {
    width: PREV_W, height: PREV_H,
    isSolidAt(x, y) { return solid(Math.floor(x / PREV_TILE), Math.floor(y / PREV_TILE)); },
    rectHitsSolid(x, y, w, h) {
      const x0 = Math.floor(x / PREV_TILE), x1 = Math.floor((x + w - 0.001) / PREV_TILE);
      const y0 = Math.floor(y / PREV_TILE), y1 = Math.floor((y + h - 0.001) / PREV_TILE);
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solid(tx, ty)) return true;
      return false;
    },
    hazardAt() { return null; },
    raycast(ax, ay, bx, by) {
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
      for (let i = 1; i < steps; i++) {
        const x = ax + (bx - ax) * i / steps, y = ay + (by - ay) * i / steps;
        if (level.isSolidAt(x, y)) return { x, y };
      }
      return null;
    },
    isBelowWorld(y) { return y > PREV_H; },
  };
  return level;
}
const BASE_GAME_SPRITE = { crawler: 'wk_salvager', sentry: 'wk_eye', pod: 'wk_carrier', charger: 'wk_piston', drifter: 'wk_tracker', bulwark: 'wk_choir' };

// --- page state -----------------------------------------------------------------------------------
let data = EMPTY(), GAME = {}, glyph = null, dirty = false, edits = 0, auto = null;
let saver = null; // this editor's saves, merged with other editors' (sectionSaver, ART-9)
const frameCache = new Map();
const cur = () => (glyph && data.foes[glyph] ? normalizeFoe(data.foes[glyph]) : null);
const mapsNow = () => allMaps(data, MAPS);
function thumb(canvas, px = 40) {
  const k = Math.min(px / Math.max(1, canvas.width), px / Math.max(1, canvas.height), 4);
  const s = k >= 1 ? Math.max(1, Math.floor(k)) : k;
  canvas.style.width = `${Math.max(8, Math.round(canvas.width * s))}px`;
  canvas.style.height = `${Math.max(8, Math.round(canvas.height * s))}px`;
  return canvas;
}
function spriteFrames(name) {
  if (!name || !Object.hasOwn(data.sprites, name)) return null;
  return data.sprites[name];
}
const spriteIds = new WeakMap(); let spriteSeq = 0;
function frameOf(sprite, i) {
  if (!spriteIds.has(sprite)) spriteIds.set(sprite, ++spriteSeq);
  const key = `${spriteIds.get(sprite)}:${i}`;
  if (!frameCache.has(key)) frameCache.set(key, frameCanvas(sprite, i));
  return frameCache.get(key);
}
function setDirty(v) {
  dirty = v; if (v) edits++;
  const el = $('#state'); if (el) el.innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>';
  if (v && auto) auto.poke();
}
function commit(patch) {
  if (!glyph || !data.foes[glyph]) return;
  data.foes[glyph] = foeToSave(data.foes[glyph], { ...normalizeFoe(data.foes[glyph]), ...patch });
  setDirty(true);
}

// --- list ------------------------------------------------------------------------------------------
function renderList() {
  const box = $('#enemyList'); if (!box) return;
  const digits = Object.keys(data.foes).sort();
  const fromGame = [h('h2', { class: 'list-head', 'data-icon': 'tiles' }, 'From the game'),
    h('div', { class: 'hint' }, 'Click one to make your own enemy from it: its look, how it moves and its health, ready to change.'),
    ...Object.entries(GAME_ENEMIES).map(([gl, g]) => {
      const s = GAME[g.sprite];
      return h('div', { class: 'item game', role: 'button', tabindex: '0', title: `${g.name}: ${g.blurb} Click to make your own copy.`, onclick: () => copyFromGame(gl), onkeydown: e => { if (e.key === 'Enter') copyFromGame(gl); } },
        s ? thumb(frameCanvas(s, 0), 40) : h('span', {}, '?'),
        h('span', {}, h('b', {}, g.name), h('div', { class: 'sub' }, `${g.hp} health · ${movementOf(g.base).label}`), h('div', { class: 'sub' }, `glyph ${gl} · make my own`)));
    })];
  const mineHead = h('h2', { class: 'list-head', 'data-icon': 'star' }, 'Yours');
  if (!digits.length) {
    box.replaceChildren(mineHead, h('div', { class: 'hint' }, 'No enemies yet. '), h('button', { 'data-icon': 'plus', onclick: () => newEnemy() }, 'New enemy'), ...fromGame);
    return;
  }
  box.replaceChildren(mineHead, ...digits.map(d => {
    const f = normalizeFoe(data.foes[d]), s = spriteFrames(f.sprite);
    const pic = s ? thumb(frameCanvas(s, 0), 40) : h('span', {}, '?');
    const bits = [`${f.hp} health`, ...(f.speed !== 1 ? [`${f.speed}× speed`] : []), ...(f.damage !== 1 ? [`hurts ${f.damage}`] : []), ...(f.size > 1 ? [`${f.size}× big`] : [])];
    return h('div', { class: 'item' + (d === glyph ? ' on' : ''), onclick: () => select(d), title: `Enemy ${d}: ${f.name}` },
      pic,
      h('span', {}, h('b', {}, f.name), f.boss ? h('span', { class: 'badge' }, 'BOSS') : '', h('div', { class: 'sub' }, `Enemy ${d} · ${movementOf(f.base).label}`), h('div', { class: 'sub' }, bits.join(' · '))));
  }), ...fromGame);
}

// --- settings -----------------------------------------------------------------------------------------
function renderSettings() {
  const box = $('#settings'); if (!box) return;
  const f = cur();
  if (!f) { box.replaceChildren(h('div', { class: 'hint' }, 'Pick an enemy on the left, or make a new one.')); spawnPreview(); return; }
  const mv = movementOf(f.base);
  const nameIn = h('input', { id: 'foeName', value: f.name, style: 'width:170px', title: 'Its name (a boss shows it on its health bar)' });
  nameIn.addEventListener('input', () => { commit({ name: nameIn.value }); renderList(); });
  nameIn.addEventListener('change', () => { nameIn.value = data.foes[glyph].name; });
  const digitSel = h('select', { id: 'foeDigit', title: 'The number used to place it in rooms' },
    [...'123456789'].filter(d => d === glyph || !data.foes[d]).map(d => h('option', { value: d, selected: d === glyph }, d)));
  digitSel.addEventListener('change', () => moveDigit(digitSel.value));
  // Drawing picker: thumbnails of the user's drawings.
  const drawings = Object.keys(data.sprites).sort();
  const drawKids = drawings.length ? drawings.map(n => {
    const c = thumb(frameCanvas(data.sprites[n], 0), 44);
    return h('button', { class: 'drawPick' + (n === f.sprite ? ' on' : ''), title: n, onclick: () => { commit({ sprite: n }); renderSettings(); renderList(); spawnPreview(); } }, c, h('span', {}, n));
  }) : [h('div', { class: 'hint' }, 'No drawings yet: your enemy will wear a borrowed game look until you draw one.')];
  const drawBox = h('div', {}, h('div', { class: 'drawGrid' }, ...drawKids),
    h('div', { class: 'row' }, h('a', { href: '../art/', 'data-icon': 'image', title: 'Open the Art editor in another tab' }, 'Draw a new one in the Art editor'),
      h('button', { 'data-icon': 'refresh', title: 'Get the newest drawings saved by the Art editor (your enemy is kept)', onclick: refreshDrawings }, 'Newest')));
  // Movement cards.
  const moveBox = h('div', { class: 'moveGrid' }, ...MOVEMENTS.map(m => {
    const pic = document.createElement('span'); pic.innerHTML = m.svg;
    return h('button', { class: 'moveCard' + (m.base === f.base ? ' on' : ''), title: m.label, onclick: () => { commit({ base: m.base, air: isAirBase(m.base) }); etrack('movement', { base: m.base }); renderSettings(); renderList(); spawnPreview(); } },
      pic.firstChild, h('span', { class: 'mvLabel' }, m.label), h('span', { class: 'mvBlurb' }, m.blurb));
  }));
  const hpIn = h('input', { type: 'number', id: 'foeHp', min: 1, max: 999, value: f.hp, title: 'How many hits to beat it (a sword hit does 1)' });
  hpIn.addEventListener('change', () => { commit({ hp: hpIn.value }); hpIn.value = data.foes[glyph].hp; renderList(); });
  const bossIn = h('input', { type: 'checkbox', id: 'foeBoss', title: 'A health bar with its name while it is on screen; up to 999 health' });
  bossIn.checked = f.boss;
  bossIn.addEventListener('change', () => { commit({ boss: bossIn.checked }); renderSettings(); renderList(); });
  const sizeSel = h('select', { id: 'foeSize', title: 'How big it is drawn and its body is' },
    [1, 2, 3, 4].map(n => h('option', { value: n, selected: n === f.size }, n === 1 ? '1× (as drawn)' : `${n}× bigger`)));
  sizeSel.addEventListener('change', () => { commit({ size: +sizeSel.value }); renderList(); spawnPreview(); });
  const airIn = h('input', { type: 'checkbox', id: 'foeAir', title: 'Drawn in the middle of its square, floating, instead of standing on the floor' });
  airIn.checked = f.air;
  airIn.addEventListener('change', () => { commit({ air: airIn.checked }); spawnPreview(); });
  // Speed.
  const speedVal = h('span', {}, `${f.speed}×`);
  const speedIn = h('input', { type: 'range', id: 'foeSpeed', min: 0.5, max: 2, step: 0.1, value: f.speed, title: 'How fast it moves (for a shooter: how fast it shoots)' });
  speedIn.addEventListener('input', () => { speedVal.textContent = `${clampSpeed(speedIn.value)}×`; if (pvEnemy) pvEnemy.speedMul = clampSpeed(speedIn.value); });
  speedIn.addEventListener('change', () => { commit({ speed: speedIn.value }); renderList(); spawnPreview(); });
  // Damage.
  const pod = f.base === 'pod';
  const dmgBtns = [1, 2, 3].map(n => h('button', { class: (f.damage === n ? 'on' : ''), disabled: pod || undefined, title: pod ? 'This one never hurts you on touch' : `Hurts you by ${n} when it touches you`, onclick: () => { commit({ damage: n }); renderSettings(); renderList(); if (pvEnemy) pvEnemy.damage = n; } }, String(n)));
  box.replaceChildren(
    h('div', { class: 'row' }, h('label', {}, 'Name'), nameIn, infoTip('A boss shows it on its health bar.')),
    h('div', { class: 'row' }, h('label', {}, 'Number'), digitSel, infoTip('The key used to place it in rooms. It cannot change while rooms use the old number.')),
    h('h2', { 'data-icon': 'image' }, 'Drawing'),
    drawBox,
    h('h2', { 'data-icon': 'swap' }, 'How it moves'),
    moveBox,
    h('div', { class: 'hint' }, `${mv.label}: ${mv.blurb}`),
    h('h2', { 'data-icon': 'play' }, 'Speed and damage'),
    h('div', { class: 'row' }, h('label', {}, 'Speed'), speedIn, speedVal),
    h('div', { class: 'row' }, h('label', { style: 'min-width:0' }, 'Slow'), h('span', { class: 'grow', style: 'flex:1' }), h('label', { style: 'min-width:0' }, 'Normal'), h('span', { class: 'grow', style: 'flex:1' }), h('label', { style: 'min-width:0' }, 'Fast')),
    h('div', { class: 'hint' }, 'How fast it moves. For a shooter, how fast it shoots.'),
    h('div', { class: 'row' }, h('label', {}, 'Damage'), h('div', { class: 'seg' }, ...dmgBtns), infoTip('How much health you lose when it touches you (and, for a shooter, when its shot hits).')),
    pod ? h('div', { class: 'hint' }, 'This one floats and never hurts you on touch: hit it to bounce.') : '',
    h('h2', { 'data-icon': 'skull' }, 'Health and size'),
    h('div', { class: 'row' }, h('label', {}, 'Health'), hpIn, infoTip('A sword hit does 1. Health: 1 to 999.')),
    h('div', { class: 'row' }, h('label', {}, 'Size'), sizeSel, h('label', { class: 'tog' }, bossIn, 'Boss'), h('label', { class: 'tog' }, airIn, 'Floats in air')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'danger', 'data-icon': 'trash', title: 'Remove this enemy from the game', onclick: deleteEnemy }, 'Delete this enemy')));
}
function moveDigit(next) {
  if (!next || next === glyph) return;
  const where = roomsUsingGlyph(mapsNow(), glyph);
  if (where.length) {
    toast(`Enemy ${glyph} is placed in ${where.join(', ')}: erase it there first, then change its number.`, 5000);
    showErr(`Enemy ${glyph} (“${data.foes[glyph].name}”) is placed in: ${where.join(', ')}. Erase it there in the Room editor first, then change its number here.`);
    renderSettings(); return;
  }
  data.foes[next] = data.foes[glyph]; delete data.foes[glyph];
  glyph = next; setDirty(true); location.hash = `enemy=${glyph}`;
  renderList(); renderSettings(); toast(`Its number is now ${glyph}. Place it in rooms with ${glyph}.`);
}
function deleteEnemy() {
  if (!glyph || !data.foes[glyph]) return;
  const where = roomsUsingGlyph(mapsNow(), glyph), nm = data.foes[glyph].name || 'Enemy';
  if (where.length) {
    const msg = `Enemy ${glyph} (“${nm}”) is placed in: ${where.join(', ')}. Erase it there in the Room editor first, then delete it here.`;
    showErr(msg); toast(`Enemy ${glyph} is placed in ${where.join(', ')}: erase it there first.`, 5000);
    etrack('delete_refused', { digit: glyph, rooms: where.join(',') });
    return;
  }
  if (!confirm(`Delete enemy ${glyph} (${nm})?`)) return;
  const gone = glyph;
  delete data.foes[glyph];
  etrack('delete_enemy', { digit: gone });
  const next = Object.keys(data.foes).sort()[0] || null;
  setDirty(true);
  select(next);
  toast(`Enemy ${gone} deleted.`);
}
function showErr(text) {
  const el = $('#msg'); if (el) el.replaceChildren(h('div', { class: 'err' }, text));
}
async function refreshDrawings() {
  const latest = await loadData();
  let n = 0;
  for (const [k, v] of Object.entries(latest.sprites || {})) if (!Object.hasOwn(data.sprites, k)) { data.sprites[k] = v; n++; }
  frameCache.clear();
  if (n) toast(`${n} new drawing${n > 1 ? 's' : ''} loaded.`);
  renderSettings(); renderList(); spawnPreview();
}
function newEnemy() {
  const d = nextFreeDigit(data.foes);
  if (!d) return toast('All nine enemy numbers (1–9) are in use: delete one first.');
  const sprite = Object.keys(data.sprites).sort()[0] || '';
  data.foes[d] = foeToSave({}, { name: 'New enemy', base: 'crawler', hp: 3, sprite, air: false, size: 1, speed: 1, damage: 1 });
  etrack('new_enemy', { digit: d });
  setDirty(true);
  select(d);
  toast(`Enemy ${d} made. Pick its drawing and how it moves, then watch it move in the middle.`);
}
// Your own enemy from one of the game's: a copy of its drawing (saved straight away, so the Art
// editor and the game have it), its behaviour's base, its health and whether it floats.
async function copyFromGame(gl) {
  const g = GAME_ENEMIES[gl];
  if (!g) return toast('That is not one of the game\'s enemies.');
  const d = nextFreeDigit(data.foes);
  if (!d) return toast('All nine enemy numbers (1–9) are in use: delete one first.');
  let sprite = '';
  const src = GAME[g.sprite];
  if (src && src.frames && src.frames[0]) {
    const latest = await loadData();
    let n = `my_${g.sprite.replace(/^wk_/, '')}`, i = 2;
    while (Object.hasOwn(latest.sprites, n) || Object.hasOwn(data.sprites, n)) n = `my_${g.sprite.replace(/^wk_/, '')}_${i++}`;
    const { sprite: copy } = copyForEditing(src, { allowGameFlash: true });
    copy.kind = 'enemy';
    // Add just this drawing over what is saved now (ART-9): a drawing another editor saves
    // meanwhile stays, instead of being put back to the copy read just before.
    const r = await saveCopiedDrawing(latest, n, copy);
    if (r.ok) {
      for (const [k, v] of Object.entries((r.sections && r.sections.sprites) || {})) data.sprites[k] = v;
      data.sprites[n] = copy; sprite = n;
    } else toast('Could not save its drawing (is the dev server running?): it borrows another look for now.', 5000);
  }
  if (!sprite) sprite = Object.keys(data.sprites).sort()[0] || '';
  data.foes[d] = foeToSave({}, { name: `My ${g.name}`, base: g.base, hp: g.hp, sprite, air: !!g.air, size: 1, speed: 1, damage: 1 });
  etrack('copy_game_enemy', { from: gl, digit: d });
  setDirty(true);
  select(d);
  toast(`Enemy ${d}: your own ${g.name}${g.own ? ` (it moves like a ${movementOf(g.base).label.toLowerCase()} one: the ${g.name}'s own moves are its alone)` : ''}. Change anything; redraw it in Art.`, 6500);
}
// The Library (or a link) asks: #copy=c makes your own copy of that game enemy, once.
async function askedFor(hash) {
  const c = /(?:^|[#&])copy=([a-z])/.exec(hash);
  if (!c) return false;
  history.replaceState(null, '', location.pathname + location.search); // so a reload never copies twice
  await copyFromGame(c[1]);
  return true;
}
function select(d) {
  glyph = d;
  location.hash = d ? `enemy=${d}` : '';
  renderList(); renderSettings(); spawnPreview();
}

// --- preview: the game's real enemy update on a little floor --------------------------------------
let pvWorld = null, pvEnemy = null, pvAge = 0, pvAcc = 0, pvLast = 0, pvCtx = null;
const stars = Array.from({ length: 40 }, (_, i) => ({ x: (i * 67) % PREV_W, y: (i * 31) % 180, s: i % 3 === 0 ? 2 : 1 }));
const previewPlayer = () => ({ x: 322, y: PREV_FLOOR - 28, w: 10, h: 28, vx: 0, vy: 0, dir: -1, facing: -1, grounded: true, ability: null, iframeT: 0, invulnT: 0 });
function spawnPreview() {
  const f = cur();
  const hint = $('#previewHint');
  if (!f) {
    pvWorld = { level: makePreviewLevel(), player: previewPlayer(), enemies: [], hostiles: [], stats: {}, sword: { slash: null }, effects: { particle() {}, addShake() {}, spawn() {} } };
    pvEnemy = null;
    if (hint) hint.textContent = 'Make a new enemy, then watch it move here.';
    drawPreview();
    return;
  }
  const def = enemyKindDef(f.base);
  if (!def) { pvEnemy = null; return; }
  registerEnemyKind('editor_preview_foe', { ...def, speedMul: f.speed, damage: f.damage, w: def.w * f.size, h: def.h * f.size, hp: f.hp });
  const airy = f.air;
  const e = createEnemy({ kind: 'editor_preview_foe', x: 180, bottom: airy ? PREV_FLOOR - 84 : PREV_FLOOR });
  e.base = f.base; // its tagged runs name states by behaviour (art-anim.js foeAnimState, ART-1)
  pvWorld = {
    level: makePreviewLevel(),
    player: previewPlayer(),
    enemies: [e], hostiles: [], stats: {}, sword: { slash: null },
    effects: { particle() {}, addShake() {}, spawn() {} },
  };
  pvEnemy = e; pvAge = 0; pvAcc = 0;
  const mv = movementOf(f.base);
  if (hint) hint.textContent = `${f.name} · ${mv.label}. ${mv.blurb} (moving with the game's own movement code)`;
}
function drawSpriteFit(img, cx, feetY, flip, wantH) {
  const g = pvCtx, k = Math.max(1, Math.round(wantH / Math.max(1, img.height)));
  const w = img.width * k, h = img.height * k, x = Math.round(cx - w / 2), y = Math.round(feetY - h);
  g.save();
  if (flip) { g.translate(x + w, y); g.scale(-1, 1); g.drawImage(img, 0, 0, w, h); }
  else g.drawImage(img, x, y, w, h);
  g.restore();
}
function drawHero() {
  const g = pvCtx, hx = pvWorld.player.x + pvWorld.player.w / 2;
  try {
    const s = GAME.player_idle || GAME.player_stand;
    if (s && s.frames && s.frames[0]) { drawSpriteFit(frameOf(s, 0), hx, PREV_FLOOR, true, 52); return; }
  } catch { /* fall through to the little drawn hero */ }
  const x = Math.round(hx), y = PREV_FLOOR;
  g.fillStyle = '#274b73'; g.fillRect(x - 9, y - 18, 7, 18); g.fillRect(x + 3, y - 18, 7, 18); // legs
  g.fillStyle = '#5fb0ff'; g.fillRect(x - 10, y - 38, 20, 22); // coat
  g.fillStyle = '#f2c46d'; g.fillRect(x - 16, y - 34, 7, 14); // arm toward the enemy
  g.fillStyle = '#e8b98a'; g.fillRect(x - 8, y - 52, 16, 14); // head
  g.fillStyle = '#ffca42'; g.fillRect(x - 9, y - 56, 18, 6); // hair
  g.fillStyle = '#171931'; g.fillRect(x - 12, y - 46, 4, 4); // eye (facing left)
}
function drawFoe() {
  const g = pvCtx, e = pvEnemy, f = cur();
  if (!e || !f) return;
  const cx = e.x + e.w / 2, feet = e.y + e.h, midY = e.y + e.h / 2;
  const sprite = spriteFrames(f.sprite) || GAME[BASE_GAME_SPRITE[f.base]];
  const facesLeft = sprite ? !!sprite.facesLeft : false;
  if (sprite && sprite.frames && sprite.frames[0]) {
    // The frame the game draws now (its tags, frame times and hurt blink): one rule for both (ART-7).
    const fr = foeDrawFrame(sprite, e);
    if (fr.hide) return;
    const img = frameOf(sprite, fr.i);
    const wantH = Math.max(34, e.h * 2);
    if (f.air) {
      // Air foes flip with their facing, as in the game (ART-7).
      const k = Math.max(1, Math.round(wantH / Math.max(1, img.height)));
      const w = img.width * k, hh = img.height * k, x = Math.round(cx - w / 2), y = Math.round(midY - hh / 2);
      if (e.dir > 0 === facesLeft) { g.save(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(img, 0, 0, w, hh); g.restore(); }
      else g.drawImage(img, x, y, w, hh);
    } else drawSpriteFit(img, cx, feet + 1, e.dir > 0 === facesLeft, wantH);
    return;
  }
  g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.strokeRect(Math.round(cx - 16), Math.round(midY - 16), 32, 32);
  g.fillStyle = '#f2c46d'; g.font = 'bold 20px monospace'; g.textAlign = 'center';
  g.fillText('?', Math.round(cx), Math.round(midY + 7));
}
function drawPreview() {
  if (!pvCtx || !pvWorld) return;
  const g = pvCtx;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#141020'; g.fillRect(0, 0, PREV_W, PREV_H);
  g.fillStyle = '#8d8599';
  for (const s of stars) g.fillRect(s.x, s.y, s.s, s.s);
  g.fillStyle = '#2c2840';
  g.fillRect(0, 0, PREV_TILE, PREV_H); g.fillRect(PREV_W - PREV_TILE, 0, PREV_TILE, PREV_H); // side walls
  g.fillRect(0, PREV_FLOOR, PREV_W, PREV_H - PREV_FLOOR); // floor
  g.fillStyle = '#6d6488'; g.fillRect(0, PREV_FLOOR, PREV_W, 2); g.fillRect(0, 0, PREV_W, 2);
  g.fillStyle = '#3a3550';
  for (let x = 8; x < PREV_W; x += 32) g.fillRect(x, PREV_FLOOR + 8, 16, 2);
  drawHero();
  drawFoe();
  g.fillStyle = '#ff5fa0';
  for (const o of pvWorld.hostiles) { g.beginPath(); g.arc(o.x, o.y, 3, 0, 7); g.fill(); }
}
function previewLoop(t) {
  requestAnimationFrame(previewLoop);
  const dt = Math.min(0.05, pvLast ? (t - pvLast) / 1000 : 0); pvLast = t;
  if (!pvWorld || !pvEnemy) return;
  pvAcc += dt;
  while (pvAcc >= STEP) {
    updateEnemy(pvWorld, pvEnemy, STEP);
    const w = pvWorld, p = w.player;
    for (const o of w.hostiles) {
      o.x += o.vx * STEP; o.y += o.vy * STEP; o.life -= STEP;
      if (w.level.isSolidAt(o.x, o.y)) o.life = 0;
      if (o.x >= p.x - 3 && o.x <= p.x + p.w + 3 && o.y >= p.y - 3 && o.y <= p.y + p.h + 3) o.life = 0;
    }
    w.hostiles = w.hostiles.filter(o => o.life > 0);
    pvAcc -= STEP; pvAge += STEP;
    if (pvAge > 9) { spawnPreview(); if (!pvEnemy) return; }
  }
  drawPreview();
}

// --- save --------------------------------------------------------------------------------------------
function showResult(r, okText) {
  const el = $('#msg'); if (!el) return;
  el.replaceChildren(...(r.ok ? [h('span', { class: 'ok' }, okText)] : (r.errors || ['failed']).slice(0, 30).map(e => h('div', { class: 'err' }, e))));
}
async function save(isAuto) {
  const mark = edits;
  const el = $('#msg'); if (el) el.textContent = isAuto ? 'Auto-saving…' : 'Saving…';
  // Merged enemy by enemy with what other editors saved since (ART-9).
  const r = await saveEnemiesEditor(saver);
  etrack('save', { auto: !!isAuto, ok: !!r.ok, errors: (r.errors || []).length, first: r.ok ? undefined : String((r.errors || [])[0] || '').slice(0, 120) });
  showResult(r, isAuto ? 'Auto-saved into the game.' : 'Saved into the game. Place it in rooms with the Room editor.');
  if (r.ok) { setDirty(edits !== mark); renderList(); if (r.conflictText) toast(r.conflictText, 9000); else if (!isAuto) toast('Saved.'); }
  else { const s = $('#state'); if (s) s.innerHTML = '<span style="color:var(--red)">● not saved: see Checks</span>'; }
  return r.ok;
}
function help() {
  const rows = [['Ctrl+S', 'save into the game'], ['New enemy', 'make one (numbers 1–9)'], ['Enemy number', 'the key used to place it in the Room editor']];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Enemy editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:540px' }, 'Pick a drawing, pick how it moves as a picture card, then set its name, health, speed and damage. The preview in the middle uses the game’s own movement code, with the hero standing nearby. Save puts it into the game; place it in a room with the Room editor (Your enemies), using its number. Drawings are made in the Art editor. An enemy placed in a room cannot be deleted or renumbered here until you erase it there.'),
    h('div', { class: 'row' }, h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

// --- boot ------------------------------------------------------------------------------------------------
async function boot() {
  startIcons();
  startTracking('enemies', () => ({ enemy: glyph }));
  [data, GAME] = await Promise.all([loadData(), loadGameSprites()]);
  GAME = { ...GAME };
  saver = enemiesSaver(() => data);
  pvCtx = $('#preview').getContext('2d');
  $('#new').onclick = () => newEnemy();
  $('#save').onclick = () => save();
  $('#help').onclick = help;
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
  const up = await serverUp();
  const srv = $('#server');
  if (srv) srv.innerHTML = up ? '<span style="color:var(--green)">dev server: saving on</span>' : '<span style="color:var(--red)">dev server not found: Export only</span>';
  $('#save').disabled = !up;
  if (!up) { const lbl = $('#autosave'); if (lbl) lbl.closest('label').hidden = true; }
  setDirty(false);
  if (up) auto = autoSaver(() => save(true));
  addEventListener('focus', refreshDrawings);
  const want = /enemy=([1-9])/.exec(location.hash);
  const first = want && data.foes[want[1]] ? want[1] : Object.keys(data.foes).sort()[0] || null;
  glyph = first;
  renderList(); renderSettings(); spawnPreview();
  askedFor(location.hash);
  addEventListener('hashchange', () => {
    if (/copy=/.test(location.hash)) { askedFor(location.hash); return; }
    const w = /enemy=([1-9])/.exec(location.hash);
    if (w && w[1] !== glyph && data.foes[w[1]]) select(w[1]);
  });
  requestAnimationFrame(previewLoop);
  drawPreview();
}
// Only run the page in a browser document that has this page's list (node tests import the pure
// helpers above with their DOM stubs and must not boot the page).
if (typeof document !== 'undefined' && document.querySelector && document.querySelector('#enemyList')) boot();
