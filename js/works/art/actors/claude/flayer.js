// THE FLAYER (f, wk_flayer; js/works/foes/extra.js: 10x10, drifts after you, stares, lunges, sags
// spent; js/works/foes/smart2.js adds the bone-needle throw, the leading lunge and the second strike).
// Redrawn: the head with rib wings is gone.
//
// Who: the line inspector, the one who walked the galleries and found fault. The body: his face was
// taken off whole and stretched over a cross of his own bones, like a kite, and it flies. The eye
// holes burn; the mouth was sewn shut and tears open when it screams into the lunge. Barbed hooks
// hang from the crossbar's ends (the needles it throws are its own ribs). The rest of the spine
// trails behind it, drawn live.
//
// Frames (40x36, the face's centre = the body's centre):
//   beat 0-3 (the skin flexes, the crossbar beats)  stare  lunge (folded back, mouth torn open)
//   spent (sagging, eyes out)  needles (the crossbar spread, the rib tips lit)  hurt (milk flash)
import { registerActorPose } from '../../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../../actors.js';
import { P, paintPad, flashed, put, box, ink, milk } from '../kit.js';
import { wrapIndex } from '../../../../core/frames.js';
import { ENV_OPTS } from '../../../../env/env.js';
import { posTime } from '../pose-clock.js';

const W = 40, H = 36, CX = 20, CY = 15;

// o: { f: crossbar tip lift (+ = down), fold: 0..1 swept back, mouth: 0 sewn .. 3 torn, eyes: 'dim'|'hot'|'out', tips: lit rib tips }
function kite(o) {
  return paintPad(W, H, { top: 3 }, b => {
    const f = o.f, sw = Math.round(o.fold * 8);
    const L = [4 + sw, CY - 3 + f], R = [W - 5 - sw, CY - 3 + f], T = [CX, 1 + Math.round(o.fold * 2)], B = [CX, H - 6];
    // The bone cross behind the skin.
    b.line(T[0], T[1], B[0], B[1], P.x, 3).line(L[0], L[1], R[0], R[1] , P.x, 3);
    // The skin: a stretched face, ragged at the edges.
    const skin = [T[0], T[1] + 1, R[0] - 1, R[1], CX + 9 - sw, CY + 9, B[0], B[1] - 1, CX - 9 + sw, CY + 9, L[0] + 1, L[1]];
    b.poly(skin, P.r);
    b.poly([T[0], T[1] + 3, R[0] - 4, R[1], CX + 7 - sw, CY + 7, B[0], B[1] - 4, CX - 7 + sw, CY + 7, L[0] + 4, L[1]], P.p);
    b.poly([CX, T[1] + 5, CX + 6 - sw, CY - 2 + (f >> 1), CX + 3, CY + 3, CX - 3, CY + 3, CX - 6 + sw, CY - 2 + (f >> 1)], P.a);
    // Bruised hollows and the stretch lines pulling to each tip.
    for (const [x, y] of [L, R, T]) b.line(CX + Math.sign(x - CX) * 3, CY - 1, x, y, P.u);
    b.line(CX - 8 + sw, CY + 7, CX - 3, CY + 3, P.v).line(CX + 8 - sw, CY + 7, CX + 3, CY + 3, P.v);
    // Torn notches and the stitches that hold it to the frame.
    for (const [x, y] of [[L[0] + 3, L[1] + 2], [R[0] - 3, R[1] + 2], [CX - 6 + sw, CY + 8], [CX + 5 - sw, CY + 9]]) b.set(x, y, null).set(x, y + 1, null);
    for (let j = 0; j < 6; j++) {
      b.set(Math.round(L[0] + (T[0] - L[0]) * (j + 0.5) / 6), Math.round(L[1] + (T[1] - L[1]) * (j + 0.5) / 6) + 1, ink);
      b.set(Math.round(R[0] + (T[0] - R[0]) * (j + 0.5) / 6), Math.round(R[1] + (T[1] - R[1]) * (j + 0.5) / 6) + 1, ink);
    }
    // The bone ends showing past the skin: the crossbar tips, the spine at top.
    for (const [x, y] of [L, R]) b.rect(x - 1, y - 1, 3, 3, P.w).set(x, y, P.q);
    b.rect(T[0] - 1, T[1] - 1, 3, 2, P.w);
    if (o.tips) for (const [x, y] of [L, R, T]) b.set(x, y, P.f).set(x + 1, y, P.h);
    // The eyes: holes with something burning at the back.
    for (const d of [-1, 1]) {
      const ex = CX + d * 4, ey = CY - 2;
      b.oval(ex, ey, 2, 2, ink);
      if (o.eyes === 'hot') b.rect(ex - 1, ey - 1, 2, 2, P.f).set(ex, ey - 1, P.m);
      else if (o.eyes === 'dim') b.set(ex, ey, P.u).set(ex - 1, ey, P.t);
      b.line(ex - 2, ey - 3, ex + 2, ey - 3 - (d < 0 ? 0 : 1), P.v); // the brow, stretched
    }
    b.line(CX, CY - 1, CX, CY + 2, P.r).set(CX - 1, CY + 2, P.v).set(CX + 1, CY + 2, P.v); // the nose, flattened
    // The mouth: sewn shut, or torn open on teeth.
    const my = CY + 5;
    if (o.mouth === 0) {
      b.line(CX - 4, my, CX + 4, my, P.v);
      for (let x = CX - 4; x <= CX + 4; x += 2) b.set(x, my - 1, ink).set(x, my + 1, ink);
    } else {
      const m = o.mouth;
      b.oval(CX, my + m / 2, 4, m / 2 + 0.6, ink).oval(CX, my + m / 2 + 0.5, 3, Math.max(0.4, m / 2 - 0.4), P.t);
      for (let x = CX - 3; x <= CX + 3; x += 2) b.set(x, my, P.w).set(x + 1, my + m, P.w);
      b.set(CX - 4, my - 1, P.q).set(CX + 4, my - 1, P.q); // the torn stitch ends
    }
    // Barbed hooks on short chains from the crossbar's ends.
    for (const [x, y] of [L, R]) {
      const hy = y + 4 + (o.fold > 0.5 ? -1 : 0);
      b.line(x, y + 2, x, hy, P.b).set(x, hy + 1, P.c).set(x + (x < CX ? 1 : -1), hy + 2, P.l).set(x + (x < CX ? 1 : -1) * 2, hy + 1, P.c);
    }
    b.outline(ink);
    b.underside(ink);
  });
}

