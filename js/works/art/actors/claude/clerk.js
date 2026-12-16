// THE CLERK (C9, BOSSES.clerk; the optional mini boss, js/works/bosses/registrar.js CLERK). Drawn by
// Claude (MV-04) as the Registrar; the user kept it as the mini boss when the Astra cast became the
// default. The Clerk runs the Registrar's first two phases, so the phase-3 wings never show. Its
// drones are its own sprite (wk_clerk_face), so the Registrar keeps the Astra faces.
//
// THE REGISTRAR (C8, BOSSES.registrar; core 34x32, hovers at the K anchor). Presentation only: every
// telegraph is redrawn from the simulation's own state with the geometry and timing of
// js/works/bosses/registrar.js (REG, curtainBeams, scanGap, bandOf, st.t), nothing is decided here.
//
// Who: the Registry's head clerk, the one who wrote each body down and read the entries back, and
// the readers who worked under him. The task: final classification. The body: the ledger itself,
// hung on chains from the binding stitches of the hall, bound in his own tanned face: brow, sockets
// and a mouth strapped shut are tooled into the cover. Two operators' hands hold the book closed
// from behind, one on the spine, one on the fore edge. Above it an iron hoop where the readers hang
// on wires (the spectacled one is the clerk as he was), and under it one arm that never stops
// writing with a long quill. What remains: the spectacles; the hands that will not let the book
// open on its own.
//
// Phase staging:
//   RECORD       closed and whole; the cover's eyes are stitched shut until it wakes; two straps
//                hold the mouth.
//   AUDIT        the lower strap has snapped and the lips part on teeth; the right hand has slipped
//                down the fore edge; the old reader is gone (a cut wire).
//   FINAL ENTRY  flayed: the leather peels back from its corner over red pages, the mouth is torn
//                open; only the clerk's own head is left on the hoop.
// Each attack wakes it: the eyes burn (fire, the active part) and the readers sing. Its opening
// (the chest the player may strike) is the book flung open, the face split across both covers, on
// the heart of the ledger, lined with ice. Hurt is the shared milk flash; transition and dying
// convulse with rolled eyes; dead is the closed book gone to ash.
import { BOSSES, FRAMES, lazyFrames, lazyProp, sheet, listSheet, span } from '../../actors.js';
import { flicker } from '../../../../core/flash.js';
import { wrapIndex } from '../../../../core/frames.js';
import { REG, curtainBeams, scanGap, bandOf } from '../../../bosses/registrar.js';
import { ENV_OPTS } from '../../../../env/env.js';
import { P, paint, paintPad, flashed, put, box, cord, brackets, ink, fire, milk, ice, gold } from '../kit.js';

const W = 100, H = 112, CX = 50, CY = 50; // CY: core (hitbox) centre in the plate
const BL = CX - 24, BR = CX + 24, BT = CY - 23, BB = CY + 29; // the book's cover

// --- the readers on the crown ring ----------------------------------------------------------------
// E: eye pixels; the mouth rows are chosen by expression. Three different people, never a row of
// identical heads (BIBLE §2).
const OWN = { // the head clerk, spectacled
  top: ['..xxxxxx..', '.xwwaaaax.', 'xwaaaaaapx', 'xaaaaaaapx', 'xcccxxcccx', 'xcEcaacEcx', 'xpcccpcccx', 'xpaaaaaapx'],
  mouth: {
    read: ['xpaavvaapx', '.xpaaaapx.', '..xxxxxx..'],
    sing: ['xpaxddxapx', '.xpxddxpx.', '..xxxxxx..'],
    scream: ['xpxddddxpx', '.xxdwwdxx.', '..xxxxxx..'],
  },
};
const OLD = { // an old reader, bald, lids heavy
  top: ['.xxxxxx.', 'xwwaaaax', 'xwaaaaapx', 'xvvavvpx', 'xEaaEapx', 'xaaapapx'].map(r => r.slice(0, 8)),
  mouth: { read: ['xpavvapx', '.xpaapx.', '..xxxx..'], sing: ['xpaddapx', '.xpddpx.', '..xxxx..'], scream: ['xpddddpx', '.xddddx.', '..xxxx..'] },
};
const GAG = { // a reader whose mouth is bound with a strip of page
  top: ['.xxxxxx.', 'xwaaaaax', 'xaaaaapx', 'xEaaEapx', 'xaaaaapx', 'xqqqqqqx'],
  mouth: { read: ['xqeqqeqx', 'xqqqqqqx', '.xpaapx.', '..xxxx..'], sing: ['xqevvqqx', 'xqqvqqqx', '.xpaapx.', '..xxxx..'], scream: ['xvddddvx', 'xqqddqqx', '.xpaapx.', '..xxxx..'] },
};
const HEYE = { read: 'v', sing: 'w', scream: 'f' };
function headRows(Hd, ex) { return [...Hd.top.map(r => r.replace(/E/g, HEYE[ex])), ...Hd.mouth[ex]]; }

