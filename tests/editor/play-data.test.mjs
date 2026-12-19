// The Room editor's play data overlay (editor/shared/play-data-logic.js, shared with the Play data
// viewer): parsing a game log, sessions and filters, deaths per tile and per room, time-spent
// heat, and the deadliest rooms.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGameLog, mergeGameLogs, splitSessions, aggregate, topDeadliest, logKind,
  heatCells, deathTiles, fmtClock, causeLabel, formatSummary,
} from '../../editor/shared/play-data-logic.js';
import { sampleGameLog, SAMPLE_NAME } from '../../editor/play-data/sample-log.js';

const at = (min) => 1_700_000_000_000 + min * 60e3;

// Two sessions: a normal run (A2, 5 deaths at 34,9 on spikes + one elsewhere), then a play-test
// of A2 (2 deaths at 34,9). Heat is stored for all sessions together, as the game stores it.
function sampleLog() {
  const ev = [];
  const push = (type, min, data = {}) => ev.push({ type, at: at(min), ...data });
  push('session', 0, { w: 800, h: 600, playtest: null });
  push('room_enter', 0, { room: 'A2' });
  push('room_exit', 1, { room: 'A2', dur: 40 });
  push('room_enter', 1, { room: 'A1' });
  push('room_exit', 2, { room: 'A1', dur: 20 });
  push('room_enter', 2, { room: 'A2' });
  for (let i = 0; i < 5; i++) push('death', 3 + i, { room: 'A2', x: 34, y: 9, cause: 'spikes' });
  push('death', 8, { room: 'A2', x: 10, y: 4, cause: 'wk_eye' });
  push('death', 9, { room: 'B6', x: 3, y: 3, cause: 'cw_crush' });
  push('kill', 10, { room: 'A2', kind: 'wk_eye', x: 12, y: 5 });
  push('room_exit', 10, { room: 'A2', dur: 60 });
  // play-test session (a 'session' record, 20 minutes later)
  push('session', 20, { w: 800, h: 600, playtest: 'A2' });
  push('room_enter', 20, { room: 'A2' });
  push('death', 21, { room: 'A2', x: 34, y: 9, cause: 'spikes' });
  push('death', 22, { room: 'A2', x: 34, y: 9, cause: 'spikes' });
  push('room_exit', 23, { room: 'A2', dur: 30 });
  return {
    created: 1_700_000_000_000,
    events: ev,
    heat: { A2: { '17,4': 80, '5,2': 20 }, A1: { '2,2': 10 } },
    roomStats: { A2: { hits: 7 } },
  };
}

test('parseGameLog takes the stored log and an export, and refuses other files', () => {
  const log = sampleLog();
  assert.equal(parseGameLog(log).events.length, log.events.length);
  assert.equal(parseGameLog(JSON.stringify({ exported: 'x', ...log })).created, log.created);
  assert.equal(parseGameLog('not json'), null);
  assert.equal(parseGameLog({ minutes: {}, events: [{ page: 'rooms', t: 1 }] }), null); // editor log
  assert.equal(parseGameLog({ events: 'nope' }), null);
  assert.equal(parseGameLog(null), null);
});

test('mergeGameLogs removes repeated records, sorts by time, and adds the heat', () => {
  const a = sampleLog(), b = sampleLog();
  b.events = b.events.slice(4); // the same session, sent twice (browser copy + file copy)
  const merged = mergeGameLogs([a, b]);
  assert.equal(merged.events.length, a.events.length);
  assert.equal(merged.heat.A2['17,4'], 160);
  assert.deepEqual(merged.events.map(e => e.at), [...merged.events.map(e => e.at)].sort((x, y) => x - y));
});

