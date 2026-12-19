// JUMP developer editors: every editor's save path, as pure functions.
//
// The editors call these functions and tests/editor/all-editor-saves.test.mjs drives the same
// functions against a real dev server, so the save-pair matrix builds each editor's real payload
// and base instead of hand-written copies (R-ROOMDATA-6). No DOM here: no editor page state.

import { sectionSaver, saveSections } from './common.js';
import { adoptSavedDetailed, applyInPlace } from './save-merge.js';
import { mergeWork } from './merge.js';
import { renameSceneryForSave } from '../art/art-logic.js';
import { applyEdits } from '../texts/texts-core.js';
import { deleteFoeWithErase } from '../shared/foe-core.js';

// --- each editor's section saver (created at boot) -------------------------------------------
export function artSaver(getData) { return sectionSaver(['sprites', 'foes', 'blocks', 'reskins'], getData); }
export function enemiesSaver(getData) { return sectionSaver(['foes'], getData); }
export function bossesSaver(getData) { return sectionSaver(['foes'], getData); }
export function roomSaver(getData) { return sectionSaver(['rooms', 'overrides', 'doors', 'scenery'], getData); }
export function textsSaver(getData) { return sectionSaver(['rooms', 'overrides'], getData); }

// --- Art editor -------------------------------------------------------------------------------
// Drawings, foes, blocks and redrawn sprites save through its saver; a drawing rename also
// rewrites room art layers from the newest saved data. `latest` is the snapshot loaded right
// before saving; `renamed`/`renamedBlocks` are the renames since this editor last saved;
// `recreated` names drawings deleted (or renamed away) and drawn again under the same name since
// then: new drawings, so the server's rename history never points an old name at them
// (R-ROOMDATA-14). Returns { r, extra } so the editor can adopt the scenery the save carried.
export async function saveArtEditor(saver, latest, renamed, renamedBlocks, recreated = []) {
  const extra = {};
  let opts = {};
  if (renamed && Object.keys(renamed).length) {
    const sc = renameSceneryForSave(latest && latest.scenery, renamed, renamedBlocks);
    extra.scenery = sc.scenery;
    opts = {
      extraBase: { scenery: sc.base },
      // R-ROOMDATA-7: the server applies these renames to merged scenery and every other
      // section (foes, blocks, reskins) that another editor saved meanwhile under the old name.
      renames: { ...renamed },
      renamedBlocks: { ...(renamedBlocks || {}) },
    };
  }
  if (recreated && recreated.length) opts = { ...opts, recreated: [...recreated] };
  opts.deferWarnings = true; // the Art editor folds fresh server warnings into its Saved toast (V7-persistence-2)
  const r = await saver.save(extra, opts);
  return { r, extra };
}

// --- Enemies and Bosses editors ---------------------------------------------------------------
export function saveEnemiesEditor(saver) { return saver.save({}, { deferWarnings: true }); }
// An Enemies save while some copies of game drawings are not saved yet (the copy's own save
// failed): they ride over the newest saved sprites, or the server would refuse their enemy for
// ever. A name saved meanwhile keeps the saved drawing.
export function saveEnemiesWithCopies(saver, drawings, latestSprites) {
  const mine = Object.entries(drawings || {}).filter(([n]) => !Object.hasOwn(latestSprites || {}, n));
  if (!mine.length) return saveEnemiesEditor(saver);
  return saveCopiedFoeAndDrawing(saver, latestSprites, { ...(latestSprites || {}), ...Object.fromEntries(mine) });
}
export function saveBossesEditor(saver) { return saver.save({}, { deferWarnings: true }); }
// The Enemies editor copying one of the game's enemies: its copied drawing is saved straight
// away over the newest saved sprites, so the new enemy can use it.
export function saveCopiedDrawing(latest, name, sprite) {
  return saveSections({ sprites: { ...latest.sprites, [name]: sprite } }, { base: { sprites: latest.sprites } });
}
// The Enemy editor copying a game enemy (ENT-16): its copied drawing and its new foe save in ONE
// save through its foes saver (the drawing rides as an extra section over the newest sprites as
// base), so the pair can never split — drawing saved, foe lost on a quick tab close.
export function saveCopiedFoeAndDrawing(saver, latestSprites, sprites) {
  return saver.save({ sprites }, { extraBase: { sprites: latestSprites || {} }, deferWarnings: true });
}

