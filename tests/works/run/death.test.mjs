// The Unending Works: combat death vs environmental damage, boss-arena recovery, R retry.
// Real input (ScriptInput) for movement into foes and hazards; flat test rooms from works-kit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, bosses, col, FEET } from '../../support/works-kit.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { TILE } from '../../support/harness.mjs';
import { createEnemy } from '../../../js/entities/enemy.js';

const { HEALTH } = works;

// Walks in a direction until a fade (hazard / death) starts; returns the fade kind.
function walkUntilFade(s, dir = 'right', max = 900) {
  s.input.hold(dir);
  const n = s.until(x => x.run.fade, max);
  s.input.release(dir);
  assert.ok(n >= 0, `a fade started walking ${dir}`);
  return s.run.fade.kind;
}
const salvager = s => s.world.enemies.find(e => e.kind === 'wk_salvager');

// Activates the rest at col 6 with real input (interact), then closes the rest menu.
function restAt6(s) {
  s.at(6); s.step(5);
  s.input.tap('interact'); s.step(1);
  assert.equal(s.run.ui && s.run.ui.kind, 'rest');
  s.step(20);
  s.input.tap('back'); s.step(1);
  assert.equal(s.run.ui, null);
}

test('combat death: back to the last activated rest, HP restored, encounter reset, progress kept', () => {
  const s = worksSim('ZE', { grant: { guns: ['pistol'], hook: true } });
  restAt6(s);
  assert.equal(s.run.rest.room, 'ZE');
  assert.equal(s.run.rest.x, col(6));
  s.run.modules.add('ring'); s.run.flags.add('shutter:B1'); s.run.taken.add('gun:pistol');
  const foe = salvager(s);
  foe.hp = 1; // the encounter state before the death
  s.run.hp = 1;
  // Walk into the salvager (col 30): a contact hit kills.
  s.at(20);
  const kind = walkUntilFade(s, 'right');
  assert.equal(kind, 'death');
  assert.equal(s.run.deaths, 1);
  s.idle();
  s.step(1);
  assert.equal(s.run.roomId, 'ZE');
  assert.ok(Math.abs(s.center().x - col(6)) < 1, 'at the rest');
  assert.equal(s.run.hp, HEALTH.max, 'HP restored');
  const fresh = salvager(s);
  assert.notEqual(fresh, foe, 'the encounter was rebuilt');
  assert.ok(fresh.hp > 1, 'foe at full health');
  assert.ok(s.run.guns.has('pistol') && s.run.hook.owned && s.run.modules.has('ring'));
  assert.ok(s.run.flags.has('shutter:B1') && s.run.taken.has('gun:pistol'));
  assert.deepEqual(s.world.arsenal.slots.map(w => w.id), ['pistol']);
  // The rest is never at a foe: standing still there for 3 s does no harm.
  const hits = s.run.hits;
  s.step(120);
  assert.equal(s.run.hits, hits);
});

test('combat death with no activated rest falls back to the wake cradle in A1', () => {
  const s = worksSim('ZE');
  s.run.rest = null; // devEnterRoom stands in a rest: clear it (no rest activated)
  s.run.hp = 1;
  s.at(20);
  assert.equal(walkUntilFade(s, 'right'), 'death');
  s.idle();
  assert.equal(s.run.roomId, 'A1');
  const spawn = works.parseRoom('A1').spawn;
  assert.ok(Math.abs(s.center().x - spawn.x) < 1 && Math.abs(s.p.y + s.p.h - spawn.bottom) < 1);
  assert.equal(s.run.hp, HEALTH.max);
});

test('hazard (spikes): 1 heart, knockback and i-frames where you stand — no return to the foothold', () => {
  const s = worksSim('ZH');
  const foes = [...s.world.enemies];
  s.at(17); s.step(20);
  const safe = { ...s.run.safe };
  s.input.hold('right');
  const n = s.until(x => x.run.hp < 3, 600);
  s.input.release('right');
  assert.ok(n >= 0, 'the spikes bit');
  assert.equal(s.run.hp, 2, 'one heart lost');
  assert.equal(s.run.fade, null, 'no hazard return: the player stays put');
  assert.ok(s.p.iframeT > 0.9, 'i-frames granted');
  assert.ok(s.p.vy < 0, 'knocked up off the spikes');
  assert.ok(s.p.vx < 0, 'knocked back west, away from the spikes ahead');
  assert.ok(s.center().x > safe.x + 8, 'still up at the spikes, not sent back to the foothold');
  assert.equal(s.run.deaths, 0);
  assert.equal(s.run.roomId, 'ZH');
  assert.deepEqual(s.world.enemies, foes, 'the room is not reset');
});

