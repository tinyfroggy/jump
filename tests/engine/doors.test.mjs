// Door collision (B3 door fix, promoted from the Art Lab, 5b6c381). A closed door is a wall
// matching what is drawn: the boss gate of the Counterweight chamber (B6) used to be a four-tile
// fence standing free in the corner, so the player could jump over it, hide in the gap between it
// and the wall, stand on top of it, or walk out of the fight. Now the wall above the door is solid
// down to the gate and the gate fills the opening wall to wall, like C8's.
//   - every closable door (boss gates G, shutters H) passes the grid audit (tools/works/door-audit.mjs)
//   - with the fight on, walking, jumping, sword dashes and the Hook never put the player past it
//   - a gate never closes onto the player; opened (before the fight, after victory) the door is walkable
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TILE } from '../support/harness.mjs';
import { worksSim, col } from '../support/works-kit.mjs';
import { auditAll, auditRoom } from '../../tools/works/door-audit.mjs';
import { MAPS, DOOR_TABLE } from '../../js/works/room-maps.js';
import { counterweightBot, playToWin } from '../../tools/works/boss-bots.mjs';

test('door audit: every boss gate and shutter is sealed while shut, flush wall to wall, and traversable open', () => {
  const rooms = auditAll(), byId = Object.fromEntries(rooms.map(r => [r.id, r]));
  for (const r of rooms) assert.deepEqual(r.issues, [], `${r.id}: ${JSON.stringify(r.issues)}`);
  // The audit covers every closable door: two boss gates and the four shutter doors.
  for (const id of ['B6', 'C8', 'B1', 'B8', 'C2', 'C7']) assert.ok(byId[id], `${id} audited`);
  assert.ok(byId.B6.checks.includes('B6->B4 (boss gate col 56): sealed while shut'));
  assert.ok(byId.C8.checks.includes('C8->C7 (boss gate col 2): sealed while shut'));
});

// A closer standing just inside a side door: its column, or -1.
function gateColumn(map, d) {
  const step = d.side === 'L' ? 1 : -1;
  for (let k = 0; k < 8; k++) {
    const c = d.wall + step * k;
    if ('GH'.includes(map[d.a]?.[c]) && 'GH'.includes(map[d.b]?.[c])) return c;
  }
  return -1;
}

test('door audit: a gate that opens into a dead-end niche is refused, whichever row the niche is on', () => {
  let gates = 0;
  for (const [id, doors] of Object.entries(DOOR_TABLE)) for (const d of doors) {
    const gc = d.side === 'L' || d.side === 'R' ? gateColumn(MAPS[id], d) : -1;
    if (gc < 0) continue;
    gates++;
    const step = d.side === 'L' ? 1 : -1;
    for (let open = d.a; open <= d.b; open++) {
      // Rock behind the gate everywhere but one cell, and rock behind that cell too.
      const g = MAPS[id].map(row => [...row]);
      for (let r = 0; r < g.length; r++) if (r !== open) g[r][gc + step] = '#';
      g[open][gc + 2 * step] = '#';
      const issues = auditRoom(id, g.map(row => row.join('')), doors).issues;
      assert.ok(issues.some(i => i.door === `${id}->${d.to}` && i.what === 'opened door is not traversable'),
        `${id}->${d.to}, niche on row ${open}: ${JSON.stringify(issues)}`);
    }
  }
  assert.ok(gates >= 8, `walled ${gates} shipped gated doorways`);
});

// Wake the Counterweight: grounded well inside the arena until the gates shut.
function wake(s, c) {
  s.p.x = col(c) - s.p.w / 2; s.p.y = 33 * TILE - s.p.h; s.p.vx = s.p.vy = 0;
  const n = s.until(x => !x.world.level.gatesOpen, 600);
  assert.ok(n >= 0 && s.world.works.boss.st.active, 'the fight woke and the gates shut');
}
const insideSolid = s => {
  const L = s.world.level, p = s.p;
  for (let r = Math.floor(p.y / TILE); r <= Math.floor((p.y + p.h - 0.01) / TILE); r++)
    for (let c = Math.floor(p.x / TILE); c <= Math.floor((p.x + p.w - 0.01) / TILE); c++)
      if (L.solid[r * L.cols + c]) return true;
  return false;
};

