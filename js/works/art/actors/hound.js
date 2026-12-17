// The bell is carried in a cradle of spine. Its cracked lip opens like a second mouth.
// Gait (timing in ../astra/foe-motion.js houndPose, which picks the state/frame from the foe's
// real speed and travelled distance): walk is a 6-frame diagonal trot — near-hind with far-front,
// far-hind with near-front half a cycle later — with a 1 px body dip, a head nod, and the tail,
// procession cloth and bell swaying a beat behind the stride. Rush is a separate 4-frame gallop
// (gathered, front plant, extended suspension, hind drive). Crouch deepens over its 0.55 s
// telegraph; leap covers the nav-jump arc (rising tucked, falling reaching). Canonical states:
// idle (alias watch), walk (alias stalk), gallop (alias rush), crouch, leap, recover.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, sheet, spriteSheet } from '../actors.js';
import { paint, P, put, cord, box, ink } from '../astra/cast.js';
import { houndPose, houndCrouchTime } from '../astra/foe-motion.js';
import { ENV_OPTS } from '../../../env/env.js';

const fur = '#292135',
  slate = '#47415a',
  ash = '#82768b';
const rust = '#633039',
  bronze = '#ad633a',
  gilt = '#ebac52',
  light = '#ffdf89';
const bone = '#e4c194',
  shadow = '#936054',
  scar = '#a72a39',
  silk = '#e64a42';

function bell(b, x, y, hot, tilt) {
  // Tilt the crown while keeping the rim seated in the saddle.
  const u = x + tilt;
  b.oval(u, y - 18, 3, 4, bronze).oval(u, y - 18, 2, 3, ink);
  b.line(u - 2, y - 20, u, y - 22, light);
  b.poly(
    [x - 10, y, x - 7, y - 5, u - 6, y - 13, u - 3, y - 17, u + 3, y - 17, u + 6, y - 13, x + 7, y - 5, x + 11, y],
    rust
  );
  b.poly([x - 8, y - 2, u - 5, y - 13, u - 3, y - 16, u + 2, y - 16, x + 4, y - 3], bronze);
  b.line(u - 3, y - 14, x - 5, y - 4, gilt, 2).line(u - 3, y - 13, x - 4, y - 9, light);
  b.line(u + 4, y - 13, x + 6, y - 5, bronze);
  for (const h of [13, 5]) {
    const c = h === 13 ? u : x,
      r = h === 13 ? 5 : 7;
    b.rect(c - r, y - h, 2 * r + 1, 2, rust)
      .line(c - r, y - h, c + r, y - h, gilt)
      .rect(c - r + 1, y - h, 3, 1, light);
  }
  for (const d of [-1, 1]) {
    const a = x + d * 5;
    b.oval(a, y - 8, 2, 3, rust)
      .oval(a, y - 8, 1, 2, '#265351')
      .set(a, y - 9, '#9abfa0');
    b.set(a - 1, y - 10, light).set(a + 1, y - 7, gilt);
  }
  b.oval(x, y - 1, 11, 3, ink)
    .oval(x, y - 2, 11, 2, bronze)
    .line(x - 9, y - 3, x + 5, y - 3, gilt);
  b.oval(x, y, 10, 2, ink).oval(x, y, 8, 1, hot ? P.f : scar);
  b.line(x, y, x - tilt, y + 4, ink, 3)
    .oval(x - tilt, y + 4, 2, 2, hot ? P.g : bronze)
    .set(x - tilt - 1, y + 3, light);
  b.line(u + 2, y - 16, u, y - 10, ink, 2)
    .line(u, y - 10, x + 3, y - 8, ink, 2)
    .line(x + 3, y - 8, x, y - 1, ink, 2);
  b.line(u + 1, y - 14, u, y - 10, hot ? P.g : scar).line(u, y - 10, x + 3, y - 8, hot ? P.m : silk);
  b.line(x + 3, y - 8, x, y - 1, hot ? P.f : scar);
}

