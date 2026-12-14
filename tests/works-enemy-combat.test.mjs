// Big foes cannot be mindlessly sword-spammed to death (poise, lift/knockback resistance,
// fodder-only grace, point-blank pressure). The hug-and-mash sims below stand the player
// touching the foe's left side and tapping the sword every step: before the fix the Censer
// Warden, Bell Hound, Ink Reaver and Kiln Beetle died to that without ever attacking (hit-stun
// cancelled every telegraph, sword grace covered the whole 0.4 s cooldown, knockback shoved
// them across the room, and point-blank they only backed away). Now each completes its
// telegraph under fire and punishes the stationary spammer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from './works-kit.mjs';
import { STEP } from './harness.mjs';
import { ROOMS } from '../js/works/rooms.js';
import { RECTS } from '../js/works/layout.js';
import { foeHurts } from '../js/works/foes.js';
import { damageEnemy, pushEnemy, createEnemy, foePoised } from '../js/entities/enemy.js';

const W = 60, H = 17;
let cell = 900;
function room(id, glyph) {
  const g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P'; g[15][30] = glyph;
  ROOMS[id] = { name: `Test ${id}`, district: 'B', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[cell, 40, 2, 1]]; cell += 3;
  return id;
}
room('ZW1', 'x'); // Censer Warden
room('ZW2', 'd'); // Bell Hound
room('ZW3', 'R'); // Ink Reaver
room('ZW4', 'B'); // Kiln Beetle
room('ZW5', 'p'); // Piston
room('ZW6', 'c'); // Salvager (fodder contrast)

let seed = 1;
const reseed = () => { seed = 20261214; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; };
reseed();

function start(roomId, kind) {
  reseed();
  const s = worksSim(roomId); s.idle();
  const e = s.world.enemies.find(x => x.kind === kind);
  assert.ok(e, `${roomId} has a ${kind}`);
  s.at(28, FEET);
  s.p.invulnT = 0; s.p.iframeT = 0; s.run.hp = s.run.maxHp;
  return { s, e };
}

// Stand touching the foe's left side (bottoms aligned) and mash the sword, the way a player
// plastered to the foe would. Stops at the first lost HP (after that a death/respawn would
// reset the room) or the foe's death. Foe HP is topped up so spam-death cannot mask the first
// punish; damage per hit is covered by works-sword.test.mjs.
function hugSpam(s, e, { tele, atk, maxSec = 8 }) {
  e.hp += 6;
  const hp0 = s.run.hp, x0 = e.x;
  let teleAt = -1, atkAt = -1, hurtAt = -1, xAtAtk = null, hitInTele = false;
  let prevHits = s.world.stats.swordHits || 0;
  const N = Math.round(maxSec / STEP);
  for (let i = 0; i < N; i++) {
    const pre = e.state;
    s.p.x = e.x - s.p.w + 2; s.p.y = e.y + e.h - s.p.h; s.p.vx = 0; s.p.vy = 0; s.p.iframeT = 0;
    const dir = Math.sign(e.x + e.w / 2 - (s.p.x + s.p.w / 2)) || 1;
    s.aim(dir, 0);
    s.input.tap('sword');
    s.step(1);
    if (teleAt < 0 && e.state === tele) teleAt = i;
    if (atkAt < 0 && e.state === atk) { atkAt = i; xAtAtk = e.x; }
    if ((s.world.stats.swordHits || 0) > prevHits) {
      if (pre === tele || e.state === tele) hitInTele = true;
      prevHits = s.world.stats.swordHits;
    }
    if (s.run.hp < hp0) { hurtAt = i; break; }
    if (e.dead) break;
  }
  return { teleAt, atkAt, hurtAt, hitInTele, movedAtAtk: xAtAtk === null ? null : Math.abs(xAtAtk - x0) };
}

test('combat: hits damage big foes but never stun them; fodder still stuns', () => {
  const { s } = start('ZW1', 'wk_censer');
  for (const kind of ['wk_censer', 'wk_hound', 'wk_reaver', 'wk_kiln', 'wk_piston']) {
    const e = createEnemy({ kind, x: 100, bottom: 200 });
    assert.ok(foePoised(e), `${kind} is poised (3+ max HP)`);
    const hp = e.hp;
    damageEnemy(s.world, e, 1, 'sword');
    assert.equal(e.hp, hp - 1, `${kind} took the damage`);
    assert.equal(e.dead, false, `${kind} survived one hit`);
    assert.ok(!(e.stunT > 0), `${kind} was not stunned by the hit`);
  }
  for (const kind of ['wk_salvager', 'wk_tracker']) {
    const e = createEnemy({ kind, x: 100, bottom: 200 });
    assert.ok(!foePoised(e), `${kind} is small fodder`);
    damageEnemy(s.world, e, 1, 'pistol');
    assert.ok(e.stunT > 0, `${kind} still stuns like fodder`);
  }
});

