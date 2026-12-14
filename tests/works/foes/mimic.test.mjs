// The Ossuary Mimic (wk_mimic, glyph y): a grounded, anchored shrine, 32x32, 4 HP, placed in B7 on row 15.
// It never hurts on touch; only its orb does.
//   sealed   closed. BLOCKS every hit. Wakes after 0.25 s of seeing you within 118 px, or at once when an
//            attack is blocked by it while you are in its sight within 190 px.
//   rattle   0.75 s, still sealed (blocks hits). Locks e.dir toward the player when it starts: crossing over
//            does not turn it. e.high (boolean) is decided from an AIRBORNE player whose feet are 20 px or
//            more above the floor.
//   burst    0.25 s. Fires one deflectable horizontal orb along e.dir at y = floor - (high ? 36 : 7).
//   open     1.6 s, exposed; then sealed again. Burst and open are the only vulnerable states.
// Everything runs through the real Works sim: small flat rooms for the rules, the real B7 for the placement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_mimic', TILE = 16, W = 60, H = 17;
let seed = 1; const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

// Rooms with ids starting with Z (never in the room order, never saved). The Mimic stands at col 30 on the floor
// (centre x 488, spans 472..504).
let cell = 320;
function room(id, extra = () => {}) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][30] = 'y';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZY1');                           // open hall
room('ZY2', slab(1, 15, 26, 26));      // a wall at col 26 (x 416..432) between the player's side and the Mimic
room('ZY3', slab(1, 15, 36, 36));      // a wall at col 36 (x 576..592) just right of the Mimic
room('ZY4', slab(14, 15, 20, 24));     // a ledge (top at y 224, 32 px up) at cols 20..24

const mimicOf = s => s.world.enemies.find(e => e.kind === KIND);
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const secs = n => n * STEP;
const safe = s => { s.p.invulnT = 999; };
const open = s => { s.p.invulnT = 0; s.p.iframeT = 0; };
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e && !o.dead);
// The sim in a room, the player standing with its feet at `bottom` at `playerCol`, unhurt and unprotected.
function start(roomId, playerCol, { alone = false, bottom = FEET } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = mimicOf(s); assert.ok(e, `${roomId} has an Ossuary Mimic`);
  s.at(playerCol, bottom); open(s);
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 900, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);
const lasts = (s, e, st, each) => { let n = 0; while (e.state === st && n < 600) { s.step(1, each); n++; } assert.ok(n < 600, `${st} never ended`); return n; };
// Holds the player in the air (or anywhere) at a spot, every step.
const hold = (c, bottom) => s => { s.place(c, bottom); s.p.grounded = false; };
// Steps until the Mimic has an orb in flight; returns it.
function firstOrb(s, e, max = 120, each) {
  reach(s, () => orbs(s, e).length > 0, max, 'an orb', each);
  return orbs(s, e)[0];
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// --- what it is, and where ---------------------------------------------------------------------------
test('mimic: glyph y, anchored 32x32, 4 HP, a floor foe that starts sealed and never hurts on touch', () => {
  assert.equal(FOE_OF.y, KIND);
  assert.ok(!AIR_FOES.has('y'));
  const def = enemyKindDef(KIND);
  assert.deepEqual([def.w, def.h, def.hp, def.anchored], [32, 32, 4, true]);
  const { s, e } = start('ZY1', 4);
  s.step(30);
  assert.deepEqual([e.w, e.h, e.hp, e.state], [32, 32, 4, 'sealed']);
  assert.equal(e.y + e.h, FEET, 'standing on the floor row of its glyph');
  assert.equal(e.x + e.w / 2, 30 * TILE + TILE / 2);
  assert.equal(foeHurts(e), false);
});

const B7_AT = ROOMS.B7.map.flatMap((row, r) => [...row].map((ch, c) => (ch === 'y' ? [c, r] : null)).filter(Boolean));
test('mimic: B7 has exactly one, on row 15, standing on solid ground', () => {
  assert.equal(B7_AT.length, 1);
  assert.equal(B7_AT[0][1], 15);
  const { s, e } = start('B7', B7_AT[0][0] - 6, { alone: true, bottom: 16 * TILE });
  assert.equal(e.hp, 4);
  assert.equal(e.state, 'sealed');
  assert.equal(e.y + e.h, 16 * TILE, 'its feet are on the floor row');
  const lv = s.world.level;
  assert.equal(lv.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'not inside rock');
  assert.ok(lv.isSolidAt(e.x + 2, e.y + e.h + 1) && lv.isSolidAt(e.x + e.w - 2, e.y + e.h + 1), 'rock under both feet, not hanging over a gap');
});

// --- sealed: waking ----------------------------------------------------------------------------------
test('mimic: sealed stays shut when you are out of range or out of sight; 0.25 s of seeing you within 118 px wakes it', () => {
  let { s, e } = start('ZY1', 30 - 8);             // 128 px: too far
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(e.state, 'sealed'); assert.equal(orbs(s, e).length, 0); }
  ({ s, e } = start('ZY2', 22));                    // 128 px and a wall: neither
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(e.state, 'sealed'); }
  ({ s, e } = start('ZY2', 25));                    // 80 px, but behind the wall of ZY2 (col 26)
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(e.state, 'sealed', `no sight through rock (step ${i})`); }
  ({ s, e } = start('ZY1', 30 - 7));               // 112 px in the open
  const n = lasts(s, e, 'sealed');
  near(secs(n), 0.25, 0.06, 'sealed lasted');
  assert.equal(e.state, 'rattle');
});