const BEAT = [-2, 0, 3, 1];
let F = null;
onInit(() => {
  const beat = BEAT.map(f => kite({ f, fold: 0, mouth: 0, eyes: 'dim' }));
  F = {
    beat: beat.map(b => b.canvas()),
    stare: [0, 1].map(k => kite({ f: -1, fold: 0, mouth: 1 + k, eyes: 'hot' }).canvas()),
    lunge: kite({ f: -4, fold: 1, mouth: 3, eyes: 'hot' }).canvas(),
    spent: kite({ f: 5, fold: 0.2, mouth: 1, eyes: 'out' }).canvas(),
    needles: [0, 1].map(k => kite({ f: -4 - k, fold: 0, mouth: 1, eyes: 'hot', tips: true }).canvas()),
    hurt: flashed(beat[1]).canvas(),
  };
});

// The spine tail: vertebrae trailing away from the motion, swaying, a hook at the end.
function tail(g, e, x, y, t) {
  const sp = Math.hypot(e.vx, e.vy);
  let dx = 0, dy = 1;
  if (sp > 6) { dx = -e.vx / sp; dy = -e.vy / sp; dy = Math.max(dy, 0.2); const n = Math.hypot(dx, dy); dx /= n; dy /= n; }
  let px = x, py = y + H - CY - 7;
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const sway = Math.sin(t * 5 - i * 0.9) * (0.4 + i * 0.4);
    px += dx * 2.6 - dy * sway * 0.6;
    py += dy * 2.6 + dx * sway * 0.6;
    pts.push([px, py, i < 3 ? 3 : i < 6 ? 2 : 1]);
  }
  for (const [px, py, s] of pts) box(g, ink, px - 1 - (s >> 1), py - 1 - (s >> 1), s + 2, s + 2);
  pts.forEach(([px, py, s], i) => {
    box(g, i & 1 ? P.a : P.r, px - (s >> 1), py - (s >> 1), s, s);
    if (s > 1) box(g, P.w, px - (s >> 1), py - (s >> 1), 1, 1);
  });
  const [ex, ey] = pts[pts.length - 1];
  box(g, P.c, ex - 1, ey + 1, 1, 2); box(g, P.l, ex, ey + 3, 2, 1);
}

// The sheet state/frame the Flayer draws (shared with the combat hurtbox, hitboxes.js).
export function flayerPose(e, opts = ENV_OPTS) {
  if (e.hurtT > 0 && !opts.reduceFlashes) return { state: 'hurt', frame: 0 };
  const t = posTime(e.animT);
  if (e.sm === 'needles') return { state: 'needles', frame: wrapIndex(t * 12, 2) };
  if (e.stunT > 0 || e.state === 'spent') return { state: 'spent', frame: 0 };
  if (e.state === 'lunge') return { state: 'lunge', frame: 0 };
  if (e.state === 'stare') return { state: 'stare', frame: wrapIndex(t * 16, 2) };
  return { state: 'beat', frame: wrapIndex(t * 8, 4) };
}
FOES.wk_flayer = (g, e, world) => {
  if (!F) return false;
  const x = e.x + e.w / 2, y = e.y + e.h / 2, t = e.animT || 0;
  tail(g, e, x, y, t);
  const pose = flayerPose(e);
  const img = pose.state === 'hurt' ? F.hurt
    : pose.state === 'needles' ? F.needles[pose.frame]
    : pose.state === 'spent' ? F.spent
    : pose.state === 'lunge' ? F.lunge
    : pose.state === 'stare' ? F.stare[pose.frame]
    : F.beat[pose.frame];
  put(g, img, x, y, e.dir < 0, CX, CY + 3);
  // Reduced-flashes hurt indicator (matches astra/cast.js show()): the full-body milk hurt frame
  // only draws without the setting; with it, the normal body plus this small mark.
  if (e.hurtT > 0 && ENV_OPTS.reduceFlashes) {
    const rx = Math.round(x), top = Math.round(e.y) - 3;
    box(g, milk, rx - 3, top, 6, 1);
    box(g, milk, rx - 1, top - 1, 2, 3);
  }
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../../actors.js).
sheet('wk_flayer', { group: 'foe', file: import.meta.url, hook: 'wk_flayer', ...listSheet(() => F && [...F.beat, ...F.stare, F.lunge, F.spent, ...F.needles, F.hurt], { beat: span(0, 3), stare: span(4, 5), lunge: [6], spent: [7], needles: span(8, 9), hurt: [10] }, { anchor: { x: 20, y: 18, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_flayer', (e) => flayerPose(e));
