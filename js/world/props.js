import { ART, frameOf, drawSprite } from '../core/art.js';
import { play } from '../core/audio.js';
import { rand } from '../core/math.js';

const SIGN_REACH_X = 24, SIGN_REACH_Y = 40;
const PICKUP_BOX = 14, PICKUP_LIFT = 10, BOB_HEIGHT = 2, BOB_SPEED = 3, SPARKLE_RATE = 5;
const FLAG_BOX = { w: 12, h: 16 }, EXIT_BOX = { w: 12, h: 24 };

export function createProps(def) {
  return {
    signs: (def.signs || []).map(s => ({ ...s })),
    checkpoints: (def.checkpoints || []).map(c => ({ ...c, on: false })),
    pickups: (def.pickups || []).map(p => ({ ...p, taken: false })),
    exit: def.exit ? { ...def.exit } : null,
  };
}

function touches(p, x, bottom, w, h) {
  return p.x < x + w / 2 && p.x + p.w > x - w / 2 && p.y < bottom && p.y + p.h > bottom - h;
}

export function nearbySign(world) {
  const p = world.player, cx = p.x + p.w / 2, feet = p.y + p.h;
  let best = null, bestDist = SIGN_REACH_X;
  for (const s of world.props.signs) {
    const dx = Math.abs(s.x - cx);
    if (dx < bestDist && Math.abs(s.bottom - feet) < SIGN_REACH_Y) { best = s; bestDist = dx; }
  }
  return best;
}

export function updateProps(world, dt, hooks) {
  const p = world.player, props = world.props;
  for (const cp of props.checkpoints) {
    if (!touches(p, cp.x, cp.bottom, FLAG_BOX.w, FLAG_BOX.h)) continue;
    if (!cp.on) play('checkpoint');
    cp.on = true;
    world.spawn = { x: cp.x, bottom: cp.bottom };
  }
  for (const item of props.pickups) {
    if (item.taken) continue;
    const y = item.bottom - PICKUP_LIFT;
    if (Math.random() < dt * SPARKLE_RATE) world.effects.spawn('fx_sparkle', item.x + rand(-9, 5), y + rand(-12, 2));
    if (!touches(p, item.x, y + PICKUP_BOX / 2, PICKUP_BOX, PICKUP_BOX)) continue;
    item.taken = true;
    hooks.pickup(item.weapon);
  }
  if (props.exit && touches(p, props.exit.x, props.exit.bottom, EXIT_BOX.w, EXIT_BOX.h)) hooks.exit();
}

export function renderProps(g, world) {
  const props = world.props, t = world.t;
  for (const s of props.signs) {
    const img = ART.obj_sign[0];
    drawSprite(g, img, s.x, s.bottom - img.height / 2);
  }
  for (const cp of props.checkpoints) {
    const img = cp.on ? frameOf('obj_flag_on', t, 4) : ART.obj_flag_off[0];
    drawSprite(g, img, cp.x, cp.bottom - img.height / 2);
  }
  for (const item of props.pickups) {
    if (item.taken) continue;
    const img = ART[`icon_${item.weapon}`][0];
    const bob = Math.round(Math.sin(t * BOB_SPEED) * BOB_HEIGHT);
    drawSprite(g, img, item.x, item.bottom - PICKUP_LIFT + bob);
  }
  if (props.exit) {
    const img = frameOf('obj_portal', t, 8);
    drawSprite(g, img, props.exit.x, props.exit.bottom - img.height / 2);
  }
}
