import { sget, sset } from '../core/storage.js';
import { ARSENAL } from '../tuning.js';
import { DEFAULTS } from '../config.js';
import { ART, drawPivoted } from '../core/art.js';
import { play } from '../core/audio.js';
import { weaponPivot, refillAirCharges, setChargeRule, spendCharge } from '../entities/player.js';
import rpg from './rpg.js';
import hook from './hook.js';
import pistol from './pistol.js';
import sniper from './sniper.js';
import machinegun from './machinegun.js';

// Firearms only. The sword is a permanent ability (js/abilities/sword.js), not a weapon.
export const WEAPONS = [rpg, hook, pistol, sniper, machinegun];

const BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
const ORDER_KEY = 'jump.loadout';
const AUTO_SWAP_KEY = 'jump.autoSwap';
const SKIP_KEY = 'jump.skipWeapons';

// Per-weapon switching exclusions (Loadout screen), saved as { cycle: [ids], sequence: [ids] }.
//   cycle    - never selected by Q/E/wheel or by the assisted auto-swap (direct slot keys still work)
//   sequence - never part of the sequence mode rotation
function loadSkips() {
  try {
    const s = JSON.parse(sget(SKIP_KEY)) || {};
    const ok = l => new Set((Array.isArray(l) ? l : []).filter(id => BY_ID[id]));
    return { cycle: ok(s.cycle), sequence: ok(s.sequence) };
  } catch {
    return { cycle: new Set(), sequence: new Set() };
  }
}

function saveSkips(sk) {
  try {
    sset(SKIP_KEY, JSON.stringify({ cycle: [...sk.cycle], sequence: [...sk.sequence] }));
  } catch {
    return;
  }
}

export function isSkipped(world, w, kind) {
  return world.arsenal.skip[kind].has(w.id);
}

// Toggles a weapon's exclusion. At least one weapon always stays in each rotation.
export function toggleSkip(world, w, kind) {
  const a = world.arsenal, set = a.skip[kind];
  if (set.has(w.id)) set.delete(w.id);
  else if (a.slots.some(x => x !== w && !set.has(x.id))) set.add(w.id);
  else return false;
  saveSkips(a.skip);
  return true;
}

// The slot reached by stepping `dir` from `from`, passing over excluded weapons. -1 if none.
function stepSlot(a, from, dir, kind) {
  const n = a.slots.length;
  for (let k = 1; k <= n; k++) {
    const i = (((from + dir * k) % n) + n) % n;
    if (!a.skip[kind].has(a.slots[i].id)) return i;
  }
  return -1;
}
const EPS = 1e-9;

// Sanitises a saved loadout order: drops the legacy sword and unknown ids, removes
// duplicates, keeps the relative order of what is left, slots the new sniper in
// right after the pistol and appends any other weapon the save does not know.
export function migrateOrder(saved) {
  const ids = WEAPONS.map(w => w.id);
  const known = [...new Set((Array.isArray(saved) ? saved : []).filter(id => ids.includes(id)))];
  if (known.length && !known.includes('sniper')) {
    const at = known.indexOf('pistol');
    known.splice(at >= 0 ? at + 1 : known.length, 0, 'sniper');
  }
  return [...new Set([...known, ...ids])];
}

function loadOrder() {
  let saved = [];
  try {
    saved = JSON.parse(sget(ORDER_KEY)) || [];
  } catch {
    saved = [];
  }
  const order = migrateOrder(saved);
  if (JSON.stringify(order) !== JSON.stringify(saved) && saved.length) saveOrder(order);
  return order;
}

function saveOrder(order) {
  try {
    sset(ORDER_KEY, JSON.stringify(order));
  } catch {
    return;
  }
}

// --- Switching modes ------------------------------------------------------------
// manual   : the player selects every weapon.
// assisted : the M1 auto-swap: an emptied magazine selects the next loaded weapon (default for
//            new players).
// sequence : the loadout order is the order of use: each weapon hands over to the next slot by
//            a per-weapon rule. The player may still pick any weapon (keys, Q/E, wheel) and the
//            sequence carries on from there (play-test, Dec 2026); only an unresolved hook keeps
//            its slot, so its state can never leak.
// All three are player choices (menu: Weapon switching) and are saved under SWITCH_KEY.
// Precedence: approved default < saved preference < session override (?switch=, dev key O).
// A session override is never written to storage.
export const SWITCH_MODES = ['manual', 'assisted', 'sequence'];
const SWITCH_KEY = 'jump.switchMode';
let sessionMode = null;

