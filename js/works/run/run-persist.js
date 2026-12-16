// Saving the live Works run: one atomic write per meaningful change, with the stale-tab guard.
import { writeSave, saveToken } from '../save.js';
import { track } from '../playdata/analytics.js';
import { banner } from './run-banner.js';

export const liveSavedToken = w => { const t = saveToken(w); return t.startsWith('unavailable:') ? undefined : t; };

export function persist(run) {
  if (run.dev) return false; // developer-assisted runs never touch the player's save
  // Two tabs share one save record: if the stored record moved since this run loaded
  // (or last wrote), this tab is stale — refuse rather than overwrite newer progress
  // with a whole stale snapshot. The run keeps playing session-only until it reloads.
  // A momentarily unreadable slot is not a conflict (S6-2): the token guard in
  // ssetJson refuses that write on its own, with the generic retry banner.
  const current = saveToken(run.world);
  const conflict = run.savedToken !== undefined && !current.startsWith('unavailable:') && current !== run.savedToken;
  const ok = !conflict && writeSave({
    rest: run.rest, guns: [...run.guns], hook: run.hook.owned, modules: [...run.modules], equipped: [...run.equipped],
    taken: [...run.taken], flags: [...run.flags], visited: [...run.visited], rests: [...run.rests], seenExits: [...run.seenExits],
    time: run.time, deaths: run.deaths, hits: run.hits, shieldUsed: run.shieldUsed, complete: run.complete, bestTime: run.bestTime,
  }, run.world, run.savedToken);
  if (ok) { run.savedToken = liveSavedToken(run.world); run.saveWarned = false; }
  else if (!run.saveWarned) {
    // Once per failure streak: the player must know this session's progress is not being
    // saved. Later persists keep retrying silently until a write lands again.
    run.saveWarned = true;
    banner(run, 'COULD NOT SAVE', conflict ? 'Another tab saved newer progress. This tab will not overwrite it' : 'Progress is kept only for this session. Saving will retry', 4);
    track('save_failed', { room: run.roomId, conflict });
  }
  return ok;
}

// Persist the live run without leaving it (js/main.js calls this when the tab is hidden or
// closed, so hits/time — and a just-made ending choice — survive an abrupt close).
export function persistWorks(world) {
  if (world && world.works) persist(world.works);
}
