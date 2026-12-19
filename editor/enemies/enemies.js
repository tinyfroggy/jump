// JUMP developer tool: the enemy editor. Turn a drawing (made in the Art editor) into a placed
// enemy: pick how it moves as a picture card, then its name, drawing, health, speed and damage.
// Saved into js/works/custom-data.js (the `foes` section) through the dev server, like the
// Art editor. The preview runs the game's real enemy update code (js/chapter/enemies.js via
// js/entities/enemy.js) on a little floor, so how it moves here is how it moves in the game.
import { $, h, toast, loadData, serverUp, loadGameSprites, frameCanvas, EMPTY, autoSaver, makeDeleteTrash, saveQueue, toastSaveText } from '../shared/common.js';
import { enemiesSaver, saveEnemiesEditor, saveEnemiesWithCopies, saveCopiedDrawing, saveCopiedFoeAndDrawing, saveFoeEraseFromRooms, adoptSavedFoeSections } from '../shared/save-paths.js';
import { createDraftStore } from '../shared/draft.js'; // reload draft (V2-coverage-1)
import { startIcons, infoTip } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { loadLivePictures, livePictureFit } from '../shared/live-pictures.js';
import { GAME_ENEMIES } from '../shared/game-things.js';
import { markBooted } from '../shared/embed.js'; // Studio presses (#new) wait for boot (BEG-1)
import { humanSpriteName } from '../shared/words.js'; // plain drawing words (BEG-6, V2-coverage-7)
import { paintKeyText } from '../shared/shortcut-table.js'; // honest press-this-key claims (V2-beginner-3)
import { confirmAction } from '../shared/confirm-dialog.js'; // shared custom dialogs (V2-coverage-4)
import { fillEmptyName } from '../shared/name-box.js'; // every save path settles an empty name (V5-content-5)
import { whileLocked } from '../shared/form-lock.js';
import { copyForEditing } from '../art/art-logic.js';
import { foeDrawFrame } from '../../js/works/custom/art-anim.js';
import { MAPS } from '../../js/works/room-maps.js';
import { createEnemy, updateEnemy, registerEnemyKind, enemyKindDef } from '../../js/entities/enemy.js';
import { updateHostiles } from '../../js/entities/hostile.js';
import { sanitizeFight, createFightState, stepFight } from '../../js/works/bosses/fight.js';
import { STEP } from '../../js/config.js';
import '../../js/chapter/enemies.js'; // registers the six proven behaviours the cards stand for
// The one foe contract (ENT-9): normalize, save shape, health cap by tier, glyph pool, delete
// guard and duplicate live in editor/shared/foe-core.js and are re-exported here for the tests
// and pages that already import them from this module.
import { clampSpeed, clampDamage, clampHealth, clampSize, nextFreeGlyph, nextFreeDigit, normalizeFoe, foeToSave, allMaps, roomsUsingGlyph, foePlacement, deleteFoeWithErase, duplicateFoe, foeHpCap, FOE_GLYPH_POOL, adoptFreshFoes, foeNameClash, duplicateFoeNames, foeSelection, sizeFit } from '../shared/foe-core.js';
export { clampSpeed, clampDamage, clampHealth, clampSize, nextFreeGlyph, nextFreeDigit, normalizeFoe, foeToSave, allMaps, roomsUsingGlyph, FOE_GLYPH_POOL };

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
let settlingName = false; // true while save() commits the filled empty name for the save in hand (V6-content-1)
let emptyNameAt = 0; // V2-COV-10: when the empty-name default last fired (its notice must survive the generic "Saved.")
let dupToastShown = ''; // V5-coverage-5: the duplicate-name Heads up last toasted, so unchanged duplicates are not re-toasted by every auto-save
let saver = null; // this editor's saves, merged with other editors' (sectionSaver, ART-9)
const queueSave = saveQueue(); // manual + auto saves never overlap (V7-persistence-4)
const frameCache = new Map();
// Copies of game drawings no save has taken yet (name -> drawing): sent with every save and
// kept in the reload draft until one of them succeeds.
const unsavedDrawings = {};
const drawingsInUse = () => Object.fromEntries(Object.entries(unsavedDrawings).filter(([n]) => Object.values(data.foes).some(f => f.sprite === n)));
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
// Reload draft (shared/draft.js, the Rooms rules): unsaved foes kept in this browser only
// while dirty, adopted at boot only if the saved foes are still exactly what the draft was
// taken against, cleared by any successful save.
const DRAFT_SECTIONS = ['foes'];
let draftStore = null; // owns the saved marker (draft.js): advanced only to what a save SENT (V3-PER-1)
function draftPayload() { return { savedSnapshot: draftStore.savedSnapshot, sections: { foes: data.foes }, extra: { glyph: draftGlyph || glyph, drawings: unsavedDrawings, trash: foeTrash.pending ? JSON.parse(JSON.stringify(foeTrash.pending)) : null } }; } // glyph = the foe being EDITED when the draft began (V3-coverage-4)
let draftGlyph = null; // the foe the current draft's edits belong to; captured at first dirtying change
function scheduleDraft() { if (!draftGlyph) draftGlyph = glyph; if (draftStore) draftStore.schedule(draftPayload); }
function flushDraft() { if (!draftGlyph) draftGlyph = glyph; if (draftStore) draftStore.flush(draftPayload); } // creation is durable NOW (V2-beginner-5)
function setDirty(v) {
  dirty = v; if (v) edits++;
  const el = $('#state'); if (el) el.innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>';
  if (v && auto && !settlingName) auto.poke();
  if (v) scheduleDraft();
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
  const copyLine = g => g.own
    ? 'look + health; moves like a ' + movementOf(g.base).label.toLowerCase() + ' one (its own moves are its alone)'
    : movementOf(g.base).label;
  const fromGame = [h('h2', { class: 'list-head', 'data-icon': 'tiles' }, 'From the game'),
    h('div', { class: 'hint' }, 'Click one to make your own enemy from it: its look and health, ready to change. Ones marked "moves like" borrow a simpler movement (the original\'s own moves can\'t be copied).'),
    ...Object.entries(GAME_ENEMIES).map(([gl, g]) => {
      const s = GAME[g.sprite];
      return h('div', { class: 'item game', role: 'button', tabindex: '0', title: `${g.name}: ${g.blurb} Click to make your own copy (${copyLine(g)}).`, onclick: () => copyFromGame(gl), onkeydown: e => { if (e.key === 'Enter') copyFromGame(gl); } },
        s ? thumb(frameCanvas(s, 0), 40) : livePictureFit(`foe:${g.sprite}`, 40) || h('span', {}, '?'), // code-drawn ones: the game's art
        h('span', {}, h('b', {}, g.name), h('div', { class: 'sub' }, `${g.hp} health · ${copyLine(g)}`), h('div', { class: 'sub' }, `make my own`)));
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
    const tierBadge = f.tier === 'boss' ? h('span', { class: 'badge' }, 'BOSS') : f.tier === 'mini' ? h('span', { class: 'badge' }, 'MINI-BOSS') : '';
    return h('div', { class: 'item' + (d === glyph ? ' on' : ''), onclick: () => select(d), title: `${f.tier === 'enemy' ? 'Enemy' : f.tier === 'mini' ? 'Mini-boss' : 'Boss'} ${d}: ${f.name}` },
      pic,
      h('span', {}, h('b', {}, f.name), tierBadge, h('div', { class: 'sub' }, `Enemy ${d} · ${movementOf(f.base).label}`), h('div', { class: 'sub' }, bits.join(' · '))),
      h('button', { class: 'ic', 'data-icon': 'copy', title: `Duplicate “${f.name}” (same drawing and fight, new number)`, onclick: ev => { ev.stopPropagation(); duplicateEnemy(d); } }, 'Duplicate'));
  }), ...fromGame);
}

