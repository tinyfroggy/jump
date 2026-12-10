import { ARSENAL } from '../tuning.js';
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
    saved = JSON.parse(localStorage.getItem(ORDER_KEY)) || [];
  } catch {
    saved = [];
  }
  const order = migrateOrder(saved);
  if (JSON.stringify(order) !== JSON.stringify(saved) && saved.length) saveOrder(order);
  return order;
}

function saveOrder(order) {
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  } catch {
    return;
  }
}

function loadAutoSwap() {
  try {
    return localStorage.getItem(AUTO_SWAP_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setAutoSwap(world, on) {
  world.arsenal.autoSwap = on;
  try {
    localStorage.setItem(AUTO_SWAP_KEY, on ? '1' : '0');
  } catch {
    return;
  }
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
  for (const w of WEAPONS) if (w.rounds) setChargeRule(player, w.id, w.rounds, w.reload, w.reloadDelay);
  refillAirCharges(player);
  const a = {
    order: loadOrder(), owned: new Set(owned.filter(id => BY_ID[id])), slots: [], index: 0,
    cooldown: 0, cd: freshCooldowns(), kick: {}, states: {},
    autoSwap: loadAutoSwap(), pendingSwap: false, needRepress: false,
  };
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
  if (isEmpty(p, w)) a.pendingSwap = true;
  return true;
}

export function releaseWeapons(world) {
  for (const w of WEAPONS) if (w.release) w.release(world, world.arsenal.states[w.id]);
}

// Auto-swap: when the selected weapon has just run dry, select the next weapon in
// the player's order that still has ammunition (weapons without a magazine, like
// the hook and the RPG, always count as loaded). Runs once per emptying, so it can
// never loop. Cooldowns are not touched in the independent model.
function autoSwap(world) {
  const a = world.arsenal, p = world.player, w = currentWeapon(world);
  if (!a.pendingSwap) return;
  a.pendingSwap = false;
  if (!a.autoSwap || !w || !isEmpty(p, w)) return;
  for (let k = 1; k < a.slots.length; k++) {
    const i = (a.index + k) % a.slots.length;
    if (isEmpty(p, a.slots[i])) continue;
    switchWeapon(world, i);
    if (shared()) a.cooldown = Math.min(a.cooldown, ARSENAL.sharedAutoSwapCooldown);
    a.needRepress = true; // the old trigger press never fires the new weapon
    return;
  }
}

export function updateArsenal(world, input, dt) {
  const a = world.arsenal;
  a.cooldown -= dt;
  for (const id in a.cd) a.cd[id] = Math.max(-dt, a.cd[id] - dt);
  for (const id in a.kick) a.kick[id] -= dt;
  for (let i = 0; i < a.slots.length; i++) if (input.pressed(`slot${i + 1}`)) switchWeapon(world, i);
  if (input.pressed('prev')) switchWeapon(world, a.index - 1);
  if (input.pressed('next')) switchWeapon(world, a.index + 1);
  const wheel = input.takeWheel();
  if (wheel) switchWeapon(world, a.index + wheel);
  const w = currentWeapon(world);
  const press = input.pressed('fire');
  if (press) a.needRepress = false;
  else if (a.needRepress && !input.held('fire')) a.needRepress = false;
  if (press) fireWeapon(world);
  else if (w && w.auto && input.held('fire') && !a.needRepress) fireWeapon(world, { held: true });
  if (input.pressed('release')) releaseWeapons(world);
  autoSwap(world);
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
