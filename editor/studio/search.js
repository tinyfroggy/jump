// JUMP Studio: the "Find anything" box (Ctrl+K). One list of everything you can open or do, built
// from the editor data and the shipped rooms, and a forgiving search over it. Pure: tests import it.
//
// An entry: { kind, id, label, sub, words, view, inner, click? }
//   kind   'action' | 'view' | 'room' | 'drawing' | 'enemy' | 'boss'
//   view   the Studio view it opens (editor/studio/workspaces.js); inner: that page's own hash
//   click  a button in that page to press once it shows (#new: New room, New drawing, …)

import { VIEWS, WORKSPACES } from './workspaces.js';
import { roomLabel, humanSpriteName } from '../shared/words.js'; // plain words first (BEG-6)
import { foeTier } from '../shared/foe-core.js'; // enemy / mini-boss / boss (ADR-1)

export const KIND_LABEL = { action: 'Do', view: 'Go to', room: 'Room', drawing: 'Drawing', enemy: 'Enemy', boss: 'Boss', block: 'Block' };

// Things to do, in plain words, with other words people may type for them.
export const ACTIONS = [
  { id: 'new-room', label: 'New room', sub: 'Add a room to the world', words: 'add create make level map screen', view: 'rooms', click: '#new' },
  { id: 'new-drawing', label: 'New drawing', sub: 'Pixel art: a character, enemy, block or background', words: 'add create make draw sprite art picture pixel', view: 'art', click: '#new' },
  { id: 'new-enemy', label: 'New enemy', sub: 'Pick how it moves, its health and its look', words: 'add create make foe monster creature', view: 'enemies', click: '#new' },
  { id: 'new-boss', label: 'New boss', sub: 'A big fight with phases and moves', words: 'add create make fight', view: 'bosses', click: '#new' },
  { id: 'library', label: 'Reuse something from the game', sub: 'Every enemy, boss, block, item and drawing, ready to use', words: 'library catalog catalogue browse all enemies bosses blocks items pieces copy reuse existing', view: 'library' },
  { id: 'make-level', label: 'Make a level', sub: 'A new room with a step-by-step checklist', words: 'level guide tutorial how start room checklist', view: 'rooms', click: '#new' },
  { id: 'hero', label: 'Redraw the hero', sub: 'Every pose of the player on one page', words: 'player character poses run jump idle skin reskin', view: 'hero' },
  { id: 'write-sign', label: 'Write a sign or a line', sub: 'Signs, lore plates and what people say', words: 'text words dialog dialogue npc lore', view: 'texts' },
  { id: 'finish', label: 'Can the game be finished?', sub: 'Which rooms each item opens', words: 'progress reach reachable route locked doors items', view: 'progress' },
  { id: 'play', label: 'Play the game', sub: 'Opens the game beside the editors', words: 'run start test playtest', play: true },
  { id: 'history', label: 'History of saves', sub: 'Look at or put back an older copy', words: 'undo backup restore version', view: 'rooms', click: '#historyBtn' },
  { id: 'share', label: 'Share my work', sub: 'One file with all your rooms and drawings', words: 'export send friend file', view: 'home', click: '#shareWork' },
  { id: 'open-shared', label: 'Open a shared map', sub: 'Add a friend\'s work to yours', words: 'import merge friend file', view: 'home', click: '#openShared' },
  { id: 'keys', label: 'Keyboard shortcuts', sub: 'Every key in the Studio', words: 'help keys hotkeys shortcuts', keys: true },
];

const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[_\-·.,:;/()]+/g, ' ').replace(/\s+/g, ' ').trim();

