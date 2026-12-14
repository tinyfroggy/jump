// The Unending Works: the A1 wake cradle clock (world.works.cradleTime, js/works/run.js).
// Seconds of active play for a fresh run's cradle release: 0 at a fresh A1 start, frozen
// through the awakening scene (and any hold), advancing only in active gameplay to the
// settled value 4. Loading, a room change, death / respawn, re-entry and any dev placement outside A1 are settled.
// Timing only: never persisted, and the save format is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, saveMod } from '../../support/works-kit.mjs';
import { makeSim, TILE, STEP } from '../../support/harness.mjs';
import { setPlayRouter } from '../../../js/core/audio.js';

const SETTLED = 4;
const near = (v, target, eps = 0.02) => Math.abs(v - target) < eps;

test('cradle: a fresh A1 game starts at 0, the awakening scene freezes it, active play advances it to 4 and no further', () => {
  const s = makeSim('flat');
  const run = works.startWorks(s.world, 'new');
  s.run = run;
  assert.equal(run.roomId, 'A1');
  assert.equal(run.cradleTime, 0);
  assert.equal(run.ui && run.ui.kind, 'scene');
  assert.equal(run.ui.id, 'awakening');
  s.step(240); // 2 s of scene: the clock must not move
  assert.equal(run.cradleTime, 0, 'frozen through the awakening UI');
  assert.ok(run.ui, 'still in the scene');
  s.input.tap('back'); s.step(1);
  assert.equal(run.ui, null, 'scene skipped');
  assert.equal(run.cradleTime, 0);
  s.step(120);
  assert.ok(near(run.cradleTime, 120 * STEP), `advances with active play (${run.cradleTime})`);
  s.step(120 * 5);
  assert.equal(run.cradleTime, SETTLED, 'settles at 4');
  s.step(120);
  assert.equal(run.cradleTime, SETTLED, 'never past 4');
});

test('cradle: fresh skipScene runs start at 0 in A1 (including test-kit placements); hitstop freezes it', () => {
  const a = worksSim(null); // straight startWorks (skipScene), no dev placement, in A1
  assert.equal(a.run.roomId, 'A1');
  assert.equal(a.run.ui, null);
  assert.equal(a.run.cradleTime, 0, 'skipScene does not settle a fresh run');
  a.step(60);
  assert.ok(near(a.run.cradleTime, 60 * STEP), `advances (${a.run.cradleTime})`);

  assert.equal(worksSim('A1').run.cradleTime, 0, 'a fresh worksSim in A1 starts at 0');
  assert.equal(worksSim('ZF').run.cradleTime, SETTLED, 'a fresh dev placement outside A1 settles immediately');
  const c = worksSim('A1');
  c.world.hitstop = 0.5;
  c.step(30);
  assert.equal(c.run.cradleTime, 0, 'frozen during hitstop (no active play)');
  c.step(90); // the rest of the hitstop (0.25 s), then 0.5 s of active steps
  assert.ok(near(c.run.cradleTime, 0.5), `resumes after hitstop (${c.run.cradleTime})`);
});

test('cradle: the release click plays once, crossing 0.65 s; a fresh non-A1 placement is settled and silent', () => {
  const seen = [];
  setPlayRouter((name, opts) => { seen.push([name, opts]); return true; });
  try {
    const s = worksSim('A1');
    assert.equal(s.run.cradleTime, 0);
    s.step(240); // crosses 0.65 s
    assert.ok(s.run.cradleTime > 0.65);
    s.step(240); s.step(120);
    assert.equal(s.run.cradleTime, SETTLED);

    const f = worksSim('ZF');
    assert.equal(f.run.cradleTime, SETTLED, 'fresh dev placement outside A1 settles immediately');
    f.step(240);
    assert.equal(f.run.cradleTime, SETTLED);
  } finally {
    setPlayRouter(null);
  }
  const clicks = seen.filter(([name, opts]) => name === 'dry' && opts && opts.ev === 'cradle');
  assert.equal(clicks.length, 1, 'one click for the fresh A1 release; none for a fresh non-A1 placement');
});