// One leg from its hip/shoulder anchor. dx is the foot's offset from the anchor (the gait tables
// below), lift raises the foot off the 62 px ground line while it swings, bend folds the front
// knee for the crouch. The ground line stays fixed while the body bobs above it, so a planted
// foot does not travel with the body.
function leg(b, x, y, hind, far, dx, lift, bend = 0) {
  const foot = x + dx + (hind ? -4 : 2),
    ground = 62 - lift;
  const knee = x + (hind ? 5 : -2) + Math.round(dx / 2) + (hind ? 0 : Math.round(lift / 2) + bend * 2),
    hock = hind ? foot - 3 : foot - 1,
    hockY = ground - 4;
  const joint = Math.min(y + 7 + bend * 2, hockY);
  const thigh = far ? fur : slate,
    shin = far ? rust : shadow;
  b.line(x, y, knee, joint, ink, 7)
    .line(knee, joint, hock, hockY, ink, 4)
    .line(hock, hockY, foot, ground, ink, 3);
  b.line(x, y, knee, joint, thigh, 5)
    .line(knee, joint, hock, hockY, shin, 2)
    .line(hock, hockY, foot, ground, shin);
  b.rect(foot - 1, ground - 2, 5, 3, thigh).line(foot + 1, ground - 2, foot + 4, ground, shin);
  if (!far) {
    b.line(x + 1, y, knee + 1, joint - 1, ash).line(knee, joint, hock, hockY, bone);
    b.rect(hock - 1, hockY, 4, 2, bronze).set(hock, hockY, light);
    for (let i = 0; i < 3; i++) b.set(foot + i * 2, ground, bone);
  }
}

function skull(b, x, y, gape, hot) {
  const tooth = hot ? P.m : bone;
  // The paired branches grow back over the ears.
  for (const d of [-3, 1]) {
    const a = x + d;
    b.line(a, y - 3, a - 6, y - 12, ink, 3).line(a - 6, y - 12, a - 7, y - 17, shadow, 2);
    b.line(a - 6, y - 12, a - 11, y - 15, shadow, 2).line(a - 10, y - 14, a - 13, y - 20, bone);
    b.line(a, y - 3, a - 6, y - 12, bronze, 2).line(a - 2, y - 7, a - 6, y - 12, gilt);
    b.line(a - 6, y - 12, a - 6, y - 18, bone).line(a - 3, y - 9, a - 2, y - 14, light);
  }
  b.poly([x - 7, y - 1, x - 12, y - 10, x - 3, y - 6, x + 3, y - 4, x + 10, y + 1, x + 9, y + 5, x - 3, y + 7], fur);
  b.line(x - 10, y - 8, x - 5, y - 4, scar, 2);
  const jaw = y + 5 + gape;
  b.poly([x - 5, y + 2, x + 9, y + 3, x + 7, jaw, x - 2, jaw + 1], ink);
  b.line(x - 3, y + 5, x + 6, jaw, silk, 2).line(x - 4, y + 5, x + 6, jaw + 1, shadow, 2);
  b.line(x - 2, y + 6, x + 6, jaw + 1, bone).line(x + 6, jaw + 1, x + 8, jaw - 1, tooth);
  for (let j = 0; j < 4; j++) b.line(x + j * 2, y + 3, x + j * 2, y + 4 + (j % 2), tooth);
  b.poly(
    [x - 7, y - 4, x - 3, y - 7, x + 3, y - 5, x + 6, y, x + 11, y + 1, x + 10, y + 4, x + 1, y + 3, x - 3, y + 5],
    shadow
  );
  b.poly(
    [x - 6, y - 4, x - 2, y - 6, x + 3, y - 5, x + 6, y, x + 11, y + 1, x + 10, y + 3, x + 2, y + 2, x - 4, y + 4],
    bone
  );
  b.line(x - 3, y - 6, x + 2, y - 5, P.m).line(x + 4, y - 2, x + 9, y + 1, P.w);
  b.oval(x, y, 4, 3, ink).line(x - 3, y - 2, x + 2, y, P.v);
  b.line(x - 2, y - 1, x + 2, y, hot ? P.g : P.f).set(x + 1, y, P.m);
  b.rect(x + 9, y + 1, 3, 2, ink)
    .set(x + 6, y + 1, shadow)
    .line(x + 3, y + 3, x + 3, y + 7, tooth);
  b.line(x - 5, y - 3, x - 4, y + 2, bronze).set(x - 5, y - 3, light);
  if (hot) b.line(x - 2, y - 1, x - 12, y - 3, P.f).line(x + 1, y, x - 4, y - 1, P.m);
}

