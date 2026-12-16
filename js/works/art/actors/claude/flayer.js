// THE FLAYER (f, wk_flayer; js/works/foes/extra.js: 10x10, 2 HP, drifts after you, stares, lunges,
// sags spent). Drawn by Claude (MV-04) as the Tracker; kept as its own foe when the user chose the
// Astra cast as the default. The loupe burns while it stares and lunges; spent = the stun pose.
//
// Who: the line inspector, the one who walked the galleries with a loupe and a pencil and found
// fault. The task: watch. The body: everything below the collarbones was taken as not needed. What
// is left is the head and the upper spine; the ribs were opened out and the skin between them
// stretched, so they beat like a moth's wings to keep him up. The rest of the spine trails behind.
// His right eye is a steel loupe screwed into the socket. It turns to follow you, and when you
// come within reach its glass catches fire: that is the active part. The other eye never closes.
// What remains: the collar and the tie, still knotted at the stump of the neck.
//
// States: drift (4-frame wingbeat), watch (the loupe's pupil turns toward the player; fire when
// the player is within the aggro radius), hurt (milk flash), stun (wings folded, the head sags, the
// loupe goes dark). The spine tail is drawn live, trailing away from the motion.
import { FOES, onInit, sheet, listSheet, span } from '../../actors.js';
import { P, paint, flashed, put, box, ink, fire } from '../kit.js';

const W = 34, H = 28, CX = 16, CY = 8; // CY: head centre = hitbox centre

// the loupe glass (3x3) sits at (GX, GY) relative to the head centre
const GX = 1, GY = -2;

// The head, gaunt: brow, sunken cheeks, the jaw slack on a row of teeth, the steel loupe screwed
// into the right socket and standing proud of the face; a collar and tie still at the neck.
function head(b, cx, cy, sag) {
  b.oval(cx, cy, 5, 6, P.a);
  b.oval(cx + 2, cy + 1, 4, 5, P.p, true);
  b.oval(cx - 2, cy - 3, 2, 2, P.w, true);
  b.line(cx - 4, cy - 2, cx + 3, cy - 2, P.v, 1); // the brow
  // the crown was opened and sewn shut again
  b.line(cx - 4, cy - 4, cx + 2, cy - 5, P.r, 1);
  for (let i = -3; i <= 1; i += 2) b.set(cx + i, cy - 5 + (i > -1 ? 0 : 1), ink);
  b.line(cx - 4, cy + 1, cx - 3, cy + 3, P.v, 1).line(cx + 3, cy + 2, cx + 4, cy + 3, P.r, 1); // cheek hollows
  // the left eye, never closed (rolled up when stunned)
  b.rect(cx - 4, cy - 1, 3, 2, P.w).set(sag ? cx - 3 : cx - 2, sag ? cy - 1 : cy, ink);
  b.set(cx - 4, cy - 1, P.v);
  // nose shadow and the mouth: a dark slot on a row of teeth, the jaw slack
  b.set(cx - 1, cy + 1, P.p).set(cx - 1, cy + 2, P.r);
  const mo = sag ? 2 : 1;
  b.rect(cx - 3, cy + 3, 5, 1 + mo, P.d).set(cx - 2, cy + 3, P.w).set(cx, cy + 3, P.w).set(cx + 1, cy + 3 + mo, P.w);
  // the loupe
  b.rect(cx + GX - 1, cy + GY - 1, 5, 5, P.b).rect(cx + GX - 1, cy + GY - 1, 5, 1, P.l).set(cx + GX - 1, cy + GY, P.l);
  b.rect(cx + GX + 4, cy + GY, 1, 3, P.c).set(cx + GX + 4, cy + GY + 2, P.s);
  b.rect(cx + GX, cy + GY, 3, 3, P.k);
  // collar and tie at the stump of the neck
  b.rect(cx - 3, cy + 6, 7, 2, P.q).set(cx + 3, cy + 7, P.e).rect(cx - 1, cy + 6, 2, 1, P.n).set(cx - 1, cy + 7, P.n).set(cx, cy + 8, P.n);
}

