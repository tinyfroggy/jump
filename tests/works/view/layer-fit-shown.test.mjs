// "Will the game ever show this picture?" must have one answer for the editor's list and canvas,
// the save check, "Bring in" and the resize confirm. The oracle here is the game itself: the
// rects screenRects puts on the 480x270 screen as the camera runs from one end of the room to
// the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { screenRects, itemShownInGame, itemVisibleInRoom, itemLost, itemShownPx, broughtIn, clampedPos, gameCamFrameRect, placeCaption, fitCaptionText, seenRect, roomMid, MIN_SHOWN_PX, VIEW_W, VIEW_H } from '../../../js/works/view/layer-fit.js';
import { checkArt } from '../../../tools/works/custom-apply.mjs';
import { parseProblem, friendlyMessage, tileMarks, bannerProblems } from '../../../editor/rooms/live-checks-core.js';
import { resizeImpact } from '../../../editor/rooms/room-resize.js';

const IW = 48, IH = 48;
const drawing = { palette: { '.': null, a: '#ffffff' }, frames: [Array(IH).fill('a'.repeat(IW))] };

// The author gate's picture warnings for `items` in a room of wc x hc screens.
function gate(items, wc = 1, hc = 1) {
  const old = CUSTOM.scenery, oldSprites = CUSTOM.sprites;
  try {
    CUSTOM.sprites = { pic: drawing };
    CUSTOM.scenery = { A9: { items: items.map(it => ({ art: 'pic', layer: 'back', ...it })) } };
    const errors = [], warnings = [];
    checkArt({ A9: { w: 30 * wc, h: 17 * hc } }, errors, warnings);
    return [...errors, ...warnings].filter(m => /picture at/.test(m));
  } finally {
    CUSTOM.scenery = old; CUSTOM.sprites = oldSprites;
  }
}

// Seen by the game, one axis at a time (x and y each depend only on their own camera axis): the
// other axis is held at a spot every camera shows, and the camera runs in half-pixel steps.
function gameShows(it, W, H) {
  const axis = (key, span, view, size) => {
    const other = key === 'x'
      ? { y: Math.round((H - IH) / 2), repeatY: 0 }
      : { x: Math.round((W - IW) / 2), repeat: 0 };
    const probe = { ...it, ...other }, maxCam = Math.max(0, span - view);
    const need = Math.min(MIN_SHOWN_PX, size, view);
    // The camera's run is sampled every 2px (both ends exactly). That cannot step over a showing
    // picture: the screen positions that count span more than 400px, far more than one step moves it.
    const step = 2;
    for (let cam = 0; ; cam = Math.min(maxCam, cam + step)) {
      // The held axis keeps its camera in the middle of its run, where its spot is on screen.
      const at = key === 'x' ? { x: cam, y: Math.max(0, H - VIEW_H) / 2 } : { x: Math.max(0, W - VIEW_W) / 2, y: cam };
      for (const r of screenRects(probe, IW, IH, W, H, at)) {
        const s = key === 'x' ? r.x : r.y;
        if (Math.min(s + size, view) - Math.max(s, 0) >= need) return true;
      }
      if (cam >= maxCam) return false;
    }
  };
  return axis('x', W, VIEW_W, IW) && axis('y', H, VIEW_H, IH);
}

const ROOMS = [[1, 1], [2, 1], [6, 1], [1, 6], [3, 3]];
const DEPTHS = [0, 0.1, 0.2, 0.5, 1, 1.3];

test('shown-in-game agrees with the game\'s screen for every room size, depth and position', () => {
  let shown = 0, lost = 0;
  for (const [wc, hc] of ROOMS) {
    const W = wc * VIEW_W, H = hc * 272;
    const spots = (span, size) => [-900, -size, -size + 7, -size + 8, 0, 265, Math.round(span / 2), span - 265, span - 8, span - 7, span, span + 300];
    for (const depth of DEPTHS) {
      const mid = [{ x: 265, y: Math.round((H - IH) / 2) }, { x: Math.round((W - IW) / 2), y: 74 }];
      const items = [
        ...spots(W, IW).map(x => ({ x, y: mid[0].y, depth })),
        ...spots(H, IH).map(y => ({ x: mid[1].x, y, depth })),
      ];
      // The exact edges of what this depth can reach, one pixel either side.
      for (const edge of [(W - VIEW_W) / 2 * (1 - depth) - IW + MIN_SHOWN_PX, W - (W - VIEW_W) / 2 * (1 - depth) - MIN_SHOWN_PX]) {
        for (const d of [-2, -1, 0, 1, 2]) items.push({ x: Math.round(edge) + d, y: mid[0].y, depth });
      }
      for (const it of items) {
        const item = { layer: 'sky', art: 'pic', ...it };
        const want = gameShows(item, W, H);
        assert.equal(itemShownInGame(item, IW, IH, W, H), want, `${wc}x${hc} depth ${depth} at ${item.x},${item.y}: the game ${want ? 'shows' : 'never shows'} it`);
        if (want) shown++; else lost++;
      }
    }
  }
  assert.ok(shown > 300 && lost > 150, `both answers are exercised (${shown} shown, ${lost} lost)`);
});

test('shown-in-game agrees with the game for repeating pictures (gaps included)', () => {
  for (const [wc, hc] of [[1, 1], [2, 1], [3, 3]]) {
    const W = wc * VIEW_W, H = hc * 272;
    for (const depth of [0, 0.2, 1, 1.3]) for (const repeat of [100, 700, 4096]) for (const x of [-900, -41, 265, 900, 5000]) {
      for (const item of [{ x, y: 100, repeat, depth }, { x: Math.round((W - IW) / 2), y: x, repeatY: repeat, depth }]) {
        const want = gameShows(item, W, H);
        assert.equal(itemShownInGame(item, IW, IH, W, H), want, `${wc}x${hc} ${JSON.stringify(item)}`);
      }
    }
  }
});

