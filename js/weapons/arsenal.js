import { ART, drawPivoted } from '../core/art.js';
import { play } from '../core/audio.js';
import { weaponPivot, refillAirCharges } from '../entities/player.js';
import rpg from './rpg.js';
import hook from './hook.js';
import pistol from './pistol.js';
import sword from './sword.js';

export const WEAPONS = [rpg, hook, pistol, sword];

const BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
const ORDER_KEY = 'jump.loadout';
const KICK_TIME = 0.06;
const KICK_PIXELS = 2;

function loadOrder() {
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem(ORDER_KEY)) || [];
  } catch {
    saved = [];
  }
  const ids = WEAPONS.map(w => w.id);
  const known = saved.filter(id => ids.includes(id));
  return [...new Set([...known, ...ids])];
}

function saveOrder(order) {
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  } catch {
    return;
  }
}

function rebuildSlots(a, keepId) {
  a.slots = a.order.filter(id => a.owned.has(id)).map(id => BY_ID[id]);
  const kept = a.slots.findIndex(w => w.id === keepId);
  a.index = kept >= 0 ? kept : Math.max(0, Math.min(a.index, a.slots.length - 1));
}

export function createArsenal(player, owned) {
  for (const w of WEAPONS) if (w.airCharges) player.chargeMax[w.id] = w.airCharges;
  refillAirCharges(player);
  const a = { order: loadOrder(), owned: new Set(owned), slots: [], index: 0, cooldown: 0, states: {} };
  for (const w of WEAPONS) a.states[w.id] = w.createState();
  rebuildSlots(a, null);
  return a;
}

export function currentWeapon(world) {
  return world.arsenal.slots[world.arsenal.index] || null;
}

export function giveWeapon(world, id) {
  const a = world.arsenal;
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
}

export function switchWeapon(world, i) {
  const a = world.arsenal, n = a.slots.length;
  if (n === 0) return;
  const next = ((i % n) + n) % n;
  if (next === a.index) return;
  a.index = next;
  play('swap');
}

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

export function fireWeapon(world) {
  const a = world.arsenal, w = currentWeapon(world);
  if (!w) return;
  const st = a.states[w.id];
  if (w.trigger && w.trigger(world, st)) return;
  if (a.cooldown > 0) return;
  a.cooldown = w.cooldown;
  w.fire(world, st, aimShot(world));
}

export function releaseWeapons(world) {
  for (const w of WEAPONS) if (w.release) w.release(world, world.arsenal.states[w.id]);
}

export function updateArsenal(world, input, dt) {
  const a = world.arsenal;
  a.cooldown -= dt;
  for (let i = 0; i < a.slots.length; i++) if (input.pressed(`slot${i + 1}`)) switchWeapon(world, i);
  if (input.pressed('prev')) switchWeapon(world, a.index - 1);
  if (input.pressed('next')) switchWeapon(world, a.index + 1);
  const wheel = input.takeWheel();
  if (wheel) switchWeapon(world, a.index + wheel);
  if (input.pressed('fire')) fireWeapon(world);
  if (input.pressed('release')) releaseWeapons(world);
}

export function updateWeapons(world, dt) {
  for (const w of WEAPONS) if (w.update) w.update(world, world.arsenal.states[w.id], dt);
}

export function renderWeaponsWorld(g, world) {
  const view = muzzleOf(world);
  for (const w of WEAPONS) if (w.renderWorld) w.renderWorld(g, world, world.arsenal.states[w.id], view);
}

export function renderHeldWeapon(g, world) {
  const a = world.arsenal, w = currentWeapon(world), p = world.player;
  if (!w) return;
  const img = ART[w.sprite][0], pivot = weaponPivot(p);
  const pose = (w.heldPose && w.heldPose(world, a.states[w.id])) || {
    ang: Math.atan2(p.aim.y, p.aim.x),
    flip: p.aim.x < 0,
    kick: w.kick && a.cooldown > w.cooldown - KICK_TIME ? -KICK_PIXELS : 0,
  };
  drawPivoted(g, img, pivot.x, pivot.y, pose.ang, pose.flip, pose.kick - 1, -Math.floor(img.height / 2));
}

export function renderWeaponsOverlay(g, world) {
  for (const w of WEAPONS) if (w.renderOverlay) w.renderOverlay(g, world, world.arsenal.states[w.id]);
}
