// Reduce Flashes covers every boss telegraph/blink and flashing effect (ANIM-5). The test
// enumerates every Works boss and renders its telegraph/opening through the real look path at
// several times: with reduceFlashes on the frame must be steady; with it off the same times must
// actually strobe (so the check cannot pass vacuously).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { blinkOn, flicker } from '../../../js/core/flash.js';
import { drawLookBoss, worksLook } from '../../../js/works/view/look.js';
import { initActors } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/index.js';
import { renderBoss, BOSS } from '../../../js/chapter/boss.js';
import { enemyKindDef } from '../../../js/entities/enemy.js';
import { ART } from '../../../js/core/art.js';
import '../../../js/chapter/enemies.js';

function recordingCtx(log) {
  const base = { fillStyle: '', strokeStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false, lineWidth: 1 };
  const deep = () => new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : deep()),
    apply: () => deep(), set: () => true,
  });
  const norm = a => a.map(v => (v && typeof v === 'object' ? (Number.isFinite(v.width) && Number.isFinite(v.height) ? `cv:${v.width}x${v.height}` : 'obj') : v));
  return new Proxy(function () {}, {
    get: (t, p) => {
      if (p in base) return base[p];
      if (p === 'fillRect') return (...a) => log.push(['fillRect', base.fillStyle, ...norm(a)]);
      if (p === 'strokeRect') return (...a) => log.push(['strokeRect', base.strokeStyle, ...norm(a)]);
      if (p === 'drawImage') return (...a) => log.push(['drawImage', ...norm(a)]);
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (p === 'measureText') return () => ({ width: 0 });
      if (p === 'createImageData' || p === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, (w ?? x) * (h ?? y)) * 4), width: w ?? x, height: h ?? y });
      if (p === Symbol.toPrimitive) return () => 0;
      return deep();
    },
    set: (t, p, v) => { base[p] = v; return true; },
    apply: () => deep(),
  });
}

const BOSSES = [
  {
    room: 'B6', name: 'counterweight',
    setup(st) { st.state = 'rivet_tele'; st.t = 0.2; st.phase = 1; st.flash = 0; st.open = false; st.target = null; },
  },
  {
    room: 'C8', name: 'registrar',
    setup(st) { st.state = 'rest'; st.t = 0.2; st.phase = 1; st.open = true; st.windowDmg = 0; st.flash = 0; st.mark = null; },
  },
  {
    room: 'C9', name: 'clerk',
    setup(st) { st.state = 'rest'; st.t = 0.2; st.phase = 1; st.open = true; st.windowDmg = 0; st.flash = 0; st.mark = null; },
  },
  {
    room: 'A13', name: 'weighmaster',
    setup(st) {
      st.state = 'tithe_tele'; st.t = 0.2; st.phase = 1; st.open = false; st.flash = 0;
      st.face = 1; st.mark = { x: st.bx + 48, back: false }; st.waves = []; st.shock = 0;
    },
  },
  {
    room: 'B13', name: 'matron',
    setup(st) {
      st.state = 'thread_tele'; st.t = 0.7; st.phase = 1; st.open = false; st.flash = 0; st.lance = 0;
      st.aim = { x: st.bx + st.face * 38 + 60, y: st.A.floorY - 62 }; st.seams = [];
    },
  },
  {
    room: 'C13', name: 'abbess',
    setup(st) {
      st.state = 'halo_tele'; st.t = 0.2; st.phase = 1; st.saw = null; st.open = false; st.flash = 0;
      st.censer = 0; st.chimes = 0;
    },
  },
  {
    room: 'B15', name: 'scrivener',
    setup(st) {
      st.state = 'cast'; st.t = 0.2; st.phase = 1; st.echo = null; st.open = false; st.flash = 0; st.blotT = undefined;
      st.rec = { pts: [{ x: 120, y: st.A.floorY - 20 }], t: 0 };
    },
  },
];

test('Reduce Flashes helpers hold blinks on and flickers on frame 0 (ANIM-5)', () => {
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceFlashes = true;
    for (const t of [0, 0.01, 0.02, 0.03, 0.05, 0.07, 0.11, 1.37]) {
      for (const hz of [2, 4, 6, 8, 10, 12, 14, 16, 20, 30]) {
        assert.equal(blinkOn(t, hz), true, `blinkOn(${t}, ${hz}) steady on`);
        assert.equal(flicker(t, hz), 0, `flicker(${t}, ${hz}) steady frame 0`);
      }
    }
    ENV_OPTS.reduceFlashes = false;
    const onOff = [0, 0.15, 0.35];
    assert.ok(onOff.some((t, i, a) => i > 0 && blinkOn(t, 10) !== blinkOn(a[i - 1], 10)), 'blinkOn still blinks normally');
    assert.ok(onOff.some((t, i, a) => i > 0 && flicker(t, 10) !== flicker(a[i - 1], 10)), 'flicker still flickers normally');
  } finally { Object.assign(ENV_OPTS, prev); }
});