test('the save check warns exactly when the game never shows a picture', () => {
  // A sky picture near the left end of a wide room: inside the room, never on screen.
  const moon = { layer: 'sky', x: 265, y: 74, depth: 0.2 };
  const unseen = gate([moon], 6, 1);
  assert.equal(unseen.length, 1, 'a far picture no camera reaches is warned about');
  assert.match(unseen[0], /scenery A9 #1: the picture at 265,74 never shows on screen at its depth/);
  assert.equal(itemLost(moon, IW, IH, 6 * VIEW_W, 272), 'unseen');
  assert.deepEqual(gate([{ ...moon, depth: 1 }], 6, 1), [], 'at room depth the same spot shows');
  // A close-up picture just outside the room still passes the screen: no warning.
  assert.deepEqual(gate([{ layer: 'front', x: -60, y: 74, depth: 1.3 }], 6, 1), []);
  // Only a sliver inside is as good as lost — but the game does show those pixels, so the
  // words say "at most N px", not "never" (V6-backdrops-3).
  assert.match(gate([{ x: -47, y: 74 }]).join(), /shows at most 1 px on screen/);
  assert.match(gate([{ x: -100, y: 74 }]).join(), /is outside the room — bring it inside or remove it/, 'nothing reaching the screen keeps the plain outside words');
  assert.deepEqual(gate([{ x: -40, y: 74 }]), [], `${MIN_SHOWN_PX}px bleeding in from an edge stays legal`);
});

test('Bring in leaves the whole picture inside the room and on screen, at every depth', () => {
  for (const [wc, hc] of ROOMS) {
    const W = wc * VIEW_W, H = hc * 272;
    for (const depth of DEPTHS) for (const [x, y] of [[-900, 100], [-47, 100], [265, 74], [5000, -4000], [W - 1, H - 1]]) {
      const item = { layer: 'sky', art: 'pic', x, y, depth };
      if (!itemLost(item, IW, IH, W, H)) continue;
      const moved = { ...item, ...broughtIn(item, IW, IH, W, H) };
      const where = `${wc}x${hc} depth ${depth} from ${x},${y} -> ${moved.x},${moved.y}`;
      assert.equal(itemLost(moved, IW, IH, W, H), '', `still lost: ${where}`);
      assert.ok(moved.x >= 0 && moved.x + IW <= W && moved.y >= 0 && moved.y + IH <= H, `not wholly inside the room: ${where}`);
      assert.ok(itemShownInGame(moved, IW, IH, W, H, IW), `never wholly on screen: ${where}`);
    }
  }
  // A repeating picture whose copies all miss the screen is brought in too.
  const rep = { x: 3000, y: 100, repeat: 4096, depth: 0.2 };
  assert.equal(itemLost(rep, IW, IH, VIEW_W, 272), 'outside');
  assert.equal(itemLost({ ...rep, ...broughtIn(rep, IW, IH, VIEW_W, 272) }, IW, IH, VIEW_W, 272), '');
});

test('dragging or typing a position keeps a visible part of the picture in the room', () => {
  for (const [x, y] of [[-900, 100], [-47, -47], [5000, 5000]]) {
    const item = { x, y };
    const at = { ...item, ...clampedPos(item, IW, IH, VIEW_W, 272) };
    assert.ok(itemVisibleInRoom(at, IW, IH, VIEW_W, 272));
    assert.deepEqual(gate([at]), [], `clamped ${x},${y} -> ${at.x},${at.y} is not warned about`);
    const seenW = Math.min(at.x + IW, VIEW_W) - Math.max(at.x, 0), seenH = Math.min(at.y + IH, 272) - Math.max(at.y, 0);
    assert.ok(seenW >= MIN_SHOWN_PX && seenH >= MIN_SHOWN_PX, `only ${seenW}x${seenH}px left in the room`);
  }
});

test('a picture warning is about a picture: its pixel position is never read as a tile', () => {
  const [line] = gate([{ x: -100, y: 40 }]);
  const p = parseProblem(line);
  assert.equal(p.room, 'A9');
  assert.deepEqual([p.col, p.row], [null, null]);
  assert.deepEqual(p.picture, { index: 0, x: -100, y: 40 });
  assert.equal(p.kind, 'picture-outside');
  assert.doesNotMatch(friendlyMessage(p), /-100/);
  assert.deepEqual(tileMarks([p], 'A9'), []);
  assert.deepEqual(bannerProblems([p], 'A9'), [], 'the canvas marks the picture itself');
  const [far] = gate([{ layer: 'sky', x: 265, y: 74, depth: 0.2 }], 6, 1);
  assert.equal(parseProblem(far).kind, 'picture-unseen');
  // Block warnings still name tiles.
  const block = parseProblem("scenery A9: block 'rock' outside the room at 40,2");
  assert.deepEqual([block.col, block.row, block.picture], [40, 2, undefined]);
});

test('the resize summary counts only pictures that really shift', () => {
  const map = Array.from({ length: 17 * 3 }, () => '.'.repeat(30 * 3));
  const data = { rooms: { A9: { name: 'Big', rects: [[1, 20, 3, 3]], map } }, doors: [], scenery: {} };
  const sizeOf = () => ({ w: IW, h: IH });
  const impact = items => {
    data.scenery.A9 = { items: items.map(it => ({ art: 'pic', layer: 'back', ...it })) };
    return resizeImpact(data, {}, 'A9', 1, 1, sizeOf).scenery;
  };
  // Room-depth pictures never shift; folding a repeat onto the same copies is no shift either.
  const plain = impact([{ x: 1200, y: 40 }, { x: 900, y: 100, repeat: 900 }, { x: 10, y: 10 }]);
  assert.deepEqual([plain.items, plain.moved], [1, 0]);
  const far = impact([{ layer: 'sky', x: 600, y: 300, depth: 0.2 }]);
  assert.deepEqual([far.items, far.moved], [0, 1], 'a far picture moves with the centre');
  // A close-up picture that lands just outside but still passes the screen is kept.
  const close = impact([{ layer: 'front', x: -40, y: 40, depth: 1.3 }]);
  assert.equal(close.items, 0);
});

// --- V6-backdrops-1: the drag/nudge clamp must agree with the shown rule -----------------------
// Most of the picture reaching the screen over every whole camera (the same sweep gameShows
// uses, keeping the largest overlap instead of the first that counts).
function gameMaxPx(it, W, H) {
  const axis = (key, span, view, size) => {
    const other = key === 'x'
      ? { y: Math.round((H - IH) / 2), repeatY: 0 }
      : { x: Math.round((W - IW) / 2), repeat: 0 };
    const probe = { ...it, ...other }, maxCam = Math.max(0, span - view);
    let best = 0;
    for (let cam = 0; ; cam = Math.min(maxCam, cam + 1)) {
      const at = key === 'x' ? { x: cam, y: Math.max(0, H - VIEW_H) / 2 } : { x: Math.max(0, W - VIEW_W) / 2, y: cam };
      for (const r of screenRects(probe, IW, IH, W, H, at)) {
        const s = key === 'x' ? r.x : r.y;
        best = Math.max(best, Math.min(s + size, view) - Math.max(s, 0));
      }
      if (cam >= maxCam) return best;
    }
  };
  return Math.min(axis('x', W, VIEW_W, IW * (it.scale || 1)), axis('y', H, VIEW_H, IH * (it.scale || 1)));
}

test('V6-backdrops-1: clampedPos leaves a picture the game shows exactly where it is', () => {
  // The verifier's case: widened to 6 screens, a close-up picture sits at x=-360 and shows at
  // the entry camera; one ArrowDown used to snap it to x=-40 (a 320px jump in the game).
  const close = { layer: 'front', art: 'pic', x: -360, y: 100, depth: 1.3 };
  assert.deepEqual(clampedPos(close, IW, IH, 6 * VIEW_W, 272), { x: -360, y: 100 }, 'the grown-room spot is untouched');
  assert.deepEqual(clampedPos({ ...close, y: 101 }, IW, IH, 6 * VIEW_W, 272), { x: -360, y: 101 }, 'a 1px nudge moves it 1px');
  // The shown range's edge: 1px past it clamps 1px back, not all the way to the room's edge.
  assert.deepEqual(clampedPos({ ...close, x: -401 }, IW, IH, 6 * VIEW_W, 272), { x: -400, y: 100 }, 'just past the shown edge stops at the edge');
  // Everywhere: a shown picture (no repeat) is never moved, at any room size and depth.
  for (const [wc, hc] of ROOMS) {
    const W = wc * VIEW_W, H = hc * 272;
    for (const depth of DEPTHS) for (const item of [
      { x: -900, y: 100, depth }, { x: -360, y: 100, depth }, { x: 265, y: 100, depth },
      { x: Math.round((W - IW) / 2), y: -200, depth }, { x: W - 10, y: H - 10, depth }, { x: W + 800, y: 100, depth },
    ]) {
      if (!itemShownInGame(item, IW, IH, W, H)) continue;
      assert.deepEqual(clampedPos(item, IW, IH, W, H), { x: item.x, y: item.y }, `${wc}x${hc} depth ${depth} at ${item.x},${item.y} must not move`);
      const nudged = { ...item, y: item.y + 1 };
      if (itemShownInGame(nudged, IW, IH, W, H))
        assert.deepEqual(clampedPos(nudged, IW, IH, W, H), { x: item.x, y: item.y + 1 }, 'a nudge that stays shown moves by the nudge');
    }
  }
});

test('V6-backdrops-1: clampedPos stays idempotent and keeps shown repeats on screen', () => {
  const cases = [
    // A shown close-up repeat folds phase-preservingly (the BGL-4 contract), copies unchanged.
    [{ layer: 'front', x: -360, y: 100, depth: 1.3, repeat: 100 }, 6 * VIEW_W, 272],
    // Spacing wider than the room: every copy misses the room, one still passes the screen.
    // The fold must keep that phase, not the stranded rescue (which would teleport the copies).
    [{ layer: 'front', x: -150, y: 10, depth: 1.6, repeat: 1500 }, 960, 272],
    [{ layer: 'front', x: -500, y: 10, depth: 2, repeat: 2000 }, 2880, 544],
    [{ layer: 'sky', x: 5000, y: -500, depth: 0.2, repeat: 700, repeatY: 300 }, 2880, 544],
    [{ layer: 'front', x: 9999, y: 9999, depth: 1.3 }, 960, 272],
  ];
  for (const [it, W, H] of cases) {
    const once = clampedPos(it, IW, IH, W, H);
    assert.deepEqual(clampedPos({ ...it, ...once }, IW, IH, W, H), once, `re-clamp moved ${JSON.stringify(it)}`);
    if (itemShownInGame(it, IW, IH, W, H)) {
      assert.ok(itemShownInGame({ ...it, ...once }, IW, IH, W, H), `shown picture lost by clamping: ${JSON.stringify(it)} -> ${JSON.stringify(once)}`);
      for (const [axis, step] of [['x', it.repeat || 0], ['y', it.repeatY || 0]]) {
        const st = step ? ((+it[axis] - once[axis]) % step + step) % step : 0;
        assert.ok(st < 1e-9 || Math.abs(st - step) < 1e-9, `${axis} changed phase by ${st}: ${JSON.stringify(it)} -> ${JSON.stringify(once)}`);
      }
    }
  }
});

// --- V6-backdrops-3: a sliver is shown, a little — the words must say so ------------------------

test('V6-backdrops-3: itemShownPx is the most the game shows, and "at most" is true', () => {
  const cases = [
    [{ x: -40, y: 74, scale: 0.9 }, VIEW_W, 272], // the verifier's 3px strip
    [{ x: -47, y: 74 }, VIEW_W, 272], // 1px inside
    [{ x: -100, y: 74 }, VIEW_W, 272], // nothing at all
    [{ layer: 'sky', x: 919, y: 100, depth: 0.2 }, 6 * VIEW_W, 272], // 7px at its depth, full at depth 1
    [{ layer: 'sky', x: 265, y: 74, depth: 0.2 }, 6 * VIEW_W, 272], // never, at any camera
    [{ layer: 'front', x: -360, y: 100, depth: 1.3, repeat: 100 }, 6 * VIEW_W, 272], // a shown repeat
  ];
  for (const [it, W, H] of cases) {
    const got = itemShownPx(it, IW, IH, W, H);
    const shown = gameMaxPx({ layer: 'back', ...it }, W, H);
    assert.ok(got >= shown - 1e-9, `"at most ${got}px" but the game shows ${shown}px of ${JSON.stringify(it)}`);
    assert.ok(got <= Math.max(shown + 2, 1), `"at most ${got}px" overshoots the game's ${shown}px for ${JSON.stringify(it)}`);
    if (!itemShownInGame(it, IW, IH, W, H) && itemLost(it, IW, IH, W, H)) {
      assert.ok(got < MIN_SHOWN_PX || shown < MIN_SHOWN_PX, `lost but reports ${got}px shown: ${JSON.stringify(it)}`);
      if (shown === 0) assert.equal(got, 0, `nothing reaches the screen: ${JSON.stringify(it)}`);
      else assert.ok(got >= 1, `a sliver (${shown}px) is reported as nothing: ${JSON.stringify(it)}`);
    }
  }
  assert.equal(itemShownPx({ layer: 'sky', x: 919, y: 100, depth: 0.2 }, IW, IH, 6 * VIEW_W, 272), 7, 'the 7px far sliver');
  assert.equal(itemLost({ layer: 'sky', x: 919, y: 100, depth: 0.2 }, IW, IH, 6 * VIEW_W, 272), 'unseen');
});

test('V6-backdrops-3: the save check, the live check and this editor say "sliver" only when a sliver shows', () => {
  const [sliver] = gate([{ x: -47, y: 74 }]);
  const p = parseProblem(sliver);
  assert.equal(p.kind, 'picture-sliver', sliver);
  assert.deepEqual(p.picture, { index: 0, x: -47, y: 74 });
  assert.match(friendlyMessage(p), /only a sliver on screen/, 'the friendly words do not say nobody sees it');
  // A far picture showing 7px at its depth is warned as a sliver, never as unseen.
  const [far] = gate([{ layer: 'sky', x: 919, y: 100, depth: 0.2 }], 6, 1);
  assert.match(far, /shows at most 7 px on screen at its depth/, far);
  assert.equal(parseProblem(far).kind, 'picture-sliver');
  // Truly unseen keeps the old words and kind.
  const [moon] = gate([{ layer: 'sky', x: 265, y: 74, depth: 0.2 }], 6, 1);
  assert.match(moon, /never shows on screen at its depth/);
  assert.equal(parseProblem(moon).kind, 'picture-unseen');
  const [out] = gate([{ x: -100, y: 40 }]);
  assert.equal(parseProblem(out).kind, 'picture-outside');
});

// --- V6-backdrops-2: the Game-camera frame always fits the stage ------------------------------

test('V6-backdrops-2: the game-camera frame is slid and scaled to stay wholly on the stage', () => {
  // Already visible: left exactly where the room puts it.
  assert.deepEqual(gameCamFrameRect(10, 20, { x: 100, y: 50, zoom: 1 }, 1000, 700), { x: 110, y: 70, w: 480, h: 270, scale: 1 });
  for (const stage of [[1000, 700], [700, 500], [1400, 1000], [480, 300]]) {
    for (const zoom of [0.25, 0.75, 1, 2, 4]) for (const view of [{ x: -1200, y: -300, zoom }, { x: 0, y: 0, zoom }, { x: 300, y: -900, zoom }]) {
      for (const cam of [{ x: 0, y: 0 }, { x: 2400, y: 900 }, { x: 1200, y: 450 }]) {
        const r = gameCamFrameRect(cam.x, cam.y, view, stage[0], stage[1]);
        assert.ok(r.x >= 8 - 1e-9 && r.y >= 8 - 1e-9, `frame top-left off stage ${stage} zoom ${zoom}: ${JSON.stringify(r)}`);
        assert.ok(r.x + r.w <= stage[0] - 8 + 1e-9 && r.y + r.h <= stage[1] - 8 + 1e-9, `frame spills off stage ${stage} zoom ${zoom}: ${JSON.stringify(r)}`);
        assert.ok(r.scale > 0 && r.scale <= 1 && Math.abs(r.w - 480 * zoom * r.scale) < 1e-9, `frame size wrong: ${JSON.stringify(r)}`);
      }
    }
  }
});

test('V6-backdrops-4: the depth caption sits at its frame\'s bottom right, clear of the hatched line\'s left end', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  // Wave 9 (V7-backdrops-1): the placement now goes through placeCaption, which guarantees the
  // box is inside frame ∩ canvas and clear of the hatched caption placed before it.
  assert.match(src, /caption\(cap, \{ frame: s, baseSize: 11 \* px, pad: 4 \* px, corner: 'br', minSize: 6 \* px \}\)/, 'depth caption prefers its frame\'s bottom right');
  assert.ok(src.includes("caption('hatched = the game sky fills this at every camera'"), 'hatched caption is placed by the same rule, at the bottom line\'s left end');
  assert.ok(!src.includes("g.fillText('on screen at this depth', s.x + 4 * px, s.y + s.h - 6 * px)"), 'the colliding left-aligned bottom placement is gone');
  assert.ok(!src.includes('const capR'), 'the hand-rolled right-align maths is gone');
});

