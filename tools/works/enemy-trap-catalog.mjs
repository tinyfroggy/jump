// Every enemy, boss and trap in the game, as pictures in one HTML page.
//
//   node tools/works/enemy-trap-catalog.mjs [output.html]   (default: ./enemies-traps.html)
//
// The lists are the game's own tables, read live: the foes by glyph
// (editor/shared/game-things.js GAME_ENEMIES, plus your own custom foes), the bosses and mini
// bosses (GAME_BOSSES / GAME_BOSS_INFO), the trap machines (GAME_TRAPS) with the hazard tiles,
// and the first game's enemy art (the en_* / enemy_* sprites). Pictures are the sprites the
// editors show (js/sprites*.js), rendered here to PNG data URIs, so the page needs no other
// files. The page is a generated deliverable: it is not committed (AGENTS.md rule 7); rerun
// this tool any time the cast changes. A boss whose game art is drawn live (the mini bosses)
// uses a hall screenshot at boss-shots/<id>.png instead when one is present (gitignored:
// screenshot ?playtest=<its room> in a headless browser, crop the boss out).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { GAME_ENEMIES, GAME_BOSS_INFO, GAME_BOSSES, GAME_TRAPS, TRAP_KINDS } from '../../editor/shared/game-things.js';
import { GLYPHS as EDITOR_GLYPHS } from '../../editor/shared/common.js';
import { CUSTOM, customFoes } from '../../js/works/custom/custom.js';
import { guardCli } from './cli.mjs';
import { loadCast, allSheets } from './art/cast.mjs';
import { encodePng } from './art/png.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
guardCli('enemy-trap-catalog', root);
// The one optional positional is the output page: a flag-like token (--help
// used to create a file literally named "--help") or a second output is a
// usage error, never a surprise file (D6-3).
{
  const argv = process.argv.slice(2);
  for (const a of argv) {
    if (a.startsWith('-')) {
      console.error(`enemy-trap-catalog: unknown option "${a}" (usage: enemy-trap-catalog [output.html])`);
      process.exit(2);
    }
  }
  if (argv.length > 1) {
    console.error(`enemy-trap-catalog: unexpected argument "${argv[1]}" (usage: enemy-trap-catalog [output.html])`);
    process.exit(2);
  }
}
// --- the game's sprites (classic scripts filling window.SPRITES, in the editors' load order) --
const sandbox = { window: { SPRITES: {} }, console };
vm.createContext(sandbox);
for (const f of ['sprites/base.js', 'sprites/chapter.js', 'sprites/works.js', 'sprites/hero.js']) {
  try { vm.runInContext(readFileSync(join(root, 'js', f), 'utf8'), sandbox, { filename: f }); }
  catch (e) { console.warn(`catalogue: ${f} did not load (${e.message})`); }
}
const SPRITES = sandbox.window.SPRITES || {};

// The real cast art, baked by the game's own actor modules on the software canvas (Node, no browser).
const cast = await loadCast();
const castSheets = allSheets(cast);
function castPicture(sheetId, state = null, frameI = 0) {
  const sh = castSheets[sheetId];
  if (!sh) return null;
  const st = state || Object.keys(sh.states)[0];
  if (!Object.hasOwn(sh.states, st)) return null;
  const cv = sh.frame(st, frameI);
  if (!cv || !cv.width || !cv.height || !cv.data) return null;
  const png = encodePng(cv.width, cv.height, cv.data);
  return { uri: `data:image/png;base64,${png.toString('base64')}`, w: cv.width, h: cv.height };
}
// Which state/frame reads best on a boss card.
const BOSS_CARD_FRAME = { registrar: ['core', 3], clerk: ['phase1', 0] };
function bossCastPicture(k) {
  const b = GAME_BOSS_INFO[k] || {};
  const sh = castSheets[k] || castSheets[b.sprite] || (b.parts || []).map(p => castSheets[p]).find(Boolean);
  if (!sh) return null;
  let state = Object.keys(sh.states)[0], i = 0;
  if (BOSS_CARD_FRAME[k]) [state, i] = BOSS_CARD_FRAME[k];
  return castPicture(sh.id, state, i);
}
const TRAP_SHEET_STATE = { metronome: 'metro', lantern: 'lantern', bell: 'bell' };

