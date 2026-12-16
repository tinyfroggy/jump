// R-ART-ACTORS-11: hitboxes.js must resolve every built-in kind without relying on the Works
// actor modules having been imported for side-effect registration. This file deliberately imports
// only hitboxes.js (and the pure env module) — importing tests/support/works-kit.mjs first would
// load the Works actors and hide the bug.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hurtBoxes, attackBoxes, sheetHurtBoxes } from '../../../js/entities/hitboxes.js';
import { ENV_OPTS } from '../../../js/env/env.js';

const place = (rects, ax, ay, ox, oy, flip = false) => rects.map(r => {
  const x0 = r.x - ox, x1 = r.x + r.w - ox, y0 = r.y - oy, y1 = r.y + r.h - oy;
  return { x: flip ? ax - x1 : ax + x0, y: ay + y0, w: x1 - x0, h: y1 - y0 };
});
const finite = boxes => Array.isArray(boxes) && boxes.every(b => [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0);

test('hitboxes resolve every built-in foe and boss kind before any Works actor module is imported (R-ART-ACTORS-11)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    const foeStates = {
      wk_salvager: 'chase', wk_tracker: 'idle', wk_choir: 'idle', wk_carrier: 'idle', wk_piston: 'idle',
      wk_revenant: 'idle', wk_hanged: 'idle', wk_flayer: 'idle', wk_crier: 'all', wk_cantor: 'watch',
      wk_censer: 'watch', wk_mimic: 'sealed', wk_veil: 'watch', wk_hound: 'idle', wk_spindle: 'watch',
      wk_reaver: 'watch', wk_moth: 'watch', wk_kiln: 'watch', wk_lantern: 'watch', wk_oculist: 'hover',
      wk_crucible: 'patrol', wk_pallbearer: 'rest', wk_eye: 'pose',
    };
    const foes = Object.keys(foeStates);
    for (const reduce of [false, true]) {
      ENV_OPTS.reduceMotion = reduce;
      ENV_OPTS.reduceFlashes = reduce;
      for (const kind of foes) {
        const e = {
          kind, x: 100, y: 80, w: 16, h: 24, dir: 1, state: foeStates[kind], t: 0, stateT: 0, animT: 0, hurtT: 0, stunT: 0,
          grounded: true, vx: 0, vy: 0, smT: 0, fireT: NaN, recoilT: 0, blinkT: 0, windT: 0, slashT: 0,
          cleaveT: 0, upperT: 0, waveT: 0, slamT: 0, bashT: 0, plungeLandT: 0, cut: 'cleave', after: 'slash',
          bank: 0, impact: false, pb: { state: 'rest', t: 0 }, homeX: 100, homeY: 80,
        };
        const hb = hurtBoxes(e, { t: 1, player: null });
        assert.ok(finite(hb) && hb.length > 0, `${kind} rm=${reduce}: hurtboxes resolve without actor imports`);
        const ab = attackBoxes(e, { t: 1, player: null });
        assert.ok(Array.isArray(ab), `${kind} rm=${reduce}: attackBoxes resolves`);
      }
    }
    const A = { floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
    const bosses = [
      ['cw_body', { A, bx: 100, by: 100, hot: false, phase: 1, state: 'rest', t: 0, cx: 100, cy: 80 }],
      ['cw_weight', { A, bx: 100, by: 100, hot: false, phase: 1, state: 'rest', t: 0, cx: 100, cy: 80 }],
      ['ab_body', { A, bx: 100, floorY: 160, face: 1, phase: 1, state: 'hover', t: 0, cx: 100, cy: 80 }],
      ['mt_body', { A, bx: 100, floorY: 160, face: 1, phase: 1, state: 'idle', t: 0, cx: 100, cy: 80 }],
      ['wm_body', { A, bx: 100, floorY: 160, face: 1, phase: 1, state: 'idle', t: 0, cx: 100, cy: 80 }],
      ['sc_body', { A, bx: 100, floorY: 160, face: 1, phase: 1, state: 'read', t: 0, cx: 100, cy: 80 }],
      ['sc_head', { A, bx: 100, floorY: 160, face: 1, phase: 1, state: 'read', t: 0, cx: 100, cy: 80 }],
      ['reg_core', { A, cx: 100, cy: 80, name: 'registrar', phase: 1, state: 'rest', active: true, t: 0, open: false, levels: [] }],
      ['reg_core', { A, cx: 100, cy: 80, name: 'clerk', phase: 2, state: 'rest', active: true, t: 0, open: false, levels: [] }],
    ];
    for (const [kind, boss] of bosses) {
      const e = { kind, x: 90, y: 70, w: 24, h: 24, dir: 1, boss };
      const hb = hurtBoxes(e, { player: null, t: 0 });
      assert.ok(finite(hb) && hb.length > 0, `${kind}${boss.name ? ' (' + boss.name + ')' : ''}: hurtboxes resolve without actor imports`);
    }
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('tracker hit-flash hurtboxes use the drawn hit silhouette before any Works actor import (R-ART-ACTORS-11)', () => {
  for (const hurtT of [0.16, 0.2]) {
    const e = { kind: 'wk_tracker', x: 100, y: 80, w: 24, h: 32, dir: 1, animT: 0.2, hurtT, stunT: 0,
      grabbed: false, state: 'idle', grounded: true, homeX: 100, homeY: 80 };
    const got = hurtBoxes(e, { player: null, t: 1 });
    const expected = place(sheetHurtBoxes('wk_tracker', 'hit', 0), Math.round(e.x + e.w / 2), Math.round(e.y + e.h / 2), 24, 22, false);
    assert.deepEqual(got, expected, `hurtT=${hurtT}: hitboxes use the hit silhouette`);
  }
});
