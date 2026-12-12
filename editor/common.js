// JUMP developer editors: shared data access, the dev server API, files and the tile legend.
//
// The editors' data is js/works/custom-data.js (see js/works/custom.js for its shape). The dev server
// (tools/serve.mjs) saves it with POST /__dev/custom and runs the map author tool, which validates
// it and regenerates js/works/room-maps.js. Without the dev server the editors still work and can
// export / import the same data as JSON.

export const EMPTY = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {} });
const clone = o => JSON.parse(JSON.stringify(o));

// The newest saved data, never a cached copy.
export async function loadData() {
  const m = await import(`../js/works/custom-data.js?t=${Date.now()}`);
  return { ...EMPTY(), ...clone(m.default || {}) };
}

let up = null;
export async function serverUp() {
  if (up !== null) return up;
  try { const r = await fetch('/__dev/ping', { cache: 'no-store' }); up = r.ok && (await r.json()).ok === true; }
  catch { up = false; }
  return up;
}

// Save (or with check: only validate) this editor's sections over the newest saved data, so two
// editors open at once never undo each other's work. Returns { ok, saved, errors, out }.
export async function saveSections(sections, { check = false } = {}) {
  if (!(await serverUp())) return { ok: false, errors: ['The dev server is not running: start it with  PORT=8081 node tools/serve.mjs  (or use Export JSON).'] };
  const data = { ...(await loadData()), ...clone(sections) };
  try {
    const r = await fetch('/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data, check }) });
    return await r.json();
  } catch (e) { return { ok: false, errors: [`save failed: ${e.message}`] }; }
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function downloadUrl(name, href) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); }

export function pickFile(accept, as = 'text') {
  return new Promise(done => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    i.onchange = () => {
      const f = i.files[0];
      if (!f) return done(null);
      const r = new FileReader();
      r.onload = () => done(r.result);
      if (as === 'url') r.readAsDataURL(f); else r.readAsText(f);
    };
    i.click();
  });
}

let toastT = 0;
export function toast(text, ms = 2200) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.append(el); }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), ms);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

// The sprites the game ships (classic scripts that fill window.SPRITES), for icons and as starting points.
export function loadGameSprites() {
  const files = ['sprites.js', 'sprites-chapter.js', 'sprites-works.js', 'sprites-hero.js'];
  window.SPRITES = window.SPRITES || {};
  return Promise.all(files.map(f => new Promise(done => {
    const s = document.createElement('script');
    s.src = `../js/${f}`; s.onload = s.onerror = done;
    document.head.append(s);
  }))).then(() => window.SPRITES);
}

// A sprite frame ({ palette, frames }) drawn into a new canvas.
export function frameCanvas(sprite, i = 0) {
  const rows = sprite && (sprite.frames[i] || sprite.frames[0]);
  const c = document.createElement('canvas');
  if (!rows || !rows.length) { c.width = c.height = 1; return c; }
  c.width = rows[0].length; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { const col = sprite.palette[ch]; if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } }));
  return c;
}

// The tile legend: every glyph a room map may hold (tools/works/world.mjs has the authoritative list).
// group: terrain | hazard | foe | item | special (shipped rooms only: they need room parameters).
export const GLYPHS = {
  '.': { name: 'Air', group: 'terrain', key: 'E' },
  '#': { name: 'Rock', group: 'terrain', key: '1' },
  '=': { name: 'Plank (jump through)', group: 'terrain', key: '2' },
  '%': { name: 'Crumbling floor', group: 'terrain', key: '3' },
  X: { name: 'Cracked wall (secret)', group: 'terrain', key: '4' },
  Y: { name: 'Reinforced wall', group: 'terrain' },
  A: { name: 'Hook anchor ring', group: 'terrain', key: '5' },
  '^': { name: 'Spikes (up)', group: 'hazard', key: '6' },
  v: { name: 'Spikes (down)', group: 'hazard' },
  '<': { name: 'Spikes (left)', group: 'hazard' },
  '>': { name: 'Spikes (right)', group: 'hazard' },
  '~': { name: 'Molten slag', group: 'hazard', key: '7' },
  c: { name: 'Salvager (crawls)', group: 'foe', sprite: 'wk_salvager' },
  e: { name: 'Eye (shoots)', group: 'foe', sprite: 'wk_eye', air: true },
  a: { name: 'Carrier (pogo pod)', group: 'foe', sprite: 'wk_carrier', air: true },
  p: { name: 'Piston (charges)', group: 'foe', sprite: 'wk_piston' },
  t: { name: 'Tracker (hovers, hunts)', group: 'foe', sprite: 'wk_tracker', air: true },
  q: { name: 'Choir (shielded front)', group: 'foe', sprite: 'wk_choir' },
  h: { name: 'Hanged (drops)', group: 'foe', air: true, color: '#b48cd8' },
  f: { name: 'Flayer (dives)', group: 'foe', air: true, color: '#e0614b' },
  w: { name: 'Crier (volleys)', group: 'foe', color: '#7fb8e8' },
  o: { name: 'Vessel (+1 max health)', group: 'item', color: '#f2c46d' },
  r: { name: 'Rest (checkpoint)', group: 'item', color: '#e0a050' },
  S: { name: 'Sign (text)', group: 'item', color: '#c8a060', param: 'S' },
  G: { name: 'Boss gate', group: 'special', color: '#d39953' },
  H: { name: 'Shutter', group: 'special', color: '#6b5f74' },
  ':': { name: 'Ladder rung (after a lever)', group: 'special', color: '#8a6a3a' },
  n: { name: 'NPC', group: 'special', param: 'n', color: '#9fd0c0' },
  g: { name: 'Gun pickup', group: 'special', param: 'g', color: '#f6cf75' },
  m: { name: 'Module pickup', group: 'special', param: 'm', color: '#9fd0c0' },
  k: { name: 'Hook pickup', group: 'special', color: '#d39953' },
  l: { name: 'Lever', group: 'special', param: 'l', color: '#d39953' },
  j: { name: 'Lift', group: 'special', param: 'j', color: '#6b5f74' },
  u: { name: 'Arch hatch', group: 'special', param: 'u', color: '#6b5f74' },
  i: { name: 'Lore plate', group: 'special', param: 'i', color: '#e8dcc0' },
  K: { name: 'Boss anchor', group: 'special', color: '#ff5fa0' },
  P: { name: 'Wake spawn (A1 only)', group: 'special', color: '#5fb0ff' },
};
export const PARAM_GLYPHS = Object.entries(GLYPHS).filter(([, g]) => g.param).map(([ch]) => ch);

// Proven behaviours a new enemy can borrow (js/chapter/enemies.js), in plain words.
export const BEHAVIOURS = {
  crawler: 'Walks along the floor and turns at edges and walls. Hurts on touch. (like the Salvager)',
  charger: 'Spots you, winds up, then charges; stunned when it hits a wall. (like the Piston)',
  bulwark: 'Slow walker with a shield in front: hit it from above or behind. (like the Choir)',
  drifter: 'Floats toward you when you come near, goes home when you leave. (like the Tracker)',
  sentry: 'Hangs in place and fires slow orbs you can deflect with the sword. (like the Eye)',
  pod: 'Hangs and sways, harmless: bounce off it with a downward strike. (like the Carrier)',
};
