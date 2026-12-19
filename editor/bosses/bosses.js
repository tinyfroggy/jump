// JUMP developer tool: the boss editor. Design a custom boss's fight — 1 to 3 phases, each an
// ordered, looping list of moves picked from picture cards — and watch it in the preview arena,
// which runs the game's real fight runner (js/works/bosses/fight.js) with the hero standing still.
// Saved as `fight` on the boss foe (js/works/custom/custom.js) through saveSections({ foes }), like the
// Art editor; a boss with no fight keeps its borrowed base behaviour in the game.
import { $, h, toast, download, loadData, serverUp, loadGameSprites, frameCanvas, BEHAVIOURS, EMPTY, autoSaver, makeDeleteTrash, saveQueue, toastSaveText } from '../shared/common.js';
import { bossesSaver, saveBossesEditor, saveFoeEraseFromRooms, adoptSavedFoeSections } from '../shared/save-paths.js';
import { createDraftStore } from '../shared/draft.js'; // reload draft (V2-coverage-1)
import { startIcons, infoTip } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { loadLivePictures, livePicture } from '../shared/live-pictures.js';
import { GAME_BOSSES, GAME_BOSS_INFO } from '../shared/game-things.js';
import { openView, markBooted } from '../shared/embed.js'; // markBooted: Studio presses (#new) wait for boot (BEG-1)
import { paintKeyText } from '../shared/shortcut-table.js'; // honest press-this-key claims (V2-beginner-3)
import { confirmAction } from '../shared/confirm-dialog.js'; // shared custom dialogs (V2-coverage-4)
import { fillEmptyName } from '../shared/name-box.js'; // every save path settles an empty name (V5-content-4)
import { whileLocked } from '../shared/form-lock.js';
import { BOSS_MOVES, BOSS_MOVE_IDS, BOSS_FIGHT_LIMITS, makeMove, starterFight } from '../../js/works/bosses/moves.js';
import { sanitizeFight, createFightState, stepFight, fightNow } from '../../js/works/bosses/fight.js';
import { RoomLevel } from '../../js/chapter/room-level.js';
import { enemyKindDef } from '../../js/entities/enemy.js';
import { foeDrawFrame } from '../../js/works/custom/art-anim.js';
import { MAPS } from '../../js/works/room-maps.js';
import { foeTier, foeHpCap, nextFreeGlyph, FOE_GLYPH_POOL, normalizeFoe, foeToSave, foePlacement, deleteFoeWithErase, duplicateFoe, adoptFreshFoes, foeNameClash, duplicateFoeNames, foeSelection } from '../shared/foe-core.js';
import { updateHostiles } from '../../js/entities/hostile.js';
import '../../js/chapter/enemies.js'; // registers the base kinds, for their sizes in the preview

const AIR_BASES = new Set(['sentry', 'pod', 'drifter']);
const BASE_DIMS = { crawler: [12, 9], charger: [16, 12], bulwark: [14, 17], drifter: [10, 10], sentry: [10, 10], pod: [12, 12] };
const BODY_LABELS = {
  crawler: 'Walker', charger: 'Charger', bulwark: 'Shield walker',
  drifter: 'Floater', sentry: 'Shooter', pod: 'Pod',
};
const clone = o => JSON.parse(JSON.stringify(o));
const round2 = n => Math.round(n * 100) / 100;

let data = EMPTY(), GAME = {};
let saver = null; // this editor's saves, merged with other editors' (sectionSaver, ART-9)
const queueSave = saveQueue(); // manual + auto saves never overlap (V7-persistence-4)
let selGlyph = null, draft = null; // draft: the fight being edited, or null (use the saved one)
let selPhase = 0, previewPhase = 0, playing = true, dirty = false, saving = false;
let changeCount = 0; // every markDirty: a save only clears dirty if nothing changed while it flew (PER-9)
let auto = null, preview = null, dragMove = null, lastNow = '';
let emptyNameAt = 0; // when an empty name was last filled in: its notice must survive "Saved."
let settlingName = false; // true while settleNames() marks dirty for the save in hand (V6-content-1)
let dupToastShown = ''; // V5-coverage-5: the duplicate-name Heads up last toasted, so unchanged duplicates are not re-toasted by every auto-save

const bossGlyphs = () => Object.keys(data.foes || {}).filter(g => data.foes[g] && foeTier(data.foes[g]) !== 'enemy').sort();
const foe = () => (selGlyph && data.foes[selGlyph]) || null;
const airOf = f => !!(f.air ?? AIR_BASES.has(f.base));
const workFight = () => draft || (foe() && foe().fight) || starterFight();

// Reload draft (shared/draft.js, the Rooms rules): unsaved foes + the uncommitted fight
// draft kept in this browser only while dirty, adopted only if the saved foes are still
// exactly what the draft was taken against, cleared by any successful save.
const DRAFT_SECTIONS = ['foes'];
let draftStore = null; // owns the saved marker (draft.js): advanced only to what a save SENT (V3-PER-1)
function draftPayload() { return { savedSnapshot: draftStore.savedSnapshot, sections: { foes: data.foes }, extra: { glyph: draftGlyph || selGlyph, fightDraft: draft ? JSON.parse(JSON.stringify(draft)) : null, trash: bossTrash.pending ? JSON.parse(JSON.stringify(bossTrash.pending)) : null } }; } // glyph = the boss being EDITED when the draft began (V3-coverage-4), not whatever a later stale-hash navigation selected before the unload flush
let draftGlyph = null; // the boss the current draft's edits belong to; captured at first dirtying edit, cleared when the draft clears
function scheduleDraft() { if (!draftGlyph) draftGlyph = selGlyph; if (draftStore) draftStore.schedule(draftPayload); }
function flushDraft() { if (!draftGlyph) draftGlyph = selGlyph; if (draftStore) draftStore.flush(draftPayload); } // creation is durable NOW (V2-beginner-5)
function markDirty() {
  dirty = true; changeCount++;
  $('#state').innerHTML = '<span style="color:var(--gold)">● unsaved changes</span>';
  if (auto && !settlingName) auto.poke();
  scheduleDraft();
}
function setSaved() {
  dirty = false;
  $('#state').innerHTML = '<span style="color:var(--green)">saved</span>';
}
function cleanMove(mv) {
  const spec = BOSS_MOVES[mv.move] || BOSS_MOVES.wait;
  const out = { move: BOSS_MOVES[mv.move] ? mv.move : 'wait' };
  if (spec.nLabel) {
    let n = +mv.n;
    if (!Number.isFinite(n)) n = spec.def;
    out.n = spec.integer ? Math.max(spec.min, Math.min(spec.max, Math.round(n))) : Math.max(spec.min, Math.min(spec.max, round2(n)));
  }
  const w = +mv.wait;
  if (Number.isFinite(w) && w > 0) out.wait = Math.min(BOSS_FIGHT_LIMITS.maxPause, round2(w));
  return out;
}
function cleanFight(plan) {
  return {
    phases: (plan.phases || []).slice(0, BOSS_FIGHT_LIMITS.maxPhases).map((p, i) => ({
      from: i === 0 ? 1 : Math.max(BOSS_FIGHT_LIMITS.minFrom, Math.min(BOSS_FIGHT_LIMITS.maxFrom, round2(+p.from || 0.5))),
      moves: (p.moves || []).slice(0, BOSS_FIGHT_LIMITS.maxMoves).map(cleanMove),
    })),
  };
}
function commitDraft() {
  if (draft && foe()) foe().fight = cleanFight(draft);
  draft = null;
}
function editFight(fn) {
  const f = foe();
  if (!f) return;
  if (foeTier(f) !== 'boss') return; // V6-beginner-3: the game runs a fight plan only for a Boss (js/works/foes/roles.js) — never edit one in for a mini-boss or enemy
  if (!draft) draft = clone(workFight());
  fn(draft);
  markDirty();
  selPhase = Math.min(selPhase, draft.phases.length - 1);
  previewPhase = Math.min(previewPhase, draft.phases.length - 1);
  renderPhases(); renderPhasePick(); renderList(); resetPreview();
}

