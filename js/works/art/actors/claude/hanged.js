// THE HANGED (h, wk_hanged; js/works/foes/extra.js: 14x16, drops on its chain when you stand
// under it). Drawn by Claude (MV-04) as the Carrier; kept as its own foe when the user chose the
// Astra cast as the default. The chain is probed up to the ceiling from wherever the body hangs, so
// it lengthens as the body drops. "Ready" (eyes open, the seam milk) is the shiver, the fall and the
// time it hangs low: the telegraph and the danger.
//
// Who: a porter from the upper floors, the one who carried the sacks of breath down to the sealed
// rooms when the pipes failed. The task: carry it. The body: he was sewn into the last sack and
// hung from the rail, and the sack breathes for him now; it swells and empties with the sim's own
// bob. His face is pressed into the cloth from inside, a relief of brow and open mouth; one hand
// is spread flat against the weave. Only his legs come out at the bottom, bare. A gold seam runs
// down the front to a brass valve: the touchable part, the place to strike. What remains: a paper
// tag tied to his big toe, the only thing anyone wrote down about him.
//
// Harmless, so no fire anywhere. When the player is inside the launch reach the face opens its
// eyes (milk) and the seam brightens to milk: a burst now will throw you. States: breathe (4
// swell levels), ready (in reach), hurt (milk flash). Dead/regrowing is not drawable (renderEnemy
// skips dead foes): see the hook request in dist/mv04/notes/actors.md.
import { registerActorPose } from '../../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../../actors.js';
import { P, paintPad, flashed, put, box, ink, gold, milk } from '../kit.js';
import { clampIndex } from '../../../../core/frames.js';
import { ENV_OPTS } from '../../../../env/env.js';
import { posTime } from '../pose-clock.js';

const W = 28, H = 46, CX = 14, CY = 18; // CY: sack centre = hitbox centre

// k: swell 0..3, ready: in reach
function carrier(k, ready) {
  return paintPad(W, H, { top: 2 }, b => {
    const rx = [7.5, 8, 8.5, 9][k], ry = [8, 8.5, 8.5, 9][k], top = 9, bot = CY + Math.round(ry) + 1;
    // hook and rope down to the gathered neck of the sack
    b.rect(CX - 1, 0, 3, 2, P.s).set(CX, 0, P.l).set(CX - 1, 2, P.s).set(CX - 1, 3, P.s);
    b.line(CX, 3, CX, 7, P.o, 1).set(CX, 4, P.e).set(CX, 6, P.e);
    // legs out of the bottom (far leg darker), feet pointed
    b.line(CX - 2, bot - 1, CX - 2, bot + 8, P.r, 2).line(CX - 2, bot - 1, CX - 2, bot + 7, P.p, 1);
    b.line(CX + 2, bot - 1, CX + 3, bot + 5, P.v, 2).line(CX + 3, bot + 5, CX + 2, bot + 9, P.v, 2);
    b.set(CX - 2, bot + 9, P.a).set(CX + 2, bot + 10, P.r);
    // the sack: a pear, gathered at the neck, heavy at the bottom; cloth lit from the upper left
    b.poly([CX - 2, top - 1, CX + 3, top - 1, CX + 4, top + 2, CX - 3, top + 2], P.e);
    b.oval(CX, CY + 1, rx, ry - 1, P.e);
    b.oval(CX, CY - 3, rx - 2, ry - 4, P.e);
    b.oval(CX + 2, CY + 3, rx - 1.5, ry - 2, P.o, true);
    b.oval(CX + 3, CY + 5, rx - 3, ry - 4, P.n, true);
    b.oval(CX - 2, CY - 1, rx - 4, ry - 4, P.q, true);
    // the drawstring
    b.rect(CX - 3, top + 1, 7, 1, P.n).set(CX + 4, top + 2, P.n).set(CX + 5, top + 3, P.o);
    // folds pulled by the weight (from the neck outward)
    b.line(CX - 2, top + 3, CX - 5, CY + 4, P.o, 1);
    b.line(CX + 3, top + 3, CX + 6, CY + 2, P.n, 1);
    // the face pressed into the cloth from inside: the weave stretched over brow, nose and an
    // open mouth, the sockets in shadow
    const fy = CY - 6 + (k >> 1), mo = ready ? 2 : k < 2 ? 1 : 0; // the mouth opens on the exhale
    b.stamp(CX - 4, fy, [
      '.qqqqqq.',
      'qqwqqwqq',
      'qnnqqnnq',
      'qooqqooq',
      '.qqqqqo.',
      '..qqqo..',
      '.qnnnnq.',
    ]);
    if (ready) b.rect(CX - 3, fy + 2, 2, 2, milk).rect(CX + 1, fy + 2, 2, 2, milk).set(CX - 2, fy + 3, ink).set(CX + 1, fy + 3, ink);
    b.rect(CX - 2, fy + 7, 4, mo, P.n).set(CX - 1, fy + 6, P.d).set(CX, fy + 6, P.d);
    if (mo) b.rect(CX - 1, fy + 6, 2, mo + 1, ink);
    b.rect(CX - 2, fy + 7 + mo, 4, 1, P.q).set(CX + 2, fy + 7 + mo, P.o);
    // a hand spread flat against the weave, from inside
    const hx = CX - Math.round(rx) + 1, hy = CY + 3;
    b.stamp(hx, hy, ['qnqnq', 'qnqnq', 'qqqqn', 'nqqqn', '.nqn.']);
    // the gold seam down the front and the brass valve (the place to strike)
    const sc = ready ? milk : gold;
    for (let y = CY + 4; y < bot - 1; y += 2) b.over(CX + 1, y, sc);
    b.rect(CX, CY + 5, 3, 2, sc).set(CX + 1, CY + 5, ink).set(CX + 2, CY + 6, ready ? gold : P.e);
    // the toe tag hangs on a thread
    b.set(CX - 2, bot + 11, ink).set(CX - 3, bot + 12, ink).rect(CX - 5, bot + 13, 3, 2, P.q).set(CX - 5, bot + 13, P.e);
    b.outline(ink);
    b.underside(ink);
  });
}