// The saved switching mode, migrating the legacy boolean auto-swap preference (M1/M2):
// '0' -> manual, '1' -> assisted. Missing, corrupted or unknown values fall back to the
// approved default; nobody is ever migrated into sequence.
export function loadSwitchMode() {
  let saved = null, legacy = null;
  try {
    saved = sget(SWITCH_KEY);
    legacy = sget(AUTO_SWAP_KEY);
  } catch {
    return DEFAULTS.switching;
  }
  if (SWITCH_MODES.includes(saved)) return saved;
  const migrated = legacy === '0' ? 'manual' : legacy === '1' ? 'assisted' : null;
  if (migrated) saveSwitchMode(migrated);
  return migrated || DEFAULTS.switching;
}

function saveSwitchMode(mode) {
  try {
    sset(SWITCH_KEY, mode);
    // Keep the legacy key meaningful for older builds (it cannot express sequence).
    if (mode !== 'sequence') sset(AUTO_SWAP_KEY, mode === 'assisted' ? '1' : '0');
  } catch {
    return;
  }
}

// Back-compat helper (tests, tools): auto-swap on = assisted, off = manual. Saved.
export function setAutoSwap(world, on) {
  setSwitchMode(world, on ? 'assisted' : 'manual');
}

// When each weapon hands over to the next one in sequence mode.
//   shot     - after a shot that the weapon actually fired (pistol/sniper: the single round)
//   empty    - when a shot leaves the magazine empty (machine gun; see ARSENAL.sequenceMg)
//   resolved - after the hook interaction ends (latched pull done, released, retracted, dropped)
export const SEQUENCE_RULES = { pistol: 'empty', sniper: 'shot', rpg: 'shot', machinegun: 'empty', hook: 'resolved' };

export function sequenceRule(w) {
  const r = SEQUENCE_RULES[w.id] || (w.rounds ? 'empty' : 'shot');
  return r === 'empty' && ARSENAL.sequenceMg === 'release' && w.auto ? 'release' : r;
}

export function switchMode(world) {
  const a = world.arsenal;
  return a.sequence ? 'sequence' : a.autoSwap ? 'assisted' : 'manual';
}

function freshSeq() {
  return { armed: null, fired: false };
}

// Changes the switching mode, also during play. Ammunition, cooldowns, the sword, the hook and
// the loadout order are untouched; a pending auto-swap and a half-armed sequence step are
// dropped so nothing stale happens later. `save: false` = session override (URL / debug key).
export function setSwitchMode(world, mode, { save = true } = {}) {
  if (!SWITCH_MODES.includes(mode)) return;
  const a = world.arsenal;
  a.sequence = mode === 'sequence';
  a.autoSwap = mode === 'assisted';
  if (save) {
    sessionMode = null;
    saveSwitchMode(mode);
  } else sessionMode = mode;
  a.pendingSwap = false;
  a.seq = freshSeq();
}

function rebuildSlots(a, keepId) {
  a.slots = a.order.filter(id => a.owned.has(id)).map(id => BY_ID[id]);
  const kept = a.slots.findIndex(w => w.id === keepId);
  a.index = kept >= 0 ? kept : Math.max(0, Math.min(a.index, a.slots.length - 1));
}

function freshCooldowns() {
  return Object.fromEntries(WEAPONS.map(w => [w.id, 0]));
}

export function createArsenal(player, owned) {
  for (const w of WEAPONS) if (w.rounds) setChargeRule(player, w.id, w.rounds, w.reload, w.reloadDelay, true);
  refillAirCharges(player);
  const a = {
    order: loadOrder(), owned: new Set(owned.filter(id => BY_ID[id])), slots: [], index: 0,
    cooldown: 0, cd: freshCooldowns(), kick: {}, states: {},
    autoSwap: false, pendingSwap: false, needRepress: false,
    sequence: false, seq: freshSeq(), skip: loadSkips(),
  };
  const mode = sessionMode || loadSwitchMode();
  a.autoSwap = mode === 'assisted';
  a.sequence = mode === 'sequence';
  for (const w of WEAPONS) a.states[w.id] = w.createState();
  rebuildSlots(a, null);
  return a;
}

export function currentWeapon(world) {
  return world.arsenal.slots[world.arsenal.index] || null;
}

export function giveWeapon(world, id) {
  const a = world.arsenal;
  if (!BY_ID[id]) return;
  a.owned.add(id);
  rebuildSlots(a, id);
}

