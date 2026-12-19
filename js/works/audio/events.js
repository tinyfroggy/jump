// The Unending Works audio: routing. The simulation keeps calling play(name, opts?) with the
// legacy names (js/core/audio.js); in The Unending Works the call is routed here and becomes one or
// more Works events. `opts` are annotations added at the call sites (arguments only: the sim's
// logic, state and random draws are untouched): { e } the enemy, { boss, ev, kind, dur, ph },
// { ev } the occasion, { x, y } a world position. Reading them never writes anything.
//
// A Works event: { name, x?, y?, dur?, variant?, rate?, gain?, key?, stop?, music? }
//   name     an SFX key (./sfx.js), or a control ('loop' / 'stopLoop' with key)
//   music    a score event for the director: 'discovery' | 'death' | 'return' | 'rest'
import { SFX, BOSS_PREFIX, FOE_FAMILIES } from './sfx.js';
import { customFoes, BASE_SOUND } from '../custom/custom.js';

export const FOE = { wk_salvager: 'salvager', wk_eye: 'eye', wk_carrier: 'carrier', wk_piston: 'piston', wk_tracker: 'tracker', wk_choir: 'choir', wk_hanged: 'hanged', wk_flayer: 'flayer', wk_crier: 'crier', wk_cantor: 'crier', wk_veil: 'flayer', wk_hound: 'piston', wk_mimic: 'choir' }; // the Ossuary Mimic the Choir's (guard clang, hurt, death), the Cantor the Crier's, the Veil Saint reuses the Flayer's cues, the Bell Hound the Piston's
// New enemy types from the editors sound like the shipped foe whose behaviour they borrow.
for (const f of customFoes()) FOE[f.kind] = BASE_SOUND[f.base];
const foeOf = e => (e && FOE[e.kind]) || null;
const at = (o, extra = {}) => {
  const e = o && o.e;
  if (e && Number.isFinite(e.x)) return { x: e.x + (e.w || 0) / 2, y: e.y + (e.h || 0) / 2, ...extra };
  if (o && Number.isFinite(o.x)) return { x: o.x, y: o.y, ...extra };
  return extra;
};
const one = (name, extra) => [{ name, ...extra }];

// Boss telegraph variants (sfx.js cw_tele / reg_tele material).
const CW_TELE = { sweep: 0, sweepRivets: 0, rivets: 1, crush: 2 };
const REG_TELE = { curtain: 0, curtainFaces: 0, scan: 1, faces: 2, tierCrush: 3, tierSweep: 3 };
const OWN = new Set(FOE_FAMILIES);

