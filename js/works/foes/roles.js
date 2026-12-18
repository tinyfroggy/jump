// The Unending Works: the six enemy roles. Each is built on a proven chapter behaviour (same AI,
// hit rules and tuning; js/chapter/enemies.js) with its own size, art and identity, so every weapon,
// the sword, pogo, deflection, blasts and the hook interact with it without special cases.
//   salvager (c)  salvage crawler       ground patrol, contact          <- crawler
//   eye      (e)  stationary eye        telegraphed, deflectable shots  <- sentry
//   carrier  (a)  suspended carrier     harmless swaying pogo launcher  <- pod
//   piston   (p)  charging worker       telegraphed charge, stuns       <- charger
//   tracker  (t)  hovering tracker      slow pursuit                    <- drifter
//   choir    (q)  guarded choir unit    frontal guard, go over/behind   <- bulwark
// Extras (one module per foe under ./foes/, own behaviours on the same parts): hanged (h), flayer (f), crier (w), cantor (b), veil (z), hound (d), mimic (y), censer (x), spindle (s), reaver (R), moth (M), kiln (B), lantern (L).
import { FOES as CHAPTER_FOES } from '../../chapter/enemies.js';
import { TILE } from '../../config.js';
const SENTRY = CHAPTER_FOES.sentry;
import { registerEnemyKind, enemyKindDef } from '../../entities/enemy.js';
import { ART, drawSprite } from '../../core/art.js';
import { drawLookFoe, drawLookFoeDead } from '../view/look.js';
import { extraHurts } from './extra.js';
import { CUSTOM, customFoes, customKind, foeSpeed, foeDamage, foeTier, foeHpCap, foeReward, spriteCanvas, AIR_BASES } from '../custom/custom.js';
import { drawCustomFoe, drawCustomFoeDead } from '../custom/art.js';
import { EXTRA } from './extra-tuning.js';
import { sanitizeFight, createFightState, stepFight } from '../bosses/fight.js';
import { foeDrawFrame } from '../custom/art-anim.js';
import { installSmartFoes } from './smart.js';
import { installSmartFoes2 } from './smart2.js';
import './revenant.js'; // the Revenant Engine: a dev-preview foe (Foe Lab and Bestiary only)
import './oculist.js';
import './crucible.js';
import { trackFoe, ANIM_TIMING, foeDeathFrame } from '../custom/art-anim.js';
import { onSimStep } from '../../core/step-hooks.js';
import { defineCustomFoeShapes } from '../../entities/hitboxes.js';
ANIM_TIMING.sentryTelegraph = SENTRY.telegraph;
ANIM_TIMING.crierTelegraph = EXTRA.crier.telegraph; // the Crier's own warning time (art-anim.js ART-1)
// Editor drawings with animation tags: the moment each foe's state began is stamped on the sim step
// (ANIM-3), so the frame shown never depends on the render rate.
onSimStep(world => { for (const e of world.enemies || []) trackFoe(e); });

export const FOE_OF = { c: 'wk_salvager', e: 'wk_eye', a: 'wk_carrier', p: 'wk_piston', t: 'wk_tracker', q: 'wk_choir', h: 'wk_hanged', f: 'wk_flayer', w: 'wk_crier', b: 'wk_cantor', z: 'wk_veil', d: 'wk_hound', y: 'wk_mimic', x: 'wk_censer', s: 'wk_spindle', R: 'wk_reaver', M: 'wk_moth', B: 'wk_kiln', L: 'wk_lantern' };
export const AIR_FOES = new Set(['e', 'a', 't', 'h', 'f', 'z', 's', 'M', 'L']);
// Tall air foes are centred on their glyph's tile centre instead of hanging 5 px below it: the half height.
export const AIR_CENTRED = { z: 16, s: 16, M: 13, L: 17 };
const EXTRA_KINDS = new Set(['wk_hanged', 'wk_flayer', 'wk_crier', 'wk_cantor', 'wk_veil', 'wk_hound', 'wk_mimic', 'wk_censer', 'wk_spindle', 'wk_reaver', 'wk_moth', 'wk_kiln', 'wk_lantern']);
// New enemy types from the editors (./custom.js): a digit glyph, a proven behaviour, own hp and sprite.
for (const f of customFoes()) { FOE_OF[f.glyph] = f.kind; if (f.air) AIR_FOES.add(f.glyph); }
const BASE = { wk_salvager: 'crawler', wk_eye: 'sentry', wk_carrier: 'pod', wk_piston: 'charger', wk_tracker: 'drifter', wk_choir: 'bulwark' };
export const BASE_OF = BASE;
// The Works' foes are tougher than the chapter's (MV-04 play-test: "no challenge"): one more hit each (the salvager stays the 2-hit fodder).
export const WORKS_HP = { wk_eye: 4, wk_piston: 5, wk_tracker: 2, wk_choir: 7 };

