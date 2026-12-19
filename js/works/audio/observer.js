// The Unending Works audio: the per-step observer. After every simulation step it compares what
// the run looks like now with the step before and turns the differences into Works events: the
// sounds the simulation never asked for by name (footsteps, landings, wall slides, an eye's
// telegraph, idles, crumbling floors, gates, doors, dialogue blips, map, respawn, save...).
//
// Read-only: it never writes to world, level, player, enemies or the run, and never touches
// Math.random (its variation comes from its own seeded generator, ./rng.js). It keeps its own
// memory in plain objects and WeakMaps keyed by the sim's objects.
import { makeRng } from './rng.js';
import { FOE } from './events.js';
import { FOE_FAMILIES } from './sfx.js';
const OWN_FOES = new Set(FOE_FAMILIES.map(f => `wk_${f}`));
import { CUSTOM } from '../custom/custom.js';
import { resolveMusic } from '../world/room-sound.js';

const TILE = 16;
const STEP = 1 / 120;
// Tile kinds (js/chapter/room-level.js T): only the ones a foot can stand on matter here.
const ONEWAY = 2, CRUMBLE = 3;
const STRIDE = 15;          // px of running between footsteps
const RUN_MIN = 25;         // px/s below which feet are still
const LAND_HARD = 260, LAND_SOFT = 60; // px/s of fall speed at touchdown
const HEAR = 200;           // px: idles further than this from the player stay silent
const SAVE_DELAY = 0.9;     // s after a rest opens, the save chime
// Idle intervals (s) per foe: [min, max]. Each idle is a chance, not a clock.
const IDLE = {
  salvager: [5, 10], eye: [6, 11], carrier: [6, 12], piston: [5, 10], tracker: [5, 9],
  choir: [7, 13], hanged: [7, 12], flayer: [6, 10], crier: [7, 13],
};
// Dialogue voices: blip rate per speaker (the line's pitch), scene cards lowest.
const VOICE = { keeper: 0.85, attendant: 1.0, technician: 1.15, conduit: 0.7 };
// Match the sprite warning windows in chapter/enemies.js and works/foes-extra.js.
const WARN = { eye: 0.5, crier: 0.6 };

const district = room => (room && room[0]) || 'A';
const centre = o => ({ x: o.x + (o.w || 0) / 2, y: o.y + (o.h || 0) / 2 });

