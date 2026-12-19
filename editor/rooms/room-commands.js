// The Room editor's search box finds everything, not only brushes: what you can do here (New map,
// New room, Save, Play, Share, the grid, the tabs…), every room and map to open, and the rest of the
// Studio (drawings, enemies, bosses, blocks, the other editors), from the same index as Ctrl+K
// (editor/studio/search.js). Pure: tests import it.
//
// A command: { kind: 'action', id, label, sub, words, icon, run }
//   run.click  a button or switch on this page to press
//   run.tab    a right-hand tab to open first (sel, room, doors, checks)
//   run.mode   'tiles' or 'art': switch the editor to it first
//   run.fn     a named editor function (newMap)
//   run.world  a map id to switch to
// A Studio entry keeps its own fields (view, inner, click) and opens that view; a room opens here.

import { buildIndex, search, score } from '../studio/search.js';

// Things to do on this page, with other words people may type for them.
export const ROOM_COMMANDS = [
  { id: 'new-map', label: 'New map', sub: 'Start a separate map of your own from one room', words: 'create make add world separate own game start fresh another', icon: 'map', run: { fn: 'newMap' } },
  { id: 'new-room', label: 'New room', sub: 'Add a room to this map', words: 'add create make level screen area', icon: 'plus', run: { click: '#new' } },
  { id: 'make-level', label: 'Make a level', sub: 'A new room with a step-by-step checklist', words: 'level guide tutorial how start room checklist', icon: 'plus', run: { click: '#new' } },
  { id: 'rooms-browse', label: 'All rooms as pictures', sub: 'Browse and open any room (Ctrl+O)', words: 'browse open list pick choose find gallery thumbnails', icon: 'grid', run: { click: '#roomsBtn' } },
  { id: 'save', label: 'Save', sub: 'Save this room into the game (Ctrl+S)', words: 'store keep write commit', icon: 'save', run: { click: '#save' } },
  { id: 'play', label: 'Play this room', sub: 'Save, then play it here (P)', words: 'test playtest try run start game', icon: 'play', run: { click: '#play' } },
  { id: 'undo', label: 'Undo', sub: 'Ctrl+Z', words: 'back revert oops', icon: 'undo', run: { click: '#undo' } },
  { id: 'redo', label: 'Redo', sub: 'Ctrl+Y', words: 'again forward', icon: 'redo', run: { click: '#redo' } },
  { id: 'validate', label: 'Check this room', sub: 'Run the game\'s own rules without saving', words: 'validate verify problems errors test rules', icon: 'check', run: { click: '#validate' } },
  { id: 'mode-tiles', label: 'Paint tiles', sub: 'Rock, planks, traps, enemies, bosses, items (Tab)', words: 'tiles mode map paint blocks terrain', icon: 'tiles', run: { click: '#mTiles' } },
  { id: 'mode-art', label: 'Art layers', sub: 'Place drawings on the sky, back and front (Tab)', words: 'art mode pictures drawings decorate scenery layers sky back front lights effects', icon: 'image', run: { click: '#mArt' } },
  { id: 'cut-art', label: 'Cut a piece of the room art', sub: 'Drag a box over the room to keep it as a drawing (C)', words: 'cut piece copy art crop stamp', icon: 'cut', run: { mode: 'art', click: '#cutArt' } },
  { id: 'reload-art', label: 'Get the newest drawings', sub: 'Drawings saved in the Art editor since this page opened', words: 'reload refresh drawings art update', icon: 'refresh', run: { mode: 'art', click: '#reloadArt' } },
  { id: 'share', label: 'Share my work', sub: 'Download one file to send to a friend', words: 'send friend file export give', icon: 'swap', run: { click: '#share' } },
  { id: 'export', label: 'Export', sub: 'Download all editor data as a .json file', words: 'download backup json file save copy', icon: 'download', run: { click: '#export' } },
  { id: 'import', label: 'Import', sub: 'Load editor data or a friend\'s shared map', words: 'load open upload json file friend shared merge add', icon: 'upload', run: { click: '#import' } },
  { id: 'history', label: 'History of saves', sub: 'Look at or put back an older copy', words: 'undo backup restore version older', icon: 'history', run: { click: '#historyBtn' } },
  { id: 'keys', label: 'Help and keys', sub: 'How the Room editor works, every key', words: 'help keys hotkeys shortcuts how manual', icon: 'help', run: { click: '#help' } },
  { id: 'grid', label: 'Grid on or off', sub: 'The tile lines over the room', words: 'grid lines show hide toggle', icon: 'grid', run: { click: '#grid' } },
  { id: 'real-look', label: 'Real look on or off', sub: 'The room drawn as it looks in the game, or as flat tiles', words: 'real look game art flat tiles view show hide toggle', icon: 'eye', run: { click: '#realLook' } },
  { id: 'lock-doors', label: 'Lock doors on or off', sub: 'Stop doors moving when you paint near them', words: 'lock unlock doors toggle', icon: 'door', run: { click: '#lockDoors' } },
  { id: 'play-data', label: 'Play data on this room', sub: 'Where players died and how long they stayed (D)', words: 'deaths heatmap stats players time', icon: 'skull', run: { click: '#playDataBtn' } },
  { id: 'jump-guide', label: 'Jump guide', sub: 'Where the hero can jump from the tile under the mouse (J)', words: 'jump reach height distance guide', icon: 'up', run: { click: '#jumpGuide' } },
  { id: 'game-cam', label: 'Game camera', sub: 'See the real game screen under the mouse', words: 'camera screen view preview', icon: 'eye', run: { mode: 'art', click: '#gameCam' } },
  { id: 'zoom-in', label: 'Zoom in', sub: '+', words: 'bigger closer magnify', icon: 'plus', run: { click: '#zin' } },
  { id: 'zoom-out', label: 'Zoom out', sub: '-', words: 'smaller further', icon: 'minus', run: { click: '#zout' } },
  { id: 'fit', label: 'Centre the room', sub: 'Fit the room on the screen (0)', words: 'fit centre center whole view reset', icon: 'fit', run: { click: '#fitv' } },
  { id: 'map', label: 'World map on or off', sub: 'The small map of every room', words: 'map world overview minimap show hide', icon: 'map', run: { click: '#mapToggle' } },
  { id: 'tab-sel', label: 'Selected', sub: 'What you paint with, or the picked picture', words: 'tab selected brush card inspector', icon: 'target', run: { tab: 'sel' } },
  { id: 'tab-room', label: 'Room settings', sub: 'Name, size, music, sounds, boss, traps', words: 'tab room settings name rename size width height music sounds ambience boss fight params traps', icon: 'room', run: { tab: 'room' } },
  { id: 'tab-doors', label: 'Doors', sub: 'Every door of this room, add or move one', words: 'tab doors door add connect link exit entrance', icon: 'door', run: { tab: 'doors' } },
  { id: 'tab-checks', label: 'Checks', sub: 'Problems in this room and the level guide', words: 'tab checks problems warnings errors guide checklist', icon: 'check', run: { tab: 'checks' } },
];

