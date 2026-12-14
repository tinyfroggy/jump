// A3 'Split Shaft' art regression: drawing the room must never change the simulation.
//
// The same scripted play in A3 is run twice with worksSim: once never drawn, once drawn
// every step through the real renderer (scene back/terrain/light/front, hero and weapon
// drawing included). The scripts cover player motion (run, jump), sword actions
// (air dash right and up-right, a grounded down slash) and gun actions (pistol left,
// up and down-right; a machine-gun burst). A per-step trace of the player, sword,
// arsenal, projectiles and foes must be identical in both runs.
//
// Math.random is seeded for the simulation. While a frame is drawn it is swapped for a
// counter: while drawing, the renderer may only draw random numbers for the camera
// shake (two, as in tests/works/view/look.test.mjs); room art drawing gameplay randomness
// would change later simulation steps and is reported here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { render } from '../../../js/render/renderer.js';
import { SCENES } from '../../../js/works/view/look.js';

const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });
const screen = () => ({ sync() {}, present() {}, g: deep(), ctx: deep(), scale: 1, offX: 0, offY: 0, toWorld: () => ({ x: 0, y: 0 }), canvas: { style: {} } });
const MENU = { open: false };

// Primitive fields only (several sim objects hold references, sets or the world).
const flat = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v === null || typeof v !== 'object' && typeof v !== 'function'));

function snapshot(s) {
  const st = s.world.arsenal.states;
  const slash = s.world.sword.slash;
  return JSON.stringify({
    t: s.world.t,
    room: s.run.roomId,
    hp: s.run.hp,
    p: { ...flat(s.p), charges: { ...s.p.charges }, ability: s.p.ability ? s.p.ability.kind : null },
    sword: {
      activations: s.world.sword.activations,
      cooldown: s.world.sword.cooldown,
      slash: slash ? { t: slash.t, ang: slash.ang, dashed: slash.dashed } : null,
    },
    slot: (s.world.arsenal.slots[s.world.arsenal.index] || {}).id || null,
    bullets: {
      pistol: (st.pistol.bullets || []).map(flat),
      machinegun: (st.machinegun.bullets || []).map(flat),
    },
    foes: (s.world.enemies || []).map((e) => ({ kind: e.kind, ...flat(e) })),
  });
}