test('mimic: sight must be unbroken: stepping out of range during the 0.25 s starts the count over', () => {
  const { s, e } = start('ZY1', 24);
  s.step(Math.round(0.15 / STEP));
  assert.equal(e.state, 'sealed');
  s.place(col(6), FEET); s.p.grounded = false; s.step(2);
  s.place(col(24), FEET); s.p.grounded = false;
  const n = lasts(s, e, 'sealed');
  assert.ok(secs(n) > 0.2, `a fresh quarter second (${secs(n).toFixed(2)} s)`);
});

test('mimic: a blocked attack wakes it at once when you are in its sight within 190 px, and only then', () => {
  const hit = (s, e) => damageEnemy(s.world, e, 1, 'pistol');
  let { s, e } = start('ZY1', 30 - 11);             // 176 px: outside 118, so only an attack wakes it
  s.step(Math.round(1 / STEP));
  assert.equal(e.state, 'sealed', 'it does not wake by sight alone from here');
  hit(s, e); s.step(3);
  assert.equal(e.hp, 4, 'the hit was blocked');
  assert.equal(e.state, 'rattle', 'woken by the blocked attack');
  ({ s, e } = start('ZY1', 30 - 13));               // 208 px: too far
  hit(s, e); s.step(30);
  assert.equal(e.state, 'sealed');
  assert.equal(e.hp, 4);
  ({ s, e } = start('ZY2', 22));                    // 128 px, behind a wall
  hit(s, e); s.step(30);
  assert.equal(e.state, 'sealed', 'no sight, no waking');
  assert.equal(e.hp, 4);
});

// --- vulnerability -----------------------------------------------------------------------------------
test('mimic: sealed and rattle block every hit; burst and open take them', () => {
  const take = (st, source) => {
    const { s, e } = start('ZY1', 24); safe(s);
    if (st === 'sealed') s.step(2);               // hit before it wakes (or just as it does)
    else inState(s, e, st);
    damageEnemy(s.world, e, 1, source);
    return e;
  };
  for (const st of ['sealed', 'rattle']) {
    for (const src of ['pistol', 'sword']) {
      const e = take(st, src);
      assert.equal(e.hp, 4, `${st}/${src}: blocked`);
      assert.equal(e.dead, false, `${st}/${src}`);
      assert.ok(!(e.stunT > 0), `${st}/${src}: not even stunned`);
    }
  }
  for (const st of ['burst', 'open']) {
    const e = take(st, 'pistol');
    assert.equal(e.hp, 3, `${st}: a pistol hit lands`);
    assert.equal(e.dead, false);
    const sw = take(st, 'sword');
    assert.equal(sw.hp, 3, `${st}: a sword slash does normal damage (4 HP is no fodder)`);
    assert.equal(sw.dead, false, `${st}: the Works sword rule, only fodder (<= 2 HP) dies in one slash`);
  }
});