export function swapSlots(world, i, j) {
  const a = world.arsenal;
  if (i === j || !a.slots[i] || !a.slots[j]) return;
  const keep = currentWeapon(world).id, x = a.slots[i].id, y = a.slots[j].id;
  const xi = a.order.indexOf(x), yi = a.order.indexOf(y);
  a.order[xi] = y;
  a.order[yi] = x;
  saveOrder(a.order);
  rebuildSlots(a, keep);
}

export function resetArsenal(world) {
  const a = world.arsenal;
  for (const w of WEAPONS) {
    if (w.release) w.release(world, a.states[w.id]);
    a.states[w.id] = w.createState();
  }
  a.cooldown = 0;
  a.cd = freshCooldowns();
  a.kick = {};
  a.pendingSwap = false;
  a.needRepress = false;
  // Sequence mode restarts from the first slot: a deterministic recovery after a reset.
  if (a.sequence) a.index = 0;
  a.seq = freshSeq();
  refillAirCharges(world.player);
}

export function switchWeapon(world, i) {
  const a = world.arsenal, n = a.slots.length;
  if (n === 0) return;
  const next = ((i % n) + n) % n;
  if (next === a.index) return;
  a.index = next;
  a.pendingSwap = false;
  a.needRepress = false;
  play('swap');
}

// --- Readiness -------------------------------------------------------------

function shared() {
  return ARSENAL.cooldownMode === 'shared';
}

export function cooldownLeft(a, w) {
  return Math.max(0, shared() ? a.cooldown : a.cd[w.id]);
}

// 0..1 share of the weapon's own cooldown still remaining (bounded for the HUD).
export function cooldownFraction(a, w) {
  if (!w.cooldown) return 0;
  return Math.min(1, cooldownLeft(a, w) / w.cooldown);
}

function startCooldown(a, w) {
  if (shared()) a.cooldown = w.cooldown;
  else a.cd[w.id] = Math.max(0, a.cd[w.id]) + w.cooldown;
  a.kick[w.id] = ARSENAL.kickTime;
}

export function isEmpty(p, w) {
  return !!w.rounds && !(p.charges[w.id] > 0);
}

// Eligible to fire: owned (in a slot), loaded, own cooldown finished.
export function canFire(world, w) {
  return !isEmpty(world.player, w) && cooldownLeft(world.arsenal, w) <= EPS;
}

// --- Firing ----------------------------------------------------------------

function muzzleOf(world) {
  const p = world.player, pivot = weaponPivot(p), weapon = currentWeapon(world);
  const reach = weapon ? ART[weapon.sprite][0].width - 1 : 0;
  return { pivot, muzzle: { x: pivot.x + p.aim.x * reach, y: pivot.y + p.aim.y * reach } };
}

function aimShot(world) {
  const a = world.player.aim, { pivot, muzzle } = muzzleOf(world);
  const block = world.level.raycast(pivot.x, pivot.y, muzzle.x, muzzle.y);
  return {
    pivot, muzzle, block,
    aim: { x: a.x, y: a.y },
    ang: Math.atan2(a.y, a.x),
    origin: block ? { x: block.x - a.x, y: block.y - a.y } : muzzle,
  };
}

// Returns true when the press did something (a shot or a hook release).
export function fireWeapon(world, { held = false } = {}) {
  const a = world.arsenal, w = currentWeapon(world), p = world.player;
  if (!w) return false;
  const st = a.states[w.id];
  if (!held && w.trigger && w.trigger(world, st)) return true;
  if (cooldownLeft(a, w) > EPS) return false;
  if (isEmpty(p, w)) {
    // A genuinely empty weapon: no projectile, no recoil, no cooldown. Only a quiet dry click.
    if (!held) play('dry');
    return false;
  }
  if (w.rounds && !spendCharge(p, w.id)) return false;
  startCooldown(a, w);
  w.fire(world, st, aimShot(world));
  const fired = world.stats.fired || (world.stats.fired = {});
  fired[w.id] = (fired[w.id] || 0) + 1; // usage counter (dev overlay / chapter analytics)
  if (isEmpty(p, w)) a.pendingSwap = true;
  if (a.seq) a.seq.fired = true;
  return true;
}

export function releaseWeapons(world) {
  for (const w of WEAPONS) if (w.release) w.release(world, world.arsenal.states[w.id]);
}