function play(draw) {
  const orig = Math.random;
  let seed = 12345;
  const simRng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  Math.random = simRng;
  try {
    const s = worksSim('A3', { grant: { guns: ['pistol', 'machinegun'], hook: true } });
    s.idle();
    assert.equal(s.run.roomId, 'A3');
    const sc = screen(), trace = [], drawRandomViolations = [];
    const seen = {
      rooms: new Set(), projectileMax: 0, projectileRises: 0, slashSteps: 0, dashSteps: 0,
      groundedSteps: 0, airSteps: 0, minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity,
    };
    let projectiles = 0;
    const step = (n = 1) => {
      for (let k = 0; k < n; k++) {
        s.p.invulnT = 1; // foes may touch the player; the script is about motion and weapons
        s.step(1);
        if (draw) {
          const shake = s.world.effects.shake;
          let drawn = 0;
          Math.random = () => { drawn++; return 0.5; };
          try { render(sc, s.world, s.input, MENU); } finally { Math.random = simRng; }
          if (drawn !== (shake ? 2 : 0)) drawRandomViolations.push({ step: trace.length, drawn, shake: !!shake });
        }
        const st = s.world.arsenal.states;
        const now = (st.pistol.bullets?.length || 0) + (st.machinegun.bullets?.length || 0);
        if (now > projectiles) seen.projectileRises += now - projectiles;
        projectiles = now;
        seen.projectileMax = Math.max(seen.projectileMax, now);
        if (s.world.sword.slash) seen.slashSteps++;
        if (s.p.ability?.kind === 'swordDash') seen.dashSteps++;
        if (s.p.grounded) seen.groundedSteps++; else seen.airSteps++;
        seen.minX = Math.min(seen.minX, s.p.x); seen.maxX = Math.max(seen.maxX, s.p.x);
        seen.minY = Math.min(seen.minY, s.p.y); seen.maxY = Math.max(seen.maxY, s.p.y);
        seen.rooms.add(s.run.roomId);
        trace.push(snapshot(s));
      }
    };
    // Re-place the player for each action, clear of A3's doors, so every action is
    // aimed at open geometry in the shaft and the run stays in A3.
    const reset = (x, bottom) => {
      for (const a of ['left', 'right', 'jump', 'fire', 'sword']) s.input.release(a);
      s.place(x, bottom);
      s.p.grounded = false;
      step(20);
    };

    // Run right on the bottom floor, then jump.
    reset(300, 528);
    s.input.hold('right'); step(60);
    s.input.hold('jump'); step(12); s.input.release('jump'); step(40);

    // Sword in the air: dash right, dash up-right.
    reset(160, 380); s.aimDeg(0); s.input.tap('sword'); step(35);
    reset(160, 380); s.aimDeg(-45); s.input.tap('sword'); step(35);

    // Sword on the ground, aimed straight down: a slash, no dash.
    reset(320, 528); s.aimDeg(90); s.input.tap('sword'); step(30);

    // Pistol from the ledge at row 16 (feet y=256): left with recoil, then up.
    reset(320, 256); s.aimDeg(180); s.input.tap('fire'); step(25);
    reset(320, 256); s.aimDeg(-90); s.input.tap('fire'); step(25);

    // Pistol down-right from the air (recoil lifts the player), then a machine-gun burst.
    reset(200, 300); s.aimDeg(45); s.input.tap('fire'); step(30);
    reset(200, 300); s.input.tap('slot2'); step(2);
    s.aimDeg(0); s.input.hold('fire'); step(18); s.input.release('fire'); step(25);

    const evidence = {
      rooms: [...seen.rooms],
      activations: s.world.sword.activations,
      projectileMax: seen.projectileMax,
      projectileRises: seen.projectileRises,
      slashSteps: seen.slashSteps,
      dashSteps: seen.dashSteps,
      groundedSteps: seen.groundedSteps,
      airSteps: seen.airSteps,
      xRange: seen.maxX - seen.minX,
      yRange: seen.maxY - seen.minY,
      machinegunCharges: s.p.charges.machinegun,
    };
    works.leaveWorks(s.world);
    return { trace, evidence, drawRandomViolations };
  } finally {
    Math.random = orig;
  }
}

test('A3 shaft combat: drawing A3 every frame changes no motion, sword or projectile', () => {
  assert.ok(SCENES.A3, 'A3 has a scene module: the drawn run really draws the A3 art path');
  const plain = play(false);
  const drawn = play(true);

  // The script must actually do something, or identical traces would prove nothing:
  // it stays in A3, runs and jumps, dashes and slashes with the sword, and fires guns.
  for (const [label, run] of [['undrawn', plain], ['drawn', drawn]]) {
    const e = run.evidence;
    assert.deepEqual(e.rooms, ['A3'], `${label}: script stays in A3`);
    assert.ok(e.activations >= 3, `${label}: sword activated (${e.activations})`);
    assert.ok(e.dashSteps > 0, `${label}: sword dash happened`);
    assert.ok(e.slashSteps > 0, `${label}: sword slash was active`);
    assert.ok(e.projectileMax >= 2, `${label}: projectiles were in flight (max ${e.projectileMax})`);
    assert.ok(e.projectileRises >= 2, `${label}: shots were fired (${e.projectileRises} rises)`);
    assert.ok(e.machinegunCharges < 50, `${label}: machine-gun burst spent rounds (${e.machinegunCharges} left)`);
    assert.ok(e.groundedSteps > 0 && e.airSteps > 0, `${label}: grounded and airborne play`);
    assert.ok(e.xRange > 80 && e.yRange > 80, `${label}: player travelled (${Math.round(e.xRange)} x ${Math.round(e.yRange)} px)`);
  }
  assert.deepEqual(drawn.drawRandomViolations, [], 'drawing consumed gameplay Math.random beyond the camera shake');
  assert.deepEqual(drawn.trace, plain.trace, 'every step: player, sword, arsenal, bullets and foes identical drawn vs undrawn');
});
