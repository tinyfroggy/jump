import { plate } from './chrome.js';
import { COLORS } from './theme.js';

export function pickText(text, padActive) {
  if (typeof text === 'string') return text;
  return padActive ? text.pad : text.keys;
}

export function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawTextPanel(ctx, text, centerX, top, maxWidth, size, { border = COLORS.border, color = COLORS.text } = {}) {
  const pad = Math.round(size * 0.6), lineHeight = Math.round(size * 1.35);
  const lines = wrapText(ctx, text, maxWidth - pad * 2);
  const width = Math.min(maxWidth, Math.max(...lines.map(l => ctx.measureText(l).width)) + pad * 2);
  const height = lines.length * lineHeight + pad * 2 - (lineHeight - size);
  const left = Math.round(centerX - width / 2);
  // A Works plate in miniature (MV-04): ink edge, metal rim, the given colour as the top lip.
  const u = Math.max(1, Math.round(size / 11));
  plate(ctx,u,left-u,top-u,width+2*u,height+2*u,{ lip:false });
  ctx.fillStyle = border;
  for (const edge of [left+3*u,left+width-5*u]) ctx.fillRect(edge,top+3*u,2*u,height-6*u);
  ctx.fillStyle = color;
  lines.forEach((l, i) => ctx.fillText(l, left + pad, top + pad + i * lineHeight));
  return height;
}
