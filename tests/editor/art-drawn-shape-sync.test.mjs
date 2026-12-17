// Rows 201/206/208/213 (R-ANIM-16 / R-ART-ACTORS-1 r6 / R-GAMEPLAY-12) and row 216
// (R-PLAY-12): drawn-frame <-> shape-frame sync guard for EVERY actor, EVERY reachable pose and
// EVERY sheet frame (foes, bosses and the hero).
//
// SHAPE_DATA is fitted to the sheet frame (state, i) that the pose picker feeds hitboxes.js. The
// drawing hook must actually blit that same frame's pixels for the pose. For each actor we drive
// the real simulation pose inputs across every sheet state/frame (not a random sample), render the
// real drawing hook on the software canvas, record every canvas it blits, and require the sheet
// frame the shape provider selects to be among them (full RGBA equality, so colour-only frame
// aliases cannot hide a wrong frame). The guard also asserts it visited every sheet frame: a
// planted pose map that stops selecting a frame (e.g. Piston charge -> walk[0]) fails coverage
// even though the hook and shapes still agree with each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCast, allArtSheets } from '../../tools/works/art/cast.mjs';
import { shapeParts, sheetHurtBoxes, sheetAttackBoxes } from '../../js/entities/hitboxes.js';
import { ENV_OPTS } from '../../js/env/env.js';
import { EXTRA } from '../../js/chapter/extra-tuning.js';
import { FOES } from '../../js/chapter/enemy-tuning.js';
import { POSE_TUNING } from '../../js/chapter/pose-tuning.js';
import { SWORD } from '../../js/tuning.js';
import { choose, BRACE } from '../../js/entities/hero-pose.js';
import { crierPose, vesperPose } from '../../js/entities/actor-poses.js';
import { renderVesper, drawVesperBody } from '../../js/works/art/actors/vesper.js';
import { affineTarget } from '../../js/works/art/astra/affine-raster.js';
import { init as initB3, foes as b3Foes, drawBoss as b3DrawBoss } from '../../js/works/b3/b3.js';

const cast = await loadCast();
const sheets = allArtSheets(cast);
initB3();

// Full RGBA hash (cached per canvas object): two frames with the same silhouette but different
// colours (e.g. Crier mouth frames) are different frames.
const hashCache = new WeakMap();
function hashCanvas(cv) {
  if (!cv || !cv.width || !cv.height || !cv.data) return 'none';
  let h = hashCache.get(cv);
  if (h) return h;
  let v = 2166136261 >>> 0;
  const d = cv.data, n = d.length;
  for (let i = 0; i < n; i++) { v ^= d[i]; v = Math.imul(v, 16777619); }
  h = `${cv.width}x${cv.height}:${v >>> 0}`;
  hashCache.set(cv, h);
  return h;
}

// Record every canvas a drawing hook blits (drawImage sources) while calling the real hook with
// a canvas-2d-compatible stub. Pixel fills are not needed to tell which sheet frame is blitted,
// so the guard stays fast while exercising every pose/frame. fillRect/telegraph strokes do not
// count as the sheet frame.
function blitted(hook, args) {
  const seen = [];
  const gradient = { addColorStop() {} };
  const special = {
    drawImage(img) { if (img && img.width && img.height && img.data) seen.push(img); },
    createImageData(iw, ih) {
      const W = iw && typeof iw === 'object' ? iw.width : iw, H = iw && typeof iw === 'object' ? iw.height : ih;
      return { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
    },
    getImageData(x, y, iw, ih) { return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }; },
    putImageData() {},
    measureText() { return { width: 0 }; },
    createRadialGradient() { return gradient; },
    createLinearGradient() { return gradient; },
    getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
    getLineDash() { return []; },
  };
  const props = {
    canvas: { width: 260, height: 220 }, fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1,
    font: '', textAlign: 'left', textBaseline: 'alphabetic', globalCompositeOperation: 'source-over',
    lineCap: 'butt', lineJoin: 'miter', lineDashOffset: 0, shadowBlur: 0, shadowColor: 'transparent',
    imageSmoothingEnabled: false,
  };
  const ctx = new Proxy(props, {
    get(t, p) {
      if (p in t) return t[p];
      if (p in special) return special[p];
      if (typeof p === 'symbol') return undefined;
      return () => {};
    },
    set(t, p, v) { t[p] = v; return true; },
  });
  try {
    hook(ctx, ...args);
  } catch (e) {
    return { seen, error: e };
  }
  return { seen };
}

const matches = (seen, expected, hashExpected = hashCanvas(expected)) =>
  seen.includes(expected) || seen.some(c => hashCanvas(c) === hashExpected);

const baseFoe = (kind, over = {}) => ({
  kind, x: 100, y: 100, w: 20, h: 30, dir: 1, state: 'idle', t: 0, stateT: 0, animT: 0, hurtT: 0, stunT: 0,
  grabbed: false, grounded: true, vx: 0, vy: 0, clangT: 0, turnT: 0, smT: 0, sm: null, fireT: NaN, recoilT: 0,
  blinkT: 0, windT: 0.2, slashT: 0.2, cleaveT: 0.2, upperT: 0.2, waveT: 0.2, slamT: 0.2, bashT: 0.2,
  plungeLandT: 0, impact: false, cut: 'cleave', after: 'move', bank: 0, hot: false,
  pb: { state: 'rest', t: 0 }, notes: [], homeX: 100, homeY: 80, trails: [], jets: [], targetX: 160, targetY: 120,
  ...over,
});

// ---- deterministic pose inputs per foe: one per reachable sheet frame -------------------------
const W0 = { t: 0, player: null, level: null };
const foeInputs = {};

