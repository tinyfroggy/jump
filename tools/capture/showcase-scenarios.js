// Gameplay showcase on the current build (approved defaults: Camera D, HUD C, MG ground, Assisted).
// SCRIPTED INPUT: every clip is a generator pressing real game keys and pointing the real mouse, one
// yield per fixed step (1/120 s). None of it is human play; every title starts with "SCRIPTED INPUT".
//
//   CAP_SCENARIOS=./showcase-scenarios.js CAP_VIEWPORT=1440x810 CAP_REEL=00-gameplay-showcase.mp4 \
//     node tools/capture/capture.mjs <outDir>
//
// New clips (sc-*): a one-take tutorial run, an air-time combo and a training-dummy gallery. They are
// followed by the M1 showcase clips (scenarios.js) and the M2.1 MG / Sequence clips, re-recorded on
// this build. Each clip starts in Assisted (session override, never saved) so clips do not leak
// a switching mode into each other.
import { SCENARIOS as M1 } from './scenarios.js';
import { SCENARIOS as M21 } from './m21-scenarios.js';

const S = 'SCRIPTED INPUT · ';
const TILE = 16;
const C = p => (p.x + p.w / 2) / TILE;
const R = p => (p.x + p.w) / TILE;

function* until(api, f, max = 900) {
  for (let i = 0; i < max && !f(api.p); i++) yield;
}
function* landed(api, max = 900) {
  for (let i = 0; i < max; i++) {
    yield;
    if (i > 10 && api.p.grounded) return;
  }
}
function* stop(api) {
  api.release('right');
  api.release('left');
  yield* api.settle();
}
// Fresh jump press (re-press so the game sees a new jump).
function* rejump(api) {
  api.release('jump');
  yield;
  api.hold('jump');
}
// Steps until the player stops rising.
function* apex(api, max = 300) {
  for (let i = 0; i < max; i++) {
    yield;
    if (api.p.vy >= 0) return;
  }
}
const dummyUnder = (api, list) => {
  const p = api.p, cx = p.x + p.w / 2, feet = p.y + p.h;
  return list.find(e => Math.abs(e.x + e.w / 2 - cx) < 12 && e.y - feet > -2 && e.y - feet < 14);
};

