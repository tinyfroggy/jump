// Builds the offline M4 / M4.1 gallery: one self-contained HTML page, image folders, video clips.
//
//   node tools/m41/gallery.mjs <sourcesDir from gallery-sources.sh> <outDir> [clipsDir]
//
// The first screen is spoiler-free: title, hero, the main-route rooms by zone, Tutorial and Training
// Room, competitions, accessibility. Secret rooms and the boss arena sit in their own sections,
// collapsed behind a spoiler warning, and their images load only when opened.
// Each pair shows the same room, camera and state in both builds:
//  - a swipe divider (drag, or arrow keys);
//  - a toggle (button or T) that flips between M4 and M4.1 in place;
//  - zoom (double-click; wheel, buttons, 1:1 pixels, drag to pan).
// Room chips and the J / K keys move between rooms. No network, no third-party scripts.
import { readdirSync, mkdirSync, copyFileSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [srcArg, outArg, clipsArg] = process.argv.slice(2);
const SRC = resolve(srcArg), OUT = resolve(outArg), CLIPS = clipsArg && resolve(clipsArg);
const pngs = d => (existsSync(d) ? readdirSync(d).filter(f => f.endsWith('.png')).sort() : []);
const copyDir = (from, to) => { mkdirSync(to, { recursive: true }); for (const f of pngs(from)) copyFileSync(join(from, f), join(to, f)); return pngs(from); };

const ROOMS = {
  r01: ['R01 Outer Gate', 'Twin-towered gatehouse, portcullis lowered; dawn over the works'],
  r02: ['R02 Bell Court', 'A giant bell in its timber frame, belfry arches'],
  r03: ['R03 Rampart Walk', 'Exposed rampart over the works, a broken aqueduct between'],
  r04: ['R04 Bellows Shaft', 'A giant bellows deep in the shaft behind a full-height opening'],
  r05: ['R05 Chain Gallery', 'Colossal winding wheel in its headframe, chains to the pit'],
  r06: ['R06 Pressure Lift', 'Two pressure trunks, valve wheels, a gauge between'],
  r07: ['R07 Forge Floor', 'Two trip hammers over their anvils, hearth glow'],
  r08: ['R08 Quench Pools', 'One huge furnace rising out of the slag lake'],
  r09: ['R09 Anvil Hall', 'A crucible hanging before a broken wall; the yard beyond the breach'],
  r10: ['R10 Ash Vault', 'A tipped ladle; its pour froze into the crust heap'],
  r11: ['R11 Kiln Chimney', 'Inside a sooted flue drum, lit from the top, slag below'],
  r12: ['R12 Slag Sluice', 'An aqueduct striding across the works, lit from beneath'],
  r13: ['R13 Sight Line', 'A rose window on the axis, stained lancets between piers'],
  r14: ['R14 The Gauntlet', 'Nave arcade with candles; one bay collapsed to the sky'],
  r15: ["R15 The Examiner's Door", 'Two hooded colossi either side of a tall window onto the Heart'],
  tutorial: ['Tutorial (Foundry yard)', 'An open yard below the facility, the Spire on the horizon'],
  test: ['Training Room (Testing hall)', 'A long hall of numbered bays between iron frames'],
  s1: ['Secret 1', 'Low burial vaults: arched niches, one candle'],
  s2: ['Secret 2', 'A cramped storeroom: cross-braced ingot racks, one lantern'],
  s3: ['Secret 3', "The keeper's study: bookcases to the ceiling, a reading lamp"],
  arena: ['The Crucible Heart (boss arena)', 'A furnace porthole frames the boss; its glass responds to each phase'],
};
const ZONES = [
  ['Zone 1: The Gatehouse', ['r01', 'r02', 'r03']],
  ['Zone 2: The Bellows Shafts', ['r04', 'r05', 'r06']],
  ['Zone 3: The Forge Halls', ['r07', 'r08', 'r09']],
  ['Zone 4: The Slag Works', ['r10', 'r11', 'r12']],
  ['Zone 5: The Crucible Spire', ['r13', 'r14', 'r15']],
  ['Tutorial and Training Room', ['tutorial', 'test']],
];
const SECRETS = ['s1', 's2', 's3'];

// --- copy media ---------------------------------------------------------------------------------
const m4 = copyDir(join(SRC, 'pairs/m4'), join(OUT, 'img/m4'));
const m41 = copyDir(join(SRC, 'pairs/m41'), join(OUT, 'img/m41'));
const hud4 = copyDir(join(SRC, 'hud/m4'), join(OUT, 'img/hud-m4'));
const hud41 = copyDir(join(SRC, 'hud/m41'), join(OUT, 'img/hud-m41'));
const t4 = copyDir(join(SRC, 'title/m4'), join(OUT, 'img/title-m4'));
const t41 = copyDir(join(SRC, 'title/m41'), join(OUT, 'img/title-m41'));
const comp = copyDir(join(SRC, 'competition'), join(OUT, 'img/competition'));
const a11y = copyDir(join(SRC, 'a11y'), join(OUT, 'img/a11y'));
const res = copyDir(join(SRC, 'res'), join(OUT, 'img/res'));
const hero = copyDir(join(SRC, 'hero'), join(OUT, 'img/hero'));
let clips = [];
if (CLIPS && existsSync(CLIPS)) {
  mkdirSync(join(OUT, 'video'), { recursive: true });
  for (const f of readdirSync(CLIPS).filter(f => f.endsWith('.mp4'))) copyFileSync(join(CLIPS, f), join(OUT, 'video', f));
  for (const j of ['index.json', 'gameplay-index.json']) if (existsSync(join(CLIPS, j))) clips.push(...JSON.parse(readFileSync(join(CLIPS, j), 'utf8')).clips);
}
if (clips.length) writeFileSync(join(OUT, 'video', 'index.json'), JSON.stringify({ note: 'Every clip is scripted input (route bot or scripted keys) or a scripted camera pan with no input. None is human play. Each frame carries a burned-in label.', clips: clips.map(c => ({ ...c, file: c.file.replace(/^clips\//, '') })) }, null, 1) + '\n');

// --- html helpers -------------------------------------------------------------------------------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const roomOf = f => f.replace(/-(p2|p3|pdone)?-?x\d+-y\d+\.png$/, '').replace(/-(p2|p3|pdone)$/, '');
const camOf = f => (f.match(/x(\d+)-y(\d+)/) || []).slice(1).join(', ');
// lazy: data-src instead of src (spoiler sections load on open)
const img = (src, alt, cls = '', lazy = false) => `<img${cls ? ` class="${cls}"` : ''} ${lazy ? 'data-src' : 'src'}="${src}" alt="${esc(alt)}" loading="lazy">`;
const cmp = (left, right, ln, rn, alt, lazy) => `<div class="cmp" tabindex="0">${img(left, `${ln} ${alt}`, 'b', lazy)}<div class="a">${img(right, `${rn} ${alt}`, '', lazy)}</div><div class="bar"></div><span class="tag tb">${ln}</span><span class="tag ta">${rn}</span></div>
<div class="ctl"><button class="tg">Toggle (T)</button><button class="zm">Zoom</button><small class="st"></small></div>`;
const pairFig = (f, cap, lazy = false, dirs = ['img/m4', 'img/m41'], names = ['M4', 'M4.1']) =>
  `<figure class="pair"><figcaption>${cap}</figcaption>${cmp(`${dirs[0]}/${f}`, `${dirs[1]}/${f}`, names[0], names[1], cap.replace(/<[^>]+>/g, ''), lazy)}</figure>`;
const one = (src, cap, lazy = false) => `<figure class="one"><figcaption>${cap}</figcaption><div class="cmp solo">${img(src, cap.replace(/<[^>]+>/g, ''), 'b', lazy)}</div></figure>`;
const roomPairs = room => m41.filter(f => roomOf(f) === room && !/-p(2|3|done)-/.test(f) && m4.includes(f));
const roomSection = (room, lazy = false) => {
  const [name, lm] = ROOMS[room];
  const fs = roomPairs(room);
  return `<article class="room" id="${room}" data-room="${room}"><h3>${esc(name)}</h3><p class="lm">Landmark: ${esc(lm)}</p><div class="grid">${fs.map(f => pairFig(f, `camera ${camOf(f)}`, lazy)).join('\n')}</div></article>`;
};

const mainRooms = ZONES.flatMap(z => z[1]);
const nav = mainRooms.map(r => `<a href="#${r}">${r === 'tutorial' ? 'Tutorial' : r === 'test' ? 'Training' : r.toUpperCase()}</a>`).join('');
const compRow = (title, files) => `<h3>${title}</h3><div class="grid">${files.map(f => one(`img/competition/${f}`, esc(f.replace(/\.png$/, '')))).join('\n')}</div>`;
const a11yModes = ['noparallax', 'reducedparallax', 'hicontrast', 'reducedmotion'];
const a11yRooms = [...new Set(a11y.map(f => f.split('-')[0]))];
// The arena's views are spoilers: they go in the boss section (lazy), never on the open page.
const a11yRoom = r => {
  const def = a11y.find(f => f.startsWith(`${r}-default-`));
  return `<article class="room"><h3>${esc(ROOMS[r] ? ROOMS[r][0] : r)}</h3><div class="grid">${a11yModes.map(m => {
    const f = a11y.find(x => x.startsWith(`${r}-${m}-`));
    return f && def ? `<figure class="pair"><figcaption>default vs <b>${m}</b> (camera ${camOf(f)})</figcaption>${cmp(`img/a11y/${def}`, `img/a11y/${f}`, 'default', m, `${r} ${m}`, r === 'arena')}</figure>` : '';
  }).join('')}</div></article>`;
};
const a11yHtml = a11yRooms.filter(r => r !== 'arena').map(a11yRoom).join('\n');
const video = (c, lazy = false) => `<figure class="vid"><figcaption><b>${esc(c.file.replace(/^clips\//, ''))}</b> <span>${esc(c.what)}</span><br><small>${(c.seconds || 0).toFixed(1)} s · input: ${esc(c.input)}</small></figcaption><video controls preload="${lazy ? 'none' : 'metadata'}" ${lazy ? 'data-src' : 'src'}="video/${esc(c.file.replace(/^clips\//, ''))}"></video></figure>`;
const spoilerClip = c => /boss|ab-boss/.test(c.file);

const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>JUMP M4.1 Artistic Excellence: gallery</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root{--bg:#0e0b10;--panel:#17121a;--ink:#e8dcc0;--dim:#9a8c7c;--gold:#f0c060;--ember:#f08a30;--warn:#e05a4a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 ui-monospace,monospace}
header{padding:22px 28px;border-bottom:1px solid #2a2030}h1{margin:0 0 6px;color:var(--gold);font-size:22px}
header p{margin:4px 0;color:var(--dim);max-width:1000px}
nav.top{position:sticky;top:0;z-index:5;background:rgba(14,11,16,.96);border-bottom:1px solid #2a2030;padding:8px 28px;display:flex;gap:6px;flex-wrap:wrap}
nav.top a{color:var(--ember);text-decoration:none;border:1px solid #3a2c30;padding:2px 8px}nav.top a.sp{color:var(--warn)}
h2{color:var(--gold);font-size:18px;margin:30px 28px 8px}h3{color:var(--gold);font-size:15px;margin:18px 0 4px}section{padding:0 28px}
.lm{color:var(--dim);margin:0 0 8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(520px,1fr));gap:18px}
figure{margin:0;background:var(--panel);border:1px solid #2a2030;padding:10px}figcaption{margin-bottom:8px}figcaption span,small{color:var(--dim)}
.cmp{position:relative;overflow:hidden;cursor:ew-resize;user-select:none;background:#000;line-height:0;outline:none}
.cmp:focus{box-shadow:0 0 0 2px var(--gold)}.cmp.solo{cursor:zoom-in}
.cmp img{width:100%;image-rendering:pixelated;display:block;pointer-events:none}
.cmp .a{position:absolute;inset:0;clip-path:inset(0 0 0 50%)}
.bar{position:absolute;top:0;bottom:0;left:50%;width:2px;background:var(--gold);box-shadow:0 0 0 1px #000}
.tag{position:absolute;top:6px;font-size:11px;line-height:1;padding:4px 6px;background:rgba(0,0,0,.75)}.tb{left:6px}.ta{right:6px;color:var(--gold)}
.ctl{display:flex;gap:8px;align-items:center;margin-top:6px}
button{background:#221a26;color:var(--ink);border:1px solid #3a2c30;font:inherit;padding:3px 10px;cursor:pointer}
details.spoil{margin:10px 28px;border:1px solid #4a2028;background:#140c10}details.spoil>summary{cursor:pointer;padding:10px 14px;color:var(--warn);font-weight:bold}
details.spoil>div{padding:0 14px 14px}
video{width:100%;background:#000;display:block}
#zoom{position:fixed;inset:0;background:rgba(5,3,8,.97);display:none;z-index:9}#zoom.on{display:block}
#zoom .stage{position:absolute;inset:44px 0 0 0;overflow:hidden;cursor:grab}
#zoom .inner{position:absolute;left:0;top:0;transform-origin:0 0}
#zoom .inner img{display:block;image-rendering:pixelated;pointer-events:none}#zoom .inner .a{position:absolute;inset:0}
#zoom .tools{height:44px;display:flex;gap:8px;align-items:center;padding:0 14px;border-bottom:1px solid #2a2030}
#zoom .zbar{position:absolute;top:0;bottom:0;width:2px;background:var(--gold)}
table{border-collapse:collapse}td,th{border:1px solid #2a2030;padding:3px 8px;text-align:left}
</style></head><body>
<header><h1>JUMP M4.1 "Artistic Excellence": M4 / M4.1 gallery</h1>
<p>Each pair shows the <b>same room, camera and game state</b> in M4 (left, before) and M4.1 (right, after). The captures come from fresh browser profiles, at 2x the 480x270 view. Room pairs keep HUD C on in both builds (M4 has no switch to hide it; the HUD itself is unchanged); the accessibility and competition shots hide it. Gameplay, collision, timing and layout are identical in the two builds; only the art differs.</p>
<p><b>Use:</b> drag across an image to move the divider, or focus it and use the arrow keys. <b>Toggle</b> (or <kbd>T</kbd> on a focused image) flips between M4 and M4.1 in place. <b>Zoom</b> (or double-click) opens a pixel view: wheel or buttons to zoom, drag to pan, "1:1" for true pixels. <kbd>J</kbd> / <kbd>K</kbd> jump to the next or previous room.</p>
<p>This page is spoiler-free down to the two marked sections at the end. <b>Secret rooms</b> and the <b>boss arena</b> are collapsed there and load only when opened. All video is <b>scripted input</b> (a route bot or scripted keys) or a scripted camera pan. None of it is human play. Captured under SwiftShader (software GPU) in headless Chromium.</p>
</header>
<nav class="top"><a href="#title">Title</a><a href="#hero">Hero</a>${nav}<a href="#videos">Videos</a><a href="#hud">HUD</a><a href="#a11y">Accessibility</a><a href="#res">720p/1080p</a><a href="#competition">Competitions</a><a class="sp" href="#spoil-secrets">Secrets ⚠</a><a class="sp" href="#spoil-boss">Boss ⚠</a></nav>

<h2 id="title">Title screen</h2><section><div class="grid">${t41.filter(f => t4.includes(f)).map(f => pairFig(f, `title, fresh profile (${f.match(/-t(\d+(?:\.\d+)?)\./)[1].replace(/^/, 't = ')} s)`, false, ['img/title-m4', 'img/title-m41'])).join('\n')}</div></section>

<h2 id="hero">Hero</h2><section><p class="lm">Rows per hero: colour on the darkest forge shadow, colour on bright spire glass, silhouette, grayscale. Each frame is shown enlarged and at 1x. The M4 hero is the first block. The signature feature is the swept-back pointed hood with the scarf. Hitbox (8x14) and anchors are unchanged.</p>
<div class="grid">${hero.map(f => one(`img/hero/${f}`, esc(f))).join('\n')}</div></section>

<h2 id="rooms">Rooms</h2><section>${ZONES.map(([z, rs]) => `<h3 style="color:var(--ember)">${z}</h3>${rs.map(r => roomSection(r)).join('\n')}`).join('\n')}</section>

<h2 id="videos">Videos (spoiler-free)</h2><section><div class="grid">${clips.filter(c => !spoilerClip(c)).map(c => video(c)).join('\n')}</div></section>

<h2 id="hud">With the HUD (HUD C unchanged)</h2><section><div class="grid">${hud41.filter(f => hud4.includes(f) && !f.startsWith('arena')).map(f => pairFig(f, `${esc(ROOMS[roomOf(f)][0])}, HUD on`, false, ['img/hud-m4', 'img/hud-m41'])).join('\n')}</div></section>

<h2 id="a11y">Accessibility views (M4.1, default vs setting)</h2><section><p class="lm">The camera is scrolled away from the room origin, so the parallax settings show. With parallax off, depth still reads through value and texture scale. Reduce Motion slows the ambience and stops machinery; a still cannot show motion (see the title Reduce Motion clip). High Contrast darkens the backgrounds (M4 behaviour, unchanged).</p>${a11yHtml}</section>

<h2 id="res">720p and 1080p browser windows (M4.1)</h2><section><div class="grid">${res.filter(f => !f.startsWith('arena')).map(f => one(`img/res/${f}`, esc(f.replace(/\.png$/, '')))).join('\n')}</div></section>

<h2 id="competition">Competitions (M4.1 candidates; the selected one is listed first)</h2><section><p class="lm">See COMPETITION.md for the criteria and why each rejected option lost. Rerun in the game with <code>?scene=</code> (r06, r08) or <code>?home=</code>.</p>
${compRow('R08 Quench Pools: hall (selected), monolith, vista, bays', ['hall', 'monolith', 'vista', 'bays'].flatMap(v => comp.filter(f => f.startsWith(`r08-${v}-`))))}
${compRow('R06 Pressure Lift: trunks (selected), tank, lift', ['trunks', 'tank', 'lift'].flatMap(v => comp.filter(f => f.startsWith(`r06-${v}-`))))}
${compRow('Home: threshold (selected), overlook, gantry', ['threshold', 'overlook', 'gantry'].flatMap(v => comp.filter(f => f.startsWith(`home-${v}`))))}
</section>

<h2 id="spoil-secrets">Secret rooms</h2>
<details class="spoil" data-lazy><summary>⚠ Spoilers: the three secret rooms (click to open; nothing loads until then)</summary><div>${SECRETS.map(r => roomSection(r, true)).join('\n')}</div></details>

<h2 id="spoil-boss">Boss arena</h2>
<details class="spoil" data-lazy><summary>⚠ Spoilers: the Crucible Heart, its phases and the boss videos (click to open)</summary><div>
${roomSection('arena', true)}
<h3>Phase response (same boss state forced in both builds; render-only in M4.1)</h3><div class="grid">${['p2', 'p3', 'pdone'].flatMap(p => m41.filter(f => f.startsWith(`arena-${p}-`) && m4.includes(f)).slice(0, 2).map(f => pairFig(f, `${p === 'pdone' ? 'defeated' : 'phase ' + p.slice(1)}, camera ${camOf(f)}`, true))).join('\n')}</div>
${hud41.includes('arena-x80-y0.png') || hud41.some(f => f.startsWith('arena')) ? `<h3>With the HUD</h3><div class="grid">${hud41.filter(f => f.startsWith('arena') && hud4.includes(f)).map(f => pairFig(f, 'arena, HUD on', true, ['img/hud-m4', 'img/hud-m41'])).join('')}</div>` : ''}
${a11yRooms.includes('arena') ? `<h3>Accessibility views</h3>${a11yRoom('arena')}` : ''}
${res.some(f => f.startsWith('arena')) ? `<h3>720p and 1080p browser windows</h3><div class="grid">${res.filter(f => f.startsWith('arena')).map(f => one(`img/res/${f}`, esc(f.replace(/\.png$/, '')), true)).join('\n')}</div>` : ''}
<h3>Boss videos</h3><div class="grid">${clips.filter(spoilerClip).map(c => video(c, true)).join('\n')}</div>
</div></details>
<p style="margin:30px 28px;color:var(--dim)">Generated by tools/m41/gallery.mjs. Offline: no network requests.</p>

<div id="zoom"><div class="tools"><button data-z="-1">−</button><button data-z="1">+</button><button data-z="0">1:1</button><button data-z="fit">Fit</button><button data-z="t">Toggle</button><small id="zt"></small><span style="flex:1"></span><button data-z="x">Close (Esc)</button></div><div class="stage"><div class="inner"></div></div></div>
<script>
const setSplit=(c,p)=>{p=Math.max(0,Math.min(100,p));c.dataset.p=p;const a=c.querySelector('.a'),b=c.querySelector('.bar');if(a)a.style.clipPath='inset(0 0 0 '+p+'%)';if(b)b.style.left=p+'%';const st=c.parentNode.querySelector('.st');if(st)st.textContent=p<=0?'showing the right image':p>=100?'showing the left image':''};
const toggle=c=>setSplit(c,+(c.dataset.p??50)>0?0:100);
document.querySelectorAll('.pair .cmp').forEach(c=>{let drag=false;
const mv=e=>{const r=c.getBoundingClientRect();setSplit(c,(e.clientX-r.left)/r.width*100)};
c.addEventListener('pointerdown',e=>{drag=true;c.setPointerCapture(e.pointerId);mv(e)});c.addEventListener('pointermove',e=>{if(drag)mv(e)});c.addEventListener('pointerup',()=>drag=false);
c.addEventListener('keydown',e=>{const p=+(c.dataset.p??50);if(e.key==='ArrowLeft')setSplit(c,p-5);if(e.key==='ArrowRight')setSplit(c,p+5);if(e.key==='t'||e.key==='T')toggle(c)});
c.addEventListener('dblclick',()=>openZoom(c));const f=c.parentNode;f.querySelector('.tg').onclick=()=>toggle(c);f.querySelector('.zm').onclick=()=>openZoom(c)});
document.querySelectorAll('.cmp.solo').forEach(c=>c.addEventListener('click',()=>openZoom(c)));
document.querySelectorAll('details[data-lazy]').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)d.querySelectorAll('[data-src]').forEach(m=>{m.src=m.dataset.src;m.removeAttribute('data-src')})}));
const rooms=[...document.querySelectorAll('article.room[id]')].filter(a=>!a.closest('details'));
addEventListener('keydown',e=>{if(Z.classList.contains('on')||e.target.closest('.cmp'))return;if(e.key!=='j'&&e.key!=='k')return;
const y=scrollY+60;let i=rooms.findIndex(a=>a.offsetTop>y);if(i<0)i=rooms.length;const t=e.key==='j'?rooms[i]:rooms[Math.max(0,i-2)];if(t)scrollTo({top:t.offsetTop-50})});
const Z=document.getElementById('zoom'),stage=Z.querySelector('.stage'),inner=Z.querySelector('.inner'),zt=document.getElementById('zt');
let s=1,x=0,y=0,w=0,h=0,split=50,pair=false;
function apply(){inner.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';zt.textContent='zoom '+s.toFixed(2)+'x'+(pair?' · drag the gold line, or Toggle':'');const zb=inner.querySelector('.zbar');if(zb){zb.style.left=(w*split/100)+'px';zb.style.width=(2/s)+'px'}const a=inner.querySelector('.a');if(a)a.style.clipPath='inset(0 0 0 '+split+'%)'}
function fit(){const r=stage.getBoundingClientRect();s=Math.min(r.width/w,r.height/h);x=(r.width-w*s)/2;y=(r.height-h*s)/2;apply()}
function openZoom(c){const b=c.querySelector('img.b'),a=c.querySelector('.a img');pair=!!a;split=+(c.dataset.p??50);
inner.innerHTML='<img src="'+b.getAttribute('src')+'">'+(a?'<div class="a"><img src="'+a.getAttribute('src')+'"></div><div class="zbar"></div>':'');
const im=inner.querySelector('img');const go=()=>{w=im.naturalWidth;h=im.naturalHeight;inner.style.width=w+'px';inner.style.height=h+'px';fit()};Z.classList.add('on');im.complete?go():im.onload=go}
Z.querySelector('.tools').addEventListener('click',e=>{const z=e.target.dataset.z;if(!z)return;if(z==='x')return Z.classList.remove('on');if(z==='fit')return fit();if(z==='t'){split=split>0?0:100;return apply()}
const r=stage.getBoundingClientRect(),cx=r.width/2,cy=r.height/2,ns=z==='0'?1:Math.max(.25,Math.min(16,s*(z==='1'?1.5:1/1.5)));x=cx-(cx-x)*ns/s;y=cy-(cy-y)*ns/s;s=ns;apply()});
stage.addEventListener('wheel',e=>{e.preventDefault();const r=stage.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,ns=Math.max(.25,Math.min(16,s*(e.deltaY<0?1.2:1/1.2)));x=mx-(mx-x)*ns/s;y=my-(my-y)*ns/s;s=ns;apply()},{passive:false});
let pan=null;stage.addEventListener('pointerdown',e=>{const r=stage.getBoundingClientRect(),lx=(e.clientX-r.left-x)/s;pan={sx:e.clientX,sy:e.clientY,x,y,split:pair&&Math.abs(lx-w*split/100)<8/s};stage.setPointerCapture(e.pointerId)});
stage.addEventListener('pointermove',e=>{if(!pan)return;if(pan.split){const r=stage.getBoundingClientRect();split=Math.max(0,Math.min(100,(e.clientX-r.left-x)/s/w*100));apply();return}x=pan.x+e.clientX-pan.sx;y=pan.y+e.clientY-pan.sy;apply()});
stage.addEventListener('pointerup',()=>pan=null);addEventListener('keydown',e=>{if(e.key==='Escape')Z.classList.remove('on');if(Z.classList.contains('on')&&(e.key==='t'||e.key==='T')){split=split>0?0:100;apply()}});
</script></body></html>`;
writeFileSync(join(OUT, 'index.html'), html);
const nPairs = mainRooms.reduce((a, r) => a + roomPairs(r).length, 0);
console.log(`gallery: ${nPairs} main-route pairs, ${SECRETS.reduce((a, r) => a + roomPairs(r).length, 0)} secret pairs, ${roomPairs('arena').length} arena pairs, ${clips.length} videos -> ${join(OUT, 'index.html')}`);
