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
import { scanJs } from '../../support/js-scan.mjs';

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

// R-DEVX-16 / R-PLAY-8 / R-ANIM-15 / R-DEVX-20: the helpers above are only useful if js/main.js
// actually calls them. The browser entry cannot be imported in Node, so guard its wiring at the
// source: the title opener must schedule warmHeroOnTitle(), and every Works entry path (menu,
// Show Me, direct boot URLs, JUMP.works.start) must finish warmHeroSheetsSync() before play.
// Comments and string literals are stripped with the shared JS scanner first, so a commented-out
// call such as `// warmHeroOnTitle();` does not satisfy the guard.
function mainWiringProblems(source) {
  const { code, noComments } = scanJs(source);
  const problems = [];
  const want = (ok, msg) => { if (!ok) problems.push(msg); return ok; };
  want(/import\s*\{[^}]*\bwarmHeroOnTitle\b[^}]*\bwarmHeroSheetsSync\b[^}]*\}\s*from\s*['"]\.\/works\/run\/run-warm\.js['"]/.test(noComments),
    'main.js imports warmHeroOnTitle and warmHeroSheetsSync');
  const crLines = code.split('\n');
  const ncLines = noComments.split('\n');
  const titleAt = ncLines.findIndex(l => /^function openWorksTitle\(\)\s*\{/.test(l));
  if (!want(titleAt >= 0, 'openWorksTitle exists')) return problems;
  const titleEnd = ncLines.findIndex((l, i) => i > titleAt && /^\}/.test(l));
  if (!want(titleEnd > titleAt, 'openWorksTitle has a body')) return problems;
  const titleBody = crLines.slice(titleAt, titleEnd + 1).join('\n');
  want(/\bwarmHeroOnTitle\(\)\s*;/.test(titleBody), 'openWorksTitle() calls warmHeroOnTitle()');

  const branch = (startMarker, endMarker) => {
    const a = noComments.indexOf(startMarker);
    if (!want(a >= 0, `main.js names ${startMarker}`)) return '';
    const b = endMarker ? noComments.indexOf(endMarker, a + startMarker.length) : noComments.length;
    if (!want(b > a, `main.js block ${startMarker} ends`)) return '';
    const body = code.slice(a, b);
    want(/\bwarmHeroSheetsSync\(\)\s*;/.test(body), `${startMarker} calls warmHeroSheetsSync()`);
    return body;
  };
  const warmsBeforeStart = (body, label) => {
    const warmAt = body.search(/\bwarmHeroSheetsSync\s*\(/);
    const startAt = body.indexOf('startWorks(');
    want(warmAt >= 0 && startAt > warmAt, `${label} warms before startWorks`);
  };
  // Menu actions: the sync warm runs after leaveTraining() and before startWorks().
  for (const marker of ["worksContinue: () =>", "worksNew: () =>", "mapPlay: (map, mode = 'continue') =>"]) {
    warmsBeforeStart(branch(marker, '\n'), marker);
  }
  warmsBeforeStart(branch("showMe: target =>", "trialNew:"), 'showMe');
  branch("['new', 'continue'].includes(params.get('works'))", "} else if (params.has('bestiary'))");
  branch("params.has('bestiary')", "} else if (params.has('foelab'))");
  branch("params.has('foelab')", "} else if (params.has('playtest'))");
  branch("params.has('playtest')", "} else toTitle();");
  warmsBeforeStart(branch("start: (mode = 'new', opts = {}) =>", '\n'), 'JUMP.works.start');
  return problems;
}

test('R-DEVX-16 / R-PLAY-8: js/main.js wires the title hero warm and every Works boot warm', () => {
  const src = readFileSync(new URL('../../../js/main.js', import.meta.url), 'utf8');
  assert.deepEqual(mainWiringProblems(src), []);
});

test('R-ANIM-15 / R-DEVX-20: commented-out (or quoted) wiring calls do not satisfy the guard', () => {
  const src = readFileSync(new URL('../../../js/main.js', import.meta.url), 'utf8');
  const plant = (find, replace) => {
    assert.ok(src.includes(find), `js/main.js contains ${find}`);
    return src.replace(find, replace);
  };
  const cases = [
    ['line-commented title warm', plant('  warmHeroOnTitle();', '  // disabled for now: warmHeroOnTitle();'), 'openWorksTitle() calls warmHeroOnTitle()'],
    ['block-commented title warm', plant('  warmHeroOnTitle();', '  /* disabled for now: warmHeroOnTitle(); */'), 'openWorksTitle() calls warmHeroOnTitle()'],
    ['quoted title warm', plant('  warmHeroOnTitle();', "  const disabled = 'warmHeroOnTitle();';"), 'openWorksTitle() calls warmHeroOnTitle()'],
    ['commented Continue warm', plant('worksContinue: () => { leaveTraining(); warmHeroSheetsSync(); startWorks(world, \'continue\'); }',
      'worksContinue: () => { leaveTraining(); /* warmHeroSheetsSync(); */ startWorks(world, \'continue\'); }'), 'worksContinue: () => calls warmHeroSheetsSync()'],
    ['commented direct-URL warm', plant('  warmHeroSheetsSync(); // R-ANIM-10: hero run/jump/slash ready before the first live input',
      '  // disabled: warmHeroSheetsSync(); // R-ANIM-10: hero run/jump/slash ready before the first live input'), 'warmHeroSheetsSync()'],
    ['commented JUMP.works.start warm', plant("start: (mode = 'new', opts = {}) => { menu.open = false; menu.home = false; warmHeroSheetsSync(); return startWorks(world, mode, opts); }",
      "start: (mode = 'new', opts = {}) => { menu.open = false; menu.home = false; /* warmHeroSheetsSync(); */ return startWorks(world, mode, opts); }"), 'JUMP.works.start'],
  ];
  for (const [label, planted, expected] of cases) {
    const problems = mainWiringProblems(planted);
    assert.ok(problems.length > 0, `${label}: guard must fail`);
    assert.ok(problems.some(p => p.includes(expected)), `${label}: expected a problem naming ${expected}, got ${JSON.stringify(problems)}`);
  }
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
