// node tools/works/audio/sfx-review.mjs
// Offline audition copies at bank gain, before panning, bus gains or limiting.
import fs from 'node:fs';
import path from 'node:path';
import { SFX, renderSfx } from '../../../js/works/audio/sfx.js';
import { SR } from '../../../js/works/audio/dsp.js';
import { measure, spectrogram, writeWav } from './measure.mjs';

const out = 'dist/mv04/audio/sfx-v2';
fs.mkdirSync(out, { recursive: true });
const unchanged = new Set(['menu_move', 'menu_select', 'menu_back', 'pause', 'unpause']);
const sheet = ['file,seconds,peak_dBFS,true_peak_dBTP,LUFS_I,clicks'];
for (const [name, spec] of Object.entries(SFX)) {
  if (unchanged.has(name)) continue;
  for (let k = 0; k < spec.n; k++) {
    const file = k ? name + '-' + (k + 1) : name;
    const base = path.join(out, file);
    const x = renderSfx(name, k);
    // BS.1770 needs a full 400 ms block. Pad only the meter input.
    const meter = new Float32Array(Math.max(x.length, SR * 0.4));
    meter.set(x);
    const m = measure([meter], SR);
    if (!Number.isFinite(m.lufs) || m.nonFinite || m.truePeakDbtp > -1) throw Error(file);
    writeWav(base + '.wav', [x], SR);
    spectrogram([x], SR, base + '.png', { width: 720, height: 240, size: x.length < 4800 ? 512 : 2048, label: file });
    sheet.push([file + '.wav', (x.length / SR).toFixed(4), m.samplePeakDb, m.truePeakDbtp, m.lufs, m.clicks].join(','));
  }
}
fs.writeFileSync(path.join(out, 'levels.csv'), sheet.join('\n') + '\n');
console.log(sheet.length - 1, 'variants written to', out);