// ctx (./index.js): { boss: the fight in this room (run.boss.name), bossPhase }. The shipped bosses
// were written before most of them existed and annotate their calls as the Counterweight's ('cw')
// or the Registrar's ('reg'); the fight in progress says whose sound it really is.
export function route(name, o, ctx) {
  o = o || null;
  ctx = ctx || {};
  const foe = foeOf(o && o.e), kind = o && o.e && typeof o.e.kind === 'string' ? o.e.kind : '';
  // Boss parts (cw_body, cw_weight, reg_core, vs_ Vesper parts) name their boss through their kind.
  const boss = (o && o.boss) || (kind.startsWith('cw_') ? 'cw' : kind.startsWith('reg_') ? 'reg' : kind.startsWith('vs_') ? 'vesper' : null);
  const pre = boss === 'vesper' ? 'vesper' : boss && BOSS_PREFIX[ctx.boss] ? BOSS_PREFIX[ctx.boss] : boss;
  const B = (act, fallback) => (pre && SFX[`${pre}_${act}`] ? `${pre}_${act}` : fallback);
  // A foe with sounds of its own (sfx.js FOE_OWN), else the family it borrowed from.
  const own = kind.startsWith('wk_') && OWN.has(kind.slice(3)) ? kind.slice(3) : null;
  const F = (act, fallback) => (own && SFX[`${own}_${act}`] ? `${own}_${act}` : fallback);
  switch (name) {
    case 'jump': return one('jump');
    case 'airJump': return one('airjump');
    case 'wallJump': return one('walljump');
    case 'slash':
      if (boss === 'vesper') return one(B('slash', 'sword_swing'), at(o));
      if (own) return one(F('slash', 'sword_swing'), at(o));
      return one('sword_swing');
    case 'swordHit': case 'strawHit': return one('sword_hit');
    case 'pogo': return kind === 'wk_carrier' ? one('carrier_launch', at(o)) : one('pogo');
    case 'deflect':
      if (boss === 'cw') return one(B('clang', 'cw_clang'));
      if (boss === 'reg') return one(B('clang', 'reg_clang'));
      if (own && SFX[`${own}_guard`]) return one(`${own}_guard`, at(o));
      if (foe === 'choir') return one('choir_guard', at(o));
      if (o && o.src === 'plate') return one('deflect', { rate: 0.84 });
      return one('deflect');
    case 'hurt':
      // damageEnemy's own call ({ ev: 'hit' }): a boss part is voiced by its boss (takeHit), and a
      // killing blow by the foe's onDeath call ({ ev: 'death' }), so neither doubles here. The
      // Vesper Regent has no takeHit voice of its own: its parts' hits are its hurt sound.
      if (boss === 'vesper') return o && o.ev === 'hit' && o.e && o.e.boss && o.e.boss.hp > 0 ? one(B('hurt', 'cw_hurt'), at(o)) : [];
      if (o && o.ev === 'hit' && (boss || (foe && !(o.e.hp > 0)) || (own && !(o.e.hp > 0)))) return [];
      if (boss === 'cw') return one(B('hurt', 'cw_hurt'));
      if (boss === 'reg') return one(B('hurt', 'reg_hurt'));
      if (own) return one(o.ev === 'death' ? F('death', foe ? `${foe}_death` : 'foe_shot_hit') : F('hurt', foe ? `${foe}_hurt` : 'foe_shot_hit'), at(o));
      if (foe) return one(o.ev === 'death' ? `${foe}_death` : `${foe}_hurt`, at(o));
      return one('foe_shot_hit', at(o));
    case 'explosion': {
      const ev = o && o.ev;
      if (boss === 'vesper') return one(B('die', 'cw_die'));
      if (boss === 'cw') return ev === 'crush' ? one(B('crush', 'cw_crush')) : ev === 'die' ? one(B('die', 'cw_die')) : one(B('burst', 'boss_burst'));
      if (boss === 'reg') return ev === 'tier' ? one(B('tier', 'reg_tier')) : ev === 'die' ? one(B('die', 'reg_die')) : one(B('burst', 'boss_burst'));
      if (ev === 'stun' && foe) return one('piston_stun', at(o));
      if (ev === 'death' && own) return one(F('death', foe ? `${foe}_death` : 'blast'), at(o));
      if (ev === 'death' && foe) return one(`${foe}_death`, at(o));
      if (ev === 'death') return [{ name: 'death' }, { music: 'death' }];
      if (ev === 'wall') return o.reinforced ? one('wall_break', at(o)) : [{ name: 'wall_break', ...at(o) }, { name: 'secret' }, { music: 'discovery' }];
      if (ev === 'lever') return one('lever');
      return one('blast', at(o));
    }
    case 'portal': {
      const ev = o && o.ev;
      if (boss === 'vesper') return one((ctx.bossPhase || 1) > 1 ? B('phase', 'cw_phase') : B('wake', 'cw_wake'));
      if (boss === 'cw') return one(ev === 'phase' ? B('phase', 'cw_phase') : B('wake', 'cw_wake'));
      if (boss === 'reg') return one(ev === 'phase' ? B('phase', 'reg_phase') : ev === 'open' ? B('open', 'reg_open') : B('wake', 'reg_wake'));
      if (ev === 'travel') return one(o.kind === 'lift' ? 'lift' : o.kind === 'hatch' ? 'hatch' : 'travel');
      if (ev === 'banner') {
        const f = o.flag || '';
        const mech = f.startsWith('shutter:') ? 'shutter' : f.startsWith('ladder:') ? 'ladder' : f.startsWith('lift:') ? 'lift' : 'banner';
        return [{ name: mech }, { music: 'discovery' }];
      }
      return one('banner');
    }
    case 'playerHit': return one(o && o.ev === 'hazard' ? 'hazard' : 'hurt');
    case 'dry': {
      const ev = o && o.ev;
      return one(ev === 'equip' ? 'equip_fail' : ev === 'lever' ? 'lever_dry' : ev === 'lift' ? 'lift_locked' : ev === 'hook' ? 'hook_spent' : 'dry');
    }
    case 'swap': return one(o && o.ev === 'talk' ? 'menu_select' : 'swap');
    case 'checkpoint': return [{ name: 'rest' }, { music: 'rest' }];
    case 'pickup': return [{ name: o && o.module ? 'module' : 'pickup' }, { music: 'discovery' }];
    case 'enemyCharge':
      if (boss === 'vesper') return one(B('tele', 'cw_tele'), { variant: 0, dur: o.dur });
      if (boss === 'cw') return o.ev === 'lock' ? one('cw_lock') : one(B('tele', 'cw_tele'), { variant: CW_TELE[o.kind] ?? 0, dur: o.dur });
      if (boss === 'reg') return one(B('tele', 'reg_tele'), { variant: REG_TELE[o.kind] ?? 0, dur: o.dur });
      if (own) return one(F('tele', foe === 'hanged' || foe === 'flayer' || foe === 'crier' ? foe + '_tele' : 'eye_tele'), at(o, { dur: (o && o.dur) || 0.5 }));
      if (foe === 'hanged' || foe === 'flayer' || foe === 'crier') return one(foe + '_tele', at(o));
      return one('eye_tele', at(o, { dur: (o && o.dur) || 0.5 }));
    case 'enemyShot':
      if (boss === 'reg') return one(B('face', 'reg_face'));
      return one('cw_rivet');
    case 'sniper':
      if (boss === 'reg') return one(o.ev === 'scan' ? B('scan', 'reg_scan') : B('curtain', 'reg_curtain'));
      return one('sniper');
    case 'turretFire': {
      // Called with the projectile itself. Boss rivets and faces are voiced by their own calls.
      if (o && (o.rivet || o.face)) return [];
      const src = o && o.source;
      const f = foeOf(src), sk = src && typeof src.kind === 'string' ? src.kind : '';
      const so = sk.startsWith('wk_') && OWN.has(sk.slice(3)) && SFX[`${sk.slice(3)}_fire`] ? `${sk.slice(3)}_fire` : null;
      return one(so || (f === 'crier' ? 'crier_fire' : 'eye_fire'), at({ x: o && o.x, y: o && o.y }));
    }
    case 'hookFire': return one('hook_fire');
    case 'hookLatch':
      if (own) return one(F('tele', foe === 'piston' ? 'piston_tele' : 'hook_latch'), at(o, { dur: o.dur }));
      return foe === 'piston' ? one('piston_tele', at(o, { dur: o.dur })) : one('hook_latch');
    case 'hookArrive': return one('hook_arrive');
    case 'hookGrab': return one('hook_grab');
    case 'rocketFire':
      if (own) return one(F('fire', foe === 'piston' ? 'piston_charge' : 'rpg_fire'), at(o));
      return foe === 'piston' ? one('piston_charge', at(o)) : one('rpg_fire');
    case 'pistol': return one('pistol');
    case 'machinegun': return one('machinegun');
    case 'menuMove': return one('menu_move');
    case 'menuSelect': return one(o && o.ev === 'pause' ? 'pause' : 'menu_select');
    case 'enemyHit': return one('foe_shot_hit', at(o));
    default: return SFX[name] ? one(name, at(o)) : [];
  }
}