// --- settings -----------------------------------------------------------------------------------------
// The lines besides the name box that repeat the name; showName keeps them current (V5-beginner-3).
const paintHint = name => `This is the key that paints it in the Room editor — ${paintKeyText(glyph, name, { ownFoes: Object.keys(data.foes) })}. You can have up to ${FOE_GLYPH_POOL.length} of your own (numbers and letters).`;
const previewLine = (f, mv) => `${f.name} · ${mv.label}. ${mv.blurb} (moving with the game's own movement code)`;
function showName() {
  const f = cur(); if (!f) return;
  const key = $('#paintHint'); if (key) key.textContent = paintHint(f.name);
  const pv = $('#previewHint'); if (pv && pvEnemy) pv.textContent = previewLine(f, movementOf(f.base));
}
function renderSettings() {
  const box = $('#settings'); if (!box) return;
  const f = cur();
  if (!f) { box.replaceChildren(h('div', { class: 'hint' }, 'Pick an enemy on the left, or make a new one.')); spawnPreview(); return; }
  const mv = movementOf(f.base);
  const nameIn = h('input', { id: 'foeName', value: f.name, style: 'width:170px', title: 'Its name (a boss shows it on its health bar)', 'aria-label': 'Enemy name' });
  const clashHint = h('div', { class: 'hint' });
  const refreshClash = () => { const c = foeNameClash(data.foes, nameIn.value, glyph); clashHint.textContent = c ? `Another of your enemies is already called “${nameIn.value.trim()}” (glyph ${c}) — both will show that name in brushes. Rename one of them.` : ''; clashHint.style.color = c ? 'var(--gold)' : ''; };
  nameIn.addEventListener('input', () => { emptyNameAt = 0; commit({ name: nameIn.value }); renderList(); refreshClash(); showName(); });
  refreshClash();
  nameIn.addEventListener('change', () => {
    const clash = foeNameClash(data.foes, nameIn.value, glyph);
    if (clash) toast(`Another of your enemies is already called “${nameIn.value.trim()}” (glyph ${clash}) — both will show that name in brushes. Rename one of them.`, 6000);
  });
  // V2-coverage-10: leaving the name empty used to save silently as "Enemy" (foeToSave's
  // default) with no notice. Say plainly what happened, on the change that settles it, and
  // show the name. save() below repeats the guard for Ctrl+S and auto-save, which save
  // while the box still has the focus.
  nameIn.addEventListener('change', () => {
    if (!nameIn.value.trim()) {
      commit({ name: 'Enemy' });
      nameIn.value = 'Enemy';
      showName();
      emptyNameAt = Date.now();
      toast('A name can’t be empty, so this enemy is called “Enemy” — type a new name.', 4500);
      return;
    }
    nameIn.value = data.foes[glyph].name;
  });
  const digitSel = h('select', { id: 'foeDigit', 'aria-label': 'Paint key (a number or a letter)', title: 'The key that paints this enemy in a room (digits 1-9 first, then spare letters)' },
    [...FOE_GLYPH_POOL].filter(d => d === glyph || !data.foes[d]).map(d => h('option', { value: d, selected: d === glyph }, d)));
  digitSel.addEventListener('change', () => moveDigit(digitSel.value));
  // Drawing picker: thumbnails of the user's drawings, each badged with its pixel size (ENT-11).
  const dimsOf = spr => { const fr = spr && spr.frames && spr.frames[0]; return fr && fr[0] ? [fr[0].length, fr.length] : null; };
  const drawings = Object.keys(data.sprites).sort();
  const drawKids = drawings.length ? drawings.map(n => {
    const c = thumb(frameCanvas(data.sprites[n], 0), 44);
    const d = dimsOf(data.sprites[n]);
    return h('button', { class: 'drawPick' + (n === f.sprite ? ' on' : ''), title: d ? `${n} (${d[0]} × ${d[1]})` : n, onclick: () => { commit({ sprite: n }); renderSettings(); renderList(); spawnPreview(); } }, c, h('span', {}, humanSpriteName(n)), d ? h('span', { class: 'sub' }, `${d[0]}×${d[1]}`) : '');
  }) : [h('div', { class: 'hint' }, 'No drawings yet: your enemy will wear a borrowed game look until you draw one.')];
  // Size-fit coach (ENT-11): the chosen drawing against the base movement's own picture.
  const fitLine = (() => {
    const mine = dimsOf(spriteFrames(f.sprite)), baseSpr = GAME[BASE_GAME_SPRITE[f.base]], base = dimsOf(baseSpr);
    if (!mine || !base) return null;
    const baseName = (Object.values(GAME_ENEMIES).find(g => g.sprite === BASE_GAME_SPRITE[f.base]) || {}).name || 'game';
    const fit = sizeFit(mine, base, baseName);
    return h('div', { class: 'hint', style: fit.odd ? 'color:var(--gold)' : '' }, fit.text);
  })();
  const drawBox = h('div', {}, h('div', { class: 'drawGrid' }, ...drawKids), fitLine || '',
    h('div', { class: 'row' }, h('a', { href: '../art/', 'data-icon': 'image', title: 'Open the Art editor in another tab' }, 'Draw a new one in the Art editor'),
      h('button', { 'data-icon': 'refresh', title: 'Get the newest drawings saved by the Art editor (your enemy is kept)', onclick: refreshDrawings }, 'Newest')));
  // Movement cards.
  const moveBox = h('div', { class: 'moveGrid' }, ...MOVEMENTS.map(m => {
    const pic = document.createElement('span'); pic.innerHTML = m.svg;
    return h('button', { class: 'moveCard' + (m.base === f.base ? ' on' : ''), title: m.label, onclick: () => { commit({ base: m.base, air: isAirBase(m.base) }); etrack('movement', { base: m.base }); renderSettings(); renderList(); spawnPreview(); } },
      pic.firstChild, h('span', { class: 'mvLabel' }, m.label), h('span', { class: 'mvBlurb' }, m.blurb));
  }));
  const cap = foeHpCap(f);
  const hpIn = h('input', { type: 'number', id: 'foeHp', min: 1, max: cap, value: f.hp, 'aria-label': 'Health', title: `How many hits to beat it (a sword hit does 1). As a ${f.tier === 'enemy' ? 'plain enemy' : f.tier} it can have 1 to ${cap} health.` });
  hpIn.addEventListener('change', () => {
    const want = Math.round(Number(hpIn.value));
    commit({ hp: hpIn.value });
    hpIn.value = data.foes[glyph].hp;
    if (Number.isFinite(want) && want > cap) toast(`Health capped at ${cap} for a ${f.tier === 'enemy' ? 'plain enemy' : f.tier} — make it a Mini-boss or Boss for up to 999.`, 4500);
    renderList();
  });
  // Tier picker (ENT-8/BEG-10): three picture cards replace the Boss checkbox. Switching tier
  // never destroys a fight plan (ENT-2): it stays dormant until the tier is Boss again.
  const TIERS = [
    { tier: 'enemy', label: 'Enemy', blurb: 'No health bar. Up to 99 health.' },
    { tier: 'mini', label: 'Mini-boss', blurb: 'Health bar with its name. Can keep a heart piece. Up to 999 health.' },
    { tier: 'boss', label: 'Boss', blurb: 'Health bar, and a fight plan (Boss editor). Up to 999 health.' },
  ];
  const tierBtns = TIERS.map(t => h('button', {
    class: 'moveCard' + (f.tier === t.tier ? ' on' : ''), title: t.blurb,
    onclick: () => { commit({ tier: t.tier, boss: t.tier !== 'enemy' }); renderSettings(); renderList(); spawnPreview(); },
  }, h('span', { class: 'mvLabel' }, t.label), h('span', { class: 'mvBlurb' }, t.blurb)));
  const tierBox = h('div', { class: 'moveGrid' }, ...tierBtns);
  const rewardSel = f.tier === 'mini' ? h('select', { id: 'foeReward', 'aria-label': 'Reward', title: 'What it leaves behind when beaten', onchange: () => { commit({ reward: rewardSel.value === 'vessel' ? 'vessel' : undefined }); } },
    h('option', { value: '', selected: !f.reward }, 'No reward'),
    h('option', { value: 'vessel', selected: f.reward === 'vessel' }, 'A heart piece where it falls')) : null;
  const dormantNote = [
    f.hpDormant ? h('div', { class: 'hint', style: 'color:var(--gold)' }, `Health ${f.hpDormant} is kept dormant: as a ${f.tier} it plays at ${cap}; make it a mini-boss or boss and ${f.hpDormant} is its health again. Nothing is lost.`) : '',
    f.reward && f.tier !== 'mini' ? h('div', { class: 'hint', style: 'color:var(--gold)' }, 'Its heart-piece reward is kept dormant until it is a mini-boss again.') : '',
    f.tier !== 'enemy' ? h('div', { class: 'hint' }, `Place it by painting glyph ${glyph} in a room (Room editor › Your enemies). The game's own bosses are a different door: Room editor › Boss, in the room itself.`) : '',
  ].filter(Boolean);
  const fightNote = f.fight && f.tier !== 'boss'
    ? h('div', { class: 'hint', style: 'color:var(--gold)' }, `It has a fight plan (${f.fight.phases ? f.fight.phases.length : 0} phase${f.fight.phases && f.fight.phases.length > 1 ? 's' : ''}), kept but unused while it is a ${f.tier}. Make it a Boss to use it again — nothing is lost.`)
    : null;
  const sizeSel = h('select', { id: 'foeSize', 'aria-label': 'Size', title: 'How big it is drawn and its body is' },
    [1, 2, 3, 4].map(n => h('option', { value: n, selected: n === f.size }, n === 1 ? '1× (as drawn)' : `${n}× bigger`)));
  sizeSel.addEventListener('change', () => { commit({ size: +sizeSel.value }); renderList(); spawnPreview(); });
  const airIn = h('input', { type: 'checkbox', id: 'foeAir', title: 'Drawn in the middle of its square, floating, instead of standing on the floor' });
  airIn.checked = f.air;
  airIn.addEventListener('change', () => { commit({ air: airIn.checked }); spawnPreview(); });
  // Speed.
  const speedVal = h('span', {}, `${f.speed}×`);
  const speedIn = h('input', { type: 'range', id: 'foeSpeed', min: 0.5, max: 2, step: 0.1, value: f.speed, 'aria-label': 'Speed', title: 'How fast it moves (for a shooter: how fast it shoots)' });
  speedIn.addEventListener('input', () => { speedVal.textContent = `${clampSpeed(speedIn.value)}×`; if (pvEnemy) pvEnemy.speedMul = clampSpeed(speedIn.value); });
  speedIn.addEventListener('change', () => { commit({ speed: speedIn.value }); renderList(); spawnPreview(); });
  // Damage.
  const pod = f.base === 'pod';
  const dmgBtns = [1, 2, 3].map(n => h('button', { class: (f.damage === n ? 'on' : ''), disabled: pod || undefined, title: pod ? 'This one never hurts you on touch' : `Hurts you by ${n} when it touches you`, onclick: () => { commit({ damage: n }); renderSettings(); renderList(); if (pvEnemy) pvEnemy.damage = n; } }, String(n)));
  // Placed-in chips (ENT-14): where this foe is used, with counts, right in its settings.
  const placed = foePlacement(data, glyph, MAPS);
  const placedLine = placed.length
    ? h('div', { class: 'row' }, h('label', {}, 'Placed in'), ...placed.slice(0, 8).map(id => {
        const n = (mapsNow()[id] || []).join('').split(glyph).length - 1;
        return h('a', { class: 'chip', href: `../rooms/#room=${id}`, title: `Open ${id} in the Room editor` }, `${id} ×${n}`);
      }), placed.length > 8 ? h('span', { class: 'hint' }, `+${placed.length - 8} more`) : '')
    : h('div', { class: 'hint' }, 'Not placed in any room yet: paint it with the Room editor › Your enemies.');
  box.replaceChildren(
    h('div', { class: 'row' }, h('label', {}, 'Name'), nameIn, infoTip('A boss shows it on its health bar.')),
    clashHint,
    h('div', { class: 'row' }, h('label', {}, 'Number'), digitSel, infoTip('The key that paints it in rooms (1-9 are keys; later letters are clicked brushes). It cannot change while rooms use the old key.')),
    h('div', { class: 'hint', id: 'paintHint' }, paintHint(f.name)),
    placedLine,
    h('h2', { 'data-icon': 'crown' }, 'Enemy, mini-boss or boss'),
    tierBox,
    ...dormantNote,
    fightNote || '',
    rewardSel ? h('div', { class: 'row' }, h('label', {}, 'Reward'), rewardSel, infoTip('A mini-boss can keep a heart piece where it falls.')) : '',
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
    h('div', { class: 'row' }, h('label', {}, 'Health'), hpIn, infoTip(`A sword hit does 1. As a ${f.tier === 'enemy' ? 'plain enemy' : f.tier}: 1 to ${cap} health.`)),
    h('div', { class: 'row' }, h('label', {}, 'Size'), sizeSel, h('label', { class: 'tog' }, airIn, 'Floats in air')),
    h('div', { class: 'row', style: 'margin-top:10px' },
      h('button', { 'data-icon': 'copy', title: 'Make a copy with a new paint key (same drawing and fight)', onclick: () => duplicateEnemy(glyph) }, 'Duplicate'),
      h('button', { class: 'danger', 'data-icon': 'trash', title: 'Remove this enemy from the game', onclick: deleteEnemy }, 'Delete this enemy')));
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
  renderList(); renderSettings(); toast(`Its paint key is now ${glyph}. ${paintKeyText(glyph, '', { ownFoes: Object.keys(data.foes) })}.`);
}
function duplicateEnemy(from) {
  const r = duplicateFoe(data.foes, from);
  if (!r) return toast(`All ${FOE_GLYPH_POOL.length} enemy paint keys are in use: delete one first.`);
  data.foes[r.glyph] = r.foe;
  etrack('duplicate_enemy', { from, digit: r.glyph });
  glyph = r.glyph;
  setDirty(true);
  flushDraft();
  select(r.glyph);
  toast(`“${r.foe.name}” made with paint key ${r.glyph} — same drawing${r.foe.fight ? ' and fight plan' : ''}, ready to change.`);
}
// Delete recovery (V2-coverage-5): an unplaced delete stashes the foe so the next Ctrl+Z
// brings it back (shared makeDeleteTrash, as in Bosses); a placed erase-delete has already
// saved to the server, so its toast names History as the way back instead.
const cloneFoe = o => JSON.parse(JSON.stringify(o));
const foeTrash = makeDeleteTrash({
  label: e => `Enemy ${e.glyph} ("${e.foe.name || 'Enemy'}")`,
  canRestore: e => !data.foes[e.glyph],
  restore: e => {
    data.foes[e.glyph] = cloneFoe(e.foe);
    glyph = e.glyph;
    setDirty(true);
    select(e.glyph);
    toast(`Enemy ${e.glyph} ("${e.foe.name || 'Enemy'}") is back.`, 4000);
  },
});

