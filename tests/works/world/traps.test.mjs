// The Tolling Walk's machinery (B14, js/works/world/traps.js): metronome spikes, lantern bridges and the
// Gravity Bell. Each rule on its own, then a scripted player walks the whole room into B15.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, resetStorage, STEP } from '../../support/harness.mjs';
import { startWorks, devEnterRoom } from '../../../js/works/run.js';
import { TILE } from '../../../js/config.js';
import { TRAPS, TRAP_RULES, bandHeight, inLight, lanternPos, bellHit, flipTime, makeTraps } from '../../../js/works/world/traps.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { trapErrors } from '../../../tools/works/custom-apply.mjs';
import { createEnemy } from '../../../js/entities/enemy.js';

const HZ = Math.round(1 / STEP);

function trapSim(room = 'B14') {
  resetStorage();
  const sim = makeSim('flat');
  startWorks(sim.world, 'new', { skipScene: true, dev: true });
  devEnterRoom(sim.world, room);
  sim.step(2);
  return sim;
}
const traps = sim => sim.world.works.traps;
const trap = (sim, kind) => traps(sim).list.find(s => s.kind === kind);
const posOf = sim => ({ x: sim.p.x, y: sim.p.y });

test('traps: only B14 has machinery; every other room has none', () => {
  assert.deepEqual(Object.keys(TRAPS), ['B14']);
  const sim = trapSim('B13');
  assert.equal(traps(sim), null);
  assert.ok(traps(trapSim('B14')), 'B14 builds its traps on entry');
});

