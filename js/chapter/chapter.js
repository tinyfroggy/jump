// The First Trial (M3): the experimental chapter mode.
//
// A run is a set of handcrafted rooms (js/chapter/rooms.js) joined by edge doors. Each room is
// its own RoomLevel; walking through an opening loads the neighbour and keeps the player's
// momentum. Chapter-only systems live here and never run in the Tutorial or the Sandbox:
//   - 3 HP, damage i-frames and knockback, hazards (spikes / slag / pits), fast retry
//   - checkpoints (every room entry + bells), weapon pedestals, relics, gates, secrets
//   - progress persistence (save.js) and local analytics (analytics.js)
// The shared simulation (js/game.js) calls in through chapterHold / chapterAfterMove /
// chapterAfterStep only when world.chapter is set.
import { TILE } from '../config.js';
import { center, rand, pick } from '../core/math.js';
import { play } from '../core/audio.js';
import { Effects } from '../world/effects.js';
import { createProps } from '../world/props.js';
import { resetPlayer, refillAirCharges, endAbility } from '../entities/player.js';
import { createEnemy } from '../entities/enemy.js';
import { WEAPONS, createArsenal, giveWeapon, resetArsenal } from '../weapons/arsenal.js';
import { createSword, resetSword, terrainPogo, inSlashArc } from '../abilities/sword.js';
import { SWORD } from '../tuning.js';
import { snapCamera } from '../render/camera.js';
import { addHitstop } from '../world/hitstop.js';
import { RoomLevel, T } from './room-level.js';
import { ROOMS, DOORS, START_ROOM, ROOM_ORDER, WEAPON_INTRO } from './rooms.js';
import { bakeRoom } from './render.js';
import { touchHurts } from './enemies.js';
import { createBoss, updateBoss, bossDefeated } from './boss.js';
import { loadSave, writeSave, clearSave, loadRecords, writeRecords } from './save.js';
import { track, flushAnalytics } from './analytics.js';

export const HEALTH = {
  max: 3,
  iframes: 1.0, // after any damage
  knockX: 150, knockY: 170, // knockback away from the source
  hitstop: 0.06,
  hazardFreeze: 0.32, // spikes / slag / pit: return to the last safe ground after this
  hazardIframes: 0.8,
  deathFreeze: 0.28, deathFadeIn: 0.18, // death: respawn at the checkpoint (total ~0.46 s)
  retryFade: 0.16,
  entryIframes: 0.35,
  // A hazard touched within this long of a damage hit (knocked into spikes by the hit) returns you
  // to safe ground without a second heart. Only hurt() (and the boss flood) opens this window:
  // hazard respawn and door i-frames never spare a hazard.
  knockGrace: 1.0,
};
const BANNER_TIME = 3.2;
const SAFE_CLEAR = 28; // no contact enemy within this many px of a safe-ground point
const BELL_BOX = { w: 14, h: 18 }, PICK_BOX = 16;

const WEAPON_IDS = new Set(WEAPONS.map(w => w.id));
const ROOM_IDS = new Set(Object.keys(ROOMS));
const BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));

// --- room parsing ------------------------------------------------------------------------
const parsed = new Map();
const LINKS = {};
for (const [a, b] of DOORS) {
  const [ra, ka] = a.split(':'), [rb, kb] = b.split(':');
  (LINKS[ra] || (LINKS[ra] = {}))[ka] = { room: rb, key: kb };
  (LINKS[rb] || (LINKS[rb] = {}))[kb] = { room: ra, key: ka };
}
export { LINKS };

const SOLIDS = new Set(['#', '%', 'X', 'Y', 'A', 'G']);
const GROUND_ENTITY = { c: 'crawler', h: 'charger', w: 'bulwark' };
const AIR_ENTITY = { d: 'drifter', s: 'sentry', o: 'pod' };

function runs(cells) {
  const out = [];
  let start = -1;
  cells.forEach((open, i) => {
    if (open && start < 0) start = i;
    if (!open && start >= 0) { out.push({ a: start, b: i - 1 }); start = -1; }
  });
  if (start >= 0) out.push({ a: start, b: cells.length - 1 });
  return out;
}