// Ctrl+K entries this page does itself (the same word, a button here), or that would only
// reopen this page: left out of the Room editor's list.
const DONE_HERE = new Set(['new-room', 'make-level', 'play', 'history', 'share', 'keys', 'view-rooms']);

// Everything the Room editor's search can find.
//   data   the editor data (custom-data.js shape)
//   rooms  { id: name } of the shipped rooms
//   maps   [{ id, name }] the maps you can switch to (the game's own first)
export function buildRoomFinder(data = {}, rooms = {}, maps = []) {
  const out = ROOM_COMMANDS.map(c => ({ kind: 'action', ...c }));
  for (const m of maps) out.push({ kind: 'action', id: `map-${m.id}`, label: `Open map: ${m.name}`, sub: 'Switch the editor to this map', words: `map world switch ${m.name} ${m.id}`, icon: 'map', run: { world: m.id } });
  for (const e of buildIndex(data, rooms)) {
    if (DONE_HERE.has(e.id) && (e.kind === 'action' || e.kind === 'view')) continue;
    out.push(e);
  }
  return out;
}

// The best matches for the search box, best first: [{ entry, score }].
// Weak matches (a word found only in the line under a name) are dropped once something matches
// well, so the brushes below stay in sight.
export function findInRoomEditor(index, query, limit = 6) {
  if (!String(query || '').trim()) return [];
  const hits = search(index, query, limit).map(entry => ({ entry, score: score(entry, query) }));
  const top = hits.length ? hits[0].score : 0;
  return hits.filter(x => x.score >= top * 0.5);
}

// How well a brush matches, on the same scale, so Enter can pick between the best thing to do
// and the best brush to paint with.
export function brushScore(item, query) {
  if (!String(query || '').trim()) return 0;
  return score({ kind: 'brush', id: item.ch, label: item.name || item.label || '', words: `${item.label || ''} ${item.title || ''}`, sub: '' }, query);
}