test('mimic: four gun hits kill it while exposed; once it is sealed again hits are blocked again', () => {
  const { s, e } = start('ZY1', 24); safe(s);
  inState(s, e, 'open');
  for (let i = 0; i < 3; i++) damageEnemy(s.world, e, 1, 'pistol');
  assert.equal(e.hp, 1);
  assert.equal(e.dead, false);
  damageEnemy(s.world, e, 1, 'pistol');
  assert.equal(e.dead, true);
  assert.equal(foeHurts(e), false);
  const r = start('ZY1', 24); safe(r.s);
  inState(r.s, r.e, 'open'); inState(r.s, r.e, 'sealed');
  damageEnemy(r.s.world, r.e, 1, 'pistol');
  assert.equal(r.e.hp, 4, 'closed again: blocked');
});

test('mimic: a real sword slash is blocked while sealed, and hurts it for 1 once it is open', () => {
  const { s, e } = start('ZY1', 24); safe(s);
  // Right beside it on the near side, cutting toward it, while it is still sealed.
  const c = mid(e);
  s.place(c.x - e.w / 2 - 12, FEET); s.p.grounded = false; s.step(2);
  const pc = mid(s.p), c2 = mid(e);
  s.aim(c2.x - pc.x, c2.y - pc.y);
  s.input.tap('sword');
  for (let i = 0; i < 20; i++) { safe(s); s.step(1); }
  assert.ok(s.world.sword.activations > 0, 'the slash happened');
  assert.equal(e.hp, 4, 'the sealed Mimic took nothing');
  assert.equal(e.dead, false);
  assert.ok(e.state === 'sealed' || e.state === 'rattle', `still shut (${e.state})`);
  // Now open: stay beside it, cut again.
  inState(s, e, 'open', 600, () => safe(s));
  s.p.charges.sword = 0; s.p.chargeT.sword = -100;
  s.place(c.x - e.w / 2 - 12, FEET); s.p.grounded = false; s.step(2);
  const pc2 = mid(s.p), c3 = mid(e);
  s.aim(c3.x - pc2.x, c3.y - pc2.y);
  s.input.tap('sword');
  for (let i = 0; i < 20 && e.hp === 4; i++) { safe(s); s.step(1); }
  assert.equal(e.dead, false, 'the open Mimic did not fall to one slash');
  assert.equal(e.hp, 3, 'the slash did normal damage');
});

// --- the cycle ---------------------------------------------------------------------------------------
test('mimic: sealed, rattle 0.75, burst 0.25, open 1.6, sealed; one orb per cycle; never hurts on touch', () => {
  const { s, e } = start('ZY1', 24); safe(s);
  const seen = ['sealed'], at = {};
  for (let i = 0; i < 900 && !(seen.length > 5); i++) {
    const before = e.state;
    s.step(1);
    assert.equal(foeHurts(e), false);
    if (e.state !== before) { seen.push(e.state); at[`${before}>${e.state}`] ??= i; }
  }
  assert.deepEqual(seen.slice(0, 6), ['sealed', 'rattle', 'burst', 'open', 'sealed', 'rattle']);
  near(secs(at['rattle>burst'] - at['sealed>rattle']), 0.75, 0.07, 'rattle');
  near(secs(at['burst>open'] - at['rattle>burst']), 0.25, 0.07, 'burst');
  near(secs(at['open>sealed'] - at['burst>open']), 1.6, 0.1, 'open');
  // exactly one orb per cycle
  const r = start('ZY1', 24); safe(r.s);
  inState(r.s, r.e, 'burst');
  r.s.step(1);
  assert.equal(orbs(r.s, r.e).length, 1, 'one orb');
  inState(r.s, r.e, 'sealed', 900, () => assert.ok(orbs(r.s, r.e).length <= 1, 'never two at once'));
});

test('mimic: touching it in any state is harmless; only the orb can hurt', () => {
  const { s, e } = start('ZY1', 24); safe(s);
  const states = new Set();
  for (let i = 0; i < 700; i++) {
    const c = mid(e);
    if (i % 30 === 0) { open(s); s.place(c.x, FEET); s.p.grounded = false; } // standing inside its body
    const hp = s.run.hp, had = orbs(s, e).length;
    s.step(1);
    states.add(e.state);
    assert.equal(foeHurts(e), false, `no contact damage in ${e.state}`);
    if (s.run.hp < hp) assert.ok(had > 0 || orbs(s, e).length > 0, `${e.state}: only an orb hurts`);
  }
  for (const st of ['sealed', 'rattle', 'burst', 'open']) assert.ok(states.has(st), `visited ${st}`);
});

