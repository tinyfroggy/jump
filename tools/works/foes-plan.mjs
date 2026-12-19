#!/usr/bin/env node
// Plans the extra foes of the MV-04 density pass: reads the generated maps (js/works/room-maps.js),
// finds spots that suit each role (floor runs for walkers, ceilings for the hanged, open air for
// flyers, wall-side air for eyes), keeps them clear of doors, entries, rests, NPCs and pickups, and
// places them in small mixed groups (a walker with an eye over it, a guard with a shooter behind
// it, a flyer pack). Deterministic (seeded per room). Writes tools/works/foes-added.mjs, a plain
// list the author tool stamps into the maps (hand-edit it freely; re-running this overwrites it).
//
//   node tools/works/foes-plan.mjs          plan + write
//   node tools/works/foes-plan.mjs --print  also print every room with the new foes
//   node tools/works/foes-plan.mjs --check  write nothing; exit 1 if the committed plan is
//                                           not what the planner produces from the maps (D3-8)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { guardCli, plainMessage } from './cli.mjs';

// The plain-line guard is registered BEFORE the game data loads (D6-13):
// static imports resolve before any handler can run, so a missing
// depended-on file (foes-added.mjs, the room maps) used to die with a full
// Node stack trace naming absolute paths.
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
guardCli('foes-plan', ROOT);
let MAPS, DOOR_TABLE, RECTS, OLD, ROOM_DEFS;
try {
  const built = await import('../../js/works/room-maps.js');
  // The author stamps this plan before applying editor repaints and carving extra doors.
  MAPS = { ...built.MAPS, ...built.SHIPPED_MAPS };
  DOOR_TABLE = Object.fromEntries(Object.entries(built.DOOR_TABLE).map(([id, doors]) =>
    [id, doors.filter(door => !door.deep)]));
  ({ RECTS } = await import('../../js/works/world/layout.js'));
  ({ ADDED: OLD } = await import('./foes-added.mjs'));
  ({ ROOMS: ROOM_DEFS } = await import('../../js/works/rooms.js'));
} catch (e) {
  console.error(`foes-plan: ${plainMessage(e, ROOT)}`);
  process.exit(1);
}

// Unknown flags and stray positionals are a usage error before anything is
// planned or written — a typo'd --chek used to mean "write" and silently
// overwrite the plan file (D6-3).
for (const a of process.argv.slice(2)) {
  if (a === '--print' || a === '--check') continue;
  console.error(`foes-plan: unknown option "${a}" (usage: foes-plan [--print] [--check])`);
  process.exit(2);
}

const CW = 30, CH = 17;
const SOLID = new Set(['#', '%', 'X', 'A', 'G', 'H', 'Y']);
const FLOOR = new Set(['#', '%', 'X', '=']);
const HAZ = new Set(['^', 'v', '<', '>', '~']);
const FOES = new Set(['c', 'e', 'a', 'p', 't', 'q', 'h', 'f', 'w']);
const ENTS = new Set(['P', 'r', 'n', 'g', 'm', 'k', 'l', 'j', 'u', 'i', 'S', 'K']);
const SKIP = new Set(['B6', 'C8', 'C9', 'A13', 'B13', 'C13', 'B14', 'B15']); // boss arenas (and the B14 trap gallery)
// Foes per screen and the roles each district uses (weights).
const DISTRICT = {
  A: { per: 2.0, pool: { c: 4, e: 2, t: 2, p: 1 } },
  B: { per: 2.6, pool: { c: 3, e: 2, t: 2, p: 2, h: 2, f: 2, q: 1 } },
  C: { per: 3.0, pool: { c: 2, e: 2, t: 1, p: 2, h: 2, f: 3, q: 2, w: 2 } },
};
// A few rooms tuned by hand: the first room stays gentle, the hub rooms a bit lighter.
const COUNT = { A1: 1, A4: 1, C1: 3, C2: 3, C3: 1 };
const POOL = { A1: { c: 1 }, C3: { c: 1 }, C2: { c: 2, t: 1 } }; // C3: the Hook's practice room stays calm; C2 holds the Technician's rest
// Companions: what joins a group's first foe.
const PARTNER = { c: ['e', 't', 'c'], p: ['t', 'e'], q: ['w', 'e', 'f'], w: ['q', 'c', 'f'], h: ['h', 'c', 'f'], f: ['f', 't'], t: ['c', 'p'], e: ['c', 'p', 'q'] };