// Deleting (ENT-3): a placed foe's glyph must never be left painted in a room with no definition
// (every save then fails). The only destructive path erases it from those rooms first, in the
// same edit, and says so before it happens.
async function deleteEnemy() {
  if (!glyph || !data.foes[glyph]) return;
  const where = foePlacement(data, glyph, MAPS), nm = data.foes[glyph].name || 'Enemy', gone0 = glyph;
  const finishDelete = () => {
    const gone = gone0;
    delete data.foes[gone];
    etrack('delete_enemy', { digit: gone });
    const next = Object.keys(data.foes).sort()[0] || null;
    glyph = null;
    setDirty(true);
    select(next);
    // No toast here: the unplaced path's trash.stash already named the way back.
  };
  if (where.length) {
    const dlg = $('#dlg');
    dlg.replaceChildren(h('h3', {}, `Delete “${nm}”?`),
      h('p', {}, `Enemy ${gone0} is placed in: ${where.join(', ')}. Deleting it alone would leave those rooms broken (every save would fail).`),
      h('p', { class: 'hint' }, 'You can erase it from those rooms and delete it in one step — the rooms and the deletion save together, so both land or neither does. Or erase it there yourself in the Room editor first.'),
      h('div', { class: 'row' },
        h('button', { class: 'danger', onclick: async () => {
          dlg.close();
          // V1-entities-1: this editor's saver owns only `foes`, so the erased rooms must ride
          // in the SAME save (saveFoeEraseFromRooms over the newest saved data) — otherwise the
          // gate refuses the deletion and the foe resurrects on reload.
          const fresh = await loadData().catch(() => null);
          deleteFoeWithErase(data, gone0, MAPS);
          etrack('delete_enemy_erased', { digit: gone0, rooms: where.join(',') });
          const sentSnapshot = draftStore ? draftStore.beginSave(data) : null;
          const sentFoes = JSON.parse(JSON.stringify(data.foes));
          const mark = edits;
          const res = fresh && saver ? await saveFoeEraseFromRooms(saver, fresh, gone0, MAPS, sentFoes) : null;
          const r = res && res.r;
          if (r && r.ok) {
            adoptSavedFoeSections(data, r, res.sent);
            if (draftStore) draftStore.markSavedTo(saver.base, sentSnapshot);
            if (edits === mark) { if (draftStore) { draftStore.clear(); draftGlyph = null; } setDirty(false); }
            else { setDirty(true); flushDraft(); }
            const next = Object.keys(data.foes).sort()[0] || null;
            glyph = null; select(next);
            const deletedText = edits === mark
              ? `Enemy ${gone0} deleted, and erased from ${where.join(', ')}. Saved. History in the Art or Room editor can bring back an earlier saved copy.`
              : `Enemy ${gone0} deleted, and erased from ${where.join(', ')}. Saved — but changes made while saving are not in yet; they save next.`;
            // V8-persistence-1: fresh server warnings (and any erased-placement conflict) ride in this toast.
            toastSaveText(r, [deletedText, r.conflictText].filter(Boolean).join('\n'), r.conflictText ? 9000 : 7000);
          } else {
            if (fresh) { data.foes = fresh.foes; data.rooms = fresh.rooms; data.overrides = fresh.overrides; }
            glyph = gone0; renderList(); renderSettings(); spawnPreview();
            showErr(`Erase-and-delete did not save (${(r && r.errors && r.errors[0]) || 'no server'}). Nothing was changed — the enemy is back. Check the dev server, then try again.`);
            toast('Erase-and-delete did not save: nothing was changed.', 6000);
          }
        } }, `Erase from ${where.join(', ')} and delete`),
        h('button', { onclick: () => dlg.close() }, 'Keep it')));
    dlg.showModal();
    return;
  }
  if (!(await confirmAction({ title: `Delete “${nm}”?`, message: `Enemy ${gone0} (“${nm}”) is not placed in any room. Delete it? Press Ctrl+Z straight away to bring it back.`, confirmLabel: 'Delete enemy', cancelLabel: 'Keep it', danger: true }))) return;
  foeTrash.stash({ glyph: gone0, foe: cloneFoe(data.foes[gone0]) });
  finishDelete();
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
// V5-beginner-11: see whileLocked.
const locked = (saying, make) => whileLocked([$('main'), $('#new')], () => { toast(saying, 8000); return make(); });
function newEnemy() { return locked('Making a new enemy…', makeEnemy); }
function copyFromGame(gl) { return locked('Making your copy…', () => makeCopy(gl)); }
async function makeEnemy() {
  // V2-beginner-2: never allocate a glyph another editor just saved (e.g. a mini-boss from the
  // Bosses editor) — adopt the newest saved foes first so the pool we pick from is current.
  const fresh = await loadData().catch(() => null);
  if (fresh) adoptFreshFoes(data, fresh.foes);
  const d = nextFreeGlyph(data.foes);
  if (!d) return toast(`All ${FOE_GLYPH_POOL.length} enemy paint keys (${FOE_GLYPH_POOL}) are in use: delete one first.`);
  // A kind-appropriate first drawing (ENT-11/BEG-10): an enemy drawing if there is one, never
  // simply the alphabetically first (which could be a huge boss picture).
  const names = Object.keys(data.sprites).sort();
  const sprite = names.find(n => (data.sprites[n] || {}).kind === 'enemy') || names.find(n => (data.sprites[n] || {}).kind !== 'boss') || names[0] || '';
  data.foes[d] = foeToSave({}, { name: 'New enemy', base: 'crawler', hp: 3, sprite, air: false, size: 1, speed: 1, damage: 1 });
  etrack('new_enemy', { digit: d });
  glyph = d; // the draft (and its reopen selection) belongs to the NEW foe (V4-PER-2)
  setDirty(true);
  flushDraft(); // a brand-new enemy survives closing the window right now, autosave or not
  select(d);
  toast(`Enemy ${d} made. Pick its drawing and how it moves, then watch it move in the middle. Paint it in rooms — ${paintKeyText(d, '', { ownFoes: Object.keys(data.foes) })}.`);
}
// Your own enemy from one of the game's: a copy of its drawing, its behaviour's base, its health
// and whether it floats. Drawing and foe save together in one save (ENT-16): the old split saved
// the drawing at once but left the foe to auto-save seconds later, so closing the tab in between
// orphaned the drawing and lost the foe.
async function makeCopy(gl) {
  const g = GAME_ENEMIES[gl];
  if (!g) return toast('That is not one of the game\'s enemies.');
  const d = nextFreeGlyph(data.foes);
  if (!d) return toast(`All ${FOE_GLYPH_POOL.length} enemy paint keys (${FOE_GLYPH_POOL}) are in use: delete one first.`);
  let sprite = '', latest = null, drawnName = null, drawnSprite = null;
  const src = GAME[g.sprite];
  if (src && src.frames && src.frames[0]) {
    latest = await loadData();
    let n = `my_${g.sprite.replace(/^wk_/, '')}`, i = 2;
    while (Object.hasOwn(latest.sprites, n) || Object.hasOwn(data.sprites, n)) n = `my_${g.sprite.replace(/^wk_/, '')}_${i++}`;
    const { sprite: copy } = copyForEditing(src, { allowGameFlash: true });
    copy.kind = 'enemy';
    drawnName = n; drawnSprite = copy; sprite = n;
    data.sprites[n] = copy;
  }
  if (!sprite) sprite = Object.keys(data.sprites).sort()[0] || '';
  if (drawnName) unsavedDrawings[drawnName] = drawnSprite;
  let notSaved = false, copyResult = null;
  data.foes[d] = foeToSave({}, { name: `My ${g.name}`, base: g.base, hp: g.hp, sprite, air: !!g.air, size: 1, speed: 1, damage: 1 });
  etrack('copy_game_enemy', { from: gl, digit: d });
  glyph = d;
  setDirty(true);
  if (drawnName) {
    const sentSnapshot = draftStore ? draftStore.beginSave(data) : null;
    const mark = edits;
    // This page's drawing list is as old as its load: take the newest saved one first (plus any
    // copy not saved yet), or this save writes old drawings over newer ones from the Art editor.
    data.sprites = { ...latest.sprites, ...drawingsInUse() };
    frameCache.clear();
    const r = copyResult = await (saver ? saveCopiedFoeAndDrawing(saver, latest && latest.sprites, data.sprites) : saveCopiedDrawing(latest || data, drawnName, drawnSprite));
    if (r.ok) delete unsavedDrawings[drawnName];
    if (!r.ok) { notSaved = true; flushDraft(); }
    else if (saver) {
      // V4-PER-1(b): this side save changes what is saved on disk, so the draft marker
      // must advance to the adopted saved state through the store, like any save.
      if (draftStore) draftStore.markSavedTo(saver.base, sentSnapshot);
      if (edits === mark) { if (draftStore) { draftStore.clear(); draftGlyph = null; } setDirty(false); }
      else { setDirty(true); flushDraft(); }
    } else flushDraft(); // sprites-only fallback: the foe itself is NOT saved yet — keep it dirty and drafted
  }
  select(d);
  if (notSaved) return toast(`Enemy ${d} is made but not saved yet (is the dev server running?): press Save to keep it in the game.`, 7000);
  toastSaveText(copyResult, `Enemy ${d}: your own ${g.name}${g.own ? ` (it moves like a ${movementOf(g.base).label.toLowerCase()} one: the ${g.name}'s own moves are its alone)` : ''}. Change anything; redraw it in Art.`, 6500); // fresh server warnings ride along (V7-persistence-2)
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
  if (d !== glyph) emptyNameAt = 0; // the empty-name notice belongs to the enemy it named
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
  // A boss with a fight plan preview-runs its real fight here too (ENT-12), not just its base.
  const plan = f.tier === 'boss' ? sanitizeFight(f.fight) : null;
  registerEnemyKind('editor_preview_foe', { ...def, speedMul: f.speed, damage: f.damage, w: def.w * f.size, h: def.h * f.size, hp: f.hp, boss: f.tier !== 'enemy' });
  const airy = f.air;
  const e = createEnemy({ kind: 'editor_preview_foe', x: 180, bottom: airy ? PREV_FLOOR - 84 : PREV_FLOOR });
  e.base = f.base; // its tagged runs name states by behaviour (art-anim.js foeAnimState, ART-1)
  if (plan) {
    e.air = airy; e.size = f.size; e.maxHp = f.hp;
    e.fightPhases = plan; e.fightSt = createFightState(plan);
  }
  pvWorld = {
    level: makePreviewLevel(),
    player: previewPlayer(),
    enemies: [e], hostiles: [], stats: {}, sword: { slash: null },
    effects: { particle() {}, addShake() {}, spawn() {} },
  };
  pvEnemy = e; pvAge = 0; pvAcc = 0;
  const mv = movementOf(f.base);
  if (hint) hint.textContent = previewLine(f, mv);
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
  // Its body (hit box), the same outline the Art preview shows (ENT-11): the drawing can be far
  // bigger than the body it fights with, and this makes that visible at a glance.
  g.strokeStyle = '#88fffa'; g.lineWidth = 1.5; g.strokeRect(Math.round(e.x) + 0.5, Math.round(e.y) + 0.5, e.w, e.h);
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
    // The boss branch steps the fight directly (updateEnemy owns the animT advance, so it must
    // be replaced here -- V1-ARTANIM-1: without it the spawn window never expires and the
    // tagged preview freezes on its spawn run, exactly as bosses.js previewStep avoids).
    if (pvEnemy.fightPhases) { pvEnemy.animT += STEP; stepFight(pvWorld, pvEnemy, STEP); updateHostiles(pvWorld, STEP); }
    else updateEnemy(pvWorld, pvEnemy, STEP);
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
async function saveNow(isAuto) {
  // V2-COV-10, V5-content-5: Ctrl+S and auto-save run before the name box blurs, and the
  // data already says "Enemy" (foeToSave's default), so the box is what shows it is empty.
  if (glyph && data.foes[glyph] && fillEmptyName($('#foeName'), 'Enemy')) {
    // V6-content-1: this save already carries the filled name, so the commit must not queue
    // another auto-save that repeats it seconds later.
    settlingName = true; commit({ name: 'Enemy' }); settlingName = false;
    showName();
    emptyNameAt = Date.now();
    toast('A name can’t be empty, so this enemy is called “Enemy” — type a new name.', 4500);
    renderList();
  }
  // An auto-save queued behind a save that just landed everything has nothing to send
  // (V7-persistence-4): the settle above still dirties it when it filled a name.
  if (isAuto && !dirty) return true;
  const dups = duplicateFoeNames(data.foes);
  const dupText = dups.length ? `Heads up: ${dups.map(d => `“${d.name}” (glyphs ${d.glyphs.join(', ')})`).join('; ')} share one name — brushes will show that name more than once.` : '';
  const dupShownNow = !!dupText && dupText !== dupToastShown;
  if (!dupText) dupToastShown = '';
  else if (dupShownNow) { toast(dupText, 7000); dupToastShown = dupText; }
  const mark = edits;
  const startedAt = Date.now();
  const el = $('#msg'); if (el) el.textContent = isAuto ? 'Auto-saving…' : 'Saving…';
  // Merged enemy by enemy with what other editors saved since (ART-9).
  const drawings = drawingsInUse();
  const latest = Object.keys(drawings).length ? await loadData().catch(() => null) : null;
  const sentSnapshot = draftStore ? draftStore.beginSave(data) : null; // what this save sends; edits during the flight stay unsaved (V3-PER-1)
  const r = latest ? await saveEnemiesWithCopies(saver, drawings, latest.sprites) : await saveEnemiesEditor(saver);
  etrack('save', { auto: !!isAuto, ok: !!r.ok, errors: (r.errors || []).length, first: r.ok ? undefined : String((r.errors || [])[0] || '').slice(0, 120) });
  showResult(r, isAuto ? 'Auto-saved into the game.' : 'Saved into the game. Place it in rooms with the Room editor.');
  if (r.ok) {
    if (latest) for (const n of Object.keys(drawings)) delete unsavedDrawings[n];
    if (draftStore) draftStore.markSavedTo(saver.base, sentSnapshot);
    if (edits === mark && draftStore) { draftStore.clear(); draftGlyph = null; }
    // V5-coverage-5: "Saved." must not replace the duplicate-name Heads up this save raised;
    // the two arrive together (the warning gets its full showing, with the confirmation).
    // V2-COV-10: the empty-name notice rides in the same toast (its age counts to when the
    // save started, so a slow reply cannot lose it). V7-persistence-2: fresh server warnings
    // ride along too, marked shown only when this toast actually shows. V7-content-4: a clean
    // landing absorbs the pending auto-save it makes pointless.
    setDirty(edits !== mark); renderList();
    if (edits === mark && auto) auto.absorb();
    const emptyText = emptyNameAt && startedAt - emptyNameAt < 8000 ? 'A name can’t be empty, so this enemy is called “Enemy” — type a new name.' : '';
    const main = r.conflictText ? r.conflictText
      : !isAuto ? [`Saved.${dupText ? ` ${dupText}` : ''}`, emptyText].filter(Boolean).join('\n')
      : [dupShownNow ? dupText : '', emptyText].filter(Boolean).join('\n');
    if (main || r.freshWarnings) toastSaveText(r, main, r.conflictText ? 9000 : 7000);
  }
  else { const s = $('#state'); if (s) s.innerHTML = '<span style="color:var(--red)">● not saved: see Checks</span>'; }
  return r.ok;
}
// Manual and auto saves share one queue (V7-persistence-4): never two flights at once.
function save(isAuto) { return queueSave(() => saveNow(isAuto)); }
function help() {
  const rows = [['Ctrl+S', 'save into the game'], ['New enemy', 'make one (paint keys 1-9, then spare letters)'], ['Paint key', 'the number or letter that paints it in the Room editor'], ['Click / ← → in preview', 'move the hero, to feel how it behaves']];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Enemy editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:540px' }, 'Pick a drawing, pick how it moves as a picture card, then set its name, health, speed and damage. The preview in the middle uses the game’s own movement code, with the hero beside it (click the preview or use the arrow keys to move the hero). A boss fight plan runs here too. Save puts it into the game; place it in a room with the Room editor (Your enemies), using its paint key. Drawings are made in the Art editor. An enemy placed in a room cannot be deleted or renumbered here until you erase it there.'),
    h('div', { class: 'row' }, h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

// --- boot ------------------------------------------------------------------------------------------------
async function boot() {
  startIcons();
  startTracking('enemies', () => ({ enemy: glyph }));
  [data, GAME] = await Promise.all([loadData(), loadGameSprites()]);
  loadLivePictures().then(ok => { if (ok) renderList(); }); // pictures of the code-drawn enemies (the Foe Lab's)
  GAME = { ...GAME };
  saver = enemiesSaver(() => data);
  draftStore = createDraftStore('jump-editor:draft:enemies', { sections: DRAFT_SECTIONS, onFail: () => toast('Unsaved work could not be kept in this browser (storage full or blocked): with auto-save off, a reload would lose it.', 7000) });
  draftStore.init(data);
  draftStore.guardUnload(() => dirty, draftPayload);
  pvCtx = $('#preview').getContext('2d');
  // Move the preview hero (ENT-12): click the preview to step there, or use ←/→. A shooter,
  // drifter or charger only shows its interesting behaviour against a hero who moves.
  $('#preview').addEventListener('click', ev => {
    if (!pvWorld) return;
    const r = ev.currentTarget.getBoundingClientRect();
    const x = (ev.clientX - r.left) * (PREV_W / r.width);
    pvWorld.player.x = Math.max(PREV_TILE, Math.min(PREV_W - PREV_TILE - pvWorld.player.w, x - pvWorld.player.w / 2));
    drawPreview();
  });
  addEventListener('keydown', ev => {
    if (!pvWorld || !['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    if (ev.target && ev.target.closest && ev.target.closest('input, select, textarea')) return;
    ev.preventDefault();
    pvWorld.player.x = Math.max(PREV_TILE, Math.min(PREV_W - PREV_TILE - pvWorld.player.w, pvWorld.player.x + (ev.key === 'ArrowLeft' ? -24 : 24)));
    drawPreview();
  });
  $('#new').onclick = () => newEnemy();
  $('#save').onclick = () => save();
  $('#help').onclick = help;
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } });
  addEventListener('keydown', e => { if (foeTrash.key(e)) e.preventDefault(); }); // Ctrl+Z brings back a just-deleted enemy
  const up = await serverUp();
  const srv = $('#server');
  if (srv) srv.innerHTML = up ? '<span style="color:var(--green)">dev server: saving on</span>' : '<span style="color:var(--red)">dev server not found: Export only</span>';
  $('#save').disabled = !up;
  if (!up) { const lbl = $('#autosave'); if (lbl) lbl.closest('label').hidden = true; }
  setDirty(false);
  if (up) auto = autoSaver(() => save(true));
  addEventListener('focus', refreshDrawings);
  const wantGlyph = () => { const m = /enemy=([^&]+)/.exec(location.hash); if (!m) return null; try { return decodeURIComponent(m[1]); } catch { return m[1]; } };
  const want = wantGlyph();
  const first = want && data.foes[want] ? want : Object.keys(data.foes).sort()[0] || null;
  glyph = first;
  const adoptedDraft = draftStore.adopt();
  let adoptedGlyph = null; // boot-local only: the module draftGlyph is the capture-once edit tracker below
  if (adoptedDraft) {
    if (adoptedDraft.sections.foes) data.foes = adoptedDraft.sections.foes;
    for (const [n, s] of Object.entries((adoptedDraft.extra && adoptedDraft.extra.drawings) || {})) {
      if (!Object.hasOwn(data.sprites, n)) data.sprites[n] = unsavedDrawings[n] = s;
    }
    const dg = adoptedDraft.extra && adoptedDraft.extra.glyph;
    if (dg && data.foes[dg]) adoptedGlyph = dg;
    glyph = foeSelection({ hashGlyph: want, draftGlyph: adoptedGlyph, glyphs: Object.keys(data.foes).sort() }); // V3-coverage-4: resumed draft wins, hash names it below
    if (adoptedGlyph && glyph === adoptedGlyph) { try { history.replaceState(null, '', `#enemy=${encodeURIComponent(adoptedGlyph)}`); } catch { /* private mode */ } }
    // The delete trash survives the reload with the draft (V3-content-6): Ctrl+Z still
    // brings the foe back, so the delete toast's promise stays true. canRestore still
    // refuses honestly if the key was taken meanwhile.
    const dtrash = adoptedDraft.extra && adoptedDraft.extra.trash;
    if (dtrash && typeof dtrash.glyph === 'string' && dtrash.foe && typeof dtrash.foe === 'object') foeTrash.restorePending(dtrash);
    setDirty(true);
    draftGlyph = null; // the adopted draft's own capture is consumed; the next edit re-captures (V4-PER-2)
    toast('Restored your unsaved enemy work from before the reload (it was kept only in this browser). Save to keep it in the game.', 8000);
  }
  renderList(); renderSettings(); spawnPreview();
  askedFor(location.hash);
  markBooted(); // #new is bound above: a queued Studio press may land now (BEG-1)
  addEventListener('hashchange', () => {
    if (/copy=/.test(location.hash)) { askedFor(location.hash); return; }
    const w = wantGlyph();
    if (w && w !== glyph && data.foes[w]) select(w);
  });
  requestAnimationFrame(previewLoop);
  drawPreview();
}
// Only run the page in a browser document that has this page's list (node tests import the pure
// helpers above with their DOM stubs and must not boot the page).
if (typeof document !== 'undefined' && document.querySelector && document.querySelector('#enemyList')) boot();