test('hazard (spikes): standing on the spikes when i-frames expire costs another heart', () => {
  const s = worksSim('ZH');
  s.at(17); s.step(20);
  s.input.hold('right');
  s.until(x => x.run.hp < 3, 600);
  s.input.release('right');
  assert.equal(s.run.hp, 2);
  // Straight back onto the spikes inside the i-frames: free while they run (no rapid drain).
  s.place(col(21), FEET); s.p.vx = 0; s.p.vy = 0;
  s.step(60);
  assert.equal(s.run.hp, 2, 'i-frames protect against a second bite');
  assert.equal(s.run.fade, null);
  // Still there when they expire: another heart, still no return to the foothold.
  const n = s.until(x => x.run.hp < 2, 360);
  assert.ok(n >= 0, 'a second bite landed');
  assert.equal(s.run.hp, 1);
  assert.equal(s.run.fade, null);
  assert.ok(s.p.iframeT > 0.9, 'fresh i-frames from the second bite');
  assert.equal(s.run.deaths, 0);
});

test('hazard (spikes): where spikes sit decides standing safety — on your floor they bite, under a raised strip they do not (V2-beginner-8)', () => {
  // Editor-painted spikes are the same '^' glyph the shipped rooms use, through the same
  // RoomLevel/hazard code. What differs is only placement geometry: the danger box is the
  // bottom 7px of the spike tile, so a player standing UNDER a raised strip (head below
  // that box) is untouched, while spikes on the floor you stand on overlap the body and
  // bite standing, walking and landing alike. The beginner sim's "standing in spikes is
  // safe, landing hurts" was the raised-strip shape, not a different spike.
  const g = Array.from({ length: 17 }, (_, r) => Array.from({ length: 60 }, (_, c) => (r === 0 || r === 16 || c === 0 || c === 59 || r === 15) ? '#' : '.'));
  g[15][4] = 'P';
  for (let c = 10; c <= 14; c++) g[14][c] = '^'; // on the floor (row 14 on solid row 15)
  for (let c = 30; c <= 34; c++) { g[12][c] = '^'; g[13][c] = '#'; } // raised strip: spikes on a platform, gap row 14 under it
  ROOMS.ZSP5 = { name: 'Spike placement test', district: 'A', zone: 'Test', zoneId: 'wk_intake', custom: true, map: g.map(r => r.join('')) };
  RECTS.ZSP5 = [[150, 40, 2, 1]];
  const floorTop = 15 * TILE;
  // Standing under the raised strip for 6 simulated seconds: no bite.
  {
    const s = worksSim('ZSP5'); s.idle();
    s.place(col(32), floorTop); s.p.vx = 0; s.p.vy = 0; s.p.iframeT = 0; s.step(2);
    assert.equal(s.world.level.hazardAt(s.p.x + 1, s.p.y + 2, s.p.w - 2, s.p.h - 2), null, 'head below the raised danger box: no overlap');
    for (let i = 0; i < 360; i++) s.step(1);
    assert.equal(s.run.hp, HEALTH.max, 'standing under a raised spike strip is safe');
  }
  // Landing on top of the raised strip: bites.
  {
    const s = worksSim('ZSP5'); s.idle();
    s.place(col(32), 12 * TILE - 3 * TILE); s.p.vy = 0; s.p.iframeT = 0;
    const n = s.until(x => x.run.hp < HEALTH.max, 360);
    assert.ok(n >= 0, 'landing on the raised spikes bites');
    assert.equal(s.run.hp, HEALTH.max - 1);
  }
  // Standing in on-floor spikes: bites (existing ZH tests cover the repeat-bite rhythm).
  {
    const s = worksSim('ZSP5'); s.idle();
    s.place(col(12), floorTop); s.p.vx = 0; s.p.vy = 0; s.p.iframeT = 0;
    const n = s.until(x => x.run.hp < HEALTH.max, 360);
    assert.ok(n >= 0, 'standing in on-floor spikes bites');
    assert.equal(s.run.hp, HEALTH.max - 1);
  }
});