// The slot auto-swap would select if the current weapon ran dry now: the next weapon in the
// player's order that still has ammunition (weapons without a magazine, like the hook and the
// RPG, always count as loaded). -1 when none. Shared by autoSwap and the HUD prediction.
export function autoSwapTarget(world) {
  const a = world.arsenal, p = world.player;
  for (let k = 1; k < a.slots.length; k++) {
    const i = (a.index + k) % a.slots.length;
    if (!isEmpty(p, a.slots[i]) && !a.skip.cycle.has(a.slots[i].id)) return i;
  }
  return -1;
}

// Auto-swap: when the selected weapon has just run dry, select autoSwapTarget. Runs once per
// emptying, so it can never loop. Cooldowns are not touched in the independent model.
function autoSwap(world) {
  const a = world.arsenal, p = world.player, w = currentWeapon(world);
  if (!a.pendingSwap) return;
  a.pendingSwap = false;
  if (a.sequence || !a.autoSwap || !w || !isEmpty(p, w)) return;
  const i = autoSwapTarget(world);
  if (i < 0) return;
  switchWeapon(world, i);
  world.stats.autoSwitches = (world.stats.autoSwitches || 0) + 1;
  if (shared()) a.cooldown = Math.min(a.cooldown, ARSENAL.sharedAutoSwapCooldown);
  a.needRepress = true; // the old trigger press never fires the new weapon
}

// Sequence mode: hand over to the next slot when the current weapon's rule is met. Advances at
// most once per triggering event and never skips a slot (an empty next weapon is waited for:
// landing reloads it). Unresolved hook state is never cut off: the hook advances only once it
// has fully resolved, so switching cannot leak or destroy it.
function sequenceStep(world, input) {
  const a = world.arsenal, p = world.player, w = currentWeapon(world), sq = a.seq;
  const fired = sq.fired;
  sq.fired = false;
  if (!w || a.slots.length < 2) return;
  const rule = sequenceRule(w);
  let advance = false;
  if (rule === 'shot') advance = fired;
  else if (rule === 'empty') advance = fired && isEmpty(p, w);
  else if (rule === 'release') {
    if (fired) sq.armed = 'release';
    advance = sq.armed === 'release' && (!input.held('fire') || isEmpty(p, w));
  } else if (rule === 'resolved') {
    if (fired) sq.armed = 'hook';
    advance = sq.armed === 'hook' && !a.states[w.id].hook;
  }
  if (!advance) return;
  sq.armed = null;
  const to = stepSlot(a, a.index, 1, 'sequence');
  if (to >= 0) switchWeapon(world, to);
  world.stats.autoSwitches = (world.stats.autoSwitches || 0) + 1;
  a.needRepress = true; // a held trigger never fires the next weapon
}

// Waiting feedback: the selected weapon cannot fire yet (empty until the next landing, or on its
// own cooldown). In sequence mode this is the only way forward, so the HUD shows it.
export function waitState(world) {
  const a = world.arsenal, w = currentWeapon(world);
  if (!w) return null;
  if (isEmpty(world.player, w)) return { kind: 'reload', weapon: w };
  if (cooldownLeft(a, w) > EPS) return { kind: 'cooldown', weapon: w, left: cooldownLeft(a, w) };
  return null;
}

// The next weapon for the HUD, and what the active mode actually promises about it. It reuses the
// switching code above (no second algorithm). `auto` is true only when the mode itself will
// select `weapon` (assisted when the magazine runs dry, sequence when the rule is met);
// otherwise `weapon` is an order preview the player reaches with the forward-cycle action.
//   single   - fewer than two weapons: there is no next weapon
//   cycle    - manual: the weapon `next` (E / RB / wheel) would select (preview)
//   ifEmpty  - assisted: auto-swap selects `weapon` if the current magazine runs dry (auto)
//   order    - assisted, the current weapon has no magazine (RPG, hook) so auto-swap never
//              triggers: `weapon` is the one it would pick, the next loaded weapon (preview)
//   none     - assisted, no other weapon is loaded so auto-swap would not switch: `weapon` is
//              the forward-cycle weapon, currently unavailable (preview)
//   sequence - `weapon` follows when the current weapon's rule (`rule`) is met (auto)
// `ready` is false while `weapon` cannot fire (empty, or on its own cooldown).
export function predictNext(world) {
  const a = world.arsenal, w = currentWeapon(world), n = a.slots.length;
  if (!w || n < 2) return { kind: 'single', weapon: null, auto: false };
  const ci = stepSlot(a, a.index, 1, a.sequence ? 'sequence' : 'cycle');
  const cycle = a.slots[ci >= 0 ? ci : (a.index + 1) % n];
  const out = (kind, weapon, auto, extra) => ({
    kind, weapon, auto, ready: canFire(world, weapon), empty: isEmpty(world.player, weapon), ...extra,
  });
  if (a.sequence) return out('sequence', cycle, true, { rule: sequenceRule(w), nextEmpty: isEmpty(world.player, cycle), armed: a.seq.armed });
  if (!a.autoSwap) return out('cycle', cycle, false);
  const i = autoSwapTarget(world);
  if (!w.rounds) return out('order', i < 0 ? cycle : a.slots[i], false);
  return i < 0 ? out('none', cycle, false) : out('ifEmpty', a.slots[i], true);
}

