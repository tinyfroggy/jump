// THE FOUR WHO STAYED (PROPS.npc, n: { npc, x, bottom }). Presentation only. People, not threats:
// no fire anywhere on them, no burning eyes; each has one small idle life of their own and turns to
// the player when they come close (except the Voice, which is in the wall and cannot turn).
//
//   keeper      (A4)  an old weigh-station keeper under a striped blanket, oil can for the lamp in
//                     hand; tips a drop into nothing, looks up when you come near.
//   attendant   (B4)  the lift attendant on a tall stool by the bell, cap and brass buttons, legs
//                     swinging; nods off, rings the bell for nobody now and then.
//   technician  (C2)  stocky, apron of tools, headset with one ear cup, goggles up on the brow,
//                     working at an index card with a driver; stops and stares when you speak.
//   conduit     (C6)  a length of translucent pipe in its niche: inside, a face and many hands
//                     pressed flat against the glass, the mouth murmuring, a bubble rising.
import { PROPS, onInit } from '../actors.js';
import { P, paint, put, ink } from './kit.js';

const N = {};

// --- the Keeper -----------------------------------------------------------------------------------
// o: { br: 0|1 breath, tip: 0|1 can tipped, up: 0|1 looking up at you }
function keeper(o) {
  return paint(28, 34, b => {
    const s = o.br; // the shoulders rise with the breath
    // thin legs in wrapped trousers, heavy boots
    b.rect(9, 26, 2, 6, P.d).rect(14, 26, 2, 6, P.d).set(9, 28, P.n).set(14, 29, P.n);
    b.rect(7, 31, 5, 2, P.k).rect(14, 31, 5, 2, P.k).set(7, 31, P.s).set(14, 31, P.s);
    // the long coat, the back bent over, the hem ragged
    b.poly([5, 15 - s, 15, 13 - s, 19, 27, 4, 27], P.n);
    b.line(5, 16 - s, 4, 26, P.o, 1).line(12, 17, 11, 26, P.d, 1).line(16, 18, 17, 26, P.d, 1);
    for (let x = 4; x < 19; x += 3) b.set(x, 27, P.n).set(x + 1, 27, P.d);
    // the blanket over the back and head: worn wool, a wine stripe; the head pushed forward
    b.oval(9, 13 - s, 6, 4.5, P.o);
    b.oval(16, 8 - s, 4, 5, P.o);
    b.line(3, 14 - s, 17, 8 - s, P.u, 1).line(4, 15 - s, 17, 9 - s, P.t, 1);
    b.oval(8, 11 - s, 3.5, 1.5, P.e, true).oval(15, 4 - s, 2, 1, P.e, true);
    b.line(4, 17 - s, 13, 17 - s, P.d, 1);
    // the face in the blanket's opening: long, hollow-cheeked, the eye sunk, a grey stubble
    const fy = 6 - s + (o.up ? -1 : 0);
    b.rect(18, fy, 4, 7, P.p).rect(19, fy, 3, 3, P.a).rect(18, fy, 1, 7, P.v);
    b.set(19, fy + 4, P.r).set(19, fy + 5, P.r); // the hollow under the cheekbone
    b.set(22, fy + 2, P.a).set(22, fy + 3, P.a).set(23, fy + 3, P.p).set(22, fy + 4, P.r); // the long nose
    b.set(20, fy + (o.up ? 1 : 2), ink).set(21, fy + (o.up ? 0 : 1), P.v).set(20, fy + (o.up ? 0 : 1), P.v); // the sunk eye
    b.rect(19, fy + 6, 3, 2, P.c).set(21, fy + 6, P.v).set(20, fy + 7, P.b); // stubble, the mouth a line
    // the arm, bony hand, and the oil can for the lamp (worn gold where it is held)
    b.line(14, 16 - s, 19, 20, P.n, 2).rect(19, 20, 2, 2, P.p).set(20, 20, P.a);
    const cx = 18, cy = 22;
    if (!o.tip) {
      b.rect(cx, cy, 5, 4, P.s).rect(cx, cy, 1, 4, P.b).rect(cx + 1, cy, 3, 1, P.c);
      b.line(cx + 4, cy + 1, cx + 7, cy - 2, P.b, 1);
    } else {
      b.poly([cx, cy, cx + 4, cy - 1, cx + 5, cy + 3, cx + 1, cy + 4], P.s);
      b.line(cx, cy, cx + 1, cy + 4, P.b, 1).line(cx + 5, cy + 1, cx + 8, cy + 2, P.b, 1);
      b.set(cx + 8, cy + 4, P.e); // a drop for a lamp that is not here
    }
    b.set(cx + 2, cy - 1, P.g);
    b.outline(ink).underside(ink);
  });
}

