// The Unending Works: three extra foes (MV-04, after the user chose the Astra cast as the default
// and kept the Claude cast's Carrier, Tracker and Conduit voice as new enemies). Each has its own
// small behaviour, built from the same parts as the proven chapter kinds (moveBody, fireHostile,
// the shared hit / pogo / hook / deflection rules), so every weapon works on it without special
// cases. Every attack is telegraphed.
//   hanged (h)  THE HANGED    sewn into a sack on a chain under the ceiling. Stand under it and it
//                             shivers (its eyes open) for 0.4 s, then drops on its chain to the
//                             floor (or its chain's length), hangs there, and is winched back up.
//                             Contact hurts; 2 HP; regrows after 4.5 s. A pogo target when low.
//   flayer (f)  THE FLAYER    a flying head on an opened ribcage. Drifts after you like a tracker,
//                             then holds still and stares (0.5 s), lunges in a straight line, and
//                             sags spent for 0.8 s: harmless and open while spent. 2 HP; regrows.
//   crier  (w)  THE CRIER     a face and many hands in a length of glass pipe. With a line of sight
//                             inside its range its mouth works faster (0.6 s), then it shouts a
//                             fan of three slow, deflectable shots. 4 HP; does not regrow.
//   cantor (b)  THE CANTOR    a tall ground-anchored mage (24x40, 5 HP). Sees you for 0.5 s inside its
//                             range, chants (0.8 s: marks 1-2 columns above you), then rains one
//                             deflectable orb straight down each marked column. Never hurts on touch.
//   veil   (z)  THE VEIL SAINT  a tall veiled figure hanging in the air (22x32, 5 HP). Watches near
//                             its home, stalks you from above on the open side, marks a fixed spot
//                             for 0.65 s, dives through it, and hangs spent (harmless) for 0.9 s.
//                             Contact hurts only while it dives. See the block below.
//   hound  (d)  THE BELL HOUND  a ground predator (30x22, 4 HP): watches, stalks, crouches (0.55 s
//                             telegraph), rushes a short way, recovers (harmless). See its block.
//   mimic  (y)  THE OSSUARY MIMIC  a disguised shrine (32x32, 4 HP). Sealed (blocks every hit), it
//                             wakes, rattles (0.75 s, shielded), bursts one orb, opens. See its block.
//   censer (x)  THE CENSER WARDEN  a reliquary knight (26x38, 5 HP). Paces at mid-range, winds up
//                             (0.65 s, locked facing), swings its flaming censer and looses two
//                             deflectable ember orbs (low + high), then recovers (1.0 s).
//   spindle (s) THE SPINDLE WEAVER an aerial arachnid-reliquary (24x32, 5 HP). Skirmishes at a
//                             diagonal perch, skitters back when rushed, aims a locked 3-needle silk
//                             fan (0.70 s), looses 3 deflectable needles, then hangs spent (0.95 s).
//   peacock (V) THE VESPER PEACOCK  a ground-anchored gothic reliquary bird (28x42, 6 HP). Watches
//                             folded; notices you (0.45 s) and unfurls its fan (0.72 s locked
//                             telegraph), looses a fan of 5 slow deflectable quills, then wilts
//                             spent and harmless (1.25 s). Never hurts on touch.
// Deterministic: no randomness (positions, timers and directions only).
import { MOVE } from '../../config.js';
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { ART, drawSprite } from '../../core/art.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { drawLookFoe, drawLookFoeDead } from '../view/look.js';
import { drawCustomFoe } from '../custom/art.js';
import { FOES } from '../art/actors.js';
import {
  getPlatformNav, nextNavStep, startNavJump, stepNavLeap,
  steerAerial, claimAttackToken, releaseAttackToken,
  updatePerception, leadTarget, utilityContext, pickUtilityAction, recordUtilityAction,
} from '../../entities/ai.js';

export const EXTRA = {
  hanged: { w: 14, h: 16, hp: 3, respawn: 4.5, band: 20, below: 150, shiver: 0.4, fall: 900, maxFall: 320, maxDrop: 112, low: 0.9, winch: 46 },
  flayer: { w: 10, h: 10, hp: 3, respawn: 5, aggro: 185, leash: 130, speed: 34, near: 104, stare: 0.5, lunge: 0.42, lungeSpeed: 175, spent: 0.8, cool: 1.3 },
  crier: { w: 16, h: 26, hp: 5, range: 210, interval: 2.6, telegraph: 0.6, speed: 92, spread: 0.3, n: 3 },
  cantor: {
    w: 24, h: 40, hp: 5,
    range: 185,     // watch -> chant: the player this close (mouth to centre) and in line of sight...
    notice: 0.5,    // ...for this long
    chant: 0.8, release: 0.25, rest: 1.35, // telegraph, orbs just fired, harmless pause
    above: 70,      // the orbs start this far above the player's centre
    ahead: 45, aheadSpeed: 35, // second column: this far ahead of a player moving faster than this
    speed: 155, tail: 16, headroom: 14, clear: 8, // orb speed (px/s), px an orb flies below the marked feet, free px above the start, min gap to the body
  },
  veil: {
    w: 22, h: 32, hp: 5, respawn: 6,
    sight: 205,    // watch -> stalk: the player this close (centre to centre) and in line of sight
    lose: 265,     // stalk -> watch: the player farther than this, or out of sight for `lostFor`
    lostFor: 1.2,
    leash: 190,    // the Saint never strays farther than this from its home (px, centre to centre)
    speed: 58, back: 92, rush: 56, flank: 58, ups: [60, 44, 28], // stalk speed, backstep speed, "rushed" radius, side offset, hover heights above the player's centre
    stalkMin: 0.8, atkMin: 44, atkMax: 150, cornered: 0.45,
    mark: 0.65, dive: 230, over: 26, diveMax: 170, lead: 0.9, leadX: 80, leadUp: 24, leadDown: 32,
    spent: 0.9, cool: 1.4, cancelCool: 0.8,
  },
  hound: {
    w: 30, h: 22, hp: 4, respawn: 5,
    sight: 560,    // watch -> stalk: any player in line of sight this far (a whole screen: it never stands frozen at a post while you are visible and reachable)
    lose: 640,     // stalk -> watch: the player farther than this, or out of sight for `lostFor`
    lostFor: 2.0,  // keeps prowling a beat after sight breaks around a corner instead of snapping home
    leash: 150,    // it never strays farther than this from its home (px, centre x) until a nav route engages it
    prowl: 48,     // pace speed while the player is visible but unreachable (never a frozen statue at a ledge)
    band: 36,      // "level with me": |player centre y - own centre y| at most this
    speed: 56, back: 74,  // stalk speed, backstep speed
    atkMin: 60, atkMax: 104, // it crouches only with the player this far away (centre to centre, x); closer: it backs off
    stalkMin: 0.45, landed: 0.12, cornered: 0.4, // min time in stalk before a crouch, player grounded this long, hugged point-blank this long: crouches anyway
    feint: 0.55, feintCool: 3.5, // every other stalk (deterministic cycle): a mid-range feint retreat before it commits, so the duel varies
    bark: 1.7,     // s between snarls (particles + a short charge chirp) while pacing an edge at a visible, unreachable player
    crouch: 0.55, rush: 90, rushSpeed: 235, safe: 70, // telegraph, rush length (px), speed (px/s), free floor needed ahead to start
    recover: 0.85, cool: 0.6, cancelCool: 0.8,
    navUp: 3, navGap: 4, navDrop: 6, territory: 380, // platform-nav profile (tiles / px from home): leap steps, gaps, drops after you
  },
  mimic: {
    w: 32, h: 32, hp: 4,
    sight: 118,    // sealed -> rattle: the player this close (centre to centre) and in line of sight...
    notice: 0.25,  // ...for this long
    provoke: 190,  // ...or a hit on the sealed / rattling shell from a player this close (and in sight)
    rattle: 0.75, burst: 0.25, open: 1.6, // shielded warning, orb fired on entry (vulnerable), vulnerable
    high: 20,      // the player airborne with their feet this far above the floor: the orb flies high
    highY: 36, lowY: 7, // muzzle height above the floor, high / low
    speed: 145, life: 3, muzzle: 3, // orb speed (px/s), seconds it lives, free px probed beyond the body's edge before it may fire
  },
  censer: {
    w: 26, h: 38, hp: 5, respawn: 6,
    sight: 220, lose: 285, lostFor: 1.6, leash: 145, band: 56,
    gapMax: 175, prowl: 38, // it also swings at a player seen across a gap it cannot cross (never frozen at the ledge)
    speed: 44, back: 56,
    atkMin: 42, atkMax: 112, stalkMin: 0.5, cornered: 0.45,
    windup: 0.65, swing: 0.30, recover: 1.0, cool: 0.7, cancelCool: 0.8,
    lowY: 14, highY: 30, speedLow: 150, speedHighX: 125, speedHighY: -55, life: 2.4, muzzle: 6,
  },
  spindle: {
    w: 24, h: 32, hp: 5, respawn: 6,
    sight: 215, lose: 280, lostFor: 1.3, leash: 200,
    speed: 118, back: 168, rush: 74, flank: 96, up: 56,
    weaveMin: 0.42, atkMin: 52, atkMax: 185, cornered: 0.35,
    aim: 0.56, volley: 0.26, spent: 0.62, cool: 0.55, cancelCool: 0.50,
    orbSpeed: 265, crownScale: 1.22, life: 2.4, recoil: 54, lead: 0.20,
  },
  reaver: {
    w: 26, h: 38, hp: 6, respawn: 6,
    sight: 240, lose: 305, lostFor: 1.6, leash: 165, band: 72,
    gapMax: 190, prowl: 78, // gap pressure: poise/cleave at a player seen across a pit it cannot cross
    speed: 96, back: 138,
    atkMin: 56, atkMax: 135, stalkMin: 0.36, cornered: 0.32,
    poise: 0.55, cleave: 0.26, recover: 0.68, cool: 0.52, cancelCool: 0.50,
    navUp: 2, navGap: 2, navDrop: 3, territory: 220, // a heavy duelist's nav profile: small steps/gaps only, never a long leap
    lungeSpeed: 250, speedLow: 255, speedHigh: 235, highAng: 0.30, life: 2.2, muzzle: 6,
  },
  moth: {
    w: 26, h: 26, hp: 5, respawn: 6,
    sight: 220, lose: 290, lostFor: 1.3, leash: 195,
    speed: 112, back: 162, rush: 72, flank: 92, up: 54,
    flutterMin: 0.44, atkMin: 50, atkMax: 185, cornered: 0.35,
    seal: 0.60, burst: 0.46, spent: 0.65, cool: 0.58, cancelCool: 0.50,
    globSpeed: 215, grav: 210, life: 2.6, recoil: 26, lead: 0.22,
  },
  kiln: {
    w: 28, h: 34, hp: 6, respawn: 6,
    sight: 240, lose: 310, lostFor: 1.6, leash: 150, band: 80,
    gapMax: 195, prowl: 74, // gap pressure: stoker/erupt at a player seen across a pit it cannot cross
    speed: 92, back: 122,
    atkMin: 58, atkMax: 165, scuttleMin: 0.42, cornered: 0.35,
    stoker: 0.58, erupt: 0.38, vent: 0.72, cool: 0.55, cancelCool: 0.50,
    grav: 320, life: 2.8,
  },
  lantern: {
    w: 26, h: 34, hp: 5, respawn: 6,
    sight: 225, lose: 290, lostFor: 1.3, leash: 190,
    speed: 106, back: 156, rush: 70, flank: 84, up: 32,
    driftMin: 0.45, atkMin: 48, atkMax: 190, cornered: 0.35,
    toll: 0.58, flare: 0.36, dim: 0.68, cool: 0.58, cancelCool: 0.50,
    boltSpeed: 225, life: 2.6,
  },
  peacock: {
    w: 28, h: 42, hp: 6, respawn: 6,
    range: 215,     // watch -> spread: player centre this close (head to centre) and in line of sight...
    lose: 270,      // ...or this far during the locked spread (hysteresis, still needs sight)
    notice: 0.45,   // seconds watched in sight before the fan starts to open
    spread: 0.72, release: 0.26, spent: 1.25, cool: 1.4, cancelCool: 0.7,
    quillSpeed: 150, life: 3.2, fanHalf: 0.34, // 5 quills across +-0.34 rad, slow and deflectable
    muzzleForward: 31, muzzleUp: 54, // beak tip from body centre / above the feet
  },
};

