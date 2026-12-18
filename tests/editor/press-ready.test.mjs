// BEG-1/BEG-17: a Studio press (#new from a Home card) must land only once the page has bound
// its handler. The old press() clicked as soon as the static button existed — before the page
// module finished its async boot and set onclick — so the click was lost silently (proven in a
// real browser on the base code; see tests/editor/studio-press.browser.test.mjs). Here the
// queue is driven against a stub whose handler binds late, the same race in miniature.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPressQueue, hasClickHandler } from '../../editor/shared/press-ready.js';

// A manual scheduler: callbacks queue up and run only when tick() is called, so "time" is exact.
function rig({ clickTries = 3 } = {}) {
  const pending = [];
  const els = new Map();
  const queue = createPressQueue({
    find: sel => els.get(sel) || null,
    schedule: fn => pending.push(fn),
    delayMs: 1, clickTries,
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

test('V6-COV-FLAKE: a press waits however long the boot takes and never clicks a handler-less button', () => {
  // The old queue gave up after a generous window (150 tries) and clicked best-effort: on a
  // busy machine the page's data load outlasted the window, the click landed on the static
  // button before its handler existed, and Home "Make a level" silently did nothing. The
  // press must instead survive any boot time and land when the handler binds.
  const { queue, tick, button } = rig();
  const el = button(); // static button exists, handler not yet bound (slow fresh frame)
  let handled = 0;
  queue.press('#new');
  tick(500); // far beyond any old window: still booting, nothing may be clicked
  assert.equal(el.clicks, 0, 'no handler-less click while the page is still booting');
  assert.equal(queue.booted(), false, 'not marked booted by a timeout');
  el.onclick = () => { handled++; }; // the slow boot finally binds #new
  tick(2);
  assert.equal(el.clicks, 1, 'the press lands when the handler binds, however late');
  assert.equal(handled, 1);
});

test('BEG-1: an addEventListener page that signals boot with markBooted() still gets its press', () => {
  const { queue, tick, button } = rig();
  const el = button(); // no .onclick ever: an addEventListener page (the embed.js contract: it must signal)
  let handled = 0;
  const origClick = el.click.bind(el);
  el.click = () => { origClick(); handled++; }; // the listener would fire on a real click()
  queue.press('#new');
  tick(5);
  assert.equal(handled, 0, 'not clicked before the page signals it is ready');
  queue.markBooted(); // handlers (listener included) are bound now
  assert.equal(handled, 1, 'the explicit boot signal delivers the press');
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