test('cradle: crossing a door settles it, and a later re-entry stays settled', () => {
  const s = worksSim('A1');
  assert.equal(s.run.cradleTime, 0);
  const d = works.parseRoom('A1').links.A2;
  assert.ok(d && d.side === 'R', 'A1 east door');
  s.step(12); // played a little, well short of settled
  assert.ok(s.run.cradleTime > 0 && s.run.cradleTime < SETTLED);
  s.place((d.wall - 1) * TILE + TILE / 2, (d.b + 1) * TILE);
  s.input.hold('right');
  const n = s.until(x => x.run.roomId !== 'A1', 240);
  s.input.release('right');
  assert.ok(n >= 0, 'crossed into A2');
  assert.equal(s.run.roomId, 'A2');
  assert.equal(s.run.cradleTime, SETTLED, 'a room change settles the cradle');

  const r = worksSim('A1');
  r.step(120);
  assert.ok(r.run.cradleTime > 0 && r.run.cradleTime < SETTLED);
  works.devEnterRoom(r.world, 'A2');
  assert.equal(r.run.cradleTime, SETTLED, 'a later placement settles it');
  works.devEnterRoom(r.world, 'A1');
  assert.equal(r.run.cradleTime, SETTLED, 're-entering A1 does not replay the release');
});

test('cradle: death/respawn and a hazard return settle it', () => {
  const s = worksSim('A1');
  s.step(120);
  assert.ok(s.run.cradleTime > 0 && s.run.cradleTime < SETTLED, `mid-release (${s.run.cradleTime})`);
  s.run.hp = 1;
  const c = s.center();
  s.world.damagePlayer(1, c.x - 4, c.y, 'test');
  assert.equal(s.run.fade && s.run.fade.kind, 'death');
  s.idle(); s.step(1);
  assert.equal(s.run.cradleTime, SETTLED, 'settled after respawn at the rest');

  // A1 has no hazards, so simulate a mid-release clock on the hazard fixture. A pit fall is a
  // hazard return (spikes now just bite where you stand), so it settles the cradle like a respawn.
  const h = worksSim('ZH');
  assert.equal(h.run.cradleTime, SETTLED, 'a fresh non-A1 placement starts settled');
  h.at(39);
  h.run.cradleTime = 1; // mid-release
  assert.ok(h.run.cradleTime > 0 && h.run.cradleTime < SETTLED);
  h.input.hold('right');
  h.until(x => x.run.fade, 600);
  h.input.release('right');
  assert.equal(h.run.fade && h.run.fade.kind, 'hazard');
  assert.equal(h.run.hp, 2, 'the pit fall cost a heart');
  h.idle(); h.step(1);
  assert.equal(h.run.cradleTime, SETTLED, 'settled after the hazard return');
  assert.equal(h.run.deaths, 0);
});

test('cradle: never persisted (save format unchanged); loading a save settles at 4', () => {
  const s = worksSim('A1');
  s.step(120); // mid-release: settling must come from the load, not the saved value
  assert.ok(s.run.cradleTime > 0 && s.run.cradleTime < SETTLED);
  works.leaveWorks(s.world);
  const rawText = globalThis.localStorage.getItem(saveMod.SAVE_KEY);
  assert.ok(rawText && !rawText.includes('cradle'), 'no cradle field in the save');
  assert.deepEqual(Object.keys(JSON.parse(rawText)).sort(),
    // bestTime comes from the separate-maps work (best finishing time per map), not the cradle.
    ['bestTime', 'complete', 'deaths', 'equipped', 'flags', 'guns', 'hits', 'hook', 'modules', 'rest', 'rests', 'seenExits', 'shieldUsed', 'taken', 'time', 'v', 'visited'],
    'save keys unchanged');

  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  t.run = run;
  assert.equal(run.roomId, 'A1');
  assert.equal(run.cradleTime, SETTLED, 'a loaded run in A1 is settled, not replayed');
  t.step(120);
  assert.equal(run.cradleTime, SETTLED);
});
