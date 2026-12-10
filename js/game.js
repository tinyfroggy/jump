'use strict';
// Jump — weapon-movement platformer prototype.
// Vanilla canvas, fixed-timestep physics, pixel art from window.SPRITES (js/sprites.js).

// ---------------------------------------------------------------------------
// Constants & tuning
// ---------------------------------------------------------------------------
const VIEW_W = 384, VIEW_H = 216, TILE = 16;
const COLS = 48, ROWS = 27;
const STEP = 1 / 120;

const MOVE = {
  maxRun: 110,
  accelGround: 1400, accelAir: 900,
  frictionGround: 1600, frictionAir: 450,
  overspeedGround: 700, overspeedAir: 90, // decel when faster than maxRun (keeps weapon momentum)
  gravity: 900, maxFall: 430,
  jumpV: 290, jumpCut: 0.45, apexBand: 40, apexGravity: 0.6,
  coyote: 0.1, buffer: 0.12,
  wallSlide: 70, wallJumpVX: 170, wallJumpVY: 275, wallLock: 0.14,
};

const WEAPONS = [
  { id: 'rpg',    name: 'RPG',    sprite: 'weapon_rpg',    icon: 'icon_rpg',    cooldown: 0.7 },
  { id: 'hook',   name: 'HOOK',   sprite: 'weapon_hook',   icon: 'icon_hook',   cooldown: 0.25 },
  { id: 'pistol', name: 'PISTOL', sprite: 'weapon_pistol', icon: 'icon_pistol', cooldown: 0.22 },
];

const RPG = { speed: 300, radius: 52, minPush: 230, maxPush: 560, upBias: 110, enemyPush: 420 };
const HOOK = { speed: 700, range: 300, pullPlayer: 430, pullEnemy: 380, retract: 900, maxPullTime: 1.2 };
const PISTOL = { speed: 720, recoil: 300, perpKeep: 0.25, dashTime: 0.16, dashGravity: 0.12, airShots: 3 };

// ---------------------------------------------------------------------------
// Art: bake window.SPRITES into canvases, with placeholder fallbacks
// ---------------------------------------------------------------------------
// key: [w, h, frames, fallbackColor]
const ART_DEFAULTS = {
  player_idle: [12, 16, 2, '#5fb0ff'], player_run: [12, 16, 4, '#5fb0ff'],
  player_jump: [12, 16, 1, '#5fb0ff'], player_fall: [12, 16, 1, '#5fb0ff'],
  player_wall: [12, 16, 1, '#5fb0ff'],
  enemy_idle: [12, 14, 2, '#d0503c'], enemy_hurt: [12, 14, 1, '#ffffff'],
  weapon_rpg: [14, 6, 1, '#8a6a3a'], weapon_hook: [12, 6, 1, '#9aa4b0'], weapon_pistol: [9, 5, 1, '#6a6a7a'],
  proj_rocket: [7, 3, 1, '#ffb347'], proj_hook: [5, 5, 1, '#c8d0dc'], proj_bullet: [3, 1, 1, '#fff2a0'],
  tile_wall: [16, 16, 1, '#5a5068'], tile_bg: [16, 16, 1, '#1c1726'],
  fx_explosion: [24, 24, 5, '#ff8a3c'], fx_dust: [6, 4, 3, '#c8bca8'], fx_muzzle: [5, 5, 2, '#fff2a0'],
  icon_rpg: [12, 12, 1, '#8a6a3a'], icon_hook: [12, 12, 1, '#9aa4b0'], icon_pistol: [12, 12, 1, '#6a6a7a'],
};
const ART = {};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rowsToCanvas(rows, palette) {
  const h = rows.length, w = rows[0].length;
  const c = makeCanvas(w, h), g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const col = palette[rows[y][x]];
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  }
  return c;
}

function placeholder(key, w, h, color) {
  const c = makeCanvas(w, h), g = c.getContext('2d');
  if (key.startsWith('tile_')) {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 7, w, 1); g.fillRect(0, 15, w, 1); g.fillRect(7, 0, 1, 7); g.fillRect(15, 8, 1, 7);
    if (key === 'tile_wall') { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 0, w, 1); }
  } else if (key.startsWith('fx_') || key.startsWith('proj_')) {
    g.fillStyle = color; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = '#1a1423'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(1, 1, w - 2, h - 2);
  }
  return c;
}

function bakeArt() {
  const src = window.SPRITES || {};
  let missing = [];
  for (const [key, [w, h, n, color]] of Object.entries(ART_DEFAULTS)) {
    const def = src[key];
    let frames = null;
    try {
      if (def && def.frames && def.frames.length) frames = def.frames.map(rows => rowsToCanvas(rows, def.palette));
    } catch (e) { console.warn('bad sprite', key, e); frames = null; }
    if (!frames) { missing.push(key); frames = Array.from({ length: n }, () => placeholder(key, w, h, color)); }
    ART[key] = frames;
  }
  if (missing.length) console.info('Using placeholders for:', missing.join(', '));
}

function frameOf(key, t, fps) {
  const frames = ART[key];
  return frames[Math.floor(t * fps) % frames.length];
}

