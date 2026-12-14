// MV-04 play-test safety: after the page stalls (the main thread blocked for seconds, then catching
// up), the music transport must not schedule every missed note at once, and the engine keeps a
// watchdog that silences the output when frames stop arriving.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTransport } from '../../../js/works/audio/sched.js';

test('audio stall: the transport drops notes missed during a 3 s stall instead of bursting them', () => {
  const tr = createTransport();
  tr.cmd({ type: 'cue', name: 'registry', when: 'now', fade: 0 }, 0);
  let heard = 0;
  for (let t = 0; t < 4; t += 1 / 60) heard += tr.advance(t, t + 0.3).notes.length;
  assert.ok(heard > 0, 'the cue plays before the stall');
  // Stall: the next advance comes 3 s later.
  const late = tr.advance(7, 7.3).notes;
  assert.ok(late.every(n => n.t >= 7 - 0.08), `no note from inside the stall (${late.filter(n => n.t < 6.92).length} late)`);
  // Music goes on afterwards.
  let after = 0;
  for (let t = 7; t < 12; t += 1 / 60) after += tr.advance(t, t + 0.3).notes.length;
  assert.ok(after > 0, 'the cue continues after the stall');
});

test('audio stall: the engine routes everything through a frame-fed watchdog and skips late notes and spots', () => {
  const src = fs.readFileSync(new URL('../../../js/works/audio/engine.js', import.meta.url), 'utf8');
  assert.match(src, /master\.connect\(lim\)\.connect\(watch\)\.connect\(ac\.destination\)/);
  assert.match(src, /frame\(snap\) \{[\s\S]{0,300}keepAlive\(t\)/);
  assert.match(src, /n\.t < ac\.currentTime - LATE_NOTE/);
  assert.match(src, /s\.t < ac\.currentTime - LATE_SPOT/);
  const main = fs.readFileSync(new URL('../../../js/main.js', import.meta.url), 'utf8');
  assert.match(main, /function frame\(now\) \{\s*requestAnimationFrame\(frame\);\s*try \{/, 'the loop survives a failing frame');
});
