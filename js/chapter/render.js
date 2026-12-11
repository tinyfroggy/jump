// The First Trial: drawing. Room bake (static tiles), animated tiles, chapter props, the boss,
// the hearts HUD, banners, fades and the completion screen. Pure presentation: nothing here
// changes the simulation.
import { TILE, VIEW_W, VIEW_H } from '../config.js';
import { ART, makeCanvas, drawSprite, frameOf } from '../core/art.js';
import { COLORS, setFont, fontSize } from '../ui/theme.js';
import { T, CRUMBLE } from './room-level.js';
import { renderBoss, drawBossBar } from './boss.js';

const hash = (c, r) => ((c * 73856093) ^ (r * 19349663)) >>> 0;
const SPIKE_ANG = { '^': 0, v: Math.PI, '>': Math.PI / 2, '<': -Math.PI / 2 };

// --- static bake (RoomLevel.bakeWith) ---------------------------------------------------------
export function bakeRoom(level) {
  const c = level.canvas && level.canvas.width === level.width && level.canvas.height === level.height
    ? level.canvas : makeCanvas(level.width, level.height);
  level.canvas = c;
  const g = c.getContext('2d');
  g.clearRect(0, 0, level.width, level.height);
  const bg = ART.ch_tile_bg, wall = ART.ch_tile_wall, top = ART.ch_tile_top[0];
  const solidish = (cc, rr) => {
    const k = level.kindAt(cc, rr);
    return k === T.SOLID || k === T.CRACKED || k === T.ANCHOR || (cc < 0 || rr < 0 || cc >= level.cols ? true : false);
  };
  // Mid layer: dark masonry, partly see-through so the parallax layer shows behind it.
  g.globalAlpha = 0.55;
  for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
    g.drawImage(bg[hash(cc, r) % bg.length], cc * TILE, r * TILE);
  }
  g.globalAlpha = 1;
  for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
    const k = level.kindAt(cc, r), x = cc * TILE, y = r * TILE, ch = level.glyph[r][cc];
    if (k === T.SOLID || k === T.ANCHOR) {
      const open = r > 0 && !solidish(cc, r - 1) && level.kindAt(cc, r - 1) !== T.GATE;
      g.drawImage(open ? top : wall[hash(cc, r) % wall.length], x, y);
      if (k === T.ANCHOR) drawSprite(g, ART.ch_anchor[0], x + 8, y + 8);
    } else if (k === T.CRACKED) {
      const w = level.cracked.find(o => o.c === cc && o.r === r);
      if (w && w.broken) continue;
      if (ch === 'Y') {
        g.drawImage(wall[hash(cc, r) % wall.length], x, y);
        g.fillStyle = '#6b4a2e';
        g.fillRect(x, y + 3, TILE, 2);
        g.fillRect(x, y + 11, TILE, 2);
        g.fillStyle = '#c99a52';
        g.fillRect(x + 2, y + 3, 1, 2);
        g.fillRect(x + 13, y + 11, 1, 2);
        g.fillRect(x + 7, y + 3, 2, 1);
      } else g.drawImage(ART.ch_cracked[0], x, y);
    } else if (k === T.ONEWAY) {
      g.drawImage(ART.ch_oneway[0], x, y);
    } else if (k === T.SPIKE) {
      drawSprite(g, ART.ch_spikes[0], x + 8, y + 8, { ang: SPIKE_ANG[ch] || 0 });
    } else if (k === T.SLAG && level.kindAt(cc, r - 1) === T.SLAG) {
      g.fillStyle = '#7a1e12';
      g.fillRect(x, y, TILE, TILE);
    }
    // Soft shadow under any overhang.
    if (k === T.EMPTY && r > 0 && solidish(cc, r - 1)) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x, y, TILE, 3);
    }
  }
  // Slag surfaces, crumbles and gates are animated: list them once for the per-frame pass.
  level.slagTops = [];
  for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
    if (level.kindAt(cc, r) === T.SLAG && level.kindAt(cc, r - 1) !== T.SLAG) level.slagTops.push({ c: cc, r });
  }
}