export function createObserver(seed = 0x5eed) {
  const rng = makeRng(seed);
  const foes = new WeakMap();
  let s = null;           // memory of the last step (null: not in a run)
  let t = 0;              // observed sim time (s)

  function fresh(world) {
    const run = world.works, p = world.player, lv = world.level;
    return {
      run, room: run.roomId, grounded: p.grounded, vy: p.vy, stride: STRIDE * 0.5, sliding: false,
      ui: run.ui, uiKind: run.ui && run.ui.kind, line: run.ui && run.ui.line, page: run.ui && run.ui.page, sel: run.ui && run.ui.sel,
      fade: run.fade, fadeDone: !!(run.fade && run.fade.done), banner: run.banner,
      bossState: run.boss && run.boss.st.state, bossPhase: run.boss && run.boss.st.phase,
      gates: lv ? lv.gatesOpen : false, crumbles: crumbleStates(lv), hp: run.hp, paused: false,
      saveAt: -1, hurtAt: -99, level: lv,
    };
  }

  // One step: `ctx` { paused } (the pause menu is open), `emit(event)` receives Works events.
  function step(world, ctx, emit) {
    t += STEP;
    const run = world && world.works;
    if (!run || !world.player) { if (s && s.sliding) emit({ name: 'stopLoop', key: 'slide' }); s = null; return; }
    if (!s || s.run !== run) { s = fresh(world); return; }
    const p = world.player, lv = world.level, paused = !!(ctx && ctx.paused);

    // Pause: the menu's opening click is routed (js/ui/menu.js openMenu); closing is ours.
    if (paused !== s.paused) {
      s.paused = paused;
      if (!paused) emit({ name: 'unpause' });
    }
    if (paused) { stopSlide(emit); return; }

    // Rooms: a door is heard when the room changes outside a fade (travel / respawn have their own).
    if (run.roomId !== s.room) {
      const quiet = run.fade || s.fade;
      s.room = run.roomId;
      s.level = lv;
      s.crumbles = crumbleStates(lv);
      s.gates = lv ? lv.gatesOpen : false;
      s.bossState = run.boss && run.boss.st.state;
      s.bossPhase = run.boss && run.boss.st.phase;
      s.grounded = p.grounded;
      s.vy = p.vy;
      stopSlide(emit);
      if (!quiet) emit({ name: 'door' });
      if (run.banner && run.banner !== s.banner) { s.banner = run.banner; emit({ name: 'banner', gain: 0.7, delay: 0.25 }); }
    } else if (lv !== s.level) { s.level = lv; s.crumbles = crumbleStates(lv); s.gates = lv ? lv.gatesOpen : false; }
    if (run.banner !== s.banner) s.banner = run.banner;

    fades(run, emit);
    ui(run, emit);
    if (!run.ui && !run.fade) {
      body(world, p, lv, emit);
      enemies(world, p, emit);
      boss(run, emit);
      tiles(lv, emit);
    } else stopSlide(emit);

    // Health back without a rest or a respawn (a module, a pickup): a short warm chord.
    if (run.hp > s.hp && !run.fade && !(run.ui && run.ui.kind === 'rest')) emit({ name: 'heal' });
    if (run.hp < s.hp) s.hurtAt = t;
    s.hp = run.hp;
    if (s.saveAt > 0 && t >= s.saveAt) { s.saveAt = -1; emit({ name: 'save' }); }
  }

  function stopSlide(emit) {
    if (s && s.sliding) { s.sliding = false; emit({ name: 'stopLoop', key: 'slide' }); }
  }

  // Fades: the respawn is heard when the fade's act runs (the player is back), the death score's
  // answer ('return') comes with it.
  function fades(run, emit) {
    const f = run.fade;
    if (f !== s.fade) { s.fade = f; s.fadeDone = !!(f && f.done); }
    if (f && f.done && !s.fadeDone) {
      s.fadeDone = true;
      if (f.kind === 'death') { emit({ name: 'respawn' }); emit({ music: 'return' }); }
      else if (f.kind === 'hazard' || f.kind === 'retry') emit({ name: 'respawn', gain: 0.6 });
    }
  }

  // Screens: dialogue blips per line, scene pages, lore, the map, the rest menu.
  function ui(run, emit) {
    const u = run.ui, kind = u && u.kind;
    if (u !== s.ui) {
      const was = s.uiKind;
      if (was === 'map' && kind !== 'map') emit({ name: 'map_close' });
      if (kind === 'map' && was !== 'map') emit({ name: 'map_open' });
      if (kind === 'rest' && was !== 'rest' && !(u && u.back)) s.saveAt = t + SAVE_DELAY;
      if (kind === 'dialog') {
        if (u.lore) emit({ name: 'lore' });
        else speak(u.lines && u.lines[u.line || 0], VOICE[u.npc] || 1, emit);
      }
      if (kind === 'scene') speak(pageText(u), 0.6, emit);
      if (!kind && (was === 'dialog' || was === 'scene')) emit({ name: 'menu_back', gain: 0.6 });
      s.ui = u; s.uiKind = kind; s.line = u && u.line; s.page = u && u.page; s.sel = u && u.sel;
      return;
    }
    if (!u) return;
    if (kind === 'dialog' && u.line !== s.line) { s.line = u.line; if (!u.lore) speak(u.lines && u.lines[u.line], VOICE[u.npc] || 1, emit); else emit({ name: 'lore', gain: 0.6 }); }
    if (kind === 'scene' && u.page !== s.page) { s.page = u.page; speak(pageText(u), 0.6, emit); }
    if (kind === 'rest' && u.sel !== s.sel) { s.sel = u.sel; emit({ name: 'menu_move' }); }
  }

  // A line is voiced as a short burst of blips: its length sets the count, the speaker the pitch.
  function speak(text, rate, emit) {
    const len = typeof text === 'string' ? text.length : Array.isArray(text) ? text.join(' ').length : 24;
    const n = Math.max(3, Math.min(10, Math.round(len / 6)));
    for (let i = 0; i < n; i++) emit({ name: 'blip', variant: rng.int(8), rate: rate * (1 + rng.range(-0.04, 0.04)), delay: i * 0.065, gain: i === 0 ? 1 : 0.8 });
  }

  // The player's body: footsteps by surface, landings, the wall-slide loop.
  function body(world, p, lv, emit) {
    const pos = centre(p);
    // Fall/slide are judged in the gravity frame: under flipped gravity the
    // world-up speed is the fall toward the ceiling (P3-5 sibling).
    const gs = p.gravSign === -1 ? -1 : 1;
    const fall = s.vy * gs;
    if (p.grounded && !s.grounded) {
      if (fall > LAND_HARD) emit({ name: 'land_hard', x: pos.x, y: p.y + p.h });
      else if (fall > LAND_SOFT) emit({ name: 'land_soft', x: pos.x, y: p.y + p.h, gain: Math.min(1, 0.5 + fall / LAND_HARD / 2) });
      s.stride = STRIDE * 0.5;
    }
    if (p.grounded && Math.abs(p.vx) > RUN_MIN) {
      s.stride -= Math.abs(p.vx) * STEP;
      if (s.stride <= 0) {
        s.stride += STRIDE;
        emit({ name: `step_${surface(lv, p, world.works.roomId)}`, x: pos.x, y: p.y + p.h, gain: Math.min(1, 0.55 + Math.abs(p.vx) / 300) });
      }
    } else if (p.grounded) s.stride = Math.min(s.stride, STRIDE * 0.5);
    const sliding = !p.grounded && p.vy * gs > 0 && (p.touchL || p.touchR);
    if (sliding !== s.sliding) {
      s.sliding = sliding;
      emit(sliding ? { name: 'loop', key: 'slide', sfx: 'slide', x: pos.x, y: pos.y } : { name: 'stopLoop', key: 'slide' });
    }
    s.grounded = p.grounded;
    s.vy = p.vy;
  }

  // Enemies: the eye's warning (exactly when its sprite shows it), idles near the player.
  function enemies(world, p, emit) {
    const pc = centre(p);
    for (const e of world.enemies || []) {
      const foe = FOE[e.kind];
      if (!foe) continue;
      let m = foes.get(e);
      if (!m) { m = { fireT: e.fireT, idle: rng.range(0.5, 1) * IDLE[foe][1], dead: e.dead }; foes.set(e, m); }
      if (e.dead) { m.dead = true; m.fireT = e.fireT; continue; }
      const c = centre(e), d = Math.hypot(c.x - pc.x, c.y - pc.y);
      if (WARN[foe] && Number.isFinite(e.fireT)) {
        if (m.fireT >= WARN[foe] && e.fireT < WARN[foe] && !(e.stunT > 0)) emit({ name: `${foe}_tele`, x: c.x, y: c.y, dur: Math.max(0.05, e.fireT) });
        m.fireT = e.fireT;
      }
      m.idle -= STEP;
      if (m.idle <= 0) {
        const [lo, hi] = IDLE[foe];
        m.idle = rng.range(lo, hi);
        const busy = e.hurtT > 0 || e.stunT > 0 || e.fireT < WARN[foe] ||
          (foe === 'hanged' && e.state !== 'high') || (foe === 'flayer' && e.state !== 'drift') ||
          (foe === 'piston' && e.state && e.state !== 'patrol' && e.state !== 'idle');
        if (d < HEAR && !busy) emit({ name: `${foe}_idle`, x: c.x, y: c.y, variant: rng.int(3), gain: 1 - d / HEAR * 0.6 });
      }
    }
  }

  // Bosses: the moves the simulation does not voice itself.
  function boss(run, emit) {
    const B = run.boss;
    if (!B) { s.bossState = null; return; }
    const st = B.st, was = s.bossState;
    if (st.state !== was) {
      s.bossState = st.state;
      if (B.name === 'counterweight' || B.name === 'cw') {
        if (st.state === 'sweep') emit({ name: 'cw_sweep', x: st.wx, y: st.wy });
        else if (st.state === 'crush_fall') emit({ name: 'cw_fall', x: st.wx, y: st.wy });
        else if (st.state === 'rise') emit({ name: 'cw_rise', x: st.wx, y: st.wy });
      }
    }
    s.bossPhase = st.phase;
  }

  // Tiles: crumbling floors (one sound per change per step, not per tile) and the arena gates.
  function tiles(lv, emit) {
    if (!lv) return;
    if (lv.crumbles && lv.crumbles.size) {
      const now = crumbleStates(lv), hit = { cracking: null, gone: null, idle: null };
      for (const [i, st] of now) {
        if (s.crumbles.get(i) !== st && !hit[st]) { const cr = lv.crumbles.get(i); hit[st] = { x: cr.c * TILE + 8, y: cr.r * TILE + 8 }; }
      }
      if (hit.cracking) emit({ name: 'crumble_crack', ...hit.cracking });
      if (hit.gone) emit({ name: 'crumble_fall', ...hit.gone });
      if (hit.idle) emit({ name: 'crumble_return', ...hit.idle });
      s.crumbles = now;
    }
    if (lv.gatesOpen !== s.gates) {
      s.gates = lv.gatesOpen;
      const g = lv.gates && lv.gates[0];
      emit({ name: lv.gatesOpen ? 'gate_open' : 'gate_close', ...(g ? { x: g.c * TILE + 8, y: g.r * TILE + 8 } : {}) });
    }
  }

  // What the music director needs to know (read-only summary of the run).
  function snapshot(world, ctx = {}) {
    const run = world && world.works;
    if (!run) return { mode: ctx.title ? 'title' : ctx.other ? 'other' : 'none', paused: !!ctx.paused, t };
    const p = world.player, pc = centre(p), B = run.boss;
    let near = 0, closest = Infinity;
    for (const e of world.enemies || []) {
      if (e.dead || !(FOE[e.kind] || OWN_FOES.has(e.kind))) continue;
      const c = centre(e), d = Math.hypot(c.x - pc.x, c.y - pc.y);
      closest = Math.min(closest, d);
      if (d < 170) near++;
    }
    const threat = Math.min(1, near * 0.4 + (closest < 110 ? 0.3 : 0) + (t - (s ? s.hurtAt : -99) < 4 ? 0.4 : 0));
    const ending = run.flags.has('ending:0') ? 0 : run.flags.has('ending:1') ? 1 : null;
    const boss = B ? { name: B.name, active: !!B.st.active, defeated: !!(B.st.defeated || run.flags.has(B.flag || `boss:${B.name}`)), phase: B.st.phase || 1, state: B.st.state } : null;
    return {
      // `music`: the room's resolved cue (a new room's own music, else the district's), which
      // the director treats like a district cue (./director.js); absent fields change nothing.
      mode: 'works', t, paused: !!ctx.paused, room: run.roomId, district: district(run.roomId),
      music: resolveMusic(run.roomId, CUSTOM.rooms[run.roomId]),
      ui: run.ui ? run.ui.kind : null, scene: run.ui && run.ui.kind === 'scene' ? run.ui.id : null,
      fade: run.fade ? run.fade.kind : null, hp: run.hp, threat, boss, ending,
      bossesDown: [...run.flags].filter(f => f.startsWith('boss:')).length,
    };
  }

  return { step, snapshot, reset() { s = null; }, get time() { return t; } };
}

function crumbleStates(lv) {
  const m = new Map();
  if (lv && lv.crumbles) for (const [i, cr] of lv.crumbles) m.set(i, cr.state);
  return m;
}

// The surface under the player's feet: plank grates, crumbling stone, else the district's floor
// (Intake sheet metal, Vertebrae iron, Registry folio/paper over stone).
function surface(lv, p, room) {
  if (lv && lv.kindAt) {
    const r = Math.floor((p.y + p.h + 1) / TILE);
    const k = lv.kindAt(Math.floor((p.x + p.w / 2) / TILE), r);
    if (k === ONEWAY) return 'grate';
    if (k === CRUMBLE) return 'crumble';
  }
  const d = district(room);
  return d === 'B' ? 'iron' : d === 'C' ? 'folio' : 'sheet';
}

function pageText(u) {
  const pg = u.pages && u.pages[u.page || 0];
  if (!pg) return '';
  if (typeof pg === 'string') return pg;
  return pg.text || pg.lines || pg.body || '';
}
