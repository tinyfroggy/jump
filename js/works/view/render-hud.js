// The Unending Works HUD: hearts, heart pieces, module pips, guns, the Hook icon and prompts.
import { VIEW_W } from '../../config.js';
import { ART, makeCanvas } from '../../core/art.js';
import { FX } from '../../core/fx.js';
import { setFont } from '../../ui/theme.js';
import { plate, glyph, gu, UI, skin } from '../../ui/chrome.js';
import { ink, gold, milk, fire, ice } from '../art/palette.js';
import { chargeProgress } from '../../entities/player.js';
import { cooldownFraction, isEmpty } from '../../weapons/arsenal.js';
import { hookReady } from '../abilities/hook.js';
import { MODULES, CAPACITY, loadoutCost } from '../abilities/modules.js';
import { PIECES_PER_HEART, PIECE_FX_TIME } from '../run.js';
import { keyName, toScreen, px, still, calm, cue, edged, pxEdged, maskMemo, maskArt, enamel, moduleDies } from './render-kit.js';

// --- HUD ----------------------------------------------------------------------------------------
const hudMemo = new WeakMap();

// Layout of the HUD (view px, from the top-left corner). Exported for tests.
export function hudLayout(run, gunCount) {
  const hearts = { x: 6, y: 6, n: run.maxHp, w: 9, gap: 2 };
  // The heart being pieced together sits after the hearts while it has a piece (0 < pieces < 3).
  const piece = piecesHeld(run) > 0 ? { x: hearts.x + run.maxHp * (hearts.w + hearts.gap), y: hearts.y, have: piecesHeld(run) } : null;
  const modsX = hearts.x + (run.maxHp + (piece ? 1 : 0)) * (hearts.w + hearts.gap) + 4;
  const row2 = 18;
  const guns = gunCount > 0 ? { x: 6, y: row2, n: gunCount } : null;
  const swordX = guns ? 6 + 18 + Math.max(0, gunCount - 1) * 14 + 6 : 6;
  const hook = run.hook.owned ? { x: swordX + 12 + 12, y: row2 + 1 } : null;
  return { hearts, piece, mods: { x: modsX, y: 4, n: run.equipped.length }, guns, sword: { x: swordX, y: row2 + (guns ? 3 : 0) }, hook };
}

// Hearts: small enamel hearts in an ink edge (9 x 8 with the edge, the same footprint as
// the old heart sprites). A lost heart is an empty socket in the plate metal. The last heart, when it
// is the only one left, is ringed in fire and beats (4 Hz) unless motion or flashes are reduced; then
// it stays ringed (shape and size say "last heart" without the colour).
const HEART = [
  '.........',
  '..##.##..',
  '.#######.',
  '.#######.',
  '..#####..',
  '...###...',
  '....#....',
  '.........',
];
function heartArt(kind) {
  const inside = (x, y) => HEART[y] && HEART[y][x] === '#';
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    if (ch === '#') {
      if (kind === 'full') {
        if (x === 2 && y === 2) return 'w';
        if (!inside(x, y - 1) || !inside(x - 1, y)) return 'h';
        if (!inside(x, y + 1) || !inside(x + 1, y)) return 's';
        return 'm';
      }
      if (!inside(x, y - 1) || !inside(x - 1, y)) return 'd';
      if (!inside(x, y + 1) || !inside(x + 1, y)) return 'l';
      return 'e';
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy)) return 'k';
    return '.';
  }).join(''));
  return maskArt(`heart:${kind}`, rows, {
    k: kind === 'low' ? fire : ink,
    m: '#60d2d0', h: '#caffe6', s: '#297082', w: milk,
    e: '#111627', d: '#728397', l: '#435268',             // an empty socket: recessed metal
  });
}
// Heart pieces. The heart splits into three: the left lobe, the right lobe and the point, with an
// ink crack down the middle of the lobes. piecesHeld: the pieces toward the next heart (0-2).
export const piecesHeld = (run) => (run.pieces || 0) % PIECES_PER_HEART;
function heartSeg(x, y) {
  if (!HEART[y] || HEART[y][x] !== '#') return -1;
  if (y >= 4) return 2;
  return x < 4 ? 0 : x > 4 ? 1 : 3; // 3: the crack
}
// The HUD's socket for the heart being pieced together: its first `have` pieces in enamel, the rest
// recessed metal, a crack between them.
export function pieceSocketArt(have) {
  const inside = (x, y) => heartSeg(x, y) >= 0;
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    const sg = heartSeg(x, y);
    if (sg === 3) return 'k';
    if (sg >= 0) {
      const own = (dx, dy) => heartSeg(x + dx, y + dy) === sg;
      if (sg < have) {
        if (!own(0, -1) || !own(-1, 0)) return 'h';
        if (!own(0, 1) || !own(1, 0)) return 's';
        return 'm';
      }
      if (!inside(x, y - 1) || !inside(x - 1, y)) return 'd';
      if (!inside(x, y + 1) || !inside(x + 1, y)) return 'l';
      return 'e';
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy)) return 'k';
    return '.';
  }).join(''));
  return maskArt(`heart:pieces${have}`, rows, { k: ink, m: '#60d2d0', h: '#caffe6', s: '#297082', e: '#111627', d: '#728397', l: '#435268' });
}
// One piece alone, in its own ink edge (the pickup in the world).
export function shardArt(seg) {
  const own = (x, y) => heartSeg(x, y) === seg;
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    if (own(x, y)) {
      if (!own(x, y - 1) || !own(x - 1, y)) return 'h';
      if (!own(x, y + 1) || !own(x + 1, y)) return 's';
      return 'm';
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (own(x + dx, y + dy)) return 'k';
    return '.';
  }).join(''));
  return maskArt(`heart:shard${seg}`, rows, { k: ink, m: '#60d2d0', h: '#caffe6', s: '#297082' });
}
// A flat silhouette of a heart piece (or of the whole heart, seg -1), for the pickup flash.
export function flashArt(seg) {
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    const sg = heartSeg(x, y);
    return sg >= 0 && (seg < 0 || sg === seg) ? 'w' : '.';
  }).join(''));
  return maskArt(`heart:flash${seg}`, rows, { w: milk });
}