// --- the lock ----------------------------------------------------------------------------------------
test('mimic: the rattle locks its direction; crossing over the top does not turn the orb', () => {
  for (const [from, to, sign] of [[24, 38, -1], [36, 22, 1]]) {
    const { s, e } = start('ZY1', from);
    inState(s, e, 'rattle');
    assert.equal(e.dir, sign, `facing the player on the ${sign < 0 ? 'left' : 'right'}`);
    const hp = s.run.hp;
    s.place(col(to), FEET); s.p.grounded = false;           // the other side
    let burst = false;
    for (let i = 0; i < Math.round(1.5 / STEP) && !burst; i++) {
      s.step(1, hold(col(to), FEET));
      burst = e.state === 'burst';
      assert.equal(e.dir, sign, `the lock holds (state ${e.state}, step ${i})`);
    }
    assert.ok(burst, 'it went on to burst');
    const o = firstOrb(s, e, 10, hold(col(to), FEET));
    assert.equal(Math.sign(o.vx), sign, 'the orb flies where it was locked');
    assert.equal(e.dir, sign);
    s.step(Math.round(2.5 / STEP), hold(col(to), FEET));
    assert.equal(s.run.hp, hp, 'the player who crossed over is untouched');
  }
});

// --- the orb -----------------------------------------------------------------------------------------
test('mimic: the orb is one deflectable horizontal shot from the Mimic, low by default', () => {
  const { s, e } = start('ZY1', 24); safe(s);
  assert.equal(e.high, false, 'a grounded player: low');
  inState(s, e, 'burst');
  const o = firstOrb(s, e, 30);
  assert.equal(o.owner, 'enemy');
  assert.notEqual(o.deflectable, false);
  assert.equal(o.vy, 0, 'horizontal');
  assert.ok(o.vx < 0 && Math.abs(o.vx) > 40, 'toward the player on the left');
  near(o.y, FEET - 7, 2.5, 'low orb height');
  near(o.x, mid(e).x, 12, 'it leaves from the Mimic');
  const x0 = o.x; s.step(10);
  near(o.y, FEET - 7, 2.5, 'still at that height');
  assert.ok(o.x < x0, 'moving left');
});

test('mimic: high is true only for an airborne player 20 px or more above the floor; the orb follows', () => {
  const cases = [
    ['airborne 26 px up', FEET - 26, true],
    ['airborne 12 px up', FEET - 12, false],
    ['on the floor', FEET, false],
    ['standing on a ledge 32 px up (not airborne)', 14 * TILE, false],
  ];
  for (const [name, bottom, high] of cases) {
    const c = 24, { s, e } = start(name.includes('ledge') ? 'ZY4' : 'ZY1', c, { bottom }); safe(s);
    const air = name.startsWith('airborne'), each = air ? hold(col(c), bottom) : undefined;
    inState(s, e, 'rattle', 300, each);
    assert.equal(e.high, high, `${name}: high`);
    inState(s, e, 'burst', 100, each);
    const o = firstOrb(s, e, 30, each);
    near(o.y, FEET - (high ? 36 : 7), 2.5, `${name}: orb height`);
    assert.equal(o.vy, 0);
  }
});

test('mimic: a low orb hurts a player who stays on the floor; a high one passes over one who landed', () => {
  let { s, e } = start('ZY1', 24);
  let hp = s.run.hp;
  reach(s, () => s.run.hp < hp, 400, 'the low orb lands');
  assert.equal(hp - s.run.hp, 1, 'one point of health');
  assert.ok(['burst', 'open'].includes(e.state), `from the burst (${e.state})`);
  // High: lured up with a hover, then back on the floor when it fires.
  ({ s, e } = start('ZY1', 24, { bottom: FEET - 26 })); safe(s);
  inState(s, e, 'rattle', 300, hold(col(24), FEET - 26));
  assert.equal(e.high, true);
  inState(s, e, 'burst', 100, hold(col(24), FEET - 26));
  const o = firstOrb(s, e, 30);
  near(o.y, FEET - 36, 2.5, 'high orb');
  hp = s.run.hp; open(s);
  s.place(col(24), FEET); s.p.grounded = false;
  s.step(Math.round(2.5 / STEP), () => open(s));
  assert.equal(s.run.hp, hp, 'it passed over the head');
  assert.equal(s.world.stats.hits, 0);
});