function rng(seed) {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Desync guard (D2-13): the plan below erases the previous plan's foes from the generated
// maps only where they are actually stamped (line "forget an older plan"). If foes-added.mjs
// holds a plan that was never stamped — foes-plan was run and author-works was not — that
// erasure silently no-ops while the older stamped foes stay and block spots, and a second
// run plans far fewer foes than the first. Refuse instead, and write nothing.
{
  const stale = [];
  for (const id of Object.keys(MAPS)) {
    if (SKIP.has(id)) continue;
    const g = MAPS[id];
    if ((OLD[id] || []).some(([c, r, ch]) => !g[r] || g[r][c] !== ch)) stale.push(id);
  }
  if (stale.length) {
    console.error(`foes-plan: foes-added.mjs does not match the foes stamped in room-maps.js (rooms: ${stale.slice(0, 8).join(', ')}${stale.length > 8 ? ', …' : ''}).\nRun node tools/works/author-works.mjs to stamp the current plan into the maps, then re-run foes-plan. Nothing was written.`);
    process.exit(1);
  }
}

const plan = {};
const print = process.argv.includes('--print');
for (const id of Object.keys(MAPS)) {
  if (SKIP.has(id)) continue;
  // The density pass plans the shipped rooms only. An editor-made room already holds
  // exactly the foes its author placed; stamping planned foes into it (and demanding a
  // re-plan whenever a beginner adds a room) would change their map behind their back
  // and make their work unshareable until they commit this generated plan too
  // (V2-BEG-12).
  if (ROOM_DEFS && ROOM_DEFS[id] && ROOM_DEFS[id].custom) continue;
  const g = MAPS[id].map(l => l.split(''));
  for (const [c, r, ch] of OLD[id] || []) if (g[r][c] === ch) g[r][c] = '.'; // forget an older plan (if stamped)
  const H = g.length, W = g[0].length;
  const at = (c, r) => (r < 0 || c < 0 || r >= H || c >= W ? '#' : g[r][c]);
  const air = (c, r) => at(c, r) === '.';
  // keep-out points: [c, r, radius]
  const keep = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = g[r][c];
    if (ENTS.has(ch)) keep.push([c, r, ch === 'r' || ch === 'P' ? 11 : 6]);
    if (FOES.has(ch)) keep.push([c, r, 5]);
  }
  for (const d of DOOR_TABLE[id] || []) for (let k = d.a; k <= d.b; k++) keep.push(d.side === 'L' || d.side === 'R' ? [d.wall, k, 8] : [k, d.wall, 8]);
  const clear = (c, r, extra = 0) => keep.every(([kc, kr, rad]) => Math.max(Math.abs(kc - c), Math.abs(kr - r)) > rad + extra);
  // Everything but the slow salvager patrol (it comes to you, charges or shoots) stays further
  // from the doors, so a room never opens with a swarm or a volley on the threshold.
  const doors = (DOOR_TABLE[id] || []).flatMap(d => Array.from({ length: d.b - d.a + 1 }, (_, i) => d.side === 'L' || d.side === 'R' ? [d.wall, d.a + i] : [d.a + i, d.wall]));
  const farFromDoors = (c, r) => doors.every(([dc, dr]) => Math.max(Math.abs(dc - c), Math.abs(dr - r)) > 13);

  // candidate spots per role
  const cand = { c: [], p: [], q: [], w: [], e: [], t: [], f: [], h: [] };
  // floor runs: air at row r with floor under it and headroom
  for (let r = 1; r < H - 1; r++) {
    let c = 0;
    while (c < W) {
      const ok = cc => air(cc, r) && air(cc, r - 1) && air(cc, r - 2) && FLOOR.has(at(cc, r + 1)) && !HAZ.has(at(cc - 1, r + 1)) && !HAZ.has(at(cc + 1, r + 1));
      if (!ok(c)) { c++; continue; }
      let e = c;
      while (e + 1 < W && ok(e + 1)) e++;
      const len = e - c + 1, mid = Math.floor((c + e) / 2);
      const head = cc => air(cc, r - 3);
      if (len >= 7) cand.c.push([mid, r, len]);
      if (len >= 10) cand.p.push([mid, r, len]);
      if (len >= 7 && head(mid) && head(mid - 1) && head(mid + 1)) cand.q.push([mid, r, len]);
      if (len >= 4) { cand.w.push([c + 1, r, len]); cand.w.push([e - 1, r, len]); }
      c = e + 1;
    }
  }
  for (let r = 2; r < H - 2; r++) for (let c = 2; c < W - 2; c++) {
    if (!air(c, r)) continue;
    let box = true;
    for (let dr = -1; dr <= 1 && box; dr++) for (let dc = -1; dc <= 1; dc++) if (!air(c + dc, r + dr)) { box = false; break; }
    // ground under within 10 rows, and not straight over hazards
    let floor = null;
    for (let k = 1; k <= 10; k++) { const ch = at(c, r + k); if (ch !== '.') { floor = ch; break; } }
    if (box && floor && !HAZ.has(floor)) {
      const height = (() => { let k = 1; while (air(c, r + k)) k++; return k; })();
      if (height >= 3) { cand.t.push([c, r]); cand.f.push([c, r]); }
      if ((SOLID.has(at(c - 2, r)) || SOLID.has(at(c + 2, r))) && height >= 3) cand.e.push([c, r]);
    }
    if (SOLID.has(at(c, r - 1)) && !HAZ.has(at(c, r - 1)) && air(c - 1, r) && air(c + 1, r)) {
      let k = 1;
      while (air(c, r + k)) k++;
      if (k >= 5 && !HAZ.has(at(c, r + k))) cand.h.push([c, r]);
    }
  }

  const screens = RECTS[id].reduce((s, [, , w, h]) => s + w * h, 0);
  const D = { ...DISTRICT[id[0]], pool: { ...(POOL[id] || DISTRICT[id[0]].pool) } };
  const have = g.flat().filter(ch => FOES.has(ch)).length;
  const want = Math.max(0, (COUNT[id] ?? Math.round(screens * D.per)) - have);
  const rand = rng('mv04:' + id);
  const pickRole = () => {
    const entries = Object.entries(D.pool).filter(([k]) => cand[k].length);
    const tot = entries.reduce((s, [, w]) => s + w, 0);
    let x = rand() * tot;
    for (const [k, w] of entries) if ((x -= w) < 0) return k;
    return entries.length ? entries[0][0] : null;
  };
  // at most two of the hardest hitters in one room (flayers dive, criers volley, choirs shield)
  const CAP = { f: 2, w: 2, q: 2 };
  const full = (role) => CAP[role] && g.flat().filter(ch => ch === role).length >= CAP[role];
  const free = (role, near) => full(role) ? [] : cand[role].filter(([c, r]) => clear(c, r) && (role === 'c' || farFromDoors(c, r)) && (!near || (Math.abs(c - near[0]) <= 12 && Math.abs(r - near[1]) <= 8)));
  const put = (role, c, r) => { g[r][c] = role; keep.push([c, r, 5]); (plan[id] || (plan[id] = [])).push([c, r, role]); };
  let placed = 0, tries = 0;
  while (placed < want && tries++ < 200) {
    const role = pickRole();
    if (!role) break;
    const spots = free(role);
    if (!spots.length) { D.pool[role] && (cand[role] = []); continue; }
    // best of a few random spots: the one farthest from the foes already there, so groups spread
    // over the whole room instead of bunching
    const far = ([c, r]) => Math.min(99, ...keep.filter(k => k[2] === 5).map(([kc, kr]) => Math.max(Math.abs(kc - c), Math.abs(kr - r))));
    let best = null, bestD = -1;
    for (let k = 0; k < 8; k++) { const s = spots[Math.floor(rand() * spots.length)], d = far(s); if (d > bestD) { best = s; bestD = d; } }
    const [c, r] = best;
    put(role, c, r);
    placed++;
    // one or two companions close by (in reach of the same fight)
    const mates = placed + 1 < want && rand() < 0.75 ? 2 : 1;
    for (let m = 0; m < mates && placed < want; m++) {
      const opts = PARTNER[role].filter(k => D.pool[k]);
      const k = opts[Math.floor(rand() * opts.length)];
      const near = free(k, [c, r]);
      if (!near.length) continue;
      const [nc, nr] = near[Math.floor(rand() * near.length)];
      put(k, nc, nr);
      placed++;
    }
  }
  if (print) console.log(`${id} (+${(plan[id] || []).length}, want ${want})\n${g.map((l, i) => String(i).padStart(3) + ' ' + l.join('')).join('\n')}\n`);
}