// Every way across the gate: hold toward it while jumping, sword-dashing and firing the Hook at
// the corner, from the floor, the wall face and high up. `past(p)` is true behind the closed door.
function tryToPass(s, { room, toward, starts, past }) {
  const run = s.world.works;
  run.hook.owned = true;
  let samples = 0;
  for (const [c, feetRow] of starts) {
    s.p.x = col(c) - s.p.w / 2; s.p.y = feetRow * TILE - s.p.h; s.p.vx = s.p.vy = 0;
    s.input.hold(toward);
    for (let i = 0; i < 360; i++) {
      s.p.invulnT = 1; // stay alive: a death reopens the gates (retry), which would end the attempt
      if (i % 40 === 0) s.input.hold('jump'); else if (i % 40 === 12) s.input.release('jump');
      if (i % 60 === 20) s.input.tap('sword');
      if (i % 90 === 45) { s.aim(toward === 'left' ? -1 : 1, -0.4); s.input.tap('release'); }
      s.step(1);
      assert.equal(run.roomId, room, `still in ${room} (start ${c},${feetRow}, step ${i})`);
      if (s.world.level.gatesOpen) continue;
      samples++;
      assert.ok(!past(s.p), `never behind the closed gate (start ${c},${feetRow}, step ${i}, x ${s.p.x.toFixed(1)}, y ${s.p.y.toFixed(1)})`);
      assert.ok(!insideSolid(s), `never inside the wall (start ${c},${feetRow}, step ${i})`);
    }
    s.input.release(toward); s.input.release('jump'); s.step(30);
  }
  assert.ok(samples > 1000, `the gate stayed shut through the attempts (${samples} steps)`);
}

test('Works B6: with the fight on, nothing gets the player past the closed boss gate', () => {
  const s = worksSim('B6', { grant: { hook: true } });
  s.idle();
  wake(s, 30);
  // The gate column is col 56 (x 896..912); the wall face above it is at x 896.
  tryToPass(s, { room: 'B6', toward: 'right', starts: [[54, 33], [55, 28], [55, 20], [54, 13], [50, 33]], past: p => p.x + p.w > 896 + 0.01 });
});

test('B6: a gate never closes onto the player: it waits, then shuts once the doorway is clear', () => {
  const s = worksSim('B6');
  s.idle();
  wake(s, 30);
  const L = s.world.level;
  L.setGates(true); // as if mid-retry: the fight is on and the player stands in the doorway
  s.p.x = 56 * TILE + 2; s.p.y = 33 * TILE - s.p.h; s.p.vx = s.p.vy = 0;
  s.p.invulnT = 1;
  s.step(1);
  assert.equal(L.gatesOpen, true, 'not shut onto the player standing in the gate column');
  assert.ok(!insideSolid(s));
  s.p.x = 53 * TILE - s.p.w; s.step(1);
  assert.equal(L.gatesOpen, false, 'shut as soon as the doorway is clear');
  assert.ok(!insideSolid(s));
});

test('B6: opened, the door is walkable: before the fight, and back out to B4 after victory', () => {
  // Before the fight: from just inside the gate, walk out to B4.
  let s = worksSim('B6');
  s.idle();
  s.p.x = 54 * TILE; s.p.y = 33 * TILE - s.p.h; s.p.vx = s.p.vy = 0;
  assert.equal(s.world.level.gatesOpen, true, 'the gate is open before the fight');
  s.input.hold('right');
  assert.ok(s.until(x => x.world.works.roomId === 'B4', 360) >= 0, 'B6 -> B4 before the fight (gate open)');
  s.input.release('right');
  // After victory: win the fight, then walk out through the reopened gate.
  s = worksSim('B6');
  s.idle();
  const r = playToWin(s, 'counterweight', counterweightBot(s));
  assert.ok(r.won, 'won');
  for (const a of ['left', 'right', 'jump', 'sword', 'fire', 'release']) s.input.release(a);
  s.step(240);
  assert.equal(s.world.level.gatesOpen, true, 'the gates open after victory');
  s.p.x = 40 * TILE; s.p.y = 33 * TILE - s.p.h; s.p.vx = s.p.vy = 0;
  s.input.hold('right');
  assert.ok(s.until(x => x.world.works.roomId === 'B4', 600) >= 0, 'B6 -> B4 after victory');
});