test('hazard (spikes): a hit at 1 HP is an ordinary death (back at the rest, HP restored)', () => {
  const s = worksSim('ZH');
  s.run.hp = 1;
  s.at(17); s.step(20);
  s.input.hold('right');
  const n = s.until(x => x.run.fade, 600);
  s.input.release('right');
  assert.ok(n >= 0, 'the lethal spike hit landed');
  assert.equal(s.run.fade.kind, 'death');
  assert.equal(s.run.hp, 0);
  s.idle(); s.step(1);
  assert.equal(s.run.deaths, 1);
  assert.equal(s.run.hp, HEALTH.max, 'HP restored on respawn');
  assert.equal(s.run.roomId, 'ZH');
});

test('hazard (spike directions): floor, ceiling and wall spikes cost 1 heart and knock away from their tips', () => {
  const rows = [];
  for (let r = 0; r < 17; r++) rows.push(r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`);
  const g = rows.map(l => l.split(''));
  g[15][4] = 'P';
  g[1][10] = 'v';
  g[10][20] = '>';
  g[10][30] = '<';
  g[15][40] = '^';
  ROOMS.ZW = { name: 'Directions test', district: 'A', zone: 'Test', zoneId: 'wk_intake', custom: true, map: g.map(r => r.join('')) };
  RECTS.ZW = [[90, 40, 2, 1]];
  for (const [label, x, bottom, away] of [
    ['floor spikes (^) knock up', 40 * TILE + 8, 16 * TILE, p => p.vy < 0],
    ['ceiling spikes (v) knock down', 10 * TILE + 8, TILE + 14, p => p.vy > 0],
    ['right-pointing spikes (>) knock east', 20 * TILE + 8, 11 * TILE, p => p.vx > 0],
    ['left-pointing spikes (<) knock west', 30 * TILE + 8, 11 * TILE, p => p.vx < 0],
  ]) {
    const s = worksSim('ZW');
    s.place(x, bottom);
    s.p.vx = 0; s.p.vy = 0; s.p.grounded = false; s.p.facing = 1;
    const n = s.until(q => q.run.hp < 3, 60);
    assert.ok(n >= 0, `${label}: the hit landed`);
    assert.equal(s.run.hp, 2, `${label}: one heart lost`);
    assert.equal(s.run.fade, null, `${label}: no return teleport`);
    assert.ok(s.p.iframeT > 0.9, `${label}: i-frames granted`);
    assert.ok(Math.abs(s.center().x - x) < 4, `${label}: hurt where it stood`);
    assert.ok(away(s.p), `${label} (vx ${s.p.vx.toFixed(0)}, vy ${s.p.vy.toFixed(0)})`);
    assert.equal(s.run.deaths, 0);
  }
});

test('P4-3: flipped gravity knocks away from a floating ^ strip approached from below (and keeps v ceiling knockback)', () => {
  const rows = [];
  for (let r = 0; r < 17; r++) rows.push(r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`);
  const g = rows.map(l => l.split(''));
  g[15][4] = 'P';
  for (let c = 18; c <= 24; c++) g[6][c] = '^'; // floating strip: spike box y 105..112, centre 108.5
  for (let c = 30; c <= 36; c++) g[1][c] = 'v'; // ceiling strip: spike box y 16..23, centre 19.5
  ROOMS.ZP4 = { name: 'Flipped spikes test', district: 'A', zone: 'Test', zoneId: 'wk_intake', custom: true, map: g.map(r => r.join('')) };
  RECTS.ZP4 = [[100, 40, 2, 1]];
  const hitVy = (setup) => {
    const s = worksSim('ZP4');
    s.idle();
    setup(s);
    for (let i = 0; i < 240; i++) {
      const hp = s.run.hp;
      s.step(1);
      if (s.run.hp < hp) return { s, vy: s.p.vy };
    }
    return { s, vy: null };
  };
  // Flipped: rise from below into the floating ^ strip. Away is world-down (+170), not into the strip.
  {
    const { s, vy } = hitVy(x => {
      x.p.gravSign = -1; x.p.grounded = false; x.p.facing = 1;
      x.place(21 * TILE + 8, 8 * TILE); // top just below the spike box (y 128), centre well below its centre
      x.p.vx = 0; x.p.vy = -50;
    });
    assert.equal(s.run.hp, 2, 'the ^ strip bit');
    assert.ok(vy > 0, `flipped ^ approached from below knocks world-down, away from the strip (vy=${vy})`);
  }
  // Shipped B14 shape, preserved: flipped player below ceiling v spikes is knocked down off them.
  {
    const { s, vy } = hitVy(x => {
      x.p.gravSign = -1; x.p.grounded = false; x.p.facing = 1;
      x.place(33 * TILE + 8, 2 * TILE + 8); // top just below the v box (y 40 > 23)
      x.p.vx = 0; x.p.vy = -50;
    });
    assert.equal(s.run.hp, 2, 'the v strip bit');
    assert.ok(vy > 0, `flipped v ceiling spikes knock world-down (vy=${vy})`);
  }
});