// --- gait tables -------------------------------------------------------------------------------
// Walk, one leg's cycle: plant ahead, stance back under the body, push off behind, then swing
// forward folded. The diagonal pair shares a phase; the other pair is three frames behind.
// Stance covers frames 0-2 (half the cycle), 9 px of foot travel against the 18 px stride.
const WALK_DX = [6, 2, -3, -2, 2, 5];
const WALK_LIFT = [0, 0, 0, 2, 3, 1];
const WALK_BOB = [0, 1, 1, 0, 1, 1]; // body dips 1 px as each diagonal pair passes under
const WALK_HEAD = [0, 1, 0, 0, 1, 0]; // head nods 1 px with each pair
const WALK_BELL = [1, 2, 0, -1, -2, 0];
// Gallop and leap share the anchor-pair shape: front pair and hind pair move together (the far
// leg of each pair lagging by a couple of px for depth), the anchors gather and extend with the
// spine. mid/hip/neck are the body-line heights; fX/hX the front/hind anchors.
const GALLOP = [
  { mid: 43, hip: 46, neck: 44, fDx: -4, fLift: 4, hDx: 5, hLift: 1, fX: 51, hX: 34, headX: 64, headDy: -1, gape: 4, tailSlope: 0.7, bellTilt: -3 },
  { mid: 45, hip: 44, neck: 47, fDx: 3, fLift: 0, hDx: -2, hLift: 2, fX: 57, hX: 31, headX: 66, headDy: 1, gape: 5, tailSlope: 0.9, bellTilt: -1 },
  { mid: 43, hip: 42, neck: 44, fDx: 8, fLift: 3, hDx: -7, hLift: 3, fX: 58, hX: 27, headX: 68, headDy: 1, gape: 6, tailSlope: 1.1, bellTilt: 2 },
  { mid: 46, hip: 45, neck: 43, fDx: -1, fLift: 2, hDx: 1, hLift: 0, fX: 54, hX: 29, headX: 65, headDy: 0, gape: 4, tailSlope: 0.8, bellTilt: 0 },
];
const LEAP = [
  { mid: 42, hip: 44, neck: 41, fDx: 2, fLift: 9, hDx: -6, hLift: 5, fX: 54, hX: 31, headX: 64, headDy: -2, gape: 5, tailSlope: 1, bellTilt: -2 },
  { mid: 44, hip: 42, neck: 46, fDx: 8, fLift: 4, hDx: -3, hLift: 8, fX: 58, hX: 30, headX: 67, headDy: 2, gape: 6, tailSlope: 0.8, bellTilt: 1 },
  { mid: 42, hip: 43, neck: 40, fDx: 5, fLift: 7, hDx: -8, hLift: 4, fX: 56, hX: 29, headX: 65, headDy: -3, gape: 5, tailSlope: 1.1, bellTilt: -1 },
  { mid: 45, hip: 43, neck: 47, fDx: 9, fLift: 3, hDx: -6, hLift: 6, fX: 59, hX: 29, headX: 68, headDy: 2, gape: 7, tailSlope: 0.9, bellTilt: 2 },
];
const BREATH = [0, 1, 1, 0];
const BELL_IDLE = [-1, 0, 1, 0];

