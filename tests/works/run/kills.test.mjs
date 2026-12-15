// Play-test request: a foe killed stays dead (no refill when the room is re-entered, no respawn
// in the room, not after a death or a rest either). Carriers (harmless pogo launchers) still return.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, analytics } from '../../support/works-kit.mjs';
import { damageEnemy, createEnemy, enemyKindDef } from '../../../js/entities/enemy.js';
import { FOE_OF } from '../../../js/works/foes/roles.js';
import { startObserving, observe } from '../../../js/works/playdata/observe.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';

// QA W4-3 rooms: ZKK1 stacks a Veil Saint glyph 'z' (20,5) directly above a Tracker glyph
// 't' (20,6) — air-centred foes key to the tile BELOW their glyph, so both used to share one
// kill key. ZKK2 has the veil alone (for the pre-fix save migration check).
function kkRoom(id, placements) {
  const g = [];
  for (let r = 0; r < 17; r++) g.push((r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  g[15][4] = 'P';
  for (const [ch, c, r] of placements) g[r][c] = ch;
  ROOMS[id] = { name: `KK ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
}
kkRoom('ZKK1', [['z', 20, 5], ['t', 20, 6], ['c', 30, 15]]);
RECTS.ZKK1 = [[1200, 40, 2, 1]];
kkRoom('ZKK2', [['z', 20, 5]]);
RECTS.ZKK2 = [[1203, 40, 2, 1]];

const kill = (s, e) => { damageEnemy(s.world, e, 99, 'sword'); s.step(2); };

test('kills: a dead foe stays dead in the room, on re-entry and in the save', () => {
  const s = worksSim('B8', { grant: { hook: true } });
  const before = s.world.enemies.length;
  const foe = s.world.enemies.find(e => e.kind === 'wk_flayer');
  assert.ok(foe, 'B8 has a flayer');
  kill(s, foe);
  assert.equal(foe.dead, true);
  s.step(120 * 8);
  assert.equal(foe.dead, true, 'no respawn in the room (flayers used to return after 5 s)');
  works.devEnterRoom(s.world, 'B7', null, { hook: true });
  works.devEnterRoom(s.world, 'B8', null, { hook: true });
  assert.equal(s.world.enemies.length, before - 1, 'one foe fewer on re-entry');
  assert.ok(!s.world.enemies.some(e => e.worksKey === foe.worksKey), 'the flayer is gone');
  assert.ok([...s.run.flags].some(f => f.startsWith('kill:B8:')), 'recorded in the run flags (saved)');
});

test('kills: play data counts every death of a respawned carrier (same object), once per death', () => {
  // observe.js runs in the browser frame loop; stub the page it reads at start.
  globalThis.innerWidth = 800; globalThis.innerHeight = 600;
  globalThis.location = { protocol: 'file:' };
  globalThis.addEventListener = globalThis.addEventListener || (() => {});
  document.addEventListener = () => {};
  analytics.clearAnalytics();
  startObserving();
  const s = worksSim('ZF'); s.idle();
  const e = createEnemy({ kind: 'wk_carrier', x: 320, bottom: 256 });
  s.world.enemies.push(e);
  const world = { works: { roomId: 'ZF', ui: null, fade: null, boss: null }, enemies: [e], player: s.p, stats: {} };
  const input = { down: new Set(['x']), mouseX: 0, mouseY: 0, pad: null, aimDevice: 'mouse' };
  const menu = { open: false, home: false, screen: null };
  const kills = () => analytics.events().filter(ev => ev.type === 'kill' && ev.kind === 'wk_carrier').length;
  observe(world, input, menu);
  damageEnemy(s.world, e, 5, 'pistol'); e.lastHitBy = 'pistol';
  observe(world, input, menu);
  assert.equal(kills(), 1, 'first death recorded');
  observe(world, input, menu);
  assert.equal(kills(), 1, 'still-dead foe is not recorded twice');
  // A carrier respawns in-room as the SAME object (resetEnemy mutates it): being seen
  // alive again must re-arm the kill count.
  e.dead = false; e.hp = 1;
  observe(world, input, menu);
  damageEnemy(s.world, e, 5, 'pistol'); e.lastHitBy = 'pistol';
  observe(world, input, menu);
  assert.equal(kills(), 2, 'the respawned carrier\'s second death is recorded too');
});

// QA W4-3: killing one foe must never remove a different foe. Air-centred foes (veil 'z')
// spawn centred +16 px, so their box bottom lands in the tile below the glyph — the exact
// kill key of a foe glyph stacked there. Each glyph needs its own permanent-kill key.
test('kills: foes stacked under an air-centred glyph have separate kill keys (W4-3)', () => {
  const s = worksSim('ZKK1'); s.idle();
  const veil = s.world.enemies.find(e => e.kind === 'wk_veil');
  const tracker = s.world.enemies.find(e => e.kind === 'wk_tracker');
  assert.ok(veil && tracker, 'both stacked foes spawned');
  assert.notEqual(veil.worksKey, tracker.worksKey, 'the veil and the tracker under it key differently');
  kill(s, veil);
  assert.equal(veil.dead, true);
  works.devEnterRoom(s.world, 'ZKK1');
  assert.ok(!s.world.enemies.some(e => e.kind === 'wk_veil'), 'the killed veil stays dead on re-entry');
  assert.ok(s.world.enemies.some(e => e.kind === 'wk_tracker'), 'the tracker under it is still there');
  // Reverse order on a fresh run: killing the tracker must not remove the veil above it.
  const s2 = worksSim('ZKK1'); s2.idle();
  const t2 = s2.world.enemies.find(e => e.kind === 'wk_tracker');
  kill(s2, t2);
  works.devEnterRoom(s2.world, 'ZKK1');
  assert.ok(s2.world.enemies.some(e => e.kind === 'wk_veil'), 'the veil above a killed tracker is still there');
  assert.ok(!s2.world.enemies.some(e => e.kind === 'wk_tracker'), 'the killed tracker stays dead on re-entry');
});

// QA W4-3 (save compat): a pre-fix save recorded an air-centred foe's kill under the OLD
// tile key (the tile below its glyph). Where that key belonged to that foe alone (every
// shipped room), the kill must stay dead and migrate to the new key on entry.
test('kills: a pre-fix kill flag for a lone air-centred foe still holds and migrates (W4-3)', () => {
  const s = worksSim('ZKK2'); s.idle();
  const veil = s.world.enemies.find(e => e.kind === 'wk_veil');
  assert.ok(veil, 'the veil spawned');
  const legacy = `kill:ZKK2:20,6`; // old tile key: glyph row 5, box bottom in row 6
  assert.notEqual(veil.worksKey, legacy, 'the veil now keys by its exact spawn, not the tile below');
  s.run.flags.add(legacy);
  works.devEnterRoom(s.world, 'ZKK2');
  assert.ok(!s.world.enemies.some(e => e.kind === 'wk_veil'), 'the pre-fix recorded kill stays dead');
  assert.ok(s.run.flags.has(veil.worksKey), 'the flag migrated to the new key');
  assert.ok(!s.run.flags.has(legacy), 'the ambiguous legacy key is retired');
});

// QA W5-2: the Works rule is "killed foes stay dead" (only the carrier revives), so a
// per-kind respawn on a Works kind is a dead field that promises regrowth which never
// happens. Shipped Works kinds must carry no finite respawn except the carrier's.
test('kills: no shipped Works foe kind promises a respawn it never gets (W5-2)', () => {
  const kinds = [...new Set(Object.values(FOE_OF))].filter(k => k.startsWith('wk_'));
  assert.ok(kinds.includes('wk_carrier') && kinds.length > 1, 'the shipped Works kinds are registered');
  for (const kind of kinds) {
    const respawn = enemyKindDef(kind)?.respawn;
    if (kind === 'wk_carrier') assert.ok(Number.isFinite(respawn) && respawn > 0, 'the carrier keeps its revive (the one exception)');
    else assert.ok(respawn === undefined || respawn === Infinity, `${kind} has no finite per-kind respawn (Works kills are permanent)`);
  }
});

test('kills: carriers (pogo launchers) still come back', () => {
  const s = worksSim('A6');
  const c = s.world.enemies.find(e => e.kind === 'wk_carrier');
  assert.ok(c);
  kill(s, c);
  s.step(120 * 4);
  assert.equal(c.dead, false, 'respawned in the room');
  works.devEnterRoom(s.world, 'A5');
  works.devEnterRoom(s.world, 'A6');
  assert.equal(s.world.enemies.filter(e => e.kind === 'wk_carrier').length, 2);
});
