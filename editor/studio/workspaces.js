// JUMP Studio: the workspaces in the left rail and the views inside each, as plain data, plus
// the Studio address (location.hash) in both directions. Pure: no DOM, so tests import it.
//
// A view is one editor page (editor/<page>/index.html) shown in the Studio's frame. Two views can
// share a page (Characters › Hero is the Art editor's hero kit): a page is loaded once, never twice,
// so two copies of one editor can never save over each other.
//
// The address is  #<view>  or  #<view>/<the page's own hash>,  for example
//   #rooms/room=A4&mode=art     the Room editor on A4, Art layers
//   #art/sprite=hero_run        the Art editor on one drawing
// so every place in every editor can be bookmarked, linked and reloaded.

export const WORKSPACES = [
  { id: 'home', label: 'Home', icon: 'home', blurb: 'Start here: what to make, your recent work, sharing.',
    views: [{ id: 'home', label: 'Home', page: 'home' }] },
  // The Library is part of World (the Room editor's left panel is the same library, for what a
  // room takes): one place to find a thing and put it in a room.
  { id: 'world', label: 'World', icon: 'tiles', blurb: 'Rooms, doors, enemies and items, everything you can reuse from the game, and whether the game can be finished.',
    views: [
      { id: 'rooms', label: 'Rooms', page: 'rooms', icon: 'tiles' },
      { id: 'library', label: 'Library', page: 'library', icon: 'grid' },
      { id: 'progress', label: 'Can it be finished?', page: 'progress', icon: 'target' },
    ] },
  { id: 'art', label: 'Art', icon: 'image', blurb: 'Pixel art: characters, enemies, blocks, backgrounds and their animations.',
    views: [{ id: 'art', label: 'Drawings', page: 'art', icon: 'image' }] },
  { id: 'cast', label: 'Characters', icon: 'skull', blurb: 'Who lives in the world: enemies, bosses and the hero.',
    views: [
      { id: 'enemies', label: 'Enemies', page: 'enemies', icon: 'skull' },
      { id: 'bosses', label: 'Bosses', page: 'bosses', icon: 'crown' },
      { id: 'hero', label: 'Hero', page: 'art', icon: 'hero', hash: 'herokit' },
    ] },
  { id: 'writing', label: 'Writing', icon: 'text', blurb: 'Every sign, lore plate and line people say.',
    views: [{ id: 'texts', label: 'Signs and lines', page: 'texts', icon: 'text' }] },
  { id: 'insights', label: 'Play data', icon: 'eye', blurb: 'How testers played: deaths, routes, heatmaps.',
    views: [{ id: 'play-data', label: 'Play data', page: 'play-data', icon: 'eye' }] },
];

export const VIEWS = WORKSPACES.flatMap(w => w.views.map(v => ({ ...v, workspace: w.id })));
export const PAGES = [...new Set(VIEWS.map(v => v.page))];
export const viewById = id => VIEWS.find(v => v.id === id) || null;
export const workspaceOf = viewId => { const v = viewById(viewId); return v ? WORKSPACES.find(w => w.id === v.workspace) : null; };
// The view a page shows when nothing more specific is asked: the first one that uses the page.
export const viewForPage = page => VIEWS.find(v => v.page === page && !v.hash) || VIEWS.find(v => v.page === page) || null;

// The Studio address of a view (and the page's own hash inside it).
export function studioHash(viewId, inner = '') {
  const v = viewById(viewId) || VIEWS[0];
  const rest = String(inner || '').replace(/^#/, '');
  return `#${v.id}${rest ? `/${rest}` : ''}`;
}

// '#rooms/room=A4' -> { view: 'rooms', inner: 'room=A4' }. An unknown or empty address is Home.
// Older addresses that named a page (#sprites, #analytics) still land in the right place, and a
// workspace's name (#cast, #insights) opens its first view.
const OLD_NAMES = { sprites: 'art', analytics: 'play-data', characters: 'enemies', world: 'rooms' };
export function parseStudioHash(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  const cut = raw.indexOf('/');
  let id;
  try { id = decodeURIComponent(cut < 0 ? raw : raw.slice(0, cut)); } catch { id = cut < 0 ? raw : raw.slice(0, cut); }
  id = id.trim().toLowerCase();
  const inner = cut < 0 ? '' : raw.slice(cut + 1);
  id = OLD_NAMES[id] || id;
  const ws = WORKSPACES.find(w => w.id === id);   // a workspace's name opens its first view
  const v = viewById(id) || (ws && ws.views[0]);
  if (!v) return { view: 'home', inner: '' };
  return { view: v.id, inner: inner || v.hash || '' };
}

// An editor page's URL inside the Studio (relative to editor/index.html).
export function pageUrl(page, inner = '') {
  const rest = String(inner || '').replace(/^#/, '');
  return `${page}/${rest ? `#${rest}` : ''}`;
}

// Which editor page a URL belongs to: '/editor/art/#sprite=x' -> { page: 'art', inner: 'sprite=x' }.
// The old single-file pages (rooms.html, sprites.html, …) are understood too. null for anything else.
const OLD_PAGES = { 'rooms.html': 'rooms', 'sprites.html': 'art', 'enemies.html': 'enemies', 'bosses.html': 'bosses', 'texts.html': 'texts', 'progress.html': 'progress', 'analytics.html': 'play-data' };
export function pageOfUrl(url) {
  let u;
  try { u = new URL(url, 'http://studio.invalid/editor/home/'); } catch { return null; }
  const m = /\/editor\/(?:([\w-]+)\/(?:index\.html)?|([\w-]+\.html))$/.exec(u.pathname);
  if (!m) return null;
  const page = m[1] || OLD_PAGES[m[2]];
  if (!page || !PAGES.includes(page)) return null;
  return { page, inner: u.hash.replace(/^#/, '') };
}

// Is a page saying it has unsaved work? Every editor writes its footer #state the same way:
// "● unsaved changes", "saved", "● not saved: see Checks", "no changes".
export const isDirtyState = text => /unsaved|not saved/i.test(String(text || ''));