foeInputs.wk_salvager = () => [
  ...Array.from({ length: 8 }, (_, i) => ({ e: baseFoe('wk_salvager', { state: 'run', vx: 30, animT: (i + 0.5) / 14 }), world: W0 })),
  { e: baseFoe('wk_salvager', { state: 'run', hurtT: 0.1 }), world: W0 }, // state 'hurt' (raw 8, blinked-on hit)
  { e: baseFoe('wk_salvager', { state: 'charge' }), world: W0 }, // air[0]
  { e: baseFoe('wk_salvager', { state: 'alert' }), world: W0 }, // alert[0]
  { e: baseFoe('wk_salvager', { state: 'idle', grounded: true, vx: 0, animT: 0.75 }), world: W0 }, // idle[1] (raw 13)
  { e: baseFoe('wk_salvager', { state: 'windup', stateT: 0.05 }), world: W0 }, // windup[0]
  { e: baseFoe('wk_salvager', { state: 'windup', stateT: 0.15 }), world: W0 }, // windup[1]
  { e: baseFoe('wk_salvager', { hurtT: 0.2 }), world: W0 }, // hit (showHit flash frame)
];
foeInputs.wk_tracker = () => [
  ...Array.from({ length: 8 }, (_, i) => ({ e: baseFoe('wk_tracker', { state: 'idle', animT: (i + 0.5) / 8 }), world: { t: 0, player: null } })),
  ...Array.from({ length: 8 }, (_, i) => ({ e: baseFoe('wk_tracker', { state: 'chase', animT: (i + 0.5) / 14 }), world: { t: 0, player: { x: 110, y: 110, w: 8, h: 14 } } })),
  { e: baseFoe('wk_tracker', { stunT: 0.2 }), world: { t: 0, player: null } }, // shut
  { e: baseFoe('wk_tracker', { hurtT: 0.2 }), world: { t: 0, player: null } }, // hit
];
foeInputs.wk_choir = () => [
  ...Array.from({ length: 8 }, (_, i) => ({ e: baseFoe('wk_choir', { state: 'advance', vx: 10, animT: (i + 0.5) / 20 }), world: W0 })),
  { e: baseFoe('wk_choir', { turnT: FOES.bulwark.turnDelay * 0.2 }), world: W0 }, // look[0]
  { e: baseFoe('wk_choir', { turnT: -1 }), world: W0 }, // yank[0]
  { e: baseFoe('wk_choir', { clangT: 1 }), world: W0 }, // clang[0]
  { e: baseFoe('wk_choir', { stunT: 0.2 }), world: W0 }, // look[1] (raw 9)
  { e: baseFoe('wk_choir', { hurtT: 0.2 }), world: W0 }, // hit
];
{
  // carrier: one animT per drawn pose index 0..3 for both breathe (far) and ready (near)
  const animTs = [
    (3 * Math.PI / 2) / 2.4, // index 0
    (7 * Math.PI / 6) / 2.4, // index 1
    (Math.PI / 6) / 2.4, // index 2
    (Math.PI / 2) / 2.4, // index 3
  ];
  const near = { t: 0, player: { x: 96, y: 108, w: 8, h: 14 } }; // at the carrier centre, inside FOES.pod.reach
  foeInputs.wk_carrier = () => animTs.flatMap(animT => [
    { e: baseFoe('wk_carrier', { state: 'idle', animT }), world: W0 },
    { e: baseFoe('wk_carrier', { state: 'ready', animT }), world: near },
  ]).concat([{ e: baseFoe('wk_carrier', { hurtT: 0.2 }), world: W0 }]);
}
foeInputs.wk_piston = () => [
  ...Array.from({ length: 4 }, (_, i) => ({ e: baseFoe('wk_piston', { state: 'patrol', vx: 10, animT: (i + 0.5) / 8 }), world: W0 })),
  { e: baseFoe('wk_piston', { state: 'windup', animT: 0.5 / 14 }), world: W0 },
  { e: baseFoe('wk_piston', { state: 'windup', animT: 1.5 / 14 }), world: W0 },
  { e: baseFoe('wk_piston', { state: 'charge' }), world: W0 },
  { e: baseFoe('wk_piston', { state: 'stunned' }), world: W0 },
  { e: baseFoe('wk_piston', { state: 'up', sm: 'up', smT: 0.2 }), world: W0 },
  { e: baseFoe('wk_piston', { state: 'up', sm: 'up', smT: 0.5 }), world: W0 },
  { e: baseFoe('wk_piston', { hurtT: 0.2 }), world: W0 },
];
{
  // hanged: k = clampIndex(round((sin(animT*2.4)+1)*1.5), 4) -> k=0..3
  const animTs = [
    (3 * Math.PI / 2) / 2.4, // sin -1 -> 0
    (7 * Math.PI / 6) / 2.4, // sin -.5 -> 1
    (Math.PI / 6) / 2.4, // sin .5 -> 2
    (Math.PI / 2) / 2.4, // sin 1 -> 3
  ];
  foeInputs.wk_hanged = () => [
    ...animTs.map(animT => ({ e: baseFoe('wk_hanged', { state: 'breathe', animT }), world: W0 })),
    ...animTs.map(animT => ({ e: baseFoe('wk_hanged', { state: 'shiver', animT }), world: W0 })),
    { e: baseFoe('wk_hanged', { hurtT: 0.2 }), world: W0 },
  ];
}
foeInputs.wk_flayer = () => [
  ...Array.from({ length: 4 }, (_, i) => ({ e: baseFoe('wk_flayer', { state: 'drift', animT: (i + 0.5) / 8 }), world: W0 })),
  ...Array.from({ length: 2 }, (_, i) => ({ e: baseFoe('wk_flayer', { state: 'stare', animT: (i + 0.5) / 16 }), world: W0 })),
  { e: baseFoe('wk_flayer', { state: 'lunge' }), world: W0 },
  { e: baseFoe('wk_flayer', { state: 'spent' }), world: W0 },
  ...Array.from({ length: 2 }, (_, i) => ({ e: baseFoe('wk_flayer', { state: 'drift', sm: 'needles', animT: (i + 0.5) / 12 }), world: W0 })),
  { e: baseFoe('wk_flayer', { hurtT: 0.2 }), world: W0 },
];
foeInputs.wk_crier = () => {
  // crierPose mixes mouth (2.5 Hz), hands (0.5 Hz) and bubble (3 Hz) on animT + spawnX phase.
  // Pick one deterministic input per one of the 48 call frames by searching that small grid.
  const out = [], seen = new Set();
  for (let k = 0; k < 2000 && seen.size < 48; k++) for (let j = 0; j < 50 && seen.size < 48; j++) {
    const animT = k * 0.01, spawnX = j * 10;
    const p = crierPose(baseFoe('wk_crier', { state: 'call', animT, spawnX }));
    if (!seen.has(p.frame)) { seen.add(p.frame); out.push({ e: baseFoe('wk_crier', { state: 'call', animT, spawnX }), world: W0 }); }
  }
  out.push({ e: baseFoe('wk_crier', { hurtT: 0.2 }), world: W0 });
  return out;
};
{
  const SPECS = {
    wk_cantor: [{ kind: 'cantor', fps: { watch: 6, _: 12 }, once: { chant: 'chant', release: 'release' }, local: {} }, [['watch', 'fps'], ['chant', 'once'], ['release', 'once'], ['rest', 'fps']]],
    wk_censer: [{ kind: 'censer', fps: { watch: 6, _: 11 }, once: { windup: 'windup', swing: 'swing' }, local: {} }, [['watch', 'fps'], ['stalk', 'fps'], ['windup', 'once'], ['swing', 'once'], ['recover', 'fps']]],
    wk_mimic: [{ kind: 'mimic', fps: { _: 7 }, once: { rattle: 'rattle', burst: 'burst' }, local: { closing: null } }, [['sealed', 'fps'], ['rattle', 'once'], ['burst', 'once'], ['open', 'fps']]],
    wk_veil: [{ kind: 'veil', fps: { watch: 6, _: 12 }, once: { mark: 'mark' }, local: { dive: 12 } }, [['watch', 'fps'], ['stalk', 'fps'], ['mark', 'once'], ['dive', 'local'], ['spent', 'fps']]],
    wk_spindle: [{ kind: 'spindle', fps: { watch: 6, _: 11 }, once: { aim: 'aim', volley: 'volley' }, local: {} }, [['watch', 'fps'], ['weave', 'fps'], ['aim', 'once'], ['volley', 'once'], ['spent', 'fps']]],
    wk_reaver: [{ kind: 'reaver', fps: { stalk: 13, _: 7 }, once: { poise: 'poise', cleave: 'cleave' }, local: {} }, [['watch', 'fps'], ['stalk', 'fps'], ['poise', 'once'], ['cleave', 'once'], ['recover', 'fps']]],
    wk_moth: [{ kind: 'moth', fps: { watch: 7, _: 13 }, once: { seal: 'seal', burst: 'burst' }, local: {} }, [['watch', 'fps'], ['flutter', 'fps'], ['seal', 'once'], ['burst', 'once'], ['spent', 'fps']]],
    wk_kiln: [{ kind: 'kiln', fps: { scuttle: 11, _: 7 }, once: { stoker: 'stoker', erupt: 'erupt' }, local: {} }, [['watch', 'fps'], ['scuttle', 'fps'], ['stoker', 'once'], ['erupt', 'once'], ['vent', 'fps']]],
    wk_lantern: [{ kind: 'lantern', fps: { watch: 6, _: 12 }, once: { toll: 'toll', flare: 'flare' }, local: {} }, [['watch', 'fps'], ['drift', 'fps'], ['toll', 'once'], ['flare', 'once'], ['dim', 'fps']]],
  };
  for (const [kind, [spec, states]] of Object.entries(SPECS)) {
    foeInputs[kind] = () => {
      const out = [];
      for (const [state, mode] of states) for (let i = 0; i < 8; i++) {
        const e = baseFoe(kind, { state });
        if (mode === 'once') {
          const dur = typeof spec.once[state] === 'string' ? EXTRA[spec.kind][spec.once[state]] : spec.once[state];
          e.t = dur * (i + 0.5) / 8;
        } else if (mode === 'local') e.t = (i + 0.5) / spec.local[state];
        else e.animT = (i + 0.5) / (spec.fps[state] ?? spec.fps._ ?? 8);
        out.push({ e, world: W0 });
      }
      if (kind === 'wk_mimic') {
        // closing: open state after EXTRA.mimic.open - 0.2; mimicPose switches to the closing
        // frames on e.t (onceFrame over the last 0.2 s of the open window).
        const closeAt = EXTRA.mimic.open - 0.2;
        for (let i = 0; i < 8; i++) out.push({ e: baseFoe('wk_mimic', { state: 'open', t: closeAt + (i + 0.5) * 0.2 / 8 }), world: W0 });
      }
      return out;
    };
  }
}
foeInputs.wk_pallbearer = () => {
  const out = [];
  const fps = [6, 10, 10, 10];
  ['rest', 'awaken', 'cry', 'sink'].forEach((state, si) => {
    for (let i = 0; i < 8; i++) out.push({ e: baseFoe('wk_pallbearer', { state, pb: { state, t: (i + 0.5) / fps[si] } }), world: W0 });
  });
  return out;
};
foeInputs.wk_oculist = () => {
  const out = [];
  for (const state of ['hover', 'warn', 'attack', 'recover']) {
    for (let i = 0; i < 7; i++) out.push({ e: baseFoe('wk_oculist', { state, bank: (i - 3) / 3, animT: 0.1, stateT: 0.1 }), world: W0 });
  }
  return out;
};
foeInputs.wk_hound = () => [
  ...Array.from({ length: 4 }, (_, i) => ({ e: baseFoe('wk_hound', { state: 'stalk', animT: (i + 0.5) / 2 }), world: W0 })),
  ...Array.from({ length: 6 }, (_, i) => ({ e: baseFoe('wk_hound', { state: 'stalk', x: 10 + (i + 0.5) * 3, w: 0, vx: 30, dir: 1 }), world: W0 })),
  ...Array.from({ length: 4 }, (_, i) => ({ e: baseFoe('wk_hound', { state: 'rush', x: 10 + (i + 0.5) * 9, w: 0, vx: 60, dir: 1 }), world: W0 })),
  ...Array.from({ length: 8 }, (_, i) => ({ e: baseFoe('wk_hound', { state: 'crouch', t: EXTRA.hound.crouch * (i + 0.5) / 8 }), world: W0 })),
  // All four leap phases of the nav arc: early rise, late rise, early fall, late fall.
  { e: baseFoe('wk_hound', { state: 'stalk', grounded: false, vy: -180, _navLeap: { mode: 'leap', t: 0.05 } }), world: W0 },
  { e: baseFoe('wk_hound', { state: 'stalk', grounded: false, vy: -45, _navLeap: { mode: 'leap', t: 0.20 } }), world: W0 },
  { e: baseFoe('wk_hound', { state: 'stalk', grounded: false, vy: 15, _navLeap: { mode: 'leap', t: 0.27 } }), world: W0 },
  { e: baseFoe('wk_hound', { state: 'stalk', grounded: false, vy: 150, _navLeap: { mode: 'leap', t: 0.42 } }), world: W0 },
  { e: baseFoe('wk_hound', { state: 'stalk', grounded: false, vy: -120 }), world: W0 }, // bare rising -> 0
  { e: baseFoe('wk_hound', { state: 'stalk', grounded: false, vy: 80 }), world: W0 }, // bare falling -> 1
  ...Array.from({ length: 4 }, (_, i) => ({ e: baseFoe('wk_hound', { state: 'recover', t: (i + 0.5) / 2 }), world: W0 })),
];
foeInputs.wk_revenant = () => {
  const out = [];
  const add = over => out.push({ e: baseFoe('wk_revenant', over), world: W0 });
  for (let i = 0; i < 4; i++) add({ state: 'walk', vx: 20, animT: (i + 0.5) / 7 });
  add({ state: 'rest' }); // 4
  add({ state: 'blinkOut', blinkT: 0.4, stateT: 0.05 }); // 5
  add({ state: 'blinkOut', blinkT: 0.4, stateT: 0.3 }); // 6
  add({ state: 'blinkIn' }); // 7
  const cuts = ['cleave', 'rise', 'thrust', 'sweep', 'rend'];
  const winds = { cleave: [13, 21, 8], rise: [22, 23], thrust: [30, 31], sweep: [35], rend: [13, 40] };
  for (const cut of cuts) {
    const ws = winds[cut];
    for (let j = 0; j < ws.length; j++) {
      add({ state: 'slashWind', cut, stateT: 0.2 * (j + 0.5) / ws.length, windT: 0.2 });
    }
  }
  add({ state: 'aim' }); // 10
  add({ state: 'beam' }); // 11
  add({ stunT: 0.2 }); // 12
  const swings = { cleave: [16, 17, 18, 19, 20], rise: [24, 25, 26, 27, 28], thrust: [32, 33], sweep: [36, 37, 38, 39, 36], rend: [41, 42] };
  for (const cut of cuts) {
    const sf = swings[cut];
    for (let j = 0; j < sf.length; j++) add({ state: 'slash', cut, stateT: 0.2 * (j + 0.5) / sf.length, slashT: 0.2 });
  }
  const afters = { cleave: 14, rise: 29, thrust: 34, sweep: 36, rend: 43 };
  for (const cut of cuts) {
    add({ state: 'recover', cut, after: 'slash', stateT: 0.05 }); // f[0] follow-through
    add({ state: 'recover', cut, after: 'slash', stateT: 0.2 }); // 15 held
    add({ state: 'recover', cut, after: 'slash', stateT: 0.5 }); // 4 recovered
  }
  add({ hurtT: 0.2 }); // hit
  return out;
};
foeInputs.wk_crucible = () => {
  const out = [];
  const add = over => out.push({ e: baseFoe('wk_crucible', over), world: W0 });
  const spanN = (state, n, durField, dur, extra = {}) => {
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      add({ state, ...extra, ...(durField ? { [durField]: dur } : {}), stateT: dur * k });
    }
  };
  // Strike poses run on uneven timing (cruciblePose's strikeFrame): one sample inside each frame's band.
  const strikeK = [0.03, 0.1, 0.2, 0.4, 0.6, 0.9];
  const strike = (state, n, durField, dur, extra = {}) => {
    for (const k of strikeK.slice(0, n)) add({ state, ...extra, [durField]: dur, stateT: dur * k });
  };
  for (let i = 0; i < 6; i++) add({ state: 'patrol', vx: 30, animT: (i + 0.5) / 9 });
  for (let i = 0; i < 4; i++) add({ state: 'guard', stateT: (i + 0.5) / 10 });
  spanN('bash', 4, 'bashT', 0.24);
  spanN('cleaveWind', 4, 'windT', 0.26);
  strike('cleave', 6, 'cleaveT', 0.23);
  // The cleave combo's second and third cuts draw their own poses (returnWind/returnCut, finishWind/finishCut).
  for (const combo of [1, 2]) {
    spanN('cleaveWind', 4, 'windT', 0.26, { combo });
    strike('cleave', 6, 'cleaveT', 0.23, { combo });
  }
  spanN('upperWind', 3, 'windT', 0.22);
  strike('upper', 5, 'upperT', 0.28);
  spanN('leapWind', 3, 'windT', 0.24);
  for (let i = 0; i < 4; i++) add({ state: 'leap', stateT: (i + 0.5) / 10 });
  add({ state: 'plunge', impact: false });
  for (let i = 1; i < 4; i++) add({ state: 'plunge', impact: true, plungeLandT: (i - 1 + 0.5) / 15 });
  add({ state: 'plunge', impact: true, plungeLandT: 0.25 });
  spanN('waveSlashWind', 4, 'windT', 0.34);
  strike('waveSlash', 5, 'waveT', 0.30);
  spanN('slamWind', 5, 'windT', 0.40);
  spanN('slam', 5, 'slamT', 0.28);
  // The Forge Crown reuses the slam poses.
  spanN('crownWind', 5, 'windT', 0.40);
  spanN('crown', 5, 'slamT', 0.28);
  return out;
};
{
  // Lookout: eyePose frames 0..6 (frame 6 is the showHit flash frame)
  const tele = FOES.sentry.telegraph;
  foeInputs.wk_eye = () => {
    const inputs = [{ e: baseFoe('wk_eye', { state: 'watch', fireT: NaN }), world: { t: 0.2, player: null } }];
    for (const i of [1, 2, 3]) {
      const ratio = (i - 0.5) / 3; // floor(ratio*3) -> 0,1,2 => frame 1,2,3
      inputs.push({ e: baseFoe('wk_eye', { state: 'watch', fireT: tele * (1 - ratio) }), world: { t: 0.2, player: null } });
    }
    inputs.push({ e: baseFoe('wk_eye', { state: 'watch', fireT: NaN, recoilT: 0.1 }), world: { t: 0.2, player: null } });
    inputs.push({ e: baseFoe('wk_eye', { state: 'watch', fireT: NaN, hurtT: 0.1 }), world: { t: 0.2, player: null } });
    inputs.push({ e: baseFoe('wk_eye', { state: 'watch', fireT: NaN, hurtT: 0.2 }), world: { t: 0.2, player: null } });
    return inputs;
  };
}

