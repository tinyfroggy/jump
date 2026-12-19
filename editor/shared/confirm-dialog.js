// JUMP Studio: one custom confirm/prompt dialog for destructive actions (V2-coverage-4).
// Native confirm()/prompt() looked and behaved unlike every editor page (unstyled, OK/Cancel
// semantics easy to misread — e.g. OK meaning "take theirs"). Every editor that needs a
// yes/no on something destructive now asks through here, with button labels that say what
// will happen ("Delete room" / "Keep it"), the consequence in plain sentences, and — where
// one exists — how to get the work back.
//
//   await confirmAction({ title, message, confirmLabel, cancelLabel, danger }) -> boolean
//   await promptAction({ title, message, initial, confirmLabel, cancelLabel }) -> string | null
//
// Esc, backdrop click and Cancel all mean "no" (prompt: null). Multiple dialogs may stack
// (a confirm over an already-open editor dialog); the top one answers first.

import { h } from './common.js';

let styleDone = false;
function ensureStyle() {
  if (styleDone || typeof document === 'undefined') return;
  styleDone = true;
  const st = document.createElement('style');
  st.id = 'confirm-dialog-style';
  st.textContent = [
    'dialog.confirm-dialog { width: min(480px, 92vw); }',
    'dialog.confirm-dialog .confirm-msg { white-space: pre-line; margin: 8px 0 14px; }',
    'dialog.confirm-dialog .confirm-row { justify-content: flex-end; }',
    'dialog.confirm-dialog input[type=text] { width: 100%; margin: 4px 0 12px; }',
  ].join('\n');
  document.head.append(st);
}

function ask({ title, message, confirmLabel, cancelLabel, danger = false, prompt = null }) {
  return new Promise(resolve => {
    ensureStyle();
    const dlg = document.createElement('dialog');
    dlg.className = 'confirm-dialog';
    dlg.setAttribute('aria-label', title);
    let settled = false;
    const done = v => { if (settled) return; settled = true; dlg.remove(); resolve(v); };
    const confirmBtn = h('button', { class: danger ? 'danger' : 'primary', onclick: () => done(prompt === null ? true : (input.value)) }, confirmLabel);
    const cancelBtn = h('button', { onclick: () => done(prompt === null ? false : null) }, cancelLabel);
    let input = null;
    const kids = [h('h3', {}, title)];
    if (message) kids.push(h('p', { class: 'hint confirm-msg' }, message));
    if (prompt !== null) {
      input = h('input', { type: 'text', value: prompt, 'aria-label': title });
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); done(input.value); }
      });
      kids.push(input);
    }
    kids.push(h('div', { class: 'row confirm-row' }, confirmBtn, cancelBtn));
    dlg.append(...kids);
    dlg.addEventListener('cancel', e => { e.preventDefault(); done(prompt === null ? false : null); });
    dlg.addEventListener('click', e => { if (e.target === dlg) done(prompt === null ? false : null); });
    document.body.append(dlg);
    dlg.showModal();
    (input || cancelBtn).focus();
    if (input) input.select();
  });
}

export function confirmAction({ title = 'Are you sure?', message = '', confirmLabel = 'Yes, do it', cancelLabel = 'Keep it', danger = false } = {}) {
  return ask({ title, message, confirmLabel, cancelLabel, danger });
}

export function promptAction({ title = 'Name', message = '', initial = '', confirmLabel = 'Save', cancelLabel = 'Cancel' } = {}) {
  return ask({ title, message, confirmLabel, cancelLabel, danger: false, prompt: initial });
}