// Everything there is: actions, the views, every room, drawing, enemy and boss.
//   data   the editor data (js/works/custom-data.js shape)
//   rooms  { id: name } of the shipped rooms (js/works/rooms.js), so they can be found by name
export function buildIndex(data = {}, rooms = {}) {
  const out = [];
  for (const a of ACTIONS) out.push({ kind: 'action', ...a });
  for (const v of VIEWS) {
    const w = WORKSPACES.find(x => x.id === v.workspace);
    out.push({ kind: 'view', id: `view-${v.id}`, label: w.views.length > 1 ? `${w.label} › ${v.label}` : w.label, sub: w.blurb, words: `${v.label} ${v.page}`, view: v.id });
  }
  const roomIds = new Set([...Object.keys(rooms || {}), ...Object.keys(data.rooms || {})]);
  for (const id of [...roomIds].sort(byRoomId)) {
    const mine = (data.rooms || {})[id];
    const name = (mine && mine.name) || rooms[id] || '';
    out.push({ kind: 'room', id, label: roomLabel(id, name), sub: mine ? 'Your room' : (data.overrides || {})[id] ? 'Changed by you' : 'Room', words: `${id} ${name}`, view: 'rooms', inner: `room=${id}`, own: !!(mine || (data.overrides || {})[id]) });
  }
  for (const [n, s] of Object.entries(data.sprites || {}).sort(([a], [b]) => a.localeCompare(b))) {
    const f = s && s.frames && s.frames[0];
    const size = f && f.length ? `${f[0].length} x ${f.length}` : '';
    const frames = s && s.frames ? s.frames.length : 0;
    out.push({ kind: 'drawing', id: n, label: humanSpriteName(n), sub: [s && s.kind, size, frames > 1 ? `${frames} frames` : '', n && s && s.kind !== n ? n : ''].filter(Boolean).join(' · '), words: `${n} ${humanSpriteName(n)} ${s && s.kind || ''}`, view: 'art', inner: `sprite=${encodeURIComponent(n)}`, sprite: n, own: true });
  }
  // Your blocks (V2-content-3): definitions like foes and drawings — findable, openable in the Library.
  for (const [n, b] of Object.entries(data.blocks || {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!b) continue;
    const baseName = { '#': 'solid rock', '=': 'plank', X: 'cracked', Y: 'reinforced', '^': 'spikes up', v: 'spikes down', '<': 'spikes left', '>': 'spikes right', '~': 'slag', '.': 'decoration' }[b.base] || b.base || '';
    out.push({ kind: 'block', id: n, label: n, sub: `Your block · behaves like ${baseName}`, words: `${n} block ${b.art || ''} ${baseName} mine yours`, view: 'library', inner: `block=${encodeURIComponent(n)}`, sprite: b.art, own: true });
  }
  for (const [gl, f] of Object.entries(data.foes || {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!f) continue;
    const tier = foeTier(f), boss = tier !== 'enemy';
    out.push({ kind: boss ? 'boss' : 'enemy', id: gl, label: `${f.name || (boss ? 'Boss' : 'Enemy')} (your ${tier === 'mini' ? 'mini-boss' : tier} ${gl})`, sub: `${f.base || ''}, ${f.hp || '?'} health${f.sprite ? `, looks like ${humanSpriteName(f.sprite)} (${f.sprite})` : ''}`, words: `${f.name || ''} ${f.base || ''} ${f.sprite || ''} ${gl} ${tier}`, view: boss ? 'bosses' : 'enemies', inner: boss ? `boss=${encodeURIComponent(gl)}` : `enemy=${encodeURIComponent(gl)}`, sprite: f.sprite, own: true });
  }
  return out;
}

function byRoomId(a, b) {
  const pa = /^([A-Z])(\d+)$/.exec(a), pb = /^([A-Z])(\d+)$/.exec(b);
  if (pa && pb) return pa[1] === pb[1] ? +pa[2] - +pb[2] : pa[1].localeCompare(pb[1]);
  return a.localeCompare(b);
}

// How well one entry matches the query: 0 is no match, higher is better. Every word typed must be
// found somewhere (the name, the line under it or its other words); the name counts most, and the
// start of the name or of a word in it more than the middle.
export function score(entry, query) {
  const q = norm(query);
  if (!q) return entry.kind === 'action' ? 3 : entry.kind === 'view' ? 2 : 0;
  const label = norm(entry.label), sub = norm(entry.sub), words = norm(entry.words), id = norm(entry.id);
  let total = 0;
  for (const w of q.split(' ')) {
    let s = 0;
    if (id === w) s = 60;
    else if (label.startsWith(w)) s = 40;
    else if (new RegExp(`(^| )${escapeRe(w)}`).test(label)) s = 30;
    else if (label.includes(w)) s = 20;
    else if (new RegExp(`(^| )${escapeRe(w)}`).test(words)) s = 14;
    else if (words.includes(w)) s = 9;
    else if (sub.includes(w)) s = 5;
    else if (w.length >= 3 && subsequence(w, label)) s = 3;
    if (!s) return 0;
    total += s;
  }
  const kindBonus = { action: 6, view: 5, room: 3, drawing: 2, enemy: 2, boss: 2, block: 2 }[entry.kind] || 0;
  // V2-coverage-8: the user's own work outranks a shipped room on a name match ("bell" found
  // Bell Chapel before the user's own Bell-Flayed drawing and enemies).
  return total + kindBonus + (entry.own ? 8 : 0) - Math.min(8, label.length / 12);
}
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 'drwg' in 'drawing': the letters in order, gaps allowed (a last resort for typos and shorthand).
function subsequence(w, text) {
  let i = 0;
  for (const ch of text) if (ch === w[i] && ++i === w.length) return true;
  return false;
}

// The best matches first. With nothing typed: the actions and the places to go.
export function search(index, query, limit = 40) {
  return index
    .map((e, i) => ({ e, s: score(e, query), i }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map(x => x.e);
}
