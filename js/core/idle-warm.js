// Shared idle-warm slice budget (R-PLAY-6 / R-ANIM-11). requestIdleCallback with a timeout can
// fire with didTimeout:true on a busy page, which gives the callback no idle time. A warm pass must
// still advance several jobs within a small real-time budget instead of yielding after one job
// and waiting 2 s again.
export const FORCED_SLICE_MS = 8;

// Budget in ms for one warm pass. An explicit budget always wins, for a timed-out (forced) idle
// callback and a normal one alike: a normal idle callback can arrive with timeRemaining() === 0 and
// still bakes up to that explicit budget. That is deliberate (R-PLAY-6: Chrome hands out tiny/zero
// idle remainders, and every production caller passes a bounded 8 ms budget). Without an explicit
// budget, a timed-out deadline uses the 8 ms slice and a normal idle deadline has no fixed budget
// (Infinity), so warmSliceSpent stops when timeRemaining runs out.
export function warmSliceBudget(deadline = null, budgetMs = Infinity) {
  return Number.isFinite(budgetMs) ? budgetMs : (deadline && deadline.didTimeout ? FORCED_SLICE_MS : Infinity);
}

// True when a pass that has already run at least one job should stop before the next one.
export function warmSliceSpent(deadline, start, budget) {
  if (Number.isFinite(budget)) return performance.now() - start >= budget;
  return !!(deadline && !deadline.didTimeout && typeof deadline.timeRemaining === 'function' && deadline.timeRemaining() <= 0);
}
