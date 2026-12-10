// Scripted demonstrations for BIT-TASKS §7.3. Each scenario is a generator that receives a small
// driver API and yields once per fixed simulation step (1/120 s). The same scripts run headless
// in Node (tools/capture/trace.mjs, for simulation traces) and in the browser (tools/capture/capture.mjs,
// which renders every other step into a 60 fps video). Inputs are real game inputs: keys, mouse aim.
//
// api: world, p, station(i), place(col, bottomRow), hold/release/tap(action), aimDeg(deg), aimAt(x, y),
//      select(id) (presses the weapon's number key), caption(text), mark(label), wait(n), settle()

const F = 38; // sandbox floor row (js/levels/test-room.js)
const B = { A: 0, B: 44, C: 108, D: 156, E: 196, F: 240, G: 284, H: 328, K: 486 };
const ST = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5, G: 6, H: 7, K: 10 };

const centerCol = p => (p.x + p.w / 2) / 16;

// A fresh, held jump press (a tap would be cut short by the variable-height jump).
function airJump(api) {
  api.release('jump');
  api.hold('jump');
}

function* runTo(api, col) {
  api.hold('right');
  while (api.p.x + api.p.w < col * 16 - 1) yield;
}

function dummyBelow(api) {
  const p = api.p, cx = p.x + p.w / 2, feet = p.y + p.h;
  return api.world.enemies.find(e => e.kind === 'dummy' && Math.abs(e.x + e.w / 2 - cx) < 12 && e.y - feet > -2 && e.y - feet < 14);
}

function* landing(api, max = 600) {
  for (let i = 0; i < max; i++) {
    yield;
    if (i > 10 && api.p.grounded) break;
  }
  api.mark('landed');
}

