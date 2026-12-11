// Scripted-input routes through The First Trial (see tools/chapter/bot.mjs for the rules).
// Each route starts where the previous room's exit put the player and ends by leaving through
// the exit door. `owned` / `entry` are only used by the per-room design check (--room).
export const ROUTES = {};
const route = (id, def) => (ROUTES[id] = { id, ...def });

// r01 Outer Gate: knee wall, spike pit, crawler, plateau (double jump), spike-field pogo.
route('r01', {
  next: 'r02', owned: [],
  run(b) {
    b.go(7.6, { release: false }).jump(14);
    b.land().go(15.6, { release: false }).jump(40);
    b.land().go(31.2, { release: false, pogo: {} });
    b.jumpHold().wait(34).jump(30);
    b.land();
    b.go(40.4, { release: false, pogo: {} });
    b.jumpHold().wait(36).jump(30);
    b.go(56.6, { release: false, spikes: {} }).land();
    b.leave('right');
  },
});


// r02 Bell Court: ring the bell, take the pistol, pistol-boost to the mid ledge and the exit ledge.
route('r02', {
  next: 'r03', owned: [], entry: 'L0',
  run(b) {
    b.walk(4.5).walk(16.7, 0.15);
    // Straight up beside the floating ledge: jump, double jump, pistol down, sword up, drift on.
    b.jumpHold().apex().jumpHold().apex().release('jump');
    b.fire('pistol', 90).apex().slash(-90).hold('right').land().release('right');
    // Ledge -> exit ledge (6 up, 8 across): jump, pistol down-left, double jump.
    b.walk(24.2, 0.15).reload('pistol').hold('right').jumpHold().wait(25);
    b.fire('pistol', 135).wait(25).jump(20);
    b.land();
    b.leave('right');
  },
});

// r03 Rampart Walk: pillars over spikes, drifter pogo chain, sentry.
route('r03', {
  next: 'r04', owned: ['pistol'], entry: 'L0',
  run(b) {
    const dj = [{ at: 'apex', do: 'jump' }];
    b.go(6.4, { release: false }).leap('right', dj);
    b.go(15.5, { release: false }).leap('right', [{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'fire:pistol:160' }, { at: 30, do: 'slash:-10' }]);
    b.go(33.4, { release: false }).leap('right', dj);
    b.go(42.4, { release: false }).leap('right', [...dj, { at: 'apex', do: 'fire:pistol:160' }]);
    b.go(55.4, { release: false }).leap('right', dj);
    b.leave('right');
  },
});