// o: phase 1..3, eye: 'shut'|'look'|'hot'|'roll', open: bool, dead: bool
function registrar(o) {
  return paint(W, H, b => {
    const ph = o.phase, ex = { shut: 'read', look: 'read', hot: 'sing', roll: 'scream' }[o.eye];
    // the crown ring, an iron hoop seen from below (the chains are drawn live to the ceiling)
    b.oval(CX, 8, 22, 3.5, P.s);
    b.oval(CX, 8.5, 19, 1.8, P.k);
    b.oval(CX, 7, 22, 1, P.b, true);
    b.set(CX - 21, 7, P.l).set(CX - 20, 7, P.l).set(CX + 21, 8, P.c);
    // the readers, hung on wires in front of the book's head
    const heads = [];
    if (ph < 2) heads.push([OLD, CX - 22, 21, 10]);
    heads.push([OWN, CX - 5, 17, 11]);
    if (ph < 3) heads.push([GAG, CX + 13, 22, 10]);
    for (const [Hd, hx, hy, wy] of heads) {
      const mx = hx + (Hd === OWN ? 5 : 4);
      b.line(mx, wy, mx, hy, P.k, 1);
    }
    if (ph >= 2) b.line(CX - 18, 10, CX - 18, 19, P.k, 1).set(CX - 19, 20, P.c).set(CX - 18, 21, P.c); // the cut wire
    if (ph >= 3) b.line(CX + 17, 10, CX + 18, 19, P.k, 1).set(CX + 19, 20, P.c);
    if (o.open) openBook(b, ph, o);
    else closedBook(b, ph, o);
    for (const [Hd, hx, hy] of heads) b.stamp(hx, hy, headRows(Hd, o.dead ? 'read' : ex));
    b.outline(ink);
    b.underside(ink);
    if (o.dead) b.map(c => DEAD[c] || c);
  });
}

// Leather ramp (dark to light) and the face tooled into it.
const L0 = ink, L1 = P.d, L2 = P.n, L3 = P.o, L4 = P.e, PG = P.q; // tanned dark: a hide, not a toy

