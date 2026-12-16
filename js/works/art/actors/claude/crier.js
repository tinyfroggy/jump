// THE CRIER (w, wk_crier; js/works/foes/extra.js: 16x26, anchored, shouts a fan of three slow
// deflectable shots). Drawn by Claude (MV-04) as the Voice in the Conduit (an NPC); the user kept the
// drawing as a new enemy when the Astra cast became the default. The face behind the glass, the
// hands pressed flat. Its mouth works faster and the pipe shakes during the 0.6 s telegraph; a hurt
// flash whitens it.
import { registerActorPose } from '../../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../../actors.js';
import { P, paintPad, put, flashed, ink, milk, box } from '../kit.js';
import { loopFrame } from '../../../../core/frames.js';
import { EXTRA } from '../../../foes/extra-tuning.js';
import { ENV_OPTS } from '../../../../env/env.js';
import { posTime } from '../pose-clock.js';

// --- the Voice in the Conduit ---------------------------------------------------------------------
// The glass is translucent (the niche shows through it); what is inside is not, and it is cold: a
// drowned pallor, no warm accent anywhere.
const GLASS = 'rgba(132,146,161,0.30)', MURK = 'rgba(38,42,63,0.78)', SHEEN = 'rgba(185,194,196,0.6)';
const COLD = { a: '#c9b9ae', w: '#e6ddcc', p: '#9c8a8c', v: '#5c4a5a', d: '#34203a' }; // drowned flesh
// o: { m: 0..3 the mouth, h: 0..1 hands slid, bub: 0..5 bubble height }
function conduit(o) {
  return paintPad(26, 34, { left: 1, right: 1, top: 1 }, b => {
    b.rect(4, 4, 18, 26, MURK);
    // hands pressed flat against the glass, palms out, the pads whitened where they touch;
    // deeper ones dimmer behind
    // spread fingers with the dark between them, so they read as hands and not mittens
    const hand = (x, y, c0, c1, c2, flip) => {
      const X = i => flip ? x + 6 - i : x + i;
      for (let i = 0; i < 5; i++) for (let j = 4; j < 8; j++) b.set(X(i + 1), y + j, i === 0 || i === 4 || j === 7 ? c0 : c1);
      [[0, 1], [2, 0], [4, 0], [6, 2]].forEach(([i, top]) => { b.rect(X(i), y + top, 1, 4 - top + 1, c0).set(X(i), y + top, c1); });
      b.set(X(0), y + 6, c0).set(X(-1), y + 5, c0); // the thumb
      b.rect(Math.min(X(2), X(4)), y + 8, 3, 2, c2); // the wrist going back into the dark
    };
    const hs = o.h;
    hand(6, 20, COLD.v, COLD.p, COLD.d, false); // deep
    hand(14, 4, COLD.v, COLD.p, COLD.d, true);
    hand(5, 6 + hs, COLD.p, COLD.a, COLD.v, false);
    hand(14, 18 - hs, COLD.a, COLD.w, COLD.p, true);
    // the face, close to the glass, eyes shut, the mouth still going
    const fx = 12, fy = 15;
    b.oval(fx, fy, 3.5, 4.5, COLD.p);
    b.oval(fx, fy - 1, 2.5, 3, COLD.a, true);
    b.rect(fx, fy - 3, 1, 4, COLD.w); // the nose flattened on the glass
    b.rect(fx - 2, fy - 1, 2, 1, COLD.v).rect(fx + 1, fy - 1, 2, 1, COLD.v);
    const mo = [1, 2, 3, 2][o.m];
    b.rect(fx - 1, fy + 2, 3, mo, ink).set(fx, fy + 2, COLD.d);
    // a bubble rising
    if (o.bub < 5) b.set(9 + (o.bub & 1), 27 - o.bub * 4, SHEEN).set(10 + (o.bub & 1), 26 - o.bub * 4, GLASS);
    // the glass over everything: a tint, a sheen down one side, the dark edges of the tube
    for (let y = 4; y < 30; y++) for (let x = 4; x < 22; x++) if (b.get(x, y) === MURK) b.set(x, y, MURK);
    b.rect(5, 5, 1, 24, SHEEN).rect(6, 5, 1, 24, GLASS).rect(20, 6, 1, 8, SHEEN);
    b.rect(3, 4, 1, 26, ink).rect(22, 4, 1, 26, ink).rect(4, 4, 1, 26, P.s).rect(21, 4, 1, 26, P.k);
    // iron flanges, bolted
    for (const y of [0, 30]) {
      b.rect(1, y, 24, 4, P.s).rect(1, y, 24, 1, P.b).rect(1, y + 3, 24, 1, P.k);
      for (let x = 3; x < 24; x += 5) b.set(x, y + 1, P.c).set(x, y + 2, P.k);
    }
    b.rect(0, 0, 1, 4, ink).rect(25, 0, 1, 4, ink).rect(0, 30, 1, 4, ink).rect(25, 30, 1, 4, ink);
    b.rect(1, 0, 24, 1, ink).rect(1, 33, 24, 1, ink);
    b.outline(ink);
  });
}

