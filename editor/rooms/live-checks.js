// JUMP room editor: live checks (the UI half; the wording is live-checks-core.js).
//
// About 1.5 s after the last edit this runs the same check as Validate, quietly,
// through the dev server. Only one check runs at a time; a newer edit makes an
// older result stale, and it is ignored. Problems are marked on the room canvas
// (red outline, "c,r" label, plain-English tooltip with the build's own words),
// counted on the world map, and listed by the status chip in the bottom bar.
// Nothing is written by a live check: the run is saveSections(..., { check: true }).
import { parseProblems, friendlyMessage, tileMarks, countByRoom, bannerProblems, problemSummary, isServerProblem, fingerprint as fingerprintOf } from './live-checks-core.js';

const RED = '#e0614b'; // editor.css --red

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

// Red outlines + "c,r" labels for tileMarks() entries, drawn in room-canvas
// pixels (the caller sets the transform and passes the tile size in pixels).
export function drawTileMarks(ctx, marks, tilePx) {
  if (!ctx || !marks || !marks.length || !(tilePx > 0)) return;
  ctx.save();
  ctx.strokeStyle = RED;
  ctx.lineWidth = Math.max(2, Math.min(4, tilePx * 0.09));
  for (const m of marks) ctx.strokeRect(m.col * tilePx + ctx.lineWidth / 2, m.row * tilePx + ctx.lineWidth / 2, tilePx - ctx.lineWidth, tilePx - ctx.lineWidth);
  if (tilePx >= 18) {
    const size = Math.max(10, Math.min(15, tilePx * 0.36));
    ctx.font = `bold ${size}px monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const m of marks) {
      const label = `${m.col},${m.row}`, x = m.col * tilePx, y = m.row * tilePx;
      const w = typeof ctx.measureText === 'function' ? Math.ceil(ctx.measureText(label).width) : label.length * size * 0.6;
      ctx.fillStyle = 'rgba(13,11,18,0.88)';
      ctx.fillRect(x, y - size - 4, w + 6, size + 4);
      ctx.fillStyle = '#ffe9e2';
      ctx.fillText(label, x + 3, y - 2);
    }
  }
  ctx.restore();
}

// The world-map badge: a red dot with the problem count, at a room rect's
// top-right corner. rect is [x, y, w, h] in map cells, scale is pixels a cell.
export function drawMapProblemBadge(ctx, rect, scale, count) {
  if (!ctx || !rect || !count) return;
  const r = Math.max(6, Math.min(10, scale * 0.95));
  const cx = (rect[0] + rect[2]) * scale, cy = rect[1] * scale;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#0d0b12';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${count > 9 ? 7 : 9}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), cx, cy + 0.5);
  ctx.restore();
}

// opts: { chip, stage, canvas, getSections, runCheck, serverUp, delay?,
//         isBusy?, getRoomId?, toTile?, marksVisible?, onProblemsChange?, onProblemClick? }
// isBusy reports a save (auto or manual) already running; checks wait for it.
export function createLiveChecks(opts = {}) {
  const { chip, stage, canvas } = opts;
  for (const [name, v] of Object.entries({ chip, stage, canvas, getSections: opts.getSections, runCheck: opts.runCheck, serverUp: opts.serverUp }))
    if (!v) throw new TypeError(`live checks need ${name}`);
  const delay = opts.delay ?? 1500;
  const getRoomId = opts.getRoomId || (() => null);
  const dialogOpen = () => !!document.querySelector('dialog[open]');

  // The panel that lists the problems, the canvas banner and the hover tip
  // are ours alone; the chip already sits in the editor's bottom bar.
  const panel = el('div', 'live-panel');
  panel.hidden = true;
  const panelTitle = el('span', 'live-panel-title', 'Problems');
  const checkNowBtn = el('button', 'live-checknow', 'Check now');
  checkNowBtn.type = 'button';
  checkNowBtn.title = 'Run the check now';
  const closeBtn = el('button', 'live-close', 'Close');
  closeBtn.type = 'button';
  const head = el('div', 'live-panel-head');
  head.append(panelTitle, checkNowBtn, closeBtn);
  const list = el('div', 'live-list');
  const foot = el('div', 'live-note', 'Click a problem to jump to it. The small grey line is the build\'s own wording.');
  panel.append(head, list, foot);
  document.body.append(panel);

  const banner = el('div', 'live-banner');
  banner.hidden = true;
  banner.tabIndex = 0;
  banner.title = 'Show the problems';
  stage.append(banner);

  const tip = el('div', 'live-tip');
  tip.hidden = true;
  stage.append(tip);

  let problems = [], counts = {};
  let status = 'idle'; // idle | pending | checking | clean | problems | offline
  let lastFp = null, editSeq = 0, inFlight = false, held = false, panelOpen = false;
  let timer = 0, retryForce = false, pendingForce = false;

  const settledStatus = () => problems.length ? 'problems' : 'clean';
  // V7BEGIN-5: a big room's check really can take many seconds (the game
  // simulates the room server-side). Say so up front, and if the wait runs
  // long the chip says it is still working — never leave a "Checking…" that
  // could be a hang.
  let slowChecking = false, slowTimer = 0;
  const renderChip = () => {
    const table = {
      idle: ['Checks not run yet', 'is-wait', 'The room is checked about a second after each edit.'],
      pending: ['Checking soon…', 'is-wait', 'Waiting for a quiet moment, then checking the room with the game\'s own rules. On a big room the check can take a while.'],
      checking: slowChecking
        ? ['Still checking…', 'is-wait', 'Still checking the room with the game\'s own rules — a big room can take a while. Please wait; it has not hung.']
        : ['Checking…', 'is-wait', 'Checking the room with the game\'s own rules. On a big room this can take a while — please wait.'],
      clean: [problemSummary(0), 'is-ok', 'The last check found no problems. Click to see details.'],
      problems: [problemSummary(problems.length), 'is-bad', 'Click to list the problems.'],
      offline: ['Checks need the server', 'is-off', 'Start the dev server (node tools/serve.mjs), then edit or click Check now.'],
    };
    // Only warnings (saving works; sharing waits for them): say so, not "problems" in red.
    if (status === 'problems' && problems.every(p => p.warning)) table.problems = [`⚠ ${problems.length} warning${problems.length === 1 ? '' : 's'}`, 'is-wait', 'It saves as it is. Fix these before you share. Click to list them.'];
    const [text, cls, title] = table[status];
    chip.textContent = text;
    chip.className = `live-chip ${cls}`;
    chip.title = title;
  };
  const armSlowChecking = () => {
    slowChecking = false;
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => {
      if (status !== 'checking') return;
      slowChecking = true;
      renderChip();
      if (panelOpen) renderPanel();
    }, 8000);
    if (slowTimer && typeof slowTimer.unref === 'function') slowTimer.unref();
  };
  const disarmSlowChecking = () => { slowChecking = false; clearTimeout(slowTimer); };
  const renderBanner = () => {
    const list2 = bannerProblems(problems, getRoomId());
    if (!list2.length) { banner.hidden = true; return; }
    banner.textContent = friendlyMessage(list2[0]) + (list2.length > 1 ? ` (+${list2.length - 1} more — click for all)` : '');
    banner.title = list2.map(p => p.raw).join('\n');
    banner.hidden = false;
  };
  const jump = p => {
    closePanel();
    if (opts.onProblemClick) opts.onProblemClick(p);
  };
  const renderPanel = () => {
    const word = problems.length && problems.every(p => p.warning) ? 'Warnings' : 'Problems';
    panelTitle.textContent = problems.length ? `${word} (${problems.length})` : word;
    list.replaceChildren();
    if (status === 'offline') list.append(el('div', 'live-note', 'Checks need the dev server: start it with node tools/serve.mjs, then click Check now.'));
    else if (status === 'clean') list.append(el('div', 'live-note live-ok', '✓ No problems. Everything passes the game\'s checks.'));
    else if (!problems.length && status === 'idle') list.append(el('div', 'live-note', 'No check has run yet. Edit the room, or click Check now.'));
    else if (!problems.length) list.append(el('div', 'live-note', status === 'checking' && slowChecking
      ? 'Still checking the room with the game\'s own rules… a big room can take a while. Please wait — it has not hung.'
      : 'Checking the room with the game\'s own rules… on a big room this can take a while. Please wait.'));
    for (const p of problems) {
      const btn = el('button', 'live-line');
      btn.type = 'button';
      btn.title = p.raw;
      btn.append(el('span', 'live-friendly', friendlyMessage(p)));
      const meta = [p.room ? `Room ${p.room}` : 'Whole game', ...(p.col != null ? [`tile ${p.col},${p.row}`] : []), ...(p.picture ? [`picture ${p.picture.index + 1}`] : [])].join(' · ');
      btn.append(el('span', 'live-meta', meta));
      btn.append(el('span', 'live-raw', p.raw));
      btn.addEventListener('click', () => jump(p));
      list.append(btn);
    }
    foot.hidden = !problems.length;
  };
  const renderAll = () => {
    counts = countByRoom(problems);
    renderChip();
    renderBanner();
    if (panelOpen) renderPanel();
  };

  function openPanel() { panelOpen = true; panel.hidden = false; renderPanel(); }
  function closePanel() { panelOpen = false; panel.hidden = true; }

  const scheduleRetry = (ms, force = false) => {
    retryForce = force;
    if (status !== 'checking') status = 'pending';
    renderChip();
    clearTimeout(timer);
    timer = setTimeout(() => { void attempt(retryForce); }, ms);
  };

  // Apply one finished check result: a server failure keeps the last problems
  // (nothing was learned), anything else replaces them.
  function applyParsed(result, fp) {
    disarmSlowChecking();
    if (result && !result.ok && isServerProblem(result.errors)) { status = 'offline'; renderAll(); return false; }
    // Quality warnings (unsealed gates, boxed foes…) ride along beside errors: they
    // never refuse the save, but they show here like problems so they are not missed.
    const warns = parseProblems(result && result.warnings).map(p => ({ ...p, warning: true }));
    if (!result || !result.ok) {
      problems = parseProblems(result && result.errors);
      if (!problems.length && !warns.length) problems = parseProblems(['The check failed for an unknown reason.']);
      problems = [...problems, ...warns];
    } else {
      // A passing check's stderr is only runtime noise (node module-type notices):
      // the warnings are the problems, never the noise.
      problems = warns;
    }
    lastFp = fp;
    status = settledStatus();
    renderAll();
    if (opts.onProblemsChange) opts.onProblemsChange(problems);
    return true;
  }

  async function attempt(force = false) {
    clearTimeout(timer);
    timer = 0;
    if (inFlight) { pendingForce = pendingForce || force; return; }
    if (held || dialogOpen() || (opts.isBusy && opts.isBusy())) { scheduleRetry(700, force); return; }
    if (!(await opts.serverUp())) { status = 'offline'; renderAll(); return; }
    if (inFlight) { pendingForce = pendingForce || force; return; }
    if (held || dialogOpen() || (opts.isBusy && opts.isBusy())) { scheduleRetry(700, force); return; }
    let sections;
    try { sections = opts.getSections(); } catch { status = 'offline'; renderAll(); return; }
    const fp = fingerprintOf(sections);
    if (!force && lastFp !== null && fp === lastFp) { status = settledStatus(); renderAll(); return; }
    inFlight = true;
    const token = editSeq;
    status = 'checking';
    armSlowChecking();
    renderChip();
    let result;
    try { result = await opts.runCheck(sections); }
    catch (e) { result = { ok: false, errors: [`save failed: ${e && e.message || e}`] }; }
    inFlight = false;
    if (token !== editSeq) { scheduleRetry(250); return; } // a newer edit happened: this result is stale
    if (pendingForce) { pendingForce = false; scheduleRetry(150, true); return; }
    applyParsed(result, fp);
  }

  // Called after every edit. Restarts the quiet wait; only one check runs, and
  // an unchanged room (same fingerprint as the last finished check) is skipped.
  function poke(ms = delay) {
    editSeq++;
    retryForce = false;
    if (status !== 'checking') status = 'pending';
    renderChip();
    clearTimeout(timer);
    timer = setTimeout(() => { void attempt(false); }, ms);
  }

  const api = {
    poke,
    start: () => poke(400),
    checkNow: () => { clearTimeout(timer); return attempt(true); },
    // A result from Validate or Save: fresh for its fingerprint, and any live
    // check still in flight becomes stale and is ignored when it returns.
    applyResult(result, fp) {
      editSeq++;
      clearTimeout(timer);
      timer = 0;
      applyParsed(result, fp);
    },
    fingerprint: sections => fingerprintOf(sections),
    roomChanged() { tip.hidden = true; renderBanner(); if (panelOpen) renderPanel(); },
    drawMarks(ctx, tilePx) {
      if (opts.marksVisible && !opts.marksVisible()) return;
      drawTileMarks(ctx, tileMarks(problems, getRoomId()), tilePx);
    },
    drawMapBadge(ctx, roomId, rect, scale) {
      drawMapProblemBadge(ctx, rect, scale, counts[roomId] || 0);
    },
    get problems() { return problems; },
  };

  chip.addEventListener('click', () => { if (panelOpen) closePanel(); else openPanel(); });
  closeBtn.addEventListener('click', closePanel);
  checkNowBtn.addEventListener('click', () => { void api.checkNow(); });
  banner.addEventListener('click', openPanel);
  banner.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPanel(); } });
  document.addEventListener('pointerdown', e => {
    if (panelOpen && !panel.contains(e.target) && !chip.contains(e.target)) closePanel();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panelOpen) closePanel(); });
  addEventListener('pointerdown', () => { held = true; tip.hidden = true; }, true);
  addEventListener('pointerup', () => { held = false; }, true);
  addEventListener('pointercancel', () => { held = false; }, true);

  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  canvas.addEventListener('pointermove', e => {
    // No problems: nothing to show, and no rect read (a layout flush) on every mousemove.
    if (held || !problems.length || !opts.toTile || (opts.marksVisible && !opts.marksVisible())) { tip.hidden = true; return; }
    const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const tile = opts.toTile(mx, my);
    const mark = tile && tileMarks(problems, getRoomId()).find(m => m.col === tile[0] && m.row === tile[1]);
    if (!mark) { tip.hidden = true; return; }
    tip.replaceChildren(...mark.problems.flatMap(p => [
      el('div', 'live-friendly', friendlyMessage(p)),
      el('div', 'live-raw', p.raw),
    ]));
    tip.hidden = false;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = mx + 14, y = my + 14;
    if (x + tw > stage.clientWidth) x = Math.max(4, mx - tw - 12);
    if (y + th > stage.clientHeight) y = Math.max(4, my - th - 12);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  });

  renderAll();
  return api;
}