// Entry-fairness relocations after the hitbox update (visible-body attack boxes): a few
// patrolling salvagers were planned within the 2 s entry grace of a door; the same foes move
// along their floor away from the arrival (the density pass's foes and counts are unchanged).
const RELOCATED = {
  A5: { '9,15': [13,15] },
  B1: { '9,168': [13,168] },
  B7: { '11,15': [35,3] },
};
for (const [id, moves] of Object.entries(RELOCATED)) {
  for (const item of plan[id] || []) {
    const to = moves[`${item[0]},${item[1]}`];
    if (to) { item[0] = to[0]; item[1] = to[1]; }
  }
}

const total = Object.values(plan).reduce((s, l) => s + l.length, 0);
const lines = ['// Extra foes of the MV-04 density pass, planned by tools/works/foes-plan.mjs (deterministic) and', '// stamped into the maps by tools/works/author-works.mjs after the doors are carved. [col, row, glyph].', 'export const ADDED = {'];
for (const [id, l] of Object.entries(plan)) lines.push(`  ${id}: ${JSON.stringify(l)},`);
lines.push('};', '');
const plannedText = lines.join('\n');
if (process.argv.includes('--check')) {
  const committed = readFileSync(new URL('./foes-added.mjs', import.meta.url), 'utf8');
  if (committed !== plannedText) {
    console.error('foes-plan: foes-added.mjs does not match what the planner produces from room-maps.js (the committed plan is out of date).\nRun node tools/works/foes-plan.mjs, then node tools/works/author-works.mjs to stamp it, and commit both. Nothing was written.');
    process.exit(1);
  }
  console.log(`foes-plan: foes-added.mjs is up to date (${total} foes in ${Object.keys(plan).length} rooms)`);
} else {
  writeFileSync(new URL('./foes-added.mjs', import.meta.url), plannedText);
}
console.log(`planned ${total} foes in ${Object.keys(plan).length} rooms`);
for (const [id, l] of Object.entries(plan)) console.log(`  ${id}: ${l.map(x => x[2]).join('')}`);