// ---------------------------------------------------------------------------
// Level
// ---------------------------------------------------------------------------
const solid = new Uint8Array(COLS * ROWS);
function fillRect(c0, r0, c1, r1) {
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) solid[r * COLS + c] = 1;
}
function buildLevel() {
  fillRect(0, 0, COLS - 1, 0);            // ceiling
  fillRect(0, 0, 0, ROWS - 1);            // left wall
  fillRect(COLS - 1, 0, COLS - 1, ROWS - 1); // right wall
  fillRect(0, ROWS - 2, COLS - 1, ROWS - 1); // floor (2 thick)
  fillRect(6, 20, 11, 20);    // low platform
  fillRect(14, 16, 18, 16);   // mid platform
  fillRect(8, 6, 15, 6);      // high ceiling slab (hook target)
  fillRect(23, 11, 24, 24);   // tall pillar (hook / wall-jump)
  fillRect(31, 9, COLS - 2, 9); // high ledge on the right
  fillRect(36, 18, 38, 19);   // floating block
  fillRect(42, 21, 45, 24);   // step
}
function isSolidTile(c, r) {
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
  return solid[r * COLS + c] === 1;
}
function isSolidAt(px, py) { return isSolidTile(Math.floor(px / TILE), Math.floor(py / TILE)); }
function rectHitsSolid(x, y, w, h) {
  const c0 = Math.floor(x / TILE), c1 = Math.floor((x + w - 0.001) / TILE);
  const r0 = Math.floor(y / TILE), r1 = Math.floor((y + h - 0.001) / TILE);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (isSolidTile(c, r)) return true;
  return false;
}
// First solid point along a segment (1px steps), or null.
function raycast(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(len));
  for (let i = 0; i <= n; i++) {
    const x = x0 + dx * i / n, y = y0 + dy * i / n;
    if (isSolidAt(x, y)) return { x, y };
  }
  return null;
}