// Sheet entries the game's pose picker never selects. Every entry is either an alias slice of
// another state's frames (checked to resolve to a visited canvas) or a currently undrawn frame
// (its shapes are still fitted and the art-sheets test checks its pixels). The guard asserts the
// computed missing list equals this list exactly, so new gaps fail and the list cannot silently
// grow or shrink.
const aliasStateKeys = (sheet, states) => {
  const out = [];
  for (const st of states) for (let i = 0; i < (sheet.states[st] || 0); i++) out.push(`${st}[${i}]`);
  return out;
};
const UNREACHABLE = {
  wk_salvager: { keys: ['idle[0]'], reason: 'idle[0] is raw frame 10, drawn as alert[0] (same canvas)' },
  wk_crier: {
    keys: [...aliasStateKeys(sheets.wk_crier, ['call', 'warn', 'bubble'])],
    reason: 'call/warn/bubble are alias slices of the 48 all frames; crierPose only selects all/hurt',
  },
  wk_revenant: {
    keys: [...aliasStateKeys(sheets.wk_revenant, ['walk', 'cleave', 'rise', 'thrust', 'sweep', 'rend']), 'all[9]'],
    reason: 'walk/cleave/rise/thrust/sweep/rend are alias slices of all; all[9] is a proven spare (aliased to swing frame 18, never baked on its own)',
  },
  wk_crucible: { keys: aliasStateKeys(sheets.wk_crucible, ['dead']), reason: 'dead frames are drawn by the dead hook, not a live pose' },
};