test('hazard (spikes): a downward slash pogoes off floor spikes without hurting the player', () => {
  const s = worksSim('ZH');
  s.at(10); s.step(10);
  assert.equal(s.run.hp, 3);
  s.place(col(21), 15 * TILE + 9 - 6); // feet just above the spike tips at cols 20..22
  s.p.vy = 0; s.p.grounded = false;
  s.aim(0, 1);
  s.input.tap('sword');
  const n = s.until(x => (x.world.stats.spikePogos || 0) > 0, 240);
  assert.ok(n >= 0, 'the downward slash pogoed off the spikes');
  assert.equal(s.run.hp, 3, 'pogoing off spikes costs no heart');
  assert.equal(s.run.fade, null);
  assert.ok(s.p.vy < 0, 'bounced up off the spikes');
  s.step(30);
  assert.equal(s.run.hp, 3, 'still unhurt as the pogo carries the player clear');
  assert.equal(s.run.fade, null);
});

test('hazard (slag): 1 heart and back to the foothold; a fast repeat still costs a heart', () => {
  // Slag keeps the foothold return (still 1 HP, never free): its pits in A8 / B14 lie a tile
  // below their surface with lips 4 tiles above the pit floor — past a single jump's 3 tiles —
  // and a bounce alone could strand the player in them until the hearts ran out.
  const s = worksSim('ZH');
  const foes = [...s.world.enemies];
  s.at(27); s.step(20);
  s.input.hold('right');
  s.until(x => x.run.fade, 600);
  s.input.release('right');
  assert.equal(s.run.fade && s.run.fade.kind, 'hazard');
  assert.equal(s.run.hp, 2, 'one heart lost');
  assert.ok(s.run.safe.x < 30 * TILE, 'the foothold is west of the slag pool');
  s.idle(); s.step(1);
  assert.equal(s.run.hp, 2);
  assert.equal(s.run.deaths, 0);
  assert.equal(s.run.roomId, 'ZH');
  assert.deepEqual(s.world.enemies, foes, 'the room is not reset');
  assert.ok(Math.abs(s.center().x - s.run.safe.x) < 0.01 && Math.abs(s.p.y + s.p.h - s.run.safe.bottom) < 0.01, 'back on the foothold');
  // Straight back in, inside the return i-frames: slag still costs its heart (never free).
  s.input.hold('right');
  s.until(x => x.run.fade, 600);
  s.input.release('right');
  assert.equal(s.run.fade && s.run.fade.kind, 'hazard');
  assert.equal(s.run.hp, 1, 'the repeat slag fall costs another heart');
  s.idle(); s.step(1);
  assert.equal(s.run.hp, 1);
  assert.equal(s.run.deaths, 0);
});