// Leg anchors at rest: far legs sit a few px inside the near pair so both read against the ribs.
const stanceLegs = (nearDx, farDx, nearBend = 0, farBend = 0) => ({
  nearHind: { x: 30, dx: nearDx, lift: 0, bend: nearBend },
  farHind: { x: 36, dx: farDx, lift: 0, bend: farBend },
  nearFront: { x: 55, dx: nearDx, lift: 0, bend: nearBend },
  farFront: { x: 51, dx: farDx, lift: 0, bend: farBend },
});
const pairLegs = (q, farDxOff, farLiftOff) => ({
  nearHind: { x: q.hX, dx: q.hDx, lift: q.hLift },
  farHind: { x: q.hX + 5, dx: q.hDx + farDxOff, lift: q.hLift + farLiftOff },
  nearFront: { x: q.fX, dx: q.fDx, lift: q.fLift },
  farFront: { x: q.fX - 4, dx: q.fDx - farDxOff, lift: q.fLift + farLiftOff },
});

function poseFor(state, i) {
  if (state === 'walk') {
    const p = ((i % 6) + 6) % 6, a = p, b = (p + 3) % 6;
    const mid = 43 + WALK_BOB[p];
    return {
      mid, hip: mid + 1, neck: mid - 4 + WALK_HEAD[p], headX: 61, headDy: 0, gape: 0, hot: false,
      bellTilt: WALK_BELL[p], tailSlope: 1.5, tailPhase: p * 0.9, tailAmp: 1.5,
      legs: {
        nearHind: { x: 30, dx: WALK_DX[a], lift: WALK_LIFT[a] },
        farFront: { x: 51, dx: WALK_DX[a], lift: WALK_LIFT[a] },
        farHind: { x: 36, dx: WALK_DX[b], lift: WALK_LIFT[b] },
        nearFront: { x: 55, dx: WALK_DX[b], lift: WALK_LIFT[b] },
      },
    };
  }
  if (state === 'gallop' || state === 'leap') {
    const table = state === 'gallop' ? GALLOP : LEAP;
    const q = table[((i % table.length) + table.length) % table.length];
    return {
      ...q, hot: true, headDy: q.headDy, tailPhase: i * 1.1, tailAmp: 1, neckExt: state === 'leap' || i % 4 === 1 || i % 4 === 2,
      legs: pairLegs(q, 2, 1),
    };
  }
  if (state === 'crouch') {
    const f = ((i % 8) + 8) % 8, stage = Math.min(3, f), d = stage / 3;
    const tremble = f >= 4 ? (f % 2 ? 1 : -1) : 0;
    const mid = 45 + Math.round(5 * d);
    return {
      mid, hip: 47 - Math.round(4 * d), neck: 46 + Math.round(4 * d), headX: 61 + Math.round(2 * d), headDy: 0,
      gape: 1 + Math.round(2 * d), hot: true, bellTilt: 2 + tremble, tailSlope: 1.4, tailPhase: f * 0.4, tailAmp: 0.5,
      legs: {
        nearHind: { x: 28, dx: -2 - Math.round(2 * d), lift: 0, bend: stage },
        farHind: { x: 34, dx: -1 - Math.round(2 * d), lift: 0, bend: stage },
        nearFront: { x: 57, dx: 3, lift: 0, bend: stage },
        farFront: { x: 52, dx: 2, lift: 0, bend: stage },
      },
    };
  }
  if (state === 'recover') {
    const f = ((i % 4) + 4) % 4, mid = 50 + BREATH[f];
    return {
      mid, hip: mid + 1, neck: mid + 3, headX: 60, headDy: 1, gape: 1, hot: false,
      bellTilt: BELL_IDLE[f] - 1, tailSlope: 0.25, tailPhase: f, tailAmp: 0.5,
      legs: stanceLegs(1, -1),
    };
  }
  // idle (and the old watch): feet planted staggered, breathing only.
  const f = ((i % 4) + 4) % 4, mid = 43 + BREATH[f];
  return {
    mid, hip: mid + 1, neck: mid - 4 + (f === 2 ? 1 : 0), headX: 61, headDy: 0, gape: 0, hot: false,
    bellTilt: BELL_IDLE[f], tailSlope: 1.5, tailPhase: f * 0.8, tailAmp: 1,
    legs: stanceLegs(2, -2),
  };
}

