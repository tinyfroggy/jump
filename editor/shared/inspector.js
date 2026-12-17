// JUMP Studio: the inspector, one card that tells you about any thing in the game or in your work
// (a Library entry, editor/library/catalog.js): its picture, what it is, its numbers, where it is
// used and what you can do with it. The Library shows it on the right; the Room editor shows a
// small one for the brush in hand. Styles: .insp in editor/shared/theme.css.
import { h } from './common.js';
import { thumbFrameIndex } from '../../js/works/custom/art-anim.js';

// entry    a catalog entry
// picture  (entry, px) -> a canvas (or null) of its picture, about px wide
// run      (action) -> do one of its actions
// room     (id) -> open a room (the "Used in" chips)
// compact  a smaller card (the Room editor's side panel); skip: action ids not to show
export function renderInspector(entry, { picture, run, room, compact = false, skip = [] } = {}) {
  if (!entry) return h('div', { class: 'insp insp-empty hint' }, 'Pick something to see what it is, where it is used and what you can do with it.');
  const pic = picture ? picture(entry, compact ? 72 : 168) : null;
  const tag = entry.mine ? h('span', { class: 'badge insp-mine' }, 'yours')
    : entry.art && entry.art.from === 'mine' ? h('span', { class: 'badge insp-mine', title: 'You redrew it: your drawing shows in the game' }, 'redrawn') : h('span', { class: 'badge' }, 'game');
  const used = entry.usedIn || [];
  const acts = (entry.actions || []).filter(a => !skip.includes(a.id));
  return h('div', { class: `insp${compact ? ' insp-compact' : ''}` },
    h('div', { class: 'insp-pic' }, pic || h('span', { class: 'insp-nopic' }, '?')),
    h('div', { class: 'insp-title' }, h('b', {}, entry.label), tag),
    entry.sub ? h('div', { class: 'insp-sub' }, entry.sub) : '',
    entry.blurb ? h('p', { class: 'insp-blurb' }, entry.blurb) : '',
    !compact && entry.stats && entry.stats.length ? h('dl', { class: 'insp-stats' }, ...entry.stats.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])) : '',
    h('div', { class: 'insp-used' },
      h('span', { class: 'insp-label' }, used.length ? `In ${used.length} room${used.length > 1 ? 's' : ''}` : 'In no room yet'),
      ...used.slice(0, compact ? 8 : 40).map(id => h('button', { class: 'chip', title: `Open ${id} in the Room editor`, onclick: () => room && room(id) }, id)),
      used.length > (compact ? 8 : 40) ? h('span', { class: 'hint' }, `+${used.length - (compact ? 8 : 40)} more`) : ''),
    entry.usedBy && entry.usedBy.length && !compact ? h('ul', { class: 'insp-by' }, ...entry.usedBy.map(t => h('li', {}, t))) : '',
    acts.length ? h('div', { class: 'insp-acts' }, ...acts.map((a, i) => h('button', { class: i === 0 && !compact ? 'primary' : '', 'data-icon': a.icon || '', title: a.hint || a.label, onclick: () => run && run(a) }, a.label))) : '');
}

// A sprite (palette + frames) scaled up by whole pixels to fit about `px` (never past 8x), on a
// dark square, for cards and the inspector. The picture is the idle run's first frame (or the
// first drawn frame), never a blank frame 1 (ART-14).
export function spriteThumb(sprite, px, frameCanvas) {
  const img = sprite && sprite.frames && sprite.frames[0] ? frameCanvas(sprite, thumbFrameIndex(sprite)) : null;
  if (!img || img.width < 1) return null;
  const k = Math.min(px / img.width, px / img.height);
  const s = k >= 1 ? Math.min(8, Math.floor(k)) : k;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