// --- boss list (picture cards) ------------------------------------------------------------------
function thumbCanvas(f) {
  const cv = document.createElement('canvas');
  cv.width = 56; cv.height = 40;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const spr = f && Object.hasOwn(data.sprites, f.sprite) ? data.sprites[f.sprite] : null;
  const img = spr && frameCanvas(spr, 0);
  if (img && img.width > 1) {
    const s = Math.max(1, Math.floor(Math.min(cv.width / img.width, cv.height / img.height)));
    g.drawImage(img, (cv.width - img.width * s) / 2, (cv.height - img.height * s) / 2, img.width * s, img.height * s);
  } else {
    g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.strokeRect(14, 8, 28, 24);
    g.fillStyle = '#f2c46d'; g.font = 'bold 16px monospace'; g.textAlign = 'center';
    g.fillText('?', 28, 26);
  }
  return cv;
}
function renderList() {
  const box = $('#list');
  const glyphs = bossGlyphs();
  if (!glyphs.length) {
    box.replaceChildren(h('div', { class: 'hint' }, 'No bosses yet. Draw a boss picture in the '));
    box.firstChild.append(h('a', { href: '../art/' }, 'Art editor'), ' then click New boss.');
    return;
  }
  box.replaceChildren(...glyphs.map(gl => {
    const f = data.foes[gl];
    const nph = f.fight && f.fight.phases ? f.fight.phases.length : 0;
    const card = h('button', { class: 'boss-card item' + (gl === selGlyph ? ' on' : ''), 'data-icon': 'skull', title: `${f.name || 'Boss'} — open this boss`, onclick: () => selectBoss(gl) },
      thumbCanvas(f),
      h('span', {}, h('span', { class: 'nm' }, f.name || 'Boss'), h('br'),
        h('span', { class: 'sub' }, `${foeTier(f) === 'mini' ? 'Mini-boss' : 'Boss'} · ${paintKeyText(gl, '', { ownFoes: Object.keys(data.foes) })} · ${f.hp} health · ${f.size || 1}× big${foeTier(f) === 'boss' ? (nph ? ` · ${nph} phase${nph > 1 ? 's' : ''}` : ' · no fight yet') : ''}`)));
    return card;
  }));
}
// The game's own bosses: not edited here (their fights are code), but you can put one in a room of
// yours or redraw it.
function renderGameBosses() {
  const box = $('#gameBosses'); if (!box) return;
  box.replaceChildren(...GAME_BOSSES.map(k => {
    const b = GAME_BOSS_INFO[k], s = GAME[b.sprite];
    const cv = document.createElement('canvas'); cv.width = 56; cv.height = 40;
    const img = (s && frameCanvas(s, 0)) || livePicture(`boss:${k}`); // code-drawn (the Vesper Regent): the game's art
    if (img) { const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; const z = Math.min(cv.width / img.width, cv.height / img.height); g.drawImage(img, (cv.width - img.width * z) / 2, (cv.height - img.height * z) / 2, img.width * z, img.height * z); }
    return h('div', { class: 'item game-boss', title: b.blurb }, cv,
      h('span', {}, h('b', {}, b.name), h('div', { class: 'sub' }, `${b.mini ? 'Mini boss · ' : ''}${b.hp} health · ${b.phases} phases · ${b.room ? `in ${b.room}` : 'no hall of its own yet'}`), h('div', { class: 'sub' }, b.blurb),
        h('div', { class: 'acts' },
          h('button', { 'data-icon': 'tiles', title: 'Make it fight in the room you have open in the Room editor (one of yours). This sets the same Boss choice as Room editor › Room › Boss — one way, reached from here too.', onclick: () => openView('rooms', { inner: `boss=${k}` }) }, 'Put in my room'),
          b.sprite ? h('button', { 'data-icon': 'pencil', title: 'Draw over its picture: yours replaces it in the game', onclick: () => openView('art', { inner: `redraw=${b.sprite}` }) }, 'Redraw') : '',
          b.room ? h('button', { 'data-icon': 'eye', title: `Open ${b.room}, its room`, onclick: () => openView('rooms', { inner: `room=${b.room}` }) }, `Open ${b.room}`) : '')));
  }));
}
function selectBoss(gl) {
  if (gl !== selGlyph) emptyNameAt = 0;
  commitDraft();
  selGlyph = gl; selPhase = 0; previewPhase = 0;
  location.hash = gl ? `boss=${encodeURIComponent(gl)}` : '';
  renderList(); renderSettings(); renderPhases(); renderPhasePick(); renderPalette(); resetPreview();
}