export function parseRoom(id) {
  if (parsed.has(id)) return parsed.get(id);
  const def = ROOMS[id];
  if (!def) throw new Error(`unknown room ${id}`);
  const map = def.map, rows = map.length, cols = map[0].length;
  const open = ch => !SOLIDS.has(ch);
  const openings = {
    L: runs(map.map(row => open(row[0]))),
    R: runs(map.map(row => open(row[cols - 1]))),
    T: runs([...map[0]].map(open)),
    B: runs([...map[rows - 1]].map(open)),
  };
  const ents = [], counters = {};
  const nth = ch => { counters[ch] = (counters[ch] || 0) + 1; return counters[ch] - 1; };
  let spawn = null;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const ch = map[r][c], x = c * TILE + TILE / 2, bottom = (r + 1) * TILE, cy = r * TILE + TILE / 2;
    const param = (def.params && def.params[ch] && def.params[ch][counters[ch] || 0]) || {};
    if (ch === 'P') spawn = { x, bottom };
    else if (GROUND_ENTITY[ch]) { nth(ch); ents.push({ type: 'enemy', spawn: { ...param, kind: GROUND_ENTITY[ch], x, bottom } }); }
    else if (AIR_ENTITY[ch]) { nth(ch); ents.push({ type: 'enemy', spawn: { ...param, kind: AIR_ENTITY[ch], x, bottom: cy + 5 + (ch === 'o' ? 1 : 0) } }); }
    else if (ch === 'B') ents.push({ type: 'bell', id: `${id}:${c},${r}`, x, bottom });
    else if (ch === 'W') { const p = def.params.W[nth('W')]; ents.push({ type: 'pedestal', id: `${id}:${c},${r}`, weapon: p.weapon || p, x, bottom }); }
    else if (ch === 'R') { nth('R'); ents.push({ type: 'relic', id: `${id}:relic`, x, y: cy }); }
    else if (ch === 'S') { const p = def.params.S[nth('S')]; ents.push({ type: 'sign', text: p.text || p, x, bottom }); }
    else if (ch === 'E') ents.push({ type: 'exit', x, bottom });
    else if (ch === 'K') ents.push({ type: 'boss', x, y: cy });
  }
  const links = LINKS[id] || {};
  const edges = { L: new Set(), R: new Set(), T: new Set() };
  for (const side of ['L', 'R', 'T']) {
    openings[side].forEach((o, i) => {
      if (!links[`${side}${i}`]) return;
      for (let k = o.a; k <= o.b; k++) edges[side].add(k);
    });
  }
  const info = { id, def, rows, cols, openings, ents, spawn, links, edges };
  parsed.set(id, info);
  return info;
}

// Where a player entering through `key` respawns: explicit def.entries[key] = [col, row] (the cell
// the feet stand in), else the first stone floor 1-3 columns inside the opening.
export function entrySpawn(info, key) {
  const ex = info.def.entries && info.def.entries[key];
  if (ex) return { x: ex[0] * TILE + TILE / 2, bottom: (ex[1] + 1) * TILE, key: `${info.id}:${key}` };
  const side = key[0], o = info.openings[side][+key.slice(1)], map = info.def.map;
  const cols = side === 'L' ? [1, 2, 3] : side === 'R' ? [info.cols - 2, info.cols - 3, info.cols - 4] : null;
  if (!o || !cols) return null;
  for (const c of cols) {
    for (let r = o.a; r < info.rows - 1; r++) {
      if (!SOLIDS.has(map[r][c]) && map[r + 1][c] === '#') return { x: c * TILE + TILE / 2, bottom: (r + 1) * TILE, key: `${info.id}:${key}` };
      if (SOLIDS.has(map[r][c])) break;
    }
  }
  return null;
}

// --- run state -----------------------------------------------------------------------------
function freshRun() {
  const info = parseRoom(START_ROOM);
  return {
    checkpoint: { room: START_ROOM, x: info.spawn.x, bottom: info.spawn.bottom, key: `${START_ROOM}:start` },
    owned: [], relics: [], broken: [], bells: [], pedestals: [], visited: [], flags: [],
    time: 0, deaths: 0, hits: 0, bossDone: false, complete: false,
  };
}

export function hasSave() {
  const s = loadSave(ROOM_IDS, WEAPON_IDS);
  return !!(s && !s.complete);
}

export function saveSummary() {
  const s = loadSave(ROOM_IDS, WEAPON_IDS);
  if (!s) return null;
  return { room: ROOMS[s.checkpoint.room].name, roomId: s.checkpoint.room, zone: ROOMS[s.checkpoint.room].zone, weapons: [...s.owned], owned: s.owned.length, relics: s.relics.length, time: s.time, deaths: s.deaths, complete: s.complete };
}