// --- tiny PNG writer (the page embeds its pictures) ----------------------------------------------
const CRC = [];
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function rgba(col) {
  if (!col || col[0] !== '#') return null;
  let x = col.slice(1);
  if (x.length === 3 || x.length === 4) x = [...x].map(c => c + c).join('');
  if (x.length === 6) x += 'ff';
  return x.length === 8 && /^[0-9a-f]+$/i.test(x) ? [0, 2, 4, 6].map(i => parseInt(x.slice(i, i + 2), 16)) : null;
}
// A sprite frame as a PNG data URI, scaled by whole pixels to fit `fit` (default 96px).
function picture(key, fit = 96) {
  const s = typeof key === 'string' ? SPRITES[key] : key, rows = s && s.frames && s.frames[0];
  if (!rows || !rows.length || !rows[0].length) return null;
  const w = rows[0].length, h = rows.length;
  const scale = Math.max(1, Math.min(6, Math.floor(fit / Math.max(w, h)) || 1));
  const W = w * scale, H = h * scale, raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = rgba(s.palette && s.palette[rows[y][x]]);
    if (!px) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const row = (y * scale + dy) * (1 + W * 4), i = row + 1 + ((x * scale + dx) * 4);
      raw[i] = px[0]; raw[i + 1] = px[1]; raw[i + 2] = px[2]; raw[i + 3] = px[3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
  return { uri: `data:image/png;base64,${png.toString('base64')}`, w, h };
}
const picSize = key => { const p = picture(key); return p && p.w ? `${p.w}×${p.h}px picture` : ''; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function card({ title, sub, blurb, img, img2 = null, img2label = '', big = false }) {
  const pic = img ? `<img alt="${esc(title)}" src="${img}">` : '<div class="nopic">?</div>';
  const pic2 = img2 ? `<div class="part"><img alt="${esc(img2label || title)}" src="${img2}">${img2label ? `<span>${esc(img2label)}</span>` : ''}</div>` : '';
  return `<figure class="card${big ? ' boss' : ''}"><div class="pic">${pic}${pic2}</div><figcaption><b>${esc(title)}</b><span class="sub">${esc(sub)}</span><span>${esc(blurb)}</span></figcaption></figure>`;
}
// A boss's hall screenshot (boss-shots/<id>.png), if one was made, as a data URI.
function bossShot(id) {
  const p = join(root, 'boss-shots', `${id}.png`);
  return existsSync(p) ? `data:image/png;base64,${readFileSync(p).toString('base64')}` : null;
}

// --- build the page --------------------------------------------------------------------------------
const sections = [];
{ // bosses and mini bosses
  const cards = GAME_BOSSES.map(k => {
    const b = GAME_BOSS_INFO[k] || {}, shot = bossShot(k);
    const art = shot ? null : bossCastPicture(k);
    const p = shot || art ? null : picture(b.sprite, 170);
    const p2 = shot || art ? null : (b.parts && b.parts[1] ? picture(b.parts[1]) : null);
    const sub = `${b.mini ? 'Mini boss · ' : 'Boss · '}${b.hp} health · ${b.phases} phases · ${b.room ? `its room ${b.room}` : 'no hall of its own yet'} · id ${k}`
      + (art ? ` · ${art.w}×${art.h}px cast art` : (!shot ? ' · editor icon — real art is drawn live' : ''));
    return card({
      big: true, title: b.name || k, sub,
      blurb: b.blurb || '', img: shot || (art ? art.uri : p && p.uri), img2: p2 && p2.uri, img2label: p2 ? b.parts[1] : '',
    });
  });
  sections.push({ title: `Bosses and mini bosses (${GAME_BOSSES.length})`, intro: 'Every boss in the game can also fight in a room you make (Room editor › Boss). The mini bosses are the optional vessel fights.', cards });
}
{ // the Works' enemies, small and big
  const cards = Object.entries(GAME_ENEMIES).map(([ch, g]) => {
    const art = castPicture(g.sprite);
    const p = art ? null : picture(g.sprite, 140);
    const note = art ? `${art.w}×${art.h}px cast art` : 'editor icon — real art is drawn live';
    return card({
      title: g.name, sub: `Enemy · ${g.hp} health · glyph ${ch}${g.air ? ' · floats' : ''} · ${note}`,
      blurb: g.blurb || '', img: art ? art.uri : p && p.uri,
    });
  });
  for (const f of customFoes()) {
    const p = f.sprite && (CUSTOM.sprites && CUSTOM.sprites[f.sprite] ? picture(CUSTOM.sprites[f.sprite]) : picture(`wk_${f.sprite}`)) || null;
    cards.push(card({
      title: f.name || `Your enemy ${f.glyph}`, sub: `Yours · enemy ${f.glyph}${f.boss ? ' · boss' : ''} · ${f.hp} health · moves like a ${f.base}`,
      blurb: 'Made by you in the Enemy/Boss editor.', img: p && p.uri,
    }));
  }
  sections.push({ title: `Enemies big and small (${Object.keys(GAME_ENEMIES).length} in the game${customFoes().length ? `, plus ${customFoes().length} of yours` : ''})`, intro: 'Every foe you can paint into a room with a glyph. The tall, detailed ones are big in the game too: the picture size is the editor\'s small picture of them, and their own line lists health and glyph.', cards });
}
{ // traps
  const hazardArt = { '^': 'ch_spikes', v: 'ch_spikes', '<': 'ch_spikes', '>': 'ch_spikes', '~': 'ch_slag', '%': 'ch_crumble' };
  const hazardBlurb = {
    '^': 'Spikes pointing up: they hurt and send you back to safe ground.', v: 'Spikes pointing down.', '<': 'Spikes pointing left.', '>': 'Spikes pointing right.',
    '~': 'Molten slag: it hurts on touch.', '%': 'A floor that crumbles after you step on it, then comes back.',
  };
  const cards = TRAP_KINDS.map(kind => {
    const t = GAME_TRAPS[kind];
    const art = castPicture('traps', TRAP_SHEET_STATE[kind] || null, 0);
    const p = art ? null : picture(t.sprite, 150);
    const note = art ? `${art.w}×${art.h}px cast art` : 'editor icon — real art is drawn live';
    return card({
      title: t.name, sub: `Trap machine · ${kind} · Tolling Walk (B14), and rooms of your own · ${note}`,
      blurb: t.blurb || '', img: art ? art.uri : p && p.uri,
    });
  });
  for (const ch of Object.keys(hazardArt)) {
    const g = EDITOR_GLYPHS[ch], p = picture(hazardArt[ch]);
    cards.push(card({
      title: g ? g.name : ch, sub: `Hazard tile · glyph ${ch}`, blurb: hazardBlurb[ch] || '', img: p && p.uri,
    }));
  }
  sections.push({ title: `Traps (${TRAP_KINDS.length} machines + ${Object.keys(hazardArt).length} hazard tiles)`, intro: 'The Tolling Walk\'s machines, and the hurting tiles. Machines are not painted glyphs: in a room of your own they are added under Traps in the Room editor, exactly as B14 carries them.', cards });
}
{ // the first game's enemies (old art)
  const old = Object.keys(SPRITES).filter(k => /^(en_|enemy_)/.test(k)).sort();
  const cards = old.map(k => {
    const p = picture(k);
    return card({ title: k, sub: `Old JUMP enemy art · ${picSize(k)}`, blurb: 'From the first game (the behaviours the Works\' enemies grew from).', img: p && p.uri });
  });
  if (cards.length) sections.push({ title: `The first game's enemies (${old.length})`, intro: 'The original JUMP\'s enemy pictures, kept in the game\'s art.', cards });
}

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>JUMP · Every enemy, boss and trap</title>
<style>
  body { margin:0; font:15px/1.5 system-ui,sans-serif; background:#0d0b16; color:#e8e2f0; }
  header { padding:28px 20px 4px; max-width:1100px; margin:0 auto; }
  h1 { font-size:26px; margin:0 0 6px; } h2 { font-size:20px; margin:34px 0 4px; color:#ffca42; }
  main { max-width:1100px; margin:0 auto; padding:0 20px 40px; }
  .intro { color:#b8aec8; max-width:760px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:12px; margin-top:12px; }
  .card { margin:0; background:#17132a; border:1px solid #2b2447; border-radius:10px; overflow:hidden; }
  .pic { height:120px; display:flex; align-items:center; justify-content:center; gap:10px; background:#0a0812; padding:8px; }
  .pic img { max-height:118px; max-width:60%; image-rendering:pixelated; }
  .card.boss .pic { height:220px; }
  .card.boss .pic img { max-height:212px; max-width:100%; width:auto; }
  .card.boss .part img { max-height:64px; }
  .card.boss figcaption b { font-size:17px; }
  .part { display:flex; flex-direction:column; align-items:center; gap:2px; font-size:10px; color:#9a8fb5; }
  .part img { max-height:76px; }
  .nopic { color:#6b5f8f; font-size:28px; }
  figcaption { padding:10px 12px 12px; display:flex; flex-direction:column; gap:3px; }
  figcaption b { font-size:15px; } .sub { color:#ffca42; font-size:12px; } figcaption span:last-child { color:#c9c0dd; font-size:13px; }
</style></head><body>
<header><h1>JUMP · The Unending Works — every enemy, boss and trap</h1>
<p class="intro">One page with everything that can be put in a room and fight, hunt or hurt the player:
the bosses and mini bosses, every enemy big and small, the trap machines and hazard tiles, and the
first game's enemy art. Pictures are the game's real cast art where the actor has a sheet; the rest
are the editor's small icons, labelled as such. Made by <code>tools/works/enemy-trap-catalog.mjs</code>.</p></header>
<main>
${sections.map(s => `<h2>${esc(s.title)}</h2><p class="intro">${esc(s.intro)}</p><div class="grid">${s.cards.join('')}</div>`).join('\n')}
</main></body></html>
`;

const out = process.argv[2] || join(root, 'enemies-traps.html');
try { writeFileSync(out, html); }
catch (e) { console.error(`enemy-trap-catalog: cannot write ${out}: ${e.message}`); process.exit(1); }
const n = sections.reduce((a, s) => a + s.cards.length, 0);
console.log(`wrote ${out} — ${sections.length} sections, ${n} pictures (${(html.length / 1024).toFixed(0)} KB)`);