// --- the Lift Attendant ---------------------------------------------------------------------------
// o: { sw: 0..2 leg swing, nod: 0|1, ring: 0|1|2 }
function attendant(o) {
  return paint(30, 35, b => {
    // the bell, hung from a bracket on its post, a pull cord down to the hand
    const bt = o.ring === 2 ? 1 : o.ring === 1 ? -1 : 0;
    b.line(25, 9, 25, 33, P.k, 1).rect(23, 33, 5, 2, P.k).line(21, 9, 25, 9, P.k, 1).set(25, 9, P.s);
    b.line(21, 10, 21 + bt, 11, P.k, 1);
    b.poly([19 + bt, 16, 21 + bt, 11, 22 + bt, 11, 24 + bt, 16], P.e);
    b.rect(18 + bt, 16, 7, 1, P.o).set(20 + bt, 12, P.q).set(20 + bt, 13, P.q).set(21 + bt * 2, 17, P.s);
    b.line(21 + bt, 18, o.ring ? 21 : 20, o.ring ? 17 : 21, P.e, 1); // the cord
    // the tall stool
    b.line(8, 22, 6, 34, P.s, 1).line(16, 22, 18, 34, P.s, 1).line(12, 22, 12, 34, P.k, 1);
    b.rect(7, 29, 11, 1, P.k);
    b.rect(5, 20, 14, 2, P.o).rect(5, 20, 14, 1, P.e);
    // the long legs, dangling, one swinging
    const sw = [0, 1, 2][o.sw];
    b.line(10, 19, 16, 20, P.d, 2).line(16, 21, 15 + sw, 28, P.d, 2);
    b.rect(14 + sw, 28, 4, 2, P.k).set(17 + sw, 28, P.s);
    b.line(9, 20, 12, 21, P.d, 2).line(12, 22, 11, 28, P.d, 2).rect(10, 28, 4, 2, P.k);
    // the jacket: cloth the colour of the old metal, brass buttons
    const hy = o.nod ? 1 : 0;
    b.rect(8, 10, 7, 10, P.s).rect(8, 10, 1, 10, P.b).rect(14, 11, 1, 9, P.k);
    b.set(12, 12, P.q).set(12, 15, P.q).set(12, 18, P.q);
    b.rect(8, 18, 7, 1, P.k);
    // the arm: resting on the knee, or up at the bell
    if (o.ring) {
      b.line(13, 11, 17, 14, P.s, 2).line(17, 14, 19, 17, P.s, 2);
      b.rect(19, 16, 2, 2, P.a).set(20, 16, P.w);
      if (o.ring === 2) b.set(17, 12, P.q).set(26, 13, P.q).set(27, 14, P.e); // the ring of it
    } else {
      b.line(13, 11, 15, 16, P.s, 2).line(15, 16, 17, 18, P.s, 2).rect(17, 18, 2, 2, P.a);
      b.set(18, 18, P.c); // the thin ring on the finger
    }
    // the head: long face, big ears, cap with a peak, eyes heavy
    b.rect(9, 3 + hy, 6, 7, P.a).rect(9, 3 + hy, 1, 7, P.p).set(8, 6 + hy, P.p).set(8, 7 + hy, P.r);
    b.rect(10, 9 + hy, 4, 1, P.p);
    b.set(15, 6 + hy, P.a).set(15, 7 + hy, P.p); // the nose
    b.line(12, 6 + hy, 13, 6 + hy, o.nod ? P.v : ink, 1).line(12, 5 + hy, 13, 5 + hy, P.v, 1).set(11, 7 + hy, P.p); // heavy lids, a sag under
    b.set(13, 8 + hy, P.v);
    b.rect(8, 0 + hy, 7, 3, P.s).rect(8, 2 + hy, 7, 1, P.b).rect(12, 3 + hy, 5, 1, ink).set(9, 0 + hy, P.c);
    b.set(13, 1 + hy, P.q); // the cap badge
    b.outline(ink).underside(ink);
  });
}