// A saved checkpoint that is outside its room or inside stone (a stale or edited save) falls back
// to that room's own spawn or first linked entry, else the chapter start.
function openCell(info, c, r) {
  if (c < 0 || r < 0 || c >= info.cols || r >= info.rows) return false;
  const t = info.def.map[r][c];
  return !SOLIDS.has(t) && !'^v<>~'.includes(t);
}
function sanitizeCheckpoint(cp) {
  const info = parseRoom(cp.room);
  // The whole 8x14 player box must be open, not just the centre column (Works S3-4
  // sibling): a checkpoint a few px off-centre into a neighbouring wall or hazard tile
  // otherwise spawns overlapping it.
  const PW = 8, PH = 14;
  const c0 = Math.floor((cp.x - PW / 2) / TILE), c1 = Math.floor((cp.x + PW / 2 - 0.001) / TILE);
  const r0 = Math.floor((cp.bottom - PH) / TILE), r1 = Math.floor((cp.bottom - 1) / TILE);
  let clear = cp.x > 0 && cp.bottom > 0 && Number.isFinite(cp.x) && Number.isFinite(cp.bottom) && c1 - c0 <= 1 && r1 - r0 <= 1;
  for (let r = r0; clear && r <= r1; r++) for (let c = c0; c <= c1; c++) if (!openCell(info, c, r)) clear = false;
  if (clear) return cp;
  const sp = info.spawn ? { ...info.spawn, key: `${cp.room}:spawn` }
    : Object.keys(info.links).map(k => entrySpawn(info, k)).find(Boolean);
  if (sp) return { room: cp.room, x: sp.x, bottom: sp.bottom, key: sp.key };
  return freshRun().checkpoint;
}

function persist(run) {
  if (run.dev) return; // developer room entry (devEnterRoom) never touches the player's save
  writeSave({
    checkpoint: run.checkpoint, owned: [...run.owned], relics: [...run.relics], broken: [...run.broken],
    bells: [...run.bells], pedestals: [...run.pedestals], visited: [...run.visited], flags: [...run.flags],
    time: run.time, deaths: run.deaths, hits: run.hits, bossDone: run.bossDone, complete: run.complete,
  });
}

// mode: 'continue' (saved run, or new if none) | 'new' (wipe the run, keep records)
export function startChapter(world, mode = 'continue') {
  let data = mode === 'continue' ? loadSave(ROOM_IDS, WEAPON_IDS) : null;
  if (data && data.complete) data = null;
  if (!data) { clearSave(); data = freshRun(); }
  data.checkpoint = sanitizeCheckpoint(data.checkpoint);
  const run = {
    hp: HEALTH.max, maxHp: HEALTH.max,
    checkpoint: { ...data.checkpoint },
    owned: new Set(data.owned), relics: new Set(data.relics), broken: new Set(data.broken),
    bells: new Set(data.bells), pedestals: new Set(data.pedestals), visited: new Set(data.visited), flags: new Set(data.flags),
    time: data.time, deaths: data.deaths, hits: data.hits || 0, bossDone: data.bossDone, complete: false,
    roomId: null, info: null, roomT: 0, safe: null, fade: null, banner: null, props: null, boss: null,
    attempt: 0, entryFrom: null, finished: null, records: loadRecords(),
  };
  world.chapter = run;
  world.damagePlayer = (amount, x, y, cause) => hurt(world, amount, x, y, cause);
  // One arsenal for the whole run: weapons persist through doors and deaths.
  world.arsenal = createArsenal(world.player, [...run.owned]);
  createSword(world);
  world.showHelp = false;
  world.station = null;
  world.toast = null;
  world.hitstop = 0;
  world.player.aim = { x: 1, y: 0 };
  track('chapter_start', { mode, room: run.checkpoint.room, owned: [...run.owned] });
  enterRoom(world, run.checkpoint.room, { spawn: run.checkpoint });
  persist(run);
  return run;
}

export function leaveChapter(world) {
  if (world.chapter) { persist(world.chapter); flushAnalytics(); }
  world.chapter = null;
  world.damagePlayer = null;
  // Chapter i-frames only tick in chapterAfterMove: clear them so they never leak into the
  // Tutorial or the Sandbox (the player would blink and ignore orbs forever).
  if (world.player) { world.player.iframeT = 0; world.player.hurtT = 0; }
}

