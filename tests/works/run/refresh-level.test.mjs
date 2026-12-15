// Lever-triggered level rebuilds (js/works/run.js refreshLevel): a fresh level
// built by buildLevel must keep the live gate-tile and lantern-pane state, and a
// recorded safe foothold whose floor was just opened must not be reused.
// Custom rooms are injected into ROOMS/RECTS before first use, like works-kit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, TILE } from '../../support/harness.mjs';
import { works } from '../../support/works-kit.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { inLight } from '../../../js/works/world/traps.js';

function grid(w, h) {
  const g = [];
  for (let r = 0; r < h; r++) g.push((r === 0 || r === h - 1 ? '#'.repeat(w) : `#${'.'.repeat(w - 2)}#`).split(''));
  return g;
}
const put = (g, c, r, ch) => { g[r][c] = ch; };

// ZRQ: gate column at col 30, a cond.H lever, lantern panes on row 12 (cols 20-23).
{
  const g = grid(60, 17);
  put(g, 4, 15, 'P'); put(g, 10, 15, 'l');
  put(g, 40, 15, 'H');
  for (let r = 1; r <= 15; r++) put(g, 30, r, 'G');
  ROOMS.ZRQ = {
    name: 'Test ZRQ', district: 'A', zone: 'Test', zoneId: 'wk_intake',
    map: g.map(r => r.join('')),
    params: { l: ['shutter:ZRQ'] },
    cond: { H: 'shutter:ZRQ' },
    traps: [{ kind: 'lantern', c: 22, r: 2, panes: { c0: 20, c1: 23, r: 12, w: 2 } }],
  };
  RECTS.ZRQ = [[40, 40, 2, 1]];
}
// ZRX: crumble tiles at cols 20-25 row 15 (floor row 16 opened under them), a cond lever.
{
  const g = grid(60, 17);
  put(g, 4, 15, 'P'); put(g, 19, 15, 'l');
  put(g, 40, 15, 'H');
  for (let c = 20; c <= 25; c++) { put(g, c, 15, '%'); put(g, c, 16, '.'); }
  ROOMS.ZRX = {
    name: 'Test ZRX', district: 'A', zone: 'Test', zoneId: 'wk_intake',
    map: g.map(r => r.join('')),
    params: { l: ['shutter:ZRX'] },
    cond: { H: 'shutter:ZRX' },
  };
  RECTS.ZRX = [[40, 40, 2, 1]];
}
// ZRS: an H floor segment (cols 20-22, row 16) with the lever standing on it.
{
  const g = grid(30, 17);
  put(g, 4, 15, 'P'); put(g, 21, 15, 'l');
  for (let c = 20; c <= 22; c++) put(g, c, 16, 'H');
  ROOMS.ZRS = {
    name: 'Test ZRS', district: 'A', zone: 'Test', zoneId: 'wk_intake',
    map: g.map(r => r.join('')),
    params: { l: ['shutter:ZRS'] },
    cond: { H: 'shutter:ZRS' },
  };
  RECTS.ZRS = [[40, 40, 2, 1]];
}

function enter(id) {
  const s = makeSim('flat');
  works.startWorks(s.world, 'new', { skipScene: true });
  works.devEnterRoom(s.world, id, null, { guns: ['pistol'], hook: true });
  s.world.works.dev = false; s.world.works.flags.delete('dev');
  return s;
}
const at = (s, c, bottom = 16 * TILE) => { s.place(c * TILE + TILE / 2, bottom); s.p.grounded = false; s.step(2); };

