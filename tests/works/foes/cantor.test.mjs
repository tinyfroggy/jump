// The Cantor (wk_cantor, glyph b): a ground-anchored caster, 24x40, 5 HP, placed in B2 at col 67, row 11. Never hurts on touch.
//   watch    harmless. The player within ~185 px and in line of sight for 0.5 s (seen continuously) -> chant.
//   chant    0.8 s, frozen. e.notes = [{ x, y, bottom }] is fixed when it starts: one column above the player, and a
//            second one ahead of a player who moves sideways faster than ~35 px/s. A column with rock in its path, no
//            headroom or too close to the body is dropped; none left -> it keeps watching. Losing sight, a stun or
//            the Hook cancels the chant (no orbs).
//   release  one deflectable orb per note, straight down. Then `rest` (harmless, notes cleared), then watch again.
// Everything runs through the real Works sim: small flat rooms for the rules, the real B2 for placement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { STEP } from '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { FOE_OF, AIR_FOES, foeHurts } from '../../../js/works/foes/roles.js';
import { damageEnemy, enemyKindDef } from '../../../js/entities/enemy.js';

const KIND = 'wk_cantor', TILE = 16, W = 60, H = 17;
let seed = 1; const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

// Rooms with ids starting with Z (never in the room order, never saved). The Cantor stands at col 30 on the floor.
const rooms = {};
let cell = 220;
function room(id, extra = () => {}, cantorCol = 30) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][cantorCol] = 'b';
  extra(g);
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
const slab = (r0, r1, c0, c1) => g => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = '#'; };
room('ZK1');                            // open hall
room('ZK2', slab(1, 15, 22, 22));       // a wall at col 22 between the player's side and the Cantor
room('ZK3', slab(13, 13, 36, 44));      // a low ceiling (32 px of air) over cols 36..44
room('ZK4', slab(9, 10, 36, 44));       // rock overhead, over the point the orbs would start from

const cantorOf = s => s.world.enemies.find(e => e.kind === KIND);
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const secs = n => n * STEP;
const safe = s => { s.p.invulnT = 999; };
const open = s => { s.p.invulnT = 0; s.p.iframeT = 0; };
const orbs = (s, e) => s.world.hostiles.filter(o => o.source === e);
function start(roomId, playerCol, { alone = false, bottom = FEET } = {}) {
  reseed();
  const s = worksSim(roomId); s.idle();
  if (alone) for (const o of s.world.enemies) if (o.kind !== KIND) { o.dead = true; o.respawnT = Infinity; }
  const e = cantorOf(s); assert.ok(e, `${roomId} has a Cantor`);
  s.at(playerCol, bottom); open(s);
  return { s, e };
}
const reach = (s, pred, max, what, each) => { const n = s.until(pred, max, each); assert.ok(n >= 0, `never reached: ${what}`); return n; };
const inState = (s, e, st, max = 900, each) => reach(s, () => e.state === st, max, `state ${st} (is ${e.state})`, each);
const lasts = (s, e, st, each) => { let n = 0; while (e.state === st && n < 600) { s.step(1, each); n++; } assert.ok(n < 600, `${st} never ended`); return n; };
const free = (s, n) => { for (let y = n.y; y < n.bottom - 1; y += 2) if (s.world.level.isSolidAt(n.x, y)) return false; return true; };
// A moving player is run through the hall until the Cantor starts to chant; returns its (frozen) notes.
function chantWhileRunning(roomId, startCol, dir) {
  const { s, e } = start(roomId, startCol); safe(s);
  s.input.hold(dir);
  inState(s, e, 'chant', 400);
  return { s, e, notes: JSON.parse(JSON.stringify(e.notes)), vx: s.p.vx };
}

