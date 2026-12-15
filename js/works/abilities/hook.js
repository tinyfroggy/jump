// The Unending Works: the Hook as a permanent, independent ability (never a weapon).
//
// It reuses the hook weapon's flight, latch, pull, slingshot and enemy-yank code unchanged
// (js/weapons/hook.js), so the pull feels exactly like the approved hook; only the way it is
// triggered and limited differs:
//   - its own action ('release': RMB / pad B by default, remappable in Settings > Controls);
//     it never occupies a weapon slot, never appears in the loadout, auto-switch or next-gun HUD,
//     and uses no gun ammunition;
//   - one successful LATCH per airborne chain. A miss, an invalid target, an enemy yank or a
//     cancel before latching costs nothing. The charge comes back on a stable walkable landing
//     that starts after the latch (a grounded latch cannot refresh on the same contact while
//     pulling), at a rest, and on respawn;
//   - pressing the action while the hook flies cancels it; while pulling, releases it;
//     jumping while pulling slingshots (unchanged hook behaviour).
// Tunables live in WORKS_HOOK (kept apart from the shared HOOK tuning).
import HOOK_WEAPON from '../../weapons/hook.js';
import { ART } from '../../core/art.js';
import { play } from '../../core/audio.js';
import { weaponPivot } from '../../entities/player.js';

export const WORKS_HOOK = {
  latchesPerChain: 1, // successful latches allowed before a landing refresh
  cooldown: 0.18,     // after a fire, so one press never fires twice
  refreshOnLanding: true,
};

export function createHookAbility() {
  return { owned: false, st: HOOK_WEAPON.createState(), spent: 0, cd: 0, landSeq: 0, spentSeq: -1, wasGrounded: false, wasLatched: false, stats: { fired: 0, latched: 0, missed: 0, cancelled: 0, refreshed: 0 } };
}

// Drops any flying / latched hook. The spent charge is kept unless `refund` (a rest, a respawn or
// a hazard return): a hit or a door never refunds a latch already made.
export function resetHook(world, H, { refund = false } = {}) {
  if (H.st.hook) HOOK_WEAPON.release(world, H.st);
  H.st = HOOK_WEAPON.createState();
  if (refund) H.spent = 0;
  H.cd = 0;
  H.wasLatched = false;
}

export const hookReady = H => H.owned && H.spent < WORKS_HOOK.latchesPerChain;
export const hookPulling = (world, H) => !!(H.st.pull && world.player.ability === H.st.pull);

function shot(world) {
  const p = world.player, pivot = weaponPivot(p), reach = ART.weapon_hook[0].width - 1;
  const muzzle = { x: pivot.x + p.aim.x * reach, y: pivot.y + p.aim.y * reach };
  const block = world.level.raycast(pivot.x, pivot.y, muzzle.x, muzzle.y);
  return { pivot, muzzle, block, aim: { ...p.aim }, ang: Math.atan2(p.aim.y, p.aim.x), origin: block ? { x: block.x - p.aim.x, y: block.y - p.aim.y } : muzzle };
}

// Before player movement. `track(type, data)` records analytics.
export function updateHookInput(world, H, input, dt, track) {
  const p = world.player;
  H.cd = Math.max(0, H.cd - dt);
  // Landing refresh: a grounded contact that began after the latch, while not pulling.
  if (p.grounded && !H.wasGrounded) H.landSeq++;
  H.wasGrounded = p.grounded;
  if (H.spent && WORKS_HOOK.refreshOnLanding && p.grounded && !hookPulling(world, H) && H.landSeq > H.spentSeq && world.level.standingFirm(p)) {
    H.spent = 0;
    H.stats.refreshed++;
  }
  if (!H.owned || !input.pressed('release')) return;
  const h = H.st.hook;
  if (h) {
    // Cancel a flying hook (free) or let go of a pull.
    if (h.state === 'fly') H.stats.cancelled++;
    HOOK_WEAPON.release(world, H.st);
    if (track) track('hook_cancel', { state: h.state });
    return;
  }
  if (H.cd > 0) return;
  if (!hookReady(H)) { play('dry', { ev: 'hook' }); if (track) track('hook_spent', {}); return; }
  H.cd = WORKS_HOOK.cooldown;
  H.stats.fired++;
  if (track) track('hook_fire', {});
  HOOK_WEAPON.fire(world, H.st, shot(world));
  // A point-blank latch happens inside fire(); count it now, before the pull can arrive and drop
  // the hook within this same step (it would otherwise be a free, repeatable latch).
  if (H.st.hook && H.st.hook.state === 'latched') noteLatchNow(world, H, track);
}

// After weapons update: flight, latch detection, pull bookkeeping.
export function updateHookWorld(world, H, dt, track) {
  if (!H.st.hook && !H.st.pull) { H.wasLatched = false; return; }
  const before = H.st.hook && H.st.hook.state;
  if (H.st.hook) HOOK_WEAPON.update(world, H.st, dt);
  const latched = !!(H.st.hook && H.st.hook.state === 'latched');
  // The hook weapon latches inside fire() (point blank) or update() (in flight).
  if (latched && !H.wasLatched) {
    H.spent++;
    H.spentSeq = H.landSeq;
    H.stats.latched++;
    if (track) track('hook_latch', { grounded: world.player.grounded });
  }
  if (before === 'fly' && H.st.hook && H.st.hook.state === 'retract' && !latched) { H.stats.missed++; if (track) track('hook_miss', {}); }
  H.wasLatched = latched;
}

// Called the moment the latch is made inside fire() (point-blank latch): count it now.
export function noteLatchNow(world, H, track) { updateHookWorld(world, H, 0, track); }

export function renderHook(g, world, H) {
  if (!H.st.hook) return;
  const p = world.player, pivot = weaponPivot(p), reach = ART.weapon_hook[0].width - 1;
  HOOK_WEAPON.renderWorld(g, world, H.st, { muzzle: { x: pivot.x + p.aim.x * reach, y: pivot.y + p.aim.y * reach } });
}