// The closed ledger, bound in a face: spine left, fore edge right and below, the hands holding it
// shut, the mouth strapped.
function closedBook(b, ph, o) {
  const rd = ph >= 2 ? 9 : 0; // AUDIT: the right hand has slipped down the fore edge
  // page block (fore edge and the foot)
  b.rect(BL + 3, BT + 2, BR - BL, BB - BT, PG);
  for (let y = BT + 3; y < BB + 1; y += 2) b.set(BR + 2, y, P.e);
  for (let x = BL + 4; x <= BR + 1; x += 3) b.set(x, BB + 1, P.e);
  // the cover: the leather lit from the upper left
  b.rect(BL, BT, BR - BL, BB - BT, L2);
  b.rect(BL + 4, BT + 1, BR - BL - 6, 2, L3);
  b.rect(BR - 5, BT + 3, 4, BB - BT - 4, L1).rect(BL + 4, BB - 9, BR - BL - 5, 8, L1);
  for (let x = BL + 4; x < BR - 1; x += 2) b.set(x, BB - 10, L1); // the shadow mass under the face
  // spine with raised cords
  b.rect(BL, BT, 4, BB - BT, L1).rect(BL, BT, 1, BB - BT, L2);
  for (let y = BT + 5; y < BB - 3; y += 9) b.rect(BL, y, 4, 2, L0).set(BL, y, L3).set(BL + 1, y, L3);
  // corner guards
  for (const [x, y, u, v] of [[BL + 4, BT, 1, 1], [BR - 1, BT, -1, 1], [BL + 4, BB - 1, 1, -1], [BR - 1, BB - 1, -1, -1]])
    b.set(x, y, P.l).set(x + u, y, P.c).set(x + 2 * u, y, P.b).set(x + 3 * u, y, P.s).set(x, y + v, P.c).set(x, y + 2 * v, P.b).set(x, y + 3 * v, P.s).set(x + u, y + v, P.s);
  // the hide is pieced: two sewn seams run across the cover (it was cut from more than one back)
  seam(b, [[BL + 5, BT + 8], [BL + 12, BT + 4], [BL + 20, BT + 3]]);
  seam(b, [[BR - 2, CY + 2], [BR - 9, CY + 10], [BR - 13, BB - 2]]);
  face(b, ph, o.eye);
  // the hands of someone behind the book, only the fingers showing, curled round spine and fore edge
  for (let i = 0; i < 4; i++) {
    b.rect(BL - 2, CY + 1 + i * 3, 3, 2, P.a).set(BL - 2, CY + 1 + i * 3, P.w).set(BL, CY + 2 + i * 3, P.p);
    const fy = CY - 4 + rd + i * 3;
    if (ph < 2 || i < 3) b.rect(BR + 1, fy, 3, 2, P.r).set(BR + 3, fy, P.p).set(BR + 1, fy + 1, P.v);
  }
  if (ph >= 2) b.line(BR + 3, CY + 5 + rd, BR + 5, CY + 9 + rd, P.r, 1); // one finger has let go
  // FINAL ENTRY: the leather peels back from the upper right corner over red pages
  if (ph >= 3) {
    b.poly([BR - 17, BT, BR + 1, BT, BR + 1, BT + 18], P.u);
    for (let i = 0; i < 5; i++) b.line(BR - 15 + i * 3, BT + 1, BR, BT + 2 + i * 3, P.r, 1);
    b.line(BR - 17, BT, BR + 1, BT + 18, P.t, 1);
    b.poly([BR - 17, BT, BR - 8, BT - 8, BR + 5, BT - 7, BR + 1, BT], L2);
    b.line(BR - 8, BT - 8, BR + 5, BT - 7, L3, 1).line(BR - 16, BT - 1, BR - 8, BT - 7, L1, 1);
    b.line(BL + 5, BB - 3, BL + 15, BB - 9, P.u, 1).line(BL + 5, BB - 2, BL + 15, BB - 8, P.t, 1);
  }
  // the writing arm's sleeve at the foot of the book (the arm itself is drawn live)
  b.rect(CX - 3, BB + 1, 7, 3, P.n).rect(CX - 3, BB + 1, 7, 1, P.o);
}