function checkFoe(kind, inputs) {
  const sh = sheets[kind];
  const hook = cast.FOES[kind];
  assert.ok(sh && hook, `${kind}: has a sheet and a drawing hook`);
  const visited = new Set();
  const hashes = new Map();
  const statesSeen = new Set();
  for (let n = 0; n < inputs.length; n++) {
    const { e, world } = inputs[n];
    const parts = shapeParts(e, world);
    const p = parts.find(q => q && q.sheet === kind) || parts[0];
    assert.equal(p && p.sheet, kind, `${kind} input ${n}: shape provider selects its own sheet (${p && p.sheet})`);
    const cv = sh.frame(p.state, p.frame);
    assert.ok(cv && cv.width > 0, `${kind} input ${n}: shape state ${p.state}[${p.frame}] is a real sheet frame`);
    const res = blitted(hook, [e, world, world.t, { deadT: 0, bornT: Infinity }]);
    assert.equal(res.error, undefined, `${kind} ${p.state}[${p.frame}] input ${n}: drawing hook renders: ${res.error && res.error.message}`);
    const wantHash = hashCanvas(cv);
    assert.ok(matches(res.seen, cv, wantHash), `${kind} ${p.state}[${p.frame}] input ${n}: hook blits the shape sheet frame (seen ${res.seen.length} canvases)`);
    visited.add(`${p.state}[${p.frame}]`);
    statesSeen.add(p.state);
    hashes.set(`${p.state}[${p.frame}]`, wantHash);
  }
  // Coverage: every sheet state x frame either visited (and synced above) or in UNREACHABLE.
  const all = [];
  for (const [st, n] of Object.entries(sh.states)) for (let i = 0; i < n; i++) all.push(`${st}[${i}]`);
  const allowed = UNREACHABLE[kind] ? UNREACHABLE[kind].keys : [];
  const missing = all.filter(k => !visited.has(k));
  assert.deepEqual(missing.slice().sort(), allowed.slice().sort(),
    `${kind}: visited every sheet frame except the documented unreachable ones (missing ${missing.join(', ')})`);
  // Every alias/spare allowlist frame must resolve to a canvas actually checked in sync (no
  // unchecked frame, and no dead spare baked as its own drawing: all[9] is frame 18).
  const deadHookChecked = new Set(kind === 'wk_crucible' ? allowed : []);
  const checkedHashes = new Set(hashes.values());
  for (const k of allowed) {
    if (deadHookChecked.has(k)) continue;
    const [st, i] = k.replace(/\]$/, '').split('[');
    assert.ok(checkedHashes.has(hashCanvas(sh.frame(st, +i))), `${kind} ${k}: alias/spare frame resolves to a checked drawn frame`);
  }
  // The diegetic hit poses use the sheet's own hit frame: every sheet frame has fitted shapes.
  for (const k of all) {
    const [st, i] = k.replace(/\]$/, '').split('[');
    assert.ok(sheetHurtBoxes(kind, st, +i).length > 0, `${kind} ${k}: has fitted hurt shapes`);
  }
  return { visited: visited.size, total: all.length, allowed: allowed.length };
}

test('every foe: the drawing hook blits the exact sheet frame its shapes select, for every reachable pose and frame (rows 201/206/208/213/216)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const kinds = Object.keys(foeInputs);
    assert.ok(kinds.length >= 23, 'every foe actor kind is covered');
    let total = 0, visited = 0;
    for (const kind of kinds) {
      if (kind === 'wk_pallbearer' || kind === 'wk_eye') continue; // sheet-only / B3 art: checked below
      const inputs = foeInputs[kind]();
      assert.ok(inputs.length > 0, `${kind}: has deterministic pose inputs`);
      const r = checkFoe(kind, inputs);
      total += r.total; visited += r.visited;
    }
    // The full cast is checked, not a sample: every foe sheet kind (including the sheet-only
    // Pallbearer and the B3 Lookout covered by their own checks) must have a pose input table.
    for (const [kind, sh] of Object.entries(sheets)) {
      if (sh.group === 'foe') assert.ok(foeInputs[kind], `${kind}: has an exhaustive pose input table`);
    }
    assert.ok(visited > 0 && total >= visited, `visited ${visited} reachable foe sheet frames of ${total}`);
  } finally { Object.assign(ENV_OPTS, saved); }
});