export const heartFor = (kind) => (kind === 'low' ? lowHeart() : heartArt(kind));
function lowHeart() {
  // The full heart ringed in fire outside its ink edge (11 x 10).
  if (maskMemo.has('heart:lowfull')) return maskMemo.get('heart:lowfull');
  const full = heartArt('full'), c = makeCanvas(HEART[0].length + 2, HEART.length + 2), g = c.getContext('2d');
  const ringed = maskArt('heart:ring', HEART.map((r, y) => [...r].map((ch, x) => {
    if (ch === '#') return '.';
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (HEART[y + dy] && HEART[y + dy][x + dx] === '#') return 'f';
    return '.';
  }).join('')), { f: fire });
  g.drawImage(edged(ringed), 0, 0);
  g.drawImage(full, 1, 1);
  g.drawImage(ringed, 1, 1);
  maskMemo.set('heart:lowfull', c);
  return c;
}

export function drawHearts(ctx, S, ox, oy, run, t) {
  for (let i = 0; i < run.maxHp; i++) {
    const x = ox + (6 + i * 11) * S, y = oy + 6 * S, have = i < run.hp;
    const low = run.hp === 1 && i === 0;
    if (low) {
      ctx.globalAlpha = !calm() && Math.floor(t * 4) % 2 === 0 ? 0.75 : 1;
      px(ctx, S, heartFor('low'), x - S, y - S);
      ctx.globalAlpha = 1;
    } else px(ctx, S, heartFor(have ? 'full' : 'empty'), x, y);
  }
  const L = hudLayout(run, 0);
  if (L.piece) px(ctx, S, pieceSocketArt(L.piece.have), ox + L.piece.x * S, oy + L.piece.y * S);
  // A piece just taken: it (or the new heart it completed) flashes milk and throws a ring of sparks.
  const fx = run.pieceFx;
  if (fx) {
    const k = fx.t / PIECE_FX_TIME;
    const slot = fx.whole ? run.maxHp - 1 : run.maxHp;
    const x = ox + (6 + slot * 11) * S, y = oy + 6 * S;
    ctx.globalAlpha = calm() ? 0.5 * (1 - k) : (1 - k) * (0.6 + 0.4 * Math.abs(Math.cos(fx.t * 9)));
    px(ctx, S, flashArt(fx.whole ? -1 : fx.have - 1), x, y);
    if (!still()) {
      const cx = x + 4.5 * S, cy = y + 4 * S, r = (5 + k * (fx.whole ? 14 : 9)) * S;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = fx.whole ? milk : ice;
      for (let a = 0; a < 10; a++) {
        const q = a / 10 * Math.PI * 2;
        ctx.fillRect(Math.round(cx + Math.cos(q) * r), Math.round(cy + Math.sin(q) * r), S, S);
      }
    }
    ctx.globalAlpha = 1;
  }
}