// r04 Bellows Shaft: sword up, crumble hop, pistol boost, sword up, pod pop to the exit ledge.
route('r04', {
  next: 'r05', owned: ['pistol'], entry: 'L0',
  run(b) {
    const dj = [{ at: 'apex', do: 'jump' }];
    b.walk(19.4, 0.1).climb('right', 35);
    b.walk(20.4, 0.1).leap('left', dj, { release: true });
    b.walk(15.6, 0.1);
    b.leap(null, [...dj, { at: 'apex', do: 'fire:pistol:90' }, { at: bb => bb.feet < 23.8, do: 'go:right' }], { release: true });
    b.walk(17.4, 0.1).dashReady().leap('left', [...dj, { at: 'apex', do: 'slash:-95' }, { at: bb => bb.x < 10.5, do: 'stop' }], { release: true });
    b.walk(11.6, 0.1).dashReady();
    const pops = b.world.stats.podLaunches || 0;
    b.leap('right', [...dj, { at: bb => (bb.world.stats.podLaunches || 0) > pops, do: 'release' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-25' }], { release: true });
    b.leave('right');
  },
});

route('r05', {
  next: 'r06', owned: ['pistol'], entry: 'L0',
  run(b) {
    b.walk(9.5, 0.2).walk(12.4, 0.1);
    if (b.seq) {
      // Sequence: the hook hands over to the pistol after each pull, so perch on every anchor,
      // spend the pistol there and take the hook again.
      b.perch(22, 14).cycleTo('hook').perch(38, 11).cycleTo('hook').perch(54, 14);
      // Off the last anchor to the exit block: jump, double jump, sword dash across.
      if (b.x < 60) b.dashReady().leap('right', [{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' }], { end: bb => bb.ground && bb.x > 62 });
      b.leave('right');
      return;
    }
    b.leap('right', [
      { at: 'apex', do: 'hook:22,14' }, { at: 4, do: 'release' },
      { at: bb => bb.pulling() && bb.distTo(22, 14) < 3, do: 'jump' },
      { at: 'apex', do: 'hook:38,11' },
      { at: bb => bb.pulling() && bb.distTo(38, 11) < 3, do: 'jump' },
      { at: 'apex', do: 'hook:54,14' },
      { at: bb => bb.pulling() && bb.distTo(54, 14) < 3, do: 'jump' },
    ], { end: bb => bb.ground && bb.x > 62 });
    b.leave('right');
  },
});

// r06 Pressure Lift: hook chain up the shaft, slingshot off each anchor, pistol + sword to the exit.
route('r06', {
  next: 'r07', owned: ['pistol', 'hook'], entry: 'L0',
  run(b) {
    const sling = (c, r, d = 3) => ({ at: bb => bb.pulling() && bb.distTo(c, r) < d, do: 'jump' });
    b.walk(7, 0.1);
    if (b.seq) {
      b.perch(18, 32).cycleTo('hook').perch(10, 24, 'left').cycleTo('hook').perch(24, 17).cycleTo('hook').perch(14, 10, 'left');
      b.walk(14.6, 0.1).reload('pistol').dashReady();
      b.leap('right', [{ at: 'apex', do: 'fire:pistol:135' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' }], { end: bb => bb.ground && bb.feet <= 6.1 });
      b.leave('right');
      return;
    }
    b.leap('right', [
      { at: 'apex', do: 'hook:18,32' }, { at: 4, do: 'release' }, sling(18, 32),
      { at: 'apex', do: 'go:left' }, { at: 'apex', do: 'hook:10,24' }, sling(10, 24),
      { at: 'apex', do: 'go:right' }, { at: 'apex', do: 'hook:24,17' }, sling(24, 17),
      { at: 'apex', do: 'go:left' }, { at: 'apex', do: 'hook:14,10' }, sling(14, 10),
      { at: 'apex', do: 'go:right' }, { at: 'apex', do: 'fire:pistol:135' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' },
    ], { end: bb => bb.ground && (bb.feet <= 6.1 || bb.feet >= 40.9) });
    b.leave('right');
  },
});

// r07 Forge Floor: take the machine gun, skim the shallow slag under the spike ceilings, deal
// with the chargers, break the cracked barrier, skim again.
route('r07', {
  next: 'r08', owned: ['pistol', 'hook'], entry: 'L0',
  run(b) {
    const skim = [{ at: 1, do: 'hold:machinegun:125' }, { at: 4, do: 'release' }];
    b.walk(8.5, 0.3).walk(12.3, 0.1);
    b.leap('right', skim, { release: true });
    b.go(50, { release: true, pogo: {} });
    // Wait at the cracked barrier and hop the charge: the charger breaks the wall for you.
    const solid = (c, r) => b.world.level.isSolidAt((c + 0.5) * 16, (r + 0.5) * 16);
    b.until(() => {
      b.dodgeCharge();
      return !solid(51, 18) && b.ground;
    }, 1200, 'charger breaks the barrier');
    // A short run-up into the second skim (in sequence mode, cycle to the gun first).
    b.walk(51.8, 0.1);
    if (b.seq) b.cycleTo('machinegun');
    b.go(53.1, { release: false });
    b.leap('right', skim, { release: true });
    b.leave('right');
  },
});

// r08 Quench Pools: crumble island, pillar, pod pop, crumble island, pod pop, pillar, exit ledge.
route('r08', {
  next: 'r09', owned: ['pistol', 'hook', 'machinegun'], entry: 'L0',
  run(b) {
    const dj = [{ at: 'apex', do: 'jump' }];
    b.walk(8.6, 0.1);
    b.leap('right', [...dj, { at: bb => bb.x > 13.6, do: 'stop' }], { release: true });
    b.leap('right', [...dj, { at: 'apex', do: 'fire:pistol:150' }, { at: bb => bb.x > 23.4, do: 'go:left' }, { at: bb => bb.vx < 20, do: 'stop' }], { release: true });
    b.walk(25.2, 0.1).fight({ dx: 7, dy: 5, kinds: ['drifter'], max: 900 });
    b.walk(25.6, 0.1);
    const pop = { at: bb => bb.pod(1.6, true, 1), do: 'pop' };
    b.leap('right', [...dj, pop, { at: bb => bb.x > 39.6, do: 'stop' }], { release: true, pogo: false });
    // Second pod: double jump late so the arc crosses above the pod, pop it, jump again.
    const pop2 = { at: bb => bb.pod(1.45, true, 1) && bb.world.sword.cooldown <= 0, do: 'pop' };
    b.leap('right', [{ at: bb => bb.x > 43.6, do: 'jump' }, pop2, { at: 'apex', do: 'jump' }, { at: bb => bb.x > 54.4, do: 'stop' }], { release: true, pogo: false });
    b.walk(55.6, 0.1);
    b.leap('right', dj);
    b.leave('right');
  },
});

// r09 Anvil Hall: the gate opens when the hall is clear. Pogo the bulwarks and the crawler from
// above (their shields face forward), deflect the sentry's orbs back into it.
route('r09', {
  next: 'r10', owned: ['pistol', 'hook', 'machinegun'], entry: 'L0',
  run(b) {
    b.walk(8, 0.3);
    b.brawl();
    b.leave('right');
  },
});

// r10 Ash Vault: take the rocket launcher, rocket-jump the 14-high step, climb to the exit ledge,
// r10 Ash Vault: take the rocket launcher, rocket-jump onto the step, rocket-jump again beside the
// exit ledge, blast the reinforced wall.
route('r10', {
  next: 'r11', owned: ['pistol', 'hook', 'machinegun'], entry: 'L0',
  run(b) {
    b.walk(10.5, 0.3).walk(16.6, 0.1);
    b.leap(null, [{ at: 2, do: 'fire:rpg:90' }, { at: bb => bb.feet < 13.5, do: 'go:right' }, { at: bb => bb.x > 18.8, do: 'stop' }], { release: true });
    b.walk(25.4, 0.1).dashReady();
    b.leap('right', [{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-60' }, { at: bb => bb.x > 31.2, do: 'stop' }], { release: true });
    b.walk(30.6, 0.1).reload('rpg').fire('rpg', 0).wait(60);
    b.leave('right');
  },
});

// r11 Kiln Chimney: hop in under the chimney wall, then rocket up through the reinforced floors.
route('r11', {
  next: 'r12', owned: ['pistol', 'hook', 'machinegun', 'rpg'], entry: 'L0',
  run(b) {
    b.walk(8.6, 0.1);
    b.leap('right', [{ at: bb => bb.x > 11.2, do: 'jump' }, { at: 'apex', do: 'slash:-80' }, { at: bb => bb.x > 15, do: 'stop' }], { release: true });
    b.walk(17.5, 0.1).fire('rpg', -90).wait(90);
    b.leap(null, [{ at: 2, do: 'fire:rpg:90' }, { at: bb => bb.feet < 23, do: 'go:right' }, { at: bb => bb.x > 20.5, do: 'stop' }], { release: true });
    b.walk(20.5, 0.1).fight({ dx: 6, dy: 5, kinds: ['drifter'], max: 900 });
    b.walk(20.5, 0.1).reload('rpg').fire('rpg', -90).wait(30).reload('rpg');
    b.leap(null, [{ at: 2, do: 'fire:rpg:90' }, { at: bb => bb.feet < 6, do: 'go:right' }, { at: bb => bb.feet < 5.5 && bb.vy > -150, do: 'slash:-15' }, { at: bb => bb.x > 28.5, do: 'stop' }], { release: true, end: bb => bb.ground && bb.feet < 9 });
    if (b.feet > 6) b.leap('right', [{ at: 'apex', do: 'jump' }, { at: bb => bb.x > 27.5, do: 'stop' }], { release: true });
    b.leave('right');
  },
});

// r12 Slag Sluice (upper entry): hook across, deal with the charger on the platform, break the
// cracked wall, climb onto the spike-ceiling block, pod, exit ledge.
route('r12', {
  next: 'r13', owned: ['pistol', 'hook', 'machinegun', 'rpg'], entry: 'L0',
  run(b) {
    b.walk(8.6, 0.1);
    b.leap('right', [
      { at: 'apex', do: 'hook:30,8' }, { at: 4, do: 'release' },
      { at: bb => bb.pulling() && bb.distTo(30, 8) < 3, do: 'jump' },
      { at: bb => bb.x > 37, do: 'stop' },
    ], { release: true, end: bb => bb.ground });
    r12Tail(b);
  },
});

// r12 from the anchor perch (or the platform) to the exit: shared by the upper entry and the
// Anvil Hall shortcut's lower entry.
function r12Tail(b) {
    // From the anchor perch down to the platform; stand by the cracked wall and hop the charge.
    b.leap('right', [{ at: bb => bb.x > 44.6, do: 'stop' }], { release: true });
    r12Platform(b);
}

// r12 from the charger's platform: stand by the cracked wall, hop the charge, climb out.
function r12Platform(b) {
    const solid = (c, r) => b.world.level.isSolidAt((c + 0.5) * 16, (r + 0.5) * 16);
    b.walk(45.4, 0.1);
    b.until(() => { b.dodgeCharge(); return !solid(46, 14) && b.ground; }, 1500, 'charger breaks the wall');
    b.walk(46.8, 0.1);
    b.leap('right', [{ at: 'apex', do: 'jump' }, { at: bb => bb.x > 53, do: 'stop' }], { release: true });
    b.walk(60.4, 0.1).leap('right', [{ at: bb => bb.x > 67.5, do: 'stop' }], { release: true, pogo: false });
    b.leave('right');
}

// r13 Sight Line: take the sniper. Snipe the pillar sentry, then ride the flat recoil across the
// r13 Sight Line: take the sniper and ride its flat recoil across the spike field to the pillar,
// then again to the far block. The sentries are deflected on the way.
route('r13', {
  next: 'r14', owned: ['pistol', 'hook', 'machinegun', 'rpg'], entry: 'L0',
  run(b) {
    b.walk(9.5, 0.3).walk(13.4, 0.1);
    b.leap('right', [{ at: 'apex', do: 'fire:sniper:178' }, { at: 'apex', do: 'jump' }, { at: bb => bb.x > 28, do: 'go:left' }, { at: bb => bb.vx < 30, do: 'stop' }], { release: true, pogo: false });
    b.walk(39.6, 0.1).reload('sniper');
    b.leap('right', [{ at: 'apex', do: 'fire:sniper:178' }, { at: 'apex', do: 'jump' }, { at: bb => bb.x > 68, do: 'go:left' }, { at: bb => bb.vx < 30, do: 'stop' }], { release: true, pogo: false });
    b.leave('right');
  },
});

// r14 The Gauntlet: double jump, hook + slingshot, drifter pogo chain, bulwark, rocket the
// reinforced wall, long jump to the exit ledge.
route('r14', {
  next: 'r15', owned: ['pistol', 'hook', 'machinegun', 'rpg', 'sniper'], entry: 'L0',
  run(b) {
    const dj = [{ at: 'apex', do: 'jump' }];
    b.walk(9.4, 0.1);
    b.leap('right', [...dj, { at: bb => bb.x > 14.6, do: 'stop' }], { release: true, pogo: false });
    b.walk(17.4, 0.1);
    b.leap('right', [
      { at: 'apex', do: 'hook:29,13' }, { at: 4, do: 'release' },
      { at: bb => bb.pulling() && bb.distTo(29, 13) < 3, do: 'jump' },
      { at: bb => bb.x > 37.4, do: 'stop' },
    ], { release: true, pogo: false });
    b.leap('right', [{ at: 'apex', do: 'jump' }, { at: bb => bb.x > 37.2, do: 'stop' }], { release: true, pogo: false });
    b.walk(38.5, 0.1).wait(60).gunDown({ kinds: ['drifter'], range: 12 });
    // Drifters respawn: clear them again right before the long leap (no auto-pogo on it).
    b.walk(40.4, 0.1).reload('pistol').dashReady().gunDown({ kinds: ['drifter'], range: 14 });
    b.leap('right', [{ at: 'apex', do: 'fire:pistol:150' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' }, { at: bb => bb.x > 57.6, do: 'stop' }], { release: true, pogo: { kinds: ['bulwark'] } });
    b.brawl({ done: bb => !bb.world.enemies.some(e => e.kind === 'bulwark' && !e.dead) });
    b.walk(62, 0.2).gunDown({ kinds: ['drifter'], range: 10 });
    b.walk(62, 0.2).fire('rpg', 0).wait(40);
    const solid = (c, r) => b.world.level.isSolidAt((c + 0.5) * 16, (r + 0.5) * 16);
    if (solid(66, 12)) b.fail('reinforced wall still standing');
    b.walk(66.4, 0.1).reload('pistol').dashReady();
    b.leap('right', [{ at: 'apex', do: 'fire:pistol:150' }, { at: 'apex', do: 'jump' }, { at: 'apex', do: 'slash:-10' }, { at: bb => bb.x > 83, do: 'stop' }], { release: true, pogo: false });
    b.leave('right');
  },
});

// r15 The Examiner's Door: ring the bell (checkpoint), walk through to the arena.
route('r15', {
  next: 'arena', owned: ['pistol', 'hook', 'machinegun', 'rpg', 'sniper'], entry: 'L0',
  run(b) {
    b.leave('right');
  },
});

// The Examiner (boss arena): three phases, then the exit opens.
route('arena', {
  next: null, owned: ['pistol', 'hook', 'machinegun', 'rpg', 'sniper'], entry: 'L0',
  run(b) {
    b.bossFight();
    b.wait(60);
    b.hold('right').until(bb => bb.run.finished, 120 * 20, 'chapter complete');
    b.stop();
  },
});

export const FULL_ORDER = Object.keys(ROUTES);

// Secret detours. Each starts at the entry of its parent room (`from`) and ends where the main
// path resumes; `replaces` lists the main-path routes it stands in for in a 100% run.
export const SECRET_ROUTES = {};
const secret = (id, def) => (SECRET_ROUTES[id] = { id, ...def });

// S1 The Undercroft: the cracked cap on r03's last pillar drops into s1. Climb to the relic shelf
// (jump, double jump, pistol down, sword dash across under the spikes), drop past the crawler
// and come out in r05's lower passage, below the hook pedestal: r04 is skipped entirely.
secret('s1', {
  from: 'r03', entry: 'L0', owned: ['pistol'], next: 'r06', replaces: ['r03', 'r04', 'r05'],
  run(b) {
    const dj = [{ at: 'apex', do: 'jump' }];
    b.go(6.4, { release: false }).leap('right', dj);
    b.go(15.5, { release: false }).leap('right', [{ at: 'apex', do: 'jump' }, { at: 'apex', do: 'fire:pistol:160' }, { at: 30, do: 'slash:-10' }]);
    b.go(33.4, { release: false }).leap('right', dj);
    b.go(42.4, { release: false }).leap('right', [...dj, { at: 'apex', do: 'fire:pistol:160' }]);
    b.walk(53.5, 0.1).slash(90).wait(5);
    b.expectRoom('s1', 600).land();
    b.walk(8.4, 0.1).leap('right', [], { release: true });          // onto the crumble step
    b.walk(12.0, 0.1);
    b.jumpHold().apex().jumpHold().apex().release('jump');
    b.fire('pistol', 90).apex().slash(-25).hold('right').land().release('right');
    b.dashReady().hold('right').until(bb => bb.feet > 11, 600, 'off the shelf');
    b.jumpHold().apex().release('jump');
    b.slash(-5).land();                                              // over the crawler
    b.until(() => { b.dodgeCharge(); return b.room !== 's1'; }, 900, 'leave s1');
    b.stop().expectRoom('r05', 300);
    // Lower passage -> upper floor (the hook pedestal), then the normal r05 route.
    b.walk(14.6, 0.1).dashReady();
    b.leap(null, [{ at: 'apex', do: 'jump' }, { at: bb => bb.feet < 23.7, do: 'go:left' }], { release: true });
    ROUTES.r05.run(b);
  },
});

// S2 The Forgotten Mortar: climb to r07's high shelf, hook across the gap to the far ledge,
// break the cracked wall, take the early rocket launcher and rocket-jump to the relic. Back
// through the same door, down to the barrier, through it and over the second skim.
secret('s2', {
  from: 'r07', entry: 'L0', owned: ['pistol', 'hook'], next: 'r08', replaces: ['r07'],
  run(b) {
    const skim = [{ at: 1, do: 'hold:machinegun:125' }, { at: 4, do: 'release' }];
    b.walk(8.5, 0.3).walk(12.3, 0.1);
    b.leap('right', skim, { release: true });
    b.walk(25.2, 0.1);
    if (b.seq) b.cycleTo('pistol');
    b.reload('pistol').dashReady();
    b.jumpHold().apex().jumpHold().apex().release('jump');
    b.fire('pistol', 90).apex().slash(-25).hold('right').land().release('right');
    b.walk(34.4, 0.1);
    if (b.seq) b.cycleTo('hook');
    b.perch(52, 9);
    b.walk(63.2, 0.1).dashReady().slash(0).wait(20);
    b.leave('right').expectRoom('s2', 300);
    b.walk(14.5, 0.1);                                               // rocket launcher pedestal
    b.walk(20.3, 0.1);
    if (b.seq) b.cycleTo('rpg');
    b.reload('rpg').dashReady();
    b.leap(null, [{ at: 2, do: 'fire:rpg:90' }, { at: bb => bb.feet < 3.9, do: 'go:right' }], { release: true });
    b.leap('right', [{ at: bb => bb.x > 24.6, do: 'stop' }], { release: true });
    b.walk(26.5, 0.1).dashReady().hold('left').until(bb => bb.feet > 4.5, 300, 'off the shelf');
    b.land().stop();
    b.leave('left').expectRoom('r07', 300);
    b.walk(53.0, 0.1).hold('left').until(bb => bb.feet > 10, 300, 'off the ledge');
    b.land().stop();
    b.walk(47.0, 0.1).dashReady().slash(0).wait(30);                 // sword dash through the barrier
    b.walk(51.8, 0.1);
    if (b.seq) b.cycleTo('machinegun');
    b.go(53.1, { release: false });
    b.leap('right', skim, { release: true });
    b.leave('right');
  },
});

// S3 The Examiner's Notes: strike the cracked floor just inside r14 and fall through. Relic on
// the block, out the right door into r15's lower hall.
secret('s3', {
  from: 'r14', entry: 'L0', owned: ['pistol', 'hook', 'machinegun', 'rpg', 'sniper'], next: 'arena', replaces: ['r14', 'r15'],
  run(b) {
    b.walk(5.5, 0.1).slash(90).wait(5);
    b.expectRoom('s3', 600).land();
    b.walk(22.0, 0.1).leap('right', [{ at: 'apex', do: 'jump' }, { at: bb => bb.x > 27.5, do: 'stop' }], { release: true });
    b.walk(27.6, 0.1);
    b.leave('right').expectRoom('r15', 300);
    ROUTES.r15.run(b);
  },
});

// Shortcuts: sequence breaks the layout allows on purpose. Each one needs a tool the main path
// only hands out later (the rocket launcher), so it can only be taken by someone who already
// owns it (from the Forgotten Mortar secret) and never strands a player who does not.
export const SHORTCUT_ROUTES = {};

// Anvil Hall shortcut: clear the hall, rocket-jump onto the high right ledge, rocket the
// reinforced wall from the ledge (the blast throws you back; double jump and dash back in), and
// drop into the Slag Sluice's lower entry. Skips the Ash Vault and the Kiln Chimney.
SHORTCUT_ROUTES.k1 = {
  id: 'k1', from: 'r09', entry: 'L0', owned: ['pistol', 'hook', 'machinegun', 'rpg'], next: 'r13',
  replaces: ['r09', 'r10', 'r11', 'r12'], via: ['r09', 'r12'],
  run(b) {
    b.walk(8, 0.3);
    b.brawl();
    b.walk(43.0, 0.1);
    if (b.seq) b.cycleTo('rpg');
    b.reload('rpg');
    b.leap(null, [{ at: 2, do: 'fire:rpg:90' }, { at: bb => bb.feet < 6.6, do: 'go:right' }, { at: bb => bb.x > 45.5, do: 'stop' }], { release: true });
    b.walk(46.5, 0.1).reload('rpg').dashReady();
    b.hold('right').fire('rpg', 30).wait(12);                        // breaks the wall, throws you back
    b.jumpHold().slash(0).land().stop();
    b.leave('right').expectRoom('r12', 300);
    b.walk(7.5, 0.1);
    if (b.seq) b.cycleTo('hook');
    b.perch(18, 12);
    b.leap('right', [
      { at: 'apex', do: 'hook:30,8' }, { at: 4, do: 'release' },
      { at: bb => bb.pulling() && bb.distTo(30, 8) < 3, do: 'jump' },
      { at: bb => bb.x > 37, do: 'stop' },
    ], { release: true, end: bb => bb.ground });
    b.leap('right', [{ at: 'apex', do: 'jump' }, { at: bb => bb.x > 44.6, do: 'stop' }], { release: true });
    r12Platform(b);
  },
};

// A 100% run: the main path with every secret detour in place of the rooms it replaces.
export const FULL_ORDER_100 = (() => {
  const out = [];
  for (const id of FULL_ORDER) {
    const s = Object.values(SECRET_ROUTES).find(r => r.replaces[0] === id);
    if (s) out.push(s.id);
    else if (!Object.values(SECRET_ROUTES).some(r => r.replaces.includes(id))) out.push(id);
  }
  return out;
})();

// The fastest full run the bot knows: every relic, with the Anvil Hall shortcut (the early rocket
// from the Forgotten Mortar opens it) in place of the Ash Vault, Kiln Chimney and Slag Sluice
// upper route.
export const FULL_ORDER_SHORTCUT = (() => {
  const out = [];
  for (const id of FULL_ORDER_100) {
    if (id === 'r09') out.push('k1');
    else if (!SHORTCUT_ROUTES.k1.replaces.includes(id)) out.push(id);
  }
  return out;
})();

// Media only (not part of any run): the failure loop in the first room. Fall into the spike pit
// (one heart, back to safe ground), walk into the crawler twice (a heart each, knockback and
// i-frames in between), die, respawn at the room entry with full hearts, then play the room.
export const DEMO_ROUTES = {
  d1: {
    id: 'd1', from: 'r01', next: 'r02',
    run(b) {
      b.go(7.6, { release: false }).jump(14);
      b.land().hold('right').until(() => b.run.fade, 240, 'spikes');
      b.stop();
      b.until(() => !b.run.fade && b.ground, 240, 'back on safe ground'); b.wait(60);
      b.leap('right', [], { pogo: false, spikes: false }); b.hold('right'); b.until(() => b.run.hp < 2, 600, 'crawler hit'); b.stop();
      b.until(() => !b.run.fade && b.ground, 240, 'land'); b.wait(150);
      b.hold('right'); b.until(() => b.run.fade && b.run.fade.kind === 'death', 900, 'death'); b.stop();
      b.until(() => !b.run.fade, 240, 'respawn'); b.wait(60);
      ROUTES.r01.run(b);
    },
  },
};
