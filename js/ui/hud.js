import { VIEW_H, VIEW_W } from '../config.js';
import { ART } from '../core/art.js';
import { chargeProgress } from '../entities/player.js';
import { cooldownFraction, isEmpty } from '../weapons/arsenal.js';
import { SWORD_ID } from '../abilities/sword.js';
import { SWORD } from '../tuning.js';
import { nearbySign } from '../world/props.js';
import { COLORS, fontSize, setFont } from './theme.js';
import { pickText, drawTextPanel, wrapText } from './text.js';

const SLOT = 18, SLOT_GAP = 20, ICON = 12, PIP = 3, PIP_GAP = 4, MAX_PIPS = 6, AMMO_BAR = 40, MESSAGE_TOP = 30, MESSAGE_WIDTH = 280;

const PAD_HELP = [
  'L-STICK move · A jump, again in the air = double jump (hold = higher, wall-jump on walls)',
  'R-STICK aim · RT/X fire · LT sword · B drop hook · LB/RB/Y swap · START menu · SELECT hide',
];
const KEYBOARD_HELP = [
  'A/D move · SPACE jump, again in the air = double jump (hold = higher, wall-jump on walls)',
  'MOUSE aim · CLICK fire · SHIFT sword · RIGHT-CLICK drop hook · 1-5, Q/E or wheel swap · R reset · TAB menu · H hide',
];
const SWORD_HELP = 'SWORD (always ready): slash + dash toward your aim · times right, it knocks orbs back · hit something mid-air = dash + double jump back, slash down = bounce';

function drawSlots(ctx, S, x0, y0, arsenal, player) {
  arsenal.slots.forEach((w, i) => {
    const bx = x0 + i * SLOT_GAP * S, active = i === arsenal.index, empty = isEmpty(player, w);
    ctx.fillStyle = active ? COLORS.active : COLORS.panel;
    ctx.fillRect(bx, y0, SLOT * S, SLOT * S);
    ctx.strokeStyle = active ? COLORS.accent : COLORS.border;
    ctx.lineWidth = Math.max(1, S / 2);
    ctx.strokeRect(bx, y0, SLOT * S, SLOT * S);
    const inset = (SLOT - ICON) / 2 * S;
    ctx.globalAlpha = empty ? 0.35 : 1;
    ctx.drawImage(ART[w.icon][0], bx + inset, y0 + inset, ICON * S, ICON * S);
    ctx.globalAlpha = 1;
    ctx.fillStyle = active ? COLORS.accent : COLORS.dim;
    ctx.fillText(String(i + 1), bx + S, y0 + S * 0.5);
    // Each slot shows only its own state: empty (red bar + reload fill) or its own cooldown.
    const barY = y0 + (SLOT + 1) * S;
    if (empty) {
      ctx.fillStyle = COLORS.empty;
      ctx.fillRect(bx, barY, SLOT * S, S);
      ctx.fillStyle = COLORS.reload;
      ctx.fillRect(bx, barY, Math.round(SLOT * S * Math.min(1, chargeProgress(player, w.id))), S);
    } else {
      const k = cooldownFraction(arsenal, w);
      if (k > 0) {
        ctx.fillStyle = active ? COLORS.accent : COLORS.dim;
        ctx.fillRect(bx, barY, Math.round(SLOT * S * k), S);
      }
    }
  });
}

// The sword's own indicator, separate from the weapon slots: icon, cooldown bar and dash pip.
function drawSword(ctx, S, x, y, world) {
  const p = world.player, sw = world.sword, size = 12;
  const ready = sw.cooldown <= 0, flash = p.refreshT > 0;
  ctx.fillStyle = flash ? 'rgba(127,232,255,0.35)' : COLORS.panel;
  ctx.fillRect(x, y, size * S, size * S);
  ctx.strokeStyle = flash ? COLORS.dash : ready ? COLORS.text : COLORS.border;
  ctx.lineWidth = Math.max(1, S / 2);
  ctx.strokeRect(x, y, size * S, size * S);
  ctx.globalAlpha = ready ? 1 : 0.45;
  ctx.drawImage(ART.icon_sword[0], x + S, y + S, (size - 2) * S, (size - 2) * S);
  ctx.globalAlpha = 1;
  if (!ready) {
    ctx.fillStyle = COLORS.text;
    ctx.fillRect(x, y + (size + 1) * S, Math.round(size * S * Math.min(1, sw.cooldown / SWORD.cooldown)), S);
  }
  // dash charge pip(s)
  const max = p.chargeMax[SWORD_ID] || 0, left = p.charges[SWORD_ID] || 0, prog = chargeProgress(p, SWORD_ID);
  for (let i = 0; i < max; i++) {
    const px = x + (size + 2) * S + i * PIP_GAP * S, py = y + (size - PIP - 1) * S;
    ctx.fillStyle = i < left ? COLORS.dash : COLORS.border;
    ctx.fillRect(px, py, PIP * S, PIP * S);
    if (i === left && prog > 0) {
      ctx.fillStyle = COLORS.dash;
      ctx.fillRect(px, py + PIP * S, PIP * S, -Math.round(PIP * S * Math.min(1, prog)));
    }
  }
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SWORD', x + (size + 2) * S, y);
}

function drawCounters(ctx, screen, size, world) {
  if (!world.enemies.some(e => e.kind === 'turret')) return;
  const S = screen.scale, st = world.stats;
  const text = `HITS TAKEN ${st.hits} · DEFLECTS ${st.deflects} · DODGES ${st.evades}`;
  const w = ctx.measureText(text).width;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(screen.offX + VIEW_W * S - w - 10 * S, screen.offY + 6 * S, w + 6 * S, size + 3 * S);
  ctx.fillStyle = st.hits ? COLORS.empty : COLORS.text;
  ctx.fillText(text, screen.offX + VIEW_W * S - w - 7 * S, screen.offY + 7.5 * S);
}

function drawWeaponInfo(ctx, S, x, y0, weapon, player) {
  const empty = isEmpty(player, weapon);
  ctx.fillStyle = empty ? COLORS.empty : COLORS.accent;
  ctx.fillText(empty ? `${weapon.name} · EMPTY` : weapon.name, x, y0 + S);
  const max = weapon.rounds || 0, left = player.charges[weapon.id] || 0;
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
  const raw = [...(padActive ? PAD_HELP : KEYBOARD_HELP), SWORD_HELP, ...world.arsenal.slots.map(w => w.help)];
  // Wrap to the view so long lines never run off the right edge at small pixel scales.
  const lines = raw.flatMap(l => wrapText(ctx, l, (VIEW_W - 12) * S));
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
  drawSlots(ctx, S, x0, y0, arsenal, world.player);
  const weapon = arsenal.slots[arsenal.index];
  if (weapon) drawWeaponInfo(ctx, S, x0 + arsenal.slots.length * SLOT_GAP * S + 2 * S, y0, weapon, world.player);
  drawSword(ctx, S, x0, y0 + (arsenal.slots.length ? SLOT + 4 : 0) * S, world);
  drawCounters(ctx, screen, size, world);
  drawMessage(ctx, screen, size, world, padActive);
  if (world.showHelp) drawHelp(ctx, screen, size, world, padActive);
}
