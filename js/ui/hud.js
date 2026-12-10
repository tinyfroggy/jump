import { VIEW_H, VIEW_W } from '../config.js';
import { ART } from '../core/art.js';
import { chargeProgress } from '../entities/player.js';
import { nearbySign } from '../world/props.js';
import { COLORS, fontSize, setFont } from './theme.js';
import { pickText, drawTextPanel } from './text.js';

const SLOT = 18, SLOT_GAP = 20, ICON = 12, PIP = 3, PIP_GAP = 4, MAX_PIPS = 6, AMMO_BAR = 40, MESSAGE_TOP = 30, MESSAGE_WIDTH = 280;

const PAD_HELP = [
  'L-STICK move · A jump, again in the air = double jump (hold = higher, wall-jump on walls)',
  'R-STICK aim · RT/X fire · LT/B drop hook · LB/RB/Y swap · START menu · SELECT hide',
];
const KEYBOARD_HELP = [
  'A/D move · SPACE jump, again in the air = double jump (hold = higher, wall-jump on walls)',
  'MOUSE aim · CLICK fire · 1-5, Q/E or wheel swap · R reset · TAB menu · H hide',
];

function drawSlots(ctx, S, x0, y0, arsenal) {
  arsenal.slots.forEach((w, i) => {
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
  if (max > MAX_PIPS) {
    ctx.fillStyle = COLORS.border;
    ctx.fillRect(x, y0 + 9 * S, AMMO_BAR * S, PIP * S);
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(x, y0 + 9 * S, Math.round(AMMO_BAR * S * left / max), PIP * S);
    ctx.fillText(`${left}/${max}`, x + (AMMO_BAR + 3) * S, y0 + 7 * S);
    return;
  }
  const progress = chargeProgress(player, weapon.id);
  for (let i = 0; i < max; i++) {
    const px = x + i * PIP_GAP * S, py = y0 + 9 * S;
    ctx.fillStyle = i < left ? COLORS.accent : COLORS.border;
    ctx.fillRect(px, py, PIP * S, PIP * S);
    if (i === left && progress > 0) {
      ctx.fillStyle = COLORS.accent;
      ctx.fillRect(px, py + PIP * S, PIP * S, -Math.round(PIP * S * progress));
    }
  }
}

function drawHelp(ctx, screen, size, world, padActive) {
  const S = screen.scale;
  const lines = [...(padActive ? PAD_HELP : KEYBOARD_HELP), ...world.arsenal.slots.map(w => w.help)];
  const lh = size * 1.35, by = screen.offY + VIEW_H * S - lines.length * lh - 4 * S;
  ctx.fillStyle = 'rgba(13,10,18,0.65)';
  ctx.fillRect(screen.offX, by - 2 * S, VIEW_W * S, lines.length * lh + 6 * S);
  ctx.fillStyle = COLORS.text;
  lines.forEach((line, i) => ctx.fillText(line, screen.offX + 6 * S, by + i * lh));
}

function drawMessage(ctx, screen, size, world, padActive) {
  const S = screen.scale, centerX = screen.offX + VIEW_W * S / 2, top = screen.offY + MESSAGE_TOP * S;
  const maxWidth = Math.min(MESSAGE_WIDTH, VIEW_W - 24) * S;
  if (world.toast && world.toast.t > 0) {
    drawTextPanel(ctx, pickText(world.toast.text, padActive), centerX, top, maxWidth, size, { border: COLORS.accent, color: COLORS.accent });
    return;
  }
  const sign = nearbySign(world);
  if (sign) drawTextPanel(ctx, pickText(sign.text, padActive), centerX, top, maxWidth, size);
}

export function drawHud(screen, world, padActive) {
  const ctx = screen.ctx, S = screen.scale, arsenal = world.arsenal;
  const x0 = screen.offX + 6 * S, y0 = screen.offY + 6 * S;
  const size = fontSize(screen);
  ctx.imageSmoothingEnabled = false;
  setFont(ctx, size);
  drawSlots(ctx, S, x0, y0, arsenal);
  const weapon = arsenal.slots[arsenal.index];
  if (weapon) drawWeaponInfo(ctx, S, x0 + arsenal.slots.length * SLOT_GAP * S + 2 * S, y0, weapon, world.player);
  drawMessage(ctx, screen, size, world, padActive);
  if (world.showHelp) drawHelp(ctx, screen, size, world, padActive);
}