test('E2-7: the same log merged twice counts its heat and room counters once', () => {
  const log = sampleLog();
  const copy = JSON.parse(JSON.stringify(log));
  const once = mergeGameLogs([log]);
  const twice = mergeGameLogs([log, copy]);
  assert.deepEqual(twice.heat, once.heat, 'heat is not doubled by the same log supplied twice');
  assert.deepEqual(twice.roomStats, once.roomStats, 'room counters are not doubled');
  assert.equal(twice.events.length, once.events.length);
  // A genuinely different log (new event, its own heat) still adds.
  const other = JSON.parse(JSON.stringify(log));
  other.events = [...other.events, { type: 'death', room: 'A2', at: at(40), x: 1, y: 1, cause: 'spikes' }];
  other.heat = { A2: { '17,4': 1 } };
  const added = mergeGameLogs([log, other]);
  assert.equal(added.heat.A2['17,4'], once.heat.A2['17,4'] + 1);
});

test('sessions split on a session record and on a 30 minute gap, and know play-tests', () => {
  const ss = splitSessions(sampleLog().events);
  assert.equal(ss.length, 2);
  assert.equal(ss[0].isPlaytest, false);
  assert.equal(ss[1].isPlaytest, true);
  assert.equal(ss[1].playtest, 'A2');
  const gapped = splitSessions([
    { type: 'room_enter', room: 'A1', at: at(0) },
    { type: 'room_enter', room: 'A1', at: at(31) },
  ]);
  assert.equal(gapped.length, 2);
});

test('aggregate (all sessions): deaths per tile and per room, hottest tile, visits and time', () => {
  const agg = aggregate(sampleLog(), 'all');
  assert.equal(agg.hasData, true);
  assert.equal(agg.sessionCount, 2);
  const a2 = agg.rooms.A2;
  assert.equal(a2.deaths, 8);
  assert.equal(a2.entries, 3);
  assert.equal(a2.timeSec, 130); // 40 + 60 + 30
  assert.equal(Math.round(a2.avgSec), 43);
  const tiles = deathTiles(agg, 'A2');
  assert.deepEqual(tiles.map(t => [t.x, t.y, t.count]), [[34, 9, 7], [10, 4, 1]]);
  assert.deepEqual(a2.hottest, { x: 34, y: 9, count: 7, cause: 'spikes' });
  assert.equal(a2.kills, 1);
  assert.equal(agg.rooms.B6.deaths, 1);
  assert.deepEqual(topDeadliest(agg), [{ id: 'A2', deaths: 8 }, { id: 'B6', deaths: 1 }]);
  assert.deepEqual(heatCells(agg, 'A2'), [{ cx: 17, cy: 4, sec: 80 }, { cx: 5, cy: 2, sec: 20 }]);
});

test('aggregate (only the latest / only play-tests): counts follow the picked sessions', () => {
  const log = sampleLog();
  const latest = aggregate(log, 'latest');
  assert.equal(latest.sessionCount, 1);
  assert.equal(latest.rooms.A2.deaths, 2);
  assert.equal(latest.rooms.B6, undefined);
  const playtests = aggregate(log, 'playtest');
  assert.equal(playtests.sessionCount, 1);
  assert.equal(playtests.rooms.A2.deaths, 2);
  assert.equal(playtests.rooms.A2.hottest.count, 2);
  // heat is scaled to the picked sessions' share of the room's time: 30s of A2's 130s
  const scaled = heatCells(playtests, 'A2').find(c => c.cx === 17);
  assert.ok(Math.abs(scaled.sec - 80 * 30 / 130) < 1e-9, `scaled heat ${scaled.sec}`);
});

test('a death with no position still counts for the room, just not for a tile', () => {
  const log = sampleLog();
  log.events.push({ type: 'death', room: 'A2', at: at(30), cause: 'wk_eye' });
  const agg = aggregate(log, 'all');
  assert.equal(agg.rooms.A2.deaths, 9);
  assert.equal(deathTiles(agg, 'A2').reduce((n, t) => n + t.count, 0), 8);
});