// --- what it is, and where ---------------------------------------------------------------------------
test('cantor: glyph b, anchored 24x40, 5 HP, a floor foe that never hurts on touch', () => {
  assert.equal(FOE_OF.b, KIND);
  assert.ok(!AIR_FOES.has('b'));
  const def = enemyKindDef(KIND);
  assert.deepEqual([def.w, def.h, def.hp, def.anchored], [24, 40, 5, true]);
  const { s, e } = start('ZK1', 4);
  s.step(30);
  assert.deepEqual([e.w, e.h, e.hp, e.state], [24, 40, 5, 'watch']);
  assert.equal(e.y + e.h, FEET, 'standing on the floor row of its glyph');
  assert.equal(e.x + e.w / 2, 30 * TILE + TILE / 2);
  assert.equal(foeHurts(e), false);
});

test('cantor: B2 has exactly one, at col 67, row 11, standing on the ledge below', () => {
  const at = ROOMS.B2.map.flatMap((row, r) => [...row].map((ch, c) => (ch === 'b' ? `${c},${r}` : null)).filter(Boolean));
  assert.deepEqual(at, ['67,11']);
  const { s, e } = start('B2', 3, { alone: true });
  assert.equal(e.hp, 5);
  assert.equal(e.state, 'watch');
  assert.equal(e.y + e.h, 12 * TILE, 'its feet are on the ledge at y 192');
  assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, 'not inside rock');
});

// --- watch -------------------------------------------------------------------------------------------
test('cantor: out of range or out of sight it only watches; in sight it watches 0.5 s before it chants', () => {
  let { s, e } = start('ZK1', 6); // 384 px away
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(e.state, 'watch'); assert.equal(orbs(s, e).length, 0); }
  ({ s, e } = start('ZK2', 20)); // 160 px away: in range, behind a wall
  for (let i = 0; i < 300; i++) { s.step(1); assert.equal(e.state, 'watch'); }
  ({ s, e } = start('ZK1', 26)); // 64 px away, in the open
  const n = lasts(s, e, 'watch');
  assert.ok(Math.abs(secs(n) - 0.5) < 0.06, `watched ${secs(n).toFixed(3)} s`);
  assert.equal(e.state, 'chant');
  ({ s, e } = start('ZK1', 30 - 11)); // 176 px: still seen
  inState(s, e, 'chant', 120);
  ({ s, e } = start('ZK1', 30 - 13)); // 208 px: too far
  s.step(120); assert.equal(e.state, 'watch');
});

test('cantor: sight must be unbroken: stepping out of range during the 0.5 s starts the count over', () => {
  const { s, e } = start('ZK1', 26);
  s.step(Math.round(0.35 / STEP));
  s.place(col(6), FEET); s.p.grounded = false; s.step(2);
  s.place(col(26), FEET); s.p.grounded = false;
  const n = lasts(s, e, 'watch');
  assert.ok(secs(n) > 0.44, `a fresh half second (${secs(n).toFixed(2)} s)`);
});

// --- chant: fixed notes ------------------------------------------------------------------------------
test('cantor: a still player gets one note over their head; it is frozen for 0.8 s and never retargeted', () => {
  const { s, e } = start('ZK1', 24); safe(s);
  inState(s, e, 'chant');
  const px = mid(s.p).x, top = s.p.y, feet = s.p.y + s.p.h, notes = JSON.parse(JSON.stringify(e.notes));
  assert.equal(notes.length, 1);
  assert.ok(Math.abs(notes[0].x - px) < 6, 'above the player');
  assert.ok(notes[0].y < top - 20, 'well above their head');
  assert.ok(Math.abs(notes[0].bottom - feet) < 2, 'down to their feet');
  assert.ok(free(s, notes[0]));
  let k = 0;
  while (e.state === 'chant' && k < 200) { // the player walks away; the note stays
    s.place(px + (k + 1) * 0.7, FEET); s.p.grounded = false; s.step(1);
    if (e.state === 'chant') assert.deepEqual(e.notes, notes, 'the notes never change');
    assert.equal(foeHurts(e), false);
    k++;
  }
  assert.ok(Math.abs(secs(k + 1) - 0.8) < 0.07, `chanted ${secs(k + 1).toFixed(3)} s`);
});