// ---- bosses -----------------------------------------------------------------------------------
const A = { floorY: 160, left: 0, right: 400, width: 400, floorRow: 9, kx: 100, ky: 40 };
const baseSt = (over = {}) => ({
  A, bx: 100, cx: 100, cy: 80, face: 1, phase: 1, t: 0.2, castT: 0.2, flash: 0, active: true, levels: [],
  open: false, windowDmg: 0, hot: false, ceilY: 24, state: 'rest', body: { x: 90, y: 70, w: 20, h: 30 },
  home: { x: 90, y: 70 }, by: 80, wx: 150, wy: 110, sweeps: 0, target: 180, locked: false, seams: [], rec: null,
  echo: null, mark: null, waves: [], levelHp: {}, stunned: 0, cast: 0, censer: 0, lance: 0, shock: 0, saw: null,
  ...over,
});
const bossWorld = { t: 0, player: { x: 140, y: 140, w: 8, h: 14 }, level: null };

// R-ART-ACTORS-2 (round 7): every boss sheet checked below is recorded, and the boss test then
// requires every registered boss-group sheet to be in it, so a newly registered boss sheet cannot
// pass unvisited.
const checkedBossSheets = new Set();
function checkBoss(label, kind, inputs, call) {
  checkedBossSheets.add(kind);
  const sh = sheets[kind];
  assert.ok(sh && call, `${label}: sheet and drawing hook exist`);
  const visited = new Set();
  for (let n = 0; n < inputs.length; n++) {
    const { e, world } = inputs[n];
    const parts = shapeParts(e, world);
    const own = parts.filter(p => p && p.sheet === kind);
    assert.ok(own.length > 0, `${label} input ${n}: shape provider returns a ${kind} part`);
    const res = blitted(call, [world, e.boss, world.t]);
    assert.equal(res.error, undefined, `${label} input ${n}: drawing hook renders: ${res.error && res.error.message}`);
    for (const p of own) {
      const cv = sh.frame(p.state, p.frame);
      assert.ok(cv && cv.width > 0, `${label} input ${n}: sheet frame ${p.state}[${p.frame}] exists`);
      assert.ok(matches(res.seen, cv), `${label} ${p.state}[${p.frame}] input ${n}: hook blits the shape sheet frame`);
      visited.add(`${p.state}[${p.frame}]`);
    }
  }
  const all = [];
  for (const [st, n] of Object.entries(sh.states)) for (let i = 0; i < n; i++) all.push(`${st}[${i}]`);
  const allowed = UNREACHABLE[kind] ? UNREACHABLE[kind].keys : [];
  const missing = all.filter(k => !visited.has(k));
  assert.deepEqual(missing.slice().sort(), allowed.slice().sort(), `${label}: visited every sheet frame except documented unreachable (${missing.join(', ')})`);
  for (const k of all) {
    const [st, i] = k.replace(/\]$/, '').split('[');
    assert.ok(sheetHurtBoxes(kind, st, +i).length > 0, `${label} ${k}: has fitted shapes`);
  }
  return { visited: visited.size, total: all.length };
}