export const SCENARIOS = [
  {
    id: '01-sword-independent',
    title: 'Sword is its own button: RPG stays selected',
    *run(api) {
      api.station(ST.A);
      api.place(9, F);
      api.select('rpg');
      yield* api.settle();
      api.caption('RPG selected. SHIFT = sword dash (weapon unchanged)');
      yield* api.wait(30);
      api.aimDeg(180);
      api.tap('sword');
      api.mark('ground dash');
      yield* api.wait(70);
      api.caption('...then the RPG fires right away (floor blast)');
      api.aimDeg(90);
      api.tap('fire');
      api.mark('rpg fire');
      yield* api.wait(40);
      api.caption('...and the sword again in mid-air');
      api.aimDeg(-20);
      api.tap('sword');
      api.mark('air dash');
      yield* landing(api);
    },
  },
  {
    id: '02-ground-to-air-dash',
    title: 'Ground-to-air directional dash',
    *run(api) {
      api.station(ST.E);
      api.place(B.E + 19, F);
      yield* api.settle();
      api.caption('Standing still: dash up-right straight off the ground');
      yield* api.wait(30);
      api.aimDeg(-55);
      api.tap('sword');
      api.mark('dash from ground');
      for (let i = 0; i < 25; i++) yield;
      airJump(api);
      api.mark('jump at the top of the dash');
      for (let i = 0; i < 15; i++) yield;
      api.hold('right');
      yield* landing(api);
      api.release('right');
      api.release('jump');
      yield* api.wait(40);
      api.caption('Jump, then dash almost straight up onto the high ledge');
      api.place(B.E + 2.5, F);
      yield* api.settle();
      yield* api.wait(80);
      api.hold('jump');
      for (let i = 0; i < 30; i++) yield;
      api.aimDeg(-80);
      api.tap('sword');
      api.mark('jump + up dash');
      for (let i = 0; i < 15; i++) yield;
      api.hold('right');
      yield* landing(api);
      api.release('right');
      api.release('jump');
    },
  },
  {
    id: '03-sword-combos',
    title: 'Sword movement combinations',
    *run(api) {
      api.station(ST.E);
      api.place(B.E + 3, F);
      yield* api.settle();
      api.caption('Run, jump, double jump, forward dash across the 9-tile gap');
      yield* runTo(api, B.E + 10);
      api.hold('jump');
      for (let i = 0; i < 30; i++) yield;
      airJump(api);
      api.mark('double jump');
      for (let i = 0; i < 20; i++) yield;
      api.aimDeg(0);
      api.tap('sword');
      api.mark('forward dash');
      yield* landing(api);
      api.release('right');
      api.release('jump');
      yield* api.wait(30);
      api.caption('Jump + up-diagonal dash onto the angled ledge');
      api.place(B.E + 19.5, F);
      yield* api.settle();
      yield* api.wait(80);
      api.hold('jump');
      for (let i = 0; i < 15; i++) yield;
      api.aimDeg(-50);
      api.tap('sword');
      api.mark('up-diagonal dash');
      for (let i = 0; i < 25; i++) yield;
      api.hold('right');
      for (let i = 0; i < 8; i++) yield;
      api.release('right');
      yield* landing(api);
      api.release('jump');
      yield* api.wait(40);
    },
  },
  {
    id: '04-deflection',
    title: 'Deflect: timed slash reflects the orb; facing away gets hit',
    *run(api) {
      api.station(ST.G);
      api.place(B.G + 28, F);
      yield* api.settle();
      api.caption('Slashing the wrong way as the orb arrives: HIT');
      api.aimDeg(180);
      let phase = 0;
      for (let t = 0; t < 120 * 9; t++) {
        const p = api.p, cx = p.x + p.w / 2;
        if (phase === 0 && api.world.stats.hits >= 1) {
          phase = 1;
          api.mark('hit');
          api.aimDeg(0);
          api.caption('Slash toward the orb as it arrives: DEFLECT');
        }
        if (phase === 1 && api.world.stats.deflects >= 2) { api.mark('2 deflects'); yield* api.wait(90); return; }
        if (api.world.sword.cooldown <= 0
          && api.world.hostiles.some(h => h.owner !== 'player' && h.x > cx && h.x - cx < 16)) {
          api.tap('sword');
          api.mark(phase === 0 ? 'slash away' : 'slash toward orb');
        }
        yield;
      }
    },
  },
  {
    id: '05-pogo-chain',
    title: 'Pogo chain: seven dummies, then jump + dash refreshed',
    *run(api) {
      api.station(ST.F);
      api.place(B.F + 3, F);
      yield* api.settle();
      api.caption('Hold right, slash down on each dummy (each hit refreshes jump + dash)');
      yield* runTo(api, B.F + 6.1);
      api.hold('jump');
      let t7 = null;
      for (let t = 0; t < 1500; t++) {
        const p = api.p;
        if (!p.grounded && p.vy > 0 && api.world.stats.pogos < 7 && dummyBelow(api) && api.world.sword.cooldown <= 0) {
          api.aimDeg(90);
          api.tap('sword');
          api.mark('pogo');
        }
        if (api.world.stats.pogos === 7 && t7 === null) { t7 = t; api.caption('7 pogos. Refreshed: double jump + up dash to the ledge'); }
        if (t7 !== null && t === t7 + 20) airJump(api);
        if (t7 !== null && t === t7 + 35) { api.aimDeg(-45); api.tap('sword'); api.mark('dash to ledge'); }
        yield;
        if (t > 30 && api.p.grounded) break;
      }
      api.mark('landed');
      api.release('right');
    },
  },
  {
    id: '06-pistol-vs-sniper',
    title: 'Pistol vs sniper on the same 26-tile gap',
    *run(api) {
      for (const [id, deg, text] of [
        ['pistol', 165, 'Pistol jump + double jump: falls short'],
        ['sniper', 170, 'Sniper jump + double jump: clears it (strong horizontal, weak vertical)'],
      ]) {
        api.station(ST.B);
        api.place(B.B + 3, F);
        api.select(id);
        yield* api.settle();
        api.caption(text);
        yield* runTo(api, B.B + 9);
        api.hold('jump');
        for (let i = 0; i < 30; i++) yield;
        api.aimDeg(deg);
        api.tap('fire');
        api.mark(`${id} fire`);
        for (let i = 0; i < 50; i++) yield;
        airJump(api);
        yield* landing(api);
        api.release('right');
        api.release('jump');
        yield* api.wait(50);
      }
    },
  },
  {
    id: '07-rpg-environment',
    title: 'RPG pushes only off nearby surfaces',
    *run(api) {
      api.station(ST.C);
      api.place(B.C + 2.5, F);
      api.select('rpg');
      yield* api.settle();
      api.caption('Blast the floor: launch onto the 11-tile platform');
      yield* api.wait(20);
      api.aimDeg(90);
      api.tap('fire');
      api.mark('floor blast');
      for (let i = 0; i < 40; i++) yield;
      api.hold('right');
      yield* landing(api);
      api.release('right');
      yield* api.wait(40);
      api.caption('Fire down in open air from the high ledge: no surface, no boost');
      api.place(B.C + 39.5, F - 16);
      yield* api.settle();
      yield* api.wait(30);
      api.hold('right');
      while (api.p.grounded) yield;
      api.release('right');
      api.aimDeg(90);
      api.tap('fire');
      api.mark('open-air shot');
      yield* landing(api);
      api.caption('...the rocket hits the floor next to you: only now does it push');
      yield* api.wait(90);
    },
  },
  {
    id: '08-mg-controlled-fall',
    title: 'Machine gun: controlled fall, no lift',
    *run(api) {
      api.station(ST.D);
      api.select('machinegun');
      yield* api.settle();
      api.caption('Hold fire downward: the fall is capped at a slow glide (never lifts)');
      yield* api.wait(20);
      api.hold('right');
      while (api.p.grounded) yield;
      api.aimDeg(90);
      api.hold('fire');
      api.mark('fire held');
      for (let i = 0; i < 400; i++) {
        yield;
        if (api.p.grounded) break;
      }
      api.release('right');
      api.release('fire');
      yield* landing(api);
      yield* api.wait(30);
    },
  },
  {
    id: '09-manual-switch',
    title: 'Instant manual switching: RPG, pistol, sniper in one jump',
    *run(api) {
      api.station(ST.B);
      api.place(B.B + 3, F);
      api.select('rpg');
      yield* api.settle();
      api.caption('1 = RPG floor blast, 3 = pistol, 4 = sniper: each fires on the next step');
      yield* api.wait(20);
      api.aimDeg(110);
      api.tap('fire');
      api.mark('rpg');
      for (let i = 0; i < 25; i++) yield;
      api.select('pistol');
      yield;
      api.aimDeg(130);
      api.tap('fire');
      api.mark('pistol');
      for (let i = 0; i < 25; i++) yield;
      api.select('sniper');
      yield;
      api.aimDeg(170);
      api.tap('fire');
      api.mark('sniper');
      yield* landing(api);
    },
  },
  {
    id: '10-auto-switch',
    title: 'Automatic switching when a weapon runs out',
    *run(api) {
      api.station(ST.B);
      api.place(B.B + 3, F);
      api.select('pistol');
      yield* api.settle();
      api.caption('Pistol fires its one round, auto-swap picks the next loaded weapon');
      yield* runTo(api, B.B + 9);
      api.hold('jump');
      for (let i = 0; i < 25; i++) yield;
      api.aimDeg(160);
      api.tap('fire');
      api.mark('pistol (empty now)');
      for (let i = 0; i < 30; i++) yield;
      api.mark(`now holding ${api.world.arsenal.slots[api.world.arsenal.index].id}`);
      api.caption('Press fire again: the auto-selected weapon fires');
      api.aimDeg(170);
      api.tap('fire');
      api.mark('second shot');
      for (let i = 0; i < 40; i++) yield;
      airJump(api);
      yield* landing(api);
      api.release('right');
      api.release('jump');
      yield* api.wait(20);
    },
  },
  {
    id: '11-combined',
    title: 'Combined: pistol jump, mid-air hit refresh, double jump, up dash',
    *run(api) {
      api.station(ST.H);
      api.place(B.H + 2, F);
      api.select('pistol');
      yield* api.settle();
      api.caption('Pistol jump, slash the dummy mid-air (refresh), double jump across');
      yield* runTo(api, B.H + 7);
      api.hold('jump');
      let hit = false, dj = false;
      for (let t = 0; t < 600; t++) {
        if (t === 10) { api.aimDeg(160); api.tap('fire'); api.mark('pistol'); }
        const p = api.p, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
        const d = api.world.enemies.find(e => e.kind === 'dummy' && Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy) < 24);
        if (!hit && d && api.world.sword.cooldown <= 0) {
          api.aimAt(d.x + d.w / 2, d.y + d.h / 2);
          api.tap('sword');
          api.mark('mid-air hit');
          hit = true;
        }
        if (hit && !dj && p.vy > 0 && api.world.stats.swordHits) { dj = true; airJump(api); api.mark('double jump'); }
        yield;
        if (t > 10 && api.p.grounded) break;
      }
      api.mark('landed');
      api.release('jump');
      yield* api.wait(20);
      api.caption('10-tile wall: jump, double jump, up dash, onto the top');
      yield* api.wait(60);
      yield* runTo(api, B.H + 26);
      api.release('right');
      api.hold('jump');
      for (let i = 0; i < 30; i++) yield;
      airJump(api);
      api.mark('double jump');
      for (let i = 0; i < 25; i++) yield;
      api.aimDeg(-80);
      api.tap('sword');
      api.mark('up dash');
      for (let i = 0; i < 15; i++) yield;
      api.hold('right');
      yield* landing(api, 300);
      api.mark(`col ${centerCol(api.p).toFixed(1)}`);
      api.release('right');
      api.release('jump');
      yield* api.wait(40);
    },
  },
  {
    id: '12-camera-rooms',
    title: 'Station K: walk through the three camera rooms',
    *run(api) {
      api.station(ST.K);
      yield* api.settle();
      api.caption('Room 1 -> room 2 -> tall room 3 (camera mode E frames each room)');
      yield* api.wait(30);
      yield* runTo(api, B.K + 6);
      api.hold('jump');
      api.mark('step jump');
      yield* landing(api);
      api.release('jump');
      yield* runTo(api, B.K + 27);
      api.hold('jump');
      for (let i = 0; i < 28; i++) yield;
      airJump(api);
      api.mark('pit double jump');
      yield* landing(api);
      api.release('jump');
      yield* runTo(api, B.K + 58);
      api.release('right');
      api.mark('room 3');
      yield* api.wait(40);
      api.hold('left');
      api.caption('...and back into room 2');
      while (centerCol(api.p) > B.K + 44) yield;
      api.release('left');
      yield* api.wait(60);
    },
  },
];