// --- the Technician -------------------------------------------------------------------------------
// o: { work: 0..2 the driver at the card, look: 0|1 looking up, br: 0|1 }
function technician(o) {
  return paint(28, 31, b => {
    const s = o.br;
    // boots, trousers
    b.rect(7, 28, 5, 2, P.k).rect(14, 28, 5, 2, P.k).set(7, 28, P.s).set(14, 28, P.s);
    b.rect(8, 21, 3, 7, P.d).rect(15, 21, 3, 7, P.d).rect(8, 20, 10, 2, P.d);
    // the stocky body: broad shoulders in a work shirt, a leather apron to the knee
    b.poly([4, 11 - s, 21, 11 - s, 20, 22, 6, 22], P.b);
    b.line(4, 11 - s, 6, 21, P.c, 1);
    b.rect(8, 13, 10, 11, P.o).rect(8, 13, 1, 11, P.e).rect(8, 23, 10, 1, P.n).rect(17, 14, 1, 9, P.n);
    b.line(8, 13, 10, 10 - s, P.n, 1).line(17, 13, 16, 10 - s, P.n, 1); // apron straps
    b.rect(10, 18, 6, 2, P.n).set(11, 17, P.l).set(13, 16, P.c).set(14, 17, P.e); // tool handles over the pocket lip
    // the head: square, close-cropped, goggles pushed up on the brow, a headset with one ear cup
    const ly = o.look ? -1 : 0, hy = 1 - s + ly;
    b.rect(10, hy + 1, 8, 8, P.a).rect(10, hy + 1, 1, 8, P.p).rect(11, hy + 7, 7, 2, P.p);
    b.rect(10, hy, 8, 2, P.d).set(18, hy + 1, P.d); // cropped hair
    b.rect(10, hy + 1, 9, 1, P.k); // the goggle strap, up in the hair
    b.rect(13, hy - 1, 2, 2, P.c).rect(16, hy - 1, 2, 2, P.c).set(13, hy - 1, P.l).set(16, hy - 1, P.l).set(14, hy, P.b).set(17, hy, P.b);
    b.rect(8, hy + 3, 3, 5, P.k).rect(9, hy + 4, 1, 3, P.b).set(8, hy + 3, P.s); // the ear cup
    b.line(9, hy + 8, 7, 12 - s, P.k, 1).set(7, 13 - s, P.k); // its cord
    b.set(16, hy + (o.look ? 4 : 5), ink).set(17, hy + 4, P.v); // the eye (down at the work, or up at you)
    b.set(19, hy + 5, P.a).set(19, hy + 6, P.p); // the nose
    b.rect(15, hy + 8, 3, 1, P.v); // the mouth, set
    b.set(12, hy + 8, P.c).set(14, hy + 9, P.c); // stubble
    // the forearms, sleeves rolled, the index card held up, the driver at it
    const wk = [0, 1, -1][o.work], cy = o.look ? 17 : 14;
    b.line(18, 13, 21, cy + 1, P.b, 2).line(21, cy + 2, 22, cy + 3, P.a, 2);
    b.rect(21, cy - 2, 4, 5, P.q).rect(21, cy - 2, 1, 5, P.e).line(22, cy - 1, 24, cy - 1, P.e, 1).line(22, cy + 1, 23, cy + 1, P.e, 1); // the card
    b.line(5, 13, 6, 17, P.b, 2).line(7, 18, 13, 19, P.a, 2);
    if (!o.look) b.line(14, 18, 20, cy + wk, P.l, 1).set(14, 18, P.n).set(20, cy + wk, P.c); // the driver
    b.outline(ink).underside(ink);
  });
}