// --- V7-backdrops-1: no caption spills out of its frame, off the canvas, or onto another -------
// The simulation below copies drawArt's caption calls (same frames, pads, anchors and order)
// with a monospace measurer, over every room size the editor allows, zooms from the wheel's
// minimum to a close-up, several stage sizes, and views from centred to panned to a 48px strip
// (keepInView's limit). The old layout (fixed-size single line from the frame's top-left)
// fails this everywhere the frame is narrower than the words.
const captionMeasure = (t, s) => t.length * s * 0.6;
const insideRect = (b, r) => b.x >= r.x - 1e-6 && b.y >= r.y - 1e-6 && b.x + b.w <= r.x + r.w + 1e-6 && b.y + b.h <= r.y + r.h + 1e-6;
const overlapArea = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const intersectRect = (a, b) => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y };
};
const GHOST_LABELS = ['only a sliver shows', 'never on screen', 'outside the room', 'outside: seen in passing'];

function artCaptions({ W, H, stageW, stageH, zoom, view, depth = 0.2 }) {
  const px = 1 / zoom; // devicePixelRatio 1 in the harness
  const visL = -view.x / zoom, visT = -view.y / zoom;
  const canvas = { x: visL, y: visT, w: stageW / zoom, h: stageH / zoom };
  const placed = [], out = [];
  const put = (name, text, opts) => {
    const layout = placeCaption(text, { canvas, measure: captionMeasure, occupied: placed, ...opts });
    out.push({ name, text, frame: opts.frame, pad: opts.pad || 0, baseSize: opts.baseSize, minSize: opts.minSize ?? opts.baseSize / 2, layout });
    if (layout) placed.push(layout);
    return layout;
  };
  if (W > 480 || H > 272) {
    const m = roomMid(W, H);
    put('middle', 'the screen, camera in the middle', { frame: { x: m.x, y: m.y, w: 480, h: 270 }, baseSize: 12 * px, pad: 4 * px, corner: 'tl', minSize: 6 * px });
  }
  put('hatched', 'hatched = the game sky fills this at every camera', { frame: { x: 0, y: 0, w: W, h: H }, baseSize: 11 * px, pad: 6 * px, corner: 'bl', minSize: 6 * px });
  const ghostBounds = [
    { x: -40, y: 24, w: 140, h: 90 }, { x: 120, y: 120, w: 70, h: 70 },
    { x: W - 30, y: H - 50, w: 130, h: 90 }, { x: 120, y: 120, w: 70, h: 70 },
    { x: W / 2 - 35, y: -30, w: 70, h: 70 },
  ];
  ghostBounds.forEach((b, i) => put(`ghost${i}`, GHOST_LABELS[i % GHOST_LABELS.length],
    { frame: canvas, baseSize: 11 * px, pad: 4 * px, at: { x: b.x0 ?? b.x, y: b.y - 4 * px - 11 * px * 1.25 }, minSize: 6 * px }));
  if (depth < 1) put('depth', 'on screen at this depth', { frame: seenRect({ depth }, W, H), baseSize: 11 * px, pad: 4 * px, corner: 'br', minSize: 6 * px });
  put('cut', '480 x 272', { frame: { x: W * 0.4, y: H * 0.4, w: 120, h: 80 }, baseSize: 12 * px, pad: 3 * px, corner: 'tl', minSize: 6 * px });
  put('baking', 'painting the room art…', { frame: canvas, baseSize: 14 * px, pad: 8 * px, at: { x: visL + 8 * px, y: visT + 8 * px }, minSize: 7 * px });
  return { canvas, out };
}