const NEW = [
  {
    id: 'sc-01-tutorial-run',
    title: `${S}Full tutorial, start to exit, one take (no cuts, no respawns)`,
    maxSeconds: 45,
    *run(api) {
      api.level('tutorial');
      yield* api.settle();
      api.caption('Tutorial: run, jump, double jump');
      yield* api.wait(30);
      api.hold('right');
      yield* until(api, p => C(p) >= 11.5);
      api.hold('jump');
      yield* api.wait(40);
      api.release('jump');
      yield* until(api, p => C(p) >= 21.5);
      api.hold('jump');
      yield* api.wait(30);
      yield* rejump(api);
      yield* api.wait(40);
      api.release('jump');
      yield* until(api, p => C(p) >= 41.5);
      api.caption('Wall jumps up the shaft');
      let j = 0;
      for (let k = 0; k < 400; k++) {
        const p = api.p;
        if (p.y + p.h <= 18 * TILE && C(p) > 43) break;
        if ((p.grounded || p.touchL || p.touchR) && !j) {
          yield* rejump(api);
          j = 1;
        } else j = 0;
        yield;
      }
      api.release('jump');
      api.caption('RPG picked up: rocket straight down to climb the wall');
      yield* until(api, p => C(p) >= 51);
      yield* stop(api);
      api.select('rpg');
      api.aimDeg(90);
      yield;
      api.tap('fire');
      api.mark('rpg climb');
      yield* api.wait(45);
      api.hold('right');
      yield* landed(api);
      api.caption('Hook: latch onto the far ledge and get pulled across');
      api.hold('right');
      yield* until(api, p => C(p) >= 56);
      yield* stop(api);
      api.select('hook');
      yield;
      api.aimAt(70 * TILE + 2, 11 * TILE + 2);
      yield;
      api.tap('fire');
      api.mark('hook');
      yield* api.wait(80);
      api.hold('right');
      yield* landed(api);
      api.aimDeg(0);
      api.caption('Pistol: jump, shoot behind you, the recoil carries you over the gap');
      yield* until(api, p => R(p) >= 82 - 1 / TILE);
      api.hold('jump');
      yield* api.wait(20);
      api.select('pistol');
      api.aimDeg(160);
      yield;
      api.tap('fire');
      api.mark('pistol jump');
      yield* landed(api);
      api.release('jump');
      api.hold('right');
      api.caption('Sword: slash up through the floating dummy');
      yield* until(api, p => C(p) >= 97.6);
      api.hold('jump');
      yield* api.wait(14);
      api.aimDeg(-80);
      api.tap('sword');
      api.mark('up slash');
      yield* landed(api);
      api.release('jump');
      api.hold('right');
      api.caption('Pogo pit: bounce off both dummies, then double jump');
      yield* until(api, p => C(p) >= 105);
      let jumped = false, doubled = false;
      const dummies = api.world.enemies.filter(e => e.kind === 'dummy');
      for (let k = 0; k < 900; k++) {
        const p = api.p;
        if (!jumped && R(p) >= 111 - 1 / TILE) { jumped = true; api.hold('jump'); }
        if (jumped && p.vy > 0 && dummyUnder(api, dummies) && api.world.sword.cooldown <= 0) {
          api.aimDeg(90);
          api.tap('sword');
          api.mark('pogo');
        }
        if (api.world.stats.pogos === 2 && !doubled && p.vy > 0) {
          doubled = true;
          yield* rejump(api);
        }
        yield;
        if (doubled && api.p.grounded) break;
      }
      api.release('jump');
      api.caption('Turret orb: slash it just before it arrives and it flies back');
      yield* until(api, p => C(p) >= 131);
      yield* stop(api);
      api.aimDeg(0);
      for (let k = 0; k < 600; k++) {
        const p = api.p, cx = p.x + p.w / 2;
        if (api.world.sword.cooldown <= 0 && api.world.hostiles.some(h => h.owner === 'enemy' && h.x > cx && h.x - cx < 16)) {
          api.tap('sword');
          api.mark('deflect');
        }
        yield;
        if (api.world.stats.deflects) break;
      }
      yield* api.wait(50);
      api.caption('Machine gun: fire down to glide over the drop, double jump when it runs dry');
      api.hold('right');
      yield* until(api, p => C(p) >= 142);
      const g = {};
      for (let k = 0; k < 900; k++) {
        const p = api.p;
        if (!g.f && !p.grounded) {
          g.f = 1;
          api.select('machinegun');
          api.aimDeg(90);
          api.hold('fire');
          api.mark('glide');
        }
        if (g.f && !g.d && p.charges.machinegun === 0) {
          g.d = 1;
          api.release('fire');
          api.tap('jump');
          api.mark('dry: double jump');
        }
        yield;
        if (g.f && api.p.grounded) break;
      }
      api.release('fire');
      api.caption('Sniper: a huge sideways kick across the pit, then double jump');
      yield* until(api, p => R(p) >= 176 - 1 / TILE);
      api.hold('jump');
      yield* api.wait(30);
      api.select('sniper');
      api.aimDeg(170);
      yield;
      api.tap('fire');
      api.mark('sniper');
      yield* api.wait(50);
      yield* rejump(api);
      yield* landed(api);
      api.release('jump');
      api.caption('Exit: on to the sandbox');
      const exitCol = api.world.level.def.exit.x / TILE;
      for (let k = 0; k < 600 && api.world.level.def.id === 'tutorial'; k++) {
        const right = C(api.p) < exitCol;
        api.release(right ? 'left' : 'right');
        api.hold(right ? 'right' : 'left');
        yield;
      }
      api.release('left');
      api.mark('exit');
      api.release('right');
      api.caption('Sandbox reached');
      yield* api.wait(60);
    },
  },
  {
    id: 'sc-02-air-time',
    title: `${S}Air time: every weapon and the sword, without touching the ground`,
    *run(api) {
      api.station(1);
      api.place(49, 38);
      yield;
      api.select('pistol');
      yield* api.settle();
      api.caption('How long can you stay up?');
      yield* api.wait(40);
      const moves = [];
      let steps = 0;
      const show = () => api.caption(`AIR ${(steps / 120).toFixed(1)} s   ${moves.join(' > ')}`);
      function* tick(n) {
        for (let i = 0; i < n; i++) {
          yield;
          if (!api.p.grounded) steps++;
          show();
        }
      }
      function* top() {
        for (let i = 0; i < 300; i++) {
          yield* tick(1);
          if (api.p.vy >= 0) return;
        }
      }
      api.hold('right');
      api.hold('jump');
      moves.push('jump');
      yield* top();
      api.aimDeg(90);
      api.tap('fire');
      moves.push('pistol');
      yield* tick(4);
      yield* top();
      api.release('jump');
      yield* tick(1);
      api.hold('jump');
      moves.push('double jump');
      yield* tick(4);
      yield* top();
      api.aimDeg(-90);
      api.tap('sword');
      moves.push('sword up');
      yield* tick(10);
      yield* top();
      api.select('rpg');
      yield* tick(1);
      api.aimDeg(90);
      api.tap('fire');
      moves.push('RPG');
      yield* tick(4);
      yield* top();
      api.select('sniper');
      yield* tick(1);
      api.aimDeg(90);
      api.tap('fire');
      moves.push('sniper');
      yield* tick(4);
      yield* top();
      api.select('machinegun');
      yield* tick(1);
      api.aimDeg(90);
      api.hold('fire');
      api.release('right');
      moves.push('MG glide');
      for (let i = 0; i < 900 && !api.p.grounded; i++) yield* tick(1);
      api.release('fire');
      api.release('jump');
      api.mark(`air time ${(steps / 120).toFixed(2)} s`);
      api.caption(`Landed: ${(steps / 120).toFixed(1)} s in the air`);
      yield* api.wait(90);
    },
  },
  {
    id: 'sc-03-dummy-gallery',
    title: `${S}Training dummies: every weapon, the hook as an anchor, a pogo chain`,
    *run(api) {
      const O = 390, F = 38;
      api.station(8);
      api.place(O + 4, F);
      yield* api.settle();
      const inI = api.world.enemies.filter(e => e.x > O * TILE && e.x < 440 * TILE && e.kind !== 'turret');
      const dummy = inI.find(e => e.kind === 'training');
      const hang = inI.filter(e => e.kind === 'training_hang').sort((a, b) => a.x - b.x);
      const ctr = e => [e.x + e.w / 2, e.y + e.h / 2];
      dummy.hits = 0;
      for (const [w, label, n] of [['machinegun', 'Machine gun burst', 0], ['pistol', 'Pistol', 50], ['rpg', 'RPG', 70], ['sniper', 'Sniper (big recoil)', 60]]) {
        api.select(w);
        yield;
        api.aimAt(...ctr(dummy));
        api.caption(`${label}: dummy hits ${dummy.hits}`);
        yield;
        if (w === 'machinegun') {
          api.hold('fire');
          for (let i = 0; i < 45; i++) { yield; api.caption(`${label}: dummy hits ${dummy.hits}`); }
          api.release('fire');
          for (let i = 0; i < 40; i++) { yield; api.caption(`${label}: dummy hits ${dummy.hits}`); }
        } else {
          api.tap('fire');
          for (let i = 0; i < n; i++) { yield; api.caption(`${label}: dummy hits ${dummy.hits}`); }
        }
        api.mark(`${w}: hits ${dummy.hits}`);
        yield* api.settle();
      }
      api.caption('Shoved back: run, jump and dash forward');
      api.hold('right');
      api.hold('jump');
      yield* api.wait(25);
      api.aimDeg(-10);
      api.tap('sword');
      yield* landed(api);
      api.release('jump');
      yield* until(api, p => C(p) >= O + 16);
      yield* stop(api);
      api.caption('Hook a hanging dummy: it anchors like a wall and pulls you up');
      api.select('hook');
      yield;
      api.aimAt(...ctr(hang[3]));
      yield;
      api.tap('fire');
      api.mark('hook');
      for (let i = 0; i < 90; i++) {
        yield;
        const p = api.p;
        if (Math.hypot(p.x + p.w / 2 - ctr(hang[3])[0], p.y - ctr(hang[3])[1]) < 24) break;
      }
      api.tap('release');
      api.hold('left');
      yield* api.wait(30);
      api.release('left');
      yield* landed(api, 400);
      api.caption('Pogo across the pit: aim down and slash each dummy');
      api.hold('right');
      yield* until(api, p => C(p) >= O + 29);
      api.hold('jump');
      const pit = hang.filter(e => e.x > (O + 31) * TILE);
      for (let t = 0; t < 900; t++) {
        const p = api.p;
        if (!p.grounded && p.vy > 0 && dummyUnder(api, pit) && api.world.sword.cooldown <= 0) {
          api.aimDeg(90);
          api.tap('sword');
          api.mark('pogo');
        }
        yield;
        if (t > 20 && api.p.grounded) break;
      }
      api.release('right');
      api.release('jump');
      api.caption(`Pit dummies hit: ${pit.filter(e => e.hits > 0).length} / ${pit.length}. The turret answers: slash its orb back`);
      // The room's turret sits on this block and fires left: step to the left edge, face it, slash the orb back.
      api.hold('left');
      yield* until(api, p => C(p) <= O + 44.4, 120);
      api.release('left');
      yield* stop(api);
      api.aimDeg(0);
      for (let k = 0; k < 400; k++) {
        const p = api.p, cx = p.x + p.w / 2;
        if (api.world.sword.cooldown <= 0 && api.world.hostiles.some(h => h.owner === 'enemy' && h.x > cx - 4 && h.x - cx < 18)) {
          api.tap('sword');
          api.mark('deflect');
        }
        yield;
        if (api.world.stats.deflects) break;
      }
      yield* api.wait(60); // a ground slash lunges forward: let the player slide off the block and land
      yield* landed(api, 200);
      yield* api.wait(40);
    },
  },
];

// Every clip starts in Assisted (session override, never saved) and carries the SCRIPTED label.
const wrap = sc => ({
  ...sc,
  title: sc.title.startsWith(S) ? sc.title : S + sc.title,
  *run(api) {
    api.mode('assisted');
    yield* sc.run(api);
  },
});

const pick = (list, ids) => ids.map(id => list.find(s => s.id === id));

export const SCENARIOS = [
  ...NEW,
  ...M1.filter(s => s.id !== '12-camera-rooms'),
  ...pick(M21, ['m21-06-mg-ground-effect', 'm21-04-sequence', 'm21-05-sequence-mg-release']),
].map(wrap);