let F = null;
onInit(() => {
  F = { idle: [0, 1, 2, 3].map(k => carrier(k, false).canvas()), ready: [0, 1, 2, 3].map(k => carrier(k, true).canvas()) };
  F.hurt = flashed(carrier(3, true)).canvas();
});

// The sheet state/frame the Hanged draws (shared with the combat hurtbox, hitboxes.js).
export function hangedPose(e, opts = ENV_OPTS) {
  if (e.hurtT > 0 && !opts.reduceFlashes) return { state: 'hurt', frame: 0 };
  const s = Math.sin(posTime(e.animT) * 2.4), k = clampIndex(Math.round((s + 1) * 1.5), 4);
  const ready = e.state === 'shiver' || e.state === 'fall' || e.state === 'low';
  return ready ? { state: 'ready', frame: k } : { state: 'idle', frame: k };
}
FOES.wk_hanged = (g, e, world) => {
  if (!F) return false;
  const x = e.x + e.w / 2, y = e.y + e.h / 2;
  // the rail line up to the ceiling (read only): a chain of links in the metal ramp
  const lv = world && world.level;
  if (lv && lv.isSolidAt) {
    const end = Math.round(y) - CY + 1;
    let top = end;
    for (let n = 0; n < 240 && !lv.isSolidAt(x, top - 1); n++) top--;
    const len = end - top;
    if (len > 0) {
      box(g, ink, x - 1, top, 3, len);
      box(g, P.s, x, top, 1, len);
      for (let j = (Math.round(top) & 3); j < len; j += 4) box(g, P.c, x, top + j, 1, 1);
      box(g, P.s, x - 2, top, 5, 2);
    }
  }
  // The swell follows the sim's own breathing (y = spawnY + sin(animT*2.4)*1.5).
  const p = hangedPose(e);
  const img = p.state === 'hurt' ? F.hurt : (p.state === 'ready' ? F.ready : F.idle)[p.frame];
  put(g, img, x, y, false, CX, CY + 2);
  // Reduced-flashes hurt indicator (matches astra/cast.js show()): the full-body milk hurt frame
  // only draws without the setting; with it, the normal body plus this small mark.
  if (e.hurtT > 0 && ENV_OPTS.reduceFlashes) {
    const rx = Math.round(x), top = Math.round(e.y) - 3;
    box(g, milk, rx - 3, top, 6, 1);
    box(g, milk, rx - 1, top - 1, 2, 3);
  }
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../../actors.js).
sheet('wk_hanged', { group: 'foe', file: import.meta.url, hook: 'wk_hanged', ...listSheet(() => F && [...F.idle, ...F.ready, F.hurt], { idle: span(0, 3), ready: span(4, 7), hurt: [8] }, { anchor: { x: 14, y: 20, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_hanged', (e) => hangedPose(e));