let levelCanvas = null;
function renderLevel() {
  levelCanvas = makeCanvas(COLS * TILE, ROWS * TILE);
  const g = levelCanvas.getContext('2d');
  const wall = ART.tile_wall[0], bg = ART.tile_bg[0];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      g.drawImage(isSolidTile(c, r) ? wall : bg, c * TILE, r * TILE);
      // soft shadow under solid tiles onto background
      if (!isSolidTile(c, r) && isSolidTile(c, r - 1)) {
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(c * TILE, r * TILE, TILE, 3);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const keys = new Set(), pressed = new Set();
const mouse = { sx: 0, sy: 0, down: false, clicked: false, rclicked: false };
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');

addEventListener('keydown', e => {
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.down = false; });
canvas.addEventListener('mousemove', e => { mouse.sx = e.clientX; mouse.sy = e.clientY; });
canvas.addEventListener('mousedown', e => {
  audio.unlock();
  if (e.button === 0) { mouse.down = true; mouse.clicked = true; }
  if (e.button === 2) mouse.rclicked = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); switchWeapon(game.weapon + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });

const held = (...codes) => codes.some(c => keys.has(c));
const tapped = (...codes) => codes.some(c => pressed.has(c));

// ---------------------------------------------------------------------------
// Tiny synth SFX
// ---------------------------------------------------------------------------
const audio = {
  ac: null,
  unlock() { if (!this.ac) { try { this.ac = new AudioContext(); } catch (e) { /* no audio */ } } },
  tone(freq, dur, type = 'square', vol = 0.08, slide = 0) {
    const ac = this.ac; if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  },
  noise(dur, vol = 0.2, lp = 1200) {
    const ac = this.ac; if (!ac) return;
    const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = lp; g.gain.value = vol;
    s.connect(f).connect(g).connect(ac.destination); s.start();
  },
};

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------
const game = {
  t: 0, weapon: 0, cooldown: 0, shake: 0,
  cam: { x: 0, y: 0 },
  projectiles: [], fx: [], particles: [], enemies: [],
  hook: null, showHelp: true,
};

const player = {
  x: 0, y: 0, w: 8, h: 14, vx: 0, vy: 0,
  grounded: false, wasGrounded: false, touchL: false, touchR: false,
  coyoteT: 0, bufferT: 0, wallLockT: 0, dashT: 0, jumping: false,
  state: 'normal', // normal | hookPull | cling
  pullT: 0, blockedFrames: 0, clingSide: 0,
  airShots: PISTOL.airShots, facing: 1, animT: 0, aim: { x: 1, y: 0 },
};
const SPAWN = { x: 4 * TILE, y: 23 * TILE };

function resetPlayer() {
  Object.assign(player, { x: SPAWN.x, y: SPAWN.y + TILE - player.h, vx: 0, vy: 0, state: 'normal', dashT: 0 });
  game.hook = null;
}

function makeEnemy(cx, bottomY) {
  const e = { w: 10, h: 13, vx: 0, vy: 0, dir: -1, hp: 3, hurtT: 0, stunT: 0, grabbed: false,
    dead: false, respawnT: 0, animT: Math.random(), grounded: false, hitX: 0, hitY: 0 };
  e.spawnX = cx - e.w / 2; e.spawnY = bottomY - e.h;
  e.x = e.spawnX; e.y = e.spawnY;
  return e;
}

function center(b) { return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
function approach(v, target, amt) { return v < target ? Math.min(v + amt, target) : Math.max(v - amt, target); }
function norm(x, y) { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l, len: Math.hypot(x, y) }; }

// Axis-separated AABB vs tiles.
function moveBody(b, dt) {
  b.hitX = 0; b.hitY = 0;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > 900) { b.vx *= 900 / sp; b.vy *= 900 / sp; }
  const dx = b.vx * dt;
  b.x += dx;
  if (dx !== 0 && rectHitsSolid(b.x, b.y, b.w, b.h)) {
    if (dx > 0) b.x = Math.floor((b.x + b.w) / TILE) * TILE - b.w;
    else b.x = (Math.floor(b.x / TILE) + 1) * TILE;
    b.hitX = Math.sign(dx); b.vx = 0;
  }
  const dy = b.vy * dt;
  b.y += dy;
  if (dy !== 0 && rectHitsSolid(b.x, b.y, b.w, b.h)) {
    if (dy > 0) b.y = Math.floor((b.y + b.h) / TILE) * TILE - b.h;
    else b.y = (Math.floor(b.y / TILE) + 1) * TILE;
    b.hitY = Math.sign(dy); b.vy = 0;
  }
  b.grounded = b.vy >= 0 && rectHitsSolid(b.x, b.y + 0.5, b.w, b.h);
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------
function weaponPivot() { return { x: player.x + player.w / 2, y: player.y + 6 }; }
function muzzlePos() {
  const p = weaponPivot(), w = ART[WEAPONS[game.weapon].sprite][0].width;
  return { x: p.x + player.aim.x * (w - 1), y: p.y + player.aim.y * (w - 1) };
}

function wallJump(side) { // side: wall is on -1 (left) or +1 (right)
  player.vx = -side * MOVE.wallJumpVX;
  player.vy = -MOVE.wallJumpVY;
  player.wallLockT = MOVE.wallLock;
  player.jumping = false; player.state = 'normal'; player.bufferT = 0; // fixed-height kick-off
  spawnFx('fx_dust', player.x + (side > 0 ? player.w : 0), player.y + player.h - 4, side > 0);
  audio.tone(520, 0.08, 'square', 0.05, 300);
}

function updatePlayer(dt) {
  const p = player;
  const ix = (held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0);
  const jumpHeld = held('Space', 'KeyW', 'ArrowUp');
  if (tapped('Space', 'KeyW', 'ArrowUp')) p.bufferT = MOVE.buffer;
  p.bufferT -= dt; p.wallLockT -= dt; p.dashT -= dt;

  p.touchL = rectHitsSolid(p.x - 1, p.y + 2, p.w, p.h - 4);
  p.touchR = rectHitsSolid(p.x + 1, p.y + 2, p.w, p.h - 4);

  // --- grappling pull ---
  if (p.state === 'hookPull') {
    const h = game.hook, c = center(p);
    const d = norm(h.x - c.x, h.y - c.y);
    p.pullT += dt;
    if (p.bufferT > 0) { // jump out of a pull keeps momentum (slingshot)
      p.state = 'normal'; game.hook = null; p.vy = Math.min(p.vy, -MOVE.jumpV * 0.8); p.bufferT = 0;
    } else if (d.len < 8 || p.blockedFrames >= 2 || p.pullT > HOOK.maxPullTime) {
      startCling();
    } else {
      p.vx = d.x * HOOK.pullPlayer; p.vy = d.y * HOOK.pullPlayer;
      const ox = p.x, oy = p.y;
      moveBody(p, dt);
      p.blockedFrames = Math.hypot(p.x - ox, p.y - oy) < HOOK.pullPlayer * dt * 0.3 ? p.blockedFrames + 1 : 0;
      return;
    }
  }

  // --- clinging to a wall/ceiling after a hook ---
  if (p.state === 'cling') {
    p.vx = 0; p.vy = 0; p.airShots = PISTOL.airShots;
    if (p.bufferT > 0) {
      if (p.touchL || p.touchR) wallJump(p.touchL ? -1 : 1);
      else { p.state = 'normal'; p.vy = -MOVE.jumpV * 0.5; p.bufferT = 0; }
    } else if (tapped('KeyS', 'ArrowDown')) {
      p.state = 'normal';
    } else {
      return;
    }
  }

  // --- normal platforming ---
  const lockedIx = p.wallLockT > 0 ? 0 : ix;
  const accel = p.grounded ? MOVE.accelGround : MOVE.accelAir;
  if (lockedIx !== 0) {
    if (Math.sign(p.vx) !== lockedIx || Math.abs(p.vx) < MOVE.maxRun) {
      const before = p.vx;
      p.vx += lockedIx * accel * dt;
      if (Math.abs(before) <= MOVE.maxRun && Math.abs(p.vx) > MOVE.maxRun && Math.sign(p.vx) === lockedIx) p.vx = lockedIx * MOVE.maxRun;
    } else {
      p.vx = approach(p.vx, lockedIx * MOVE.maxRun, (p.grounded ? MOVE.overspeedGround : MOVE.overspeedAir) * dt);
    }
  } else if (p.wallLockT <= 0) {
    const over = Math.abs(p.vx) > MOVE.maxRun;
    const f = p.grounded ? (over ? MOVE.overspeedGround : MOVE.frictionGround) : (over ? MOVE.overspeedAir : MOVE.frictionAir);
    p.vx = approach(p.vx, 0, f * dt);
  }

  // gravity
  let g = MOVE.gravity;
  if (p.dashT > 0) g *= PISTOL.dashGravity;
  else if (jumpHeld && Math.abs(p.vy) < MOVE.apexBand && p.jumping) g *= MOVE.apexGravity;
  p.vy += g * dt;
  const sliding = !p.grounded && p.vy > 0 && ((p.touchL && ix < 0) || (p.touchR && ix > 0));
  p.vy = Math.min(p.vy, sliding ? MOVE.wallSlide : MOVE.maxFall);

  // variable jump height
  if (!jumpHeld && p.jumping && p.vy < 0) { p.vy *= MOVE.jumpCut; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;

  // jumps
  if (p.grounded) p.coyoteT = MOVE.coyote; else p.coyoteT -= dt;
  if (p.bufferT > 0) {
    if (p.coyoteT > 0) {
      p.vy = -MOVE.jumpV; p.jumping = true; p.bufferT = 0; p.coyoteT = 0;
      spawnFx('fx_dust', p.x + p.w / 2 - 3, p.y + p.h - 4);
      audio.tone(380, 0.08, 'square', 0.05, 250);
    } else if (!p.grounded && (p.touchL || p.touchR)) {
      wallJump(p.touchL ? -1 : 1);
    }
  }

  p.wasGrounded = p.grounded;
  const fallSpeed = p.vy;
  moveBody(p, dt);
  if (p.grounded) p.airShots = PISTOL.airShots;
  if (p.grounded && !p.wasGrounded && fallSpeed > 200) {
    spawnFx('fx_dust', p.x - 3, p.y + p.h - 4); spawnFx('fx_dust', p.x + p.w - 3, p.y + p.h - 4, true);
    if (fallSpeed > 380) game.shake = Math.max(game.shake, 2);
  }
  if (p.y > ROWS * TILE + 64) resetPlayer();
}

function startCling() {
  const p = player, h = game.hook;
  // Slide the last few pixels toward the anchor so we're actually touching the surface.
  if (h) {
    const c = center(p), d = norm(h.x - c.x, h.y - c.y);
    for (let i = 0; i < 12 && !rectHitsSolid(p.x + d.x, p.y + d.y, p.w, p.h); i++) { p.x += d.x; p.y += d.y; }
    if (!rectHitsSolid(p.x + Math.sign(d.x), p.y, p.w, p.h) && Math.abs(d.x) > 0.3) {
      for (let i = 0; i < 4 && !rectHitsSolid(p.x + Math.sign(d.x), p.y, p.w, p.h); i++) p.x += Math.sign(d.x);
    }
  }
  game.hook = null;
  p.blockedFrames = 0;
  if (rectHitsSolid(p.x, p.y + 0.5, p.w, p.h)) { p.state = 'normal'; p.vx = 0; p.vy = 0; return; } // pulled onto floor
  p.state = 'cling'; p.vx = 0; p.vy = 0;
  p.clingSide = rectHitsSolid(p.x - 1, p.y, p.w, p.h) ? -1 : rectHitsSolid(p.x + 1, p.y, p.w, p.h) ? 1 : 0;
  audio.tone(200, 0.06, 'triangle', 0.08);
}

// ---------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------
function switchWeapon(i) {
  const n = WEAPONS.length;
  const next = ((i % n) + n) % n;
  if (next !== game.weapon) { game.weapon = next; audio.tone(900, 0.04, 'square', 0.03); }
}

function fire() {
  const w = WEAPONS[game.weapon];
  if (w.id === 'hook' && game.hook) { releaseHook(); return; }
  if (game.cooldown > 0) return;
  const pv = weaponPivot(), m = muzzlePos(), a = player.aim;
  // If the muzzle is inside a wall (point-blank shot), the shot happens at the wall surface.
  const block = raycast(pv.x, pv.y, m.x, m.y);
  const ox = block ? block.x - a.x : m.x, oy = block ? block.y - a.y : m.y;
  const ang = Math.atan2(a.y, a.x);

  if (w.id === 'rpg') {
    game.cooldown = w.cooldown;
    spawnFx('fx_muzzle', ox, oy, false, ang);
    audio.noise(0.15, 0.12, 2500);
    if (block) explode(block.x, block.y);
    else game.projectiles.push({ type: 'rocket', x: ox, y: oy, vx: a.x * RPG.speed, vy: a.y * RPG.speed, life: 2.5, ang });
  } else if (w.id === 'hook') {
    game.cooldown = w.cooldown;
    audio.tone(300, 0.1, 'sawtooth', 0.05, 400);
    game.hook = { state: 'fly', x: ox, y: oy, vx: a.x * HOOK.speed, vy: a.y * HOOK.speed, ang, target: null };
    if (block) latchHook(block.x - a.x, block.y - a.y);
  } else if (w.id === 'pistol') {
    game.cooldown = w.cooldown;
    spawnFx('fx_muzzle', ox, oy, false, ang);
    audio.tone(1400, 0.07, 'square', 0.05, -900);
    game.projectiles.push({ type: 'bullet', x: ox, y: oy, vx: a.x * PISTOL.speed, vy: a.y * PISTOL.speed, life: 0.6, ang });
    pistolRecoil();
  }
}

function pistolRecoil() {
  const p = player;
  if (!p.grounded && p.state !== 'cling') {
    if (p.airShots <= 0) return; // out of air recoil — bullet still fires
    p.airShots--;
  }
  const r = { x: -p.aim.x, y: -p.aim.y };
  // Drive velocity along the recoil direction and bleed off the rest => a straight push.
  let along = p.vx * r.x + p.vy * r.y;
  if (along < PISTOL.recoil) { p.vx += r.x * (PISTOL.recoil - along); p.vy += r.y * (PISTOL.recoil - along); }
  along = p.vx * r.x + p.vy * r.y;
  const px = p.vx - r.x * along, py = p.vy - r.y * along;
  p.vx = r.x * along + px * PISTOL.perpKeep;
  p.vy = r.y * along + py * PISTOL.perpKeep;
  p.dashT = PISTOL.dashTime;
  p.jumping = false; p.wallLockT = 0.08;
  if (p.state !== 'normal') { p.state = 'normal'; game.hook = null; }
  for (let i = 0; i < 5; i++) particle(p.x + p.w / 2, p.y + p.h / 2, r.x * -40 + rand(-30, 30), r.y * -40 + rand(-30, 30), 0.25, '#c8bca8', 0);
}

function explode(x, y) {
  spawnFx('fx_explosion', x - 12, y - 12, Math.random() < 0.5);
  game.shake = Math.max(game.shake, 6);
  audio.noise(0.5, 0.35, 700); audio.tone(90, 0.35, 'sine', 0.2, -50);
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, s = rand(40, 160);
    particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.3, 0.7), pick(['#ffd25a', '#ff8a3c', '#e0463c', '#6b5f74']), 300);
  }

  // Rocket jump: push the player away from the blast.
  const p = player, c = center(p);
  const d = norm(c.x - x, c.y - y);
  if (d.len < RPG.radius) {
    const t = 1 - d.len / RPG.radius;
    const s = RPG.minPush + (RPG.maxPush - RPG.minPush) * t;
    const dir = d.len < 3 ? { x: 0, y: -1 } : d;
    let ix = dir.x * s, iy = dir.y * s - RPG.upBias * t;
    if (iy < 0 && p.vy > 0) p.vy = 0; // cancel falling so the launch is consistent
    if (Math.sign(ix) !== Math.sign(p.vx)) p.vx *= 0.3;
    p.vx += ix; p.vy += iy;
    p.jumping = false; p.coyoteT = 0; p.grounded = false; p.wallLockT = 0.12;
    if (p.state !== 'normal') { p.state = 'normal'; game.hook = null; }
  }
  for (const e of game.enemies) {
    if (e.dead) continue;
    const ec = center(e), ed = norm(ec.x - x, ec.y - y);
    if (ed.len < RPG.radius * 1.2) {
      const t = 1 - ed.len / (RPG.radius * 1.2);
      e.vx += ed.x * RPG.enemyPush * t; e.vy += ed.y * RPG.enemyPush * t - 120 * t;
      damage(e, 2);
    }
  }
}