const STATE_ALIAS = { watch: 'idle', stalk: 'walk', rush: 'gallop' };
const STATE_FRAMES = { idle: 4, walk: 6, gallop: 4, crouch: 8, leap: 4, recover: 4 };
const canonical = state => STATE_ALIAS[state] || (STATE_FRAMES[state] ? state : 'idle');

function houndFrame(state, i) {
  const q = poseFor(canonical(state), i);
  return paint(88, 64, (b) => {
    // Segmented tail, with strips of the procession cloth caught on the tip.
    let px = 32,
      py = q.hip;
    for (let j = 1; j <= 14; j++) {
      const tx = 32 - 2 * j,
        ty = Math.round(q.hip - Math.sin(j * 0.33) * 5 - j * q.tailSlope + Math.sin(j * 0.45 - q.tailPhase) * q.tailAmp);
      b.line(px, py, tx, ty, ink, 4)
        .line(px, py, tx, ty, j % 2 ? shadow : bone, 2)
        .set(tx, ty - 1, light);
      px = tx;
      py = ty;
    }
    b.line(px, py, px + 5, py + 7, scar, 3).line(px + 4, py + 6, px, py + 11, silk);
    const L = q.legs;
    leg(b, L.farHind.x, q.hip, true, true, L.farHind.dx, L.farHind.lift, L.farHind.bend);
    leg(b, L.farFront.x, q.neck + 3, false, true, L.farFront.dx, L.farFront.lift, L.farFront.bend);
    b.line(32, q.hip, 54, q.neck, fur, 12).oval(32, q.hip, 8, 7, slate).oval(52, q.neck, 9, 9, fur);
    b.line(32, q.hip - 6, 54, q.neck - 7, ash, 2);
    b.oval(44, q.mid, 10, 7, ink).oval(45, q.mid, 8, 5, scar);
    for (let j = 0; j < 5; j++) {
      const x = 36 + j * 3,
        h = q.mid + Math.round(Math.sin(j * 0.7) * 3);
      b.line(x, q.mid - 5, x + 2, h, shadow, 2).line(x + 2, h, x + 1, h + 4, shadow, 2);
      b.line(x, q.mid - 5, x + 2, h, bone).line(x + 2, h, x + 1, h + 3, bone);
    }
    leg(b, L.nearHind.x, q.hip, true, false, L.nearHind.dx, L.nearHind.lift, L.nearHind.bend);
    leg(b, L.nearFront.x, q.neck + 4, false, false, L.nearFront.dx, L.nearFront.lift, L.nearFront.bend);
    if (q.neckExt) b.line(54, q.neck, 64, q.neck, fur, 9);
    for (let j = 0; j < 5; j++) {
      const x = 54 + j * 2,
        h = q.neck - 10 + j;
      b.poly([x, h, x + 5, h + 7, x - 5, h + 14, x - 1, h + 8, x - 7, h + 11], j % 2 ? slate : fur);
      b.line(x, h, x - 4, h + 7, ash);
    }
    for (let j = 0; j < 3; j++) {
      const end = 10 + j * 5,
        h = q.mid - 9 + j * 4 + Math.round(Math.sin(j * 1.3 + q.tailPhase) * 1.5);
      b.poly(
        [49, q.neck - 7, 30, q.mid - 6 + j * 3, end, h, end + 6, h - 1, end - 3, h - 5, 33, q.mid - 12 + j * 3],
        j === 1 ? scar : P.t
      );
      b.line(end - 3, h - 5, 31, q.mid - 12 + j * 3, silk);
    }
    b.line(24, q.hip - 3, 30, q.mid - 10, bronze, 3).line(27, q.hip - 4, 36, q.mid - 11, gilt);
    b.line(50, q.mid - 10, 54, q.neck + 6, bronze, 3).line(49, q.mid - 10, 53, q.neck + 6, gilt);
    bell(b, 34, q.mid - 9, q.hot, q.bellTilt);
    for (let j = 0; j <= 10; j++) {
      const h = Math.round(q.mid - 9 + ((q.neck - q.mid) * j) / 10 + 4 * Math.sin((j * Math.PI) / 10));
      b.oval(44 + j, h, 1, 1, ink).set(44 + j, h, j % 2 ? gilt : bronze);
    }
    skull(b, q.headX, q.neck + q.headDy, q.gape, q.hot);
  })
    .outline(ink)
    .canvas();
}