const GORE = ['#d39953', '#7a4a2a', '#f6cf75', '#3b2d37'];
function burst(world, e, colors, n) {
  const c = center(e);
  // Fixed fan (no randomness): n particles evenly around the centre.
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = 70 + (i % 3) * 30;
    world.effects.particle(c.x, c.y, Math.cos(a) * s, Math.sin(a) * s - 30, 0.45, colors[i % colors.length], 300);
  }
}
const lineOfSight = (world, a, b) => {
  const lv = world.level, n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
  for (let i = 1; i < n; i++) if (lv.isSolidAt(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
};
// Fallback look (no Works art loaded: Node, or before the first frame).
function fallback(g, e, key, i) {
  const a = ART[key];
  const img = a && (a[i] || a[0]);
  if (img) drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2, { flip: e.dir < 0 });
}
// Foes that stand on their feet: a custom reskin of these is aligned to the body's bottom, not centred.
const GROUNDED = new Set(['wk_crier', 'wk_cantor', 'wk_hound', 'wk_mimic', 'wk_censer', 'wk_peacock']);
const look = (kind, key, frame) => ({
  render(g, e, world) {
    if (!drawCustomFoe(g, e, kind, !GROUNDED.has(kind)) && !drawLookFoe(g, e, world, kind)) fallback(g, e, key, frame(e));
    if (kind === 'wk_cantor') FOES.wk_cantor?.warning?.(g, e); // the chant's column marks: drawn over a custom reskin or the fallback too
    if (kind === 'wk_mimic') FOES.wk_mimic?.warning?.(g, e); // the rattle's aim mark (e.dir, e.high): likewise
    if (kind === 'wk_censer') FOES.wk_censer?.warning?.(g, e); // the windup's sweep-arc & orb chevrons: likewise
    if (kind === 'wk_spindle') FOES.wk_spindle?.warning?.(g, e); // the aim's Silk Snare & poised needles: likewise
    if (kind === 'wk_reaver') FOES.wk_reaver?.warning?.(g, e); // the poise's Seal-Arc & cleave flash: likewise
    if (kind === 'wk_moth') FOES.wk_moth?.warning?.(g, e); // the Ink Nautilus's vortex & parabolic previews: likewise
    if (kind === 'wk_kiln') FOES.wk_kiln?.warning?.(g, e); // the Kiln Beetle's mortar chimney plumes: likewise
    if (kind === 'wk_lantern') FOES.wk_lantern?.warning?.(g, e); // the Spine Lantern's rotating compass cross: likewise
    if (kind === 'wk_peacock') FOES.wk_peacock?.warning?.(g, e); // the Vesper Peacock's five locked quill lanes: likewise
  },
  renderDead(g, e, world) { drawLookFoeDead(g, e, world, kind); },
});

// --- the Hanged ---------------------------------------------------------------------------------
function chainRoom(world, e, H) {
  // How far the body can drop before it would touch solid ground (probed per 4 px, once).
  const lv = world.level, x0 = e.spawnX + 2, x1 = e.spawnX + e.w - 2;
  let d = 0;
  while (d < H.maxDrop && !lv.isSolidAt(x0, e.spawnY + e.h + d + 4) && !lv.isSolidAt(x1, e.spawnY + e.h + d + 4)) d += 4;
  return d;
}
registerEnemyKind('wk_hanged', {
  w: EXTRA.hanged.w, h: EXTRA.hanged.h, hp: EXTRA.hanged.hp, anchored: true, respawn: EXTRA.hanged.respawn,
  init(e) { e.state = 'high'; e.t = 0; e.drop = 0; e.fallV = 0; e.room = null; },
  update(world, e, dt) {
    const H = EXTRA.hanged;
    if (e.room === null) e.room = chainRoom(world, e, H);
    e.t += dt;
    const c = { x: e.spawnX + e.w / 2, y: e.spawnY + e.h / 2 }, pc = center(world.player);
    if (e.state === 'high') {
      e.drop = Math.max(0, e.drop - H.winch * dt);
      const under = Math.abs(pc.x - c.x) < H.band && pc.y > c.y && pc.y - c.y < H.below;
      if (e.drop === 0 && under && e.stunT <= 0 && e.room > 8) { e.state = 'shiver'; e.t = 0; play('enemyCharge', { e }); }
    } else if (e.state === 'shiver') {
      if (e.t >= H.shiver) { e.state = 'fall'; e.t = 0; e.fallV = 0; }
    } else if (e.state === 'fall') {
      e.fallV = Math.min(H.maxFall, e.fallV + H.fall * dt);
      e.drop = Math.min(e.room, e.drop + e.fallV * dt);
      if (e.drop >= e.room) { e.state = 'low'; e.t = 0; world.effects.addShake(1.5); }
    } else if (e.state === 'low' && e.t >= H.low) { e.state = 'high'; e.t = 0; }
    e.x = e.spawnX + (e.state === 'shiver' ? (Math.floor(e.t * 30) % 2 ? 1 : -1) : 0);
    e.y = e.spawnY + Math.round(e.drop);
    e.vx = 0; e.vy = e.state === 'fall' ? e.fallV : 0;
    e.grabbed = false;
  },
  ...look('wk_hanged', 'wk_carrier', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 2.4) % 2)),
  onDeath(world, e) { burst(world, e, GORE, 12); play('hurt', { e, ev: 'death' }); },
});