function latchHook(x, y) {
  const h = game.hook;
  h.state = 'latched'; h.x = x; h.y = y;
  player.state = 'hookPull'; player.pullT = 0; player.blockedFrames = 0;
  player.jumping = false; player.dashT = 0;
  audio.tone(160, 0.08, 'square', 0.08);
  for (let i = 0; i < 6; i++) particle(x, y, rand(-50, 50), rand(-50, 50), 0.25, '#c8d0dc', 200);
}

function releaseHook() {
  if (!game.hook) return;
  if (player.state === 'hookPull') player.state = 'normal';
  if (game.hook.target) game.hook.target.grabbed = false;
  game.hook.state = 'retract'; game.hook.target = null;
}

function updateHook(dt) {
  const h = game.hook; if (!h) return;
  const pv = weaponPivot();
  if (h.state === 'fly') {
    const dist = Math.hypot(h.vx, h.vy) * dt, n = Math.ceil(dist / 2);
    for (let i = 0; i < n; i++) {
      const nx = h.x + h.vx * dt / n, ny = h.y + h.vy * dt / n;
      if (isSolidAt(nx, ny)) { latchHook(h.x, h.y); return; }
      h.x = nx; h.y = ny;
      for (const e of game.enemies) {
        if (!e.dead && h.x >= e.x - 2 && h.x <= e.x + e.w + 2 && h.y >= e.y - 2 && h.y <= e.y + e.h + 2) {
          h.state = 'grab'; h.target = e; e.grabbed = true; e.hurtT = 0.15;
          audio.tone(220, 0.1, 'square', 0.08, -80);
          return;
        }
      }
    }
    if (Math.hypot(h.x - pv.x, h.y - pv.y) > HOOK.range) h.state = 'retract';
  } else if (h.state === 'retract') {
    const d = norm(pv.x - h.x, pv.y - h.y);
    if (d.len < 10) { game.hook = null; return; }
    h.x += d.x * HOOK.retract * dt; h.y += d.y * HOOK.retract * dt;
    h.ang = Math.atan2(-d.y, -d.x);
  } else if (h.state === 'grab') {
    // Reel the enemy in toward the player.
    const e = h.target, ec = center(e), c = center(player);
    const d = norm(c.x - ec.x, c.y - ec.y);
    if (d.len < 18 || e.dead) {
      e.grabbed = false; e.stunT = 0.6; e.vx = d.x * 60; e.vy = -60;
      game.hook = null; return;
    }
    e.vx = d.x * HOOK.pullEnemy; e.vy = d.y * HOOK.pullEnemy;
    h.x = ec.x; h.y = ec.y; h.ang = Math.atan2(-d.y, -d.x);
  }
}

