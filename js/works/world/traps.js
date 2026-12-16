// The Unending Works: TRAPS, room machinery with rules of its own (B14, the Tolling Walk).
//
// Three machines, each a new mechanic. They are data here (TRAPS, keyed by room id, in room tiles)
// and never glyphs in the map, so the editors, the door tools and the bake see a plain room:
//   metronome  a wall metronome keeps a beat. Spike rows in the floor (bands) rise one after the
//              other, one beat each: the band about to rise shows its tips for `warn` s first. Walk
//              in step behind the wave and every band is down when you reach it.
//   lantern    a lantern swings over a pit of slag. Glass panes bridge the pit, but a pane is solid
//              only while it lies inside the lantern's cone of light: ride the light across.
//   bell       the Gravity Bell. Strike it with the sword and up becomes down for `tolls` tolls:
//              you fall onto the ceiling and walk along it, then gravity comes back.
// A raised metronome band hurts like map spikes: 1 HP, knockback and i-frames where you stand
// (js/works/run.js hazard). Slag and pit falls cost 1 HP and return you to the last foothold.
// Every rule is a pure function of the trap's clock (run.traps.t), so a run replays exactly.
// The art is js/works/art/actors/traps.js (PROPS.trap); drawTraps below is the plain fallback.
import { TILE } from '../../config.js';
import { center } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { gold, fire } from '../../core/palette.js';

export const TRAP_RULES = {
  // beat: seconds per band; warn: tips showing before a band rises; rise: seconds to rise or sink;
  // full: spike height (px) when up; hot: height from which the spikes hurt.
  metronome: { beat: 0.8, warn: 0.35, rise: 0.1, full: 15, hot: 8 },
  // period: one swing there and back (s); swing: the arm's reach either side (rad); cone: the
  // light's half angle (rad); len: pivot to lantern (px).
  lantern: { period: 5, swing: 0.45, cone: 0.42, len: 64 },
  // tolls of `toll` s each upside down; reach: how close a slash must pass; rest: before it rings again.
  bell: { tolls: 4, toll: 0.9, reach: 14, rest: 0.4 },
};

// A room of your own may carry traps too: rooms[id].traps in its custom data (custom.js), in
// exactly this shape. makeTraps(roomId, mine) uses those when given (and non-empty), else the
// shipped list above. The Room editor's Traps settings (editor/rooms/) write them; the author
// tool checks them (tools/works/custom-apply.mjs checkTraps) before a save can reach the game.
//
// Positions in room tiles. metronome: the prop's feet (c, r = the floor row) and its bands
// [c0, c1] on spike row `row` (the floor is row + 1). lantern: the pivot (c, r) and its panes
// (tiles c0..c1 on row r, `w` tiles a pane). bell: the pivot (c, r) under the ceiling.
export const TRAPS = {
  B14: [
    { kind: 'metronome', c: 11, r: 12, row: 11, bands: [[19, 23], [26, 30], [33, 37]] },
    { kind: 'lantern', c: 54.5, r: 1, panes: { c0: 46, c1: 63, r: 12, w: 2 } },
    { kind: 'bell', c: 68.5, r: 8 },
    { kind: 'bell', c: 86.5, r: 8 },
  ],
};

// --- state ----------------------------------------------------------------------------------------
// run.traps = { t, list: [...], flip } for the current room (null where there are none).
export function makeTraps(roomId, mine) {
  const defs = Array.isArray(mine) && mine.length ? mine : TRAPS[roomId];
  if (!defs) return null;
  const list = defs.map(d => {
    const s = { ...d, x: (d.c + 0.5) * TILE, y: d.r * TILE };
    if (d.kind === 'lantern') {
      const { c0, c1, r, w } = d.panes;
      s.y = d.r * TILE; // the pivot hangs from the top of its row
      s.panes = [];
      for (let c = c0; c + w - 1 <= c1; c += w) s.panes.push({ c0: c, c1: c + w - 1, r, on: false });
    }
    if (d.kind === 'bell') { s.x = d.c * TILE; s.y = d.r * TILE; s.cool = 0; s.swingT = Infinity; }
    return s;
  });
  return { t: 0, list, flip: null };
}

