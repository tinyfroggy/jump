// Where to go next: the main goal first, then at most one optional one.
import { WORLDS, worldIdOf } from '../rooms.js';

// --- where to go next (MV-04 play-test: the C district and the final boss were never found) -----
// The main goal first, then at most one optional one. `room` is where the map marks it (only
// drawn once that room has been visited: no spoilers by outline).
export function objectives(run) {
  const f = run.flags, v = run.visited, out = [];
  // A separate map has no story goals: only how much of it has been walked.
  if (run.world && run.world !== 'main') {
    const all = WORLDS[worldIdOf(run.world)].rooms;
    return [{ room: null, text: `${WORLDS[worldIdOf(run.world)].name}. Rooms walked: ${all.filter(id => v.has(id)).length} of ${all.length}.` }];
  }
  const inC = ['C4', 'C5', 'C6', 'C7', 'C8'].some(id => v.has(id));
  if (!f.has('boss:registrar')) {
    if (!run.hook.owned) out.push({ room: 'C3', text: "Find the Hook. It hangs in the Hook Cradle, up past the Keeper's Alcove (A4) and the Technician's Post." });
    else if (!inC) out.push({ room: 'C3', text: 'Cross the spike pit in the Hook Cradle: jump toward the ring over the pit, latch it, let go at the top of the swing.' });
    else if (!v.has('C7')) out.push({ room: 'C5', text: 'Climb through the Ledger Stacks to the Archive Gate. The Registrar waits beyond it.' });
    else out.push({ room: 'C8', text: 'The Registrar waits in Registrar Hall, through the Archive Gate. Rest first.' });
  }
  if (!f.has('boss:clerk') && (v.has('C5') || v.has('C6'))) out.push({ room: 'C6', optional: true, text: "A lesser machine, the Clerk, keeps an office past the Conduit Throat (C6)." });
  else if (!f.has('boss:counterweight') && v.has('B4')) out.push({ room: 'B4', optional: true, text: 'Something heavy swings in the pit west of the Vertebral Lift. It guards a launcher.' });
  else if (!f.has('boss:weighmaster') && v.has('A7')) out.push({ room: 'A7', optional: true, text: 'Something weighs a tithe in a hall off the bottom of the Freight Lift (A7). It keeps a heart piece.' });
  else if (!f.has('boss:matron') && v.has('B3')) out.push({ room: 'B3', optional: true, text: 'Red thread runs under a door at the far east of the Repair Bay (B3). Someone mends there. She keeps a heart piece.' });
  else if (!f.has('boss:abbess') && v.has('B1')) out.push({ room: 'B1', optional: true, text: 'A bell tolls behind the west wall at the foot of the spine (B1). A chapel; the Abbess keeps a heart piece.' });
  else if (!f.has('boss:scrivener') && v.has('B1')) out.push({ room: 'B1', optional: true, text: 'A metronome ticks behind the east wall of the spine (B1), above the chapel door. Past its traps something writes. It keeps a heart piece.' });
  if (!out.length) out.push({ room: null, text: `Nothing is asked of you now. Rooms walked: ${v.size} of ${WORLDS.main.rooms.length}.` });
  return out;
}
export function nextBanner(run, delay = 0) {
  const o = objectives(run)[0];
  if (o) run.nextUp = { title: o.optional ? 'OPTIONAL' : 'NEXT', sub: o.text, wait: delay };
}
