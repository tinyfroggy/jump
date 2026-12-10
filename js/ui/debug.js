// Development-only diagnostics overlay. Toggle with ` (Backquote). Off by default
// and never drawn during normal play.
import { VIEW_W } from '../config.js';
import { ARSENAL, SWORD, DEFLECT } from '../tuning.js';
import { MOVE } from '../config.js';
import { weaponPivot } from '../entities/player.js';
import { WEAPONS, currentWeapon, cooldownLeft } from '../weapons/arsenal.js';
import { SWORD_ID, deflectWindowOpen } from '../abilities/sword.js';
import { setFont } from './theme.js';

const KEYS = '` close · B boxes · G refill · T turrets · Y reset targets · C cooldown mode · M dash momentum · [ ] stations';

export function movementState(world) {
  const p = world.player;
  if (world.hitstop > 0) return 'HITSTOP';
  if (p.ability) return (p.ability.kind || 'ability').toUpperCase();
  if (p.grounded) return Math.abs(p.vx) > 1 ? 'RUN' : 'IDLE';
  if (p.vy > 0 && (p.touchL || p.touchR)) return 'WALL';
  if (p.lowGravT > 0) return 'RECOIL';
  return p.vy < 0 ? 'RISE' : 'FALL';
}

const f0 = v => (Math.round(v * 10) / 10).toFixed(1);
const msOf = s => `${Math.max(0, Math.round(s * 1000))}ms`;

export function debugLines(world) {
  const p = world.player, a = world.arsenal, sw = world.sword, w = currentWeapon(world);
  const sl = sw.slash;
  const lines = [
    `v ${f0(p.vx)}, ${f0(p.vy)}  |v| ${f0(Math.hypot(p.vx, p.vy))}`,
    `${movementState(world)}  ground ${p.grounded ? 'Y' : 'N'}  airJump ${p.airJumps}/${MOVE.airJumps}`,
    `weapon ${w ? w.name : '-'}  cd ${ARSENAL.cooldownMode}`,
  ];
  for (const x of WEAPONS) {
    if (!a.owned.has(x.id)) continue;
    const ammo = x.rounds ? `${p.charges[x.id]}/${x.rounds}` : '--';
    lines.push(` ${x.id.padEnd(10)} ammo ${ammo.padEnd(5)} cd ${msOf(cooldownLeft(a, x))}`);
  }
  lines.push(
    `sword cd ${msOf(sw.cooldown)}  dash ${p.charges[SWORD_ID]}/${p.chargeMax[SWORD_ID]}  buf ${msOf(sw.bufferT)}  mom ${SWORD.momentumMode}`,
    `slash ${sl ? msOf(sl.t) : '-'}  deflect ${deflectWindowOpen(world) ? msOf(SWORD.deflectWindow - sl.t) : '-'}  invuln ${msOf(p.invulnT)}`,
    `hitstop ${msOf(world.hitstop)}  turrets ${world.turretsOn ? 'on' : 'off'}`,
    `hits ${world.stats.hits}  deflects ${world.stats.deflects}  evades ${world.stats.evades}  pogos ${world.stats.pogos}`,
    `targets ${world.stats.targetHits || 0} hits  ${world.stats.targetDamage || 0} dmg`,
  );
  return lines;
}

// Per-target hit counter / cumulative damage, drawn above each practice target.
function drawTargetCounters(screen, world, cam) {
  const ctx = screen.ctx, S = screen.scale;
  setFont(ctx, Math.max(9, Math.round(2.6 * S)), 'normal');
  ctx.textAlign = 'center';
  for (const e of world.enemies) {
    if (!e.target || !e.hits) continue;
    const x = screen.offX + (e.x + e.w / 2 - cam.x) * S, y = screen.offY + (e.y - 9 - cam.y) * S;
    ctx.fillStyle = 'rgba(5,3,8,0.75)';
    const label = `${e.hits}x ${+e.damageTaken.toFixed(1)}`;
    const w = ctx.measureText(label).width + 6;
    ctx.fillRect(x - w / 2, y - 2, w, Math.round(3 * S));
    ctx.fillStyle = '#fff2a0';
    ctx.fillText(label, x, y);
  }
  ctx.textAlign = 'left';
}