// --- the Flayer ---------------------------------------------------------------------------------
registerEnemyKind('wk_flayer', {
  w: EXTRA.flayer.w, h: EXTRA.flayer.h, hp: EXTRA.flayer.hp, anchored: false, respawn: EXTRA.flayer.respawn,
  init(e) { e.homeX = e.spawnX; e.homeY = e.spawnY; e.vx = 0; e.vy = 0; e.state = 'drift'; e.t = 0; e.cool = 0; e.lx = 0; e.ly = 0; },
  update(world, e, dt) {
    const F = EXTRA.flayer, c = center(e), pc = center(world.player);
    const d = norm(pc.x - c.x, pc.y - c.y), home = norm(e.homeX - e.x, e.homeY - e.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    let tx = 0, ty = 0, rate = 200;
    if (e.stunT > 0 && e.state !== 'spent') { e.state = 'drift'; e.t = 0; }
    const perc = updatePerception(world, e, dt, F.aggro + 60); // alert memory: chase the remembered point briefly
    if (e._flankSide === undefined) e._flankSide = Math.round(e.spawnX / 16) % 2 ? 1 : -1;
    if (e.state === 'drift') {
      ty = Math.sin(e.animT * 2.2) * 8;
      const leashed = Math.hypot(e.x - e.homeX, e.y - e.homeY) < F.leash;
      if (d.len < F.aggro || perc.alertT > 0) {
        // Chase a point clamped inside the leash circle: it slides along the border instead of
        // jittering between chase and return at the leash edge. Context steering bends the
        // chase around rock and separates sibling flyers (never two on one pixel).
        const hc = { x: e.homeX + e.w / 2, y: e.homeY + e.h / 2 };
        let gx = d.len < F.aggro ? pc.x : perc.x, gy = d.len < F.aggro ? pc.y : perc.y;
        const hd = norm(gx - hc.x, gy - hc.y);
        if (hd.len > F.leash) { gx = hc.x + hd.x * F.leash; gy = hc.y + hd.y * F.leash; }
        const sv = steerAerial(world, e, gx, gy, { speed: F.speed, flankSide: e._flankSide });
        tx = sv.vx; ty += sv.vy;
      } else {
        // Idle patrol sweep around home instead of hanging frozen in midair.
        const gx = e.homeX + e.w / 2 + Math.sin(e.animT * 0.8) * 30;
        const gy = e.homeY + e.h / 2 + Math.sin(e.animT * 1.15 + 1.3) * 11;
        const sv = steerAerial(world, e, gx, gy, { speed: F.speed * 0.8 });
        tx = sv.vx; ty += sv.vy;
      }
      if (e.stunT > 0) { tx = 0; ty = 0; releaseAttackToken(world, e); }
      else if (d.len < F.near && leashed && e.cool <= 0 && lineOfSight(world, c, pc)) {
        if (claimAttackToken(world, e, 'melee', F.stare + F.lunge + F.spent + 0.4)) { e.state = 'stare'; e.t = 0; play('enemyCharge', { e }); }
        else e.cool = 0.18;
      }
    } else if (e.state === 'stare') {
      rate = 400; // brakes hard, so the stare reads as a stop
      if (e.t >= F.stare) { const a = norm(pc.x - c.x, pc.y - c.y); e.lx = a.len ? a.x : e.dir; e.ly = a.len ? a.y : 0; e.state = 'lunge'; e.t = 0; }
    } else if (e.state === 'lunge') {
      tx = e.lx * F.lungeSpeed; ty = e.ly * F.lungeSpeed; rate = 2000;
      const before = { x: e.x, y: e.y };
      if (e.t >= F.lunge) { e.state = 'spent'; e.t = 0; }
      e.vx = tx; e.vy = ty;
      moveBody(world.level, e, dt);
      // Stopped by a wall or ceiling: the lunge ends there.
      if (Math.hypot(e.x - before.x, e.y - before.y) < F.lungeSpeed * dt * 0.3) { e.state = 'spent'; e.t = 0; }
      if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
      return;
    } else if (e.state === 'spent') {
      ty = 10; rate = 300; // sags
      if (e.t >= F.spent) { e.state = 'drift'; e.t = 0; e.cool = F.cool; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
    if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
  },
  ...look('wk_flayer', 'wk_tracker', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 4) % 2)),
  onDeath(world, e) { burst(world, e, ['#f6cf75', '#d39953', '#ffffff', '#7a4a2a'], 12); play('hurt', { e, ev: 'death' }); },
});

// --- the Crier ----------------------------------------------------------------------------------
registerEnemyKind('wk_crier', {
  w: EXTRA.crier.w, h: EXTRA.crier.h, hp: EXTRA.crier.hp, anchored: true,
  init(e) { e.interval = EXTRA.crier.interval; e.fireT = e.interval * 0.6; e.shouts = 0; e._tok = false; },
  update(world, e, dt) {
    const C = EXTRA.crier;
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0; e.grabbed = false;
    const c = { x: e.x + e.w / 2, y: e.y + 8 }, pc = center(world.player); // the mouth sits high in the pipe
    const dist = Math.hypot(pc.x - c.x, pc.y - c.y);
    const dropTok = () => { if (e._tok) { e._tok = false; releaseAttackToken(world, e); } };
    if (e.stunT > 0) { dropTok(); e.fireT = Math.max(e.fireT, C.telegraph + 0.25); return; }
    if (dist > C.range || !lineOfSight(world, c, pc)) { dropTok(); e.fireT = Math.max(e.fireT, C.telegraph + 0.1); return; }
    e.fireT -= dt;
    // Ranged attack token: claimed as the telegraph begins (held through the shout), so
    // three volleys at most overlap. A lone Crier always gets it at once.
    if (e.fireT < C.telegraph && !e._tok) {
      if (!claimAttackToken(world, e, 'ranged', C.telegraph + 1.2)) { e.fireT = C.telegraph + 0.15; return; }
      e._tok = true;
    }
    if (e.fireT > 0) return;
    dropTok();
    e.fireT += e.interval;
    e.shouts++;
    const lt = leadTarget(c, world.player, C.speed, 0.28); // subtle predictive aim
    const a = Math.atan2(lt.y - c.y, lt.x - c.x);
    for (let i = 0; i < C.n; i++) {
      const ai = a + (i - (C.n - 1) / 2) * C.spread;
      fireHostile(world, e, c.x + Math.cos(ai) * 8, c.y + Math.sin(ai) * 8, Math.cos(ai) * C.speed, Math.sin(ai) * C.speed, 4);
    }
  },
  ...look('wk_crier', 'wk_eye', e => (e.hurtT > 0 ? 2 : e.fireT < EXTRA.crier.telegraph ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#c9b9ae', '#e6ddcc', '#9c8a8c', '#34203a'], 16); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});

// --- the Cantor ---------------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands on its spot, harmless. The player inside .range with a line of sight for .notice s
//            (seen continuously) -> chant.
//   chant    .8 s telegraph, frozen. At its start e.notes = [{ x, y, bottom }] (world px) fixes the
//            columns: the player's centre x, and, when moving sideways faster than .aheadSpeed, a
//            second one .ahead px ahead of them. y = .above px over the player's centre, bottom =
//            the player's feet then. Never retargeted. A column whose path is in rock, whose start
//            is in rock or has no headroom, or that is too close to the Cantor is dropped; none left
//            -> stays in watch. Losing sight or range, a stun or the Hook before the end -> watch.
//   release  .25 s: every note fires at once one deflectable orb straight down (.speed px/s) from its
//            y; each expires .tail px below its bottom. Harmless to touch, as always.
//   rest     1.35 s, e.notes cleared; then watch (it must notice you again).
const cantorTo = (e, state) => { e.state = state; e.t = 0; };
function cantorNotes(world, e, pc) {
  const K = EXTRA.cantor, p = world.player, lv = world.level, bottom = p.y + p.h, y = pc.y - K.above;
  // First column on the subtly led player position (ai.js); a fast runner still gets the
  // extra ahead column below.
  const lt = leadTarget({ x: e.x + e.w / 2, y: e.y + 12 }, p, K.speed, 0.28);
  const xs = [lt.x];
  if (Math.abs(p.vx || 0) > K.aheadSpeed) xs.push(lt.x + Math.sign(p.vx) * K.ahead);
  return xs.filter(x => {
    if (x > e.x - K.clear && x < e.x + e.w + K.clear && y > e.y - K.clear && y < e.y + e.h + K.clear) return false; // inside / hugging the body
    for (let yy = y - K.headroom; yy < bottom - 1; yy += 4) if (lv.isSolidAt(x, yy)) return false; // rock above the start or in the path
    return !lv.isSolidAt(x, bottom - 1);
  }).map(x => ({ x, y, bottom }));
}
registerEnemyKind('wk_cantor', {
  w: EXTRA.cantor.w, h: EXTRA.cantor.h, hp: EXTRA.cantor.hp, anchored: true,
  init(e) { e.state = 'watch'; e.t = 0; e.seenT = 0; e.notes = []; e.dir = -1; },
  update(world, e, dt) {
    const K = EXTRA.cantor;
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0;
    const c = { x: e.x + e.w / 2, y: e.y + 12 }, pc = center(world.player); // the head sits high on the body
    const disturbed = e.stunT > 0 || e.grabbed;
    e.grabbed = false;
    e.t += dt;
    const seen = !disturbed && Math.hypot(pc.x - c.x, pc.y - c.y) <= K.range && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, K.range); // alert memory: keep facing a briefly lost player
    if (e.state === 'watch') {
      e.seenT = seen ? e.seenT + dt : 0;
      const fx = seen || perc.alertT <= 0 ? pc.x : perc.x;
      if (Math.abs(fx - c.x) > 6) e.dir = fx >= c.x ? 1 : -1;
      if (e.seenT >= K.notice) {
        e.seenT = 0;
        const notes = cantorNotes(world, e, pc);
        if (notes.length && claimAttackToken(world, e, 'ranged', K.chant + K.release + K.rest + 0.5)) { e.notes = notes; cantorTo(e, 'chant'); play('enemyCharge', { e, dur: K.chant }); }
      }
    } else if (e.state === 'chant') {
      if (!seen) { e.notes = []; e.seenT = 0; cantorTo(e, 'watch'); releaseAttackToken(world, e); }
      else if (e.t >= K.chant) {
        for (const n of e.notes) fireHostile(world, e, n.x, n.y, 0, K.speed, (n.bottom + K.tail - n.y) / K.speed);
        cantorTo(e, 'release');
      }
    } else if (e.state === 'release') {
      if (e.t >= K.release) { e.notes = []; cantorTo(e, 'rest'); releaseAttackToken(world, e); }
    } else if (e.state === 'rest') {
      if (e.t >= K.rest) { e.seenT = 0; cantorTo(e, 'watch'); }
    }
  },
  ...look('wk_cantor', 'wk_eye', e => (e.hurtT > 0 ? 2 : e.state === 'chant' || e.state === 'release' ? 1 : 0)),
  onDeath(world, e) { e.notes = []; burst(world, e, ['#fffbd5', '#c9b9ae', '#ffca42', '#34203a'], 16); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});

// --- the Veil Saint -----------------------------------------------------------------------------
// e.state (e.t = seconds in the state):
//   watch  hangs near its home, bobbing; harmless. Sees you (EXTRA.veil.sight, line of sight, you
//          inside its leash) -> stalk.
//   stalk  hovers ABOVE you on the more open side (flanks toward free space, never into rock, never
//          beyond its leash). Rushed (you inside .rush): backsteps away. After .stalkMin and its
//          cooldown, with a clear line to you and a clear dive path, 44..150 px away (or cornered
//          for .45 s) -> mark. You gone for 1.2 s, out of .lose, or it stranded outside the leash
//          -> watch.
//   mark   .65 s, frozen, "eyes open" (a visible warning). On entry it fixes e.targetX/e.targetY
//          (world px) from your position and motion THEN (your velocity extrapolated over the mark
//          plus the flight, clamped, pulled back out of rock) and never retargets. If sight to you
//          is lost, it cancels back to stalk.
//   dive   fast, short, committed: a straight line through the target, `over` px past it (at most
//          diveMax long). Ends at the line's end or the first wall/floor/ceiling -> spent. The
//          only state whose contact hurts.
//   spent  hangs slack for at least .9 s: harmless and open. Then it repositions: stalk on the
//          other side, with a cooldown so it cannot mark at once.
// A Hook-drop stun cancels a mark (-> stalk, short cooldown) or a dive (-> spent); the Hook reeling it
// cancels both the same way (dive -> spent, mark -> stalk) and moves it only by the Hook. Landed hits
// do not (5 HP: poise). While stunned or grabbed it never hurts.
const hits = (world, e, x, y) => world.level.rectHitsSolid(x - e.w / 2, y - e.h / 2, e.w, e.h);
// The body can fly its centre from a toward b and get to touch a player standing at b (a player-sized
// box) before it meets rock: it may end on the floor, but never in a wall between them (probed per 6 px).
function veilPath(world, e, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  for (let i = 1; i <= n; i++) {
    const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
    if (Math.abs(x - b.x) < (e.w + 8) / 2 && Math.abs(y - b.y) < (e.h + 14) / 2) return true;
    if (hits(world, e, x, y)) return false;
  }
  return true;
}
// How far a body-sized box can slide sideways from the player at height `y` before rock (steps of 8).
function openSpan(world, e, x, y, side) {
  let n = 0;
  while (n < 14 && !hits(world, e, x + side * (n + 1) * 8, y)) n++;
  return n;
}
// Where to hover: above the player, on the more open side (the current side wins ties), at the
// highest height that is free and in sight. Returns null if nowhere is free.
function perch(world, e, pc) {
  const V = EXTRA.veil, hx = e.spawnX + e.w / 2, hy = e.spawnY + e.h / 2;
  const sides = [e.side, -e.side];
  const sa = openSpan(world, e, pc.x, pc.y - V.ups[0], e.side), sb = openSpan(world, e, pc.x, pc.y - V.ups[0], -e.side);
  if (sb > sa + 1) sides.reverse();
  for (const side of sides) for (const up of V.ups) {
    let x = pc.x + side * V.flank, y = pc.y - up;
    const h = norm(x - hx, y - hy);
    if (h.len > V.leash) { x = hx + h.x * V.leash; y = hy + h.y * V.leash; }
    if (!hits(world, e, x, y) && lineOfSight(world, { x, y }, pc)) return { x, y, side };
  }
  return null;
}
// The fixed intercept: where the player will be after the mark and the flight if they keep doing
// what they do now (velocity at the moment of marking, clamped), pulled back toward them out of rock.
function intercept(world, e, c, pc) {
  const V = EXTRA.veil, p = world.player;
  const lead = Math.min(V.lead, V.mark + Math.hypot(pc.x - c.x, pc.y - c.y) / V.dive);
  const dx = Math.max(-V.leadX, Math.min(V.leadX, (p.vx || 0) * lead));
  const dy = p.grounded ? 0 : Math.max(-V.leadUp, Math.min(V.leadDown, (p.vy || 0) * lead));
  for (let k = 1; k >= 0; k -= 0.1) {
    const t = { x: pc.x + dx * k, y: pc.y + dy * k };
    if (!world.level.isSolidAt(t.x, t.y) && lineOfSight(world, c, t)) return t;
  }
  return { x: pc.x, y: pc.y };
}
function veilTo(e, state) { e.state = state; e.t = 0; }
registerEnemyKind('wk_veil', {
  w: EXTRA.veil.w, h: EXTRA.veil.h, hp: EXTRA.veil.hp, anchored: false, respawn: EXTRA.veil.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0; e.sideT = 0;
    e.targetX = e.homeX; e.targetY = e.homeY; e.dirX = 0; e.dirY = 0; e.diveLen = 0; e.diveD = 0; e.perch = null;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const V = EXTRA.veil, c = center(e), pc = center(world.player);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    // Reeled in by the Hook: only the Hook moves it. An attack in progress is called off.
    if (e.grabbed) {
      if (e.state === 'dive') veilTo(e, 'spent'); else if (e.state === 'mark') { veilTo(e, 'stalk'); e.cool = V.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    // Hit or stunned: nothing it does can hurt, and a started attack is called off.
    if (e.stunT > 0) {
      if (e.state === 'dive') veilTo(e, 'spent'); else if (e.state === 'mark') { veilTo(e, 'stalk'); e.cool = V.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 300 * dt); e.vy = approach(e.vy, 0, 300 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < V.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, V.sight); // alert memory for the stalk perch point
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 220;
    if (toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Lively idle sweep around home (±26/±13 px: awake and drifting, never frozen midair),
      // context-steered so neighbours never stack.
      const gx = e.homeX + Math.sin(e.animT * 0.9) * 26;
      const gy = e.homeY + Math.sin(e.animT * 1.35 + 1.7) * 9 - 4;
      const sv = steerAerial(world, e, gx, gy, { speed: 38 });
      tx = sv.vx; ty = sv.vy;
      rate = 170;
      const away = Math.hypot(pc.x - e.homeX, pc.y - e.homeY);
      if (seen && e.cool <= 0 && away < V.leash + V.sight * 0.5 && Math.hypot(c.x - e.homeX, c.y - e.homeY) < V.leash) {
        veilTo(e, 'stalk'); e.lostT = 0; e.pinT = 0; e.sideT = 0; e.side = pc.x >= e.homeX ? -1 : 1; e.perch = null;
      }
    } else if (e.state === 'stalk') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > V.lose || e.lostT > V.lostFor || homeD > V.leash + 24) {
        veilTo(e, 'watch'); e.cool = V.cancelCool;
      } else {
        const rushed = toPlayer.len < V.rush;
        e.sideT -= dt;
        if (e.sideT <= 0 || !e.perch) { e.perch = perch(world, e, tp); e.sideT = 0.2; if (e.perch) e.side = e.perch.side; }
        if (rushed) {
          // Backstep: away from the player, bent upward, never into rock; pinned = nowhere to go.
          const a = norm(-toPlayer.x, -toPlayer.y - 0.35);
          tx = a.x * V.back; ty = a.y * V.back; rate = 520;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          if (e.perch) {
            // Context steering to the perch: glides around rock and separates from kin.
            const sv = steerAerial(world, e, e.perch.x, e.perch.y, { speed: V.speed, flankSide: e.side });
            tx = sv.vx; ty = sv.vy;
          }
          ty += Math.sin(e.animT * 2.2) * 4;
        }
        const pinned = rushed && e.pinT >= V.cornered;
        const inBand = toPlayer.len >= V.atkMin && toPlayer.len <= V.atkMax;
        if (e.t >= V.stalkMin && e.cool <= 0 && seen && (inBand && !rushed || pinned)) {
          const t = intercept(world, e, c, pc);
          if (veilPath(world, e, c, t)) {
            const ctx = utilityContext(world, e, { atkMin: V.atkMin, atkMax: V.atkMax, los: true, pinned });
            const pick = pickUtilityAction(e, [
              { action: 'attack', antiAir: true, minD: V.atkMin, maxD: V.atkMax },
              { action: 'advance' },
              { action: 'flank' },
            ], ctx);
            if (pick.action === 'attack') {
              if (claimAttackToken(world, e, 'melee', V.mark + 1.2 + V.spent + 0.4)) {
                e.targetX = t.x; e.targetY = t.y;
                veilTo(e, 'mark'); e.vx *= 0.3; e.vy *= 0.3;
                play('enemyCharge', { e, dur: V.mark });
              } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
            } else e.cool = 0.12;
          }
        }
      }
    } else if (e.state === 'mark') {
      rate = 500; // brakes hard, so the mark reads as a stop
      if (!lineOfSight(world, c, pc)) { veilTo(e, 'stalk'); e.cool = V.cancelCool; e.perch = null; releaseAttackToken(world, e); }
      else if (e.t >= V.mark) {
        const a = norm(e.targetX - c.x, e.targetY - c.y);
        e.dirX = a.len > 1 ? a.x : e.dir; e.dirY = a.len > 1 ? a.y : 0;
        e.diveLen = Math.min(V.diveMax, a.len + V.over);
        e.diveD = 0;
        veilTo(e, 'dive');
        if (Math.abs(e.dirX) > 0.2) e.dir = Math.sign(e.dirX);
      }
    } else if (e.state === 'dive') {
      e.vx = e.dirX * V.dive; e.vy = e.dirY * V.dive;
      const bx = e.x, by = e.y;
      moveBody(world.level, e, dt);
      e.diveD += Math.hypot(e.x - bx, e.y - by);
      if (e.hitX || e.hitY || e.diveD >= e.diveLen - 0.01) { e.vx = 0; e.vy = 0; veilTo(e, 'spent'); }
      return;
    } else if (e.state === 'spent') {
      ty = 10; rate = 260; // sags, slack
      if (e.t >= V.spent) { veilTo(e, 'stalk'); e.cool = V.cool; e.side = -e.side; e.perch = null; e.lostT = 0; e.pinT = 0; e.sideT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_veil', 'wk_tracker', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 4) % 2)),
  onDeath(world, e) { burst(world, e, ['#fffbd5', '#c9b9ae', '#ffca42', '#34203a'], 14); play('hurt', { e, ev: 'death' }); },
});

// --- the Bell Hound -----------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands near its home, harmless; a player VISIBLE anywhere in line of sight across the
//            screen (EXTRA.hound.sight) engages it at once when a route exists (inside its leash, or a
//            platform-nav route inside its territory) — it never stands frozen at its post while you
//            are seen and reachable. Visible but truly unreachable (wide pit, spikes, sealing wall) it
//            prowls its platform and snarls at the edge (bark particles) instead of freezing. In stalk,
//            blocked from reaching you (ledge/wall/spikes or another elevation) it paces the whole
//            platform (patrol latch) and likewise snarls.
//   stalk    faces you and closes the distance on the floor (leaping steps/gaps and dropping via the
//            nav graph when walking is blocked), never off a ledge or into a wall. Every other stalk
//            (deterministic cycle) it feints at mid range — a .55 s retreat — before committing, so the
//            duel is not one fixed loop. With you airborne it holds at the edge of striking range and
//            waits for your landing (it never charges empty air). Closer than .atkMin it backs away
//            (if there is floor; pinned for .4 s it crouches anyway). In range ({atkMin..atkMax}), you
//            standing (grounded for .12 s), level, in sight, floor ahead for the rush, after .45 s and
//            its cooldown -> crouch. You gone (alert memory drained + `lostFor`), or out of .lose -> watch.
//   crouch   .55 s, frozen, facing locked toward you (the telegraph). Harmless.
//   rush     a short grounded burst: .rush px at .rushSpeed. Ends at the length (then it SKIDS into
//            recovery), a wall, or before a ledge or hazard -> recover. The ONLY state whose contact hurts.
//   recover  .85 s, harmless and open: the skid decays first, then it stands exposed; then stalk with a cooldown.
// A Hook-drop stun cancels a crouch (-> stalk, cooldown) or a rush (-> recover); the Hook reeling it does
// the same and moves it only by the Hook. Landed hits do not (4 HP: poise). While stunned or grabbed it never hurts.
const houndRoom = (world, e, dir, max, step = 4) => {
  // Free floor ahead in px (up to max): floor under, no wall, no hazard, probed along the front edge.
  const lv = world.level, hz = lv.hazardAt;
  let d = 0;
  while (d < max) {
    const x = dir > 0 ? e.x + e.w + d + step : e.x - d - step;
    // Floor = stone, or a one-way plank (tile kind 2) under the feet; a plank is not solid, so isSolidAt alone misses it.
    const fy = e.y + e.h + 2, floor = lv.isSolidAt(x, fy) || (lv.oneways > 0 && lv.kindAt(Math.floor(x / 16), Math.floor(fy / 16)) === 2);
    if (!floor || lv.isSolidAt(x, e.y + e.h / 2) || lv.isSolidAt(x, e.y + 3) || (hz && hz.call(lv, x - dir, e.y + e.h - 2, 2, 4))) break;
    d += step;
  }
  return d;
};
// Active platform patrol (the anti-freeze rule): pace in e.pdir, turning cleanly at ledges,
// walls, floor hazards and the leash — every refusal is inside the foe's own walk() probe, so
// it never walks off a cliff or into spikes, and never stands dead at an edge while the player
// is visible across a gap. Returns true if it walked; boxed in on a tiny ledge it just stands.
function patrolStep(e, walk, speed, face) {
  const first = e.pdir || -face;
  if (walk(first, speed)) { e.pdir = first; e.dir = first; return true; }
  e.pdir = -first;
  if (first === -face) e.paced = true; // turned at the far bound: the caller may retry a real advance
  if (walk(e.pdir, speed)) { e.dir = e.pdir; return true; }
  return false;
}
function houndTo(e, state) { e.state = state; e.t = 0; }
// Entering stalk starts a new duel cycle: every other cycle gets one mid-range feint.
function houndStalk(e) { houndTo(e, 'stalk'); e.cycle = (e.cycle || 0) + 1; e.feintT = 0; e.feintCool = 0; }
// Platform-nav hop for an agile ground foe (ai.js): the next step toward the target
// point under this foe's profile, or null when no validated route exists (patrol instead).
function navStepFor(world, e, K, targetX, targetY) {
  return nextNavStep(getPlatformNav(world.level), e, targetX, targetY, {
    upTiles: K.navUp, gapTiles: K.navGap, dropTiles: K.navDrop,
    homeX: e.homeX, territory: K.territory, minLanding: 24,
  });
}
registerEnemyKind('wk_hound', {
  w: EXTRA.hound.w, h: EXTRA.hound.h, hp: EXTRA.hound.hp, anchored: false, respawn: EXTRA.hound.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.landT = 0; e.rushD = 0; e.pdir = -1;
    e.cycle = 0; e.feintT = 0; e.feintCool = 0; e.barkT = 0; e._navEngaged = false;
    e._navLeap = null; e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.hound, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    e.barkT = Math.max(0, (e.barkT || 0) - dt);
    e.landT = p.grounded ? e.landT + dt : 0;
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    // Reeled in by the Hook: only the Hook moves it. An attack in progress is called off.
    if (e.grabbed) {
      e._navLeap = null;
      if (e.state === 'rush') houndTo(e, 'recover'); else if (e.state === 'crouch') { houndTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    // Stunned (a Hook drop; landed hits no longer stun this 4-HP foe: poise): nothing it does
    // can hurt, and a started attack is called off.
    if (e.stunT > 0) {
      e._navLeap = null;
      if (e.state === 'rush') houndTo(e, 'recover'); else if (e.state === 'crouch') { houndTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 700 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    // Mid nav-leap/drop (platform graph): ride the validated arc to its landing.
    if (e._navLeap) {
      stepNavLeap(world, e, dt);
      if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = K.respawn; }
      return;
    }
    const dx = pc.x - c.x, adx = Math.abs(dx), face = dx >= 0 ? 1 : -1;
    const dist = Math.hypot(dx, pc.y - c.y), level = Math.abs(pc.y - c.y) <= K.band;
    const los = lineOfSight(world, c, pc);
    const seen = dist < K.sight && level && los;
    const gapSeen = dist < K.sight && los; // in sight at any elevation (across a pit, above, below)
    const aware = dist < K.sight + 40 && los; // on-screen presence: prowl even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight); // alert memory: pursuit point when sight briefly breaks
    const tgtX = gapSeen ? pc.x : perc.x, tgtY = gapSeen ? pc.y : perc.y;
    // The unreachable-edge snarl: a visible tell (gold/fire particles + a short chirp) while it
    // paces an edge it cannot cross, instead of freezing silently at the ledge.
    const snarl = () => {
      e.barkT = K.bark;
      play('enemyCharge', { e, dur: 0.18 });
      for (let i = 0; i < 4; i++) world.effects.particle(c.x + face * 16, c.y - 14, face * (36 + i * 16), -46 - (i % 2) * 26, 0.34, i % 2 ? '#ff4c26' : '#ffca42', 240);
    };
    // Walks `dir` at `speed` if the floor allows it and it stays inside its leash (else stands).
    // After a nav leap onto the player's ledge the leash widens to its home territory.
    const walk = (dir, speed) => {
      const homeD = c.x - e.homeX, lim = e._navEngaged ? K.territory : K.leash, out = Math.abs(homeD) >= lim && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, 700 * dt);
      return true;
    };
    if (e.state === 'watch') {
      // Whole-screen sight: a visible player engages it at once — near (inside its leash) straight
      // away, farther off when a platform-nav route exists inside its territory (the nav-engaged
      // leash then widens to that territory so it can actually cross the room after you).
      const navRoute = gapSeen && e.cool <= 0 ? navStepFor(world, e, K, pc.x, pc.y) : null;
      if (gapSeen && e.cool <= 0 && (Math.abs(pc.x - e.homeX) < K.leash + 60 || navRoute)) {
        houndStalk(e); e.lostT = 0; e.pinT = 0;
        if (navRoute) e._navEngaged = true;
      }
      else if (aware) {
        if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 700 * dt); // visible but unreachable: prowl the dais, never freeze
        if (e.grounded && (e.barkT || 0) <= 0) snarl();
      }
      else {
        const home = e.homeX - c.x;
        if (Math.abs(home) > 4 && walk(Math.sign(home), 40)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 700 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'stalk') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { houndTo(e, 'watch'); e.cool = K.cancelCool; e._navEngaged = false; }
      else {
        if (adx > 6) e.dir = face;
        let moved = false;
        // Mid-range feint (every other stalk cycle, deterministic): at striking distance from a
        // grounded player it gives ground for a beat — a circling feint — before committing to the
        // crouch. Still `stalk`, so the phase order is unchanged; the utility anti-repeat then
        // varies which stalk actually crouches on the first beat.
        e.feintT = Math.max(0, (e.feintT || 0) - dt);
        e.feintCool = Math.max(0, (e.feintCool || 0) - dt);
        if (e.feintT > 0) {
          moved = walk(-face, K.back * 0.85);
          if (!moved) e.feintT = 0; // backed onto a ledge: feint over, hunt properly
        } else if (level && seen && p.grounded && e.grounded && e.t >= K.stalkMin && e.cool <= 0 && e.feintCool <= 0
          && adx >= K.atkMin && adx <= K.atkMax + 130 && houndRoom(world, e, face, 6, 3) >= 6) {
          if ((e.cycle || 1) % 2 === 0) { e.feintT = K.feint; e.feintCool = K.feintCool; }
          else e.feintCool = 1.2; // this cycle commits at once; the next may feint
        }
        // Platform nav: walking to you is blocked (ledge/wall/another elevation) but a
        // validated step/gap/drop route exists inside territory — take it, with a crisp
        // arc, instead of pacing. Only against a grounded player (never chases empty air),
        // and the graph never offers hazard landings or hazard crossings.
        if (e.grounded && p.grounded && (gapSeen || perc.alertT > 0) && (!level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2)) {
          const navStep = navStepFor(world, e, K, tgtX, tgtY);
          if (navStep && navStep.action !== 'walk') {
            if (startNavJump(world, e, navStep)) { e.dir = navStep.dir; e._navEngaged = true; moved = true; }
          } else if (navStep && navStep.edge && navStep.action === 'walk' && navStep.dir === face) {
            moved = walk(face, K.speed);
          }
        }
        // Patrol latch: while you are unreachable by walking (ledge/wall/spikes between us, or
        // another elevation), pace the WHOLE platform instead of jittering at the edge. The latch
        // releases after the far-bound turn (e.paced) to try a real advance again. Point-blank on
        // its own floor and the runway backoff below keep their pinned-crouch paths untouched.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the crouch even while I back off cleanly
          if (moved) e.pacing = false;
        } else if (!moved && level && seen && p.grounded && houndRoom(world, e, face, K.safe) < K.safe) {
          // In range but with too little floor toward you for a rush (you stand near a ledge): back off
          // for the runway while it can, rather than stopping short of it forever. Never when you are airborne.
          moved = walk(-face, K.back);
        }
        if (!moved && (!level || adx > K.atkMax || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 700 * dt);
        if (e.pacing && e.grounded && (gapSeen || aware) && (e.barkT || 0) <= 0) snarl(); // unreachable edge: pace and snarl, never a statue
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.stalkMin && e.cool <= 0 && (e.feintT || 0) <= 0 && seen && e.landT >= K.landed && e.grounded && (inBand || pinned)
          && houndRoom(world, e, face, K.safe) >= K.safe) {
          e.dir = face;
          // Utility pick + attack token: a lone hound always crouches at once; in a crowd
          // the room coordinator hands the melee slots out fairly.
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', minD: K.atkMin, maxD: K.atkMax },
            { action: 'advance', canCross: true },
            { action: 'backoff' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'melee', K.crouch + K.rush + K.recover + 0.5)) {
              e.pinT = 0;
              houndTo(e, 'crouch');
              play('hookLatch', { e, dur: K.crouch });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'crouch') {
      e.vx = approach(e.vx, 0, 900 * dt); // brakes hard, facing locked
      if (e.t >= K.crouch) { houndTo(e, 'rush'); e.rushD = 0; play('rocketFire', { e }); }
    } else if (e.state === 'rush') {
      const left = K.rush - e.rushD, step = Math.min(K.rushSpeed * dt, left);
      // Stops before a ledge, a wall or a hazard rather than going over it.
      if (left <= 0.01 || houndRoom(world, e, e.dir, step + 1, step + 1) < step + 1) { e.vx = 0; houndTo(e, 'recover'); }
      else {
        e.vx = e.dir * step / dt; grav();
        const bx = e.x;
        moveBody(world.level, e, dt);
        e.rushD += Math.abs(e.x - bx);
        if (e.hitX) { e.vx = 0; houndTo(e, 'recover'); }
        else if (e.rushD >= K.rush - 0.01) houndTo(e, 'recover'); // full-length rush: keep the speed — recover skids it out
        return;
      }
    } else if (e.state === 'recover') {
      // The skid: a full rush carries its speed into recovery and slides out over ~0.4 s (the
      // punish window) — but never off a ledge/hazard or into a wall: no floor ahead kills the slide.
      if (e.vx !== 0 && houndRoom(world, e, Math.sign(e.vx) || e.dir, 6, 3) < 6) e.vx = 0;
      e.vx = approach(e.vx, 0, 650 * dt);
      if (e.t >= K.recover) { houndStalk(e); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = K.respawn; }
  },
  ...look('wk_hound', 'wk_salvager', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 6) % 2)),
  onDeath(world, e) { burst(world, e, ['#c9b9ae', '#ffca42', '#7a4a2a', '#171931'], 14); play('hurt', { e, ev: 'death' }); },
});

// --- the Ossuary Mimic --------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left, e.high = the orb flies high; art reads exactly these):
//   sealed  a shrine, harmless. Blocks every hit (the block hook; the clang is the Choir's guard cue). Wakes
//           when the player is inside .sight with a line of sight for .notice s (seen continuously), or at
//           once when a hit is blocked by a player inside .provoke with a line of sight.
//   rattle  .75 s, shielded, harmless: the warning. On entry it LOCKS e.dir to the side the player is on and
//           e.high (the player airborne with their feet >= .high px above the floor); never retargeted.
//   burst   .25 s, vulnerable. On entry it fires ONE deflectable orb horizontally in e.dir (.speed px/s)
//           from its centre x at floor - (high ? highY : lowY), unless rock is in the muzzle (never fires through
//           a wall). Walking behind it changes nothing: the lock holds.
//   open    1.6 s, vulnerable and harmless; then sealed again (it must notice you again).
// Contact never hurts. Stuns, the Hook and hits never stall or cancel the timeline: only e.t moves it.
const mimicTo = (e, state) => { e.state = state; e.t = 0; };
function mimicFire(world, e) {
  const K = EXTRA.mimic, x = e.x + e.w / 2, y = e.y + e.h - (e.high ? K.highY : K.lowY), lv = world.level;
  for (let d = 0; d <= e.w / 2 + K.muzzle; d += 2) if (lv.isSolidAt(x + e.dir * d, y)) return; // the muzzle is in rock
  fireHostile(world, e, x, y, e.dir * K.speed, 0, K.life);
}
registerEnemyKind('wk_mimic', {
  w: EXTRA.mimic.w, h: EXTRA.mimic.h, hp: EXTRA.mimic.hp, anchored: true,
  init(e) { e.state = 'sealed'; e.t = 0; e.seenT = 0; e.provoked = false; e.high = false; e.dir = -1; },
  update(world, e, dt) {
    const K = EXTRA.mimic, p = world.player, c = center(e), pc = center(p);
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0; e.grabbed = false;
    e.t += dt;
    if (e.state === 'sealed') {
      const seen = Math.hypot(pc.x - c.x, pc.y - c.y) <= K.sight && lineOfSight(world, c, pc);
      e.seenT = seen ? e.seenT + dt : 0;
      if (e.seenT >= K.notice || e.provoked) {
        e.seenT = 0; e.provoked = false;
        if (Math.abs(pc.x - c.x) > 6) e.dir = pc.x >= c.x ? 1 : -1; // (dead centre: keeps its side)
        e.high = !p.grounded && e.y + e.h - (p.y + p.h) >= K.high;
        mimicTo(e, 'rattle');
        play('enemyCharge', { e, dur: K.rattle });
      }
    } else if (e.state === 'rattle') {
      if (e.t >= K.rattle) { mimicTo(e, 'burst'); mimicFire(world, e); }
    } else if (e.state === 'burst') {
      if (e.t >= K.burst) mimicTo(e, 'open');
    } else if (e.state === 'open') {
      if (e.t >= K.open) { e.seenT = 0; e.provoked = false; mimicTo(e, 'sealed'); }
    }
  },
  // Sealed and rattling it ignores every hit; a hit from a player close enough, who can see it, wakes it.
  block(world, e) {
    if (e.state !== 'sealed' && e.state !== 'rattle') return false;
    const c = center(e), pc = center(world.player);
    if (e.state === 'sealed' && Math.hypot(pc.x - c.x, pc.y - c.y) <= EXTRA.mimic.provoke && lineOfSight(world, c, pc)) e.provoked = true;
    play('deflect', { e });
    return true;
  },
  ...look('wk_mimic', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'sealed' ? 2 : 0)),
  onDeath(world, e) { burst(world, e, ['#c9b9ae', '#e6ddcc', '#ffca42', '#34203a'], 16); play('hurt', { e, ev: 'death' }); world.effects.addShake(2); },
});

// --- the Censer Warden --------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands near its home, harmless; a merely visible player (any elevation) makes it
//            patrol. Sees you (EXTRA.censer.sight, line of sight, you inside its leash) -> stalk,
//            where a gap it cannot cross means pacing + ember-orbs across it (gapBand), never frozen.
//   stalk    paces on solid floor (never off a ledge, into a wall or past its leash) to hold mid-range
//            ({atkMin..atkMax}). Closer than atkMin it backs away, but being hugged point-blank for
//            .45 s commits it to the windup anyway (pinT is pressure time, not blocked time).
//            After .stalkMin and cooldown, grounded and in sight -> windup (locks e.dir).
//   windup   .65 s, frozen, facing locked (never retargeted). Harmless. A Hook or a Hook-drop stun
//            cancels -> stalk; landed hits do not (5 HP: poise, js/entities/enemy.js).
//   swing    .30 s, committed forward sweep: on entry fires two deflectable ember orbs (low forward +
//            high angled) if the muzzle is clear of rock. Contact hurts ONLY during swing.
//   recover  1.0 s, slumped and harmless -> stalk with cooldown.
const censerTo = (e, state) => { e.state = state; e.t = 0; };
function censerFire(world, e) {
  const K = EXTRA.censer, lv = world.level;
  const cx = e.x + e.w / 2, bottom = e.y + e.h;
  const clear = (y) => {
    for (let d = 0; d <= e.w / 2 + K.muzzle; d += 2) if (lv.isSolidAt(cx + e.dir * d, y)) return false;
    return true;
  };
  const yLow = bottom - K.lowY;
  if (clear(yLow)) fireHostile(world, e, cx + e.dir * (e.w / 2 + 2), yLow, e.dir * K.speedLow, 0, K.life);
  const yHigh = bottom - K.highY;
  if (clear(yHigh)) fireHostile(world, e, cx + e.dir * (e.w / 2 + 1), yHigh, e.dir * K.speedHighX, K.speedHighY, K.life);
}
registerEnemyKind('wk_censer', {
  w: EXTRA.censer.w, h: EXTRA.censer.h, hp: EXTRA.censer.hp, anchored: false, respawn: EXTRA.censer.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.pdir = -1;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.censer, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    if (e.grabbed) {
      if (e.state === 'swing') censerTo(e, 'recover');
      else if (e.state === 'windup') { censerTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'swing') censerTo(e, 'recover');
      else if (e.state === 'windup') { censerTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 700 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    const dx = pc.x - c.x, adx = Math.abs(dx), face = dx >= 0 ? 1 : -1;
    const dist = Math.hypot(dx, pc.y - c.y), level = Math.abs(pc.y - c.y) <= K.band;
    const los = lineOfSight(world, c, pc);
    const seen = dist < K.sight && level && los;
    const gapSeen = dist < K.sight && los; // in sight at any elevation (across a pit, above, below)
    const aware = dist < K.sight + 40 && los; // on-screen presence: patrol even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight); // alert memory when sight briefly breaks
    const walk = (dir, speed) => {
      const homeD = c.x - e.homeX, out = Math.abs(homeD) >= K.leash && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, 600 * dt);
      return true;
    };
    if (e.state === 'watch') {
      if (gapSeen && e.cool <= 0 && Math.abs(pc.x - e.homeX) < K.leash + 60) { censerTo(e, 'stalk'); e.lostT = 0; e.pinT = 0; }
      else if (aware) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 700 * dt); } // visible across a gap: patrol, never freeze at the edge
      else {
        const home = e.homeX - c.x;
        if (Math.abs(home) > 4 && walk(Math.sign(home), 34)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 700 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'stalk') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { censerTo(e, 'watch'); e.cool = K.cancelCool; }
      else {
        if (adx > 6) e.dir = face;
        const blockedAhead = !level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2; // floor breaks before reaching them
        const gapBand = gapSeen && blockedAhead && adx >= K.atkMin && adx <= K.gapMax;
        let moved = false;
        // Patrol latch (see the Hound): pace the whole platform while the player is unreachable
        // by walking, and swing ember orbs across the gap (gapBand) instead of freezing.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the swing even while I back off cleanly
          if (moved) e.pacing = false;
        }
        if (!moved && (!level || adx > K.atkMax || gapBand)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 700 * dt);
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.stalkMin && e.cool <= 0 && gapSeen && e.grounded && (inBand || pinned || gapBand)) {
          e.dir = face;
          // Utility pick + attack token (ranged across a gap, melee in hand): adapt to
          // distance/airborne/gap state instead of swinging on a fixed loop.
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, acrossGap: gapBand, gapBand, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: gapBand, minD: K.atkMin, maxD: gapBand ? K.gapMax : K.atkMax },
            { action: 'advance' },
            { action: 'backoff' },
            { action: 'patrol' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, gapBand ? 'ranged' : 'melee', K.windup + K.swing + K.recover + 0.5)) {
              e.pinT = 0;
              censerTo(e, 'windup');
              play('enemyCharge', { e, dur: K.windup });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'windup') {
      e.vx = approach(e.vx, 0, 900 * dt);
      if (e.t >= K.windup) {
        censerTo(e, 'swing');
        censerFire(world, e);
        play('rocketFire', { e });
      }
    } else if (e.state === 'swing') {
      if (houndRoom(world, e, e.dir, 6, 3) >= 6) e.vx = approach(e.vx, e.dir * 52, 800 * dt);
      else e.vx = 0;
      if (e.t >= K.swing) { e.vx = 0; censerTo(e, 'recover'); }
    } else if (e.state === 'recover') {
      e.vx = approach(e.vx, 0, 900 * dt);
      if (e.t >= K.recover) { censerTo(e, 'stalk'); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = K.respawn; }
  },
  ...look('wk_censer', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'windup' || e.state === 'swing' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#f0b64d', '#ff4c26', '#688c82', '#130e22'], 16); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});

// --- the Spindle Weaver -------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.aimX/Y = locked Silk Snare center, e.needles = 3 anchors):
//   watch    hovers near its home, bobbing; harmless. Sees you (EXTRA.spindle.sight, line of sight) -> weave.
//   weave    skirmishes to a diagonal perch above you (away from rock, inside leash). Rushed (inside .rush):
//            skitters away/upward. After .weaveMin and cooldown, in range with sight (or cornered) -> aim.
//   aim      0.72 s, frozen, legs splayed. Locks a Silk Snare focal point (with subtle horizontal lead)
//            and poises 3 Loom Needles around its halo aimed through the snare; NEVER retargets.
//            Losing sight, stun, or Hook cancels -> weave with cooldown.
//   volley   0.34 s, snaps the 3 poised Loom Needles in a staggered barrage (t = 0.00, 0.09, 0.18 s)
//            that converge through the snare and scissor past it; all 3 are deflectable -> spent.
//   spent    0.95 s, curled and drifting gently down, wide open -> weave on opposite side.
// Contact never hurts; the converging 3-needle Silk Snare barrage is the entire attack.
const spindleTo = (e, state) => { e.state = state; e.t = 0; };
function spindleAnchor(lv, cx, cy, dx, dy) {
  for (let s = 1; s >= 0.25; s -= 0.25) {
    const x = cx + dx * s, y = cy + dy * s;
    if (!lv.isSolidAt(x, y)) return { x, y };
  }
  return { x: cx, y: cy };
}
function spindleFireNeedle(world, e, n) {
  const S = EXTRA.spindle;
  n.fired = true;
  n.firedAt = e.t;
  const sp = S.orbSpeed * (n.crown ? S.crownScale : 1);
  if (!world.level.isSolidAt(n.x, n.y)) {
    fireHostile(world, e, n.x, n.y, Math.cos(n.a) * sp, Math.sin(n.a) * sp, S.life, {
      sprite: 'wk_spindle_needle',
      rotate: true,
      r: 4,
      crown: !!n.crown,
      trail: { back: '#120d21cc', core: n.crown ? '#fff2c8' : '#ff4c26', len: n.crown ? 34 : 26 },
      burstColors: ['#ff4c26', '#f1b74e', '#fff2c8', '#9c2842'],
    });
  }
  const cols = n.crown ? ['#fff2c8', '#ff4c26', '#f1b74e'] : ['#f1b74e', '#ff4c26', '#9c2842'];
  for (let k = 0; k < 6; k++) {
    const ka = n.a + (k - 2.5) * 0.42;
    const ks = 45 + (k % 3) * 28;
    world.effects.particle(n.x, n.y, Math.cos(ka) * ks, Math.sin(ka) * ks, 0.22, cols[k % cols.length], 0);
  }
  e.vx -= Math.cos(n.a) * (n.crown ? S.recoil * 0.65 : S.recoil * 0.28);
  e.vy -= Math.sin(n.a) * (n.crown ? S.recoil * 0.65 : S.recoil * 0.28);
  if (n.crown) {
    play('rocketFire', { e });
    world.effects.addShake(1.5);
  }
}
registerEnemyKind('wk_spindle', {
  w: EXTRA.spindle.w, h: EXTRA.spindle.h, hp: EXTRA.spindle.hp, anchored: false, respawn: EXTRA.spindle.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0;
    e.aimX = e.homeX; e.aimY = e.homeY + 32; e.aimA = Math.PI / 2; e.needles = [];
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const S = EXTRA.spindle, p = world.player, c = center(e), pc = center(p);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    if (e.grabbed) {
      if (e.state === 'volley') spindleTo(e, 'spent');
      else if (e.state === 'aim') { spindleTo(e, 'weave'); e.cool = S.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'volley') spindleTo(e, 'spent');
      else if (e.state === 'aim') { spindleTo(e, 'weave'); e.cool = S.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 320 * dt); e.vy = approach(e.vy, 0, 320 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < S.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, S.sight);
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 240;
    if (toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Idle patrol sweep around home instead of hanging frozen in midair (context-steered).
      const gx = e.homeX + Math.sin(e.animT * 0.95) * 28;
      const gy = e.homeY + Math.sin(e.animT * 1.4 + 0.9) * 10;
      const sv = steerAerial(world, e, gx, gy, { speed: 44 });
      tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 1.8) * 3;
      rate = 170;
      if (seen && e.cool <= 0 && Math.hypot(pc.x - e.homeX, pc.y - e.homeY) < S.leash + S.sight * 0.5) {
        spindleTo(e, 'weave'); e.lostT = 0; e.pinT = 0; e.side = pc.x >= e.homeX ? -1 : 1;
      }
    } else if (e.state === 'weave') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > S.lose || e.lostT > S.lostFor || homeD > S.leash + 28) {
        spindleTo(e, 'watch'); e.cool = S.cancelCool;
      } else {
        const nearCeil = world.level.isSolidAt(c.x, c.y - 44);
        const rushed = toPlayer.len < S.rush;
        if (rushed) {
          const a = norm(-toPlayer.x, nearCeil ? 0.15 : -toPlayer.y - 0.55);
          tx = a.x * S.back; ty = a.y * S.back; rate = 680;
          e.side = pc.x >= c.x ? -1 : 1;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          let gx = tp.x + e.side * S.flank, gy = tp.y - S.up;
          if (world.level.isSolidAt(gx, gy - 44)) gy += 28;
          const h = norm(gx - e.homeX, gy - e.homeY);
          if (h.len > S.leash) { gx = e.homeX + h.x * S.leash; gy = e.homeY + h.y * S.leash; }
          if (hits(world, e, gx, gy)) { gx = tp.x - e.side * S.flank; }
          const sv = steerAerial(world, e, gx, gy, { speed: S.speed, flankSide: e.side });
          tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 3.2) * 6;
          if (nearCeil && ty < 0) ty = 0;
          rate = 460;
        }
        const pinned = rushed && e.pinT >= S.cornered;
        const inBand = toPlayer.len >= S.atkMin && toPlayer.len <= S.atkMax;
        if (e.t >= S.weaveMin && e.cool <= 0 && seen && ((inBand && !rushed) || pinned)) {
          const ctx = utilityContext(world, e, { atkMin: S.atkMin, atkMax: S.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, antiAir: true, minD: S.atkMin, maxD: S.atkMax },
            { action: 'flank' },
            { action: 'backoff' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'ranged', S.aim + S.volley + S.spent + 0.4)) {
              const lt = leadTarget(c, p, S.orbSpeed, 0.28); // subtle predictive snare centre
              const sx = !world.level.isSolidAt(lt.x, pc.y) ? lt.x : pc.x;
              e.aimX = sx; e.aimY = pc.y;
              e.aimA = Math.atan2(e.aimY - c.y, e.aimX - c.x);
              const defs = [
                { ox: -30, oy: -8, at: 0, crown: false },
                { ox: 30, oy: -8, at: 0.07, crown: false },
                { ox: 0, oy: -34, at: 0.14, crown: true },
              ];
              e.needles = defs.map(d => {
                const pt = spindleAnchor(world.level, c.x, c.y, d.ox, d.oy);
                return { ox: d.ox, oy: d.oy, x: pt.x, y: pt.y, a: Math.atan2(e.aimY - pt.y, e.aimX - pt.x), at: d.at, fired: false, crown: d.crown };
              });
              spindleTo(e, 'aim');
              play('enemyCharge', { e, dur: S.aim });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'aim') {
      rate = 280;
      for (const n of e.needles) {
        const pt = spindleAnchor(world.level, c.x, c.y, n.ox, n.oy);
        n.x = pt.x; n.y = pt.y;
        n.a = Math.atan2(e.aimY - pt.y, e.aimX - pt.x);
      }
      if (!lineOfSight(world, c, pc)) { spindleTo(e, 'weave'); e.cool = S.cancelCool; releaseAttackToken(world, e); }
      else if (e.t >= S.aim) {
        spindleTo(e, 'volley');
        for (const n of e.needles) if (!n.fired && e.t >= n.at) spindleFireNeedle(world, e, n);
      }
    } else if (e.state === 'volley') {
      rate = 260;
      for (const n of e.needles) if (!n.fired && e.t >= n.at) spindleFireNeedle(world, e, n);
      if (e.t >= S.volley) spindleTo(e, 'spent');
    } else if (e.state === 'spent') {
      ty = 11; rate = 260;
      if (e.t >= S.spent) { spindleTo(e, 'weave'); e.cool = S.cool; e.side = -e.side; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_spindle', 'wk_tracker', e => (e.hurtT > 0 ? 2 : e.state === 'aim' || e.state === 'volley' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#f4bc54', '#b5314a', '#fff4cc', '#120d21'], 16); play('hurt', { e, ev: 'death' }); },
});

// --- the Ink Reaver (District C — The Registry) -------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands tall on its archive dais, harmless. Sees you (EXTRA.reaver.sight, band, LOS) -> stalk.
//   stalk    strides rapidly on solid floor (never off a ledge or past leash) to hold mid-range
//            ({atkMin..atkMax}). Closer than atkMin it backsteps fast, but being hugged point-blank
//            (pinT pressure) commits it to the poise anyway. After .stalkMin and cooldown, grounded
//            and in sight -> poise (locks e.dir).
//   poise    0.55 s, smoothly brakes, facing locked (never retargets). Harmless. A Hook or a Hook-drop
//            stun cancels -> stalk; landed hits do not (6 HP: poise).
//   cleave   0.26 s, lunges forward along solid floor (contact hurts ONLY during cleave) while launching
//            two staggered deflectable Ink-Crescent waves: low horizontal at t=0.00 s, rising diagonal at t=0.10 s.
//   recover  0.68 s, glaive jammed in the floor, harmless -> stalk with cooldown.
const reaverTo = (e, state) => { e.state = state; e.t = 0; };
function reaverFire(world, e, high) {
  const K = EXTRA.reaver, lv = world.level;
  const cx = e.x + e.w / 2, bottom = e.y + e.h;
  const y = bottom - (high ? 22 : 12);
  for (let d = 0; d <= e.w / 2 + K.muzzle; d += 2) if (lv.isSolidAt(cx + e.dir * d, y)) return;
  const mx = cx + e.dir * (e.w / 2 + 4);
  const a = high ? (e.dir > 0 ? -K.highAng : Math.PI + K.highAng) : (e.dir > 0 ? 0 : Math.PI);
  const sp = high ? K.speedHigh : K.speedLow;
  fireHostile(world, e, mx, y, Math.cos(a) * sp, Math.sin(a) * sp, K.life, {
    sprite: 'wk_reaver_crescent',
    rotate: true,
    r: 6,
    high: !!high,
    trail: { back: '#0e141fcc', core: high ? '#e5ac47' : '#c4ebd2', len: high ? 28 : 32 },
    burstColors: ['#c4ebd2', '#e5ac47', '#ff4c26', '#538b7d'],
  });
  const cols = high ? ['#e5ac47', '#ff4c26', '#c4ebd2'] : ['#c4ebd2', '#83bca0', '#e5ac47'];
  for (let k = 0; k < 6; k++) {
    const ka = a + (k - 2.5) * 0.38;
    const ks = 55 + (k % 3) * 28;
    world.effects.particle(mx, y, Math.cos(ka) * ks, Math.sin(ka) * ks, 0.24, cols[k % cols.length], 0);
  }
  if (!high) {
    play('rocketFire', { e });
    world.effects.addShake(1.5);
  }
}
registerEnemyKind('wk_reaver', {
  w: EXTRA.reaver.w, h: EXTRA.reaver.h, hp: EXTRA.reaver.hp, anchored: false, respawn: EXTRA.reaver.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.firedHigh = false; e.pdir = -1;
    e._navLeap = null; e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.reaver, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    if (e.grabbed) {
      e._navLeap = null;
      if (e.state === 'cleave') reaverTo(e, 'recover');
      else if (e.state === 'poise') { reaverTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      e._navLeap = null;
      if (e.state === 'cleave') reaverTo(e, 'recover');
      else if (e.state === 'poise') { reaverTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 720 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    // Mid nav-leap/drop (see the Hound): ride the validated arc.
    if (e._navLeap) {
      stepNavLeap(world, e, dt);
      if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = K.respawn; }
      return;
    }
    const dx = pc.x - c.x, adx = Math.abs(dx), face = dx >= 0 ? 1 : -1;
    const dist = Math.hypot(dx, pc.y - c.y), level = Math.abs(pc.y - c.y) <= K.band;
    const los = lineOfSight(world, c, pc);
    const seen = dist < K.sight && level && los;
    const gapSeen = dist < K.sight && los; // in sight at any elevation (across a pit, above, below)
    const aware = dist < K.sight + 40 && los; // on-screen presence: patrol even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight);
    const tgtX = gapSeen ? pc.x : perc.x, tgtY = gapSeen ? pc.y : perc.y;
    const walk = (dir, speed, accel = 760) => {
      const homeD = c.x - e.homeX, lim = e._navEngaged ? K.territory : K.leash, out = Math.abs(homeD) >= lim && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, accel * dt);
      return true;
    };
    if (e.state === 'watch') {
      if (gapSeen && e.cool <= 0 && Math.abs(pc.x - e.homeX) < K.leash + 72) { reaverTo(e, 'stalk'); e.lostT = 0; e.pinT = 0; }
      else if (aware) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 720 * dt); } // visible across a gap: patrol, never freeze at the edge
      else {
        const home = e.homeX - c.x;
        if (Math.abs(home) > 4 && walk(Math.sign(home), 48)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 720 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'stalk') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { reaverTo(e, 'watch'); e.cool = K.cancelCool; e._navEngaged = false; }
      else {
        if (adx > 6) e.dir = face;
        const blockedAhead = !level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2; // floor breaks before reaching them
        const gapBand = gapSeen && blockedAhead && adx >= K.atkMin && adx <= K.gapMax;
        let moved = false;
        // Platform nav (small hops only for this heavy): step/gap/drop to a grounded
        // player when walking is blocked; across wider gaps it keeps its gap pressure.
        if (blockedAhead && e.grounded && p.grounded && (gapSeen || perc.alertT > 0)) {
          const navStep = navStepFor(world, e, K, tgtX, tgtY);
          if (navStep && navStep.action !== 'walk') {
            if (startNavJump(world, e, navStep)) { e.dir = navStep.dir; e._navEngaged = true; moved = true; }
          } else if (navStep && navStep.edge && navStep.action === 'walk' && navStep.dir === face) {
            moved = walk(face, K.speed);
          }
        }
        // Patrol latch (see the Hound): pace the whole platform while unreachable by walking, and
        // launch the cleave's Ink-Crescent waves across the gap (gapBand), never frozen.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back, 980);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the poise even while I back off cleanly
          if (moved) e.pacing = false;
        }
        if (!moved && (!level || adx > K.atkMax || gapBand)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 760 * dt);
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.stalkMin && e.cool <= 0 && gapSeen && e.grounded && (inBand || pinned || gapBand)) {
          e.dir = face;
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, acrossGap: gapBand, gapBand, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: gapBand, antiAir: true, minD: K.atkMin, maxD: gapBand ? K.gapMax : K.atkMax },
            { action: 'advance' },
            { action: 'backoff' },
            { action: 'patrol' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, gapBand ? 'ranged' : 'melee', K.poise + K.cleave + K.recover + 0.5)) {
              e.pinT = 0; e.firedHigh = false;
              reaverTo(e, 'poise');
              play('enemyCharge', { e, dur: K.poise });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'poise') {
      e.vx = approach(e.vx, 0, 520 * dt);
      if (e.t >= K.poise) {
        reaverTo(e, 'cleave');
        reaverFire(world, e, false);
      }
    } else if (e.state === 'cleave') {
      if (!e.firedHigh && e.t >= 0.10) {
        e.firedHigh = true;
        reaverFire(world, e, true);
      }
      if (houndRoom(world, e, e.dir, 6, 3) >= 6) e.vx = approach(e.vx, e.dir * K.lungeSpeed, 1400 * dt);
      else e.vx = 0;
      if (e.t >= K.cleave) { e.vx = 0; reaverTo(e, 'recover'); }
    } else if (e.state === 'recover') {
      e.vx = approach(e.vx, 0, 880 * dt);
      if (e.t >= K.recover) { reaverTo(e, 'stalk'); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = K.respawn; }
  },
  ...look('wk_reaver', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'poise' || e.state === 'cleave' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#c4ebd2', '#83bca0', '#e5ac47', '#182433'], 18); play('hurt', { e, ev: 'death' }); world.effects.addShake(2); },
});

// --- the Ink Nautilus (District C — The Registry) -----------------------------------------------
// e.state (e.t = seconds in the state, e.jets = 5 sweeping gravity-arcing Ink-Globule shots):
//   watch    hovers near home on pulsing siphon rings; harmless. Sees you -> flutter.
//   flutter  fast buoyant skirmisher that darts to a high diagonal perch, jetting away if rushed.
//   seal     0.60 s, smoothly brakes, locks a sweeping parabolic Ink-Torrent (5 curving arcs)
//            drawn as a swirling ink-vortex + dotted parabolic preview curves; NEVER retargets.
//   burst    0.46 s, sprays 5 pressurized gravity-arcing Abyssal Ink-Globules (t = 0.00..0.32 s)
//            in a sweeping parabolic curtain while jetting backward on siphon recoil -> spent.
//   spent    0.65 s, brass eye half-shut, tentacles limp and drifting down -> flutter on opposite side.
// Contact never hurts; the sweeping parabolic Ink-Torrent is its entire attack.
const mothTo = (e, state) => { e.state = state; e.t = 0; };
function nautilusSpray(world, e, j, idx) {
  const M = EXTRA.moth, c = center(e);
  j.fired = true;
  j.firedAt = e.t;
  const mx = c.x + (e.dir || 1) * 14, my = c.y + 6;
  if (!world.level.isSolidAt(mx, my)) {
    fireHostile(world, e, mx, my, j.vx, j.vy, M.life, {
      sprite: 'wk_nautilus_glob',
      rotate: true,
      r: 6,
      grav: M.grav,
      trail: { back: '#0e141fcc', core: idx % 2 === 0 ? '#5ca38e' : '#ff4c26', len: 26 },
      burstColors: ['#0e141f', '#5ca38e', '#b5e3c6', '#ff4c26', '#e3a649'],
    });
  }
  const a = Math.atan2(j.vy, j.vx);
  const cols = ['#b5e3c6', '#5ca38e', '#ff4c26', '#e3a649'];
  for (let k = 0; k < 5; k++) {
    const ka = a + (k - 2) * 0.36;
    const ks = 42 + (k % 3) * 26;
    world.effects.particle(mx, my, Math.cos(ka) * ks, Math.sin(ka) * ks, 0.24, cols[k % cols.length], 120);
  }
  e.vx -= Math.cos(a) * M.recoil;
  e.vy -= Math.sin(a) * M.recoil * 0.6;
  if (idx === 0 || idx === 4) {
    play('rocketFire', { e });
    world.effects.addShake(1.3);
  }
}
registerEnemyKind('wk_moth', {
  w: EXTRA.moth.w, h: EXTRA.moth.h, hp: EXTRA.moth.hp, anchored: false, respawn: EXTRA.moth.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0;
    e.aimX = e.homeX; e.aimY = e.homeY + 40; e.jets = [];
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const M = EXTRA.moth, p = world.player, c = center(e), pc = center(p);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    if (e.grabbed) {
      if (e.state === 'burst') mothTo(e, 'spent');
      else if (e.state === 'seal') { mothTo(e, 'flutter'); e.cool = M.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'burst') mothTo(e, 'spent');
      else if (e.state === 'seal') { mothTo(e, 'flutter'); e.cool = M.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 320 * dt); e.vy = approach(e.vy, 0, 320 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < M.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, M.sight);
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 260;
    if (e.state !== 'seal' && e.state !== 'burst' && toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Idle patrol sweep around home instead of hovering frozen in midair (context-steered).
      const gx = e.homeX + Math.sin(e.animT * 0.85) * 28;
      const gy = e.homeY + Math.sin(e.animT * 1.3 + 2.1) * 11;
      const sv = steerAerial(world, e, gx, gy, { speed: 46 });
      tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 2.4) * 3;
      rate = 190;
      if (seen && e.cool <= 0 && Math.hypot(pc.x - e.homeX, pc.y - e.homeY) < M.leash + M.sight * 0.5) {
        mothTo(e, 'flutter'); e.lostT = 0; e.pinT = 0; e.side = pc.x >= e.homeX ? -1 : 1;
      }
    } else if (e.state === 'flutter') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > M.lose || e.lostT > M.lostFor || homeD > M.leash + 28) {
        mothTo(e, 'watch'); e.cool = M.cancelCool;
      } else {
        const nearCeil = world.level.isSolidAt(c.x, c.y - 38);
        const rushed = toPlayer.len < M.rush;
        if (rushed) {
          const a = norm(-toPlayer.x, nearCeil ? 0.15 : -toPlayer.y - 0.5);
          tx = a.x * M.back; ty = a.y * M.back; rate = 640;
          e.side = pc.x >= c.x ? -1 : 1;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          let gx = tp.x + e.side * M.flank, gy = tp.y - M.up;
          if (world.level.isSolidAt(gx, gy - 38)) gy += 24;
          const h = norm(gx - e.homeX, gy - e.homeY);
          if (h.len > M.leash) { gx = e.homeX + h.x * M.leash; gy = e.homeY + h.y * M.leash; }
          if (hits(world, e, gx, gy)) { gx = tp.x - e.side * M.flank; }
          const sv = steerAerial(world, e, gx, gy, { speed: M.speed, flankSide: e.side });
          tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 3.6) * 8;
          if (nearCeil && ty < 0) ty = 0;
          rate = 440;
        }
        const pinned = rushed && e.pinT >= M.cornered;
        const inBand = toPlayer.len >= M.atkMin && toPlayer.len <= M.atkMax;
        if (e.t >= M.flutterMin && e.cool <= 0 && seen && ((inBand && !rushed) || pinned)) {
          const ctx = utilityContext(world, e, { atkMin: M.atkMin, atkMax: M.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, antiAir: true, minD: M.atkMin, maxD: M.atkMax },
            { action: 'flank' },
            { action: 'backoff' },
          ], ctx);
          if (pick.action !== 'attack') { e.cool = 0.12; }
          else if (!claimAttackToken(world, e, 'ranged', M.seal + M.burst + M.spent + 0.4)) { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          else {
          e.dir = pc.x >= c.x ? 1 : -1;
          const lt = leadTarget(c, p, M.globSpeed, 0.28); // predictive centre of the arc
          e.aimX = !world.level.isSolidAt(lt.x, pc.y) ? lt.x : pc.x;
          e.aimY = pc.y;
          // Compute ballistic center velocity so the middle globule arcs right through (aimX, aimY),
          // then sweep 5 pressurized ink-globules across a parabolic fan!
          const mx = c.x + e.dir * 14, my = c.y + 6;
          const dist = Math.max(40, Math.hypot(e.aimX - mx, e.aimY - my));
          const flightT = Math.max(0.28, Math.min(0.85, dist / M.globSpeed));
          const cvx = (e.aimX - mx) / flightT;
          const cvy = (e.aimY - my - 0.5 * M.grav * flightT * flightT) / flightT;
          const baseA = Math.atan2(cvy, cvx);
          const baseSp = Math.max(155, Math.min(270, Math.hypot(cvx, cvy)));
          const offsets = [-0.36, -0.18, 0, 0.18, 0.36];
          e.jets = offsets.map((off, idx) => {
            const a = baseA + off * e.dir;
            const sp = baseSp * (0.9 + idx * 0.05);
            return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, at: idx * 0.08, fired: false, firedAt: 0 };
          });
          mothTo(e, 'seal');
          play('enemyCharge', { e, dur: M.seal });
          }
        }
      }
    } else if (e.state === 'seal') {
      rate = 280;
      if (!lineOfSight(world, c, pc)) { mothTo(e, 'flutter'); e.cool = M.cancelCool; releaseAttackToken(world, e); }
      else if (e.t >= M.seal) {
        mothTo(e, 'burst');
        for (let idx = 0; idx < e.jets.length; idx++) {
          if (!e.jets[idx].fired && e.t >= e.jets[idx].at) nautilusSpray(world, e, e.jets[idx], idx);
        }
      }
    } else if (e.state === 'burst') {
      rate = 260;
      for (let idx = 0; idx < e.jets.length; idx++) {
        if (!e.jets[idx].fired && e.t >= e.jets[idx].at) nautilusSpray(world, e, e.jets[idx], idx);
      }
      if (e.t >= M.burst) mothTo(e, 'spent');
    } else if (e.state === 'spent') {
      ty = 12; rate = 260;
      if (e.t >= M.spent) { mothTo(e, 'flutter'); e.cool = M.cool; e.side = -e.side; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_moth', 'wk_tracker', e => (e.hurtT > 0 ? 2 : e.state === 'seal' || e.state === 'burst' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#b5e3c6', '#5ca38e', '#e3a649', '#0e141f'], 18); play('hurt', { e, ev: 'death' }); },
});

// --- the Kiln Beetle (District A — The Intake) --------------------------------------------------
// e.state (e.t = seconds in state, e.dir = facing):
//   watch    dormant furnace-scarab on solid stone; harmless. Sees you -> scuttle.
//   scuttle  scuttles on solid floor (never off ledges) holding mortar range ({atkMin..atkMax}).
//   stoker   0.58 s, brakes & cranks split boiler carapace open, twin chimney plumes telegraph.
//   erupt    0.38 s, superheated shell hurts on contact; erupts 4 high-arching Molten Slag-Bombs
//            (grav: 320) symmetrically left & right like an artillery umbrella -> vent.
//   vent     0.72 s, boiler cracked open venting steam, harmless -> scuttle.
const kilnTo = (e, state) => { e.state = state; e.t = 0; };
function kilnErupt(world, e) {
  const K = EXTRA.kiln, lv = world.level, d = e.dir || 1;
  const cx = e.x + e.w / 2 + d * 6, topY = e.y - 4;
  // Predictive pressure (ai.js leadTarget): the whole fan leans a little along the
  // player's current motion, so a runner is pressured but the fan's shape is unchanged.
  const lt = leadTarget({ x: cx, y: topY }, world.player, 220, 0.28);
  const bias = Math.max(-22, Math.min(22, (lt.x - center(world.player).x) * 0.18));
  const shots = [
    { vx: d * 95 + bias, vy: -210 },
    { vx: d * 165 + bias, vy: -235 },
    { vx: d * 235 + bias, vy: -255 },
  ];
  for (const s of shots) {
    if (!lv.isSolidAt(cx, topY)) {
      fireHostile(world, e, cx, topY, s.vx, s.vy, K.life, {
        sprite: 'wk_kiln_slag',
        rotate: true,
        r: 6,
        grav: K.grav,
        trail: { back: '#140f23cc', core: '#ff4c26', len: 26 },
        burstColors: ['#ff4c26', '#ebac52', '#fff1be', '#a72a39'],
      });
    }
  }
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + d * (0.1 + (k / 9) * 0.9);
    const sp = 75 + (k % 3) * 35;
    world.effects.particle(cx, topY, Math.cos(a) * sp, Math.sin(a) * sp, 0.30, k % 2 ? '#ff4c26' : '#ffe28a', 260);
  }
  play('rocketFire', { e });
  world.effects.addShake(1.8);
}
registerEnemyKind('wk_kiln', {
  w: EXTRA.kiln.w, h: EXTRA.kiln.h, hp: EXTRA.kiln.hp, anchored: false, respawn: EXTRA.kiln.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.pdir = -1;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.kiln, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    if (e.grabbed) {
      if (e.state === 'erupt') kilnTo(e, 'vent');
      else if (e.state === 'stoker') { kilnTo(e, 'scuttle'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'erupt') kilnTo(e, 'vent');
      else if (e.state === 'stoker') { kilnTo(e, 'scuttle'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 720 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    const dx = pc.x - c.x, adx = Math.abs(dx), face = dx >= 0 ? 1 : -1;
    const dist = Math.hypot(dx, pc.y - c.y), level = Math.abs(pc.y - c.y) <= K.band;
    const los = lineOfSight(world, c, pc);
    const seen = dist < K.sight && level && los;
    const gapSeen = dist < K.sight && los; // in sight at any elevation (across a pit, above, below)
    const aware = dist < K.sight + 40 && los; // on-screen presence: patrol even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight);
    const walk = (dir, speed) => {
      const homeD = c.x - e.homeX, out = Math.abs(homeD) >= K.leash && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, 700 * dt);
      return true;
    };
    if (e.state === 'watch') {
      if (gapSeen && e.cool <= 0 && Math.abs(pc.x - e.homeX) < K.leash + 72) { kilnTo(e, 'scuttle'); e.lostT = 0; e.pinT = 0; }
      else if (aware) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 720 * dt); } // visible across a gap: patrol, never freeze at the edge
      else {
        const home = e.homeX - c.x;
        if (Math.abs(home) > 4 && walk(Math.sign(home), 42)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 720 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'scuttle') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { kilnTo(e, 'watch'); e.cool = K.cancelCool; }
      else {
        if (adx > 6) e.dir = face;
        const blockedAhead = !level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2; // floor breaks before reaching them
        const gapBand = gapSeen && blockedAhead && adx >= K.atkMin && adx <= K.gapMax;
        let moved = false;
        // Patrol latch (see the Hound): pace the whole platform while unreachable by walking, and
        // erupt slag bombs across the gap (gapBand) instead of freezing at the edge.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the stoker even while I back off cleanly
          if (moved) e.pacing = false;
        }
        if (!moved && (!level || adx > K.atkMax || gapBand)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 720 * dt);
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.scuttleMin && e.cool <= 0 && gapSeen && e.grounded && (inBand || pinned || gapBand)) {
          e.dir = face;
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, acrossGap: gapBand, gapBand, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, minD: K.atkMin, maxD: gapBand ? K.gapMax : K.atkMax },
            { action: 'advance' },
            { action: 'backoff' },
            { action: 'patrol' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'ranged', K.stoker + K.erupt + K.vent + 0.5)) {
              e.pinT = 0;
              kilnTo(e, 'stoker');
              play('enemyCharge', { e, dur: K.stoker });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'stoker') {
      e.vx = approach(e.vx, 0, 620 * dt);
      if (e.t >= K.stoker) { kilnTo(e, 'erupt'); kilnErupt(world, e); }
    } else if (e.state === 'erupt') {
      e.vx = approach(e.vx, 0, 820 * dt);
      if (e.t >= K.erupt) kilnTo(e, 'vent');
    } else if (e.state === 'vent') {
      e.vx = approach(e.vx, 0, 820 * dt);
      if (e.t >= K.vent) { kilnTo(e, 'scuttle'); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = K.respawn; }
  },
  ...look('wk_kiln', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'stoker' || e.state === 'erupt' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#ff4c26', '#e09a43', '#ffe28a', '#353a4a'], 18); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});

// --- the Spine Lantern (District B — The Vertebrae) ---------------------------------------------
// e.state (e.t = seconds in state):
//   watch    hovers gently on thermal draft near home; harmless. Sees you -> drift.
//   drift    drifts smoothly to mid-height near you, whipping away if rushed.
//   toll     0.58 s, smoothly brakes, unfurls 360° rotating Solar-Cross Compass telegraph.
//   flare    0.36 s, Twin-Phase Pinwheel Nova: Pulse 1 (0.00 s) fires 4 cardinal (+) Ember-Spindle
//            Bolts; Pulse 2 (0.16 s) fires 4 diagonal (x) Ember-Spindle Bolts (all 8 deflectable) -> dim.
//   dim      0.68 s, internal eye-flame dims to ash-blue, drifts gently down -> drift.
// Contact never hurts; the 8-bolt Twin-Phase Pinwheel Nova is its entire attack.
const lanternTo = (e, state) => { e.state = state; e.t = 0; };
function lanternPulse(world, e, diag) {
  const L = EXTRA.lantern, c = center(e);
  const base = diag ? Math.PI / 4 : 0;
  for (let j = 0; j < 4; j++) {
    const a = base + (j * Math.PI) / 2;
    const ox = c.x + Math.cos(a) * 14, oy = c.y + Math.sin(a) * 14;
    if (!world.level.isSolidAt(ox, oy)) {
      fireHostile(world, e, ox, oy, Math.cos(a) * L.boltSpeed, Math.sin(a) * L.boltSpeed, L.life, {
        sprite: 'wk_lantern_bolt',
        rotate: true,
        r: 5,
        diag: !!diag,
        trail: { back: '#120d21cc', core: diag ? '#ebad48' : '#ff4c26', len: 26 },
        burstColors: ['#ff4c26', '#ebad48', '#fff0c6', '#9c2640'],
      });
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = base + (k * Math.PI) / 4;
    world.effects.particle(c.x, c.y, Math.cos(a) * 65, Math.sin(a) * 65, 0.22, k % 2 ? '#ff4c26' : '#ffe794', 0);
  }
  play('rocketFire', { e });
  world.effects.addShake(1.4);
}
registerEnemyKind('wk_lantern', {
  w: EXTRA.lantern.w, h: EXTRA.lantern.h, hp: EXTRA.lantern.hp, anchored: false, respawn: EXTRA.lantern.respawn,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0; e.pulse2 = false;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const L = EXTRA.lantern, p = world.player, c = center(e), pc = center(p);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    if (e.grabbed) {
      if (e.state === 'flare') lanternTo(e, 'dim');
      else if (e.state === 'toll') { lanternTo(e, 'drift'); e.cool = L.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'flare') lanternTo(e, 'dim');
      else if (e.state === 'toll') { lanternTo(e, 'drift'); e.cool = L.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 320 * dt); e.vy = approach(e.vy, 0, 320 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < L.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, L.sight);
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 260;
    if (toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Idle patrol drift around home instead of hanging frozen in midair (context-steered).
      const gx = e.homeX + Math.sin(e.animT * 0.8) * 26;
      const gy = e.homeY + Math.sin(e.animT * 1.25 + 1.5) * 10;
      const sv = steerAerial(world, e, gx, gy, { speed: 42 });
      tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 2.2) * 3;
      rate = 180;
      if (seen && e.cool <= 0 && Math.hypot(pc.x - e.homeX, pc.y - e.homeY) < L.leash + L.sight * 0.5) {
        lanternTo(e, 'drift'); e.lostT = 0; e.pinT = 0; e.side = pc.x >= e.homeX ? -1 : 1;
      }
    } else if (e.state === 'drift') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > L.lose || e.lostT > L.lostFor || homeD > L.leash + 28) {
        lanternTo(e, 'watch'); e.cool = L.cancelCool;
      } else {
        const nearCeil = world.level.isSolidAt(c.x, c.y - 42);
        const rushed = toPlayer.len < L.rush;
        if (rushed) {
          const a = norm(-toPlayer.x, nearCeil ? 0.15 : -toPlayer.y - 0.45);
          tx = a.x * L.back; ty = a.y * L.back; rate = 600;
          e.side = pc.x >= c.x ? -1 : 1;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          let gx = tp.x + e.side * L.flank, gy = tp.y - L.up;
          if (world.level.isSolidAt(gx, gy - 42)) gy += 24;
          const h = norm(gx - e.homeX, gy - e.homeY);
          if (h.len > L.leash) { gx = e.homeX + h.x * L.leash; gy = e.homeY + h.y * L.leash; }
          if (hits(world, e, gx, gy)) { gx = tp.x - e.side * L.flank; }
          const sv = steerAerial(world, e, gx, gy, { speed: L.speed, flankSide: e.side });
          tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 3.0) * 7;
          if (nearCeil && ty < 0) ty = 0;
          rate = 420;
        }
        const pinned = rushed && e.pinT >= L.cornered;
        const inBand = toPlayer.len >= L.atkMin && toPlayer.len <= L.atkMax;
        if (e.t >= L.driftMin && e.cool <= 0 && seen && ((inBand && !rushed) || pinned)) {
          const ctx = utilityContext(world, e, { atkMin: L.atkMin, atkMax: L.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, antiAir: true, minD: L.atkMin, maxD: L.atkMax },
            { action: 'flank' },
            { action: 'backoff' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'ranged', L.toll + L.flare + L.dim + 0.4)) {
              e.pulse2 = false;
              lanternTo(e, 'toll');
              play('enemyCharge', { e, dur: L.toll });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'toll') {
      rate = 280;
      if (!lineOfSight(world, c, pc)) { lanternTo(e, 'drift'); e.cool = L.cancelCool; releaseAttackToken(world, e); }
      else if (e.t >= L.toll) {
        lanternTo(e, 'flare');
        lanternPulse(world, e, false);
      }
    } else if (e.state === 'flare') {
      rate = 260;
      if (!e.pulse2 && e.t >= 0.16) {
        e.pulse2 = true;
        lanternPulse(world, e, true);
      }
      if (e.t >= L.flare) lanternTo(e, 'dim');
    } else if (e.state === 'dim') {
      ty = 12; rate = 260;
      if (e.t >= L.dim) { lanternTo(e, 'drift'); e.cool = L.cool; e.side = -e.side; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_lantern', 'wk_tracker', e => (e.hurtT > 0 ? 2 : e.state === 'toll' || e.state === 'flare' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#ff4c26', '#ebad48', '#fff0c6', '#3c4960'], 18); play('hurt', { e, ev: 'death' }); },
});

// --- the Vesper Peacock (District B — The Vertebrae / Long Gallery) ------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands folded on its spot, harmless. The player inside .range with a line of sight for
//            .notice s (seen continuously) and a free attack token -> spread.
//   spread   .72 s locked telegraph: the fan opens wide and e.aim, e.muzzleX/Y are fixed on the
//            player's position THEN, never retargeted. Losing sight, a stun or the Hook cancels
//            (-> watch, short cooldown, no quills).
//   release  .26 s: fires five slow, deflectable quills in a fan (+-fanHalf around e.aim) from the
//            muzzle, each with its own lane. Harmless, as always.
//   spent    1.25 s: the fan wilts to the floor, the candles go out and the eyes shut. Harmless;
//            then watch with a cooldown before it may open again.
const peacockTo = (e, state) => { e.state = state; e.t = 0; };
function peacockMuzzle(e) {
  const K = EXTRA.peacock, d = e.dir || 1;
  return { x: e.x + e.w / 2 + d * K.muzzleForward, y: e.y + e.h - K.muzzleUp };
}
function peacockFan() {
  const h = EXTRA.peacock.fanHalf;
  return [-h, -h / 2, 0, h / 2, h];
}
function peacockFire(world, e) {
  const K = EXTRA.peacock, lv = world.level, fan = peacockFan();
  const mx = e.muzzleX, my = e.muzzleY, aim = e.aim;
  for (let i = 0; i < fan.length; i++) {
    const a = aim + fan[i];
    if (lv.isSolidAt(mx, my)) continue;
    fireHostile(world, e, mx, my, Math.cos(a) * K.quillSpeed, Math.sin(a) * K.quillSpeed, K.life, {
      sprite: 'wk_peacock_quill',
      rotate: true,
      r: 5,
      trail: { back: '#141026cc', core: i === 2 ? '#fffbd5' : '#ffca42', len: 26 },
      burstColors: ['#ffca42', '#db4d48', '#2f9389', '#fffbd5'],
    });
  }
  for (let k = 0; k < 9; k++) {
    const a = aim + fan[0] + (k / 8) * (fan[4] - fan[0]);
    const sp = 55 + (k % 3) * 24;
    world.effects.particle(mx, my, Math.cos(a) * sp, Math.sin(a) * sp, 0.26, ['#ffca42', '#63c7a3', '#db4d48', '#fffbd5'][k % 4], 0);
  }
  play('rocketFire', { e });
  world.effects.addShake(1.2);
}
registerEnemyKind('wk_peacock', {
  w: EXTRA.peacock.w, h: EXTRA.peacock.h, hp: EXTRA.peacock.hp, anchored: true, respawn: EXTRA.peacock.respawn,
  init(e) {
    e.state = 'watch'; e.t = 0; e.seenT = 0; e.cool = 0; e.dir = -1;
    e.aim = Math.PI; e.muzzleX = e.spawnX + e.w / 2; e.muzzleY = e.spawnY + e.h - EXTRA.peacock.muzzleUp;
  },
  update(world, e, dt) {
    const K = EXTRA.peacock;
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0;
    const c = { x: e.x + e.w / 2, y: e.y + 16 }, pc = center(world.player);
    const disturbed = e.stunT > 0 || e.grabbed;
    e.grabbed = false;
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    const dist = Math.hypot(pc.x - c.x, pc.y - c.y);
    const los = lineOfSight(world, c, pc);
    const seen = !disturbed && dist <= K.range && los;
    const perc = updatePerception(world, e, dt, K.range);
    if (e.state === 'watch' || e.state === 'spent') {
      const fx = seen || perc.alertT <= 0 ? pc.x : perc.x;
      if (Math.abs(fx - c.x) > 6) e.dir = fx >= c.x ? 1 : -1;
    }
    if (e.state === 'watch') {
      const m = peacockMuzzle(e);
      e.muzzleX = m.x; e.muzzleY = m.y;
      e.seenT = seen ? e.seenT + dt : 0;
      if (e.seenT >= K.notice && e.cool <= 0) {
        e.seenT = 0;
        if (claimAttackToken(world, e, 'ranged', K.spread + K.release + K.spent + 0.5)) {
          e.dir = pc.x >= c.x ? 1 : -1;
          const mz = peacockMuzzle(e);
          e.muzzleX = mz.x; e.muzzleY = mz.y;
          e.aim = Math.atan2(pc.y - mz.y, pc.x - mz.x);
          peacockTo(e, 'spread');
          play('enemyCharge', { e, dur: K.spread });
        }
      }
    } else if (e.state === 'spread') {
      if (disturbed || !los || dist > K.lose) {
        peacockTo(e, 'watch'); e.seenT = 0; e.cool = K.cancelCool; releaseAttackToken(world, e);
      } else if (e.t >= K.spread) {
        peacockFire(world, e);
        peacockTo(e, 'release');
      }
    } else if (e.state === 'release') {
      if (disturbed || e.t >= K.release) peacockTo(e, 'spent');
    } else if (e.state === 'spent') {
      if (e.t >= K.spent) { peacockTo(e, 'watch'); e.seenT = 0; e.cool = K.cool; releaseAttackToken(world, e); }
    }
  },
  ...look('wk_peacock', 'wk_eye', e => (e.hurtT > 0 ? 2 : e.state === 'spread' || e.state === 'release' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#ffca42', '#2f9389', '#db4d48', '#fffbd5'], 18); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});

// Contact: the Cantor, Ossuary Mimic, Spindle Weaver, Ink Nautilus, Vesper Peacock and Spine Lantern never; the Hanged and the Crier always (alive); the Flayer except while spent; the Veil Saint only mid-dive; the Bell Hound only mid-rush; the Censer Warden only mid-swing; the Ink Reaver only mid-cleave; the Kiln Beetle only mid-erupt.
export function extraHurts(e) {
  if (e.kind === 'wk_cantor' || e.kind === 'wk_mimic' || e.kind === 'wk_spindle' || e.kind === 'wk_moth' || e.kind === 'wk_lantern' || e.kind === 'wk_peacock') return false;
  if (e.kind === 'wk_flayer') return e.state !== 'spent';
  if (e.kind === 'wk_veil') return e.state === 'dive' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_hound') return e.state === 'rush' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_censer') return e.state === 'swing' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_reaver') return e.state === 'cleave' && !e.grabbed && !(e.stunT > 0);
  if (e.kind === 'wk_kiln') return e.state === 'erupt' && !e.grabbed && !(e.stunT > 0);
  return e.kind === 'wk_hanged' || e.kind === 'wk_crier';
}