function updateProjectiles(dt) {
  for (const pr of game.projectiles) {
    pr.life -= dt;
    if (pr.life <= 0) { pr.dead = true; if (pr.type === 'rocket') explode(pr.x, pr.y); continue; }
    const n = Math.ceil(Math.hypot(pr.vx, pr.vy) * dt / 2);
    for (let i = 0; i < n && !pr.dead; i++) {
      const nx = pr.x + pr.vx * dt / n, ny = pr.y + pr.vy * dt / n;
      if (isSolidAt(nx, ny)) {
        pr.dead = true;
        if (pr.type === 'rocket') explode(pr.x, pr.y);
        else for (let k = 0; k < 4; k++) particle(pr.x, pr.y, -pr.vx * 0.1 + rand(-40, 40), -pr.vy * 0.1 + rand(-40, 40), 0.2, '#fff2a0', 200);
        break;
      }
      pr.x = nx; pr.y = ny;
      for (const e of game.enemies) {
        if (e.dead || pr.x < e.x || pr.x > e.x + e.w || pr.y < e.y || pr.y > e.y + e.h) continue;
        pr.dead = true;
        if (pr.type === 'rocket') explode(pr.x, pr.y);
        else { const d = norm(pr.vx, pr.vy); e.vx += d.x * 140; e.vy += d.y * 140 - 40; damage(e, 1); }
        break;
      }
    }
    if (pr.type === 'rocket' && Math.random() < 0.6) particle(pr.x - pr.vx * 0.02, pr.y - pr.vy * 0.02, rand(-10, 10), rand(-20, 0), 0.4, pick(['#6b5f74', '#8a7f94', '#ffb347']), -20);
  }
  game.projectiles = game.projectiles.filter(p => !p.dead);
}