test('mimic: a real slash turns its orb back, and the orb hits the exposed Mimic', () => {
  const { s, e } = start('ZY1', 24);
  s.p.charges.sword = 0; s.p.chargeT.sword = -100;
  let slashed = false;
  for (let i = 0; i < 600 && s.world.stats.reflectedHits === 0; i++) {
    const orb = orbs(s, e).find(o => o.owner === 'enemy'), pc = mid(s.p);
    if (orb && !slashed && Math.hypot(orb.x - pc.x, orb.y - pc.y) < 26) { s.aim(orb.x - pc.x, orb.y - pc.y); s.input.tap('sword'); slashed = true; }
    s.step(1);
  }
  assert.ok(slashed, 'the orb came within reach');
  assert.equal(s.world.stats.deflects, 1);
  assert.equal(s.world.stats.hits, 0, 'the player was not hurt');
  assert.equal(s.world.stats.reflectedHits, 1);
  assert.ok(e.hp < 4 || e.dead, `the Mimic took the hit (hp ${e.hp})`);
});

// --- walls -------------------------------------------------------------------------------------------
test('mimic: an orb stops at a wall and never crosses it', () => {
  const { s, e } = start('ZY3', 34); safe(s);       // right of the Mimic, between it and the wall of col 36
  inState(s, e, 'rattle');
  assert.equal(e.dir, 1);
  s.place(col(22), FEET); s.p.grounded = false;     // cross over: the orb flies right, alone, into the wall
  let maxX = -Infinity, seen = false;
  for (let i = 0; i < Math.round(3 / STEP); i++) {
    s.step(1, hold(col(22), FEET));
    for (const o of orbs(s, e)) { seen = true; maxX = Math.max(maxX, o.x); }
  }
  assert.ok(seen, 'an orb was fired');
  assert.ok(maxX < 36 * TILE + 8, `it never got past the wall face (x ${maxX.toFixed(0)})`);
  assert.equal(orbs(s, e).length, 0, 'it is gone');
});

test('mimic: no sight through a wall: sealed even close up, and a wall does not hide its harmless contact', () => {
  const { s, e } = start('ZY2', 25);                // col 26 is rock between
  for (let i = 0; i < 400; i++) { s.step(1); assert.equal(e.state, 'sealed'); assert.equal(foeHurts(e), false); }
  assert.equal(s.world.stats.hits, 0);
});

// --- the real B7 -------------------------------------------------------------------------------------
test('mimic: a whole cycle in the real B7: it wakes, locks onto the player, fires low along the floor', () => {
  const { s, e } = start('B7', B7_AT[0][0] - 6, { alone: true, bottom: 16 * TILE }); safe(s);
  assert.equal(e.state, 'sealed');
  inState(s, e, 'rattle', 240);
  assert.equal(e.dir, -1, 'the player is on its left');
  assert.equal(e.high, false);
  inState(s, e, 'burst', 240);
  const o = firstOrb(s, e, 10);
  assert.ok(o.vx < 0);
  near(o.y, 16 * TILE - 7, 2.5, 'low orb in B7');
  inState(s, e, 'open', 60);
  inState(s, e, 'sealed', 300);
  assert.equal(foeHurts(e), false);
  assert.equal(e.dead, false);
  assert.equal(e.hp, 4);
});

// --- repeatability -----------------------------------------------------------------------------------
test('mimic: deterministic, the same play gives the same states, directions and orbs twice', () => {
  const run = () => {
    const { s, e } = start('ZY1', 24); safe(s);
    const t = [];
    for (let i = 0; i < 600; i++) { s.step(1); t.push([e.state, e.dir, e.high, orbs(s, e).map(o => `${o.x.toFixed(2)},${o.y.toFixed(2)}`).join('|')]); }
    return JSON.stringify(t);
  };
  const a = run();
  assert.equal(a, run());
  assert.ok(a.includes('burst'));
});
