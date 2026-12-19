// JUMP room editor: the "Start from a template…" dialog. The shapes themselves are pure
// logic in ./room-templates.js; this file only lays out the picture cards and asks before
// replacing a room. The host in editor/rooms/rooms.js supplies the room's size, shape and doors,
// a way to paint a preview with the room canvas's own tile painting, and apply(map, template).
import { h } from '../shared/common.js';
import { confirmAction } from '../shared/confirm-dialog.js'; // shared custom dialogs (V2-coverage-4)
import { TEMPLATES, buildTemplate } from './room-templates.js';

// Preview pixels per tile row/column: big enough to read, small enough for tall rooms.
const previewScale = cols => Math.max(2, Math.min(10, Math.round(320 / Math.max(1, cols))));

export function openRoomTemplates(host) {
  const { dlg, cols, rows } = host;
  const scale = previewScale(cols);
  const pick = async (tpl, map) => {
    if (!host.isEmpty && !(await confirmAction({ title: `Replace room ${host.roomId}'s map with the ${tpl.name} template?`, message: 'The tiles you painted will be replaced. You can undo this with Ctrl+Z.', confirmLabel: 'Replace map', cancelLabel: 'Keep my map', danger: true }))) return;
    dlg.close();
    host.apply(map, tpl);
  };
  const cards = TEMPLATES.map(tpl => {
    const map = buildTemplate(tpl.id, { cols, rows, cells: host.cells, doors: host.doors });
    const canvas = document.createElement('canvas');
    canvas.className = 'rt-preview';
    canvas.width = cols * scale;
    canvas.height = rows * scale;
    host.paintPreview(canvas, map, scale);
    return h('button', { class: 'rt-card', type: 'button', title: `Use the ${tpl.name} template`, onclick: () => pick(tpl, map) },
      canvas,
      h('span', { class: 'rt-name' }, tpl.name),
      h('span', { class: 'rt-desc' }, tpl.desc));
  });
  dlg.replaceChildren(
    h('h3', {}, 'Start from a template'),
    h('p', { class: 'hint rt-intro' }, `Pick a shape. It is drawn to fit this room (${cols} × ${rows} tiles), keeps the rock border, and keeps your door openings clear. Applying it replaces the whole map; Ctrl+Z undoes it in one step.`),
    h('div', { class: 'rt-grid' }, cards),
    h('div', { class: 'row rt-foot' },
      h('button', { type: 'button', onclick: () => dlg.close() }, 'Cancel'),
      h('span', { class: 'hint' }, 'Not sure? Pick one, look at the room, and press Ctrl+Z if you do not like it.')));
  if (!dlg.open) dlg.showModal();
}