// --- boss settings ------------------------------------------------------------------------------
// Everywhere else that shows the name: the list, and the mini-boss line under Fight phases (V5-beginner-3).
function showName() {
  renderList();
  if (foe() && foeTier(foe()) === 'mini') { renderPhases(); renderPalette(); }
}
function renderSettings() {
  const box = $('#settings'), f = foe();
  if (!f) { box.replaceChildren(h('div', { class: 'hint' }, 'Pick New boss above (or make a boss in the Art editor first).')); return; }
  const touched = () => { markDirty(); renderList(); resetPreview(); };
  // oninput keeps exactly what the box says, empty included, so a save while typing never
  // stores an earlier partial name (V5-content-4); save() fills an empty one in.
  const nm = h('input', { id: 'bossName', value: f.name || '', style: 'width:118px', 'aria-label': 'Boss name', oninput: () => { emptyNameAt = 0; f.name = nm.value.trim(); markDirty(); showName(); refreshClash(); }, onchange: () => { const empty = !nm.value.trim(); f.name = nm.value.trim() || 'Boss'; if (empty) { nm.value = 'Boss'; emptyNameAt = Date.now(); toast('A name can’t be empty, so this boss is called “Boss” — type a new name.', 4500); } touched(); showName(); refreshClash(); const clash = !empty && foeNameClash(data.foes, f.name, selGlyph); if (clash) toast(`Another of your enemies is already called “${f.name}” (glyph ${clash}) — both will show that name. Rename one of them.`, 6000); } }); // ENT-5: a rename is an edit; V2-coverage-10: an empty name says so; V2-beginner-6: duplicate names warn
  const clashHint = h('div', { class: 'hint' });
  const refreshClash = () => { const c = foeNameClash(data.foes, f.name, selGlyph); clashHint.textContent = c ? `Another of your enemies is already called “${f.name}” (glyph ${c}) — both will show that name. Rename one of them.` : ''; if (c) clashHint.style.color = 'var(--gold)'; };
  refreshClash();
  const sprNames = Object.keys(data.sprites || {}).sort();
  const sprSel = h('select', { 'aria-label': 'Drawing', onchange: () => { f.sprite = sprSel.value; touched(); } },
    sprNames.length ? '' : h('option', { value: '' }, '(no drawings yet)'),
    ...sprNames.map(n => h('option', { value: n, selected: f.sprite === n ? '' : false, title: n }, n)));
  if (!sprNames.includes(f.sprite)) sprSel.value = f.sprite || '';
  const tier = foeTier(f), cap = foeHpCap(f);
  const hp = h('input', { type: 'number', 'aria-label': 'Health', min: 1, max: cap, value: f.hp || 60, onchange: () => { f.hp = Math.max(1, Math.min(cap, Math.round(+hp.value) || 60)); hp.value = f.hp; touched(); } });
  // Tier (ENT-8): Enemy / Mini-boss / Boss. Switching never destroys the fight plan (ENT-2) —
  // it stays dormant until the tier is Boss again. A mini-boss may keep a heart-piece reward.
  const tierSel = h('select', { 'aria-label': 'Kind', onchange: () => {
      if (nm.value.trim()) f.name = nm.value.trim(); // an unblurred name edit survives the re-render (V4-BEG-5)
      const t = tierSel.value;
      const saved = foeToSave(f, { ...normalizeFoe(f), tier: t, boss: t !== 'enemy' }); // hp untouched: above-cap health rides as hpDormant (V1-entities-2)
      data.foes[selGlyph] = saved;
      if (t === 'enemy') { draft = null; selGlyph = bossGlyphs()[0] || null; toast('Now a plain enemy: its fight plan is kept but unused (make it a Boss again any time to wake it). Find it in the Enemies editor.'); }
      else if (t === 'mini') toast('Now a mini-boss: health bar' + (saved.fight ? ', with its saved fight plan kept but unused — it will run if you make it a Boss again' : ', and no fight plan runs for a mini-boss') + '.');
      else toast('Now a boss' + (saved.fight ? ' — its kept fight plan is back.' : '. Add moves below the preview.'));
      touched(); renderSettings(); renderPhases(); renderPhasePick(); renderPalette();
    } },
    [['enemy', 'Enemy (no bar)'], ['mini', 'Mini-boss (bar + reward)'], ['boss', 'Boss (bar + fight)']].map(([v, l]) => h('option', { value: v, selected: tier === v ? '' : false }, l)));
  const rewardSel = tier === 'mini' ? h('select', { 'aria-label': 'Reward', onchange: () => { f.reward = rewardSel.value === 'vessel' ? 'vessel' : undefined; if (!f.reward) delete f.reward; touched(); } },
    h('option', { value: '', selected: !f.reward ? '' : false }, 'No reward'),
    h('option', { value: 'vessel', selected: f.reward === 'vessel' ? '' : false }, 'Heart piece where it falls')) : null;
  // Number (renumber, ENT-14): refused while rooms place the old glyph, exactly as in Enemies.
  const numSel = h('select', { 'aria-label': 'Number (paint key)', onchange: () => {
      const next = numSel.value;
      if (!next || next === selGlyph) return;
      const where = foePlacement(data, selGlyph, MAPS);
      if (where.length) { toast(`Glyph ${selGlyph} is placed in ${where.join(', ')}: erase it there first, then change its number.`, 5000); renderSettings(); return; }
      data.foes[next] = data.foes[selGlyph]; delete data.foes[selGlyph];
      const old = selGlyph; selGlyph = next;
      location.hash = `boss=${encodeURIComponent(next)}`;
      touched(); renderSettings();
      toast(`Its paint key is now ${next} (was ${old}).`);
    } }, [...FOE_GLYPH_POOL].filter(g => g === selGlyph || !data.foes[g]).map(g => h('option', { value: g, selected: g === selGlyph ? '' : false }, g)));
  const placed = foePlacement(data, selGlyph, MAPS);
  const placedLine = placed.length
    ? h('div', { class: 'row' }, h('label', {}, 'Placed in'), ...placed.slice(0, 6).map(id => h('a', { class: 'chip', href: `../rooms/#room=${id}`, title: `Open ${id} in the Room editor` }, id)), placed.length > 6 ? h('span', { class: 'hint' }, `+${placed.length - 6} more`) : '')
    : h('div', { class: 'hint' }, `Not placed in any room yet: ${paintKeyText(selGlyph, '', { ownFoes: Object.keys(data.foes) })} in the Room editor.`);
  const fightRow = f.fight
    ? h('div', { class: 'row' }, h('button', { class: 'danger', 'data-icon': 'trash', title: 'Remove the fight plan (Ctrl+Z brings it back)', onclick: async () => {
        if (!(await confirmAction({ title: 'Remove its fight plan?', message: 'The boss keeps its body style, as before. Press Ctrl+Z straight away to bring the plan back.', confirmLabel: 'Remove plan', cancelLabel: 'Keep it', danger: true }))) return;
        bossTrash.stash({ kind: 'fight', glyph: selGlyph, name: f.name, fight: clone(workFight()) });
        delete f.fight; draft = null; touched(); renderSettings(); renderPhases();
      } }, 'Remove fight plan'))
    : '';
  const size = h('select', { 'aria-label': 'Size', onchange: () => { f.size = +size.value; touched(); } },
    [1, 2, 3, 4].map(n => h('option', { value: n, selected: (f.size || 1) === n ? '' : false }, n === 1 ? '1 — small' : n === 4 ? '4 — huge' : `${n}`)));
  const body = h('select', { 'aria-label': 'Body', onchange: () => { f.base = body.value; f.air = AIR_BASES.has(f.base); touched(); renderSettings(); } },
    Object.keys(BEHAVIOURS).map(b => h('option', { value: b, selected: f.base === b ? '' : false }, BODY_LABELS[b] || b)));
  const fly = h('input', { type: 'checkbox', onchange: () => { f.air = fly.checked; touched(); renderSettings(); } });
  fly.checked = airOf(f);
  box.replaceChildren(
    h('div', { class: 'row' }, h('label', {}, 'Name'), nm, infoTip('shows on the boss health bar')),
    clashHint,
    h('div', { class: 'row' }, h('label', {}, 'Kind'), tierSel, infoTip('Enemy: no bar. Mini-boss: bar, optional reward. Boss: bar and a fight plan. Switching kind never loses a fight plan, health over the cap, or a reward — they wait dormant.')),
    rewardSel ? h('div', { class: 'row' }, h('label', {}, 'Reward'), rewardSel, infoTip('a heart piece appears where this mini-boss falls')) : '',
    h('div', { class: 'row' }, h('label', {}, 'Number'), numSel, infoTip('the key that paints it in rooms (a number or a letter); changing it is refused while rooms use the old key')),
    h('div', { class: 'hint' }, `This is the key that paints it in the Room editor — ${paintKeyText(selGlyph, '', { ownFoes: Object.keys(data.foes) })}. You can have up to ${FOE_GLYPH_POOL.length} of your own (numbers and letters).`),
    placedLine,
    h('div', { class: 'row' }, h('label', {}, 'Drawing'), sprSel, infoTip('boss drawings are about 48 × 40 (Art editor, New → Boss)')),
    h('div', { class: 'row' }, h('label', {}, 'Health'), hp, infoTip(`a sword hit does 1; a boss is usually 40 to 150 (up to ${cap} as a ${tier})`)),
    h('div', { class: 'row' }, h('label', {}, 'Size'), size, infoTip('how big it is drawn and its hit box')),
    h('div', { class: 'row' }, h('label', {}, 'Body'), body, infoTip(BEHAVIOURS[f.base] || ''), ),
    h('div', { class: 'row' }, h('label', { class: 'tog' }, fly, 'Flying'), infoTip('tick if it should hover in the air instead of walking')),
    fightRow,
    h('div', { class: 'row' },
      h('button', { 'data-icon': 'copy', title: 'Make a copy with a new paint key (same drawing and fight)', onclick: () => {
        const r = duplicateFoe(data.foes, selGlyph);
        if (!r) return toast(`All ${FOE_GLYPH_POOL.length} paint keys are in use: delete one first.`);
        data.foes[r.glyph] = r.foe; commitDraft(); selGlyph = r.glyph; draft = null;
        markDirty(); flushDraft(); renderList(); renderSettings(); renderPhases(); renderPhasePick(); resetPreview();
        toast(`“${r.foe.name}” made with paint key ${r.glyph}.`);
      } }, 'Duplicate'),
      h('button', { class: 'danger', 'data-icon': 'trash', title: 'Delete this boss', onclick: confirmDelete }, 'Delete boss')),
  );
}
// Delete recovery (V2-coverage-5): an unplaced boss delete and a fight-plan removal stash
// what went, so the next Ctrl+Z brings it back (shared makeDeleteTrash, as in Enemies). A
// placed erase-delete has already saved to the server, so its toast names History instead.
const bossTrash = makeDeleteTrash({
  label: e => e.kind === 'fight' ? `Fight plan for "${e.name || 'Boss'}"` : `Boss "${e.name || 'Boss'}"`,
  canRestore: e => e.kind === 'fight'
    ? !!(data.foes[e.glyph] && !data.foes[e.glyph].fight)
    : !data.foes[e.glyph],
  restore: e => {
    if (e.kind === 'fight') {
      const f = data.foes[e.glyph];
      if (!f) return;
      f.fight = clone(e.fight);
      draft = null;
      markDirty(); renderSettings(); renderPhases(); renderPhasePick(); resetPreview();
      toast(`Fight plan for "${e.name || 'Boss'}" is back.`, 4000);
      return;
    }
    data.foes[e.glyph] = clone(e.foe);
    draft = null;
    selGlyph = e.glyph; selPhase = 0; previewPhase = 0;
    markDirty(); renderList(); renderSettings(); renderPhases(); renderPhasePick(); resetPreview();
    toast(`Boss "${e.name || 'Boss'}" is back.`, 4000);
  },
});