// The face tooled into the cover: brow, sockets, nose, cheekbones, the strapped mouth, the chin.
function face(b, ph, eye) {
  const fx = CX + 1, ey = CY - 8;
  // brow ridge and the forehead's highlight
  b.rect(fx - 15, ey - 4, 30, 2, L3).rect(fx - 13, ey - 6, 26, 1, L4);
  b.rect(fx - 15, ey - 2, 30, 1, L0).rect(fx - 13, ey - 1, 26, 1, L1);
  // sockets (dark), each holding an eye
  for (const u of [-1, 1]) {
    const sx = fx + u * 8;
    b.oval(sx, ey + 1, 5.5, 3.2, L1);
    b.oval(sx, ey + 1, 4.2, 2.2, L0);
    eyeIn(b, sx, ey + 1, eye, ph, u);
  }
  // the nose: a ridge lit on the left, shadow on the right, nostrils
  b.line(fx - 1, ey + 1, fx - 2, ey + 9, L3, 1).line(fx, ey + 1, fx, ey + 9, L4, 1).line(fx + 1, ey + 2, fx + 2, ey + 9, L1, 1);
  b.rect(fx - 4, ey + 10, 3, 1, L0).rect(fx + 2, ey + 10, 3, 1, L0).rect(fx - 1, ey + 10, 3, 1, L3);
  b.line(fx + 2, ey + 3, fx + 4, ey + 10, L1, 1).rect(fx - 3, ey + 11, 8, 1, L1); // its cast shadow
  // cheekbones and the hollows under them
  b.line(fx - 15, ey + 6, fx - 10, ey + 9, L3, 1).line(fx + 10, ey + 9, fx + 15, ey + 6, L3, 1);
  b.line(fx - 14, ey + 10, fx - 10, ey + 14, L0, 1).line(fx + 10, ey + 14, fx + 14, ey + 10, L0, 1);
  b.line(fx - 14, ey + 11, fx - 11, ey + 14, L1, 1).line(fx + 11, ey + 14, fx + 14, ey + 11, L1, 1);
  // the mouth
  const my = ey + 16;
  if (ph === 1) {
    b.rect(fx - 8, my, 17, 1, L0).rect(fx - 7, my + 1, 15, 1, L3);
    strap(b, fx - 13, my - 2, 27, false);
    strap(b, fx - 13, my + 2, 27, false);
  } else if (ph === 2) {
    b.rect(fx - 8, my, 17, 3, L0).rect(fx - 6, my + 1, 13, 1, P.t);
    for (let i = -6; i <= 6; i += 3) b.set(fx + i, my, P.w);
    strap(b, fx - 13, my - 2, 27, false);
    strap(b, fx - 13, my + 3, 14, true); // the lower strap has snapped
  } else {
    b.oval(fx, my + 2, 9, 3.6, L0);
    b.oval(fx, my + 2, 7, 2.4, P.t);
    for (let i = -7; i <= 7; i += 2) b.set(fx + i, my - 1 + (i & 2 ? 0 : 1), P.w).set(fx + i, my + 5 - (i & 2 ? 0 : 1), P.a);
    b.line(fx - 13, my - 1, fx - 9, my, P.b, 1).line(fx + 9, my + 5, fx + 13, my + 7, P.b, 1); // torn strap ends
  }
  // chin and jaw
  b.rect(fx - 6, my + 7, 13, 1, L3).rect(fx - 4, my + 9, 9, 1, L1);
}

function seam(b, pts) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n);
      b.set(x, y, L0);
      if (k % 3 === 1) b.set(x + 1, y - 1, L3).set(x - 1, y + 1, L3); // the thread crossing it
    }
  }
}

function strap(b, x, y, w, snapped) {
  b.rect(x, y, w, 2, P.s).rect(x, y, w, 1, P.b);
  if (snapped) { b.set(x + w, y + 1, P.c).set(x + w + 1, y + 2, P.s).set(x + w + 2, y + 3, P.b); return; }
  b.rect(x + w - 5, y - 1, 4, 4, P.c).rect(x + w - 4, y, 2, 2, P.s).set(x + w - 5, y - 1, P.l);
}

// One eye in its socket: sewn shut (asleep), looking down, burning (attack: the active part), or
// rolled back (pain, the opening).
function eyeIn(b, x, y, st, ph, u) {
  if (st === 'shut') {
    b.rect(x - 3, y, 7, 1, P.t);
    for (let i = -3; i <= 3; i += 2) b.set(x + i, y - 1, PG).set(x + i, y + 1, P.e); // stitched shut with pale thread
    return;
  }
  b.rect(x - 3, y - 1, 7, 3, P.e).rect(x - 2, y, 5, 1, PG).set(x - 3, y + 1, P.u).set(x + 3, y + 1, P.u);
  if (st === 'look') { b.rect(x - 3, y - 1, 7, 1, L1).rect(x - 1 - u, y, 2, 2, ink).set(x - 1 - u, y, P.s); return; }
  if (st === 'hot') { b.rect(x - 2, y - 1, 5, 3, P.v).rect(x - 1, y - 1, 3, 3, fire).set(x, y, P.h).set(x - 1, y - 1, milk); return; }
  b.rect(x - 2, y - 1, 5, 1, P.s).set(x + 2 * u, y + 1, P.u).set(x - u, y + 1, ph > 1 ? P.u : P.w);
}