export function updateArsenal(world, input, dt) {
  const a = world.arsenal;
  a.cooldown -= dt;
  for (const id in a.cd) a.cd[id] = Math.max(-dt, a.cd[id] - dt);
  for (const id in a.kick) a.kick[id] -= dt;
  const before = a.index;
  // Sequence mode: a hook still out keeps its slot until it resolves (then the sequence moves on).
  const held = a.sequence && currentWeapon(world) && a.states[currentWeapon(world).id] && a.states[currentWeapon(world).id].hook;
  let asked = false;
  const pick = i => { asked = true; if (!held) switchWeapon(world, i); };
  for (let i = 0; i < a.slots.length; i++) if (input.pressed(`slot${i + 1}`)) pick(i);
  const stepPick = d => { const i = stepSlot(a, a.index, d, 'cycle'); if (i >= 0) pick(i); };
  if (input.pressed('prev')) stepPick(-1);
  if (input.pressed('next')) stepPick(1);
  const wheel = input.takeWheel();
  if (wheel) stepPick(Math.sign(wheel));
  if (asked && held) world.stats.blockedSwitches = (world.stats.blockedSwitches || 0) + 1;
  if (a.index !== before) {
    world.stats.manualSwitches = (world.stats.manualSwitches || 0) + 1;
    if (a.sequence) a.seq = freshSeq(); // a half-armed step of the old weapon never moves the new one on
  }
  const w = currentWeapon(world);
  const press = input.pressed('fire');
  if (press) a.needRepress = false;
  else if (a.needRepress && !input.held('fire')) a.needRepress = false;
  if (press) {
    if (!fireWeapon(world) && w && !(w.trigger && a.states[w.id].hook)) world.stats.unavailable = (world.stats.unavailable || 0) + 1;
  } else if (w && w.auto && input.held('fire') && !a.needRepress) fireWeapon(world, { held: true });
  if (input.pressed('release')) releaseWeapons(world);
  if (a.sequence) sequenceStep(world, input);
  else autoSwap(world);
  // Waiting = the selected weapon is empty (it can only come back by landing or by switching).
  if (waitState(world)?.kind === 'reload') world.stats.waitTime = (world.stats.waitTime || 0) + dt;
  // Sustained-fire movement (machine gun) stops the moment the trigger is released
  // or the gun is no longer selected.
  const firing = currentWeapon(world);
  for (const x of WEAPONS) if (x.auto && !(x === firing && input.held('fire'))) a.states[x.id].firingT = 0;
}

export function updateWeapons(world, dt) {
  for (const w of WEAPONS) if (w.update) w.update(world, world.arsenal.states[w.id], dt);
}

export function renderWeaponsWorld(g, world) {
  const view = muzzleOf(world);
  for (const w of WEAPONS) if (w.renderWorld) w.renderWorld(g, world, world.arsenal.states[w.id], view);
}

export function renderHeldWeapon(g, world, override) {
  const a = world.arsenal, w = currentWeapon(world), p = world.player;
  if (!w || override) return;
  const img = ART[w.sprite][0], pivot = weaponPivot(p);
  const kicking = w.kick && a.kick[w.id] > 0;
  const pose = (w.heldPose && w.heldPose(world, a.states[w.id])) || {
    ang: Math.atan2(p.aim.y, p.aim.x),
    flip: p.aim.x < 0,
    kick: kicking ? -(w.kickPixels || ARSENAL.kickPixels) : 0,
  };
  drawPivoted(g, img, pivot.x, pivot.y, pose.ang, pose.flip, pose.kick - 1, -Math.floor(img.height / 2));
}

export function renderWeaponsOverlay(g, world) {
  for (const w of WEAPONS) if (w.renderOverlay) w.renderOverlay(g, world, world.arsenal.states[w.id]);
}