test('traps in a room of your own: a room\'s own list runs there, shipped rooms keep theirs', () => {
  // The plain builder: a room's own defs when given, else the shipped list by id.
  const mine = makeTraps('Z9', [{ kind: 'bell', c: 10, r: 2 }, { kind: 'metronome', c: 4, r: 12, row: 11, bands: [[8, 12]] }]);
  assert.deepEqual(mine.list.map(s => s.kind), ['bell', 'metronome']);
  assert.equal(mine.list[0].x, 10 * TILE);
  assert.equal(makeTraps('B14').list.length, TRAPS.B14.length, 'B14 still builds its shipped traps');
  assert.equal(makeTraps('Z9'), null, 'no list, no traps');
  assert.deepEqual(trapErrors('Z9', mine.list.map(({ x, y, panes, ...t }) => t), { w: 60, h: 17 }).filter(e => !/place|row|band/.test(e)), [], 'own traps check out');

  // In the game: a made room carrying traps builds them on entry, and the bell rings.
  const rows = [];
  for (let r = 0; r < 17; r++) rows.push(r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`);
  const g = rows.map(l => l.split(''));
  g[15][1] = 'P';
  ROOMS.ZT = { name: 'Trap test', district: 'A', zone: 'Test', zoneId: 'wk_intake', custom: true, map: g.map(r => r.join('')),
    traps: [{ kind: 'bell', c: 20, r: 2 }, { kind: 'metronome', c: 5, r: 16, row: 15, bands: [[25, 29], [33, 37]] }] };
  RECTS.ZT = [[90, 40, 2, 1]];
  const sim = trapSim('ZT');
  assert.deepEqual(traps(sim).list.map(s => s.kind), ['bell', 'metronome'], 'the room\'s own traps are built');
  assert.equal(trapSim('B13').world.works.traps, null, 'other rooms stay trapless');
});

test('metronome: one band up at a time, in order, each warned before it rises', () => {
  const m = TRAPS.B14.find(s => s.kind === 'metronome'), R = TRAP_RULES.metronome, n = m.bands.length;
  for (let t = 0; t < 3 * n * R.beat; t += 0.01) {
    const hot = m.bands.map((_, j) => bandHeight(m, j, t) >= R.hot);
    assert.ok(hot.filter(Boolean).length <= 1, `at most one band hot at t=${t.toFixed(2)}`);
  }
  for (let j = 0; j < n; j++) {
    assert.equal(bandHeight(m, j, j * R.beat + R.beat / 2), R.full, `band ${j} is up in its own beat`);
    assert.equal(bandHeight(m, j, j * R.beat - R.warn / 2 + n * R.beat), 4, `band ${j} shows its tips first`);
    assert.ok(4 < R.hot, 'the warning tips are harmless');
  }
});

test('metronome: a raised band costs 1 heart where you stand; a lowered one is safe ground', () => {
  const sim = trapSim(), run = sim.world.works, m = trap(sim, 'metronome'), R = TRAP_RULES.metronome;
  const [c0, c1] = m.bands[1], x = (c0 + c1 + 1) / 2 * TILE, floor = (m.row + 1) * TILE;
  const cyc = m.bands.length * R.beat;
  // band 1 is down for the whole of band 2's beat: stand on it, nothing happens
  traps(sim).t = cyc * 4 + 2 * R.beat + 0.05;
  sim.place(x, floor);
  sim.step(Math.round(0.6 * HZ));
  assert.equal(run.hp, 3, 'no hurt on a lowered band');
  assert.equal(run.fade, null, 'no hazard on a lowered band');
  assert.ok(Math.abs(sim.p.x + sim.p.w / 2 - x) < 2, 'still standing there');
  // wait for it to rise under the player: one heart, knockback and i-frames, but no return
  const n = sim.until(() => run.hp < 3, 3 * HZ);
  assert.ok(n >= 0, 'the rising band bit');
  assert.equal(run.hp, 2, 'one heart lost');
  assert.equal(run.fade, null, 'no hazard return: hurt where you stand');
  assert.ok(sim.p.iframeT > 0.9, 'i-frames granted');
  assert.ok(sim.p.vy < 0, 'knocked up off the band');
  assert.ok(sim.p.x + sim.p.w / 2 >= c0 * TILE && sim.p.x + sim.p.w / 2 <= (c1 + 1) * TILE, 'still over the band, not sent back to a foothold');
  // inside the i-frames the band cannot bite again at once
  sim.step(Math.round(0.5 * HZ));
  assert.equal(run.hp, 2, 'no second bite inside the i-frames');
  assert.equal(run.fade, null);
});

test('lantern: a pane is solid exactly while it lies in the light, and never lights up inside the player', () => {
  const sim = trapSim(), l = trap(sim, 'lantern'), level = sim.world.level;
  sim.place(4 * TILE, 12 * TILE); // far away, on the landing
  let litSeen = 0, darkSeen = 0;
  for (let i = 0; i < 6 * HZ; i++) {
    sim.step(1);
    const t = traps(sim).t;
    for (const pn of l.panes) {
      const cx = (pn.c0 + pn.c1 + 1) / 2 * TILE, cy = pn.r * TILE + TILE / 2, lit = inLight(l, t, cx, cy);
      assert.equal(pn.on, lit, `pane ${pn.c0} at t=${t.toFixed(2)}`);
      for (let c = pn.c0; c <= pn.c1; c++) assert.equal(!!level.solid[pn.r * level.cols + c], lit);
      if (lit) litSeen++; else darkSeen++;
    }
  }
  assert.ok(litSeen > 0 && darkSeen > 0);
  // every pane is lit at some moment of the swing (the pit can be crossed end to end)
  for (const pn of l.panes) {
    const cx = (pn.c0 + pn.c1 + 1) / 2 * TILE, cy = pn.r * TILE + TILE / 2;
    let ever = false;
    for (let t = 0; t < TRAP_RULES.lantern.period; t += 0.02) if (inLight(l, t, cx, cy)) ever = true;
    assert.ok(ever, `pane ${pn.c0} is lit at some point of the swing`);
  }
  // a pane does not turn solid through a body standing in it: hold the player inside pane 4's row
  // for a whole swing; the light passes over it, the glass stays away
  const pn = l.panes[4], pcx = (pn.c0 + 1) * TILE;
  let lightPassed = false;
  for (let i = 0; i < TRAP_RULES.lantern.period * HZ; i++) {
    sim.place(pcx, pn.r * TILE + 12);
    sim.step(1);
    if (inLight(l, traps(sim).t, pcx, pn.r * TILE + TILE / 2)) lightPassed = true;
    for (let c = pn.c0; c <= pn.c1; c++) assert.equal(!!level.solid[pn.r * level.cols + c], false, 'no glass inside the player');
  }
  assert.ok(lightPassed, 'the light did pass over the held pane');
});

test('lantern P2: a pane never lights up onto an enemy standing in it', () => {
  const sim = trapSim(), l = trap(sim, 'lantern'), level = sim.world.level;
  sim.place(4 * TILE, 12 * TILE); // the player far away on the landing
  const pn = l.panes[4];
  // A real foe held inside the pane's tiles (as a foe lingering in the pane airspace
  // would be when the light arrives): pinned before every step, like a slow foe
  // crossing the pane row. The glass must wait for it, as it waits for the player.
  // Pane 4 starts lit (the swing is centred at t=0): let it go dark first, so the
  // foe is in place before the light comes back for it.
  for (let i = 0; i < TRAP_RULES.lantern.period * HZ && pn.on; i++) sim.step(1);
  assert.equal(pn.on, false, 'pane 4 went dark before the foe was put in it');
  const foe = createEnemy({ kind: 'wk_salvager', x: pn.c0 * TILE + 16, bottom: pn.r * TILE + TILE });
  sim.world.enemies.push(foe);
  const pin = () => { foe.x = pn.c0 * TILE + 9; foe.y = pn.r * TILE + 3; foe.vx = 0; foe.vy = 0; };
  let lightPassed = false;
  for (let i = 0; i < TRAP_RULES.lantern.period * HZ; i++) {
    pin();
    sim.step(1);
    if (inLight(l, traps(sim).t, (pn.c0 + pn.c1 + 1) / 2 * TILE, pn.r * TILE + TILE / 2)) lightPassed = true;
    for (let c = pn.c0; c <= pn.c1; c++) assert.equal(!!level.solid[pn.r * level.cols + c], false, 'no glass inside the foe');
    assert.ok(!level.rectHitsSolid(foe.x, foe.y, foe.w, foe.h), 'the foe is never embedded in a lit pane');
  }
  assert.ok(lightPassed, 'the light did pass over the held pane while the foe was in it');
  // Once the foe is clear, the same pane lights normally again.
  let litAgain = false;
  for (let i = 0; i < TRAP_RULES.lantern.period * HZ && !litAgain; i++) {
    foe.x = 20 * TILE; foe.y = 11 * TILE; foe.vx = 0; foe.vy = 0;
    sim.step(1);
    if (pn.on) litAgain = true;
  }
  assert.ok(litAgain, 'the pane lights once the foe has left it');
});

test('gravity bell: a slash rings it, the player falls onto the ceiling and walks there, then gravity returns', () => {
  const sim = trapSim(), b = trap(sim, 'bell'), h = bellHit(b);
  const floor = 12 * TILE, ceiling = 6 * TILE;
  sim.place(b.x - 12, floor);
  sim.settle();
  sim.p.facing = 1;
  // jump and slash the bell at the top of the jump
  sim.input.hold('jump');
  sim.until(() => sim.p.vy > -30, HZ);
  sim.input.release('jump');
  sim.aim(h.x - (sim.p.x + sim.p.w / 2), h.y - (sim.p.y + 6));
  sim.input.tap('sword');
  assert.ok(sim.until(() => sim.p.gravSign === -1, HZ / 2) >= 0, 'the bell flipped gravity');
  assert.ok(sim.until(() => sim.p.grounded, HZ) >= 0, 'landed');
  assert.ok(Math.abs(sim.p.y - ceiling) < 1, `standing on the ceiling (y ${sim.p.y.toFixed(1)})`);
  // walk along the ceiling (a little: the spike pit starts two tiles east of the bell)
  const x0 = sim.p.x;
  sim.input.hold('right');
  sim.step(HZ / 4);
  sim.input.release('right');
  assert.ok(sim.p.x > x0 + 15 && Math.abs(sim.p.y - ceiling) < 1, 'walks upside down');
  // the tolls run out
  const left = flipTime() - traps(sim).flip.t;
  assert.ok(left > 0);
  sim.step(Math.ceil(left * HZ) + 2);
  assert.equal(sim.p.gravSign, 1, 'gravity is back');
  assert.equal(traps(sim).flip, null);
  assert.ok(sim.until(() => sim.p.grounded, 2 * HZ) >= 0, 'landed again');
  assert.ok(Math.abs(sim.p.y + sim.p.h - floor) < 1, `back on the floor (bottom ${(sim.p.y + sim.p.h).toFixed(1)})`);
});

test('gravity bell: a hanging-spike hit costs a heart in place and gravity stays flipped', () => {
  const sim = trapSim(), run = sim.world.works, b = trap(sim, 'bell');
  // upside down on the ceiling, into the hanging spikes: the hit knocks the player down off
  // them where they stand (no return, so the bell's flip is not settled early)
  traps(sim).flip = { t: 0, dur: flipTime(), bell: b, tolled: 0 };
  sim.p.gravSign = -1;
  sim.place(77.5 * TILE, 7 * TILE);
  const n = sim.until(() => run.hp < 3, HZ);
  assert.ok(n >= 0, 'the hanging spikes bit');
  assert.equal(run.hp, 2, 'one heart lost');
  assert.equal(run.fade, null, 'no hazard return');
  assert.ok(sim.p.iframeT > 0.9, 'i-frames granted');
  assert.ok(sim.p.vy > 0, 'knocked down, away from the ceiling spikes');
  assert.equal(sim.p.gravSign, -1, 'gravity is still flipped: the player was not sent anywhere');
  assert.ok(traps(sim).flip, 'the bell is still tolling');
});

// A scripted player: down from the B1 door, in step behind the metronome's wave, across the pit on
// the lantern's light, rings the bell and walks the ceiling over the spikes, out the east door.
test('B14 Tolling Walk: a scripted player crosses all three machines into B15 without a hazard', () => {
  const sim = trapSim(), run = sim.world.works, inp = sim.input;
  const m = trap(sim, 'metronome'), l = trap(sim, 'lantern'), b = trap(sim, 'bell'), R = TRAP_RULES.metronome;
  const cyc = m.bands.length * R.beat, cx = () => sim.p.x + sim.p.w / 2;
  const hazards = () => (run.fade && run.fade.kind === 'hazard') || run.hp < 3;
  let failed = null;
  const walkTo = (x, max = 20 * HZ) => {
    const r = sim.until(() => { if (hazards()) failed = failed || `hazard near x=${cx().toFixed(0)}`; const d = x - cx(); if (Math.abs(d) < 2) return true; inp.release(d > 0 ? 'left' : 'right'); inp.hold(d > 0 ? 'right' : 'left'); return false; }, max);
    inp.release('left'); inp.release('right');
    return r;
  };
  // 1. down the planks to the floor, to the first band
  const band0 = m.bands[0][0] * TILE;
  assert.ok(walkTo(band0 - 6) >= 0, 'reached the metronome run');
  sim.settle();
  // 2. go when band 0 has just gone down (start of band 1's beat), run behind the wave
  sim.until(() => { const u = traps(sim).t % cyc; return u > R.beat + 0.02 && u < R.beat + 0.06; }, 4 * HZ);
  assert.ok(walkTo(45 * TILE - 4) >= 0 && !failed, failed || 'through the metronome run');
  // 3. the lantern: wait at the pit's edge for the light at its west end, then ride it east
  const paneY = l.panes[0].r * TILE + TILE / 2;
  const axis = t => { const p = lanternPos(l, t); return p.x + Math.tan(p.a) * (paneY - p.y); };
  sim.until(() => { const t = traps(sim).t, P = TRAP_RULES.lantern.period; return ((t % P) + P) % P > 0.75 * P - 0.02 && ((t % P) + P) % P < 0.75 * P + 0.02; }, 6 * HZ);
  const pitEnd = 64 * TILE + 8;
  const rode = sim.until(() => {
    if (hazards()) failed = failed || `fell into the slag at x=${cx().toFixed(0)}`;
    if (cx() > pitEnd) return true;
    const goal = cx() > 62 * TILE ? pitEnd + 24 : Math.max(axis(traps(sim).t) + 36, 46 * TILE - 4), d = goal - cx();
    inp.release(d > 0 ? 'left' : 'right');
    if (Math.abs(d) > 3) inp.hold(d > 0 ? 'right' : 'left');
    return false;
  }, 8 * HZ);
  inp.release('left'); inp.release('right');
  assert.ok(rode >= 0 && !failed, failed || 'rode the light across the pit');
  // 4. ring the bell from just west of it
  const h = bellHit(b);
  assert.ok(walkTo(b.x - 12) >= 0 && !failed, failed || 'reached the bell');
  sim.settle();
  sim.p.facing = 1;
  inp.hold('jump');
  sim.until(() => sim.p.vy > -30, HZ);
  inp.release('jump');
  sim.aim(h.x - cx(), h.y - (sim.p.y + 6));
  inp.tap('sword');
  assert.ok(sim.until(() => sim.p.gravSign === -1, HZ / 2) >= 0, 'the bell rang');
  // 5. up onto the ceiling, east along it, a hop over the hanging spikes
  const spikes = 77 * TILE;
  let hopped = false;
  const out = sim.until(() => {
    if (hazards()) failed = failed || `hazard at x=${cx().toFixed(0)} gravity ${sim.p.gravSign}`;
    if (run.roomId === 'B15') return true;
    inp.hold('right');
    if (!hopped && sim.p.gravSign === -1 && sim.p.grounded && sim.p.x + sim.p.w > spikes - 22) { inp.hold('jump'); hopped = true; }
    if (hopped && sim.p.x > spikes + 2 * TILE) inp.release('jump');
    return false;
  }, 12 * HZ);
  inp.release('right'); inp.release('jump');
  assert.ok(out >= 0 && !failed, failed || `walked out east (at x=${cx().toFixed(0)}, room ${run.roomId})`);
  assert.equal(run.roomId, 'B15');
  assert.equal(run.hp, 3, 'crossed all three machines without losing a heart');
  assert.equal(sim.p.gravSign, 1, 'gravity is down in the next room');
});