function viewsFor(W, H, stageW, stageH, zoom) {
  const rw = W * zoom, rh = H * zoom;
  const centred = [(stageW - rw) / 2, (stageH - rh) / 2];
  return {
    centred: { x: centred[0], y: centred[1], zoom },
    origin: { x: 0, y: 0, zoom },
    rightStrip: { x: stageW - 48, y: centred[1], zoom },
    bottomStrip: { x: centred[0], y: stageH - 48, zoom },
    cornerStrip: { x: stageW - 48, y: stageH - 48, zoom },
    farCorner: { x: 48 - rw, y: 48 - rh, zoom },
  };
}

// The pieces of `region` not covered by any occupied box (guillotine subtraction, as an
// oracle): a caption may be omitted only when no free piece can hold its words at the
// readable minimum size (V8-BG-2) — either the frame ∩ canvas intersection is empty,
// captions placed earlier cover it completely, or what is left is a sliver too small to
// read in. (Before wave 10 any positive area counted, and slivers got sub-pixel text.)
function freePieces(region, occupied) {
  let pieces = [region];
  for (const o of occupied) {
    const next = [];
    for (const p of pieces) {
      if (overlapArea(p, o) <= 0) { next.push(p); continue; }
      const x0 = Math.max(p.x, o.x), x1 = Math.min(p.x + p.w, o.x + o.w);
      const y0 = Math.max(p.y, o.y), y1 = Math.min(p.y + p.h, o.y + o.h);
      if (x0 > p.x) next.push({ x: p.x, y: p.y, w: x0 - p.x, h: p.h });
      if (x1 < p.x + p.w) next.push({ x: x1, y: p.y, w: p.x + p.w - x1, h: p.h });
      if (y0 > p.y) next.push({ x: x0, y: p.y, w: x1 - x0, h: y0 - p.y });
      if (y1 < p.y + p.h) next.push({ x: x0, y: y1, w: x1 - x0, h: p.y + p.h - y1 });
    }
    pieces = next;
  }
  return pieces.filter(p => p.w > 0 && p.h > 0);
}