// The open ledger: the covers flung apart (the face split down the middle, one half on each),
// the pages fanned, the heart of the book bare and lined with ice (the exploitable opening).
function openBook(b, ph, o) {
  for (const u of [-1, 1]) {
    const ex = u < 0 ? BL : BR, out = ex + u * 13;
    b.poly(u < 0 ? [out, BT + 5, ex + 1, BT, ex + 1, BB, out, BB - 6] : [ex - 1, BT, out, BT + 5, out, BB - 6, ex - 1, BB], u < 0 ? L2 : L1);
    // half a face on each cover: one socket, one cheek, half the strapped mouth
    const sx = ex + u * 7;
    b.oval(sx, CY - 7, 3, 2.4, L0).rect(sx - 2, CY - 7, 5, 1, P.w).set(sx, CY - 7, P.s);
    b.line(sx - 3, CY - 11, sx + 3, CY - 11, L3, 1);
    b.rect(Math.min(sx, ex) - 3, CY + 8, 9, 2, P.s).rect(Math.min(sx, ex) - 3, CY + 8, 9, 1, P.b);
    // the hands hang loose, let go
    b.line(out, CY + 8, out + u * 3, CY + 22, u < 0 ? P.r : P.v, 3);
    b.stamp(out + u * 3 - 2, CY + 22, u < 0 ? ['aaaa', 'a.aa', 'a.a.'] : ['rrrr', 'rr.r', '.r.r']);
  }
  // the pages, fanned open (vellum, rawer each phase)
  b.rect(BL + 1, BT, BR - BL - 1, BB - BT, PG);
  for (let x = BL + 2; x < BR - 1; x += 2) b.line(x, BT + 1, x + (x < CX ? -1 : 1), BB - 1, x < CX ? P.w : P.e, 1);
  if (ph >= 2) b.rect(BL + 2, BB - 7, 8, 6, P.p).rect(BR - 9, BT + 2, 7, 7, P.p);
  if (ph >= 3) b.rect(BL + 2, BT + 2, 10, 9, P.u).rect(BR - 10, BB - 11, 8, 9, P.u);
  // the heart of the ledger, bare
  b.oval(CX, CY, 10, 12.5, P.t);
  b.oval(CX, CY, 8.5, 11, P.u);
  b.oval(CX - 1, CY - 2, 6, 7, P.r, true);
  b.oval(CX - 2, CY - 5, 2.5, 2.5, P.p, true);
  b.line(CX, CY - 10, CX + 1, CY + 10, P.t, 1).line(CX - 6, CY + 2, CX + 6, CY + 4, P.t, 1);
  b.set(CX - 3, CY - 6, P.w).set(CX - 4, CY - 5, P.w);
  // its edge is the opening: ice
  for (let a = 0; a < 48; a++) {
    const th = (a / 48) * Math.PI * 2, x = Math.round(CX + Math.cos(th) * 10.7), y = Math.round(CY + Math.sin(th) * 13.2);
    if (a % 4 !== 3) b.set(x, y, ice);
  }
  b.rect(CX - 3, BB + 1, 7, 3, P.n);
}

// dead: the ledger shut for good, its colours gone to ash
const DEAD = {
  [P.w]: P.e, [P.a]: P.e, [P.p]: P.o, [P.r]: P.n, [P.u]: P.n, [P.q]: P.e, [P.e]: P.o, [P.l]: P.b, [P.c]: P.s, [P.b]: P.s,
  [fire]: P.n, [P.h]: P.n, [milk]: P.e, [ice]: P.s, [gold]: P.o, [P.t]: P.d, [P.v]: P.d,
};

// The writing arm: a sleeve cuff, the forearm, a hand with a long quill (3 frames).
function quill(i) {
  return paintPad(30, 32, { top: 2 }, b => {
    const sx = 15, el = [[13, 9], [14, 10], [12, 10]][i], hd = [[17, 17], [20, 18], [15, 18]][i];
    b.rect(sx - 2, 0, 5, 2, P.n);
    b.line(sx, 1, el[0], el[1], P.r, 2).line(sx - 1, 1, el[0] - 1, el[1], P.a, 1);
    b.line(el[0], el[1], hd[0], hd[1], P.p, 2);
    b.rect(hd[0] - 1, hd[1] - 1, 3, 3, P.a).set(hd[0] - 1, hd[1] - 1, P.w);
    // the quill: a pale feather held upright in the fist, its nib wet with ink
    const qx = hd[0], qy = hd[1];
    b.poly([qx - 4, qy - 12, qx - 1, qy - 13, qx + 1, qy - 2, qx - 1, qy - 2], P.q);
    b.line(qx - 3, qy - 12, qx, qy - 2, P.e, 1);
    b.line(qx, qy + 1, qx + 1, qy + 5, P.c, 1).set(qx + 1, qy + 6, ink);
    b.outline(ink);
  });
}