const frames = new Map();
export function houndSprite(state, i) {
  const s = canonical(state), n = STATE_FRAMES[s], f = ((i % n) + n) % n;
  const key = s + f;
  if (!frames.has(key)) frames.set(key, houndFrame(s, f));
  return frames.get(key);
}

FOES.wk_hound = (g, e) => {
  const pose = houndPose(e, ENV_OPTS.reduceMotion);
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h);
  if (pose.state === 'gallop' && !ENV_OPTS.reduceMotion) {
    for (let j = 0; j < 5; j++) {
      const u = (j * 7 + pose.frame * 4) % 26;
      const px = x - e.dir * (16 + u),
        py = y - 2 - Math.round((u * (j + 1)) / 10);
      cord(g, j % 2 ? P.f : gilt, px, py, px + e.dir * (6 - j), py + 1);
    }
  }
  put(g, houndSprite(pose.state, pose.frame), x, y, e.dir < 0);
  if (pose.state === 'crouch') {
    const r = ENV_OPTS.reduceMotion ? 12 : Math.round(19 - 9 * Math.min(1, e.t / houndCrouchTime()));
    const cx = x - 10 * e.dir;
    const h = y - 45;
    for (const d of [-1, 1]) {
      cord(g, ink, cx + d * 5, h, cx + d * 10, h - 5, 2);
      cord(g, P.g, cx + d * 5, h, cx + d * 10, h - 5);
    }
    cord(g, P.f, cx, h - 1, cx, h - 8, 2);
    cord(g, P.m, cx, h - 2, cx, h - 6);
    for (const d of [-1, 1]) {
      cord(g, P.f, cx + d * r, y - 38, cx + d * (r + 3), y - 34, 2);
      cord(g, P.g, cx + d * (r + 3), y - 34, cx + d * (r + 3), y - 29);
      box(g, P.m, cx + d * r, y - 38);
    }
  }
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) {
      cord(g, P.m, x + d * 3, y - 14, x + d * 9, y - 18);
      cord(g, P.m, x + d * 3, y - 10, x + d * 9, y - 6);
    }
  }
  return true;
};

FOES.wk_hound.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.45) return true;
  const k = deadT / 0.45,
    x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h);
  g.save();
  g.globalAlpha *= 1 - k * k;
  const img = houndSprite('recover', 0);
  const drop = ENV_OPTS.reduceMotion ? 0 : Math.round(32 * k * k);
  g.beginPath();
  g.rect(x - 45, y - 64, 90, 64);
  g.clip();
  put(g, img, x, y + drop, e.dir < 0);
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_hound', { group: 'foe', file: import.meta.url, hook: 'wk_hound', ...spriteSheet(houndSprite, STATE_FRAMES, { aliases: STATE_ALIAS }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_hound', (e) => houndPose(e, ENV_OPTS.reduceMotion));