function assertCaptionsHold(caps, canvas, where) {
  let drawn = 0;
  const occupiedBefore = [];
  for (const c of caps) {
    if (!c.layout) {
      const r = intersectRect(c.frame, canvas);
      const region = { x: r.x + c.pad, y: r.y + c.pad, w: r.w - 2 * c.pad, h: r.h - 2 * c.pad };
      const roomForIt = region.w > 0 && region.h > 0 &&
        freePieces(region, occupiedBefore).some(p => fitCaptionText(c.text, p.w, p.h, c.baseSize, captionMeasure, c.minSize));
      assert.ok(!roomForIt,
        `${where}: ${c.name} omitted though a free piece of its frame ∩ canvas can hold it at readable size`);
      continue;
    }
    occupiedBefore.push(c.layout);
    drawn++;
    assert.ok(insideRect(c.layout, c.frame), `${where}: ${c.name} spills out of its frame: ${JSON.stringify({ ...c.layout, text: c.text })}`);
    assert.ok(insideRect(c.layout, canvas), `${where}: ${c.name} spills off the canvas`);
    assert.equal(c.layout.lines.join(' '), c.text, `${where}: ${c.name} changed its words`);
    assert.ok(c.layout.fontSize >= c.minSize - 1e-9, `${where}: ${c.name} shrunk below readable size (${c.layout.fontSize} < ${c.minSize})`);
  }
  for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) {
    const a = caps[i].layout, b = caps[j].layout;
    if (a && b) assert.ok(overlapArea(a, b) <= 1e-6, `${where}: ${caps[i].name} overlaps ${caps[j].name}`);
  }
  return drawn;
}

test('V7-backdrops-1: every art caption fits its frame and the canvas, and captions never overlap', () => {
  let drawn = 0, combos = 0;
  for (const [wc, hc] of [[1, 1], [2, 1], [6, 1], [1, 2], [1, 6], [3, 3], [6, 6]]) {
    const W = wc * 480, H = hc * 272;
    for (const [stageW, stageH] of [[1400, 900], [900, 600], [640, 480]]) {
      for (const zoom of [0.15, 0.27, 0.53, 0.75, 1, 2, 4]) {
        for (const [mode, view] of Object.entries(viewsFor(W, H, stageW, stageH, zoom))) {
          const { canvas, out } = artCaptions({ W, H, stageW, stageH, zoom, view });
          drawn += assertCaptionsHold(out, canvas, `${wc}x${hc} stage ${stageW}x${stageH} zoom ${zoom} ${mode}`);
          combos++;
        }
      }
    }
  }
  assert.ok(combos > 800 && drawn > combos * 4, `the sweep really ran (${combos} combos, ${drawn} captions)`);
  // Every far depth gets its caption checked too, in a wide and a tall room.
  for (const depth of [0, 0.1, 0.35, 0.5, 0.8, 0.95]) {
    for (const [W, H] of [[2880, 272], [480, 1632], [1440, 816]]) {
      for (const zoom of [0.27, 0.75, 2]) {
        const view = viewsFor(W, H, 1100, 700, zoom).centred;
        const { canvas, out } = artCaptions({ W, H, stageW: 1100, stageH: 700, zoom, view, depth });
        assertCaptionsHold(out, canvas, `depth ${depth} ${W}x${H} zoom ${zoom}`);
      }
    }
  }
});