let C = null;
onInit(() => {
  C = { f: [], hurt: null };
  for (let m = 0; m < 4; m++) for (const h of [0, 1]) for (let bub = 0; bub < 6; bub++) C.f[m * 12 + h * 6 + bub] = conduit({ m, h, bub }).canvas();
  C.hurt = flashed(conduit({ m: 2, h: 1, bub: 5 })).canvas();
});

const CRIER_CALL_FRAMES = 48; // 4 mouths x 2 hand phases x 6 bubble heights
// The sheet state/frame the Crier draws (shared with the combat hurtbox, hitboxes.js). All 48
// breathing/call combinations are registered as the sheet's 'all' state.
export function crierPose(e, opts = ENV_OPTS) {
  if (e.hurtT > 0 && !opts.reduceFlashes) return { state: 'hurt', frame: 0 };
  const tele = EXTRA.crier.telegraph;
  const warn = Number.isFinite(e.fireT) && e.fireT < tele && !(e.stunT > 0);
  const wt = warn ? posTime(tele - e.fireT) : 0;
  const at = posTime(e.animT);
  const ph = (Number.isFinite(e.spawnX) ? e.spawnX : Number.isFinite(e.x) ? e.x : 0) * 0.013;
  const m = warn ? loopFrame(wt, 14, 4) : loopFrame(at + ph / 2.5, 2.5, 4);
  const h = warn ? 1 : loopFrame(at + ph / 0.5, 0.5, 2);
  const bub = loopFrame(at + ph / 3, 3, 6);
  return { state: 'all', frame: m * 12 + h * 6 + bub, warn, wt };
}
FOES.wk_crier = (g, e, world, t) => {
  if (!C) return false;
  const x = Math.round(e.x + e.w / 2), y = Math.round(e.y + e.h);
  // The warning runs for the sim's own telegraph (EXTRA.crier.telegraph, ANIM-8), its frames on the
  // telegraph's own clock so it always starts on its first frame (ANIM-1).
  const p = crierPose(e);
  put(g, p.state === 'hurt' ? C.hurt : C.f[p.frame], x, y, false, 14, 35);
  // Reduce Flashes keeps the normal body above and marks the hit with the milk indicator
  // (matches astra/cast.js show()); the full-body milk hurt frame only draws without it.
  if (e.hurtT > 0 && ENV_OPTS.reduceFlashes) {
    const top = Math.round(e.y) - 3;
    box(g, milk, x - 3, top, 6, 1);
    box(g, milk, x - 1, top - 1, 2, 3);
  }
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../../actors.js).
// C.f[m * 12 + h * 6 + bub]: mouth m 0-3, head h 0-1, bubbles 0-5.
sheet('wk_crier', { group: 'foe', file: import.meta.url, hook: 'wk_crier', ...listSheet(() => C && [...C.f, C.hurt], { all: span(0, CRIER_CALL_FRAMES - 1), call: [0, 12, 24, 36], warn: [6, 18, 30, 42], bubble: span(0, 5), hurt: [48] }, { anchor: { x: 14, y: 35, base: 'feet' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_crier', (e) => crierPose(e));