test('hazard (pit): falling below the room costs 1 heart and returns to the foothold; at 1 HP it kills', () => {
  const s = worksSim('ZH');
  s.at(39); s.step(20);
  s.input.hold('right');
  s.until(x => x.run.fade, 600);
  s.input.release('right');
  assert.equal(s.run.fade && s.run.fade.kind, 'hazard');
  assert.equal(s.run.hp, 2, 'one heart lost');
  assert.ok(s.run.safe.x < 42 * TILE, 'the foothold is west of the pit');
  s.idle(); s.step(1);
  assert.ok(Math.abs(s.center().x - s.run.safe.x) < 0.01 && Math.abs(s.p.y + s.p.h - s.run.safe.bottom) < 0.01, 'back on the foothold');
  assert.equal(s.run.hp, 2);
  assert.equal(s.run.deaths, 0);
  // A pit fall at 1 HP is an ordinary death.
  s.run.hp = 1; s.p.iframeT = 0;
  s.at(39); s.step(20);
  s.input.hold('right');
  s.until(x => x.run.fade, 600);
  s.input.release('right');
  assert.equal(s.run.fade && s.run.fade.kind, 'death');
  assert.equal(s.run.hp, 0);
  s.idle(); s.step(1);
  assert.equal(s.run.deaths, 1);
  assert.equal(s.run.hp, HEALTH.max, 'HP restored on respawn');
});

test('hazard after a combat knockback: combat i-frames spare the landing, then the spikes bite', () => {
  const s = worksSim('ZH');
  s.at(19); s.step(20);
  const c = s.center();
  s.world.damagePlayer(1, c.x - 12, c.y, 'test'); // knocked right, onto the spikes at cols 20..22
  assert.equal(s.run.hp, 2);
  s.step(30);
  assert.equal(s.run.hp, 2, 'the combat i-frames cover the landing on the spikes');
  assert.ok(s.center().x >= 20 * TILE, 'landed over the spikes');
  const n = s.until(x => x.run.hp < 2, 360);
  assert.ok(n >= 0, 'still on the spikes when the i-frames expire: another heart');
  assert.equal(s.run.hp, 1);
  assert.equal(s.run.fade, null, 'a spike bite where you stand, not a return');
  assert.equal(s.run.deaths, 0);
});

test('a foothold is never taken next to a contact foe (no hit loop on return)', () => {
  const s = worksSim('ZH');
  const foe = s.world.enemies[0];
  foe.contact = true;
  s.at(50); s.step(10);
  // Stand right beside the foe (frozen), on firm ground.
  foe.x = s.p.x + 12; foe.y = s.p.y + s.p.h - foe.h; foe.vx = 0; foe.stunT = 99;
  const before = { ...s.run.safe };
  s.step(1);
  assert.deepEqual(s.run.safe, before, 'no foothold beside a contact foe');
});

// A fake boss for the arena rules: activates when the player passes col 12, never attacks.
bosses.registerBoss('zboss', {
  create: () => ({ active: false, hp: 5 }),
  update(world, st) { if (!st.active && world.player.x > 12 * TILE) st.active = true; },
  defeated: st => st.hp <= 0,
  render() {},
});

test('boss attempt: a spike hit stays inside the arena and never clears the fight', () => {
  const s = worksSim('ZB');
  s.at(18); s.step(10);
  assert.ok(s.run.boss && s.run.boss.st.active, 'the fight started');
  assert.equal(s.world.level.gatesOpen, false, 'the gates closed');
  s.run.hp = 2;
  s.input.hold('right'); // east to the spikes at cols 30..31
  const n = s.until(x => x.run.hp < 2, 600);
  s.input.release('right');
  assert.ok(n >= 0, 'the arena spikes bit');
  assert.equal(s.run.hp, 1, 'one heart lost to the spikes');
  assert.equal(s.run.fade, null, 'no return: hurt where you stand');
  assert.ok(s.p.x > 9 * TILE, 'inside the arena (right of the gate)');
  assert.ok(s.run.boss.st.active, 'the fight is still running');
  assert.equal(s.run.boss.st.hp, 5);
  assert.equal(s.world.level.gatesOpen, false, 'the gates are still closed');
});