test('cantor: a player running sideways gets a second note ahead of them, to either side', () => {
  for (const [startCol, dir, sign] of [[17, 'right', 1], [43, 'left', -1]]) {
    const { notes, vx } = chantWhileRunning('ZK1', startCol, dir);
    assert.ok(Math.abs(vx) > 35 && Math.sign(vx) === sign, `running ${dir} (${vx.toFixed(0)} px/s)`);
    assert.equal(notes.length, 2, dir);
    const d = (notes[1].x - notes[0].x) * sign;
    assert.ok(d > 25 && d < 70, `${dir}: the second column is ${d.toFixed(0)} px ahead`);
    assert.deepEqual([notes[1].y, notes[1].bottom], [notes[0].y, notes[0].bottom]);
  }
});

// --- cancel and reject -------------------------------------------------------------------------------
test('cantor: a stun, the Hook or a lost line of sight cancels the chant: no orbs, back to watching', () => {
  const cancels = [
    // A Hook-drop stun (manual stunT): a landed pistol hit no longer stuns this 5 HP foe
    // (poise, js/entities/enemy.js), so it cannot be shot out of its chant either.
    ['stun', (s, e) => { e.stunT = 0.5; }],
    ['hook', (s, e) => { e.grabbed = true; }],
    ['blocked', s => { s.place(col(21), FEET); s.p.grounded = false; }], // 144 px away, behind the wall of ZK2
  ];
  for (const [name, act] of cancels) {
    const { s, e } = start(name === 'blocked' ? 'ZK2' : 'ZK1', 26);
    safe(s); inState(s, e, 'chant');
    s.step(10); act(s, e); s.step(2);
    assert.equal(e.state, 'watch', `${name}: called off`);
    assert.deepEqual(e.notes, []);
    s.step(Math.round(1.2 / STEP));
    assert.equal(orbs(s, e).length, 0, `${name}: nothing was fired`);
    assert.ok(e.state !== 'release' && e.state !== 'rest', name);
  }
});

test('cantor: no chant under a low ceiling or rock overhead; every note it does make has a free column', () => {
  for (const id of ['ZK3', 'ZK4']) {
    const { s, e } = start(id, 40); safe(s);
    assert.ok(s.world.level.isSolidAt(40 * TILE + 8, id === 'ZK3' ? 13 * TILE + 8 : 10 * TILE + 8), 'the slab is above the player');
    for (let i = 0; i < 360; i++) { s.step(1); assert.equal(e.state, 'watch', `${id}: no chant at step ${i}`); }
    assert.equal(orbs(s, e).length, 0);
  }
  const { s, e } = start('ZK1', 26); safe(s);
  inState(s, e, 'chant'); assert.ok(e.notes.every(n => free(s, n)));
});

test('cantor: a second column whose path runs into rock is dropped, the first kept', () => {
  const run = id => { const { s, e } = start(id, 17); safe(s); s.input.hold('right'); inState(s, e, 'chant', 400); return JSON.parse(JSON.stringify(e.notes)); };
  const clear = run('ZK1');
  assert.equal(clear.length, 2);
  const bx = Math.floor(clear[1].x / TILE), blocked = run(room('ZK5', slab(8, 11, bx, bx)));
  assert.deepEqual(blocked, [clear[0]]);
});

