// The Unending Works: scripted-input recordings, made in the Node simulation and replayed step-exact
// in the real page (tools/works/record.mjs clips, tools/works/perf.mjs display rates).
//
// Node: recordWorks() starts a Works run (fresh, optional developer room entry with a grant) in the
// headless harness (tests/support/harness.mjs: the real js/game.js stepGame, ScriptInput), runs a script or
// a bot that only holds / taps actions and sets the aim vector, and records per fixed step the held
// actions, the pressed actions and the aim. Math.random is a seeded stream for the simulation.
// Marks (room entries, pickups, hits, hazards, deaths, rests, boss start / phase / defeat) carry
// their step. An FNV checksum over the player's position and velocity after every step.
//
// Browser: installWorksReplay() (serialised into the page) makes the page's input object play the
// recording: each JUMP step consumes one recorded step; step 0 starts the same run. Between steps
// (rendering) Math.random is a separate generator, so drawing never shifts gameplay. The page's
// checksum after the last step must equal the Node one.
import { makeSim, resetStorage, arsenal } from '../../tests/support/harness.mjs';

const works = await import('../../js/works/run.js');
export const SEED = 7;
export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'sword', 'fire', 'next', 'prev', 'release', 'interact', 'confirm', 'back', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'map'];
export const SWITCH = 'assisted';