// ---------------------------------------------------------------------------
// Enemies
// ---------------------------------------------------------------------------
function damage(e, n) {
  e.hp -= n; e.hurtT = 0.2; e.stunT = Math.max(e.stunT, 0.3);
  audio.tone(180, 0.08, 'square', 0.06, -100);
  if (e.hp <= 0) {
    e.dead = true; e.respawnT = 2.5; e.grabbed = false;
    if (game.hook && game.hook.target === e) game.hook = null;
    const c = center(e);
    for (let i = 0; i < 14; i++) particle(c.x, c.y, rand(-120, 120), rand(-160, 20), rand(0.4, 0.8), pick(['#d0503c', '#7a2e3a', '#f2c49b']), 500);
  }
}

function updateEnemy(e, dt) {
  e.animT += dt; e.hurtT -= dt; e.stunT -= dt;
  if (e.dead) {
    e.respawnT -= dt;
    if (e.respawnT <= 0) Object.assign(e, { dead: false, hp: 3, x: e.spawnX, y: e.spawnY, vx: 0, vy: 0, stunT: 0 });
    return;
  }
  if (e.grabbed) { moveBody(e, dt); return; }
  e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall);
  if (e.stunT > 0 || !e.grounded) {
    e.vx = approach(e.vx, 0, (e.grounded ? 500 : 60) * dt);
  } else {
    e.vx = approach(e.vx, e.dir * 25, 400 * dt);
    const aheadX = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
    if (!isSolidAt(aheadX, e.y + e.h + 2) || isSolidAt(aheadX, e.y + e.h / 2)) e.dir *= -1;
  }
  moveBody(e, dt);
  if (e.y > ROWS * TILE + 64) Object.assign(e, { x: e.spawnX, y: e.spawnY, vx: 0, vy: 0 });
}

