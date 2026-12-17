// JUMP Studio › Play data: a small made-up game log, so a first-time user can see what the
// page does before a tester sends real files (BEG-14). Pure data, shaped exactly like the
// game's own log (js/works/playdata/analytics.js): { created, events, heat, roomStats } with
// events carrying type/at/room and tile positions. Every call builds a fresh copy, so the
// viewer's merging can never mutate the sample for the next view.

export const SAMPLE_NAME = 'sample game log (made-up example)';

const AT = 1_700_000_000_000; // a fixed start: the sample is identical every time it is shown
const MIN = 60e3;

// Two sessions: a normal run (A1 -> A2, deaths on spikes and to an Eye, a boss beaten in B6),
// then a short play-test of A2 that dies twice in the same spike pit. Enough for every panel
// on the page (sessions, rooms + heatmap, bosses, pickups, perf) to have something to show.
export function sampleGameLog() {
  const events = [];
  const push = (type, min, data = {}) => events.push({ type, at: AT + min * MIN, ...data });
  push('session', 0, { w: 1280, h: 720, playtest: null });
  push('room_enter', 0, { room: 'A1' });
  push('damage', 1, { room: 'A1', cause: 'wk_eye', x: 6, y: 9 });
  push('kill', 1, { room: 'A1', kind: 'wk_eye', by: 'sword', x: 7, y: 9 });
  push('pickup', 2, { room: 'A1', item: 'vessel' });
  push('room_exit', 2, { room: 'A1', dur: 95 });
  push('room_enter', 2, { room: 'A2' });
  push('kill', 3, { room: 'A2', kind: 'wk_salvager', by: 'pistol', x: 12, y: 5 });
  push('death', 4, { room: 'A2', cause: 'spikes', x: 20, y: 12 });
  push('death', 5, { room: 'A2', cause: 'spikes', x: 20, y: 12 });
  push('damage', 6, { room: 'A2', cause: 'spikes', x: 20, y: 12 });
  push('room_exit', 7, { room: 'A2', dur: 240 });
  push('room_enter', 7, { room: 'B6' });
  push('boss_start', 8, { room: 'B6', boss: 'counterweight' });
  push('death', 9, { room: 'B6', cause: 'cw_crush', boss: 'counterweight', x: 10, y: 8 });
  push('boss_start', 10, { room: 'B6', boss: 'counterweight' });
  push('boss_defeat', 12, { room: 'B6', boss: 'counterweight' });
  push('pickup', 12, { room: 'B6', item: 'machinegun' });
  push('room_exit', 13, { room: 'B6', dur: 300 });
  push('perf', 14, { fps: 60, worst: 47 });
  push('active', 14, { idle: 12 });
  push('resume', 14, { dur: 4 });
  // Second session: a play-test of A2 from the Room editor.
  push('session', 30, { w: 1280, h: 720, playtest: 'A2' });
  push('room_enter', 30, { room: 'A2' });
  push('death', 31, { room: 'A2', cause: 'spikes', x: 20, y: 12 });
  push('room_exit', 33, { room: 'A2', dur: 150 });
  return {
    created: AT,
    events,
    heat: {
      A1: { '3,4': 40, '6,4': 55 },
      A2: { '10,6': 120, '17,5': 80, '20,12': 200 },
      B6: { '5,4': 90, '10,8': 140 },
    },
    roomStats: {
      A1: { fired: { pistol: 3 } },
      A2: { fired: { pistol: 11, rpg: 2 }, hits: 4 },
      B6: { fired: { machinegun: 40 }, hits: 9 },
    },
  };
}