test('every boss: the drawing hook blits the exact sheet frame its shapes select, for every reachable pose and frame (rows 201/206/208/213)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    let visited = 0, total = 0;
    const feed = (label, kind, inputs, call) => { const r = checkBoss(label, kind, inputs, call); visited += r.visited; total += r.total; };
    const bossHook = name => (g, ...args) => cast.BOSSES[name](g, ...args);

    // Abbess: hover/drift/toll/cast/spent/bare x 8 frames
    {
      const inputs = [];
      for (let i = 0; i < 8; i++) {
        const t = (i + 0.5) / 8;
        for (const [state, over] of [
          ['rest', { state: 'rest', t }], ['drift', { state: 'drift', t }],
          ['halo_tele', { state: 'halo_tele', t: (i + 0.5) / 12 }], // toll loops on the 12 fps hot clock
          ['dying', { state: 'dying', t }], ['bare', { state: 'bare', t }],
        ]) {
          const st = baseSt(over);
          inputs.push({ e: { kind: 'ab_body', x: 90, y: 70, w: 24, h: 30, boss: st }, world: { ...bossWorld, t: 0.2 } });
        }
        const ct = POSE_TUNING.abbess.chimeAfter * t;
        inputs.push({ e: { kind: 'ab_body', x: 90, y: 70, w: 24, h: 30, boss: baseSt({ state: 'chime', t: 0.2, castT: ct }) }, world: { ...bossWorld, t: 0.2 } });
      }
      feed('abbess', 'abbess', inputs, bossHook('abbess'));
    }
    // Matron: lunge plays its 8 frames once across the lunge's 0.2 s state (onceFrame like slam).
    {
      const inputs = [];
      for (let i = 0; i < 8; i++) {
        for (const [state, fps] of [['rest', 10], ['creep', 9], ['thread_tele', 10], ['dying', 10]]) {
          const t = (i + 0.5) / fps;
          const st = baseSt({ state, t });
          inputs.push({ e: { kind: 'mt_body', x: 90, y: 70, w: 24, h: 30, boss: st }, world: { ...bossWorld, t } });
        }
        const lt = POSE_TUNING.matron.lungeHot * (i + 0.5) / 8;
        const st = baseSt({ state: 'lunge', t: lt });
        inputs.push({ e: { kind: 'mt_body', x: 90, y: 70, w: 24, h: 30, boss: st }, world: { ...bossWorld, t: lt } });
      }
      feed('matron', 'matron', inputs, bossHook('matron'));
    }
    // Weighmaster
    {
      const inputs = [];
      for (let i = 0; i < 8; i++) {
        const t = (i + 0.5) / 10;
        for (const state of ['rest', 'tithe_tele', 'dying', 'walk']) {
          const st = baseSt({ state, t });
          inputs.push({ e: { kind: 'wm_body', x: 90, y: 70, w: 24, h: 30, boss: st }, world: { ...bossWorld, t } });
        }
        const ct = POSE_TUNING.weighmaster.titheSlam * (i + 0.5) / 8;
        inputs.push({ e: { kind: 'wm_body', x: 90, y: 70, w: 24, h: 30, boss: baseSt({ state: 'slam', t: ct }) }, world: { ...bossWorld, t: ct } });
      }
      feed('weighmaster', 'weighmaster', inputs, bossHook('weighmaster'));
    }
    // Scrivener
    {
      const inputs = [];
      for (let i = 0; i < 8; i++) {
        for (const [state, fps] of [['rest', 8], ['write', 8], ['cast', 10], ['walk', 8], ['dying', 8]]) {
          const t = (i + 0.5) / fps;
          const st = baseSt({ state, t });
          inputs.push({ e: { kind: 'sc_body', x: 90, y: 70, w: 24, h: 30, boss: st }, world: { ...bossWorld, t } });
        }
      }
      feed('scrivener', 'scrivener', inputs, bossHook('scrivener'));
    }
    // Registrar: wings1/2/3 x 3 flex frames + core 0..5 + faces 0..1
    {
      const inputs = [];
      const flexT = [Math.PI / 2, 0, Math.PI / 6]; // flex 0, 1, 2 at the normal 3 rad/s clock
      for (const ph of [1, 2, 3]) {
        for (const tt of flexT) {
          const st = baseSt({ name: 'registrar', phase: ph, state: 'rest', t: tt });
          inputs.push({ e: { kind: 'reg_core', x: 88, y: 68, w: 24, h: 24, boss: st }, world: { ...bossWorld, t: tt } });
        }
      }
      for (const [state, over, tt] of [
        ['dormant', { active: false }, 0.2], ['rest', {}, 0.2], ['halo_tele', {}, 0.2],
        ['rest', { open: true }, 0.2], ['dead', {}, 0.2], ['rest', { flash: 1 }, 0.2],
      ]) {
        const st = baseSt({ name: 'registrar', phase: 1, state, ...over });
        inputs.push({ e: { kind: 'reg_core', x: 88, y: 68, w: 24, h: 24, boss: st }, world: { ...bossWorld, t: tt } });
      }
      feed('registrar', 'registrar', inputs, bossHook('registrar'));
    }
    // Clerk: phase1/2/3 x 7 eye/flash/open frames + quill 0..2 + dead
    {
      const inputs = [];
      for (const ph of [1, 2, 3]) {
        for (const [state, over, tt] of [
          ['dormant', { active: false }, 0.2], ['rest', {}, 0.2], ['halo_tele', {}, 0.2], ['transition', {}, 0.2],
          ['rest', { open: true }, 0.2], ['rest', { flash: 1 }, 0.2], ['rest', { open: true, flash: 1 }, 0.2],
        ]) {
          const st = baseSt({ name: 'clerk', phase: ph, state, ...over });
          inputs.push({ e: { kind: 'reg_core', x: 88, y: 68, w: 24, h: 24, boss: st }, world: { ...bossWorld, t: tt } });
        }
        for (let qf = 0; qf < 3; qf++) {
          const tt = (qf + 0.5) / 4;
          const st = baseSt({ name: 'clerk', phase: ph, state: 'rest' });
          inputs.push({ e: { kind: 'reg_core', x: 88, y: 68, w: 24, h: 24, boss: st }, world: { ...bossWorld, t: tt } });
        }
      }
      inputs.push({ e: { kind: 'reg_core', x: 88, y: 68, w: 24, h: 24, boss: baseSt({ name: 'clerk', state: 'dead' }) }, world: { ...bossWorld, t: 0 } });
      feed('clerk', 'clerk', inputs, bossHook('clerk'));
    }
    // Counterweight B3: body frames 0..4 and weight frames 0..1
    {
      const states = [
        baseSt({ state: 'rest', phase: 1, open: false, flash: 0, hot: false }), // body 0, weight 0
        baseSt({ state: 'transition', phase: 1, open: false, flash: 0, hot: false }), // body 1
        baseSt({ state: 'rivet_fire', phase: 1, open: false, flash: 0, hot: false }), // body 2
        baseSt({ state: 'rest', phase: 1, open: true, flash: 0, hot: false }), // body 3
        baseSt({ state: 'rest', phase: 1, open: false, flash: 1, hot: false }), // body 4
        baseSt({ state: 'rest', phase: 1, open: false, flash: 0, hot: true }), // body 2, weight 1
      ];
      const call = (g, w, st, t) => b3DrawBoss(g, w, st, t);
      for (const [kind, filter] of [['counterweight-body', 'body'], ['counterweight-weight', 'weight']]) {
        const inputs = states.map(st => ({ e: { kind: filter === 'body' ? 'cw_body' : 'cw_weight', x: 90, y: 90, w: 20, h: 20, boss: st }, world: { ...bossWorld, t: 0.2 } }));
        const r = checkBoss(kind, kind, inputs, call);
        visited += r.visited; total += r.total;
      }
    }
    // Lookout: all 7 palm poses (0..5 and the showHit flash frame 6)
    {
      const inputs = foeInputs.wk_eye().map(({ e, world }) => ({ e: { ...e, boss: null }, world: { ...world, t: 0.2 } }));
      // The Lookout's shape provider reads the foe object, not a boss; check it through shapeParts
      // with the same eye input while b3Foes.wk_eye draws from the same object.
      const seen = new Set();
      for (let n = 0; n < inputs.length; n++) {
        const { e, world } = inputs[n];
        const parts = shapeParts(e, world);
        const p = parts.find(q => q && q.sheet === 'wk_eye');
        assert.ok(p, `eye input ${n}: shape provider returns wk_eye`);
        const res = blitted(b3Foes.wk_eye, [e, world]);
        assert.equal(res.error, undefined, `eye input ${n}: draws: ${res.error && res.error.message}`);
        const cv = sheets.wk_eye.frame(p.state, p.frame);
        assert.ok(matches(res.seen, cv), `eye input ${n}: hook blends the shape sheet frame ${p.state}[${p.frame}]`);
        seen.add(`${p.state}[${p.frame}]`);
      }
      const all = [];
      for (const [st, cnt] of Object.entries(sheets.wk_eye.states)) for (let i = 0; i < cnt; i++) all.push(`${st}[${i}]`);
      assert.deepEqual(all.filter(k => !seen.has(k)), [], 'eye: visited every sheet frame');
      visited += seen.size; total += all.length;
    }
    // Vesper Regent: drawn live under rotations, never blitted from a sheet (its look stays as
    // drawn), so 'vesper-regent' is a measurement sheet. The sync guard here is pixel by pixel
    // instead: for poses that reach every sheet frame, the live hittable drawing (drawVesperBody:
    // the same drawRegent/drawDive code renderVesper runs, without the unhittable effects) must lie
    // inside the sheet frames the shape provider selects, placed and mirrored as hitboxes.js
    // places them. A pose map that picks the wrong bucket, or a drawing that moves past what its
    // bucket baked, fails here.
    {
      const kind = 'vesper-regent', sh = sheets[kind];
      checkedBossSheets.add(kind);
      const moves = ['fan', 'rush', 'rain', 'bloom', 'shears', 'eclipse', 'tide', 'curtain'];
      const banks = [0, 0.02, 0.05, 0.08, 0.12, 0.2, 0.25, 0.3].flatMap(b => (b ? [b, -b] : [0]));
      const pick = new Map(); // 'state[frame]' -> the first deterministic input that selects it
      const keep = (s, q, key) => { if (!pick.has(key)) pick.set(key, s); };
      for (const state of ['hunt', 'molt', 'wind', 'strike']) {
        for (const move of state === 'wind' || state === 'strike' ? moves : [null]) {
          for (const bank of banks) for (const facing of [1, -1]) {
            for (let ki = 0; ki <= 24; ki++) for (let ti = 0; ti < 28; ti++) {
              const s = {
                state, move, bank, facing, phase: 3, x: 200, y: 120, from: 120, end: 280,
                wind: 1, duration: 1, t: ki / 24, time: ti * 0.061, flash: 0,
                A: { floorY: 240, ceiling: 40, left: 40, right: 360, width: 320 },
                lanes: move === 'curtain' ? [168, 232] : [120, 200, 280], angles: [0.6, 1.4], depth: 60, lineY: 180,
              };
              const q = vesperPose(s);
              if (!q.visible) continue;
              keep(s, q, `${q.state}[${q.frame}]`);
              for (const a of q.arms) keep(s, q, `${a.state}[${a.frame}]`);
            }
          }
        }
      }
      const all = [];
      for (const [st, n] of Object.entries(sh.states)) for (let i = 0; i < n; i++) all.push(`${st}[${i}]`);
      assert.deepEqual(all.filter(k => !pick.has(k)), [], 'vesper-regent: the pose inputs reach every sheet frame');
      const SIZE = 200, MID = SIZE / 2;
      const opaque = (cv, c, r) => c >= 0 && r >= 0 && c < cv.width && r < cv.height && cv.data[(r * cv.width + c) * 4 + 3] > 0;
      for (const [key, s] of pick) {
        const q = vesperPose(s);
        const res = blitted((g, w, st) => renderVesper(g, w, st), [{ ...bossWorld, t: s.time }, s]);
        assert.equal(res.error, undefined, `vesper ${key}: renderVesper draws: ${res.error && res.error.message}`);
        const parts = shapeParts({ kind: 'vs_regent', x: s.x - 10, y: s.y - 21, w: 20, h: 42, boss: s }, bossWorld);
        assert.ok(parts.length === 1 + q.arms.length && parts.every(p => p.sheet === kind), `vesper ${key}: the shape provider places the measurement sheet parts`);
        const frames = [{ state: q.state, frame: q.frame, flip: q.flip }, ...q.arms].map(p => ({ cv: sh.frame(p.state, p.frame), flip: p.flip }));
        const T = affineTarget(SIZE, SIZE);
        drawVesperBody(T, s, MID, MID);
        const ox = q.x - MID, oy = q.y - MID;
        let drawn = 0, outside = 0;
        for (let i = 0; i < SIZE * SIZE; i++) {
          if (!T.color[i]) continue;
          drawn++;
          const wx = ox + (i % SIZE), wy = oy + Math.floor(i / SIZE), r = wy - q.y + 80;
          if (!frames.some(f => opaque(f.cv, f.flip ? q.x + 79 - wx : wx - q.x + 80, r))) outside++;
        }
        assert.ok(drawn > 500, `vesper ${key}: draws its hittable body (${drawn} px)`);
        assert.equal(outside, 0, `vesper ${key}: ${outside} of ${drawn} drawn hittable pixels fall outside the selected sheet frames`);
      }
      for (const k of all) {
        const [st, i] = k.replace(/\]$/, '').split('[');
        assert.ok(sheetHurtBoxes(kind, st, +i).length > 0, `vesper ${k}: has fitted shapes`);
      }
      visited += pick.size; total += all.length;
    }
    assert.ok(visited >= 200, `visited ${visited} boss sheet frames of ${total}`);
    const bossSheets = Object.entries(sheets).filter(([, sh]) => sh.group === 'boss').map(([id]) => id);
    assert.ok(bossSheets.length >= 8, `boss sheets registered (${bossSheets.length})`);
    assert.deepEqual(bossSheets.filter(id => !checkedBossSheets.has(id)), [], 'every registered boss sheet is checked frame by frame');
  } finally { Object.assign(ENV_OPTS, saved); }
});