// Deleting (ENT-3): the shared guard (editor/shared/foe-core.js). A placed boss's glyph left
// painted in a room with no definition blocks EVERY save, so the only destructive path erases
// it from those rooms in the same step — and says exactly that first.
function confirmDelete() {
  const f = foe(); if (!f) return;
  const dlg = $('#dlg'), gone0 = selGlyph, where = foePlacement(data, gone0, MAPS);
  const kidRows = where.length
    ? [h('p', {}, `“${f.name || 'Boss'}” (glyph ${gone0}) is placed in: ${where.join(', ')}. Deleting it alone would break those rooms — every save would fail until the glyph is hunted down.`),
       h('p', { class: 'hint' }, 'Erase it from those rooms and delete it in one step (the rooms keep everything else), or erase it there yourself in the Room editor first.')]
    : [h('p', {}, `“${f.name || 'Boss'}” (paint key ${gone0}) is not placed in any room. Delete it? Press Ctrl+Z straight away to bring it back.`)];
  dlg.replaceChildren(h('h3', {}, 'Delete this boss?'), ...kidRows,
    h('div', { class: 'row' },
      h('button', { class: 'danger', onclick: async () => {
        dlg.close();
        if (!where.length) {
          bossTrash.stash({ kind: 'boss', glyph: gone0, name: f.name, foe: clone(data.foes[gone0]) });
          delete data.foes[gone0];
          draft = null;
          selGlyph = bossGlyphs()[0] || null; selPhase = 0; previewPhase = 0;
          etrack('delete_boss', { glyph: gone0 });
          markDirty(); renderList(); renderSettings(); renderPhases(); renderPhasePick(); resetPreview();
          return;
        }
        // V1-entities-1: erased rooms + deletion in ONE save (the foes saver alone would be refused).
        const fresh = await loadData().catch(() => null);
        deleteFoeWithErase(data, gone0, MAPS);
        draft = null;
        const sentSnapshot = draftStore ? draftStore.beginSave(data) : null;
        const sentFoes = JSON.parse(JSON.stringify(data.foes));
        const mark = changeCount;
        const res = fresh && saver ? await saveFoeEraseFromRooms(saver, fresh, gone0, MAPS, sentFoes) : null;
        const r = res && res.r;
        if (r && r.ok) {
          adoptSavedFoeSections(data, r, res.sent);
          if (draftStore) draftStore.markSavedTo(saver.base, sentSnapshot);
          const changedDuring = changeCount !== mark;
          if (!changedDuring) { if (draftStore) { draftStore.clear(); draftGlyph = null; } }
          else scheduleDraft();
          selGlyph = bossGlyphs()[0] || null; selPhase = 0; previewPhase = 0;
          etrack('delete_boss', { glyph: gone0, erased: where.join(',') });
          if (!changedDuring) setSaved(); renderList(); renderSettings(); renderPhases(); renderPhasePick(); resetPreview();
          const deletedText = changedDuring
            ? `Boss deleted, and erased from ${where.join(', ')}. Saved — but changes made while saving are not in yet; they save next.`
            : `Boss deleted, and erased from ${where.join(', ')}. Saved. History in the Art or Room editor can bring back an earlier saved copy.`;
          // V8-persistence-1: fresh server warnings (and any erased-placement conflict) ride in this toast.
          toastSaveText(r, [deletedText, r.conflictText].filter(Boolean).join('\n'), r.conflictText ? 9000 : 7000);
        } else {
          if (fresh) { data.foes = fresh.foes; data.rooms = fresh.rooms; data.overrides = fresh.overrides; }
          selGlyph = gone0;
          renderList(); renderSettings(); renderPhases(); renderPhasePick(); resetPreview();
          const msg = $('#msg'); if (msg) msg.replaceChildren(h('div', { class: 'err' }, `Erase-and-delete did not save (${(r && r.errors && r.errors[0]) || 'no server'}). Nothing was changed — the boss is back. Check the dev server, then try again.`));
          toast('Erase-and-delete did not save: nothing was changed.', 6000);
        }
      } }, where.length ? `Erase from ${where.join(', ')} and delete` : 'Delete boss'),
      h('button', { onclick: () => dlg.close() }, 'Keep it')));
  dlg.showModal();
}
function newBoss() { // V5-beginner-11: see whileLocked
  return whileLocked([$('main'), $('#new')], () => { toast('Making a new boss…', 8000); return makeBoss(); });
}
async function makeBoss() {
  const fresh = await loadData().catch(() => null);
  if (fresh) adoptFreshFoes(data, fresh.foes); // V2-beginner-2: don't hand out a just-saved foe's glyph
  const gl = nextFreeGlyph(data.foes || {});
  if (!gl) return toast(`All ${FOE_GLYPH_POOL.length} boss/enemy paint keys (${FOE_GLYPH_POOL}) are in use: delete one first.`);
  const sprNames = Object.keys(data.sprites || {}).sort();
  const pick = sprNames.find(n => (data.sprites[n] || {}).kind === 'boss') || sprNames[0];
  commitDraft();
  if (!pick) {
    const msg = $('#msg');
    msg.replaceChildren(h('span', {}, 'Draw a boss picture first: open the '), h('a', { href: '../art/' }, 'Art editor'), ', New → Boss, draw it, Save — then come back and click New boss.');
    return toast('Draw a boss picture in the Art editor first.');
  }
  data.foes[gl] = { name: 'New boss', base: 'charger', hp: 80, sprite: pick, size: 2, boss: true, tier: 'boss', air: false, fight: starterFight() };
  selGlyph = gl; draft = null; selPhase = 0; previewPhase = 0;
  markDirty(); flushDraft(); renderList(); renderSettings(); renderPhases(); renderPhasePick(); resetPreview();
  etrack('new_boss', { glyph: gl });
  toast('New boss made. Add moves below the preview.');
}

// --- moves: picture cards and timeline rows -------------------------------------------------------
const GOLD = '#ffca42', PINK = '#ff5fa0', ICE = '#88fffa', CREAM = '#fffbd5';
function drawMoveIcon(cv, id) {
  const g = cv.getContext('2d'), W = cv.width, Hh = cv.height;
  g.clearRect(0, 0, W, Hh);
  g.fillStyle = '#08070c'; g.fillRect(0, 0, W, Hh);
  const cx = W / 2, cy = Hh / 2;
  const dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const bossSq = (x, y, col = GOLD) => { rect(x - 5, y - 5, 10, 10, col); rect(x - 2, y - 2, 4, 4, '#08070c'); };
  if (id === 'wait') { rect(cx - 6, cy - 8, 4, 16, CREAM); rect(cx + 2, cy - 8, 4, 16, CREAM); }
  else if (id === 'shoot') { bossSq(10, cy); for (let i = 0; i < 4; i++) dot(20 + i * 6, cy, 1.6, PINK); dot(40, cy, 3, PINK); rect(W - 10, cy + 2, 6, 8, ICE); }
  else if (id === 'fan') { bossSq(9, cy); [-0.5, 0, 0.5].forEach(a => { for (let i = 1; i < 4; i++) dot(10 + Math.cos(a) * i * 8, cy + Math.sin(a) * i * 8, 1.8, PINK); }); rect(W - 9, cy - 3, 6, 10, ICE); }
  else if (id === 'ring') { bossSq(cx, cy); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; dot(cx + Math.cos(a) * 12, cy + Math.sin(a) * 10, 2, PINK); } }
  else if (id === 'rain') { bossSq(cx, 8); for (let i = 0; i < 4; i++) { const x = 8 + i * 10; g.strokeStyle = PINK; g.beginPath(); g.moveTo(x, 14); g.lineTo(x, 24); g.stroke(); dot(x, 28, 2, PINK); } }
  else if (id === 'charge') { g.fillStyle = GOLD; g.fillRect(6, cy - 2, 22, 4); g.beginPath(); g.moveTo(28, cy - 7); g.lineTo(40, cy); g.lineTo(28, cy + 7); g.closePath(); g.fill(); rect(6, cy - 8, 3, 2, CREAM); rect(4, cy + 6, 3, 2, CREAM); }
  else if (id === 'slam') { g.fillStyle = PINK; g.fillRect(cx - 2, 4, 4, 16); g.beginPath(); g.moveTo(cx - 7, 20); g.lineTo(cx + 7, 20); g.lineTo(cx, 30); g.closePath(); g.fill(); for (const dx of [-12, -6, 6, 12]) { g.strokeStyle = GOLD; g.beginPath(); g.moveTo(cx + dx, Hh - 3); g.lineTo(cx + dx * 1.4, Hh - 8); g.stroke(); } }
  else { // hunt: an eye chasing
    g.strokeStyle = CREAM; g.lineWidth = 2; g.beginPath(); g.ellipse(cx - 4, cy, 13, 8, 0, 0, 7); g.stroke();
    dot(cx - 4, cy, 3.5, PINK); rect(W - 10, cy - 4, 6, 10, ICE);
  }
  return cv;
}
function moveIcon(id, w = 48, hh = 36) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = hh;
  return drawMoveIcon(cv, id);
}
function renderPalette() {
  const f = foe();
  const setPalTitle = t => { const el = $('#palTitle'); if (!el) return; const lbl = el.querySelector(':scope > .lbl'); if (lbl) lbl.textContent = t; else el.textContent = t; }; // the heading's icon sits beside its label span (icons.js decorate)
  if (f && foeTier(f) !== 'boss') {
    // V6-beginner-3: the game runs a fight plan only for a Boss (js/works/foes/roles.js), so a
    // mini-boss (or plain enemy) is not offered move cards at all — offering them saved plans the
    // game silently never ran. A plan already saved on it stays saved, dormant (ENT-2).
    const kept = !!(f.fight || draft);
    const what = foeTier(f) === 'mini' ? 'a mini-boss' : 'a plain enemy';
    $('#palette').replaceChildren(h('div', { class: 'hint', style: 'grid-column:1/-1' },
      `“${f.name || (foeTier(f) === 'mini' ? 'Mini-boss' : 'Enemy')}” is ${what}, and fight plans are for bosses — the game runs no fight plan for ${what}, so there are no moves to add here.${kept ? ' A fight plan is saved on it and kept unused; nothing is lost, and it will run if you make it a Boss.' : ''} Make it a Boss (Kind, left) to design a fight.`));
    const palHint = $('#palHint');
    if (palHint) palHint.textContent = 'Fight plans are for bosses. Make this one a Boss (Kind, left) to add moves here.';
    setPalTitle('No moves to add — fight plans are for bosses');
    return;
  }
  setPalTitle('Add a move — click one');
  const palHint = $('#palHint');
  if (palHint) palHint.textContent = 'Click a move to add it to the phase you have open (right side). Drag moves to put them in order, or use the up and down buttons.';
  $('#palette').replaceChildren(...BOSS_MOVE_IDS.map(id => {
    const spec = BOSS_MOVES[id];
    return h('button', { class: 'move-card', title: `Add “${spec.label}” to Phase ${selPhase + 1}`, onclick: () => addMove(id) },
      moveIcon(id), h('span', { class: 'lb' }, spec.label), h('span', { class: 'pl' }, spec.plain));
  }));
}
function addMove(id) {
  const f = foe(); if (!f) return toast('Make or pick a boss first.');
  if (foeTier(f) !== 'boss') return toast(foeTier(f) === 'mini'
    ? `“${f.name || 'Mini-boss'}” is a mini-boss, and the game runs no fight plan for a mini-boss. Make it a Boss (Kind, left) to use moves.`
    : 'This is a plain enemy, and the game runs no fight plan for an enemy. Make it a Boss (Kind, left) to use moves.');
  const plan = cleanFight(workFight());
  if ((plan.phases[selPhase].moves || []).length >= BOSS_FIGHT_LIMITS.maxMoves) return toast(`Phase ${selPhase + 1} already has ${BOSS_FIGHT_LIMITS.maxMoves} moves (the most allowed).`);
  editFight(d => { d.phases[selPhase].moves.push(makeMove(id)); });
  toast(`${BOSS_MOVES[id].label} added to Phase ${selPhase + 1}.`);
}