test('V7-backdrops-1: at the fitted zoom the captions stay readable inside their frames', () => {
  // A22 (6x1) whole room fitted: the middle frame is 480x270 room px ≈ 130x73 stage px.
  const W = 2880, H = 272, zoom = 0.27, stageW = 1100, stageH = 700;
  const view = viewsFor(W, H, stageW, stageH, zoom).centred;
  const { out } = artCaptions({ W, H, stageW, stageH, zoom, view, depth: 0.5 });
  const byName = Object.fromEntries(out.map(c => [c.name, c]));
  assert.ok(byName.middle.layout, 'middle caption drawn');
  assert.ok(byName.middle.layout.fontSize * zoom >= 11, `middle caption readable (stage font ${byName.middle.layout.fontSize * zoom})`);
  assert.ok(byName.hatched.layout && byName.depth.layout, 'hatched and depth captions drawn');
  // The Game-camera caption at the same fitted zoom: full size, wrapped inside the frame.
  const fr = gameCamFrameRect(0, 0, view, stageW, stageH);
  const stage = { x: 0, y: 0, w: stageW, h: stageH };
  const game = placeCaption('the game screen here — move the mouse', { frame: fr, canvas: stage, baseSize: 12, measure: captionMeasure, pad: 8, corner: 'tl', minSize: 6 });
  assert.ok(game, 'game-camera caption drawn');
  assert.ok(insideRect(game, fr) && insideRect(game, stage), 'game-camera caption inside frame and canvas');
  assert.equal(game.fontSize, 12, 'game-camera caption at full size');
  assert.ok(game.lines.length > 1, 'game-camera caption wrapped instead of spilling');
});

test('V7-backdrops-1: the Game-camera caption fits its frame on the canvas at every zoom, camera and stage', () => {
  let checked = 0;
  for (const [stageW, stageH] of [[1400, 900], [900, 600], [640, 480]]) {
    for (const zoom of [0.15, 0.27, 0.53, 0.75, 1, 2, 4, 8]) {
      for (const view of [{ x: -1200, y: -300, zoom }, { x: 0, y: 0, zoom }, { x: 300, y: -900, zoom }]) {
        for (const [W, H] of [[480, 272], [2880, 272], [480, 1632], [2880, 1632]]) {
          for (const cam of [{ x: 0, y: 0 }, { x: Math.max(0, W - 480), y: Math.max(0, H - 270) }, { x: Math.max(0, W - 480) / 2, y: Math.max(0, H - 270) / 2 }]) {
            const fr = gameCamFrameRect(cam.x, cam.y, view, stageW, stageH);
            const stage = { x: 0, y: 0, w: stageW, h: stageH };
            const game = placeCaption('the game screen here — move the mouse', { frame: fr, canvas: stage, baseSize: 12, measure: captionMeasure, pad: 8, corner: 'tl', minSize: 6 });
            assert.ok(game, `caption omitted at zoom ${zoom} cam ${cam.x},${cam.y} stage ${stageW}x${stageH}`);
            assert.ok(game.fontSize >= 6 - 1e-9, `game-camera caption below readable size at zoom ${zoom}: ${game.fontSize}`);
            assert.ok(insideRect(game, fr), `spills past the frame at zoom ${zoom} cam ${cam.x},${cam.y}: ${JSON.stringify(game)} vs ${JSON.stringify(fr)}`);
            assert.ok(insideRect(game, stage), 'spills off the canvas');
            const baking = placeCaption('painting the room art…', { frame: stage, canvas: stage, baseSize: 14, measure: captionMeasure, pad: 8, at: { x: 8, y: 8 }, minSize: 7, occupied: [game] });
            assert.ok(baking && baking.fontSize >= 7 - 1e-9 && insideRect(baking, stage) && overlapArea(baking, game) <= 1e-6, 'baking caption clear of the game-camera caption');
            checked++;
          }
        }
      }
    }
  }
  assert.ok(checked > 800, `the sweep really ran (${checked} cases)`);
});

// --- Wave 10 (V8-backdrops-1/2, ported from the auditor's tear C4/C3) --------------------------
// C4: a ghost label whose preferred spot is covered by the label before it must sit just
// past that label, not fly to a far canvas corner. C3: a caption whose frame is visible
// only as a sliver must be omitted, not shrunk to a sub-pixel/readability-losing size.

test('V8-BG-1: a blocked ghost label stays near its preferred spot, below the label in the way', () => {
  const canvas = { x: 0, y: 0, w: 2880, h: 272 };
  for (const [occW, occH] of [[100, 20], [300, 40], [900, 80], [150, 60]]) {
    const occupied = [{ x: 0, y: 0, w: occW, h: occH }];
    const layout = placeCaption('never on screen', {
      frame: canvas, canvas, baseSize: 40, measure: captionMeasure, pad: 8, at: { x: 8, y: 8 }, occupied,
    });
    assert.ok(layout, `label omitted though the room below the occupied box is free (${occW}x${occH})`);
    assert.ok(layout.y - 8 <= occH + layout.h + 1,
      `label flew to y=${layout.y} though free room starts at y=${occH}: ${JSON.stringify(layout)}`);
    assert.ok(layout.x <= occW, `label flew sideways to x=${layout.x}: ${JSON.stringify(layout)}`);
    assert.ok(insideRect(layout, canvas) && overlapArea(layout, occupied[0]) <= 1e-6, 'label on canvas and clear');
    assert.ok(Math.hypot(layout.x - 8, layout.y - 8) < canvas.w / 4, 'label is near its picture, not at a far corner');
  }
  // And with no blockage the preferred spot itself is still used exactly.
  const free = placeCaption('never on screen', { frame: canvas, canvas, baseSize: 40, measure: captionMeasure, pad: 8, at: { x: 8, y: 8 } });
  assert.equal(free.x, 8); assert.equal(free.y, 8);
});