// The faces it lets go (hostile wk_reg_face, 16x16, 10 fps, flipped by vx): a reader's face cut
// from its wire, the eyes burning, the mouth working, the nerve threads trailing behind.
function drone(i) {
  return paint(16, 16, b => {
    const mo = [1, 2, 3, 2][i];
    // a dead reader's face, gone grey, so its burning eyes are the brightest thing on it
    b.oval(9, 7, 4.5, 5.5, P.b);
    b.oval(8, 6, 3.5, 4, P.c, true);
    b.set(7, 3, P.l).set(8, 3, P.l).set(6, 4, P.l);
    b.set(6, 8, P.u).set(12, 8, P.u); // the eyes have wept
    b.rect(6, 5, 3, 3, ink).rect(10, 5, 3, 3, ink).rect(7, 6, 2, 2, fire).rect(11, 6, 2, 2, fire).set(7, 6, P.h).set(11, 6, P.h);
    b.rect(8, 10, 3, mo, ink).set(8, 10, P.t).set(10, 10 + mo - 1, P.t);
    // the wire ring behind the face and the threads trailing (behind = left; flipped when moving left)
    b.line(4, 2, 4, 12, P.k, 1).set(4, 2, P.c);
    const sw = [0, 1, 0, -1][i];
    b.line(4, 6, 1, 6 + sw, P.u, 1).line(4, 9, 0, 10 - sw, P.u, 1).line(5, 12, 2, 14 + sw, P.t, 1);
    b.outline(ink);
  });
}

// Every Clerk plate bakes on first use (R-PLAY-1/R-PLAY-2), so a C9 entry / Play-test paints only
// the frames it draws while warmSheet('clerk') still bakes the full sheet in idle time.
const R = { closed: {}, open: {}, flash: {}, quill: lazyFrames(3, i => quill(i).canvas()), dead: null };
{
  const eyes = ['shut', 'look', 'hot', 'roll'];
  for (let ph = 1; ph <= 3; ph++) {
    R.closed[ph] = {};
    for (const e of eyes) lazyProp(R.closed[ph], e, () => registrar({ phase: ph, eye: e }).canvas());
    lazyProp(R.open, ph, () => registrar({ phase: ph, eye: 'roll', open: true }).canvas());
    R.flash[ph] = lazyFrames(2, which => {
      const op = registrar({ phase: ph, eye: 'roll', open: which === 1 });
      return flashed(op).canvas();
    });
  }
  lazyProp(R, 'dead', () => registrar({ phase: 3, eye: 'shut', dead: true }).canvas());
}
FRAMES.wk_clerk_face = lazyFrames(4, i => drone(i).canvas());