function renderPhases() {
  const box = $('#phases'), f = foe();
  $('#addPhase').disabled = !f || foeTier(f) !== 'boss' || workFight().phases.length >= BOSS_FIGHT_LIMITS.maxPhases;
  if (!f) { box.replaceChildren(h('div', { class: 'hint' }, 'Pick a boss on the left.')); return; }
  if (foeTier(f) !== 'boss') {
    const kept = !!(f.fight || draft);
    box.replaceChildren(h('div', { class: 'hint' },
      foeTier(f) === 'mini'
        ? `“${f.name || 'Mini-boss'}” is a mini-boss: it gets the health bar${f.reward === 'vessel' ? ' and keeps a heart piece' : ''}, but no fight plan runs for a mini-boss.${kept ? ' A fight plan is saved on it and kept unused — nothing is lost, and it will run if you make it a Boss (Kind, left).' : ' Fight plans are for bosses: make it a Boss (Kind, left) to design a fight.'}`
        : `This is a plain enemy now, and no fight plan runs for a plain enemy.${kept ? ' A fight plan is saved on it and kept unused — nothing is lost, and it will run if you make it a Boss (Kind, left).' : ' Fight plans are for bosses: make it a Boss (Kind, left) to design a fight.'}`));
    return;
  }
  const plan = workFight();
  selPhase = Math.min(selPhase, plan.phases.length - 1);
  box.replaceChildren(...plan.phases.map((ph, i) => {
    const headKids = [h('span', {}, `Phase ${i + 1}`)];
    if (i === 0) headKids.push(h('span', { class: 'hint' }, '— from full health'));
    else {
      const pct = h('input', { type: 'number', 'aria-label': `Phase ${i + 1} starts at this % of health`, min: 5, max: 95, step: 5, value: Math.round(ph.from * 100), style: 'width:52px', title: 'Health % where this phase starts',
        onchange: () => {
          const prevFrom = plan.phases[i - 1].from, nextFrom = plan.phases[i + 1] ? plan.phases[i + 1].from : 0;
          let v = Math.max(5, Math.min(95, Math.round(+pct.value) || 50)) / 100;
          v = Math.max(nextFrom + 0.05, Math.min(prevFrom - 0.05, v));
          editFight(d => { d.phases[i].from = round2(v); });
        } });
      headKids.push(h('span', { class: 'hint' }, 'starts at'), pct, h('span', { class: 'hint' }, '% health'));
    }
    if (plan.phases.length > 1) headKids.push(h('button', { class: 'danger ic', 'data-icon': 'trash', title: 'Remove this phase', style: 'margin-left:auto', onclick: ev => { ev.stopPropagation(); editFight(d => d.phases.splice(i, 1)); } }, 'Remove phase'));
    const rows = (ph.moves || []).map((mv, j) => moveRow(plan, i, j, mv));
    const card = h('div', { class: 'phase' + (i === selPhase ? ' on' : '') },
      h('h3', { onclick: ev => { if (ev.target.closest('input')) return; selPhase = i; previewPhase = i; renderPhases(); renderPhasePick(); renderPalette(); resetPreview(); } }, ...headKids),
      ...rows,
      !(ph.moves || []).length ? h('div', { class: 'hint' }, 'No moves yet — click one under the preview.') : '');
    return card;
  }));
  if (!foe().fight && !draft) {
    box.append(h('div', { class: 'hint' }, 'This boss has no fight yet — this is a starter timeline. Add or change a move and it becomes its fight.'));
  }
}
function moveRow(plan, pi, j, mv) {
  const spec = BOSS_MOVES[mv.move] || BOSS_MOVES.wait;
  const row = h('div', { class: 'move-row' });
  const grip = h('span', { class: 'grip', title: 'Drag to reorder', draggable: true }, '⠿');
  grip.addEventListener('dragstart', ev => {
    dragMove = { phase: pi, index: j };
    ev.dataTransfer.effectAllowed = 'move';
    try { ev.dataTransfer.setData('text/plain', `${pi}:${j}`); } catch { /* drag image only */ }
  });
  row.addEventListener('dragover', ev => { if (dragMove && dragMove.phase === pi) { ev.preventDefault(); row.classList.add('drag-over'); } });
  row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
  row.addEventListener('drop', ev => {
    ev.preventDefault(); row.classList.remove('drag-over');
    if (!dragMove || dragMove.phase !== pi || dragMove.index === j) return;
    const from = dragMove.index;
    editFight(d => { const [m] = d.phases[pi].moves.splice(from, 1); d.phases[pi].moves.splice(j, 0, m); });
    dragMove = null;
  });
  const kids = [grip, moveIcon(mv.move, 36, 27), h('span', { class: 'lb', title: spec.plain }, spec.label),
    h('button', { class: 'ic', 'data-icon': 'up', title: 'Move earlier', onclick: () => { if (j > 0) editFight(d => { const ms = d.phases[pi].moves; [ms[j - 1], ms[j]] = [ms[j], ms[j - 1]]; }); } }, 'Earlier'),
    h('button', { class: 'ic', 'data-icon': 'down', title: 'Move later', onclick: () => { const ms = workFight().phases[pi].moves; if (j < ms.length - 1) editFight(d => { const m2 = d.phases[pi].moves; [m2[j + 1], m2[j]] = [m2[j], m2[j + 1]]; }); } }, 'Later'),
    h('button', { class: 'danger ic', 'data-icon': 'trash', title: 'Remove this move', onclick: () => editFight(d => d.phases[pi].moves.splice(j, 1)) }, 'Remove')];
  const nums = [], which = `Phase ${pi + 1} move ${j + 1} (${spec.label})`;
  if (spec.nLabel) {
    const n = h('input', { type: 'number', 'aria-label': `${which}: ${spec.nLabel}`, min: spec.min, max: spec.max, step: spec.step, value: mv.n ?? spec.def, title: `${spec.nLabel} for this move`,
      onchange: () => editFight(d => { d.phases[pi].moves[j].n = +n.value; }) });
    nums.push(h('label', {}, spec.nLabel), n);
  }
  const wait = h('input', { type: 'number', 'aria-label': `${which}: pause after it, in seconds`, min: 0, max: BOSS_FIGHT_LIMITS.maxPause, step: 0.1, value: mv.wait ?? spec.pause, title: 'Pause after this move (seconds)',
    onchange: () => editFight(d => { d.phases[pi].moves[j].wait = +wait.value; }) });
  nums.push(h('label', {}, 'pause'), wait, h('span', { class: 'hint' }, 'sec'));
  kids.push(h('span', { class: 'nums' }, ...nums));
  row.replaceChildren(...kids);
  return row;
}
function renderPhasePick() {
  const f = foe(), plan = f ? sanitizeFight(workFight()) : null;
  const box = $('#phasePick');
  if (!f || !plan || foeTier(f) !== 'boss') { box.replaceChildren(); return; } // V6-beginner-3: no Phase buttons for a mini-boss — it has no running phases
  previewPhase = Math.min(previewPhase, plan.phases.length - 1);
  box.replaceChildren(...plan.phases.map((p, i) =>
    h('button', { class: i === previewPhase ? 'on' : '', onclick: () => { previewPhase = i; selPhase = i; renderPhasePick(); renderPhases(); renderPalette(); resetPreview(); } }, `Phase ${i + 1}`)));
}