test('boss gates P2: closing waits for a foe standing in the gate, not only the player', () => {
  const s = worksSim('ZB');
  // A foe standing in the gate column (col 8): the gates must not shut onto it.
  const foe = createEnemy({ kind: 'wk_salvager', x: 8 * TILE + 8, bottom: FEET });
  s.world.enemies.push(foe);
  const pin = () => { foe.x = 8 * TILE + 2; foe.y = FEET - foe.h; foe.vx = 0; foe.vy = 0; };
  s.at(18); // past col 12: the fake boss activates and wants the gates shut
  for (let i = 0; i < 10; i++) { pin(); s.step(1); }
  assert.ok(s.run.boss && s.run.boss.st.active, 'the fight started');
  assert.equal(s.world.level.gatesOpen, true, 'the gate waits while a foe stands in it');
  foe.x = 20 * TILE; foe.y = FEET - foe.h; foe.vx = 0; foe.vy = 0;
  s.step(3);
  assert.equal(s.world.level.gatesOpen, false, 'the gate shuts once the doorway is clear');
});

test('boss attempt started mid-air from outside the arena: the foothold moves into the arena', () => {
  const s = worksSim('ZB');
  s.at(2); s.step(20);
  // Run, jump at col 6, double jump over the (open) gate line: the fight starts in the air.
  s.input.hold('right');
  s.until(x => x.p.x > 6 * TILE, 300);
  assert.ok(s.run.safe.x < 8 * TILE, 'the last foothold is outside the gate');
  s.input.hold('jump'); s.step(14); s.input.release('jump'); s.step(4);
  s.input.hold('jump');
  s.until(x => x.run.boss.st.active, 300);
  s.input.release('jump');
  assert.ok(s.run.safe.x > 9 * TILE, 'the foothold moved inside the closed arena (no landing yet)');
  assert.equal(s.world.level.hazardAt(s.run.safe.x - 12, s.run.safe.bottom - 18, 24, 18), null, 'and clear of the spikes');
  assert.ok(s.run.boss.st.active);
  assert.equal(s.p.grounded, false, 'airborne when the fight started');
  const hpBefore = s.run.hp;
  s.until(x => x.run.hp < hpBefore, 900); // lands and runs on to the arena spikes
  s.input.release('right');
  assert.equal(s.run.hp, hpBefore - 1, 'the spikes cost one heart');
  assert.equal(s.run.fade, null, 'no return out of the arena');
  assert.ok(s.p.x > 9 * TILE, `still inside the arena (x ${s.p.x.toFixed(0)})`);
  assert.equal(s.world.level.gatesOpen, false);
  assert.ok(s.run.boss.st.active);
});

test('R retry: back to the rest without healing, no death counted', () => {
  const s = worksSim('ZE');
  restAt6(s);
  s.at(25); s.step(5);
  s.run.hp = 2;
  s.input.tap('reset'); s.step(1);
  assert.equal(s.run.fade && s.run.fade.kind, 'retry');
  s.idle(); s.step(1);
  assert.ok(Math.abs(s.center().x - col(6)) < 1);
  assert.equal(s.run.hp, 2, 'retry never heals');
  assert.equal(s.run.deaths, 0);
});

test('FEET constant matches the test rooms', () => assert.equal(FEET, 256));

test('P3-3: hurt knockback is mirrored under flipped gravity (away from the ceiling)', () => {
  const s = worksSim('ZF');
  const p = s.p;
  // Normal gravity control on the floor: hurt from the right knocks left and up.
  s.at(10); s.step(20);
  assert.ok(p.grounded && p.gravSign === 1, 'standing on the floor');
  let c = s.center();
  assert.equal(s.world.damagePlayer(1, c.x + 10, c.y, 'test'), true);
  assert.equal(p.vx, -HEALTH.knockX);
  assert.equal(p.vy, -HEALTH.knockY, 'normal gravity: knocked up, away from the floor');
  // Flipped: stand on the ceiling, then the same hit must knock left and world-down.
  p.gravSign = -1; p.y = TILE; p.vx = 0; p.vy = 0; p.grounded = false; p.iframeT = 0; p.invulnT = 0;
  s.until(x => x.p.grounded, 300);
  assert.ok(p.grounded && p.gravSign === -1, `hanging on the ceiling (y=${p.y})`);
  s.run.hp = HEALTH.max;
  c = s.center();
  assert.equal(s.world.damagePlayer(1, c.x + 10, c.y, 'test'), true);
  assert.equal(p.vx, -HEALTH.knockX);
  assert.equal(p.vy, HEALTH.knockY, 'flipped gravity: knocked world-down, away from the ceiling');
});
