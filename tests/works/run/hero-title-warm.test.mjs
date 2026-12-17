// R-ANIM-10: hero sheets must be ready before the first player input can reach them, and A1's
// live backdrop (lamp beam + jaw halves) must not bake a canvas on its first draw. The title
// screen warms the hero sheets over short timer slices without waiting for requestIdleCallback
// (which under load left them cold for seconds), and A1 bakes its static backdrop canvases when
// the room module loads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { worksSim, works } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import * as warm from '../../../js/works/run/run-warm.js';
import { SCENES, sceneFrame } from '../../../js/works/view/look.js';

test('R-ANIM-10: the title screen warms the hero sheets in short timer slices without idle callbacks', () => {
  assert.equal(typeof warm.warmHeroOnTitle, 'function', 'title hero warm exists');
  assert.equal(warm.heroSheetsWarmed(), false, 'hero sheets start cold in a fresh page');
  assert.equal(actors.sheetWarmed('hero'), false);
  assert.equal(actors.sheetWarmed('hero-armed'), false);
  const timers = [];
  const prevTimeout = globalThis.setTimeout;
  const prevIdle = globalThis.requestIdleCallback;
  let idleCalls = 0;
  globalThis.requestIdleCallback = () => { idleCalls++; return 0; };
  globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    warm.warmHeroOnTitle();
    assert.equal(idleCalls, 0, 'title warm does not wait for requestIdleCallback');
    assert.equal(timers.length, 1, 'title warm schedules a timer slice');
    assert.ok(timers[0].ms <= 16, `title warm uses a short timer (got ${timers[0].ms} ms)`);
    let passes = 0;
    while (!warm.heroSheetsWarmed() && passes < 400) {
      const t = timers.shift();
      assert.ok(t, `title warm timer missing after ${passes} passes`);
      t.fn();
      passes++;
    }
    assert.equal(warm.heroSheetsWarmed(), true, `title warm baked both hero sheets in ${passes} timer slices`);
    assert.equal(actors.sheetWarmed('hero'), true);
    assert.equal(actors.sheetWarmed('hero-armed'), true);
    assert.equal(actors.sheetWarmed('scrivener'), false, 'title warm leaves the heavy cast to the boot idle queue');
    const before = timers.length;
    warm.warmHeroOnTitle();
    assert.equal(timers.length, before, 'an already-warm title schedules no more slices');
    assert.equal(warm.warmHeroSheetsSync(), false, 'sync fallback is a no-op once warm');
  } finally {
    globalThis.setTimeout = prevTimeout;
    if (prevIdle === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prevIdle;
  }
});

// R-DEVX-16 / R-PLAY-8: the helpers above are only useful if js/main.js actually calls them. The
// browser entry cannot be imported in Node, so guard its wiring at the source: the title opener
// must schedule warmHeroOnTitle(), and every Works entry path (menu, Show Me, direct boot URLs,
// JUMP.works.start) must finish warmHeroSheetsSync() before play.
test('R-DEVX-16 / R-PLAY-8: js/main.js wires the title hero warm and every Works boot warm', () => {
  const src = readFileSync(new URL('../../../js/main.js', import.meta.url), 'utf8');
  assert.match(src, /import\s*\{[^}]*\bwarmHeroOnTitle\b[^}]*\bwarmHeroSheetsSync\b[^}]*\}\s*from\s*['"]\.\/works\/run\/run-warm\.js['"]/,
    'main.js imports warmHeroOnTitle and warmHeroSheetsSync');
  const lines = src.split('\n');
  const titleAt = lines.findIndex(l => /^function openWorksTitle\(\)\s*\{/.test(l));
  assert.ok(titleAt >= 0, 'openWorksTitle exists');
  const titleEnd = lines.findIndex((l, i) => i > titleAt && /^\}/.test(l));
  assert.ok(titleEnd > titleAt, 'openWorksTitle has a body');
  const titleBody = lines.slice(titleAt, titleEnd + 1).join('\n');
  assert.match(titleBody, /\bwarmHeroOnTitle\(\)\s*;/, 'openWorksTitle() calls warmHeroOnTitle()');

  const branch = (startMarker, endMarker) => {
    const a = src.indexOf(startMarker);
    assert.ok(a >= 0, `main.js names ${startMarker}`);
    const b = endMarker ? src.indexOf(endMarker, a + startMarker.length) : src.length;
    assert.ok(b > a, `main.js block ${startMarker} ends`);
    const body = src.slice(a, b);
    assert.match(body, /\bwarmHeroSheetsSync\(\)\s*;/, `${startMarker} calls warmHeroSheetsSync()`);
    return body;
  };
  // Menu actions: the sync warm runs after leaveTraining() and before startWorks().
  for (const marker of ["worksContinue: () =>", "worksNew: () =>", "mapPlay: (map, mode = 'continue') =>"]) {
    const body = branch(marker, '\n');
    assert.ok(body.indexOf('warmHeroSheetsSync()') < body.indexOf('startWorks('), `${marker} warms before startWorks`);
  }
  const showMe = branch("showMe: target =>", "trialNew:");
  assert.ok(showMe.indexOf('warmHeroSheetsSync()') < showMe.indexOf('startWorks('), 'showMe warms before startWorks');
  branch("['new', 'continue'].includes(params.get('works'))", "} else if (params.has('bestiary'))");
  branch("params.has('bestiary')", "} else if (params.has('foelab'))");
  branch("params.has('foelab')", "} else if (params.has('playtest'))");
  branch("params.has('playtest')", "} else toTitle();");
  const start = branch("start: (mode = 'new', opts = {}) =>", '\n');
  assert.ok(start.indexOf('warmHeroSheetsSync()') < start.indexOf('startWorks('), 'JUMP.works.start warms before startWorks');
});

test('R-ANIM-10: A1 live backdrop draw allocates no canvas (beam and jaws pre-baked at load)', () => {
  const s = worksSim('A1');
  try {
    s.world.works.cradleTime = 0; // first frame: lamps not yet lit
    const f = sceneFrame(s.world, { x: 16, y: 16 });
    const st = SCENES.A1.bake(f);
    const deep = () => new Proxy(function () {}, {
      get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()),
      apply: () => deep(), set: () => true,
    });
    const g = new Proxy(deep(), { get: (t, k) => (k === 'drawImage' ? () => {} : t[k]), set: () => true });
    const real = globalThis.document.createElement;
    let created = 0;
    globalThis.document.createElement = function (tag, ...rest) {
      if (String(tag).toLowerCase() === 'canvas') created++;
      return real.call(this, tag, ...rest);
    };
    try {
      SCENES.A1.back(g, f, st); // first Works frame: warms lazy state plates, lamps still dark
      created = 0;
      s.world.works.cradleTime = 4; // the first live run: lamps lit, the old code baked the beam here
      SCENES.A1.back(g, f, st);
      assert.equal(created, 0, `A1 back draw created ${created} canvas(es) during the first live run`);
    } finally { globalThis.document.createElement = real; }
  } finally { works.leaveWorks(s.world); }
});