test('topDeadliest order is steady: deaths first, then the room id', () => {
  const agg = aggregate({
    events: [
      { type: 'death', room: 'C3', at: 1 }, { type: 'death', room: 'C3', at: 2 },
      { type: 'death', room: 'A9', at: 3 }, { type: 'death', room: 'A9', at: 4 },
      { type: 'death', room: 'B1', at: 5 },
      { type: 'death', room: 'A2', at: 6 }, { type: 'death', room: 'A2', at: 7 }, { type: 'death', room: 'A2', at: 8 },
    ],
    heat: {},
  });
  assert.deepEqual(topDeadliest(agg), [{ id: 'A2', deaths: 3 }, { id: 'A9', deaths: 2 }, { id: 'C3', deaths: 2 }]);
});

test('times and causes are written in plain words', () => {
  assert.equal(fmtClock(0), '0:00');
  assert.equal(fmtClock(41), '0:41');
  assert.equal(fmtClock(125), '2:05');
  assert.equal(fmtClock(3725), '1:02:05');
  assert.equal(causeLabel('spikes'), 'spikes');
  assert.equal(causeLabel('wk_eye'), 'eye');
  assert.equal(causeLabel('cw_sweep'), 'Counterweight sweep');
  assert.equal(causeLabel('', '^'), 'spikes');
  assert.equal(causeLabel('wk_eye', '~'), 'slag');
  assert.equal(causeLabel(undefined), '');
});

test('the summary sentence names the deaths, the hottest tile, the average time and the sessions', () => {
  const agg = aggregate(sampleLog(), 'all');
  assert.equal(
    formatSummary(agg, 'A2', '^'),
    '8 deaths here · most at 34,9 (spikes) ×7 · average time in this room 0:43 · from 2 play sessions');
  assert.match(formatSummary(agg, 'C9'), /^0 deaths here · from 2 play sessions$/);
  const one = aggregate({ events: [{ type: 'session', at: 1 }, { type: 'death', room: 'A1', at: 2, x: 1, y: 2, cause: 'wk_eye' }], heat: {} });
  assert.equal(formatSummary(one, 'A1'), '1 death here · most at 1,2 (eye) · from 1 play session');
});

test('BEG-14: the bundled sample is a real game log the viewer can read', () => {
  const log = sampleGameLog();
  assert.equal(logKind(log), 'game', 'the sample is a game log, not an editor log');
  const parsed = parseGameLog(log);
  assert.ok(parsed && parsed.events.length >= 20, 'parses with its events kept');
  const agg = aggregate(parsed);
  assert.equal(agg.hasData, true);
  assert.equal(agg.sessionCount, 2, 'two sessions (a run and a play-test)');
  assert.ok(agg.rooms.A2.deaths >= 3, 'A2 spike deaths are counted');
  assert.ok(agg.rooms.B6.timeSec > 0 && agg.rooms.B6.entries >= 1, 'the boss room has time and visits');
  assert.equal(SAMPLE_NAME.includes('sample'), true, 'named as a made-up example, never passed off as real');
  // Each call is a fresh copy: mutating one cannot corrupt the next view of the sample.
  log.events.push({ type: 'death', room: 'A2', at: 1 });
  log.heat.A2['20,12'] = 99999;
  const fresh = sampleGameLog();
  assert.equal(fresh.events.some(e => e.at === 1), false);
  assert.equal(fresh.heat.A2['20,12'], 200);
});

test('no log, or an empty one, is honestly empty', () => {
  for (const empty of [null, { events: [], heat: {} }]) {
    const agg = aggregate(empty);
    assert.equal(agg.hasData, false);
    assert.equal(agg.sessionCount, 0);
    assert.deepEqual(topDeadliest(agg), []);
    assert.equal(formatSummary(agg, 'A2'), '0 deaths here');
  }
  // heat alone (a log whose events were trimmed) still counts as time spent
  const heatOnly = aggregate({ events: [], heat: { A2: { '1,1': 12 } } });
  assert.equal(heatOnly.hasData, true);
  assert.equal(heatOnly.rooms.A2.heatTotal, 12);
});