test('V8-BG-2: a caption in a sliver of visible frame is omitted instead of shrinking to unreadable', () => {
  const zoom = 0.27, px = 1 / zoom;
  // Height sliver (the auditor's C3 minimal case: a 9 stage px strip gave a 0.80px font).
  for (const stripStage of [8, 9, 12, 20, 40, 60]) {
    const stripRoom = stripStage / zoom;
    const layout = placeCaption('the screen, camera in the middle', {
      frame: { x: 0, y: 0, w: 480, h: 270 }, canvas: { x: 0, y: 270 - stripRoom, w: 4000, h: stripRoom + 200 },
      baseSize: 12 * px, measure: captionMeasure, pad: 4 * px, corner: 'tl', minSize: 6 * px,
    });
    assert.ok(!layout || layout.fontSize * zoom >= 6 - 1e-9,
      `strip ${stripStage} stage px gave font ${(layout?.fontSize ?? 0) * zoom}px: ${JSON.stringify(layout)}`);
  }
  const nine = placeCaption('the screen, camera in the middle', {
    frame: { x: 0, y: 0, w: 480, h: 270 }, canvas: { x: 0, y: 270 - 9 / zoom, w: 4000, h: 9 / zoom + 200 },
    baseSize: 12 * px, measure: captionMeasure, pad: 4 * px, corner: 'tl', minSize: 6 * px,
  });
  assert.equal(nine, null, 'the 9px sliver caption is omitted, not drawn at 0.8px');
  // Width sliver, same rule.
  const narrow = placeCaption('the screen, camera in the middle', {
    frame: { x: 0, y: 0, w: 480, h: 270 }, canvas: { x: 470, y: 0, w: 9 / zoom + 200, h: 4000 },
    baseSize: 12 * px, measure: captionMeasure, pad: 4 * px, corner: 'tl', minSize: 6 * px,
  });
  assert.ok(!narrow || narrow.fontSize * zoom >= 6 - 1e-9, 'width sliver caption readable or omitted');
  // fitCaptionText itself: below the minimum it returns null; at/above it keeps the size.
  assert.equal(fitCaptionText('the screen, camera in the middle', 300, 4, 40, captionMeasure, 20), null);
  const fits = fitCaptionText('the screen, camera in the middle', 400, 60, 40, captionMeasure, 20);
  assert.ok(fits && fits.fontSize >= 20, `caption at the readable minimum fits whole: ${JSON.stringify(fits)}`);
  // A caller that passes no minimum still gets the half-base floor from placeCaption.
  const floored = placeCaption('the screen, camera in the middle', {
    frame: { x: 0, y: 0, w: 480, h: 270 }, canvas: { x: 0, y: 270 - 9 / zoom, w: 4000, h: 9 / zoom + 200 },
    baseSize: 12 * px, measure: captionMeasure, pad: 4 * px, corner: 'tl',
  });
  assert.equal(floored, null, 'the default minimum (half the base size) also omits the sliver');
});

test('V8-TST-2: every art caption call site in rooms.js keeps its frame, anchor and readable minimum', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  // The sweep above copies these eight call sites; pin each one in the real editor so a
  // wrong frame/corner/pad/minimum there (e.g. the Game-camera caption framed by the whole
  // stage) fails here instead of passing silently. Argument order is the editor's own.
  const pins = [
    [/caption\('the screen, camera in the middle', \{ frame: \{ x: m\.x, y: m\.y, w: 480, h: 270 \}, baseSize: 12 \* px, pad: 4 \* px, corner: 'tl', minSize: 6 \* px \}\)/, 'middle-screen caption: its 480x270 frame at the room middle'],
    [/caption\('hatched = the game sky fills this at every camera', \{ frame: \{ x: 0, y: 0, w, h: hh \}, baseSize: 11 \* px, pad: 6 \* px, corner: 'bl', minSize: 6 \* px \}\)/, 'hatched caption: the whole room, bottom left'],
    [/caption\(label, \{ frame: canvasRect, baseSize: 11 \* px, pad: 4 \* px, at: \{ x: b\.x0, y: b\.y0 - 4 \* px - 11 \* px \* 1\.25 \}, minSize: 6 \* px \}\)/, 'ghost labels: the canvas, above their picture'],
    [/caption\(cap, \{ frame: s, baseSize: 11 \* px, pad: 4 \* px, corner: 'br', minSize: 6 \* px \}\)/, 'depth caption: its seen-rect, bottom right'],
    [/caption\(`\$\{b\.w\} x \$\{b\.h\}`, \{ frame: b, baseSize: 12 \* px, pad: 3 \* px, corner: 'tl', minSize: 6 \* px \}\)/, 'cut size: inside the cut box'],
    [/caption\('painting the room art…', \{ frame: canvasRect, baseSize: 14 \* px, pad: 8 \* px, at: \{ x: visL \+ 8 \* px, y: visT \+ 8 \* px \}, minSize: 7 \* px \}\)/, 'baking caption (whole room): the canvas top-left'],
    [/placeCaption\('the game screen here — move the mouse', \{ frame: fr, canvas: stageRect, baseSize: 12, measure: cssMeasure, pad: 8, corner: 'tl', minSize: 6 \}\)/, 'Game-camera caption: inside the game frame fr, not the whole stage'],
    [/placeCaption\('painting the room art…', \{ frame: stageRect, canvas: stageRect, baseSize: 14, measure: cssMeasure, pad: 8, at: \{ x: 8, y: 8 \}, occupied: capLayout \? \[capLayout\] : \[\], minSize: 7 \}\)/, 'baking caption (Game camera): the stage, clear of the caption above'],
  ];
  for (const [re, what] of pins) assert.match(src, re, what);
  assert.equal((src.match(/drawCaption\(g, (?:caption\(|placeCaption\(|capLayout)/g) || []).length, 8, 'exactly the eight pinned caption sites draw captions');
});

// --- Wave 11 (V9-backdrops-2): the nearest readable spot, at a smaller refit --------------------
// The candidate set had the full-size fit at the preferred spot and refits into the guillotine
// free pieces, but no refit-by-a-smaller-font ruled by the preferred spot, so a label whose
// full-size box is blocked only at its far edge flew past the block (the verifier's seeded
// search found 12 such geometries in 3000 synthetic occupied sets). The nearest readable
// placement in those cases is the minimum-font box slid to the blocking box's edge. The
// oracle below is the verifier's, ported: fonts sampled from min..base, positions slid to
// region and occupied edges, nearest by top-left distance; placements are then compared by
// point-to-box distance, the measure that says how far the label sits from where it belongs.
const pointToBoxDist = (p, b) => Math.hypot(
  Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), Math.max(b.y - p.y, 0, p.y - (b.y + b.h)));
function oracleWrap(text, W, H, font) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = []; let line = words[0];
  for (const wd of words.slice(1)) {
    const joined = `${line} ${wd}`;
    if (captionMeasure(joined, font) <= W) line = joined; else { lines.push(line); line = wd; }
  }
  lines.push(line);
  const w = Math.max(...lines.map(l => captionMeasure(l, font))), h = lines.length * font * 1.25;
  return w <= W && h <= H ? { w, h } : null;
}
function oracleNearest(text, region, occ, base, min, at) {
  let best = null;
  for (let i = 0; i <= 40; i++) {
    const font = min + (base - min) * i / 40;
    const fit = oracleWrap(text, region.w, region.h, font);
    if (!fit) continue;
    const xs = new Set([region.x, region.x + region.w - fit.w]);
    const ys = new Set([region.y, region.y + region.h - fit.h]);
    for (const o of occ) { xs.add(o.x + o.w); xs.add(o.x - fit.w); ys.add(o.y + o.h); ys.add(o.y - fit.h); }
    xs.add(Math.min(Math.max(at.x, region.x), region.x + region.w - fit.w));
    ys.add(Math.min(Math.max(at.y, region.y), region.y + region.h - fit.h));
    for (const x of xs) for (const y of ys) {
      if (!insideRect({ x, y, w: fit.w, h: fit.h }, region)) continue;
      const box = { x, y, w: fit.w, h: fit.h };
      if (occ.some(o => overlapArea(box, o) > 1e-6)) continue;
      const d2 = (x - at.x) ** 2 + (y - at.y) ** 2;
      if (!best || d2 < best.d2) best = { ...box, fontSize: font, d2 };
    }
  }
  return best;
}

