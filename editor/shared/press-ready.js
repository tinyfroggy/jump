// JUMP Studio, the page side: press a button only once the page is ready for it.
//
// The Studio sends `studio:press` (click #new) as soon as a page says hello, but a page binds
// its button handlers only after its async boot (data load) finishes. Clicking the static
// button before that lands on a handler-less element and is lost forever — the beginner's big
// gold "Make a level" card silently did nothing on a fresh frame (BEG-1). So a press now
// queues until the page is booted: either the page calls markBooted() in embed.js after its
// boot binds the handlers, or the queue sees the target button already has an onclick handler
// (every current press target binds with `.onclick =`), or — for a page that never signals —
// a generous wait expires and the press fires best-effort anyway.
//
// Pure and injectable (find/schedule) so node tests can drive it with a stub document whose
// handler binds late, exactly the fresh-frame race. embed.js is the only browser caller.

export const PRESS_DELAY_MS = 100;
export const PRESS_WAIT_TRIES = 150; // 15 s at the default delay: pages boot slower than that only when broken
export const PRESS_CLICK_TRIES = 50; // after boot, the button itself may still be rendered by JS

// A handler bound with el.onclick = fn is visible this way; addEventListener is not (those
// pages must call markBooted(), or take the best-effort press when the wait expires).
export const hasClickHandler = el => !!el && typeof el.onclick === 'function';

export function createPressQueue({
  find,
  schedule = (fn, ms) => setTimeout(fn, ms),
  delayMs = PRESS_DELAY_MS,
  maxWaitTries = PRESS_WAIT_TRIES,
  clickTries = PRESS_CLICK_TRIES,
  onBooted = null,
} = {}) {
  let booted = false;
  let waiting = false;
  const queue = [];

  const clickNow = (selector, triesLeft) => {
    const el = selector && find(selector);
    if (el && !el.disabled) { el.click(); return true; }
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

  const poll = triesLeft => {
    if (booted) return;
    // Ready when any queued target already carries its handler: the page finished binding.
    if (queue.some(selector => hasClickHandler(find(selector)))) { markBooted(); return; }
    if (triesLeft <= 0) { markBooted(); return; } // best effort: press rather than lose it silently
    schedule(() => poll(triesLeft - 1), delayMs);
  };

  function press(selector) {
    if (!selector) return;
    if (booted) { clickNow(selector, clickTries); return; }
    queue.push(selector);
    if (!waiting) { waiting = true; poll(maxWaitTries); }
  }

  return { press, markBooted, booted: () => booted, queued: () => queue.length };
}