// Clear weapon projectiles and the hook (their coordinates belong to the old room), keeping
// cooldowns, ammunition and the selected weapon.
function clearShots(world) {
  const a = world.arsenal;
  for (const w of WEAPONS) {
    if (w.release) w.release(world, a.states[w.id]);
    a.states[w.id] = w.createState();
  }
  if (world.player.ability && world.player.ability.kind === 'hookPull') endAbility(world.player);
}

// Builds the room and its contents. how: { spawn } (checkpoint / start) or { door: key, carry }
function enterRoom(world, id, how) {
  const run = world.chapter, info = parseRoom(id), def = info.def, p = world.player;
  const prev = run.roomId;
  if (prev && run.roomT > 0) track('room_exit', { room: prev, to: id, dur: +run.roomT.toFixed(2), use: usageSince(world, run.usage) });
  run.usage = usageSnapshot(world);
  const level = new RoomLevel({ ...def, id }, info.edges);
  level.bakeWith = bakeRoom;
  for (const w of level.cracked) if (run.broken.has(`${id}:${w.c},${w.r}`)) level.breakWall(w);
  level.onBreak = w => {
    run.broken.add(`${id}:${w.c},${w.r}`);
    play('explosion');
    world.effects.addShake(3);
    for (let i = 0; i < 10; i++) world.effects.particle(w.c * TILE + 8, w.r * TILE + 8, rand(-90, 90), rand(-120, 20), rand(0.3, 0.6), pick(['#5a4a54', '#3b2d37', '#8a7f94']), 400);
    if (!run.flags.has(`wall:${id}`)) { run.flags.add(`wall:${id}`); track('wall_broken', { room: id, c: w.c, r: w.r }); }
  };
  level.bake();
  world.level = level;
  world.levelId = `trial:${id}`;
  // A 'clear' gate room the player has already cleared stays cleared (backtracking never meets a
  // closed gate again); its pods (harmless launchers) stay.
  const cleared = def.gate === 'clear' && run.flags.has(`clear:${id}`);
  world.enemies = info.ents.filter(e => e.type === 'enemy' && !(cleared && e.spawn.kind !== 'pod')).map(e => createEnemy(e.spawn));
  world.hostiles = [];
  world.podLaunch = null;
  world.props = createProps({ signs: info.ents.filter(e => e.type === 'sign').map(e => ({ x: e.x, bottom: e.bottom, text: e.text })) });
  world.effects = new Effects();
  world.hitstop = 0;
  world.latched.clear();
  world.debug.trail = [];
  run.props = {
    bells: info.ents.filter(e => e.type === 'bell').map(e => ({ ...e, on: run.bells.has(e.id) })),
    pedestals: info.ents.filter(e => e.type === 'pedestal').map(e => ({ ...e, taken: run.pedestals.has(e.id) || run.owned.has(e.weapon) })),
    relics: info.ents.filter(e => e.type === 'relic').map(e => ({ ...e, taken: run.relics.has(e.id) })),
    exits: info.ents.filter(e => e.type === 'exit'),
  };
  run.roomId = id;
  run.info = info;
  run.roomT = 0;
  run.boss = def.boss && !run.bossDone ? createBoss(world, run, info) : null; // a beaten boss stays beaten
  level.setGates(gateRule(world) !== 'closed');
  clearShots(world);
  if (how.spawn) {
    resetPlayer(p, how.spawn);
    resetArsenal(world);
    resetSword(world);
    refillAirCharges(p);
    p.facing = how.spawn.facing || 1;
    run.safe = { x: how.spawn.x, bottom: how.spawn.bottom };
    run.spareT = 0;
  } else {
    // Door: keep momentum. Place the body just inside the matching opening.
    const { side, from, to } = how.door;
    const k = TILE;
    if (side === 'R') { p.x = 1; p.y += (to.a - from.a) * k; }
    else if (side === 'L') { p.x = level.width - p.w - 1; p.y += (to.a - from.a) * k; }
    else if (side === 'T') { p.y = level.height - p.h - 1; p.x += (to.a - from.a) * k; p.vy = Math.min(p.vy, -320); }
    else if (side === 'B') { p.y = 1; p.x += (to.a - from.a) * k; }
    p.iframeT = Math.max(p.iframeT || 0, HEALTH.entryIframes);
    // Respawn cell for this door; rooms without one keep the landing point (never crash on a door).
    const sp = entrySpawn(info, how.door.key) || (info.spawn && { ...info.spawn, key: `${id}:spawn` })
      || { x: p.x + p.w / 2, bottom: level.height - TILE, key: `${id}:${how.door.key}` };
    run.checkpoint = { room: id, x: sp.x, bottom: sp.bottom, key: sp.key };
    run.safe = { x: sp.x, bottom: sp.bottom };
  }
  if (!run.visited.has(id)) {
    run.visited.add(id);
    if (def.secret) { track('secret', { room: id }); banner(run, `SECRET FOUND: ${def.name.toUpperCase()}`, def.subtitle || ''); play('portal'); }
    else banner(run, def.name.toUpperCase(), def.zone || '');
  }
  track('room_enter', { room: id, from: prev, how: how.spawn ? 'checkpoint' : how.door.key, hp: run.hp, owned: run.owned.size });
  snapCamera(world);
  persist(run);
}