// --- the Voice in the Conduit ---------------------------------------------------------------------
// The glass is translucent (the niche shows through it); what is inside is not, and it is cold: a
// drowned pallor, no warm accent anywhere.
const GLASS = 'rgba(132,146,161,0.30)', MURK = 'rgba(38,42,63,0.78)', SHEEN = 'rgba(185,194,196,0.6)';
const COLD = { a: '#c9b9ae', w: '#e6ddcc', p: '#9c8a8c', v: '#5c4a5a', d: '#34203a' }; // drowned flesh
// o: { m: 0..3 the mouth, h: 0..1 hands slid, bub: 0..5 bubble height }
function conduit(o) {
  return paint(26, 34, b => {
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
  });
}

onInit(() => {
  N.keeper = [];
  for (const br of [0, 1]) for (const tip of [0, 1]) for (const up of [0, 1]) N.keeper[br * 4 + tip * 2 + up] = keeper({ br, tip, up }).canvas();
  N.attendant = [];
  for (const sw of [0, 1, 2]) for (const nod of [0, 1]) for (const ring of [0, 1, 2]) N.attendant[sw * 6 + nod * 3 + ring] = attendant({ sw, nod, ring }).canvas();
  N.technician = [];
  for (const work of [0, 1, 2]) for (const look of [0, 1]) for (const br of [0, 1]) N.technician[work * 4 + look * 2 + br] = technician({ work, look, br }).canvas();
  N.conduit = [];
  for (let m = 0; m < 4; m++) for (const h of [0, 1]) for (let bub = 0; bub < 6; bub++) N.conduit[m * 12 + h * 6 + bub] = conduit({ m, h, bub }).canvas();
});

// How close the player stands (px, centre to centre) and on which side.
function near(world, n) {
  const p = world.player;
  if (!p) return { d: Infinity, left: false };
  const px = p.x + (p.w || 0) / 2;
  return { d: Math.abs(px - n.x), left: px < n.x };
}

PROPS.npc = (g, world, n, t) => {
  if (!N.keeper) return false;
  const id = n.npc, ph = n.x * 0.013; // each person keeps their own time
  const { d, left } = near(world, n), close = d < 44, x = Math.round(n.x), y = Math.round(n.bottom);
  if (id === 'keeper') {
    const br = Math.floor(t * 0.9 + ph) % 2, cyc = (t * 0.25 + ph) % 1, tip = !close && cyc > 0.8 ? 1 : 0;
    put(g, N.keeper[br * 4 + tip * 2 + (close ? 1 : 0)], x, y, left, 12, 34);
    return true;
  }
  if (id === 'attendant') {
    const cyc = (t * 0.16 + ph) % 1;
    const ring = cyc > 0.9 ? (Math.floor(t * 8) % 2 ? 2 : 1) : 0;
    const nod = !close && !ring && cyc > 0.35 && cyc < 0.7 ? 1 : 0;
    const sw = nod ? 0 : [0, 1, 2, 1][Math.floor(t * 2.2 + ph) % 4];
    put(g, N.attendant[sw * 6 + nod * 3 + ring], x, y, left, 12, 35);
    return true;
  }
  if (id === 'technician') {
    const look = close ? 1 : 0, br = Math.floor(t * 1.1 + ph) % 2;
    const work = look ? 0 : [0, 1, 2, 1, 0, 0][Math.floor(t * 5 + ph) % 6];
    put(g, N.technician[work * 4 + look * 2 + br], x, y, left, 13, 31);
    return true;
  }
  if (id === 'conduit') {
    const m = close ? Math.floor(t * 7) % 4 : Math.floor(t * 2.5 + ph) % 4;
    const h = Math.floor(t * 0.5 + ph) % 2, bub = Math.floor(t * 3 + ph) % 6;
    put(g, N.conduit[m * 12 + h * 6 + bub], x, y, false, 13, 34);
    return true;
  }
  return false;
};