const hurt = e => e.hurtT > 0;
const art = (key, i) => { const a = ART[key]; return a && (a[i] || a[0]); };
function feet(g, e, img, flip) {
  if (!img) return false;
  drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2 + 1, { flip });
  return true;
}
function mid(g, e, img, dy = 0, flip = false) {
  if (!img) return false;
  drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2 + dy, { flip });
  return true;
}

const RENDER = {
  wk_salvager(g, e) { return feet(g, e, art('wk_salvager', hurt(e) ? 2 : Math.floor(e.animT * 6) % 2), e.dir < 0); },
  wk_eye(g, e, world) {
    const warn = e.fireT !== undefined && e.fireT < SENTRY.telegraph; // the sim's own telegraph (ANIM-8)
    return mid(g, e, art('wk_eye', hurt(e) ? 2 : warn ? 1 : 0));
  },
  wk_carrier(g, e) { return mid(g, e, art('wk_carrier', hurt(e) ? 2 : Math.floor(e.animT * 2.4) % 2)); },
  wk_piston(g, e) {
    let i = Math.floor(e.animT * 5) % 2;
    if (e.state === 'windup') i = 2;
    if (e.state === 'charge') i = 3;
    if (e.state === 'stunned') i = 4;
    if (hurt(e)) i = 5;
    return feet(g, e, art('wk_piston', i), e.dir < 0);
  },
  wk_tracker(g, e) { return mid(g, e, art('wk_tracker', hurt(e) ? 2 : Math.floor(e.animT * 4) % 2)); },
  wk_choir(g, e) {
    const i = hurt(e) ? 3 : e.guardT > 0 || e.clangT > 0 ? 2 : Math.floor(e.animT * 4) % 2;
    return feet(g, e, art('wk_choir', i), e.dir < 0);
  },
};

const AIR_KINDS = new Set(['wk_eye', 'wk_carrier', 'wk_tracker']);

// One editor-made foe as an enemy kind: the borrowed base behaviour, own size, health, speed,
// damage and drawing. Missing speed/damage mean exactly the base behaviour (see foeSpeed/foeDamage
// in ./custom.js).
// A boss with a `fight` plan (editor/bosses/, js/works/bosses/fight.js) runs that timeline
// instead of the base behaviour; a boss without one is exactly as before.
export function customFoeDef(f) {
  const def = enemyKindDef(f.base), sprite = CUSTOM.sprites[f.sprite];
  const size = Math.max(1, Math.min(4, Math.round(f.size) || 1));
  const air = f.air ?? AIR_BASES.has(f.base);
  // One contract (ENT-1/8): the tier decides the bar, the fight and the health cap, through the
  // same foeTier/foeHpCap the editors and the author gate read. A fight plan on a non-boss is
  // dormant data: kept in the save, never run here.
  const tier = foeTier(f);
  const hp = Math.max(1, Math.min(foeHpCap(f), Math.round(f.hp) || def.hp));
  const fight = tier === 'boss' ? sanitizeFight(f.fight) : null;
  const reward = foeReward(f);
  // ENT-7: one placed copy may be tuned differently (rooms[id].foeParams[glyph][index], spawn.foeParam).
  const applyFoeParam = (e, s) => {
    const prm = s && s.foeParam;
    if (!prm || typeof prm !== 'object') return;
    if (Number.isInteger(prm.hp) && prm.hp >= 1 && prm.hp <= 999) { e.hp = Math.min(prm.hp, foeHpCap(f)); if (e.maxHp !== undefined) e.maxHp = e.hp; }
    if (Number.isFinite(prm.speed)) e.speedMul = foeSpeed({ speed: prm.speed });
    if (Number.isInteger(prm.damage)) e.damage = foeDamage({ damage: prm.damage });
  };
  let frames = null;
  const out = {
    ...def,
    base: f.base,
    // As the shipped kinds above: a Works kill is permanent, so do not inherit the
    // chapter base's regrowth timer (drifter/pod) into a Works room (W5-2 sibling).
    respawn: undefined,
    speedMul: foeSpeed(f), damage: foeDamage(f),
    // A bigger foe has a bigger body (hit box), standing on the same floor.
    w: def.w * size, h: def.h * size,
    hp,
    boss: tier !== 'enemy', tier, reward, label: f.name || 'Enemy',
    init(e, s) { if (def.init) def.init(e, s); e.tier = tier; e.reward = reward; e.air = air; applyFoeParam(e, s); },
    render(g, e, world) {
      if (!frames && sprite) frames = sprite.frames.map((_, i) => spriteCanvas(sprite, i, size)).filter(Boolean);
      if (!frames || !frames.length) { if (def.render) def.render(g, e, world); return; }
      // Its animation for what it is doing (tags from the Art editor; none = all frames in a loop).
      const fr = foeDrawFrame(sprite, e), img = frames[fr.i] || frames[0];
      if (fr.hide) return; // hurt blink
      if (air) mid(g, e, img, 0, e.dir > 0 === !!sprite.facesLeft); // air foes flip too (ART-7)
      else feet(g, e, img, e.dir > 0 === !!sprite.facesLeft);
    },
    // Its death run (ART-4), played where it died for as long as the run lasts, then nothing.
    // A drawing with no death run draws nothing here, exactly as before death runs existed.
    renderDead(g, e, world) {
      if (!sprite) return;
      if (!frames && sprite) frames = sprite.frames.map((_, i) => spriteCanvas(sprite, i, size)).filter(Boolean);
      const d = foeDeathFrame(sprite, e);
      if (d.hide || !frames || !frames.length) return;
      const img = frames[d.i] || frames[0];
      if (air) mid(g, e, img, 0, e.dir > 0 === !!sprite.facesLeft);
      else feet(g, e, img, e.dir > 0 === !!sprite.facesLeft);
    },
  };
  // Always stamp the borrowed base on the foe (ART-1): foeAnimState reads it to telegraph a
  // sentry-made enemy and to name its states, in the game and in every preview.
  out.init = (e, s) => {
    if (def.init) def.init(e, s);
    e.base = f.base;
    e.tier = tier; e.reward = reward;
    e.air = air;
    if (fight) {
      e.fightPhases = fight;
      e.fightSt = createFightState(fight);
      e.maxHp = hp;
    }
    applyFoeParam(e, s);
  };
  if (fight) out.update = (world, e, dt) => { // V4-BEG-9: a glyph boss stays in its room — charges stop at the room bounds, never through a doorway
    stepFight(world, e, dt);
    const lv = world && world.level;
    if (lv && Number.isFinite(lv.cols) && Number.isFinite(lv.rows)) {
      e.x = Math.max(0, Math.min(lv.cols * TILE - e.w, e.x));
      e.y = Math.max(0, Math.min(lv.rows * TILE - e.h, e.y));
    }
  };
  return out;
}