// Tool usage for analytics (read-only): shots per weapon, sword hits, pogos, deflections and
// switches, as a difference between two snapshots of world.stats.
const USAGE_KEYS = ['swordHits', 'pogos', 'spikePogos', 'deflects', 'reflectedHits', 'manualSwitches', 'autoSwitches', 'blockedSwitches'];
function usageSnapshot(world) {
  const s = world.stats || {}, out = { fired: { ...(s.fired || {}) } };
  for (const k of USAGE_KEYS) out[k] = s[k] || 0;
  return out;
}
function usageSince(world, before) {
  if (!before) return null;
  const now = usageSnapshot(world), out = {};
  for (const k of USAGE_KEYS) if (now[k] - before[k]) out[k] = now[k] - before[k];
  for (const [w, n] of Object.entries(now.fired)) if (n - (before.fired[w] || 0)) (out.fired || (out.fired = {}))[w] = n - (before.fired[w] || 0);
  return out;
}

function banner(run, title, sub = '', time = BANNER_TIME) {
  run.banner = { title, sub, t: time, max: time };
}

// Gate rule for the current room: 'open' | 'closed'
function gateRule(world) {
  const run = world.chapter, def = run.info && run.info.def;
  if (!def || !def.gate) return 'open';
  if (def.gate === 'clear') return world.enemies.some(e => !e.dead && e.kind !== 'pod') ? 'closed' : 'open';
  if (def.gate === 'boss') return run.boss && run.boss.active && !run.boss.defeated ? 'closed' : 'open';
  return 'open';
}

// --- damage, hazards, death ---------------------------------------------------------------
function hurt(world, amount, x, y, cause) {
  const run = world.chapter, p = world.player;
  if (!run || run.fade || run.finished) return false;
  if ((p.iframeT || 0) > 0 || p.invulnT > 0) return false;
  run.hp = Math.max(0, run.hp - amount);
  run.hits++;
  world.stats.hits++;
  p.iframeT = HEALTH.iframes;
  p.hurtT = HEALTH.iframes;
  run.spareT = HEALTH.knockGrace;
  const c = center(p), dir = Math.sign(c.x - x) || -p.facing;
  if (p.ability) endAbility(p);
  p.vx = dir * HEALTH.knockX;
  // Away from the gravity ground (local up), as in the Works hurt(): mirrored
  // under flipped gravity. The chapter has no bell, so gs is 1 here today.
  const gs = p.gravSign === -1 ? -1 : 1;
  p.vy = -gs * HEALTH.knockY;
  p.jumping = false;
  p.wallLockT = 0.1;
  addHitstop(world, HEALTH.hitstop);
  world.effects.addShake(3);
  play('playerHit');
  for (let i = 0; i < 10; i++) world.effects.particle(c.x, c.y, rand(-90, 90), rand(-110, 30), 0.35, pick(['#ff5fa0', '#ffffff', '#e0463c']), 200);
  track('damage', { room: run.roomId, cause, hp: run.hp, x: Math.round(c.x), y: Math.round(c.y), boss: !!run.boss });
  if (run.boss) run.boss.damageTaken = (run.boss.damageTaken || 0) + 1;
  if (run.hp <= 0) die(world, cause);
  return true;
}