// --- per frame, screen space, before the world ------------------------------------------------
export function drawChapterBack(g, world, cam) {
  const img = ART.ch_bg_far[0], k = 0.35;
  const ox = -Math.floor(cam.x * k) % img.width, oy = -Math.floor(cam.y * k) % img.height;
  for (let y = oy - img.height; y < VIEW_H; y += img.height) {
    for (let x = ox - img.width; x < VIEW_W; x += img.width) g.drawImage(img, x, y);
  }
}

// --- per frame, world space ---------------------------------------------------------------------
export function drawChapterWorld(g, world) {
  const level = world.level, run = world.chapter, t = world.t;
  if (level.slagTops) {
    const frames = ART.ch_slag;
    for (const s of level.slagTops) g.drawImage(frames[(Math.floor(t * 3) + s.c) % frames.length], s.c * TILE, s.r * TILE);
  }
  for (const cr of level.crumbles.values()) {
    if (cr.state === 'gone') continue;
    const f = cr.state === 'idle' ? 0 : cr.t > CRUMBLE.delay / 2 ? 1 : 2;
    const shake = cr.state === 'cracking' ? Math.round(Math.sin(t * 60) * 0.8) : 0;
    g.drawImage(ART.ch_crumble[f], cr.c * TILE + shake, cr.r * TILE);
  }
  for (const gt of level.gates) {
    const x = gt.c * TILE, y = gt.r * TILE;
    if (level.gatesOpen) {
      g.fillStyle = '#3b2d37';
      g.fillRect(x + 2, y, 3, 3);
      g.fillRect(x + 11, y, 3, 3);
      continue;
    }
    g.fillStyle = '#2a2028';
    g.fillRect(x, y, TILE, TILE);
    g.fillStyle = '#8a6a3a';
    for (let i = 1; i < TILE; i += 5) g.fillRect(x + i, y, 2, TILE);
    g.fillStyle = '#d0b030';
    g.fillRect(x, y + 7, TILE, 2);
  }
  if (!run || !run.props) return;
  for (const b of run.props.bells) {
    const img = ART.ch_bell[b.on ? 1 : 0];
    drawSprite(g, img, b.x, b.bottom - img.height / 2 - 2);
    if (b.on && run.checkpoint.key === b.id) {
      g.fillStyle = 'rgba(255,210,120,0.18)';
      g.fillRect(b.x - 9, b.bottom - 22, 18, 22);
    }
  }
  for (const w of run.props.pedestals) {
    const ped = ART.ch_pedestal[0];
    drawSprite(g, ped, w.x, w.bottom - ped.height / 2);
    if (w.taken) continue;
    const icon = ART[`icon_${w.weapon}`][0], bob = Math.round(Math.sin(t * 3) * 2);
    g.fillStyle = 'rgba(255,242,160,0.16)';
    g.fillRect(w.x - 9, w.bottom - ped.height - 22 + bob, 18, 18);
    drawSprite(g, icon, w.x, w.bottom - ped.height - 13 + bob);
  }
  for (const r of run.props.relics) {
    if (r.taken) continue;
    const bob = Math.round(Math.sin(t * 2.4) * 2);
    drawSprite(g, frameOf('ch_relic', t, 3), r.x, r.y + bob);
  }
  for (const ex of run.props.exits) {
    const img = frameOf('obj_portal', t, 8);
    g.globalAlpha = run.bossDone ? 1 : 0.18;
    drawSprite(g, img, ex.x, ex.bottom - img.height / 2);
    g.globalAlpha = 1;
  }
  if (run.boss) renderBoss(g, world, run.boss);
}

export function hidePlayer(world) {
  const f = world.chapter && world.chapter.fade;
  return !!(f && f.hide && f.t > 0.04 && !f.done) || !!(world.chapter && world.chapter.finished);
}