// --- preview: the real runner in a little arena, the hero standing still -------------------------
const ARENA_W = 480, ARENA_H = 270, FLOOR_Y = 256;
let heroImg = null, orbImg = null, heroFlash = 0, shakeT = 0;
const particles = [];
function arenaLevel() {
  const rows = [];
  for (let r = 0; r < 17; r++) rows.push(r === 0 || r === 16 ? '#'.repeat(30) : `#${'.'.repeat(28)}#`);
  return new RoomLevel({ id: 'boss-preview', map: rows }, null);
}
const frameCache = new WeakMap();
function cachedFrame(spr, i) {
  if (!spr) return null;
  let frames = frameCache.get(spr);
  if (!frames) { frames = (Array.isArray(spr.frames) ? spr.frames : []).map((_, k) => frameCanvas(spr, k)); frameCache.set(spr, frames); }
  return frames[i] || frames[0] || null;
}
function resetPreview() {
  lastNow = ''; shakeT = 0; heroFlash = 0;
  const f = foe();
  preview = null;
  if (!f) { drawEmpty(); return; }
  // A mini-boss preview stands still (no fight runs for a mini); a boss runs its real plan.
  const plan = foeTier(f) === 'boss'
    ? (sanitizeFight(workFight()) || sanitizeFight(starterFight()))
    : sanitizeFight({ phases: [{ from: 1, moves: [{ move: 'wait', wait: 1 }] }] });
  const base = enemyKindDef(f.base);
  const [bw, bh] = (base && [base.w, base.h]) || BASE_DIMS[f.base] || [14, 12];
  const size = Math.max(1, Math.min(4, Math.round(f.size) || 1));
  const w = bw * size, h = bh * size, air = airOf(f);
  const maxHp = Math.max(1, Math.min(999, Math.round(f.hp) || 60));
  previewPhase = Math.min(previewPhase, plan.phases.length - 1);
  const startFrac = previewPhase === 0 ? 1 : Math.max(0.02, plan.phases[previewPhase].from - 0.02);
  const ent = {
    kind: 'wk_custom_preview', x: 390 - w / 2, y: air ? 110 - h / 2 : FLOOR_Y - h, w, h, vx: 0, vy: 0,
    grounded: !air, hitX: 0, hitY: 0, dir: -1, hp: Math.round(maxHp * startFrac), maxHp,
    dead: false, stunT: 0, grabbed: false, animT: 0, hurtT: 0, air, size,
    spawnX: 390 - w / 2, spawnY: air ? 110 - h / 2 : FLOOR_Y - h,
    fightPhases: plan, fightSt: createFightState(plan),
  };
  const player = { x: 62, y: FLOOR_Y - 16, w: 10, h: 16, vx: 0, vy: 0, grounded: true, hurtT: 0, iframeT: 0, invulnT: 0 };
  const world = {
    level: arenaLevel(), player, enemies: [ent], hostiles: [], t: 0,
    stats: { hits: 0, deflects: 0, evades: 0, reflectedHits: 0 },
    sword: { slash: null, activations: 0 },
    effects: {
      particle(x, y, vx, vy, life, col) { if (particles.length < 220) particles.push({ x, y, vx, vy, life, max: life, col }); },
      addShake(n) { shakeT = Math.max(shakeT, Math.min(6, n)); },
      spawn() {},
    },
    damagePlayer() { heroFlash = 1; },
  };
  particles.length = 0; heroFlash = 0; shakeT = 0;
  preview = { world, ent, player, plan };
}
function drawEmpty() {
  const cv = $('#arena'), g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#14101d'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#8d8599'; g.font = '13px monospace'; g.textAlign = 'center';
  g.fillText('Make a boss, and its preview fight appears here.', cv.width / 2, cv.height / 2);
  $('#now').textContent = '';
}
function previewStep(dt) {
  const { world, ent } = preview;
  ent.animT += dt;
  world.t += dt;
  stepFight(world, ent, dt);
  updateHostiles(world, dt);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt; }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
  heroFlash = Math.max(0, heroFlash - dt * 2);
  shakeT = Math.max(0, shakeT - dt * 14);
}
function drawArena() {
  const cv = $('#arena'), g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (shakeT > 0) g.translate(Math.round(Math.sin(preview.world.t * 90) * shakeT), Math.round(Math.cos(preview.world.t * 77) * shakeT * 0.7));
  // back wall and floor
  g.fillStyle = '#17131f'; g.fillRect(-8, -8, ARENA_W + 16, ARENA_H + 16);
  g.fillStyle = '#1e1a29';
  for (let x = 0; x < ARENA_W; x += 32) for (let y = 0; y < FLOOR_Y; y += 32) if ((x / 32 + y / 32) % 2) g.fillRect(x, y, 30, 30);
  for (let c = 0; c < 30; c++) {
    g.fillStyle = (c * 7) % 3 ? '#38304a' : '#413855';
    g.fillRect(c * 16, FLOOR_Y, 15, 14);
    g.fillStyle = '#6b5f7d'; g.fillRect(c * 16, FLOOR_Y, 15, 2);
  }
  if (!preview) return;
  const { world, ent, player } = preview;
  const pc = { x: player.x + player.w / 2, y: player.y + player.h / 2 };
  const c = { x: ent.x + ent.w / 2, y: ent.y + ent.h / 2 };
  const now = fightNow(ent), st = ent.fightSt;
  const blink = Math.floor(ent.animT * 10) % 2 === 0;
  // telegraphs
  g.fillStyle = blink ? 'rgba(255,95,160,0.9)' : 'rgba(255,242,160,0.75)';
  if (now && now.mode === 'move' && (now.sub === 'tele' || now.sub === 'windup')) {
    if (now.kind === 'shoot' || now.kind === 'fan') {
      const dx = pc.x - c.x, dy = pc.y - c.y, l = Math.hypot(dx, dy) || 1;
      for (let i = 10; i < 26; i += 3) g.fillRect(Math.round(c.x + dx / l * i), Math.round(c.y + dy / l * i), 2, 2);
    } else if (now.kind === 'charge') {
      const y = ent.y + ent.h - 3;
      for (let i = 8; i < 44; i += 6) g.fillRect(Math.round(c.x + st.dir * i), y, 4, 2);
    } else if (now.kind === 'slam' && st.targetX != null) {
      g.fillRect(Math.round(st.targetX) - 14, FLOOR_Y - 3, 28, 3);
      for (let y = c.y + 8; y < FLOOR_Y - 6; y += 7) g.fillRect(Math.round(st.targetX) - 1, y, 2, 3);
    } else if (now.kind === 'rain') {
      const n = now.move.n || 4;
      for (let i = 0; i < n; i++) { const x = Math.max(12, Math.min(ARENA_W - 12, pc.x + (i - (n - 1) / 2) * 36)); g.fillRect(Math.round(x) - 9, FLOOR_Y - 3, 18, 3); }
    }
  }
  // hero, standing still
  const heroSpr = GAME.player_idle || (window.SPRITES_HERO && window.SPRITES_HERO.player_idle);
  const hImg = heroSpr && cachedFrame(heroSpr, Math.floor(ent.animT * 4) % Math.max(1, heroSpr.frames.length));
  if (hImg && hImg.width > 1) g.drawImage(hImg, Math.round(pc.x - hImg.width / 2), Math.round(player.y + player.h - hImg.height));
  else {
    g.fillStyle = heroFlash > 0 ? '#ff4c26' : '#e8dcc0'; g.fillRect(pc.x - 3, player.y + 2, 6, 5);
    g.fillStyle = heroFlash > 0 ? '#ff4c26' : '#397c75'; g.fillRect(pc.x - 4, player.y + 7, 8, 6);
    g.fillStyle = '#1a1423'; g.fillRect(pc.x - 4, player.y + 13, 3, 3); g.fillRect(pc.x + 1, player.y + 13, 3, 3);
  }
  if (heroFlash > 0) { g.globalAlpha = heroFlash * 0.5; g.fillStyle = '#ff4c26'; g.fillRect(player.x - 2, player.y - 2, player.w + 4, player.h + 4); g.globalAlpha = 1; }
  // the boss drawing (scaled exactly as the game scales it)
  const f = foe(), spr = f && Object.hasOwn(data.sprites, f.sprite) ? data.sprites[f.sprite] : null;
  // The frame the game draws now (its tags, frame times and hurt blink): one rule for both (ART-7).
  const bFr = spr ? foeDrawFrame(spr, ent) : null;
  const bImg = spr && !bFr.hide && cachedFrame(spr, bFr.i);
  if (bFr && bFr.hide) { /* an odd blink of the hurt flash: not drawn, as in the game */ }
  else if (bImg && bImg.width > 1) {
    const dw = bImg.width * ent.size, dh = bImg.height * ent.size;
    const flip = ent.dir > 0 === !!spr.facesLeft;
    g.save();
    if (flip) { g.translate(Math.round(c.x) * 2, 0); g.scale(-1, 1); }
    if (airOf(f)) g.drawImage(bImg, Math.round(c.x - dw / 2), Math.round(c.y - dh / 2), dw, dh);
    else g.drawImage(bImg, Math.round(c.x - dw / 2), Math.round(ent.y + ent.h - dh + 1), dw, dh);
    g.restore();
  } else {
    g.fillStyle = GOLD; g.fillRect(ent.x, ent.y, ent.w, ent.h);
    g.fillStyle = '#08070c'; g.fillRect(c.x - 4, c.y - 2, 3, 3); g.fillRect(c.x + 1, c.y - 2, 3, 3);
  }
  // shots
  const oImg = GAME.proj_orb && cachedFrame(GAME.proj_orb, Math.floor(world.t * 10) % Math.max(1, GAME.proj_orb.frames.length));
  for (const o of world.hostiles) {
    if (oImg && oImg.width > 1) g.drawImage(oImg, Math.round(o.x - oImg.width / 2), Math.round(o.y - oImg.height / 2));
    else { g.fillStyle = PINK; g.fillRect(Math.round(o.x) - 2, Math.round(o.y) - 2, 5, 5); }
  }
  for (const p of particles) { g.globalAlpha = Math.max(0, p.life / p.max); g.fillStyle = p.col; g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); }
  g.globalAlpha = 1;
  // boss plate: name, health, phase pips (the shipped boss bar, simplified)
  const label = ((f && f.name) || 'BOSS').toUpperCase();
  g.font = '10px monospace'; g.textAlign = 'left';
  const nameW = Math.ceil(g.measureText(label).width);
  const bw = Math.max(180, nameW + preview.plan.phases.length * 14 + 16);
  const bx = Math.round((ARENA_W - bw) / 2);
  g.fillStyle = '#0d1120'; g.fillRect(bx, 4, bw, 20);
  g.fillStyle = '#fff0cc'; g.fillText(label, bx + 5, 14);
  g.fillStyle = '#49303e'; g.fillRect(bx + 5, 17, bw - 10, 4);
  g.fillStyle = '#ff4c26'; g.fillRect(bx + 5, 17, Math.round((bw - 10) * Math.max(0, ent.hp / ent.maxHp)), 4);
  preview.plan.phases.forEach((p, i) => {
    g.fillStyle = i === st.phase ? GOLD : '#92a4ac';
    g.fillRect(bx + bw - 10 - (preview.plan.phases.length - i) * 12, 7, 7, 7);
  });
  // caption
  const spec = now && BOSS_MOVES[now.kind];
  const text = !now ? '' : now.mode === 'pause'
    ? `Phase ${now.phase + 1}: resting…`
    : now.sub === 'tele' || now.sub === 'windup' ? `Phase ${now.phase + 1}: ${spec.label} — get ready!` : `Phase ${now.phase + 1}: ${spec.label}`;
  if (text !== lastNow) { lastNow = text; $('#now').textContent = text; }
}
let lastTs = 0, acc = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000 || 0));
  lastTs = ts;
  if (playing && preview && foe()) {
    acc += dt;
    let guard = 0;
    while (acc >= 1 / 120 && guard++ < 8) { previewStep(1 / 120); acc -= 1 / 120; }
    if (guard >= 8) acc = 0;
  }
  if (preview) drawArena();
}