// Capacity sockets (filled with ice = used), then the fitted modules, each in an ink edge. The
// Ledger Plate shows its state: a glint while it will take the next hit, a dull cracked plate once
// spent (it returns at a rest).
export function socket(ctx, S, x, y, on) {
  ctx.fillStyle = ink;
  ctx.fillRect(x+S, y, 3*S, 5*S); ctx.fillRect(x, y+S, 5*S, 3*S);
  ctx.fillStyle = on ? ice : '#607183';
  ctx.fillRect(x + S, y + S, 3 * S, 3 * S);
  ctx.fillStyle = on ? milk : '#151829';
  ctx.fillRect(x + 2*S, y + 2*S, S, S);
}

export function drawModulePips(ctx, S, x0, y0, run, t) {
  const icons = moduleDies();
  if (!icons || !run.equipped.length) return;
  let x = x0;
  const used = loadoutCost(run.equipped);
  for (let i = 0; i < CAPACITY; i++) { socket(ctx, S, x, y0 + 3 * S, i < used); x += 6 * S; }
  x += 2 * S;
  for (const id of run.equipped) {
    const m = Object.hasOwn(MODULES, id) ? MODULES[id] : null; // S5-6 sibling
    if (!m) continue;
    const spent = id === 'plate' && run.shieldUsed;
    ctx.globalAlpha = spent ? 0.45 : 1;
    pxEdged(ctx, S, icons[m.icon], x, y0);
    ctx.globalAlpha = 1;
    if (spent) { // a crack across the spent plate
      ctx.fillStyle = fire;
      for (let i = 0; i < 6; i++) ctx.fillRect(x + (3 + i) * S, y0 + (3 + (i % 2 ? i : i + 1)) * S, S, S);
    } else if (id === 'plate') {
      ctx.fillStyle = milk;
      if (cue(t, 0.4)) ctx.fillRect(x + 9 * S, y0 + S, S, S);
    }
    x += 13 * S;
  }
}

// A gun in a small recessed plate: the current one larger, rimmed in gold; the others rimmed in
// metal. Under it: readiness (gold), an empty gun's recharge (fire track, gold progress), and the
// machine gun's magazine (milk).
function drawGunBox(ctx, S, x, y, w, world, current) {
  const p = world.player, n = current ? 16 : 12, size = n * S, empty = isEmpty(p, w), k = skin();
  // Open brackets keep the carried tools distinct from the one in hand.
  ctx.fillStyle = current ? gold : k.metal[3];
  const arm = current ? 6*S : 3*S;
  for (const dx of [-1,1]) for (const dy of [-1,1]) {
    const cx = x+(dx<0 ? size : 0), cy = y+(dy<0 ? size : 0);
    ctx.fillRect(cx+dx*S,cy,dx*arm,dy*S);
    ctx.fillRect(cx,cy+dy*S,dx*S,dy*arm);
  }
  ctx.fillStyle = FX.contrast ? '#000000' : 'rgba(13,17,32,0.4)';
  ctx.fillRect(x + S, y + S, size - 2 * S, size - 2 * S);
  const icon = ART[w.icon] && ART[w.icon][0];
  ctx.globalAlpha = empty ? 0.4 : current ? 1 : 0.8;
  if (icon) ctx.drawImage(icon, x + (current ? 2 : 1) * S, y + (current ? 2 : 1) * S, (current ? 12 : 10) * S, (current ? 12 : 10) * S);
  ctx.globalAlpha = 1;
  const barY = y + size + S;
  if (empty) {
    ctx.fillStyle = fire;
    ctx.fillRect(x, barY, size, S);
    ctx.fillStyle = gold;
    ctx.fillRect(x, barY, Math.round(size * Math.min(1, chargeProgress(p, w.id))), S);
  } else {
    const f = cooldownFraction(world.arsenal, w);
    if (f > 0) { ctx.fillStyle = current ? gold : UI.dim; ctx.fillRect(x, barY, Math.round(size * f), S); }
  }
  if (current && w.rounds > 6) {
    const left = p.charges[w.id] || 0;
    ctx.fillStyle = ink;
    ctx.fillRect(x, barY + 2 * S, size, S);
    ctx.fillStyle = milk;
    ctx.fillRect(x, barY + 2 * S, Math.round(size * left / w.rounds), S);
  } else if (current && w.rounds > 1) {
    const left = p.charges[w.id] || 0;
    const gap = S, pipW = Math.floor((size - gap * (w.rounds - 1)) / w.rounds);
    for (let i = 0; i < w.rounds; i++) {
      ctx.fillStyle = i < left ? milk : ink;
      ctx.fillRect(x + i * (pipW + gap), barY + 2 * S, pipW, S);
    }
  }
}