function hazard(world, cause) {
  const run = world.chapter, p = world.player, c = center(p);
  if (run.fade) return;
  // Knocked into a hazard by a hit (within that hit's grace window): back to safe ground, but no
  // second heart lost for the same mistake. One spare per hit.
  const spared = (run.spareT || 0) > 0;
  run.spareT = 0;
  if (!spared) {
    run.hp = Math.max(0, run.hp - 1);
    run.hits++;
    world.stats.hits++;
  }
  play('playerHit');
  world.effects.addShake(4);
  for (let i = 0; i < 14; i++) world.effects.particle(c.x, c.y, rand(-120, 120), rand(-140, 20), 0.4, pick(['#ff5fa0', '#ffffff', cause === 'slag' ? '#ff8a3c' : '#c8c8d0']), 300);
  track('hazard', { room: run.roomId, cause, hp: run.hp, x: Math.round(c.x), y: Math.round(c.y), spared });
  if (!spared) track('damage', { room: run.roomId, cause, hp: run.hp, x: Math.round(c.x), y: Math.round(c.y), boss: !!run.boss });
  if (run.hp <= 0) { die(world, cause); return; }
  run.fade = {
    kind: 'hazard', t: 0, mid: HEALTH.hazardFreeze, end: HEALTH.hazardFreeze + 0.14,
    act() {
      const s = run.safe;
      endAbility(p);
      resetPlayer(p, s);
      resetSword(world);
      refillAirCharges(p);
      p.iframeT = HEALTH.hazardIframes;
      p.hurtT = HEALTH.hazardIframes;
      world.hostiles = [];
      snapCamera(world);
    },
  };
}

function die(world, cause) {
  const run = world.chapter, p = world.player, c = center(p);
  run.deaths++;
  track('death', { room: run.roomId, cause, x: Math.round(c.x), y: Math.round(c.y), boss: !!run.boss, phase: run.boss ? run.boss.phase : null });
  for (let i = 0; i < 24; i++) world.effects.particle(c.x, c.y, rand(-160, 160), rand(-200, 40), rand(0.3, 0.6), pick(['#5fb0ff', '#ffffff', '#ff5fa0']), 300);
  play('explosion');
  run.fade = { kind: 'death', t: 0, mid: HEALTH.deathFreeze, end: HEALTH.deathFreeze + HEALTH.deathFadeIn, hide: true, act: () => respawnAtCheckpoint(world) };
}

function respawnAtCheckpoint(world, keepHp = false) {
  const run = world.chapter;
  if (!keepHp) run.hp = run.maxHp;
  const cp = run.checkpoint;
  enterRoom(world, cp.room, { spawn: cp });
  world.player.iframeT = HEALTH.entryIframes;
}

// R / pause menu "Restart from checkpoint": a voluntary retry (no death counted, and no free heal:
// the hearts you had come with you; only death and bells refill them).
export function chapterRetry(world) {
  const run = world.chapter;
  if (!run || run.fade || run.finished) return;
  track('retry', { room: run.roomId, hp: run.hp });
  run.fade = { kind: 'retry', t: 0, mid: HEALTH.retryFade, end: HEALTH.retryFade * 2, hide: true, act: () => respawnAtCheckpoint(world, true) };
}

// --- per-step hooks (called from js/game.js) ------------------------------------------------
// While a fade runs the simulation is held. Returns true to skip the step.
export function chapterHold(world, dt) {
  const run = world.chapter;
  if (run.banner) { run.banner.t -= dt; if (run.banner.t <= 0) run.banner = null; }
  if (run.finished) { run.finished.t += dt; return true; }
  const f = run.fade;
  if (!f) return false;
  f.t += dt;
  world.effects.update(dt);
  if (!f.done && f.t >= f.mid) { f.done = true; f.act(); }
  if (f.t >= f.end) run.fade = null;
  return true;
}

function touches(p, x, bottom, w, h) {
  return p.x < x + w / 2 && p.x + p.w > x - w / 2 && p.y < bottom && p.y + p.h > bottom - h;
}

function doorKey(run, side, list, pos) {
  for (let i = 0; i < list.length; i++) if (pos >= list[i].a - 0.5 && pos <= list[i].b + 1.5) return { key: `${side}${i}`, o: list[i] };
  return null;
}

