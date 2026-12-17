// Shared idle-warm slice budget (R-PLAY-6 / R-ANIM-11). requestIdleCallback with a timeout can
// fire with didTimeout:true on a busy page, which gives the callback no idle time. A warm pass must
// still advance several jobs within a small real-time budget instead of yielding after one job
// and waiting 2 s again.
export const FORCED_SLICE_MS = 8;

// Budget in ms for one warm pass: an explicit budget wins; a timed-out (forced) idle deadline uses
// the 8 ms slice; a normal idle deadline has no fixed budget and stops when timeRemaining runs out.
export function warmSliceBudget(deadline = null, budgetMs = Infinity) {
  return Number.isFinite(budgetMs) ? budgetMs : (deadline && deadline.didTimeout ? FORCED_SLICE_MS : Infinity);
}

// True when a pass that has already run at least one job should stop before the next one.
export function warmSliceSpent(deadline, start, budget) {
  if (Number.isFinite(budget)) return performance.now() - start >= budget;
  return !!(deadline && !deadline.didTimeout && typeof deadline.timeRemaining === 'function' && deadline.timeRemaining() <= 0);
}