// R-ART-ACTORS-2 (round 7): the guard covers foes (registry loop in the foe test), bosses
// (registry assertion above) and the two hero sheets (the hero test). A new hero sheet or a new
// sheet group must be added to a guard on purpose instead of passing unchecked.
const GUARDED_GROUPS = { foe: 'every foe test', boss: 'every boss test', hero: 'hero test' };
// Groups with no fitted shapes (no SHAPE_DATA entry, so nothing to keep in sync with the drawing).
// The test below enforces that: giving one of these sheets shapes needs a guard first.
const UNPAIRED_GROUPS = ['npc', 'prop', 'trap', 'shot'];
test('drawn/shape sync guard covers every registered sheet group (R-ART-ACTORS-2, round 7)', () => {
  const groups = [...new Set(Object.values(sheets).map(sh => sh.group))].sort();
  assert.deepEqual(groups.filter(g => !GUARDED_GROUPS[g] && !UNPAIRED_GROUPS.includes(g)), [], 'every sheet group is guarded or listed as unpaired');
  const heroSheets = Object.entries(sheets).filter(([, sh]) => sh.group === 'hero').map(([id]) => id).sort();
  assert.deepEqual(heroSheets, ['hero', 'hero-armed'], 'the hero test checks exactly the registered hero sheets');
  for (const [id, sh] of Object.entries(sheets)) {
    if (!UNPAIRED_GROUPS.includes(sh.group)) continue;
    for (const [st, n] of Object.entries(sh.states)) for (let i = 0; i < n; i++) {
      assert.equal(sheetHurtBoxes(id, st, i).length, 0, `${sh.group} sheet ${id}.${st}[${i}] has fitted shapes: add it to a drawn/shape sync guard`);
    }
  }
});

// ---- hero -------------------------------------------------------------------------------------
function heroInputs() {
  const out = [];
  const W = (works = {}, t = 0) => ({ t, works: { roomId: null, boss: null, ...works }, player: null, level: null });
  const H = (over = {}) => ({
    pose: 'idle', t: 0, hurt: 0, slash: null, grounded: true, landT: 9, airT: 9, vy: 0, speed: 0,
    x: 100, bottom: 120, flip: false, launch: null, landing: null, ...over,
  });
  const add = (over, works, t, opts) => out.push({ h: H(over), world: W(works, t), opts });
  for (let i = 0; i < 8; i++) {
    add({ pose: 'idle', t: (i + 0.5) / 6 });
    add({ pose: 'run', t: (i + 0.5) / 17 });
  }
  add({ pose: 'jump', airT: 0.01 }); // push (jump->push at airT<.065)
  for (let i = 0; i < 2; i++) {
    add({ pose: 'jump', airT: 0.2, vy: -100, t: (i + 0.5) / 8 });
    add({ pose: 'fall', airT: 0.2, vy: 100, t: (i + 0.5) / 8 });
  }
  add({ pose: 'jump', airT: 0.2, vy: 0 }); // apex
  add({ pose: 'idle', grounded: true, landT: 0.02 }); // land
  add({ pose: 'idle', grounded: true, landT: 0.08 }); // recover
  for (let i = 0; i < 2; i++) {
    add({ pose: 'wall', t: (i + 0.5) / 8 });
    add({ pose: 'hook', t: (i + 0.5) / 8 });
  }
  for (let i = 0; i < 2; i++) add({ pose: 'dash', t: BRACE + (i + 0.5) / 20 });
  add({ pose: 'dash', t: BRACE / 2 }); // brace unarmed
  const dur = SWORD.slashTime - BRACE;
  for (let i = 0; i < 3; i++) {
    add({ pose: 'idle', slash: { ang: 0, t: BRACE + dur * (i + 0.5) / 3 } }); // cut (armed)
  }
  add({ pose: 'idle', slash: { ang: 0, t: BRACE / 2 } }); // brace armed
  // hurt poses: reduceFlashes keeps the '+' unflashed sheet frame for 'hit'; recoil is always unflashed.
  add({ hurt: 0.89 }, {}, 0, { reduceFlashes: true }); // recoil[1]
  add({ hurt: 0.93 }, {}, 0, { reduceFlashes: true }); // recoil[0]
  add({ hurt: 0.97 }, {}, 0, { reduceFlashes: true }); // hit[0]
  for (let i = 0; i < 4; i++) add({ pose: 'idle', grounded: true }, { ui: { kind: 'rest' }, rest: { x: 100 } }, (i + 0.5) / 2.5);
  // Armed reachable poses (hurt/rest branches still draw the armed sheet when a slash is live).
  for (let i = 0; i < 4; i++) add({ pose: 'idle', grounded: true, slash: { ang: 0, t: 1 } }, { ui: { kind: 'rest' }, rest: { x: 100 } }, (i + 0.5) / 2.5);
  for (const hurt of [0.89, 0.93, 0.97]) add({ hurt, slash: { ang: 0, t: 1 } }, {}, 0, { reduceFlashes: true });
  return out;
}

