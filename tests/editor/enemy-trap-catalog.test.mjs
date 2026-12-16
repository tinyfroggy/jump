// DEVX-5: the enemy/trap catalog shows the game's real cast art (baked by the actor modules),
// and labels any remaining fallback icon explicitly.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../../tools/works/art/png.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CLI = join(ROOT, 'tools/works/enemy-trap-catalog.mjs');

test('enemy-trap catalog: real cast art for sheet actors, fallback icons labelled (DEVX-5)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-catalog-'));
  try {
    const out = join(dir, 'enemies-traps.html');
    const r = spawnSync(process.execPath, [CLI, out], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    const html = readFileSync(out, 'utf8');
    // The Bell Hound card is the real 88x64 cast sprite, not the 15x10 editor fallback.
    const hound = html.match(/<figure class="card[^"]*">(?:(?!<\/figure>).)*?<b>Bell Hound<\/b>.*?<\/figure>/s);
    assert.ok(hound, 'Bell Hound card exists');
    assert.match(hound[0], /88×64px cast art/);
    assert.doesNotMatch(hound[0], /15×10px picture/);
    const img = hound[0].match(/<img[^>]+src="data:image\/png;base64,([^"]+)"/);
    assert.ok(img, 'Bell Hound card has a PNG image');
    const png = decodePng(Buffer.from(img[1], 'base64'));
    assert.equal(png.width, 88); assert.equal(png.height, 64);
    // The Veil Saint card too (its padded 102x80 cast sheet rather than a 15x15 fallback).
    assert.match(html, /Veil Saint[\s\S]{0,800}102×80px cast art/);
    // A foe without a sheet (Eye) uses the fallback but says so.
    const eye = html.match(/<figure class="card[^"]*">(?:(?!<\/figure>).)*?<b>Eye<\/b>.*?<\/figure>/s);
    assert.ok(eye, 'Eye card exists');
    assert.match(eye[0], /editor icon — real art is drawn live/);
    // The Counterweight (B3 live art) and traps with sheets are labelled honestly too.
    assert.match(html, /The Counterweight[\s\S]{0,1200}editor icon — real art is drawn live/);
    assert.match(html, /Metronome[\s\S]{0,600}cast art/);
    // The generated page stays a generated deliverable with all sections.
    assert.match(r.stdout, /4 sections, \d+ pictures/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
