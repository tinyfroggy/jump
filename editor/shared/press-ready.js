// JUMP Studio, the page side: press a button only once the page is ready for it.
//
// The Studio sends `studio:press` (click #new) as soon as a page says hello, but a page binds
// its button handlers only after its async boot (data load) finishes. Clicking the static
// button before that lands on a handler-less element and is lost forever — the beginner's big
// gold "Make a level" card silently did nothing on a fresh frame (BEG-1). So a press now
// queues until the page is booted: either the page calls markBooted() in embed.js after its
// boot binds the handlers, or the queue sees the target button already has an onclick handler
// (every current press target binds with `.onclick =`, and every press-target page calls
// markBooted() once bound).
//
// There is deliberately no expiry click. Boot time is unbounded in practice: it waits on data
// loads from the dev server, which crawl when the machine is busy (the full test suite failed
// Home "Make a level" this way — boot outlasted the old 15 s window, the queue clicked the
// handler-less button, called itself booted, and the press was gone: V6-COV-FLAKE). A press
// therefore waits for a positive signal (handler bound, or markBooted()) however long that
// takes, and never clicks a button that has neither. A page that binds with addEventListener
// must call markBooted() (embed.js contract); its press then lands on markBooted().
//
// Pure and injectable (find/schedule) so node tests can drive it with a stub document whose
// handler binds late, exactly the fresh-frame race. embed.js is the only browser caller.

export const PRESS_DELAY_MS = 100;
export const PRESS_CLICK_TRIES = 50; // after boot, the button itself may still be rendered by JS

// A handler bound with el.onclick = fn is visible this way; addEventListener is not (those
// pages must call markBooted()).
export const hasClickHandler = el => !!el && typeof el.onclick === 'function';

export function createPressQueue({
  find,
  schedule = (fn, ms) => setTimeout(fn, ms),
  delayMs = PRESS_DELAY_MS,
  clickTries = PRESS_CLICK_TRIES,
  onBooted = null,
} = {}) {
  let booted = false;
  let waiting = false;
  const queue = [];

  // Click only on a positive readiness signal: the page said it booted (handlers bound,
  // addEventListener included), or this button already carries its onclick. Never a
  // handler-less element — that click would vanish and take the press with it.
  const clickNow = (selector, triesLeft) => {
    const el = selector && find(selector);
    if (el && !el.disabled && (booted || hasClickHandler(el))) { el.click(); return true; }
    if (triesLeft > 0) schedule(() => clickNow(selector, triesLeft - 1), delayMs);
    return false;
  };

  function markBooted() {
    if (booted) return;
    booted = true;
    waiting = false;
    if (onBooted) onBooted();
    for (const selector of queue.splice(0)) clickNow(selector, clickTries);
  }

  const poll = () => {
    if (booted) return;
    // Ready when any queued target already carries its handler: the page finished binding.
    if (queue.some(selector => hasClickHandler(find(selector)))) { markBooted(); return; }
    // Still booting: keep waiting. However long the data load takes, the press lands when
    // the handler binds (or markBooted() is called) — it is never spent early.
    schedule(poll, delayMs);
  };

  function press(selector) {
    if (!selector) return;
    if (booted) { clickNow(selector, clickTries); return; }
    queue.push(selector);
    if (!waiting) { waiting = true; poll(); }
  }

  return { press, markBooted, booted: () => booted, queued: () => queue.length };
}