test('combat: knockback barely moves 5+ HP foes; lift never pops a poised foe airborne', () => {
  start('ZW1', 'wk_censer');
  const heavy = createEnemy({ kind: 'wk_censer', x: 100, bottom: 200 });
  pushEnemy(heavy, 220, -80); // the sword's knock/lift
  assert.ok(Math.abs(heavy.vx - 220 * 0.15) < 1e-6, `censer shove resisted: vx=${heavy.vx}`);
  assert.ok(Math.abs(heavy.vy - -80 * 0.15) < 1e-6, `censer lift resisted: vy=${heavy.vy}`);
  const hound = createEnemy({ kind: 'wk_hound', x: 100, bottom: 200 }); // 4 HP
  pushEnemy(hound, 220, -80);
  assert.equal(hound.vx, 220, 'hound (4 HP) still takes the horizontal shove');
  assert.ok(Math.abs(hound.vy - -80 * 0.15) < 1e-6, `hound lift resisted (its rush probes the floor): vy=${hound.vy}`);
  const fodder = createEnemy({ kind: 'wk_salvager', x: 100, bottom: 200 });
  pushEnemy(fodder, 220, -80);
  assert.equal(fodder.vx, 220, 'fodder takes the full shove');
  assert.equal(fodder.vy, -80, 'fodder takes the full lift');
});

test('combat: sword grace does not shield the player from a living big foe mid-swing', () => {
  const { s, e } = start('ZW1', 'wk_censer');
  const hold = () => {
    e.x = s.p.x + s.p.w - 2; e.y = s.p.y + s.p.h - e.h; e.vx = e.vy = 0;
    e.state = 'swing'; e.t = 0; e.dir = -1;
  };
  s.p.iframeT = 0; s.p.invulnT = 0;
  const hp = s.run.hp;
  // The exact grace setup in works-sword.test.mjs, but against the 5 HP Warden mid-swing:
  // the slash reached it, yet its swing contact must still hurt.
  s.world.sword.slash = { t: 0, ang: 0, flip: false, dir: { x: 1, y: 0 }, hit: new Set([e]), rewarded: false, deflects: 0, dashed: false };
  hold();
  assert.equal(foeHurts(e), true, 'the Warden hurts mid-swing');
  for (let i = 0; i < 12 && s.run.hp === hp; i++) { hold(); s.p.iframeT = 0; s.p.invulnT = 0; s.step(1); }
  assert.equal(s.run.hp, hp - 1, 'no grace shield: the spamming player was punished by the swing');
});

const SPAM_CASES = [
  ['ZW1', 'wk_censer', 'windup', 'swing', true],
  ['ZW2', 'wk_hound', 'crouch', 'rush', false],
  ['ZW3', 'wk_reaver', 'poise', 'cleave', true],
  ['ZW4', 'wk_kiln', 'stoker', 'erupt', true],
];
for (const [roomId, kind, tele, atk, heavy] of SPAM_CASES) {
  test(`combat: hugging and mashing sword, the ${kind} completes its ${tele} and punishes the player`, () => {
    const { s, e } = start(roomId, kind);
    const r = hugSpam(s, e, { tele, atk });
    assert.ok(r.teleAt >= 0, `entered its telegraph (${tele}) under spam`);
    assert.ok(r.hitInTele, 'a sword hit landed during the telegraph');
    assert.ok(r.atkAt >= 0, `completed the telegraph into ${atk} despite the hits`);
    assert.ok(r.hurtAt >= 0, 'the stationary spammer took damage');
    assert.ok(r.hurtAt - r.atkAt <= Math.round(0.4 / STEP), `punished at the attack (hurt ${(r.hurtAt - r.atkAt) * STEP}s after ${atk})`);
    if (heavy) assert.ok(r.movedAtAtk < 100, `not shoved across the room before attacking (moved ${r.movedAtAtk.toFixed(0)} px)`);
  });
}

test('combat: a sword hit during the Piston windup does not cancel its charge, and contact punishes', () => {
  const { s, e } = start('ZW5', 'wk_piston');
  // Reach the windup with the player kept invulnerable, then step in and slash it point-blank.
  s.p.invulnT = 999;
  s.until(() => e.state === 'windup', 600);
  assert.equal(e.state, 'windup', 'piston wound up');
  s.p.x = e.x - s.p.w - 4; s.p.y = e.y + e.h - s.p.h; s.p.vx = 0; s.p.vy = 0;
  s.p.invulnT = 0; s.p.iframeT = 0;
  s.aim(1, 0);
  const hits0 = s.world.stats.swordHits || 0;
  s.input.tap('sword');
  s.until(() => (s.world.stats.swordHits || 0) > hits0, 60);
  assert.ok((s.world.stats.swordHits || 0) > hits0, 'the point-blank slash landed during the windup');
  assert.ok(!(e.stunT > 0), 'no hit-stun (poise)');
  const charged = s.until(() => e.state === 'charge', 240);
  assert.ok(charged >= 0, `the windup completed into a charge (state is ${e.state})`);
});

test('combat: hugging and mashing sword, the Piston punishes the player (contact)', () => {
  const { s, e } = start('ZW5', 'wk_piston');
  const r = hugSpam(s, e, { tele: 'windup', atk: 'charge' });
  assert.ok(r.teleAt >= 0, 'entered its windup under spam');
  assert.ok(r.hurtAt >= 0, 'the stationary spammer took contact damage');
});