function tryDoor(world, side) {
  const run = world.chapter, info = run.info, p = world.player;
  const pos = side === 'L' || side === 'R' ? (p.y + p.h - 1) / TILE : (p.x + p.w / 2) / TILE;
  const hit = doorKey(run, side, info.openings[side], pos);
  if (!hit) return false;
  const link = info.links[hit.key];
  if (!link) return false;
  // `side` is the side we leave through; the destination opening is on the opposite side.
  const dst = parseRoom(link.room), to = dst.openings[link.key[0]][+link.key.slice(1)];
  enterRoom(world, link.room, { door: { side, from: hit.o, to, key: link.key } });
  return true;
}

// After player movement: doors, pits, hazards, crumbles, spikes-pogo, cracked walls, safe ground.
export function chapterAfterMove(world, dt) {
  const run = world.chapter, p = world.player, level = world.level;
  run.time += dt;
  run.roomT += dt;
  p.iframeT = Math.max(0, (p.iframeT || 0) - dt);
  run.spareT = Math.max(0, (run.spareT || 0) - dt);
  const c = center(p);
  if (c.x < 0 && tryDoor(world, 'L')) return;
  if (c.x > level.width && tryDoor(world, 'R')) return;
  if (c.y < 0 && tryDoor(world, 'T')) return;
  if (p.y > level.height) {
    if (tryDoor(world, 'B')) return;
    if (p.y > level.height + 8) { hazard(world, 'pit'); return; }
  }
  // Sword vs terrain: a downward slash that reaches spikes pogoes off them; any slash breaks cracked stone.
  const sl = world.sword.slash;
  if (sl) {
    if (!sl.terrainPogo && sl.dir.y > SWORD.pogoAimY && !p.grounded) {
      const pv = { x: c.x, y: p.y + 6 };
      for (const s of level.spikes) {
        if (s.ch !== '^') continue;
        const qx = Math.max(s.x, Math.min(pv.x, s.x + s.w)), qy = Math.max(s.y, Math.min(pv.y, s.y + s.h));
        if (inSlashArc(world, qx, qy, 2)) { terrainPogo(world); world.stats.spikePogos = (world.stats.spikePogos || 0) + 1; break; }
      }
    }
    if (level.cracked.length && sl.t < 0.1) {
      for (const w of level.cracked) {
        if (w.broken || w.reinforced) continue;
        const qx = Math.max(w.c * TILE, Math.min(c.x, w.c * TILE + TILE)), qy = Math.max(w.r * TILE, Math.min(p.y + 6, w.r * TILE + TILE));
        if (inSlashArc(world, qx, qy, 1)) level.breakWall(w);
      }
    }
  }
  const hz = level.hazardAt(p.x + 1, p.y + 2, p.w - 2, p.h - 2);
  if (hz) { hazard(world, hz); return; }
  if (p.grounded || p.touchL || p.touchR) level.touchCrumbles(p);
  level.updateCrumbles(dt, [p, ...world.enemies.filter(e => !e.dead)]);
  if (level.dirty) level.bake();
  if (p.grounded && level.firmUnder(p) && !level.hazardAt(p.x - 6, p.y - 4, p.w + 12, p.h + 10)) {
    const near = world.enemies.some(e => touchHurts(e) && Math.hypot(center(e).x - c.x, center(e).y - c.y) < SAFE_CLEAR);
    if (!near) run.safe = { x: c.x, bottom: p.y + p.h };
  }
}

