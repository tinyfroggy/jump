// BEG-6: plain words first. editor/shared/words.js turns room ids, glyph letters, depth
// numbers and the enemy-slot count into the words a beginner sees first (the code stays as
// secondary text). Pure module, checked here without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { roomLabel, sizeText, glyphKeyText, enemySlotText, depthName, floatsText, DEPTH_CHOICES, SCREEN_TILES } from '../../editor/shared/words.js';

test('BEG-6: room labels put the name first and the id second', () => {
  assert.equal(roomLabel('A9', 'Beginner Test Room'), 'Beginner Test Room (room A9)');
  assert.equal(roomLabel('A9', ''), 'Room A9');
  assert.equal(roomLabel('A9', 'A9'), 'Room A9');
  assert.equal(roomLabel('A9'), 'Room A9');
});

test('BEG-6: sizes say screens in plain words with the tile count underneath', () => {
  assert.equal(sizeText(1, 1), '1 screen wide, 1 screen tall (30 x 17 tiles)');
  assert.equal(sizeText(2, 1), '2 screens wide, 1 screen tall (60 x 17 tiles)');
  assert.equal(sizeText(1, 3), '1 screen wide, 3 screens tall (30 x 51 tiles)');
  for (let w = 1; w <= 6; w++) for (let h = 1; h <= 6; h++) {
    assert.ok(sizeText(w, h).includes(`${w * SCREEN_TILES.w} x ${h * SCREEN_TILES.h} tiles`), `${w}x${h} tiles`);
  }
});

test('BEG-6: glyphs become "press X to paint it", with the name when known', () => {
  assert.equal(glyphKeyText('c'), 'press c to paint it');
  assert.equal(glyphKeyText('c', 'Salvager'), 'Salvager — press c to paint it');
  assert.equal(glyphKeyText('2', 'Beginner Bug'), 'Beginner Bug — press 2 to paint it');
  assert.equal(glyphKeyText(null, 'Rock'), 'Rock');
});

test('BEG-6: the enemy number keys are explained, including at the cap', () => {
  assert.match(enemySlotText(1), /^8 more you can make/);
  assert.match(enemySlotText(0), /^9 more you can make/);
  assert.match(enemySlotText(9), /no free number keys left/);
  assert.match(enemySlotText(12), /no free number keys left/);
  assert.match(enemySlotText(3, 5), /^2 more you can make/, 'the caller\'s real maximum is honoured');
});

test('BEG-6: depths have plain names; the number is only subtext', () => {
  for (const c of DEPTH_CHOICES) {
    assert.equal(depthName(c.value), c.label, `depth ${c.value} explained`);
    assert.ok(c.label.length > 2 && !/^\d/.test(c.label), 'label-first, not a bare number');
  }
  assert.equal(depthName(0.35), 'Middle distance');
  assert.equal(depthName(2), 'Close to the camera');
  assert.equal(depthName('junk'), 'Moves with the room');
  // Monotonic plainness: farther (smaller) depths never read as nearer than closer ones.
  const order = DEPTH_CHOICES.map(c => c.label);
  assert.ok(order.indexOf(depthName(0)) < order.indexOf(depthName(0.5)));
  assert.ok(order.indexOf(depthName(0.5)) < order.indexOf(depthName(1.5)));
});

test('BEG-6: floats becomes how it moves', () => {
  assert.equal(floatsText(true), 'Floats in the air');
  assert.equal(floatsText(false), 'Walks on the ground');
});
