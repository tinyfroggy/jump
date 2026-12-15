// The Unending Works audio: routing. The simulation keeps calling play(name, opts?) with the
// legacy names (js/core/audio.js); in The Unending Works the call is routed here and becomes one or
// more Works events. `opts` are annotations added at the call sites (arguments only: the sim's
// logic, state and random draws are untouched): { e } the enemy, { boss, ev, kind, dur, ph },
// { ev } the occasion, { x, y } a world position. Reading them never writes anything.
//
// A Works event: { name, x?, y?, dur?, variant?, rate?, gain?, key?, stop?, music? }
//   name     an SFX key (./sfx.js), or a control ('loop' / 'stopLoop' with key)
//   music    a score event for the director: 'discovery' | 'death' | 'return' | 'rest'
import { SFX } from './sfx.js';
import { customFoes, BASE_SOUND } from '../custom/custom.js';

export const FOE = { wk_salvager: 'salvager', wk_eye: 'eye', wk_carrier: 'carrier', wk_piston: 'piston', wk_tracker: 'tracker', wk_choir: 'choir', wk_hanged: 'hanged', wk_flayer: 'flayer', wk_crier: 'crier', wk_cantor: 'crier', wk_veil: 'flayer', wk_hound: 'piston', wk_mimic: 'choir', wk_peacock: 'crier' }; // the Ossuary Mimic the Choir's (guard clang, hurt, death), the Cantor and Vesper Peacock the Crier's, the Veil Saint reuses the Flayer's cues, the Bell Hound the Piston's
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

export function route(name, o) {
  o = o || null;
  const foe = foeOf(o && o.e), kind = o && o.e && typeof o.e.kind === 'string' ? o.e.kind : '';
  // Boss parts (cw_body, cw_weight, reg_core) name their boss through their kind.
  const boss = (o && o.boss) || (kind.startsWith('cw_') ? 'cw' : kind.startsWith('reg_') ? 'reg' : null);
  switch (name) {
    case 'jump': return one('jump');
    case 'airJump': return one('airjump');
    case 'wallJump': return one('walljump');
    case 'slash': return one('sword_swing');
    case 'swordHit': case 'strawHit': return one('sword_hit');
    case 'pogo': return kind === 'wk_carrier' ? one('carrier_launch', at(o)) : one('pogo');
    case 'deflect':
      if (boss === 'cw') return one('cw_clang');
      if (boss === 'reg') return one('reg_clang');
      if (foe === 'choir') return one('choir_guard', at(o));
      if (o && o.src === 'plate') return one('deflect', { rate: 0.84 });
      return one('deflect');
    case 'hurt':
      // damageEnemy's own call ({ ev: 'hit' }): a boss part is voiced by its boss (takeHit), and a
      // killing blow by the foe's onDeath call ({ ev: 'death' }), so neither doubles here.
      if (o && o.ev === 'hit' && (boss || (foe && !(o.e.hp > 0)))) return [];
      if (boss === 'cw') return one('cw_hurt');
      if (boss === 'reg') return one('reg_hurt');
      if (foe) return one(o.ev === 'death' ? `${foe}_death` : `${foe}_hurt`, at(o));
      return one('foe_shot_hit', at(o));
    case 'explosion': {
      const ev = o && o.ev;
      if (boss === 'cw') return ev === 'crush' ? one('cw_crush') : ev === 'die' ? one('cw_die') : one('boss_burst');
      if (boss === 'reg') return ev === 'tier' ? one('reg_tier') : ev === 'die' ? one('reg_die') : one('boss_burst');
      if (ev === 'stun' && foe) return one('piston_stun', at(o));
      if (ev === 'death' && foe) return one(`${foe}_death`, at(o));
      if (ev === 'death') return [{ name: 'death' }, { music: 'death' }];
      if (ev === 'wall') return o.reinforced ? one('wall_break', at(o)) : [{ name: 'wall_break', ...at(o) }, { name: 'secret' }, { music: 'discovery' }];
      if (ev === 'lever') return one('lever');
      return one('blast', at(o));
    }
    case 'portal': {
      const ev = o && o.ev;
      if (boss === 'cw') return one(ev === 'phase' ? 'cw_phase' : 'cw_wake');
      if (boss === 'reg') return one(ev === 'phase' ? 'reg_phase' : ev === 'open' ? 'reg_open' : 'reg_wake');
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
      if (boss === 'cw') return o.ev === 'lock' ? one('cw_lock') : one('cw_tele', { variant: CW_TELE[o.kind] ?? 0, dur: o.dur });
      if (boss === 'reg') return one('reg_tele', { variant: REG_TELE[o.kind] ?? 0, dur: o.dur });
      if (foe === 'hanged' || foe === 'flayer' || foe === 'crier') return one(foe + '_tele', at(o));
      return one('eye_tele', at(o, { dur: (o && o.dur) || 0.5 }));
    case 'enemyShot':
      if (boss === 'reg') return one('reg_face');
      return one('cw_rivet');
    case 'sniper':
      if (boss === 'reg') return one(o.ev === 'scan' ? 'reg_scan' : 'reg_curtain');
      return one('sniper');
    case 'turretFire': {
      // Called with the projectile itself. Boss rivets and faces are voiced by their own calls.
      if (o && (o.rivet || o.face)) return [];
      const src = o && o.source;
      const f = foeOf(src);
      return one(f === 'crier' ? 'crier_fire' : 'eye_fire', at({ x: o && o.x, y: o && o.y }));
    }
    case 'hookFire': return one('hook_fire');
    case 'hookLatch': return foe === 'piston' ? one('piston_tele', at(o, { dur: o.dur })) : one('hook_latch');
    case 'hookArrive': return one('hook_arrive');
    case 'hookGrab': return one('hook_grab');
    case 'rocketFire': return foe === 'piston' ? one('piston_charge', at(o)) : one('rpg_fire');
    case 'pistol': return one('pistol');
    case 'machinegun': return one('machinegun');
    case 'menuMove': return one('menu_move');
    case 'menuSelect': return one(o && o.ev === 'pause' ? 'pause' : 'menu_select');
    case 'enemyHit': return one('foe_shot_hit', at(o));
    default: return SFX[name] ? one(name, at(o)) : [];
  }
}
