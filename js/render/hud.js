import { VIEW_H, VIEW_W } from '../config.js';
import { ART } from '../core/art.js';
import { WEAPONS } from '../weapons/arsenal.js';

const COLORS = { accent: '#fff2a0', dim: '#8a7f94', border: '#3a3046', text: '#c8bca8', panel: 'rgba(13,10,18,0.6)', active: 'rgba(255,242,160,0.18)', help: 'rgba(13,10,18,0.65)' };
const SLOT = 18, SLOT_GAP = 20, ICON = 12, PIP = 3, PIP_GAP = 4;

const PAD_HELP = [
  'L-STICK move · A jump, again in the air = double jump (hold = higher, wall-jump on walls)',
  'R-STICK aim · RT/X fire · LT/B drop hook · LB/RB/Y swap · START reset · SELECT hide',
];
const KEYBOARD_HELP = [
  'A/D move · SPACE jump, again in the air = double jump (hold = higher, wall-jump on walls)',
  `MOUSE aim · CLICK fire · 1-${WEAPONS.length}, Q/E or wheel swap · R reset · H hide`,
];

function drawSlots(ctx, S, x0, y0, arsenal) {
  WEAPONS.forEach((w, i) => {
    const bx = x0 + i * SLOT_GAP * S, active = i === arsenal.index;
    ctx.fillStyle = active ? COLORS.active : COLORS.panel;
    ctx.fillRect(bx, y0, SLOT * S, SLOT * S);
    ctx.strokeStyle = active ? COLORS.accent : COLORS.border;
    ctx.lineWidth = Math.max(1, S / 2);
    ctx.strokeRect(bx, y0, SLOT * S, SLOT * S);
    const inset = (SLOT - ICON) / 2 * S;
    ctx.drawImage(ART[w.icon][0], bx + inset, y0 + inset, ICON * S, ICON * S);
    ctx.fillStyle = active ? COLORS.accent : COLORS.dim;
    ctx.fillText(String(i + 1), bx + S, y0 + S * 0.5);
    if (active && arsenal.cooldown > 0) {
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(bx, y0 + (SLOT + 1) * S, SLOT * S * (arsenal.cooldown / w.cooldown), S);
    }
  });
}

function drawWeaponInfo(ctx, S, x, y0, weapon, player) {
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(weapon.name, x, y0 + S);
  const max = weapon.airCharges || 0, left = player.charges[weapon.id] || 0;
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < left ? COLORS.accent : COLORS.border;
    ctx.fillRect(x + i * PIP_GAP * S, y0 + 9 * S, PIP * S, PIP * S);
  }
}

function drawHelp(ctx, screen, fontSize, padActive) {
  const S = screen.scale;
  const lines = [...(padActive ? PAD_HELP : KEYBOARD_HELP), ...WEAPONS.map(w => w.help)];
  const lh = fontSize * 1.35, by = screen.offY + VIEW_H * S - lines.length * lh - 4 * S;
  ctx.fillStyle = COLORS.help;
  ctx.fillRect(screen.offX, by - 2 * S, VIEW_W * S, lines.length * lh + 6 * S);
  ctx.fillStyle = COLORS.text;
  lines.forEach((line, i) => ctx.fillText(line, screen.offX + 6 * S, by + i * lh));
}

export function drawHud(screen, world, padActive) {
  const ctx = screen.ctx, S = screen.scale;
  const x0 = screen.offX + 6 * S, y0 = screen.offY + 6 * S;
  const fontSize = Math.max(11, Math.round(3.6 * S));
  ctx.imageSmoothingEnabled = false;
  ctx.font = `bold ${fontSize}px ui-monospace, monospace`;
  ctx.textBaseline = 'top';
  drawSlots(ctx, S, x0, y0, world.arsenal);
  drawWeaponInfo(ctx, S, x0 + WEAPONS.length * SLOT_GAP * S + 2 * S, y0, WEAPONS[world.arsenal.index], world.player);
  if (world.showHelp) drawHelp(ctx, screen, fontSize, padActive);
}
