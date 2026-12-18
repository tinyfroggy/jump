// "Will the game ever show this picture?" must have one answer for the editor's list and canvas,
// the save check, "Bring in" and the resize confirm. The oracle here is the game itself: the
// rects screenRects puts on the 480x270 screen as the camera runs from one end of the room to
// the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { screenRects, itemShownInGame, itemVisibleInRoom, itemLost, broughtIn, clampedPos, MIN_SHOWN_PX, VIEW_W, VIEW_H } from '../../../js/works/view/layer-fit.js';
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
  // Only a sliver inside is as good as outside.
  assert.match(gate([{ x: -47, y: 74 }]).join(), /is outside the room/);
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
