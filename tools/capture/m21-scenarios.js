// M2.1 evidence clips (reports/m2.1-final-approval/05). SCRIPTED INPUT: each scenario is a generator
// pressing real game keys and pointing the real mouse, one yield per fixed step (1/120 s). These are
// not recordings of human play. Run with:
//   CAP_SCENARIOS=./m21-scenarios.js CAP_VIEWPORT=1440x810 node tools/capture/capture.mjs <outDir>
// The game runs with its approved defaults (no URL parameters except ?level=test); a scenario only
// changes the switching mode through the session override (never saved), except m21-08 which uses
// the real settings menu.
const F = 38; // sandbox floor row
const B = { B: 44, J: 440, L: 559 };
const ST = { B: 1, I: 8, J: 9, L: 11 };
const S = 'SCRIPTED INPUT · ';

const cur = api => api.world.arsenal.slots[api.world.arsenal.index].id;

function* landing(api, max = 600) {
  for (let i = 0; i < max; i++) {
    yield;
    if (i > 10 && api.p.grounded) break;
  }
}

function* jumpUp(api, steps = 24) {
  api.hold('jump');
  for (let i = 0; i < steps; i++) yield;
}

function* start(api, station, col, mode, weapon) {
  api.station(station);
  api.place(col, F);
  api.mode('manual');
  yield;
  if (weapon) api.select(weapon);
  yield;
  api.mode(mode);
  yield* api.settle();
}

