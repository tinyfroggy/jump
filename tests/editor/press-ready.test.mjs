// BEG-1/BEG-17: a Studio press (#new from a Home card) must land only once the page has bound
// its handler. The old press() clicked as soon as the static button existed — before the page
// module finished its async boot and set onclick — so the click was lost silently (proven in a
// real browser on the base code; see tests/editor/studio-press.browser.test.mjs). Here the
// queue is driven against a stub whose handler binds late, the same race in miniature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPressQueue, hasClickHandler } from '../../editor/shared/press-ready.js';

// A manual scheduler: callbacks queue up and run only when tick() is called, so "time" is exact.
function rig({ maxWaitTries = 10, clickTries = 3 } = {}) {
  const pending = [];
  const els = new Map();
  const queue = createPressQueue({
    find: sel => els.get(sel) || null,
    schedule: fn => pending.push(fn),
    delayMs: 1, maxWaitTries, clickTries,
  });
  const tick = (n = 1) => { for (let i = 0; i < n; i++) { const fns = pending.splice(0); fns.forEach(f => f()); } };
  const button = (sel = '#new') => {
    const el = { disabled: false, clicks: 0, click() { el.clicks++; if (el.onclick) el.onclick(); } };
    els.set(sel, el);
    return el;
  };
  return { queue, els, tick, button, pending };
}

test('BEG-1: a press queued before the handler binds lands once the handler exists, never before', () => {
  const { queue, tick, button } = rig();
  const el = button(); // static button exists, handler not yet bound (fresh frame)
  let handled = 0;
  queue.press('#new');
  tick(5);
  assert.equal(el.clicks, 0, 'nothing clicked while the page is still booting');
  assert.equal(handled, 0);
  el.onclick = () => { handled++; }; // boot finishes: the page binds #new
  tick(1);
  assert.equal(el.clicks, 1, 'the queued press fires as soon as the handler is bound');
  assert.equal(handled, 1);
  tick(10);
  assert.equal(el.clicks, 1, 'and only once');
});

test('BEG-1: markBooted() flushes queued presses at once (the explicit page signal)', () => {
  const { queue, tick, button } = rig();
  const el = button();
  let handled = 0;
  el.onclick = () => { handled++; };
  queue.press('#new');
  assert.equal(el.clicks, 1, 'a press whose handler is already bound clicks at once (the poll sees it)');
  queue.markBooted();
  assert.equal(queue.booted(), true);
  tick(5);
  assert.equal(el.clicks, 1, 'markBooted does not press twice');
});

test('BEG-1: after boot, presses click immediately and wait for a late-rendered button', () => {
  const { queue, tick, button } = rig();
  queue.markBooted();
  queue.press('#new'); // button not rendered yet
  tick(2);
  const el = button();
  let handled = 0;
  el.onclick = () => { handled++; };
  tick(1);
  assert.equal(handled, 1, 'the click retry finds the button once it exists');
});

test('BEG-1: a page that never signals and uses addEventListener still gets its press (best effort)', () => {
  const { queue, tick, button } = rig({ maxWaitTries: 4 });
  const el = button(); // no .onclick ever: an addEventListener page
  let handled = 0;
  const origClick = el.click.bind(el);
  el.click = () => { origClick(); handled++; }; // the listener would fire on a real click()
  queue.press('#new');
  tick(3);
  assert.equal(handled, 0, 'still waiting inside the generous window');
  tick(2);
  assert.equal(handled, 1, 'the press is delivered best-effort instead of lost forever');
});

test('BEG-1: disabled buttons are not clicked; empty selectors are ignored', () => {
  const { queue, tick, button } = rig();
  const el = button();
  el.disabled = true;
  el.onclick = () => {};
  queue.press('');
  queue.press(null);
  queue.markBooted();
  tick(10);
  assert.equal(el.clicks, 0);
  queue.press('#new'); // still disabled: clickNow retries then gives up without clicking
  tick(10);
  assert.equal(el.clicks, 0);
});

test('hasClickHandler reads only a bound onclick', () => {
  assert.equal(hasClickHandler(null), false);
  assert.equal(hasClickHandler({}), false);
  assert.equal(hasClickHandler({ onclick: null }), false);
  assert.equal(hasClickHandler({ onclick: () => {} }), true);
});
