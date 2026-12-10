// In-page driver for tools/capture/capture.mjs. Runs a scenario from scenarios.js against the real
// game in the browser: inputs go through window.JUMP.input (the same key/mouse path as a player),
// and the simulation is advanced manually so every captured frame is exactly 2 steps (1/60 s).
// window.CAP_SCENARIOS selects another scenario module (e.g. './m21-scenarios.js').
const { SCENARIOS } = await import(window.CAP_SCENARIOS || './scenarios.js');

const J = window.JUMP;
const CODES = {
  left: 'KeyA', right: 'KeyD', jump: 'Space', fire: 'Mouse0', sword: 'ShiftLeft', release: 'Mouse2',
  next: 'KeyE', prev: 'KeyQ', menu: 'Escape', up: 'ArrowUp', down: 'ArrowDown', confirm: 'Enter',
};
for (let i = 1; i <= 9; i++) CODES[`slot${i}`] = `Digit${i}`;
const code = a => {
  if (!CODES[a]) throw new Error(`no key for ${a}`);
  return CODES[a];
};

const state = { gen: null, sc: null, taps: [], aim: null, caption: '', events: [], done: true, steps: 0 };

const api = {
  get world() { return J.world; },
  get p() { return J.world.player; },
  station(i) {
    if (J.world.level.def.id !== 'test') J.loadLevel('test');
    J.goToStation(i);
  },
  level(id) { J.loadLevel(id); },
  // Session-only switching mode (like ?switch=): the saved preference is untouched.
  mode(m) { J.setSwitchMode(m, { save: false }); },
  place(col, row) {
    const p = J.world.player;
    p.x = col * 16 - p.w / 2;
    p.y = row * 16 - p.h;
    p.vx = 0;
    p.vy = 0;
  },
  hold(a) { J.input.press(code(a)); },
  release(a) { J.input.down.delete(code(a)); },
  tap(a) { J.input.press(code(a)); state.taps.push(code(a)); },
  aimDeg(d) { const r = d * Math.PI / 180; state.aim = { x: Math.cos(r), y: Math.sin(r) }; },
  aimAt(x, y) {
    const p = J.world.player, px = p.x + p.w / 2 + p.facing, py = p.y + 6, l = Math.hypot(x - px, y - py) || 1;
    state.aim = { x: (x - px) / l, y: (y - py) / l };
  },
  select(id) {
    const i = J.world.arsenal.slots.findIndex(s => s.id === id);
    if (i < 0) throw new Error(`no ${id}`);
    api.tap(`slot${i + 1}`);
  },
  caption(text) { state.caption = text; },
  mark(label) {
    const p = J.world.player;
    state.events.push({ step: state.steps, label, col: +((p.x + p.w / 2) / 16).toFixed(2), row: +((p.y + p.h) / 16).toFixed(2) });
  },
  *wait(n) { for (let i = 0; i < n; i++) yield; },
  *settle() {
    for (let i = 0; i < 600; i++) {
      const p = J.world.player;
      if (p.grounded && Math.abs(p.vx) < 0.01 && Math.abs(p.vy) < 0.01) return;
      yield;
    }
  },
};

// Points the real mouse cursor along the scripted aim direction (updateAim then calls aimAt).
function pointMouse(world, input) {
  if (!state.aim) return;
  const p = world.player, s = J.screen, dpr = devicePixelRatio;
  const wx = p.x + p.w / 2 + p.facing + state.aim.x * 60, wy = p.y + 6 + state.aim.y * 60;
  input.padActive = false;
  // Map through the view that was last drawn (the game resolves the mouse the same way).
  const cam = world.cam;
  input.mouseX = ((wx - cam.x) * s.scale + s.offX) / dpr;
  input.mouseY = ((wy - cam.y) * s.scale + s.offY) / dpr;
}

J.onStep = (world, input) => {
  for (const c of state.taps) input.down.delete(c);
  state.taps = [];
  if (state.gen && !state.done) {
    if (state.gen.next().done) state.done = true;
  }
  pointMouse(world, input);
  state.steps++;
};

function overlay() {
  const c = J.screen.canvas, g = J.screen.ctx, h = 48;
  g.save();
  g.fillStyle = 'rgba(8,6,14,0.8)';
  g.fillRect(0, c.height - h, c.width, h);
  g.textBaseline = 'middle';
  g.fillStyle = '#7fe8ff';
  g.font = 'bold 13px monospace';
  g.fillText(state.sc ? state.sc.title : '', 12, c.height - 34);
  g.fillStyle = '#f2ecda';
  g.font = 'bold 16px monospace';
  g.fillText(state.caption, 12, c.height - 14);
  g.restore();
}

window.CAP = {
  list: () => SCENARIOS.map(s => ({ id: s.id, title: s.title, maxSeconds: s.maxSeconds || 30 })),
  start(id) {
    const sc = SCENARIOS.find(s => s.id === id);
    J.manual = true;
    J.input.down.clear();
    J.input.justPressed.clear();
    J.world.stats && Object.keys(J.world.stats).forEach(k => { J.world.stats[k] = 0; });
    Object.assign(state, { sc, gen: sc.run(api), taps: [], aim: null, caption: '', events: [], done: false, steps: 0 });
  },
  frame(withOverlay = true) {
    J.advance(2);
    if (withOverlay) overlay();
    return { done: state.done, png: J.screen.canvas.toDataURL('image/png') };
  },
  // Native-resolution world view only (no HUD, no caption): used by the camera comparison.
  viewFrame() {
    J.advance(2);
    return { done: state.done, caption: state.caption, png: J.screen.view.toDataURL('image/png') };
  },
  idle() { J.input.down.clear(); state.gen = null; state.done = true; state.aim = null; },
  result: () => ({ events: state.events, steps: state.steps, stats: { ...J.world.stats } }),
};