// Owned guns: the current one large, the others small beside it. No guns: nothing at all.
export function drawGuns(ctx, S, x0, y0, world) {
  const a = world.arsenal, slots = a.slots;
  if (!slots.length) return;
  const cur = slots[a.index] || slots[0];
  drawGunBox(ctx, S, x0, y0, cur, world, true);
  let x = x0 + 18 * S;
  slots.forEach(w => {
    if (w === cur) return;
    drawGunBox(ctx, S, x, y0 + 2 * S, w, world, false);
    x += 14 * S;
  });
}

export function drawHookIcon(ctx, S, x, y, run, t) {
  if (!run.hook.owned) return;
  const ready = hookReady(run.hook);
  let m = hudMemo.get(run);
  if (!m) hudMemo.set(run, m = { ready, flashT: -1 });
  if (ready && !m.ready) m.flashT = t; // just recovered: a short pulse
  m.ready = ready;
  const pulse = m.flashT >= 0 && t - m.flashT < 0.35 && !calm();
  if (pulse) { ctx.fillStyle = `rgba(136,255,250,${(0.3 * FX.flashes).toFixed(3)})`; ctx.fillRect(x - S, y - S, 12 * S, 12 * S); }
  ctx.globalAlpha = ready ? 1 : 0.75;
  const hook = maskArt('hook:'+ready, [
    '...kkk....','..kiwik...','..kikik...','...kik....','...kik.kk.',
    '...kik.kik','..kiikkwik','..kiwwwik.','...kiisk..','....kkk...',
  ], ready ? enamel : { k: ink, i: '#69778d', s: ink, w: '#adbbc2' });
  px(ctx,S,hook,x,y);
  if (!ready) {
    ctx.fillStyle = milk;
    for (let i=1; i<9; i++) ctx.fillRect(x+i*S,y+(9-i)*S,S,S);
  }
  ctx.globalAlpha = 1;
}

// Interaction prompt over the object the player would use: a chip with the key (a key cap, or the
// controller button) and the action, gold-lipped (interactables are gold), with a tab pointing down.
export function drawPrompt(ctx, screen, cam, run, padActive, size) {
  const pr = run.prompt;
  if (!pr || run.ui || run.fade) return;
  const S = screen.scale, e = pr.ent, key = keyName('interact', padActive);
  const at = toScreen(screen, cam, e.x, e.bottom - (pr.kind === 'npc' ? 34 : pr.kind === 'rest' ? 32 : 26));
  const fs = Math.max(10, Math.round(size * 0.9)), g = gu(fs), ch = fs + 2 * g, pd = S + 1;
  setFont(ctx, fs);
  const kw = glyph(ctx, S, key, 0, 0, fs, { pad: padActive, draw: false, h: ch }), lw = ctx.measureText(pr.label).width, gap = Math.round(fs * 0.35);
  const w = Math.round(pd + kw + gap + lw + pd + S), h = ch + 2 * pd, x = Math.max(screen.offX, Math.min(screen.offX + VIEW_W*S-w, Math.round(at.x-w/2))), y = Math.max(screen.offY, Math.round(at.y-h));
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = FX.contrast ? '#000000' : skin().core;
  ctx.fillRect(x + S, y + S, w - 2 * S, h - 2 * S);
  ctx.fillStyle = gold;
  ctx.fillRect(x, y+S, S, h-2*S);
  // The tab: a small ink-edged gold notch under the chip's centre.
  const cx = Math.round(at.x);
  ctx.fillStyle = ink;
  ctx.fillRect(cx - 2 * S, y + h, 4 * S, S);
  ctx.fillRect(cx - S, y + h + S, 2 * S, S);
  ctx.fillStyle = gold; ctx.fillRect(cx-S,y+h,2*S,S);
  glyph(ctx, S, key, x + pd, y + pd, fs, { pad: padActive, lit: true, h: ch });
  ctx.fillStyle = UI.ink;
  ctx.fillText(pr.label, x + pd + kw + gap, y + pd + Math.round((ch - fs) / 2));
  setFont(ctx, size);
}