// --- save -----------------------------------------------------------------------------------------
function showMsg(r, okText) {
  $('#msg').replaceChildren(...(r.ok ? [h('span', { class: 'ok' }, okText)] : (r.errors || ['failed']).slice(0, 30).map(e => h('div', { class: 'err' }, e))));
}
// Ctrl+S and auto-save run before the name box blurs (V5-content-4): every boss with no
// name, and the box of the one on show, say "Boss" before anything is sent.
function settleNames() {
  let filled = !!foe() && fillEmptyName($('#bossName'), 'Boss');
  if (filled) foe().name = 'Boss';
  for (const gl of bossGlyphs()) if (!String(data.foes[gl].name || '').trim()) { data.foes[gl].name = 'Boss'; filled = true; }
  if (!filled) return;
  emptyNameAt = Date.now();
  // V6-content-1: the save starting now already carries the filled name, so this markDirty
  // must not queue another auto-save that repeats it seconds later. Saves run one at a
  // time through the queue (V7-persistence-4), so none is in flight here; the clean
  // landing absorbs any earlier pending auto-save (V7-content-4).
  settlingName = !saving;
  markDirty(); settlingName = false;
  showName();
  toast('A name can’t be empty, so this boss is called “Boss” — type a new name.', 4500);
}
async function saveNow(isAuto) {
  settleNames();
  // An auto-save queued behind a save that just landed everything has nothing to send
  // (V7-persistence-4): settling above still dirties it when it filled a name.
  if (isAuto && !dirty) return true;
  const dups = duplicateFoeNames(data.foes);
  const dupText = dups.length ? `Heads up: ${dups.map(d => `“${d.name}” (glyphs ${d.glyphs.join(', ')})`).join('; ')} share one name — brushes will show that name more than once.` : '';
  const dupShownNow = !!dupText && dupText !== dupToastShown;
  if (!dupText) dupToastShown = '';
  else if (dupShownNow) { toast(dupText, 7000); dupToastShown = dupText; }
  saving = true;
  const mark = changeCount, startedAt = Date.now();
  commitDraft();
  $('#msg').textContent = isAuto ? 'Auto-saving…' : 'Saving…';
  // Merged boss by boss with what other editors saved since (ART-9).
  const sentSnapshot = draftStore ? draftStore.beginSave(data) : null; // what this save sends; edits during the flight stay unsaved (V3-PER-1)
  const r = await saveBossesEditor(saver);
  saving = false;
  etrack('save', { auto: !!isAuto, ok: !!r.ok, errors: (r.errors || []).length, first: r.ok ? undefined : String((r.errors || [])[0] || '').slice(0, 120) });
  // PER-9: edits made while this save was in flight are not in it, so dirty stays on
  // (the Enemies editor's counter pattern) instead of claiming "saved" over newer work.
  const changedDuring = changeCount !== mark;
  showMsg(r, changedDuring ? 'Saved — but changes made while saving are not in yet; they save next.'
    : isAuto ? 'Auto-saved into the game.' : 'Saved into the game. Place the boss by its number in the Room editor.');
  if (r.ok) {
    if (draftStore) draftStore.markSavedTo(saver.base, sentSnapshot);
    if (!changedDuring) { setSaved(); if (draftStore) { draftStore.clear(); draftGlyph = null; } if (auto) auto.absorb(); } // V7-content-4: a clean landing absorbs the pending auto-save
    else scheduleDraft(); // re-write with the NEW marker, or the during-flight draft can never be adopted (V3-PER-1)
    // V5-coverage-5: "Saved." must not replace the duplicate-name Heads up this save raised.
    // V7-persistence-2: fresh server warnings ride in the same toast (marked shown only when
    // it shows), and the empty-name notice joins it instead of replacing it (V2-COV-10; its
    // age counts to when the save started, so a slow reply cannot lose it).
    const emptyText = emptyNameAt && startedAt - emptyNameAt < 8000 ? 'A name can’t be empty, so this boss is called “Boss” — type a new name.' : '';
    const main = r.conflictText ? r.conflictText
      : !isAuto && !changedDuring ? [`Saved.${dupText ? ` ${dupText}` : ''}`, emptyText].filter(Boolean).join('\n')
      : [dupShownNow ? dupText : '', emptyText].filter(Boolean).join('\n');
    if (main || r.freshWarnings) toastSaveText(r, main, r.conflictText ? 9000 : 7000);
  }
  else $('#state').innerHTML = '<span style="color:var(--red)">● not saved: see Checks</span>';
  renderList();
  return r.ok;
}
// Manual and auto saves share one queue (V7-persistence-4): never two flights at once.
function save(isAuto) { return queueSave(() => saveNow(isAuto)); }
function help() {
  const rows = [
    ['New boss', 'from a drawing you made in the Art editor (its number shows on the card)'],
    ['Preview', 'the boss runs its fight against a still hero — Phase buttons jump to a phase'],
    ['Add a move', 'click a move card under the preview; it goes into the open phase (Bosses only — a mini-boss runs no fight plan)'],
    ['Drag a move', 'reorder it (or use Earlier / Later)'],
    ['Phase %', 'when the boss’s health falls to this, that phase’s moves take over'],
    ['Place it', 'in the Room editor, paint the boss’s number where it should fight'],
    ['Ctrl+S', 'save'],
  ];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Boss editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:520px' }, 'A boss is a drawing made into a boss in the Art editor, with a fight plan here. Moves loop in order, with the pause after each. Without a fight plan, the boss just uses its body style, as before. Save writes into the game (js/works/custom-data.js); the Room editor places the boss by number.'),
    h('div', { class: 'row' }, h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

// --- boot -------------------------------------------------------------------------------------------
async function boot() {
  startIcons();
  startTracking('bosses', () => ({ boss: selGlyph }));
  [data, GAME] = await Promise.all([loadData(), loadGameSprites().catch(() => ({}))]);
  loadLivePictures().then(ok => { if (ok) renderGameBosses(); }); // the code-drawn bosses' pictures
  GAME = GAME || {};
  saver = bossesSaver(() => data);
  draftStore = createDraftStore('jump-editor:draft:bosses', { sections: DRAFT_SECTIONS, onFail: () => toast('Unsaved work could not be kept in this browser (storage full or blocked): with auto-save off, a reload would lose it.', 7000) });
  draftStore.init(data);
  draftStore.guardUnload(() => dirty, draftPayload);
  auto = autoSaver(() => save(true));
  const adoptedDraft = draftStore.adopt();
  let adoptedGlyph = null; // boot-local only: the module draftGlyph is the capture-once edit tracker below
  if (adoptedDraft) {
    if (adoptedDraft.sections.foes) data.foes = adoptedDraft.sections.foes;
    const dg = adoptedDraft.extra && adoptedDraft.extra.glyph;
    if (dg && data.foes[dg]) { selGlyph = dg; adoptedGlyph = dg; } // adopted below via foeSelection too
    const fd = adoptedDraft.extra && adoptedDraft.extra.fightDraft;
    if (fd && typeof fd === 'object' && Array.isArray(fd.phases)) draft = fd;
    // Delete trash survives with the draft (V3-content-6), boss or fight plan alike.
    const dtrash = adoptedDraft.extra && adoptedDraft.extra.trash;
    if (dtrash && typeof dtrash.glyph === 'string' && (dtrash.kind === 'fight' || dtrash.kind === 'boss')) bossTrash.restorePending(dtrash);
    markDirty();
    draftGlyph = null; // the adopted draft's own capture is consumed; the next edit re-captures (V4-PER-2)
    toast('Restored your unsaved boss work from before the reload (it was kept only in this browser). Save to keep it in the game.', 8000);
  }
  $('#new').onclick = newBoss;
  $('#save').onclick = () => save(false);
  $('#export').onclick = () => download('jump-editor-data.json', JSON.stringify(data, null, 2));
  $('#help').onclick = help;
  $('#playBtn').onclick = () => { playing = !playing; $('#playBtn').textContent = playing ? 'Pause' : 'Play'; };
  // Move the preview hero (ENT-12): click the arena to step there, or use the arrow keys.
  $('#arena').addEventListener('click', ev => {
    if (!preview) return;
    const r = ev.currentTarget.getBoundingClientRect();
    const x = (ev.clientX - r.left) * (ARENA_W / r.width);
    preview.player.x = Math.max(16, Math.min(ARENA_W - 26, x - preview.player.w / 2));
  });
  addEventListener('keydown', ev => {
    if (!preview || !['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    if (ev.target && ev.target.closest && ev.target.closest('input, select, textarea')) return;
    ev.preventDefault();
    preview.player.x = Math.max(16, Math.min(ARENA_W - 26, preview.player.x + (ev.key === 'ArrowLeft' ? -26 : 26)));
  });
  $('#restartBtn').onclick = () => resetPreview();
  $('#addPhase').onclick = () => {
    if (!foe()) return toast('Make or pick a boss first.');
    if (foeTier(foe()) !== 'boss') return toast('Fight plans are for bosses: make this one a Boss (Kind, left) before adding a phase.');
    const plan = workFight();
    if (plan.phases.length >= BOSS_FIGHT_LIMITS.maxPhases) return;
    const last = plan.phases[plan.phases.length - 1].from;
    editFight(d => d.phases.push({ from: Math.max(0.1, round2(last - 0.3)), moves: [makeMove('shoot')] }));
    selPhase = workFight().phases.length - 1; previewPhase = selPhase;
    renderPhases(); renderPhasePick(); renderPalette(); resetPreview();
  };
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(false); } });
  addEventListener('keydown', e => { if (bossTrash.key(e)) e.preventDefault(); }); // Ctrl+Z brings back a just-deleted boss / fight plan
  serverUp().then(up => {
    $('#server').innerHTML = up ? '<span style="color:var(--green)">Dev server found: saving is on.</span>'
      : '<span style="color:var(--red)">No dev server: start it with npm start, or PORT=8080 node tools/serve.mjs</span>';
  });
  const wantBoss = () => { const w = /boss=([^&]+)/.exec(location.hash); let gl = null; try { gl = w && decodeURIComponent(w[1]); } catch { gl = w && w[1]; } return gl && bossGlyphs().includes(gl) ? gl : null; };
  selGlyph = foeSelection({ hashGlyph: wantBoss(), draftGlyph: adoptedGlyph, glyphs: bossGlyphs() }); // V3-coverage-4: the resumed draft's boss wins over a stale frame hash
  if (adoptedGlyph && selGlyph === adoptedGlyph) { try { history.replaceState(null, '', `#boss=${encodeURIComponent(adoptedGlyph)}`); } catch { /* private mode: selection still applies */ } } // ...and the address names it, so the next reload agrees
  // The Studio (or a link) asks for another boss: #boss=7.
  addEventListener('hashchange', () => { const gl = wantBoss(); if (gl && gl !== selGlyph) selectBoss(gl); });
  renderList(); renderGameBosses(); renderSettings(); renderPalette(); renderPhases(); renderPhasePick(); resetPreview();
  markBooted(); // #new is bound above: a queued Studio press may land now (BEG-1)
  requestAnimationFrame(loop);
}
boot();