test('P2-2: a lever rebuild keeps open gates open in the tiles and lit lantern panes solid', () => {
  const s = enter('ZRQ');
  const run = s.world.works, level = () => s.world.level;
  const gateSolid = () => level().solid[8 * level().cols + 30];
  assert.equal(level().gatesOpen, true, 'gates open on entry');
  assert.equal(gateSolid(), 0, 'open gate tiles are not solid on entry');

  // Force one lantern pane lit, exactly as updateLantern would leave it.
  const lantern = run.traps.list.find(t => t.kind === 'lantern');
  const pane = lantern.panes[0];
  for (let c = pane.c0; c <= pane.c1; c++) level().solid[pane.r * level().cols + c] = 1;
  pane.on = true;
  const paneCx = ((pane.c0 + pane.c1 + 1) / 2) * TILE, paneCy = pane.r * TILE + TILE / 2;
  assert.ok(inLight(lantern, run.traps.t, paneCx, paneCy), 'the forced pane is in the light');

  // Pull the lever: this rebuilds the level through refreshLevel.
  at(s, 10);
  s.input.hold('interact');
  let pulled = false;
  for (let i = 0; i < 10 && !pulled; i++) { s.step(1); pulled = run.flags.has('shutter:ZRQ'); }
  s.input.release('interact');
  assert.ok(pulled, 'lever pulled');
  s.step(2);

  assert.equal(level().gatesOpen, true, 'gates stay open after the rebuild');
  assert.equal(gateSolid(), 0, 'open gate tiles are not solid after the rebuild');
  level().setGates(true);
  assert.equal(gateSolid(), 0, 'setGates(true) leaves open gate tiles not solid');
  assert.equal(pane.on, true, 'pane still lit');
  for (let c = pane.c0; c <= pane.c1; c++) assert.equal(level().solid[pane.r * level().cols + c], 1, `lit pane tile col ${c} is solid`);

  // Gameplay: the open gate column really is passable.
  at(s, 25);
  s.input.hold('right');
  let maxCol = 0;
  for (let i = 0; i < 300; i++) { s.step(1); maxCol = Math.max(maxCol, (s.p.x + s.p.w / 2) / TILE); }
  s.input.release('right');
  assert.ok(maxCol > 31, `walked through the open gate column (max col ${maxCol.toFixed(1)})`);
});

test('P2-3: a lever rebuild that opens the safe foothold floor revalidates run.safe/run.entry', () => {
  const s = enter('ZRS');
  const run = s.world.works, p = s.p;
  const supportAt = pt => {
    if (!pt) return false;
    const r = Math.round(pt.bottom / TILE), c = Math.floor(pt.x / TILE);
    return s.world.level.solid[r * s.world.level.cols + c] === 1;
  };

  s.place(21 * TILE + 8, 256); p.grounded = false; s.step(5);
  assert.ok(p.grounded, 'standing on the H floor');
  assert.ok(supportAt(run.safe), 'safe foothold is on the H floor before the pull');

  s.input.hold('interact'); s.step(2); s.input.release('interact');
  assert.ok(run.flags.has('shutter:ZRS'), 'lever pulled');
  assert.equal(s.world.level.solid[16 * s.world.level.cols + 21], 0, 'the H floor opened');
  assert.ok(supportAt(run.safe || run.entry), `hazard return point still has a floor (safe=${JSON.stringify(run.safe)} entry=${JSON.stringify(run.entry)})`);
  assert.ok(supportAt(run.entry), 'entry point still has a floor');

  // No further input: falling through the opened floor costs at most one heart
  // (the pit return landing on real ground), never a draining loop to death.
  for (let i = 0; i < 400; i++) s.step(1);
  assert.equal(run.deaths, 0, 'no death loop from the stale foothold');
  assert.equal(run.hp, 2, 'at most the one pit-fall heart was spent');
  assert.ok(p.grounded, 'standing on real ground after the return');
});

test('P3-4: a lever rebuild keeps a broken crumble gone (state and timer survive)', () => {
  const s = enter('ZRX');
  const run = s.world.works, p = s.p, lv = s.world.level;
  const idx = 15 * lv.cols + 22;
  const cr = lv.crumbles.get(idx);
  assert.equal(cr.state, 'idle');
  // Stand on the crumble until it breaks away.
  s.place(22 * TILE + 8, 15 * TILE); p.vx = 0; p.vy = 0;
  const n = s.until(x => x.world.level.crumbles.get(idx).state === 'gone', 240);
  assert.ok(n >= 0, 'the crumble broke while stood on');
  assert.equal(lv.solid[idx], 0, 'the broken crumble is not solid');
  const tBefore = cr.t;
  assert.ok(tBefore > 0, 'the gone timer is running');
  // Pull the lever in the same room: refreshLevel rebuilds the level.
  const oldLevel = s.world.level;
  p.x = 19 * TILE + 4; p.y = 16 * TILE - p.h; p.vx = 0; p.vy = 0;
  s.step(30);
  assert.ok(p.grounded, 'standing at the lever');
  s.input.hold('interact'); s.step(4); s.input.release('interact');
  assert.ok(run.flags.has('shutter:ZRX'), 'lever pulled');
  assert.notEqual(s.world.level, oldLevel, 'the level was rebuilt');
  const cr2 = s.world.level.crumbles.get(idx);
  assert.equal(cr2.state, 'gone', 'the broken crumble stays gone across the rebuild');
  assert.equal(s.world.level.solid[idx], 0, 'and stays non-solid');
  assert.ok(cr2.t > 0 && cr2.t <= tBefore + 1e-9, `the gone timer survives (${cr2.t} <= ${tBefore})`);
});