// After enemies and projectiles: contact damage, props, gates, boss, completion.
export function chapterAfterStep(world, dt) {
  if (world.podLaunch) { world.podLaunch(); world.podLaunch = null; }
  const run = world.chapter, p = world.player;
  if (run.fade || !run.info) return;
  for (const e of world.enemies) {
    if (!touchHurts(e)) continue;
    if (p.x < e.x + e.w - 1 && p.x + p.w > e.x + 1 && p.y < e.y + e.h - 1 && p.y + p.h > e.y + 1) {
      if (hurt(world, 1, center(e).x, center(e).y, e.kind)) break;
    }
  }
  if (run.fade) return;
  const props = run.props;
  for (const b of props.bells) {
    if (!touches(p, b.x, b.bottom, BELL_BOX.w, BELL_BOX.h)) continue;
    const fresh = run.checkpoint.key !== b.id;
    if (!b.on) { b.on = true; run.bells.add(b.id); play('checkpoint'); banner(run, 'BELL RUNG', 'Checkpoint · health restored', 1.6); track('bell', { room: run.roomId, id: b.id }); }
    if (fresh || run.hp < run.maxHp) {
      if (run.hp < run.maxHp && !fresh) play('checkpoint');
      run.hp = run.maxHp;
      run.checkpoint = { room: run.roomId, x: b.x, bottom: b.bottom, key: b.id };
      persist(run);
    }
  }
  for (const w of props.pedestals) {
    if (w.taken || !touches(p, w.x, w.bottom - 6, PICK_BOX, PICK_BOX + 8)) continue;
    w.taken = true;
    run.pedestals.add(w.id);
    if (!run.owned.has(w.weapon)) {
      run.owned.add(w.weapon);
      giveWeapon(world, w.weapon);
      play('pickup');
      world.effects.addShake(2);
      const intro = WEAPON_INTRO[w.weapon];
      banner(run, `${BY_ID[w.weapon].name} ACQUIRED`, intro, 5);
      track('pickup', { room: run.roomId, weapon: w.weapon, order: run.owned.size, t: +run.time.toFixed(1) });
    }
    persist(run);
  }
  for (const r of props.relics) {
    if (r.taken || !touches(p, r.x, r.y + 8, PICK_BOX, PICK_BOX)) continue;
    r.taken = true;
    run.relics.add(r.id);
    play('pickup');
    play('portal');
    banner(run, 'TRIAL RELIC', `${run.relics.size} of 3 recovered`, 3.5);
    track('relic', { room: run.roomId, id: r.id, count: run.relics.size });
    persist(run);
  }
  if (run.boss) {
    updateBoss(world, run.boss, dt);
    if (bossDefeated(run.boss) && !run.bossDone) {
      run.bossDone = true;
      persist(run);
    }
  }
  if (run.info.def.gate) {
    const open = gateRule(world) !== 'closed';
    world.level.setGates(open, [p, ...world.enemies.filter(e => !e.dead)]);
    if (open && run.info.def.gate === 'clear' && !run.flags.has(`clear:${run.roomId}`)) {
      run.flags.add(`clear:${run.roomId}`);
      track('room_cleared', { room: run.roomId });
      persist(run);
    }
  }
  for (const ex of props.exits) {
    if (!run.bossDone || !touches(p, ex.x, ex.bottom, 14, 26)) continue;
    finish(world);
    return;
  }
}

function finish(world) {
  const run = world.chapter;
  run.complete = true;
  const rec = run.records;
  if (!run.dev && !run.flags.has('dev')) { // developer-assisted runs never set records
    rec.completions++;
    if (rec.bestTime === null || run.time < rec.bestTime) rec.bestTime = run.time;
    if (rec.bestDeaths === null || run.deaths < rec.bestDeaths) rec.bestDeaths = run.deaths;
    if (run.relics.size >= 3) rec.allRelics = true;
    writeRecords(rec);
  }
  run.finished = { t: 0, time: run.time, deaths: run.deaths, hits: run.hits, relics: run.relics.size, owned: run.owned.size };
  track('complete', { time: +run.time.toFixed(2), deaths: run.deaths, hits: run.hits, relics: run.relics.size, room: run.roomId, dur: +run.roomT.toFixed(2), use: usageSince(world, run.usage) });
  persist(run);
  flushAnalytics();
  play('portal');
}

export function chapterRoomList() {
  return ROOM_ORDER.map(id => ({ id, name: ROOMS[id].name, secret: !!ROOMS[id].secret }));
}

// Developer room select (debug overlay only; never part of normal progression and never saved).
// key: an entry opening (e.g. 'L0'); owned: developer weapon grant for per-room validation.
export function devEnterRoom(world, id, key = null, owned = null) {
  const run = world.chapter, info = parseRoom(id);
  if (!run || !info) return;
  run.flags.add('dev'); // marks the run as developer-assisted (shown in analytics)
  run.dev = true; // and from here on it never writes the save or the records
  track('dev_room', { room: id, key, owned });
  if (owned) {
    run.owned = new Set(owned.filter(w => WEAPON_IDS.has(w)));
    world.arsenal = createArsenal(world.player, [...run.owned]);
  }
  const sp = (key && entrySpawn(info, key)) || info.spawn || entrySpawn(info, Object.keys(info.links)[0]);
  run.checkpoint = { room: id, x: sp.x, bottom: sp.bottom, key: `${id}:dev` }; // dying retries this room
  enterRoom(world, id, { spawn: run.checkpoint });
}

export { clearSave };