export function drawDebugPanel(screen, world, cam) {
  const ctx = screen.ctx, S = screen.scale;
  if (cam) drawTargetCounters(screen, world, cam);
  const size = Math.max(10, Math.round(3 * S));
  setFont(ctx, size, 'normal');
  const lines = [...debugLines(world), KEYS];
  const lh = Math.round(size * 1.25);
  const width = Math.min(VIEW_W * S * 0.62, Math.max(...lines.map(l => ctx.measureText(l).width)) + 10);
  // Below the centred toast panel so station / dev-key toasts stay readable.
  const x = screen.offX + VIEW_W * S - width - 4 * S, y = screen.offY + 46 * S;
  ctx.fillStyle = 'rgba(5,3,8,0.88)';
  ctx.fillRect(x, y, width, lines.length * lh + 8);
  lines.forEach((l, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#8a7f94' : '#c8f0ff';
    ctx.fillText(l, x + 5, y + 4 + i * lh, width - 10);
  });
}

function strokeRect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), 1);
  g.fillRect(Math.round(x), Math.round(y + h - 1), Math.round(w), 1);
  g.fillRect(Math.round(x), Math.round(y), 1, Math.round(h));
  g.fillRect(Math.round(x + w - 1), Math.round(y), 1, Math.round(h));
}

function drawArc(g, cx, cy, r, dir, dot, color) {
  const half = Math.acos(Math.max(-1, Math.min(1, dot))), mid = Math.atan2(dir.y, dir.x);
  g.fillStyle = color;
  for (let i = 0; i <= 24; i++) {
    const t = mid - half + (2 * half * i) / 24;
    g.fillRect(Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r), 1, 1);
  }
  for (let k = 0; k <= r; k += 2) {
    for (const t of [mid - half, mid + half]) g.fillRect(Math.round(cx + Math.cos(t) * k), Math.round(cy + Math.sin(t) * k), 1, 1);
  }
}

export function drawDebugWorld(g, world) {
  const p = world.player, trail = world.debug.trail;
  for (const pt of trail) {
    g.fillStyle = pt.dash ? '#7fe8ff' : 'rgba(255,242,160,0.6)';
    g.fillRect(Math.round(pt.x), Math.round(pt.y), 1, 1);
  }
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  // velocity vector (1 px per 10 px/s)
  const vx = p.vx / 10, vy = p.vy / 10, n = Math.ceil(Math.hypot(vx, vy));
  g.fillStyle = '#5fff8a';
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(cx + vx * i / Math.max(1, n)), Math.round(cy + vy * i / Math.max(1, n)), 1, 1);
  if (!world.debug.hitboxes) return;
  strokeRect(g, p.x, p.y, p.w, p.h, p.invulnT > 0 ? '#7fe8ff' : '#5fff8a');
  for (const e of world.enemies) if (!e.dead) strokeRect(g, e.x, e.y, e.w, e.h, '#ff8a3c');
  for (const o of world.hostiles) {
    const r = DEFLECT.radius;
    strokeRect(g, o.x - r, o.y - r, r * 2 + 1, r * 2 + 1, o.owner === 'enemy' ? '#ff5fa0' : '#7fe8ff');
  }
  const sl = world.sword.slash;
  if (sl) {
    const pv = weaponPivot(p);
    drawArc(g, pv.x, pv.y, SWORD.reach, sl.dir, SWORD.arcDot, 'rgba(255,255,255,0.7)');
    if (deflectWindowOpen(world)) drawArc(g, pv.x, pv.y, SWORD.reach + DEFLECT.radius, sl.dir, SWORD.arcDot, '#7fe8ff');
  }
}