export const SCENARIOS = [
  {
    id: 'm21-01-defaults-assisted',
    title: `${S}Approved defaults: Camera D · HUD C · MG ground · Assisted`,
    *run(api) {
      yield* start(api, ST.B, B.B + 3, 'assisted', 'pistol');
      api.caption('ASSISTED: HUD C shows the next weapon. "NEXT IF EMPTY" = it switches when the pistol runs dry');
      yield* api.wait(90);
      yield* jumpUp(api);
      api.aimDeg(160);
      api.tap('fire');
      yield* api.wait(40);
      api.mark(`pistol fired -> ${cur(api)}`);
      api.caption(`Pistol empty: auto-switched to ${cur(api).toUpperCase()}; the next box moved on`);
      api.aimDeg(170);
      api.tap('fire');
      yield* api.wait(30);
      api.caption('Sniper empty -> machine gun. Hold fire aiming down: slow fall, near the floor the ground effect cushions');
      api.aimDeg(90);
      api.hold('fire');
      for (let i = 0; i < 260 && cur(api) === 'machinegun'; i++) yield;
      api.release('fire');
      api.release('jump');
      api.caption(`Magazine empty -> ${cur(api).toUpperCase()} (the HUD named it before it happened)`);
      yield* landing(api);
      yield* api.wait(90);
    },
  },
  {
    id: 'm21-02-hud-rapid-switching',
    title: `${S}HUD C under rapid manual switching (E / Q)`,
    *run(api) {
      yield* start(api, ST.B, B.B + 3, 'manual', 'rpg');
      api.caption('MANUAL: E cycles forward, Q back. The next box always previews what E selects');
      yield* api.wait(60);
      for (let i = 0; i < 12; i++) {
        api.tap('next');
        yield* api.wait(i < 6 ? 30 : 8);
      }
      api.caption('Q (backwards) and fast presses: the HUD follows on every step, never shows a weapon twice');
      for (let i = 0; i < 10; i++) {
        api.tap('prev');
        yield* api.wait(i < 4 ? 24 : 6);
      }
      yield* api.wait(90);
    },
  },
  {
    id: 'm21-03-manual',
    title: `${S}Manual: no automatic switch, next is a preview`,
    *run(api) {
      yield* start(api, ST.B, B.B + 3, 'manual', 'pistol');
      api.caption('MANUAL: dim arrow = preview only. Firing the pistol empty does not switch');
      yield* api.wait(80);
      yield* jumpUp(api);
      api.aimDeg(160);
      api.tap('fire');
      yield* api.wait(50);
      api.caption(`Still holding the ${cur(api).toUpperCase()} (empty, dimmed). Press E: the previewed sniper`);
      yield* api.wait(20);
      api.tap('next');
      yield* api.wait(20);
      api.aimDeg(170);
      api.tap('fire');
      api.release('jump');
      yield* landing(api);
      api.caption('Landing reloads; the next box shows the machine gun (the next E)');
      yield* api.wait(100);
    },
  },
  {
    id: 'm21-04-sequence',
    title: `${S}Sequence: the loadout order is the order of use`,
    *run(api) {
      yield* start(api, ST.B, B.B + 3, 'sequence', 'rpg');
      api.caption('SEQUENCE: RPG, then hook, pistol, sniper, MG. The HUD shows the next weapon and its rule');
      yield* api.wait(90);
      api.aimDeg(100);
      api.tap('fire');
      api.caption('RPG fired -> HOOK (rule: after the shot)');
      yield* api.wait(70);
      api.aimDeg(-60);
      api.tap('fire');
      api.caption('Hook fired: hands over once it has resolved (latched pull done or retracted)');
      for (let i = 0; i < 200 && cur(api) === 'hook'; i++) yield;
      yield* api.wait(40);
      api.caption('PISTOL -> SNIPER (each after its shot)');
      yield* jumpUp(api, 20);
      api.aimDeg(160);
      api.tap('fire');
      yield* api.wait(30);
      api.aimDeg(170);
      api.tap('fire');
      yield* api.wait(20);
      api.release('jump');
      api.caption('MACHINE GUN: hands over when the trigger is released (NEXT ON RELEASE)');
      api.aimDeg(90);
      api.hold('fire');
      yield* api.wait(40);
      api.release('fire');
      yield* landing(api);
      api.caption(`Back to the ${cur(api).toUpperCase()}: the sequence wraps around`);
      yield* api.wait(100);
    },
  },
  {
    id: 'm21-05-sequence-mg-release',
    title: `${S}Sequence MG rule "release" (approved default)`,
    *run(api) {
      yield* start(api, ST.B, B.B + 3, 'sequence', 'machinegun');
      api.caption('SEQUENCE, machine gun selected: each burst is one step');
      yield* api.wait(70);
      yield* jumpUp(api);
      api.aimDeg(90);
      api.hold('fire');
      api.caption('Holding fire: stays on the MG while the trigger is held');
      yield* api.wait(45);
      api.release('fire');
      yield;
      api.mark(`released -> ${cur(api)}, MG rounds ${api.p.charges.machinegun}`);
      api.caption(`Released: hands over to the ${cur(api).toUpperCase()}; the rest of the magazine (${api.p.charges.machinegun}) is kept`);
      api.release('jump');
      yield* landing(api);
      yield* api.wait(120);
    },
  },
  {
    id: 'm21-06-mg-ground-effect',
    title: `${S}MG ground effect (default air mode) · station J`,
    *run(api) {
      api.station(ST.J);
      api.place(B.J + 3, 26);
      api.mode('assisted');
      yield;
      api.select('machinegun');
      yield* api.settle();
      api.caption('Drop off the ledge, hold fire aiming down: cushioned about 2 tiles above the floor');
      yield* api.wait(40);
      api.hold('right');
      for (let i = 0; i < 200 && api.p.grounded; i++) yield;
      api.aimDeg(90);
      api.hold('fire');
      yield* api.wait(40);
      api.release('right');
      yield* api.wait(30);
      api.hold('right');
      api.caption('Drifting over the steps: no extra horizontal speed, it ends when the magazine is empty');
      for (let i = 0; i < 260 && api.p.charges.machinegun > 0; i++) yield;
      api.release('fire');
      api.caption('Empty: normal fall, no grounded state, no dash or double-jump refresh while hovering');
      yield* landing(api);
      api.release('right');
      yield* api.wait(90);
    },
  },
  {
    id: 'm21-07-tutorial-defaults',
    title: `${S}Tutorial start with the approved defaults (Camera D, HUD C)`,
    *run(api) {
      api.level('tutorial');
      yield* api.settle();
      api.caption('Fresh tutorial: no weapons yet, so HUD C shows only the sword indicator');
      yield* api.wait(60);
      api.hold('right');
      for (let i = 0; i < 360; i++) {
        if (i % 70 === 10) api.hold('jump');
        if (i % 70 === 40) api.release('jump');
        yield;
      }
      api.release('right');
      api.release('jump');
      yield* api.wait(60);
    },
  },
  {
    id: 'm21-08-settings-menu',
    title: `${S}Settings: Pause > Weapon switching (keyboard)`,
    *run(api) {
      api.station(ST.B);
      api.place(B.B + 3, F);
      yield* api.settle();
      api.caption('ESC opens the pause menu');
      yield* api.wait(40);
      api.tap('menu');
      yield* api.wait(40);
      api.caption('Down to "Weapon switching" (shows the saved mode)');
      for (let i = 0; i < 3; i++) {
        api.tap('down');
        yield* api.wait(24);
      }
      api.tap('confirm');
      api.caption('Selector: each mode has a one-line description. Up/down to compare');
      yield* api.wait(70);
      api.tap('down');
      yield* api.wait(70);
      api.tap('up');
      yield* api.wait(50);
      api.tap('up');
      yield* api.wait(70);
      api.caption('Enter chooses it (saved immediately) and returns to the menu');
      api.tap('confirm');
      yield* api.wait(60);
      api.tap('menu');
      api.caption(`Back in play: ${api.world.arsenal.sequence ? 'SEQUENCE' : api.world.arsenal.autoSwap ? 'ASSISTED' : 'MANUAL'}; HUD C updated at once`);
      yield* api.wait(90);
    },
  },
];