// --- metronome --------------------------------------------------------------------------------------
// Height (px) of band j at clock t: rising over `rise` at the start of its beat, sinking over the
// last `rise`; `warn` s before its beat it shows 4 px of tips (harmless).
export function bandHeight(m, j, t) {
  const R = TRAP_RULES.metronome, n = m.bands.length, cyc = n * R.beat;
  const u = (((t - j * R.beat) % cyc) + cyc) % cyc;
  if (u < R.beat) return Math.round(R.full * Math.min(1, u / R.rise, (R.beat - u) / R.rise));
  if (u > cyc - R.warn) return 4;
  return 0;
}
// The arm's swing (rad): at an extreme on every beat.
export const metronomeAngle = t => 0.55 * Math.cos(Math.PI * t / TRAP_RULES.metronome.beat);

// --- lantern ------------------------------------------------------------------------------------------
export const lanternAngle = t => TRAP_RULES.lantern.swing * Math.sin(2 * Math.PI * t / TRAP_RULES.lantern.period);
export function lanternPos(l, t) {
  const a = lanternAngle(t), L = TRAP_RULES.lantern.len;
  return { x: l.x + Math.sin(a) * L, y: l.y + Math.cos(a) * L, a };
}
// Is a point inside the light? (the cone points straight along the arm, away from the pivot)
export function inLight(l, t, x, y) {
  const p = lanternPos(l, t), d = Math.atan2(x - p.x, y - p.y);
  return y > p.y && Math.abs(d - p.a) < TRAP_RULES.lantern.cone;
}
const paneCenter = pn => ({ x: ((pn.c0 + pn.c1 + 1) / 2) * TILE, y: pn.r * TILE + TILE / 2 });

function updateLantern(world, l, t) {
  const level = world.level, p = world.player;
  for (const pn of l.panes) {
    const c = paneCenter(pn), want = inLight(l, t, c.x, c.y);
    if (want === pn.on) continue;
    // A pane never lights up through a body: it waits until every live body (the
    // player, foes and boss parts, as updateCrumbles sees them) is clear of it.
    if (want) {
      const x0 = pn.c0 * TILE, x1 = (pn.c1 + 1) * TILE, y0 = pn.r * TILE, y1 = y0 + TILE;
      const bodies = [p, ...(world.enemies || []).filter(e => !e.dead)];
      if (bodies.some(b => b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0)) continue;
    }
    pn.on = want;
    for (let cc = pn.c0; cc <= pn.c1; cc++) level.solid[pn.r * level.cols + cc] = want ? 1 : 0;
  }
}

// --- bell ----------------------------------------------------------------------------------------------
export const bellHit = b => ({ x: b.x, y: b.y + 30 }); // the waist of the bell, where the sword rings it
export const flipTime = () => TRAP_RULES.bell.tolls * TRAP_RULES.bell.toll;

function ring(world, tr, b) {
  const p = world.player;
  tr.flip = { t: 0, dur: flipTime(), bell: b, tolled: 0 };
  b.swingT = 0;
  p.gravSign = -1;
  p.grounded = false;
  p.jumping = false;
  p.vy = Math.min(p.vy, -40); // already lifting off
  play('deflect', { boss: 'cw' });
  world.effects.addShake(3);
}

function endFlip(world, tr) {
  const p = world.player;
  if (tr.flip) for (const b of tr.list) if (b.kind === 'bell') b.cool = TRAP_RULES.bell.rest;
  tr.flip = null;
  p.gravSign = 1;
  p.grounded = false;
}

// --- per step ------------------------------------------------------------------------------------------
// `slashHits(x, y, pad)`: the sword's arc test (abilities/sword.js inSlashArc), passed in by the run.
export function updateTraps(world, dt, slashHits) {
  const tr = world.works && world.works.traps;
  if (!tr) return;
  tr.t += dt;
  const t = tr.t, sl = world.sword && world.sword.slash;
  for (const s of tr.list) {
    if (s.kind === 'lantern') updateLantern(world, s, t);
    if (s.kind === 'bell') {
      s.cool = Math.max(0, s.cool - dt);
      s.swingT += dt;
      const h = bellHit(s);
      if (!tr.flip && s.cool <= 0 && sl && sl.t < 0.1 && slashHits && slashHits(h.x, h.y, TRAP_RULES.bell.reach)) ring(world, tr, s);
    }
  }
  if (tr.flip) {
    const f = tr.flip;
    f.t += dt;
    const k = Math.floor(f.t / TRAP_RULES.bell.toll);
    if (k > f.tolled && f.t < f.dur) { f.tolled = k; f.bell.swingT = 0; play('deflect', { boss: 'cw' }); }
    if (f.t >= f.dur) endFlip(world, tr);
  }
}

