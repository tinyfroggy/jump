import { ART, drawPivoted } from '../core/art.js';
import { play } from '../core/audio.js';
import { weaponPivot, refillAirCharges } from '../entities/player.js';
import rpg from './rpg.js';
import hook from './hook.js';
import pistol from './pistol.js';
import sword from './sword.js';

export const WEAPONS = [rpg, hook, pistol, sword];

const KICK_TIME = 0.06;
const KICK_PIXELS = 2;

export function createArsenal(player) {
  for (const w of WEAPONS) if (w.airCharges) player.chargeMax[w.id] = w.airCharges;
  refillAirCharges(player);
  return { index: 0, cooldown: 0, states: WEAPONS.map(w => w.createState()) };
}

export function currentWeapon(world) {
  return WEAPONS[world.arsenal.index];
}

export function resetArsenal(world) {
  const a = world.arsenal;
  WEAPONS.forEach((w, i) => {
    if (w.release) w.release(world, a.states[i]);
    a.states[i] = w.createState();
  });
  a.cooldown = 0;
}

export function switchWeapon(world, i) {
  const n = WEAPONS.length, next = ((i % n) + n) % n;
  if (next === world.arsenal.index) return;
  world.arsenal.index = next;
  play('swap');
}

function muzzleOf(world) {
  const p = world.player, pivot = weaponPivot(p);
  const reach = ART[currentWeapon(world).sprite][0].width - 1;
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
  const a = world.arsenal, w = WEAPONS[a.index], st = a.states[a.index];
  if (w.trigger && w.trigger(world, st)) return;
  if (a.cooldown > 0) return;
  a.cooldown = w.cooldown;
  w.fire(world, st, aimShot(world));
}

export function releaseWeapons(world) {
  WEAPONS.forEach((w, i) => { if (w.release) w.release(world, world.arsenal.states[i]); });
}

export function updateArsenal(world, input, dt) {
  const a = world.arsenal;
  a.cooldown -= dt;
  for (let i = 0; i < WEAPONS.length; i++) if (input.pressed(`slot${i + 1}`)) switchWeapon(world, i);
  if (input.pressed('prev')) switchWeapon(world, a.index - 1);
  if (input.pressed('next')) switchWeapon(world, a.index + 1);
  const wheel = input.takeWheel();
  if (wheel) switchWeapon(world, a.index + wheel);
  if (input.pressed('fire')) fireWeapon(world);
  if (input.pressed('release')) releaseWeapons(world);
}

export function updateWeapons(world, dt) {
  WEAPONS.forEach((w, i) => { if (w.update) w.update(world, world.arsenal.states[i], dt); });
}

export function renderWeaponsWorld(g, world) {
  const view = muzzleOf(world);
  WEAPONS.forEach((w, i) => { if (w.renderWorld) w.renderWorld(g, world, world.arsenal.states[i], view); });
}

export function renderHeldWeapon(g, world) {
  const a = world.arsenal, w = WEAPONS[a.index], p = world.player, img = ART[w.sprite][0];
  const pivot = weaponPivot(p);
  const pose = (w.heldPose && w.heldPose(world, a.states[a.index])) || {
    ang: Math.atan2(p.aim.y, p.aim.x),
    flip: p.aim.x < 0,
    kick: w.kick && a.cooldown > w.cooldown - KICK_TIME ? -KICK_PIXELS : 0,
  };
  drawPivoted(g, img, pivot.x, pivot.y, pose.ang, pose.flip, pose.kick - 1, -Math.floor(img.height / 2));
}

export function renderWeaponsOverlay(g, world) {
  WEAPONS.forEach((w, i) => { if (w.renderOverlay) w.renderOverlay(g, world, world.arsenal.states[i]); });
}