// --- HUD (screen pixels) ------------------------------------------------------------------------
function fmtTime(s) {
  const m = Math.floor(s / 60), sec = Math.floor(s % 60), cs = Math.floor((s * 100) % 100);
  return `${m}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function drawChapterHud(screen, world) {
  const run = world.chapter;
  if (!run) return;
  const ctx = screen.ctx, S = screen.scale, size = fontSize(screen);
  const right = screen.offX + VIEW_W * S, top = screen.offY;
  ctx.imageSmoothingEnabled = false;
  setFont(ctx, size);
  // Hearts, top right.
  const hw = 9 * S, gap = 2 * S;
  for (let i = 0; i < run.maxHp; i++) {
    const img = (i < run.hp ? ART.ch_heart_full : ART.ch_heart_empty)[0];
    const x = right - 6 * S - (run.maxHp - i) * (hw + gap);
    const lowPulse = run.hp === 1 && i === 0 && Math.floor(world.t * 4) % 2 === 0;
    ctx.globalAlpha = lowPulse ? 0.55 : 1;
    ctx.drawImage(img, x, top + 6 * S, hw, 8 * S);
  }
  ctx.globalAlpha = 1;
  // Relics found (only once one is found: secrets stay secret).
  if (run.relics.size) {
    const img = ART.ch_relic[0], rs = 8 * S;
    for (let i = 0; i < run.relics.size; i++) ctx.drawImage(img, right - 6 * S - (i + 1) * (rs + gap), top + 17 * S, rs, rs);
  }
  if (run.boss) drawBossBar(screen, world, run.boss);
  // Banner (room names, pickups, bells).
  const b = run.banner;
  if (b) {
    const k = Math.min(1, (b.max - b.t) * 4, b.t * 2.5);
    ctx.globalAlpha = Math.max(0, k);
    const cx = screen.offX + VIEW_W * S / 2, y = top + 58 * S;
    ctx.font = ctx.font.replace(/\d+px/, `${Math.round(size * 1.5)}px`);
    const tw = ctx.measureText(b.title).width;
    ctx.fillStyle = COLORS.panelSolid;
    ctx.fillRect(cx - tw / 2 - 8 * S, y - 3 * S, tw + 16 * S, size * 1.5 + (b.sub ? size * 1.4 : 0) + 7 * S);
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(b.title, cx - tw / 2, y);
    if (b.sub) {
      setFont(ctx, size, 'normal');
      const sw = ctx.measureText(b.sub).width;
      ctx.fillStyle = COLORS.text;
      ctx.fillText(b.sub, cx - sw / 2, y + size * 1.6);
    }
    ctx.globalAlpha = 1;
    setFont(ctx, size);
  }
  // Fades: hazard flash, death and retry fade to black and back.
  const f = run.fade;
  if (f) {
    const a = f.t < f.mid ? f.t / f.mid : 1 - (f.t - f.mid) / (f.end - f.mid);
    ctx.fillStyle = f.kind === 'hazard' ? `rgba(40,0,10,${0.55 * a})` : `rgba(5,3,8,${Math.min(1, a * 1.1)})`;
    ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  }
  if (run.finished) drawResults(screen, world, run);
}

function drawResults(screen, world, run) {
  const ctx = screen.ctx, S = screen.scale, size = fontSize(screen), F = run.finished;
  const a = Math.min(1, F.t / 0.8);
  ctx.fillStyle = `rgba(5,3,8,${0.85 * a})`;
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  if (F.t < 0.5) return;
  const cx = screen.offX + VIEW_W * S / 2;
  let y = screen.offY + 40 * S;
  const line = (text, color = COLORS.text, scale = 1) => {
    ctx.font = ctx.font.replace(/\d+px/, `${Math.round(size * scale)}px`);
    ctx.fillStyle = color;
    ctx.fillText(text, cx - ctx.measureText(text).width / 2, y);
    y += size * scale * 1.5;
  };
  setFont(ctx, size);
  line('THE FIRST TRIAL', COLORS.accent, 2);
  line('PASSED', COLORS.reload, 1.4);
  y += 6 * S;
  line(`Time ${fmtTime(F.time)}`);
  line(`Deaths ${F.deaths} · Hits taken ${F.hits}`);
  line(`Relics ${F.relics} of 3 · Weapons ${F.owned} of 5`);
  const rec = run.records;
  if (rec && rec.bestTime !== null) line(`Best time ${fmtTime(rec.bestTime)} · Fewest deaths ${rec.bestDeaths}`, COLORS.dim);
  y += 8 * S;
  if (F.t > 1.2) line('Press ENTER / A to return to the title', COLORS.accent);
}

export { fmtTime };