test('every Works boss render is steady with Reduce Flashes and strobes without it (ANIM-5)', () => {
  initActors();
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceMotion = true; // keep non-flash ambient motion steady so only flashes differ
    const times = [0.01, 0.05, 0.09, 0.13, 0.27, 0.5];
    const rendered = [];
    for (const c of BOSSES) {
      const s = worksSim(c.room);
      try {
        const run = s.world.works;
        assert.equal(run.boss && run.boss.name, c.name, `${c.room} holds ${c.name}`);
        const st = run.boss.st;
        worksLook(s.world, { x: 0, y: 0 });
        c.setup(st);
        const drawAt = t => {
          const log = [];
          s.world.t = t;
          assert.equal(drawLookBoss(recordingCtx(log), s.world, run.boss), true, `${c.name} draws`);
          return JSON.stringify(log);
        };
        ENV_OPTS.reduceFlashes = true;
        const calmFrames = times.map(drawAt);
        for (let i = 1; i < calmFrames.length; i++) {
          assert.equal(calmFrames[i], calmFrames[0], `${c.name}: Reduce Flashes holds the telegraph steady across time`);
        }
        ENV_OPTS.reduceFlashes = false;
        const litFrames = times.map(drawAt);
        assert.ok(new Set(litFrames).size > 1, `${c.name}: without Reduce Flashes the telegraph strobes across time`);
        rendered.push(c.name);
      } finally { works.leaveWorks(s.world); }
    }
    assert.equal(rendered.length, BOSSES.length);
  } finally { Object.assign(ENV_OPTS, prev); }
});

test('the Examiner (chapter boss) honours Reduce Flashes on its telegraph and core (ANIM-5)', () => {
  const prev = { ...ENV_OPTS };
  try {
    ENV_OPTS.reduceMotion = true;
    const B = {
      active: true, defeated: false, phase: 3, state: 'p3_tele', t: 0, flash: 0,
      free: { x: 100, y: 100 }, dive: { x: 1, y: 0 }, head: { x: 100, y: 100 }, hands: [], runes: [],
      open: false, floorY: 200, slamX: 0, phase: 3,
    };
    const drawAt = bt => {
      const log = [];
      B.t = bt;
      renderBoss(recordingCtx(log), { t: 0 }, B);
      return JSON.stringify(log);
    };
    ENV_OPTS.reduceFlashes = true;
    const calm = [0.01, 0.05, 0.09, 0.13, 0.27].map(drawAt);
    for (let i = 1; i < calm.length; i++) assert.equal(calm[i], calm[0], 'Examiner telegraph/core steady with Reduce Flashes');
    ENV_OPTS.reduceFlashes = false;
    assert.ok(new Set([0.01, 0.05, 0.09, 0.13, 0.27].map(drawAt)).size > 1, 'Examiner telegraph/core strobes normally');
  } finally { Object.assign(ENV_OPTS, prev); }
});

test('the chapter charger wind-up flicker honours Reduce Flashes (ANIM-5)', () => {
  const prev = { ...ENV_OPTS };
  try {
    const def = enemyKindDef('charger');
    const frames = ART.en_charger;
    const seen = (flashes, stateT) => {
      let img = null;
      const g = new Proxy({}, { get: (t, p) => p === 'drawImage' ? (i => { img = i; }) : p in t ? t[p] : () => {}, set: (t, p, v) => { t[p] = v; return true; } });
      ENV_OPTS.reduceFlashes = flashes;
      def.render(g, { x: 0, y: 0, w: 16, h: 12, state: 'windup', stateT, animT: 3.7, hurtT: 0, dir: 1 });
      return frames.indexOf(img);
    };
    const countdowns = [0.55, 0.47, 0.35, 0.25];
    for (const stateT of countdowns) assert.equal(seen(true, stateT), 2, 'steady wind-up frame with Reduce Flashes');
    assert.ok(new Set(countdowns.map(s => seen(false, s))).size > 1, 'charger wind-up still flickers normally');
  } finally { Object.assign(ENV_OPTS, prev); }
});