// Erase a foe from the rooms that place it AND delete it, in ONE save (V1-entities-1): the foe
// editors' savers own only `foes`, so the touched rooms/overrides ride as extra sections over the
// newest saved rooms as base (the saveCopiedFoeAndDrawing pattern). The erase is applied to a
// clone of that newest data, so another editor's meanwhile room edits merge entry by entry
// instead of being overwritten by this editor's stale copy. The caller has already deleted the
// foe in its own data (the saver sends that); on failure the caller restores from `fresh`.
const cloneJson = o => JSON.parse(JSON.stringify(o ?? {}));
export async function saveFoeEraseFromRooms(saver, fresh, glyph, shipped, sentFoes = null) {
  const base = { rooms: cloneJson(fresh && fresh.rooms), overrides: cloneJson(fresh && fresh.overrides) };
  const sent = cloneJson(fresh || {});
  const where = deleteFoeWithErase(sent, glyph, shipped);
  // V8-persistence-1: fresh server warnings are deferred, so the caller's "erased…
  // Saved." toast folds them in with toastSaveText and spends them only when that toast
  // really shows — a plain success toast used to cover the warnings toast in the same
  // tick while the once-per-page marker was already spent, hiding them for the page.
  // The V2-PER-2 erased-placement conflict rides in that same toast (r.conflictText),
  // so no delayed second toast covers it either.
  const r = await saver.save({ rooms: sent.rooms || {}, overrides: sent.overrides || {} }, { extraBase: base, deferWarnings: true });
  // The exact sections the saver sent (foes as the caller deleted them locally, rooms/
  // overrides as erased here), so the ack can be adopted entry by entry (below) without
  // destroying edits made during the flight (V4-PER-3).
  return { r, where, sent: { foes: sentFoes || sent.foes || {}, rooms: sent.rooms || {}, overrides: sent.overrides || {} } };
}
// After a good erase save, adopt the server's merged rooms/overrides/foes into the editor's
// data. With `sent` (what the save sent), adoption is per-entry (adoptSavedDetailed +
// applyInPlace, the section saver's own merge): entries changed locally since the send —
// edits made during the flight — keep the person's version instead of being wholesale
// replaced by the saved sections (V4-PER-3). Without `sent`, the legacy whole-section
// assignment stands for any other caller.
export function adoptSavedFoeSections(data, r, sent) {
  if (!r || !r.ok || !r.sections) return;
  if (sent) {
    const secs = ['foes', 'rooms', 'overrides'];
    const pick = o => Object.fromEntries(secs.map(s => [s, (o && o[s]) || {}]));
    const adopted = adoptSavedDetailed(pick(data), pick(sent), pick(r.sections));
    applyInPlace(data, adopted.value);
    return;
  }
  if (r.sections.rooms) data.rooms = r.sections.rooms;
  if (r.sections.overrides) data.overrides = r.sections.overrides;
  if (r.sections.foes) data.foes = r.sections.foes;
}

// --- Room editor ------------------------------------------------------------------------------
export function saveRoomsEditor(saver) { return saver.save({}, { adopt: false }); }
// Cutting a piece of painted room art makes a drawing from the snapshot loaded before the name
// prompt: drawings the Art editor saved meanwhile stay, and the merged sprites come back.
export async function saveCutPiece(fresh, name, sprite) {
  const sprites = { ...fresh.sprites, [name]: sprite };
  const r = await saveSections({ sprites }, { base: { sprites: fresh.sprites }, deferWarnings: true }); // V8-persistence-1: the caller folds fresh warnings into its ready toast
  return { r, sprites };
}

// --- Room editor and Home adding shared/merged work -------------------------------------------
// Merge someone else's work into what this editor loaded, then save the merged data over that
// snapshot as base, so another editor's newer saves made meanwhile are merged not overwritten
// (R-ART-7). Returns { merged, sections, opts } for the caller to inspect conflicts and save.
export function planWorkAddition(mine, theirs, { shipped = [], takeTheirs = false } = {}) {
  const merged = mergeWork(mine, theirs, { shipped, takeTheirs });
  return { merged, sections: merged.data, opts: { base: mine } };
}
export function saveWorkAddition(plan) { return saveSections(plan.sections, plan.opts); }

// --- Texts editor -----------------------------------------------------------------------------
// Build the edit list from the editor's entries and edit map, apply it to a copy of the loaded
// data, and say which sections changed (what the editor saves through its saver). Returns
// { data, sections, count }.
export function textsSavePlan(data, entries, edits, { shippedMeta = {}, lore = {} } = {}) {
  const list = [];
  for (const e of entries || []) {
    const x = edits && typeof edits.get === 'function' ? edits.get(e.key) : edits && edits[e.key];
    if (!x) continue;
    list.push({
      room: e.room, kind: e.kind, index: e.index,
      text: x.text !== undefined ? x.text : e.text,
      padText: e.kind === 'sign' && (x.padText !== undefined || e.hasPadVariant) ? (x.padText !== undefined ? x.padText : e.padText) : undefined,
    });
  }
  const r = applyEdits(data, list, { shippedMeta, lore });
  const sections = {};
  if (r.changed.rooms) sections.rooms = r.data.rooms;
  if (r.changed.overrides) sections.overrides = r.data.overrides;
  return { data: r.data, sections, count: list.length };
}