let done = false;
export function registerFoes() {
  if (done) return;
  done = true;
  for (const [kind, base] of Object.entries(BASE)) {
    const def = enemyKindDef(base);
    registerEnemyKind(kind, {
      ...def,
      base,
      hp: WORKS_HP[kind] || def.hp,
      // The chapter bases regrow (drifter 4 s, pod 2.2 s); in the Works only the carrier
      // revives (run.js REVIVES), so no other kind may inherit a finite respawn (W5-2).
      respawn: kind === 'wk_carrier' ? def.respawn : undefined,
      render(g, e, world) {
        // B3 where it has this kind (js/works/view/look.js), then our art when it is loaded, the base
        // look otherwise (Node tests, missing sprites).
        if (drawCustomFoe(g, e, kind, AIR_KINDS.has(kind))) return;
        if (drawLookFoe(g, e, world, kind)) return;
        if (!RENDER[kind](g, e, world) && def.render) def.render(g, e, world);
      },
      // Dead foes: a redrawn foe's own death run first (ART-4), else only through an MV-04 hook
      // (FOES[kind].dead); nothing otherwise.
      renderDead(g, e, world) { if (!drawCustomFoeDead(g, e, kind, AIR_KINDS.has(kind))) drawLookFoeDead(g, e, world, kind); },
    });
  }
  for (const f of customFoes()) registerCustomFoe(f.glyph, f);
}

// Register one editor foe under its glyph's kind (the Enemy editor's preview uses this too).
export function registerCustomFoe(glyph, f) {
  if (!enemyKindDef(f.base)) return null;
  const kind = customKind(glyph);
  const def = customFoeDef(f);
  registerEnemyKind(kind, def);
  // Its visible sprite is its hurtbox: derive shapes from the custom drawing's frames and the
  // size it is drawn at (a custom foe without a drawing falls back to its movement box).
  const sprite = CUSTOM.sprites && CUSTOM.sprites[f.sprite];
  if (sprite) {
    defineCustomFoeShapes(kind, {
      sprite, size: Math.max(1, Math.min(4, Math.round(f.size) || 1)), air: f.air ?? AIR_BASES.has(f.base),
      // The same frame answer the drawer uses, including its hidden hurt-blink frames (R-ART-ACTORS-9).
      frame: e => foeDrawFrame(sprite, e).i,
      hide: e => foeDrawFrame(sprite, e).hide,
      threat: e => foeHurts(e),
    });
  }
  return kind;
}
registerFoes();
installSmartFoes2(); // the Lookout, Piston, Flayer and Carrier: new attacks (./smart2.js)
installSmartFoes(); // smarter Salvager, Tracker and Hanged: new attacks on top of their movement (./smart.js)

// Contact damage rule (same as the chapter's, on the Works kinds).
export function foeHurts(e) {
  if (e.dead || e.contact === false) return false;
  if (EXTRA_KINDS.has(e.kind)) return extraHurts(e);
  const base = BASE[e.kind] || (enemyKindDef(e.kind) || {}).base;
  if (!base || base === 'pod') return false;
  if (base === 'charger' && e.state === 'stunned') return false;
  // A grabbed or drop-stunned piston is stopped, not a contact threat (W7-4).
  if (base === 'charger' && (e.grabbed || e.stunT > 0)) return false;
  return true;
}