// --- telegraphs and beams (geometry and timing from boss-registrar.js) ---------------------------
const rgba = (c, a) => `rgba(${c},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const FIRE = '255,76,38', MILK = '255,251,213', ICE = '136,255,250', INK = '23,25,49';

// A burning beam: fire edges, ember body, a milk core and scan rows running down (12 fps).
function beam(g, x, y, w, h, t) {
  if (h <= 0) return;
  const fr = flicker(t, 12);
  box(g, fire, x, y, w, h);
  box(g, P.h, x + 1, y, w - 2, h);
  const cw = w >= 16 ? 6 : 2;
  box(g, milk, x + Math.floor((w - cw) / 2), y, cw, h);
  g.fillStyle = milk;
  for (let yy = y + fr * 2; yy < y + h; yy += 4) g.fillRect(x + 1, yy, w - 2, 1);
}

BOSSES.clerk = (g, world, st, t) => {
  if (!R || !st || !st.A) return false;
  t = world.t || t || 0;
  const A = st.A, ph = st.phase - 1, calm = !!ENV_OPTS.reduceFlashes;
  const blink = hz => calm ? true : Math.floor(t * hz) % 2 === 0;
  // CURTAIN: dashed warning edges that brighten, then the beams burn (and fade)
  if (st.state === 'curtain_tele' || st.state === 'curtain_on' || st.state === 'curtain_fade') {
    for (const x of curtainBeams(st)) {
      const x0 = Math.round(x - REG.curtain.beamW / 2), bw = REG.curtain.beamW;
      if (st.state === 'curtain_tele') {
        const k = Math.min(1, st.t / REG.curtain.tele[ph]);
        g.fillStyle = rgba(FIRE, 0.04 + 0.1 * k);
        g.fillRect(x0, st.ceilY, bw, A.floorY - st.ceilY);
        g.fillStyle = blink(10 + 10 * k) ? rgba(FIRE, 0.45 + 0.5 * k) : rgba(MILK, 0.3 + 0.4 * k);
        for (let y = st.ceilY; y < A.floorY; y += 6) { g.fillRect(x0, y, 1, 3); g.fillRect(x0 + bw - 1, y, 1, 3); }
        g.fillRect(x0, A.floorY - 2, bw, 2);
      } else {
        g.globalAlpha = st.state === 'curtain_fade' ? Math.max(0, 1 - st.t / REG.curtain.fade) : 1;
        beam(g, x0, st.ceilY, bw, A.floorY - st.ceilY, t);
        g.globalAlpha = 1;
      }
    }
  }
  // SCAN: the safe tier glows (ice/milk: yours), its gap band is lit faintly; the beam waits
  // dim at the wall, then crosses with its gap.
  if ((st.state === 'scan_tele' || st.state === 'scan_go') && st.safe !== null && st.levels[st.safe]) {
    const L = st.levels[st.safe], gap = scanGap(L);
    g.fillStyle = blink(4) ? rgba(MILK, 0.85) : rgba(ICE, 0.75);
    for (const s of L.spans) g.fillRect(s.x0, s.y - 2, s.x1 - s.x0, 2);
    g.fillStyle = rgba(ICE, 0.1);
    g.fillRect(A.left, gap.y0, A.width, gap.y1 - gap.y0);
    const x0 = Math.round(st.beamX - REG.scan.w / 2);
    g.globalAlpha = st.state === 'scan_tele' ? (blink(8) ? 0.55 : 0.3) : 1;
    beam(g, x0, st.ceilY, REG.scan.w, gap.y0 - st.ceilY, t);
    beam(g, x0, gap.y1, REG.scan.w, A.floorY - gap.y1, t);
    g.globalAlpha = 1;
  }
  // TIER: the marked tier's band burns; a toothed press comes down, or a bar sweeps along it
  if (st.mark && (st.state === 'tier_tele' || st.state === 'tier_crush' || st.state === 'tier_sweep')) {
    const L = st.mark, b = bandOf(L);
    const k = st.state === 'tier_tele' ? Math.min(1, st.t / REG.tier.tele[ph]) : 1;
    g.fillStyle = rgba(FIRE, blink(10) ? 0.16 + 0.2 * k : 0.08 + 0.1 * k);
    g.fillRect(A.left, b.y0, A.width, b.y1 - b.y0);
    g.fillStyle = blink(12) ? rgba(FIRE, 0.95) : rgba(MILK, 0.85);
    for (const s of L.spans) g.fillRect(s.x0, s.y - 2, s.x1 - s.x0, 2);
    if (st.state === 'tier_tele' && st.tierKind === 'crush') press(g, A, Math.round(b.y0 - 20 * (1 - k) - 6), 0.3 + 0.5 * k);
    if (st.state === 'tier_crush') {
      g.fillStyle = rgba(INK, 0.9);
      g.fillRect(A.left, b.y0, A.width, b.y1 - b.y0);
      press(g, A, b.y0 - 6, 1);
      box(g, fire, A.left, b.y1 - 2, A.width, 2);
    }
    if (st.state === 'tier_sweep') beam(g, Math.round(st.beamX - REG.tier.sweepW / 2), b.y0, REG.tier.sweepW, b.y1 - b.y0, t);
  }
  // THE CORE
  drawCore(g, st, t);
  // FACES: brackets close in on the core while the faces are readied
  if (st.state === 'faces_tele') {
    const r = 18 + 8 * (1 - Math.min(1, st.t / REG.faces.tele[ph]));
    brackets(g, Math.round(st.cx), Math.round(st.cy), Math.round(r), Math.round(r), blink(10) ? fire : milk, 6);
  }
  // OPEN: ice brackets round the struck zone, thinning as the window closes
  if (st.open && st.core) {
    const pad = 3 + (blink(6) ? 1 : 0), k = 1 - st.t / Math.max(0.01, REG.open.time[ph]);
    g.globalAlpha = 0.5 + 0.5 * Math.max(0, k);
    const c = st.core;
    brackets(g, Math.round(c.x + c.w / 2), Math.round(c.y + c.h / 2), Math.round(c.w / 2 + pad), Math.round(c.h / 2 + pad), ice, 7);
    g.globalAlpha = 1;
  }
  return true;
};

// The crushing press: a dark bar with fire teeth along its lower edge.
function press(g, A, y, a) {
  g.globalAlpha = Math.max(0, Math.min(1, a));
  box(g, ink, A.left, y, A.width, 6);
  box(g, P.s, A.left, y + 1, A.width, 2);
  for (let x = A.left + 2; x < A.left + A.width - 2; x += 8) { box(g, ink, x - 1, y + 6, 4, 2); box(g, fire, x, y + 6, 2, 1); }
  g.globalAlpha = 1;
}

function drawCore(g, st, t) {
  const ph = Math.max(1, Math.min(3, st.phase)), x = Math.round(st.cx), s = st.state;
  // falling (dying) and fallen (dead), the core sinks to floorY-16: the ledger comes to rest on the
  // floor on its foot instead of sinking into it (the simulation's point is the core, not the book)
  let y = Math.round(st.cy);
  const floor = st.A && st.A.floorY, landed = (s === 'dying' || s === 'dead') && floor && y > floor - (BB - CY) - 2;
  if (landed) y = floor - (BB - CY) - 2;
  // the chains, from the crown ring up to the binding stitches of the ceiling
  if (s !== 'dead' && s !== 'dying') {
    for (const u of [-1, 1]) {
      const cx = x + u * 20, top = Math.min(st.ceilY || 0, y - CY + 7), y1 = y - CY + 7;
      if (y1 > top) {
        box(g, ink, cx - 1, top, 3, y1 - top);
        box(g, P.s, cx, top, 1, y1 - top);
        for (let j = (top & 3); j < y1 - top; j += 4) box(g, P.c, cx, top + j, 1, 1);
      }
    }
  }
  if (s === 'dead') { put(g, R.dead, x, y, false, CX, CY); return; }
  let eye = 'look';
  if (!st.active && s === 'dormant') eye = 'shut';
  if (/_tele$/.test(s) || s === 'curtain_on' || s === 'scan_go' || s === 'faces_fire' || s === 'tier_crush' || s === 'tier_sweep') eye = 'hot';
  if (s === 'transition' || s === 'dying') eye = 'roll';
  const open = st.open || s === 'open_drop';
  let dx = 0;
  if (s === 'transition' || s === 'dying') {
    // Convulsing: a steady stance when motion or flashes are reduced (ANIM-5).
    const calm = ENV_OPTS.reduceFlashes || ENV_OPTS.reduceMotion;
    if (!calm) dx = wrapIndex(t * 30, 2) ? 1 : -1;
  }
  const X = x + dx;
  // the writing arm (faster while an attack is written)
  if (!open && !landed) {
    const qf = wrapIndex(t * (eye === 'hot' ? 14 : 4), 3);
    put(g, R.quill[qf], X, y + (BB - CY) + 2, false, 14, 2);
  }
  if (st.flash > 0 && !ENV_OPTS.reduceFlashes) { put(g, R.flash[ph][open ? 1 : 0], X, y, false, CX, CY); return; }
  put(g, open ? R.open[ph] : R.closed[ph][eye], X, y, false, CX, CY);
}

// The sprite sheet for the art tools (SHEETS in ../../actors.js).
const CLERK_EYES = ['shut', 'look', 'hot', 'roll'];
sheet('clerk', { group: 'boss', file: import.meta.url, hook: 'clerk', ...listSheet(() => R && [1, 2, 3].flatMap(ph => [...CLERK_EYES.map(e => R.closed[ph][e]), R.open[ph], ...R.flash[ph]]).concat([R.dead, ...R.quill]), {
  phase1: span(0, 6), phase2: span(7, 13), phase3: span(14, 20), dead: [21], quill: [22, 23, 24],
}, { anchor: { x: 50, y: 50, base: 'center' } }) });