test('V9-BG-2: a blocked label refits smaller beside the block instead of flying past it', () => {
  // The verifier's example geometries (seeded search, 3000 synthetic occupied sets): in each,
  // a readable minimum-font box sits at (or slid to the edge of) the preferred point itself,
  // while the full-size fit is blocked only at its far edge.
  const cases = [
    { text: 'only a sliver shows', W: 1262, H: 1109, occ: [{ x: 886, y: 147, w: 335, h: 173 }, { x: 840, y: 589, w: 214, h: 158 }], at: { x: 734, y: 204 }, base: 27, min: 14 },
    { text: 'outside the room', W: 1842, H: 226, occ: [{ x: 73, y: 91, w: 296, h: 130 }, { x: 296, y: 98, w: 157, h: 33 }], at: { x: 293, y: 111 }, base: 41, min: 21 },
    { text: 'outside the room', W: 2011, H: 481, occ: [{ x: 621, y: 441, w: 38, h: 43 }, { x: 1632, y: 430, w: 328, h: 187 }, { x: 367, y: 436, w: 335, h: 153 }], at: { x: 568, y: 423 }, base: 27, min: 14 },
    { text: 'only a sliver shows', W: 2307, H: 205, occ: [{ x: 946, y: 156, w: 139, h: 187 }, { x: 14, y: 73, w: 123, h: 100 }, { x: 1393, y: 11, w: 51, h: 152 }], at: { x: 8, y: 130 }, base: 34, min: 17 },
  ];
  for (const c of cases) {
    const canvas = { x: 0, y: 0, w: c.W, h: c.H };
    const layout = placeCaption(c.text, { frame: canvas, canvas, baseSize: c.base, measure: captionMeasure, pad: 0, at: c.at, occupied: c.occ, minSize: c.min });
    assert.ok(layout, `label omitted though a readable spot sits at its point: ${JSON.stringify(c)}`);
    assert.ok(layout.fontSize >= c.min - 1e-9, `below the readable minimum: ${JSON.stringify(layout)}`);
    assert.ok(insideRect(layout, canvas), `label escaped the canvas: ${JSON.stringify(layout)}`);
    for (const o of c.occ) assert.ok(overlapArea(layout, o) <= 1e-6, `label overlaps a placed caption: ${JSON.stringify(layout)}`);
    const oracle = oracleNearest(c.text, canvas, c.occ, c.base, c.min, c.at);
    assert.ok(oracle, 'oracle found no placement (test geometry is wrong)');
    const excess = pointToBoxDist(c.at, layout) - pointToBoxDist(c.at, oracle);
    assert.ok(excess <= Math.max(60, 2 * layout.h),
      `label sits ${excess.toFixed(0)} units farther from ${JSON.stringify(c.at)} than the nearest readable spot ${JSON.stringify(oracle)}: ${JSON.stringify(layout)}`);
  }
});

test('V9-BG-2: seeded synthetic geometries keep every label near the nearest readable spot', () => {
  // Port of the verifier's seeded search (same LCG and generation order, fewer trials for the
  // repo suite): no omissions while a readable placement exists, and no label farther from its
  // point than the oracle's nearest placement by more than max(60, 2*height).
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const texts = ['never on screen', 'outside the room', 'only a sliver shows', 'the screen, camera in the middle', 'painting the room art…', '480 x 272', 'hatched = the game sky fills this at every camera'];
  let checked = 0;
  for (let trial = 0; trial < 800; trial++) {
    const W = ri(300, 2400), H = ri(200, 1200);
    const canvas = { x: 0, y: 0, w: W, h: H };
    const occ = [];
    for (let i = 0, n = ri(1, 4); i < n; i++) occ.push({ x: ri(0, W - 50), y: ri(0, H - 40), w: ri(30, 400), h: ri(20, 200) });
    const at = { x: ri(0, W), y: ri(0, H) }, base = ri(10, 44), min = Math.max(2, Math.round(base / 2));
    const text = texts[ri(0, texts.length - 1)];
    const layout = placeCaption(text, { frame: canvas, canvas, baseSize: base, measure: captionMeasure, pad: 0, at, occupied: occ, minSize: min });
    const oracle = oracleNearest(text, canvas, occ, base, min, at);
    checked++;
    if (!oracle) continue;
    assert.ok(layout, `trial ${trial}: omitted though a readable placement exists ${JSON.stringify(oracle)} in ${JSON.stringify({ text, W, H, occ, at, base, min })}`);
    const excess = pointToBoxDist(at, layout) - pointToBoxDist(at, oracle);
    assert.ok(excess <= Math.max(60, 2 * layout.h),
      `trial ${trial}: label ${JSON.stringify(layout)} sits ${excess.toFixed(0)} farther from ${JSON.stringify(at)} than the nearest readable ${JSON.stringify(oracle)} (${JSON.stringify({ text, W, H, occ, base, min })})`);
  }
  assert.ok(checked === 800, 'the seeded search really ran');
});