// th: wing angle (degrees, up = positive), fold: stunned
function tracker(th, fold) {
  return paint(W, H, b => {
    // the opened ribcage: three pairs from the upper spine, skin stretched between them
    const ribs = [];
    for (let i = 0; i < 3; i++) {
      const by = CY + 8 + i * 2, len = [12, 10, 7][i], a = ((fold ? -70 : th) - i * 12) * Math.PI / 180;
      for (const u of [-1, 1]) ribs.push({ i, u, bx: CX + u * 2, by, tx: CX + u * (2 + Math.round(Math.cos(a) * len)), ty: by - Math.round(Math.sin(a) * len) });
    }
    for (const u of [-1, 1]) {
      const R = ribs.filter(r => r.u === u);
      for (let i = 0; i < 2; i++) b.poly([R[i].bx, R[i].by, R[i].tx, R[i].ty, R[i + 1].tx, R[i + 1].ty, R[i + 1].bx, R[i + 1].by], u < 0 ? P.u : P.t);
      for (const r of R) {
        const mx = Math.round((r.bx + r.tx) / 2), my = Math.round((r.by + r.ty) / 2) - 1;
        b.line(r.bx, r.by, mx, my, r.u < 0 ? P.p : P.r, 1).line(mx, my, r.tx, r.ty, r.u < 0 ? P.a : P.p, 1);
        b.set(r.tx, r.ty, r.u < 0 ? P.w : P.a);
      }
    }
    // the upper spine under the jaw
    b.rect(CX - 1, CY + 8, 3, 4, P.r).rect(CX - 1, CY + 8, 1, 4, P.a);
    for (let j = 0; j < 2; j++) b.set(CX, CY + 9 + j * 2, P.w);
    head(b, CX, CY + (fold ? 1 : 0), fold);
    b.outline(ink);
    b.underside(ink);
  });
}

const BEAT = [40, 15, -20, 10]; // wing angle per frame
let F = null;
onInit(() => {
  const base = BEAT.map(th => tracker(th, false));
  F = { beat: base.map(b => b.canvas()), stun: tracker(0, true).canvas(), hurt: flashed(base[1]).canvas() };
});

// EXTRA.flayer.aggro (js/works/foes/extra.js), copied so the art never imports the simulation
const AGGRO = 140;

// The spine tail: six vertebrae trailing away from the motion, swaying.
function tail(g, e, x, y, t) {
  const sp = Math.hypot(e.vx, e.vy);
  let dx = 0, dy = 1;
  if (sp > 6) { dx = -e.vx / sp; dy = -e.vy / sp; dy = Math.max(dy, 0.2); const n = Math.hypot(dx, dy); dx /= n; dy /= n; }
  let px = x, py = y + 12;
  for (let i = 0; i < 6; i++) {
    const sway = Math.sin(t * 5 - i * 0.9) * (0.4 + i * 0.35);
    px += dx * 2.4 - dy * sway * 0.6;
    py += dy * 2.4 + dx * sway * 0.6;
    const s = i < 2 ? 3 : i < 4 ? 2 : 1;
    box(g, ink, px - 1 - (s >> 1), py - 1 - (s >> 1), s + 2, s + 2);
  }
  px = x; py = y + 12;
  for (let i = 0; i < 6; i++) {
    const sway = Math.sin(t * 5 - i * 0.9) * (0.4 + i * 0.35);
    px += dx * 2.4 - dy * sway * 0.6;
    py += dy * 2.4 + dx * sway * 0.6;
    const s = i < 2 ? 3 : i < 4 ? 2 : 1;
    box(g, i & 1 ? P.a : P.r, px - (s >> 1), py - (s >> 1), s, s);
    if (s > 1) box(g, P.w, px - (s >> 1), py - (s >> 1), 1, 1);
  }
}

FOES.wk_flayer = (g, e, world) => {
  if (!F) return false;
  const x = e.x + e.w / 2, y = e.y + e.h / 2, t = e.animT;
  const stun = (e.stunT > 0 || e.state === 'spent') && e.hurtT <= 0;
  tail(g, e, x, y, t);
  const img = e.hurtT > 0 ? F.hurt : stun ? F.stun : F.beat[Math.floor(t * 8) % 4];
  put(g, img, x, y, false, CX, CY);
  if (e.hurtT > 0) return true;
  // the loupe: a pupil that turns to the player, on fire within the aggro radius
  const p = world && world.player;
  const gx = Math.round(x) + GX, gy = Math.round(y) + GY + (stun ? 1 : 0);
  box(g, P.k, gx, gy, 3, 3);
  if (stun) { box(g, P.s, gx + 1, gy + 2, 1, 1); return true; }
  let ux = 0, uy = 0, hot = false;
  if (p) {
    const dx = p.x + p.w / 2 - x, dy = p.y + p.h / 2 - y, d = Math.hypot(dx, dy);
    if (d > 4) { ux = Math.round(dx / d * 1.2); uy = Math.round(dy / d * 1.2); }
    hot = d < AGGRO || e.state === 'stare' || e.state === 'lunge';
  }
  box(g, P.l, gx, gy, 1, 1);
  box(g, hot ? fire : P.c, gx + 1 + ux, gy + 1 + uy, 1, 1);
  if (hot && Math.floor(t * 6) % 3) box(g, P.h, gx + 1 + ux, gy + 1 + uy, 1, 1);
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../../actors.js).
sheet('wk_flayer', { group: 'foe', file: import.meta.url, hook: 'wk_flayer', ...listSheet(() => F && [...F.beat, F.stun, F.hurt], { beat: span(0, 3), stun: [4], hurt: [5] }, { anchor: { x: 16, y: 8, base: 'center' } }) });