// A raised band touching the player, with its box and centre (for knockback away from it), or null.
export function trapHazardHit(world) {
  const tr = world.works && world.works.traps;
  if (!tr) return null;
  const p = world.player, R = TRAP_RULES.metronome;
  for (const s of tr.list) {
    if (s.kind !== 'metronome') continue;
    s.bands.forEach(([c0, c1], j) => { s.h = s.h || []; s.h[j] = bandHeight(s, j, tr.t); });
    for (let j = 0; j < s.bands.length; j++) {
      const h = s.h[j];
      if (h < R.hot) continue;
      const [c0, c1] = s.bands[j], x0 = c0 * TILE + 1, x1 = (c1 + 1) * TILE - 1, y1 = (s.row + 1) * TILE, y0 = y1 - h;
      if (p.x + 1 < x1 && p.x + p.w - 1 > x0 && p.y + 2 < y1 && p.y + p.h > y0) {
        return { cause: 'spikes', ch: '^', x: x0, y: y0, w: x1 - x0, h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
      }
    }
  }
  return null;
}

// A trap hazard's cause ('spikes'), or null.
export function trapHazard(world) {
  const hit = trapHazardHit(world);
  return hit ? hit.cause : null;
}

// No hazard foothold is kept among the trap machinery: a fall sends the player back to its start.
export function trapUnsafe(world) {
  const tr = world.works && world.works.traps;
  if (!tr) return false;
  if (tr.flip) return true;
  const c = center(world.player), col = c.x / TILE;
  for (const s of tr.list) {
    if (s.kind === 'metronome' && col > s.bands[0][0] - 1 && col < s.bands[s.bands.length - 1][1] + 2) return true;
    if (s.kind === 'lantern' && col > s.panes[0].c0 - 1 && col < s.panes[s.panes.length - 1].c1 + 2) return true;
  }
  return false;
}

// A hazard return or a new room: gravity is down again and the bell is quiet.
export function settleTraps(world) {
  const tr = world.works && world.works.traps;
  world.player.gravSign = 1;
  if (tr) tr.flip = null;
}

// --- plain drawing (when no art hook draws them) ------------------------------------------------------------
export function drawTraps(g, world, tr) {
  const t = tr.t;
  for (const s of tr.list) {
    if (s.kind === 'metronome') {
      const a = metronomeAngle(t), fx = s.x, fy = s.r * TILE;
      g.fillStyle = '#6b3f24';
      g.fillRect(fx - 10, fy - 60, 20, 60);
      g.strokeStyle = gold;
      g.beginPath(); g.moveTo(fx, fy - 12); g.lineTo(fx + Math.sin(a) * 52, fy - 12 - Math.cos(a) * 52); g.stroke();
      s.bands.forEach(([c0, c1], j) => {
        const h = bandHeight(s, j, t), y1 = (s.row + 1) * TILE;
        g.fillStyle = h >= TRAP_RULES.metronome.hot ? '#c8c8d0' : fire;
        if (h) for (let c = c0; c <= c1; c++) g.fillRect(c * TILE + 2, y1 - h, TILE - 4, h);
      });
    }
    if (s.kind === 'lantern') {
      const p = lanternPos(s, t);
      g.strokeStyle = '#93582a';
      g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(p.x, p.y); g.stroke();
      g.fillStyle = gold;
      g.fillRect(Math.round(p.x - 4), Math.round(p.y - 4), 8, 10);
      for (const pn of s.panes) {
        g.fillStyle = pn.on ? '#8fc3c6' : 'rgba(79,125,140,0.35)';
        g.fillRect(pn.c0 * TILE + 1, pn.r * TILE + 2, (pn.c1 - pn.c0 + 1) * TILE - 2, pn.on ? 6 : 2);
      }
    }
    if (s.kind === 'bell') {
      g.fillStyle = tr.flip && tr.flip.bell === s ? '#c7a6ff' : '#9c6438';
      g.fillRect(Math.round(s.x - 14), Math.round(s.y + 6), 28, 46);
    }
  }
}
