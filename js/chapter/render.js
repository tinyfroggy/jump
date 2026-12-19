// The First Trial: drawing. Room bake (static tiles), animated tiles, chapter props, the boss,
// the hearts HUD, banners, fades and the completion screen. Pure presentation: nothing here
// changes the simulation.
import { TILE, VIEW_W, VIEW_H } from '../config.js';
import { blinkOn, flashesReduced } from '../core/flash.js';
import { wrapIndex } from '../core/frames.js';
import { ART, makeCanvas, drawSprite, frameOf } from '../core/art.js';
import { setFont, fontSize } from '../ui/theme.js';
import { T, CRUMBLE } from './room-level.js';
import { renderBoss, drawBossBar } from './boss.js';
import { envActive, drawTerrainCell, terrainKitFor, zoneOfLevel } from '../env/env.js';
import { FX } from '../core/fx.js';
import { frame, emblem, emblemFor, divider, shadowText, UI } from '../ui/chrome.js';
import { ZONES } from '../env/zones.js';
import { messageBottom } from '../ui/hud.js';
import { drawLookProp } from '../works/view/look.js';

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
  // M4: with the environment kit loaded, the back wall and parallax are drawn by js/env/env.js
  // and the terrain uses the zone's tiles; otherwise (Node tests, missing kit) the M3 look.
  const env = envActive(), zone = env ? zoneOfLevel(level) : null;
  const kit = env ? terrainKitFor(zone) : null; // resolved once for the whole bake, not per cell
  const air = (cc, rr) => !solidish(cc, rr) && level.kindAt(cc, rr) !== T.GATE && level.kindAt(cc, rr) !== T.CRUMBLE;
  const openOf = (cc, rr) => ({ t: rr > 0 && air(cc, rr - 1), b: rr < level.rows - 1 && air(cc, rr + 1), l: cc > 0 && air(cc - 1, rr), r: cc < level.cols - 1 && air(cc, rr + 1) });
  const wallTile = (cc, rr) => {
    if (env && drawTerrainCell(g, zone, cc, rr, { t: false, b: false, l: false, r: false }, 'plain', kit)) return;
    g.drawImage(wall[hash(cc, rr) % wall.length], cc * TILE, rr * TILE);
  };
  if (!env) {
    // Mid layer: dark masonry, partly see-through so the parallax layer shows behind it.
    g.globalAlpha = 0.55;
    for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
      g.drawImage(bg[hash(cc, r) % bg.length], cc * TILE, r * TILE);
    }
    g.globalAlpha = 1;
  }
  for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
    const k = level.kindAt(cc, r), x = cc * TILE, y = r * TILE, ch = level.glyph[r][cc];
    if (k === T.SOLID || k === T.ANCHOR) {
      const open = r > 0 && !solidish(cc, r - 1) && level.kindAt(cc, r - 1) !== T.GATE;
      if (!(env && drawTerrainCell(g, zone, cc, r, openOf(cc, r), 'solid', kit)))
        g.drawImage(open ? top : wall[hash(cc, r) % wall.length], x, y);
      if (k === T.ANCHOR) drawSprite(g, ART.ch_anchor[0], x + 8, y + 8);
    } else if (k === T.CRACKED) {
      const w = level.cracked.find(o => o.c === cc && o.r === r);
      if (w && w.broken) continue;
      if (ch === 'Y') {
        wallTile(cc, r);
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
    for (const s of level.slagTops) g.drawImage(frames[wrapIndex(t * 3 + s.c, frames.length)], s.c * TILE, s.r * TILE);
  }
  // MV-04: the Works' art draws its own crumbling blocks and arena gates (js/works/art/actors.js).
  const prop = world.works ? drawLookProp : null;
  for (const cr of level.crumbles.values()) {
    if (prop && prop('crumble', g, world, cr, t)) continue;
    if (cr.state === 'gone') continue;
    const f = cr.state === 'idle' ? 0 : cr.t > CRUMBLE.delay / 2 ? 1 : 2;
    const shake = cr.state === 'cracking' ? Math.round(Math.sin(t * 60) * 0.8) : 0;
    g.drawImage(ART.ch_crumble[f], cr.c * TILE + shake, cr.r * TILE);
  }
  for (const gt of level.gates) {
    const open = level.gateOpenAt(gt.c, gt.r);
    if (prop && prop('gate', g, world, gt, t, { open })) continue;
    const x = gt.c * TILE, y = gt.r * TILE;
    if (open) {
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
    const lowPulse = run.hp === 1 && i === 0 && !flashesReduced() && blinkOn(world.t, 4);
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
  // Banner (room names, pickups, bells). M4: forged frame, zone emblem, and a larger zone card
  // the first time a zone is entered in this run. Uses only the banner's own timer.
  const b = run.banner;
  if (b) {
    const k = Math.max(0, Math.min(1, (b.max - b.t) * 4, b.t * 2.5));
    if (isZoneIntro(run, b)) drawZoneCard(screen, b, k, size);
    else drawBanner(screen, b, k, size);
  }
  // Fades: hazard flash, death and retry fade to black and back.
  const f = run.fade;
  if (f) {
    const a = f.t < f.mid ? f.t / f.mid : 1 - (f.t - f.mid) / (f.end - f.mid);
    ctx.fillStyle = f.kind === 'hazard' ? `rgba(40,0,10,${0.55 * a * FX.flashes})` : `rgba(5,3,8,${Math.min(1, a * 1.1)})`;
    ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
    // Death feedback (M4): an ember rim closes in during the existing freeze. No extra time.
    if (f.kind === 'death' && f.t < f.mid) drawDeathRim(screen, f.t / f.mid);
  }
  if (run.finished) drawResults(screen, world, run);
}

// Zone intro: the room-entry banner whose subtitle is a zone seen for the first time this run.
// Bookkeeping lives in render-side weak maps, never on the run (saves and replays are unaffected).
const zonesSeen = new WeakMap(), introBanners = new WeakSet(), checked = new WeakSet();
function isZoneIntro(run, b) {
  if (!checked.has(b)) {
    checked.add(b);
    const zone = ZONE_BY_NAME[b.sub];
    if (zone) {
      let seen = zonesSeen.get(run);
      if (!seen) zonesSeen.set(run, seen = new Set());
      if (!seen.has(zone)) { seen.add(zone); introBanners.add(b); }
    }
  }
  return introBanners.has(b);
}
// True while a zone card is on screen (the HUD hides world signs under it).
export function zoneCardShowing(world) {
  const run = world.chapter;
  return !!(run && run.banner && isZoneIntro(run, run.banner));
}
const ZONE_BY_NAME = {
  'The Gatehouse': 'gate', 'The Bellows Shafts': 'bellows', 'The Forge Halls': 'forge',
  'The Slag Works': 'slag', 'The Crucible Spire': 'spire', 'The Examiner': 'heart',
};

function drawBanner(screen, b, k, size) {
  const ctx = screen.ctx, S = screen.scale;
  // Below any hint or message panel on screen, so the two never touch.
  const cx = screen.offX + VIEW_W * S / 2, y = Math.max(screen.offY + 56 * S, messageBottom ? messageBottom + 12 * S : 0);
  ctx.globalAlpha = k;
  const big = Math.round(size * 1.4);
  setFont(ctx, big);
  const tw = ctx.measureText(b.title).width;
  setFont(ctx, size, 'normal');
  const sw = b.sub ? ctx.measureText(b.sub).width : 0;
  const em = ZONE_BY_NAME[b.sub] || b.sub === 'Secret' || b.title.startsWith('SECRET') ? emblemFor(b.title.startsWith('SECRET') ? 'Secret' : b.sub) : null;
  const ew = em ? 18 * S : 0;
  const w = Math.max(tw, sw) + ew + 20 * S, h = big + (b.sub ? size * 1.5 : 0) + 12 * S;
  const x = Math.round(cx - w / 2), top = Math.round(y - 6 * S);
  frame(ctx, S, x, top, w, h);
  if (em) emblem(ctx, S, em, x + 9 * S, top + Math.round((h - 16 * S) / 2));
  const tx = x + 10 * S + ew;
  setFont(ctx, big);
  shadowText(ctx, S, b.title, tx + (w - 20 * S - ew - tw) / 2, y, UI.gold);
  if (b.sub) {
    setFont(ctx, size, 'normal');
    shadowText(ctx, S, b.sub, tx + (w - 20 * S - ew - sw) / 2, y + big + 3 * S, UI.ink);
  }
  ctx.globalAlpha = 1;
  setFont(ctx, size);
}

function drawZoneCard(screen, b, k, size) {
  const ctx = screen.ctx, S = screen.scale;
  const z = ZONES[ZONE_BY_NAME[b.sub]];
  const cx = screen.offX + VIEW_W * S / 2, top = screen.offY + 30 * S;
  ctx.globalAlpha = k;
  const big = Math.round(size * 1.8);
  setFont(ctx, big);
  const zt = b.sub.toUpperCase(), zw = ctx.measureText(zt).width;
  setFont(ctx, size, 'normal');
  const mw = ctx.measureText(z.motto).width;
  setFont(ctx, size);
  const rw = ctx.measureText(b.title).width;
  const w = Math.max(zw, mw, rw) + 28 * S, h = 44 * S + big + size * 2.6 + 20 * S;
  const x = Math.round(cx - w / 2);
  frame(ctx, S, x, top, w, h);
  emblem(ctx, S, z.emblem, Math.round(cx - 16 * S), top + 8 * S, 2);
  let y = top + 44 * S;
  setFont(ctx, big);
  shadowText(ctx, S, zt, cx - zw / 2, y, UI.gold);
  y += big + 2 * S;
  setFont(ctx, size, 'normal');
  shadowText(ctx, S, z.motto, cx - mw / 2, y, UI.ink);
  y += size * 1.4;
  divider(ctx, S, cx, y);
  y += 8 * S;
  setFont(ctx, size);
  shadowText(ctx, S, b.title, cx - rw / 2, y, UI.ink);
  ctx.globalAlpha = 1;
}

function drawDeathRim(screen, p) {
  const ctx = screen.ctx, S = screen.scale, W = VIEW_W * S, H = VIEW_H * S;
  const x = screen.offX, y = screen.offY;
  // Gradient-less contexts (the Node test harness's stub ctx) hand back undefined:
  // skip the rim there, like drawVignette does (R5-5).
  const g = ctx.createRadialGradient && ctx.createRadialGradient(x + W / 2, y + H / 2, Math.min(W, H) * (0.6 - 0.3 * p), x + W / 2, y + H / 2, Math.max(W, H) * 0.7);
  if (!g || !g.addColorStop) return;
  g.addColorStop(0, 'rgba(120,20,10,0)');
  g.addColorStop(1, `rgba(150,30,12,${(0.5 * (1 - p * 0.5) * FX.flashes).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, W, H);
}

// Completion screen. Every number shown comes from run.finished / run.records; nothing is invented.
function drawResults(screen, world, run) {
  const ctx = screen.ctx, S = screen.scale, size = fontSize(screen), F = run.finished;
  const a = Math.min(1, F.t / 0.8);
  ctx.fillStyle = `rgba(5,3,8,${0.85 * a})`;
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  if (F.t < 0.5) return;
  const cx = screen.offX + VIEW_W * S / 2;
  const rec = run.records, hasRec = rec && rec.bestTime !== null;
  const rows = [
    ['Time', fmtTime(F.time)],
    ['Deaths', String(F.deaths)],
    ['Hits taken', String(F.hits)],
    ['Relics', `${F.relics} of 3`],
    ['Weapons', `${F.owned} of 5`],
  ];
  // A record this run set (records are updated before this screen; dev runs never set them).
  const counted = !run.dev && !run.flags.has('dev');
  const newTime = hasRec && counted && rec.bestTime === F.time, newDeaths = hasRec && counted && rec.bestDeaths === F.deaths && rec.completions === 1;
  if (hasRec) rows.push(['Best time', fmtTime(rec.bestTime), newTime], ['Fewest deaths', String(rec.bestDeaths), newDeaths]);
  const lh = Math.round(size * 1.5), big = Math.round(size * 2);
  const w = 200 * S, h = 30 * S + big + size * 2 + rows.length * lh + 30 * S;
  const x = Math.round(cx - w / 2), top = Math.round(screen.offY + (VIEW_H * S - h) / 2);
  ctx.globalAlpha = Math.min(1, (F.t - 0.5) / 0.5);
  frame(ctx, S, x, top, w, h);
  emblem(ctx, S, 'ui_zone_heart', Math.round(cx - 8 * S), top + 8 * S);
  let y = top + 28 * S;
  setFont(ctx, big);
  let t = 'THE FIRST TRIAL';
  shadowText(ctx, S, t, cx - ctx.measureText(t).width / 2, y, UI.gold);
  y += big + 2 * S;
  setFont(ctx, Math.round(size * 1.2));
  t = 'PASSED';
  shadowText(ctx, S, t, cx - ctx.measureText(t).width / 2, y, UI.ember);
  y += size * 1.6;
  divider(ctx, S, cx, y);
  y += 10 * S;
  for (const [label, value, isNew] of rows) {
    const recRow = label.startsWith('Best') || label.startsWith('Fewest');
    setFont(ctx, size, 'normal');
    shadowText(ctx, S, label, x + 22 * S, y, recRow && !isNew ? UI.dim : UI.ink);
    if (isNew) {
      // A new record gets a filled tag, so it is the first thing the eye lands on.
      const lw = ctx.measureText(label).width, fs = Math.round(size * 0.8);
      setFont(ctx, fs);
      const tw = ctx.measureText('NEW').width, tx = x + 28 * S + lw, ty = y - Math.round(size * 0.05);
      ctx.fillStyle = UI.ember;
      ctx.fillRect(tx - 3 * S, ty - S, tw + 6 * S, fs + 3 * S);
      ctx.fillStyle = '#1a0c08';
      ctx.fillText('NEW', tx, ty + Math.round(fs * 0.05));
    }
    setFont(ctx, size);
    shadowText(ctx, S, value, x + w - 22 * S - ctx.measureText(value).width, y, recRow && !isNew ? UI.dim : UI.gold);
    y += lh;
  }
  if (F.t > 1.2) {
    y += 6 * S;
    setFont(ctx, size);
    t = 'Press ENTER / A to return to the title';
    shadowText(ctx, S, t, cx - ctx.measureText(t).width / 2, y, UI.ember);
  }
  ctx.globalAlpha = 1;
}

export { fmtTime };