export function makeRandom(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function fnv(hash, p) {
  for (const v of [p.x, p.y, p.vx, p.vy]) hash = Math.imul(hash ^ Math.round(v * 1000), 16777619) >>> 0;
  return hash;
}

// start: { room, key, grant, dev } (room null = a fresh New Game in A1, not dev).
// script(sim, api): drives the run (api.mark(type, extra), api.state()).
// probe(world, step): optional, called after every step (stills tooling picks frames with it).
export function recordWorks({ start = {}, seed = SEED, script, tail = 90, name = 'run', probe = null }) {
  const { room = null, key = null, grant = null, dev = !!room } = start;
  resetStorage();
  const sim = makeSim('flat');
  const realRandom = Math.random;
  Math.random = makeRandom(seed);
  try {
    works.startWorks(sim.world, 'new', { skipScene: true, dev });
    if (room) works.devEnterRoom(sim.world, room, key, grant);
    arsenal.setSwitchMode(sim.world, SWITCH, { save: false });
    const world = sim.world, input = sim.input, run = () => world.works;
    const rec = [], marks = [], rooms = [run().roomId], unknown = new Set();
    let hash = 0, last = { room: run().roomId, hits: run().hits, deaths: run().deaths, taken: run().taken.size, guns: run().guns.size, fade: null, ui: null, boss: false, phase: 1, rests: run().rests.size, latched: 0 };
    const mark = (type, extra = {}) => marks.push({ step: rec.length, type, room: run().roomId, ...extra });
    mark('start', { room: run().roomId });
    const step1 = sim.step.bind(sim);
    sim.step = (n = 1, each) => {
      for (let i = 0; i < n; i++) {
        let h = 0, pr = 0;
        for (const a of input.down) { const k = ACTIONS.indexOf(a); if (k < 0) unknown.add(a); else h |= 1 << k; }
        for (const a of input.justPressed) { const k = ACTIONS.indexOf(a); if (k < 0) unknown.add(a); else pr |= 1 << k; }
        const a = world.player.aim;
        rec.push([h, pr, a.x, a.y]);
        step1(1, each);
        hash = fnv(hash, world.player);
        const r = run(), s = rec.length;
        if (probe) probe(world, s);
        if (r.roomId !== last.room) { last.room = r.roomId; rooms.push(r.roomId); marks.push({ step: s, type: 'room', room: r.roomId }); }
        if (r.hits !== last.hits) { last.hits = r.hits; marks.push({ step: s, type: 'hit', room: r.roomId, hp: r.hp }); }
        if (r.deaths !== last.deaths) { last.deaths = r.deaths; marks.push({ step: s, type: 'death', room: r.roomId }); }
        if (r.taken.size !== last.taken) { last.taken = r.taken.size; marks.push({ step: s, type: 'pickup', room: r.roomId, item: [...r.taken].pop() }); }
        const fk = r.fade && r.fade.kind;
        if (fk !== last.fade) { if (fk) marks.push({ step: s, type: `fade:${fk}`, room: r.roomId }); last.fade = fk; }
        const uk = r.ui && r.ui.kind;
        if (uk !== last.ui) { if (uk) marks.push({ step: s, type: `ui:${uk}`, room: r.roomId }); last.ui = uk; }
        if (r.hook.stats.latched !== last.latched) { last.latched = r.hook.stats.latched; marks.push({ step: s, type: 'hook_latch', room: r.roomId }); }
        const B = r.boss && r.boss.st;
        if (B && B.active && !last.boss) { last.boss = true; marks.push({ step: s, type: 'boss_start', room: r.roomId }); }
        if (B && B.phase !== last.phase) { last.phase = B.phase; marks.push({ step: s, type: 'boss_phase', phase: B.phase, room: r.roomId }); }
        if (r.boss && !marks.some(m => m.type === 'boss_defeated') && r.flags.has(r.boss.flag)) marks.push({ step: s, type: 'boss_defeated', room: r.roomId });
      }
      return sim;
    };
    const api = { mark, run, state: () => ({ room: run().roomId, hp: run().hp, deaths: run().deaths }) };
    script(sim, api);
    mark('end');
    sim.step(tail);
    if (unknown.size) throw new Error(`${name}: unrecorded actions ${[...unknown]}`);
    return { name, start: { room, key, grant, dev }, seed, rec, marks, rooms, steps: rec.length, hash: hash.toString(16), switchMode: SWITCH, final: { room: run().roomId, hp: run().hp, deaths: run().deaths, hits: run().hits, guns: [...run().guns], hook: run().hook.owned, flags: [...run().flags].sort() } };
  } finally {
    Math.random = realRandom;
  }
}

// Browser side (page.evaluate). Returns true; window.__replay is the controller.
export function installWorksReplay({ rec, actions, start, seed, switchMode }) {
  const J = window.JUMP, input = J.input;
  let i = -1, cur = null;
  const makeRandom = s => {
    let a = s >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  let simRandom = null;
  const drawRandom = makeRandom(12345);
  const endStep = input.endStep.bind(input);
  input.endStep = () => { endStep(); if (simRandom) Math.random = drawRandom; };
  const has = (mask, a) => { const k = actions.indexOf(a); return k >= 0 && (mask & (1 << k)) !== 0; };
  input.held = a => !!cur && has(cur[0], a);
  input.pressed = a => !!cur && has(cur[1], a);
  let aim = { x: 1, y: 0 };
  Object.defineProperty(input, 'padActive', { configurable: true, get: () => true, set: () => {} });
  Object.defineProperty(input, 'padAim', { configurable: true, get: () => aim, set: () => {} });
  const ctl = { hash: 0, rooms: [], lastRoom: null, done: false, i: () => i, n: rec.length };
  J.onStep = world => {
    i++;
    if (i === 0) {
      Math.random = simRandom = makeRandom(seed);
      J.works.start('new', { skipScene: true, dev: !!start.dev });
      if (start.room) J.works.enter(start.room, start.key, start.grant);
      J.setSwitchMode(switchMode, { save: false });
      ctl.lastRoom = world.works.roomId;
      ctl.rooms.push(ctl.lastRoom);
    } else {
      Math.random = simRandom;
      const p = world.player;
      for (const v of [p.x, p.y, p.vx, p.vy]) ctl.hash = Math.imul(ctl.hash ^ Math.round(v * 1000), 16777619) >>> 0;
      const r = world.works && world.works.roomId;
      if (r !== ctl.lastRoom) { ctl.rooms.push(r); ctl.lastRoom = r; }
    }
    if (i === rec.length) ctl.finalHash = ctl.hash.toString(16);
    if (i >= rec.length) { cur = null; ctl.done = true; return; }
    cur = rec[i];
    aim = { x: cur[2], y: cur[3] };
  };
  window.__replay = ctl;
  return true;
}