// --- release, rest, orbs -----------------------------------------------------------------------------
test('cantor: watch, chant 0.8, release, rest, watch; one deflectable orb per note, straight down, from the note', () => {
  const { s, e } = start('ZK1', 24); safe(s);
  inState(s, e, 'chant');
  const notes = JSON.parse(JSON.stringify(e.notes)), seen = ['chant'];
  const n = lasts(s, e, 'chant');
  assert.ok(Math.abs(secs(n) - 0.8) < 0.07, `chant ${secs(n).toFixed(3)} s`);
  for (let i = 0; i < 800 && !(e.state === 'watch' && seen.includes('rest')); i++) {
    s.step(1);
    if (seen[seen.length - 1] !== e.state) seen.push(e.state);
    assert.equal(foeHurts(e), false);
  }
  assert.deepEqual(seen, ['chant', 'release', 'rest', 'watch']);
  const again = start('ZK1', 24); safe(again.s); inState(again.s, again.e, 'release');
  const fired = orbs(again.s, again.e);
  assert.equal(fired.length, notes.length);
  const o = fired[0];
  assert.ok(Math.abs(o.x - notes[0].x) < 8 && o.y >= notes[0].y - 1 && o.y < notes[0].y + 8, 'it starts at the note');
  assert.equal(o.vx, 0); assert.ok(o.vy > 100, 'straight down'); assert.equal(o.owner, 'enemy');
  assert.notEqual(o.deflectable, false);
  const rest = lasts(again.s, again.e, 'release') + lasts(again.s, again.e, 'rest');
  assert.ok(Math.abs(secs(rest) - 1.6) < 0.1, `release + rest ${secs(rest).toFixed(2)} s`);
  assert.deepEqual(again.e.notes, []);
});

test('cantor: touching it in any state is harmless', () => {
  for (const st of ['watch', 'chant', 'release', 'rest']) {
    const { s, e } = start('ZK1', 24); safe(s);
    reach(s, () => e.state === st, 900, st);
    const hp = s.run.hp, c = mid(e);
    open(s); s.place(c.x, FEET); s.p.grounded = false; // standing inside its body
    s.step(20);
    assert.equal(s.run.hp, hp, `${st}: no damage`);
    assert.equal(foeHurts(e), false);
  }
});

// --- avoidance and real combat -------------------------------------------------------------------------
test('cantor: the orb hurts a player who stays under the note, and misses one who steps aside', () => {
  let { s, e } = start('ZK1', 24); const hp = s.run.hp;
  reach(s, () => s.run.hp < hp, 400, 'the orb lands');
  assert.equal(hp - s.run.hp, 1, 'one point of health');
  assert.ok(e.state === 'release' || e.state === 'rest', `from the release (${e.state})`);
  ({ s, e } = start('ZK1', 24));
  const hp2 = s.run.hp, x = mid(s.p).x;
  inState(s, e, 'chant');
  s.place(x + 40, FEET); s.p.grounded = false; // out of the column (the chant does not retarget)
  s.step(Math.round(3 / STEP), () => { open(s); s.place(x + 40, FEET); });
  assert.equal(s.run.hp, hp2, 'unhurt');
  assert.ok(s.world.stats.hits === 0 && !s.world.hostiles.some(o => o.source === e && o.owner === 'enemy'));
});

test('cantor: a real slash turns its orb back, and the orb hits the Cantor', () => {
  const { s, e } = start('ZK1', 24);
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
  assert.ok(e.hp < 5 || e.dead, `the Cantor took the hit (hp ${e.hp})`);
});

test('cantor: a whole chant and release in the real B2, on its ledge', () => {
  const { s, e } = start('B2', 60, { alone: true, bottom: 12 * TILE }); safe(s);
  inState(s, e, 'chant', 400);
  assert.ok(e.notes.length >= 1 && e.notes.every(n => free(s, n)));
  inState(s, e, 'release', 120);
  assert.equal(orbs(s, e).length, e.notes.length);
  s.step(Math.round(2 / STEP));
  assert.equal(foeHurts(e), false);
  assert.equal(e.dead, false);
});

test('cantor: deterministic, the same play gives the same states and notes twice', () => {
  const run = () => {
    const { s, e } = start('ZK1', 24); safe(s);
    const t = [];
    for (let i = 0; i < 600; i++) { s.step(1); t.push([e.state, JSON.stringify(e.notes), orbs(s, e).map(o => o.y.toFixed(2)).join()]); }
    return JSON.stringify(t);
  };
  const a = run();
  assert.equal(a, run());
  assert.ok(a.includes('release'));
});