// ---------------------------------------------------------------------------
// FX & particles
// ---------------------------------------------------------------------------
const FX_DUR = { fx_explosion: 0.45, fx_dust: 0.25, fx_muzzle: 0.08 };
function spawnFx(sprite, x, y, flip = false, ang = 0) { game.fx.push({ sprite, x, y, flip, ang, t: 0, dur: FX_DUR[sprite] }); }
function particle(x, y, vx, vy, life, color, grav = 0) { game.particles.push({ x, y, vx, vy, life, max: life, color, grav }); }
function rand(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

function updateFx(dt) {
  for (const f of game.fx) f.t += dt;
  game.fx = game.fx.filter(f => f.t < f.dur);
  for (const p of game.particles) { p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  game.particles = game.particles.filter(p => p.life > 0);
}

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------
let scale = 3, offX = 0, offY = 0;
const view = makeCanvas(VIEW_W, VIEW_H), vctx = view.getContext('2d');

function resize() {
  canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio;
  scale = Math.max(1, Math.floor(Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H)));
  offX = Math.floor((canvas.width - VIEW_W * scale) / 2); offY = Math.floor((canvas.height - VIEW_H * scale) / 2);
}
addEventListener('resize', resize);

function mouseWorld() {
  return {
    x: (mouse.sx * devicePixelRatio - offX) / scale + game.cam.x,
    y: (mouse.sy * devicePixelRatio - offY) / scale + game.cam.y,
  };
}

function step(dt) {
  game.t += dt;
  game.cooldown -= dt;

  // aim
  const mw = mouseWorld(), pv = weaponPivot();
  const a = norm(mw.x - pv.x, mw.y - pv.y);
  if (a.len > 1) player.aim = { x: a.x, y: a.y };
  if (player.state !== 'cling') player.facing = player.aim.x < 0 ? -1 : 1;

  // weapon switching
  if (tapped('Digit1')) switchWeapon(0);
  if (tapped('Digit2')) switchWeapon(1);
  if (tapped('Digit3')) switchWeapon(2);
  if (tapped('KeyQ')) switchWeapon(game.weapon - 1);
  if (tapped('KeyE')) switchWeapon(game.weapon + 1);
  if (tapped('KeyR')) resetPlayer();
  if (tapped('KeyH')) game.showHelp = !game.showHelp;

  if (mouse.clicked || tapped('KeyF', 'KeyJ')) fire();
  if (mouse.rclicked) releaseHook();
  mouse.clicked = false; mouse.rclicked = false;

  updatePlayer(dt);
  updateHook(dt);
  updateProjectiles(dt);
  for (const e of game.enemies) updateEnemy(e, dt);
  updateFx(dt);
  player.animT += dt;

  // camera
  const c = center(player);
  const tx = Math.max(0, Math.min(COLS * TILE - VIEW_W, c.x - VIEW_W / 2 + player.aim.x * 24));
  const ty = Math.max(0, Math.min(ROWS * TILE - VIEW_H, c.y - VIEW_H / 2 + player.aim.y * 16));
  game.cam.x += (tx - game.cam.x) * Math.min(1, dt * 8);
  game.cam.y += (ty - game.cam.y) * Math.min(1, dt * 8);
  game.shake = Math.max(0, game.shake - dt * 20);

  pressed.clear();
}

function drawSprite(g, img, x, y, flip = false, ang = 0, ox = img.width / 2, oy = img.height / 2) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (ang) g.rotate(ang);
  if (flip) g.scale(-1, 1);
  g.drawImage(img, -ox, -oy);
  g.restore();
}

function playerSprite() {
  const p = player;
  if (p.state === 'cling') return { img: ART.player_wall[0], flip: p.clingSide < 0 };
  const sliding = !p.grounded && p.vy > 0 && (p.touchL || p.touchR) && Math.abs(p.vx) < 1;
  if (sliding) return { img: ART.player_wall[0], flip: p.touchL };
  if (p.state === 'hookPull') return { img: ART.player_jump[0], flip: p.facing < 0 };
  if (!p.grounded) return { img: (p.vy < 0 ? ART.player_jump : ART.player_fall)[0], flip: p.facing < 0 };
  if (Math.abs(p.vx) > 10) return { img: frameOf('player_run', p.animT, 6 + Math.abs(p.vx) / 15), flip: p.facing < 0 };
  return { img: frameOf('player_idle', p.animT, 2.5), flip: p.facing < 0 };
}

function drawRope(g, x0, y0, x1, y1) {
  const d = norm(x1 - x0, y1 - y0);
  for (let i = 0; i < d.len; i += 2) {
    g.fillStyle = i % 4 === 0 ? '#c8d0dc' : '#7a8496';
    g.fillRect(Math.round(x0 + d.x * i), Math.round(y0 + d.y * i), 1, 1);
  }
}