test('hero: the drawing hook blits the exact sheet frame its hurtbox shapes use, for every pose and frame (rows 201/213)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const inputs = heroInputs();
    const seenHero = new Set(), seenArm = new Set();
    const hashSeen = new Set();
    for (let n = 0; n < inputs.length; n++) {
      const { h, world, opts } = inputs[n];
      ENV_OPTS.reduceFlashes = !!(opts && opts.reduceFlashes);
      const [pose, i, kind] = choose(world, h);
      const armed = !!(h.slash && h.slash.ang != null);
      const sheetId = armed ? 'hero-armed' : 'hero';
      const cv = sheets[sheetId].frame(pose, i);
      assert.ok(cv && cv.width > 0, `hero input ${n}: ${sheetId}.${pose}[${i}] exists`);
      assert.ok(sheetHurtBoxes(sheetId, pose, i).length > 0, `hero input ${n}: ${sheetId}.${pose}[${i}] has hurtbox shapes`);
      const res = blitted((g, w, hh) => cast.HERO.draw(g, w, hh), [world, h]);
      assert.equal(res.error, undefined, `hero input ${n} (${pose}[${i}] ${kind}): draws: ${res.error && res.error.message}`);
      assert.ok(matches(res.seen, cv), `hero input ${n}: hook blits the shape sheet frame ${sheetId}.${pose}[${i}]`);
      (armed ? seenArm : seenHero).add(`${pose}[${i}]`);
      hashSeen.add(hashCanvas(cv));
    }
    // Death: HERO.death draws the death sheet frames 0..3 (reduceMotion off).
    for (let i = 0; i < 4; i++) {
      const t = 0.4 * (i + 0.5) / 5;
      const h = { x: 100, bottom: 120, flip: false };
      const cv = sheets.hero.frame('death', i);
      const res = blitted((g, w, hh, tt, fr) => cast.HERO.death(g, w, hh, tt, fr), [{ t: 0, works: {}, player: null, level: null }, h, t, 0.4]);
      assert.equal(res.error, undefined, `hero death[${i}]: draws: ${res.error && res.error.message}`);
      assert.ok(matches(res.seen, cv), `hero death[${i}]: hook blits the death sheet frame`);
      seenHero.add(`death[${i}]`);
      hashSeen.add(hashCanvas(cv));
      assert.ok(sheetHurtBoxes('hero', 'death', i).length > 0, `hero death[${i}]: has fitted shapes`);
    }
    // Every frame of both hero sheets is reached by its own sheet's drawing (the state lists are
    // the exact reachable sets; the 34 spare hero-armed poses and unarmed cut are no longer baked).
    for (const [id, seenKeys] of [['hero', seenHero], ['hero-armed', seenArm]]) {
      const all = Object.entries(sheets[id].states).flatMap(([st, cnt]) => Array.from({ length: cnt }, (_, i) => `${st}[${i}]`));
      assert.deepEqual(all.filter(k => !seenKeys.has(k)), [], `${id}: visited every baked pose and frame`);
      assert.deepEqual([...seenKeys].sort(), all.slice().sort(), `${id}: draws only its baked poses and frames`);
    }
    assert.equal(seenHero.size + seenArm.size,
      Object.values(sheets.hero.states).reduce((a, b) => a + b, 0) + Object.values(sheets['hero-armed'].states).reduce((a, b) => a + b, 0),
      `hero: every baked sheet frame reached (${seenHero.size} + ${seenArm.size})`);
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('crucible dead animation draws every dead sheet frame (drawn by the dead hook, not a live pose)', () => {
  const saved = { reduceMotion: ENV_OPTS.reduceMotion, reduceFlashes: ENV_OPTS.reduceFlashes };
  try {
    ENV_OPTS.reduceMotion = false; ENV_OPTS.reduceFlashes = false;
    const seen = new Set();
    const sh = sheets.wk_crucible;
    for (let i = 0; i < 6; i++) {
      // age / 0.58 scales to idx = min(5, floor(k * 6)): one age per frame
      const age = 0.58 * (i + 0.5) / 6;
      const e = baseFoe('wk_crucible', { x: 100, y: 100, w: 20, h: 30, state: 'dead' });
      const cv = sh.frame('dead', i);
      const res = blitted(cast.FOES.wk_crucible.dead, [e, { t: 0, level: null, player: null }, 0, { deadT: age }]);
      assert.equal(res.error, undefined, `crucible dead[${i}]: draws: ${res.error && res.error.message}`);
      assert.ok(matches(res.seen, cv), `crucible dead[${i}]: the dead hook blits the dead sheet frame`);
      seen.add(i);
      assert.ok(sheetHurtBoxes('wk_crucible', 'dead', i).length > 0, `crucible dead[${i}]: has fitted shapes`);
    }
    assert.equal(seen.size, 6);
  } finally { Object.assign(ENV_OPTS, saved); }
});

test('the sheet-only Pallbearer has a shape frame for every pose it can show (no live drawing hook)', () => {
  const sh = sheets.wk_pallbearer;
  assert.ok(sh, 'Pallbearer sheet exists');
  const seen = new Set();
  for (const { e, world } of foeInputs.wk_pallbearer()) {
    const parts = shapeParts(e, world);
    const p = parts.find(q => q && q.sheet === 'wk_pallbearer');
    assert.ok(p, 'Pallbearer shape provider returns the sheet part');
    assert.ok(sh.states[p.state] > p.frame && p.frame >= 0, `shape frame ${p.state}[${p.frame}] is inside the registered sheet state`);
    const cv = sh.frame(p.state, p.frame);
    assert.ok(cv && cv.width > 0, `Pallbearer ${p.state}[${p.frame}] exists`);
    assert.ok(sheetHurtBoxes('wk_pallbearer', p.state, p.frame).length > 0, `Pallbearer ${p.state}[${p.frame}] has hurt shapes`);
    seen.add(`${p.state}[${p.frame}]`);
  }
  const all = [];
  for (const [st, cnt] of Object.entries(sh.states)) for (let i = 0; i < cnt; i++) all.push(`${st}[${i}]`);
  assert.deepEqual(all.filter(k => !seen.has(k)), [], 'Pallbearer: visited every pose and frame');
});

test('Salvager idle sheet holds its two idle frames and shapes fit the drawn idle frame 13 (R-ART-ACTORS-1, row 188)', () => {
  assert.equal(sheets.wk_salvager.states.idle, 2, 'the idle sheet state is [10, 13], not span(10, 13) overlapping windup 11/12');
  const e = baseFoe('wk_salvager', { x: 100, y: 100, w: 16, h: 22, state: 'chase', grounded: true, vx: 0, vy: 0, animT: 0.6 });
  const parts = shapeParts(e, { t: 0 });
  assert.deepEqual({ sheet: parts[0].sheet, state: parts[0].state, frame: parts[0].frame }, { sheet: 'wk_salvager', state: 'idle', frame: 1 });
  const cv = sheets.wk_salvager.frame('idle', 1);
  const hurt = sheetHurtBoxes('wk_salvager', 'idle', 1);
  let opaque = 0, covered = 0;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (cv.data[(y * cv.width + x) * 4 + 3]) {
    opaque++;
    if (hurt.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) covered++;
  }
  assert.equal(covered, opaque, `every opaque pixel of drawn idle frame 13 is covered (${covered}/${opaque})`);
  for (const r of sheetAttackBoxes('wk_salvager', 'idle', 1)) {
    let area = 0, op = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { area++; if (cv.data[(y * cv.width + x) * 4 + 3]) op++; }
    assert.equal(op, area, `attack rect ${JSON.stringify(r)} covers drawn pixels only (${op}/${area})`);
  }
});