function render() {
  const g = vctx;
  g.imageSmoothingEnabled = false;
  const sx = game.shake ? rand(-game.shake, game.shake) : 0, sy = game.shake ? rand(-game.shake, game.shake) : 0;
  const cx = Math.round(game.cam.x + sx), cy = Math.round(game.cam.y + sy);
  g.fillStyle = '#0d0a12'; g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.save();
  g.translate(-cx, -cy);
  g.drawImage(levelCanvas, 0, 0);

  // enemies
  for (const e of game.enemies) {
    if (e.dead) continue;
    const img = e.hurtT > 0 ? ART.enemy_hurt[0] : frameOf('enemy_idle', e.animT, 2);
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2, e.vx > 1 ? false : e.vx < -1 ? true : e.dir < 0);
  }

  // hook + rope
  const pv = weaponPivot();
  if (game.hook) {
    const h = game.hook;
    const m = muzzlePos();
    drawRope(g, m.x, m.y, h.x, h.y);
    drawSprite(g, ART.proj_hook[0], h.x, h.y, false, h.ang);
  }

  // projectiles
  for (const pr of game.projectiles) drawSprite(g, ART[pr.type === 'rocket' ? 'proj_rocket' : 'proj_bullet'][0], pr.x, pr.y, false, pr.ang);

  // player
  const ps = playerSprite();
  drawSprite(g, ps.img, player.x + player.w / 2, player.y + player.h - ps.img.height / 2, ps.flip);

  // held weapon (rotated around a left-middle grip; flipped vertically when aiming left)
  const wimg = ART[WEAPONS[game.weapon].sprite][0];
  g.save();
  g.translate(Math.round(pv.x), Math.round(pv.y));
  g.rotate(Math.atan2(player.aim.y, player.aim.x));
  if (player.aim.x < 0) g.scale(1, -1);
  const kick = game.cooldown > WEAPONS[game.weapon].cooldown - 0.06 ? -2 : 0;
  g.drawImage(wimg, kick - 1, -Math.floor(wimg.height / 2));
  g.restore();

  // fx
  for (const f of game.fx) {
    const frames = ART[f.sprite], img = frames[Math.min(frames.length - 1, Math.floor(f.t / f.dur * frames.length))];
    if (f.sprite === 'fx_muzzle') drawSprite(g, img, f.x, f.y, false, f.ang, 0, img.height / 2);
    else drawSprite(g, img, f.x + img.width / 2, f.y + img.height / 2, f.flip);
  }
  for (const p of game.particles) {
    g.globalAlpha = Math.min(1, p.life / p.max * 1.5);
    g.fillStyle = p.color; g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
  }
  g.globalAlpha = 1;

  // crosshair
  const mw = mouseWorld();
  const mx = Math.round(mw.x), my = Math.round(mw.y);
  g.fillStyle = '#fff2a0';
  g.fillRect(mx - 4, my, 3, 1); g.fillRect(mx + 2, my, 3, 1); g.fillRect(mx, my - 4, 1, 3); g.fillRect(mx, my + 2, 1, 3);
  g.restore();

  // blit
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(view, offX, offY, VIEW_W * scale, VIEW_H * scale);
  drawHud();
}

function drawHud() {
  const S = scale, x0 = offX + 6 * S, y0 = offY + 6 * S;
  ctx.imageSmoothingEnabled = false;
  const fs = Math.max(11, Math.round(3.6 * S));
  ctx.font = `bold ${fs}px ui-monospace, monospace`;
  ctx.textBaseline = 'top';
  WEAPONS.forEach((w, i) => {
    const bx = x0 + i * 20 * S, by = y0, active = i === game.weapon;
    ctx.fillStyle = active ? 'rgba(255,242,160,0.18)' : 'rgba(13,10,18,0.6)';
    ctx.fillRect(bx, by, 18 * S, 18 * S);
    ctx.strokeStyle = active ? '#fff2a0' : '#3a3046'; ctx.lineWidth = Math.max(1, S / 2);
    ctx.strokeRect(bx, by, 18 * S, 18 * S);
    ctx.drawImage(ART[w.icon][0], bx + 3 * S, by + 3 * S, 12 * S, 12 * S);
    ctx.fillStyle = active ? '#fff2a0' : '#8a7f94';
    ctx.fillText(String(i + 1), bx + S, by + S * 0.5);
    if (active && game.cooldown > 0) {
      ctx.fillStyle = '#fff2a0';
      ctx.fillRect(bx, by + 19 * S, 18 * S * (game.cooldown / w.cooldown), S);
    }
  });
  const w = WEAPONS[game.weapon];
  ctx.fillStyle = '#fff2a0';
  ctx.fillText(w.name, x0 + 62 * S, y0 + S);
  if (w.id === 'pistol') {
    for (let i = 0; i < PISTOL.airShots; i++) {
      ctx.fillStyle = i < player.airShots ? '#fff2a0' : '#3a3046';
      ctx.fillRect(x0 + 62 * S + i * 4 * S, y0 + 9 * S, 3 * S, 3 * S);
    }
  }
  if (game.showHelp) {
    const lines = [
      'A/D move · SPACE jump (hold = higher, wall-jump on walls)',
      'MOUSE aim · CLICK fire · 1/2/3, Q/E or wheel swap · R reset · H hide',
      'RPG: shoot the floor → rocket-jump   HOOK: wall = pull you, enemy = pull it, jump = let go',
      'PISTOL: recoil pushes you straight away from the shot (3 air shots, refill on landing)',
    ];
    const lh = fs * 1.35, by = offY + VIEW_H * S - lines.length * lh - 4 * S;
    ctx.fillStyle = 'rgba(13,10,18,0.65)';
    ctx.fillRect(offX, by - 2 * S, VIEW_W * S, lines.length * lh + 6 * S);
    ctx.fillStyle = '#c8bca8';
    lines.forEach((l, i) => ctx.fillText(l, offX + 6 * S, by + i * lh));
  }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
bakeArt();
buildLevel();
renderLevel();
resetPlayer();
game.enemies.push(makeEnemy(34 * TILE, 25 * TILE), makeEnemy(19 * TILE, 25 * TILE), makeEnemy(40 * TILE, 9 * TILE));
resize();
game.cam.x = Math.max(0, player.x - VIEW_W / 2); game.cam.y = ROWS * TILE - VIEW_H;

let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  while (acc >= STEP) { step(STEP); acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for console tweaking / automated checks.
window.JUMP = { game, player, MOVE, RPG, HOOK, PISTOL, step, fire, switchWeapon };
